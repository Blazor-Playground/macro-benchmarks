import { comparisonLabel, formatFocusValue, isPositive, percentVsMono, signedPercent } from './focus-data.js';
import type { FocusDetailRow, FocusDetailSection, FocusPointDetail } from './focus-chart.js';
import type {
    FocusExperimentChip,
    FocusExperimentSummary,
    FocusMetricExperimentOverlay,
    FocusMetricReport,
    FocusReport,
} from './focus-types.js';

export const FOCUS_EXPERIMENT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,62}$/;

export interface FocusExperimentSourcePatch {
    kind: 'pr' | 'ref';
    repo: string;
    ref: string;
    commit: string;
    prNumber?: number;
    title?: string;
    author?: string;
    committedAt?: string;
    url: string;
}

export interface FocusExperimentSourcePlan {
    component: 'runtime' | 'sdk' | 'aspnetcore';
    base: {
        repo: string;
        ref: string;
        commit: string;
        committedAt?: string;
        commitAuthor?: string;
        commitMessage?: string;
        url: string;
    };
    overlays: FocusExperimentSourcePatch[];
    mergedCommit?: string;
}

export interface FocusExperimentCell {
    app: string;
    runtime: 'coreclr' | 'mono';
    preset: 'default-publish' | 'no-workload' | 'native-relink' | 'aot' | 'r2r-pgo' | 'r2r-split';
    profile: 'desktop' | 'mobile';
    engine: 'chrome' | 'firefox';
    metrics: Record<string, number>;
    replicas: number;
    measuredAt?: string;
    environment?: { os: string; arch: string; cpu?: string };
    environments?: Array<{ os: string; arch: string; cpu?: string }>;
    buildEnvironment?: { os: string; arch: string; cpu?: string };
}

export interface FocusExperimentBundle {
    schemaVersion: 1;
    kind: 'macro-benchmarks-experiment';
    experimental: true;
    experimentId: string;
    title: string;
    note?: string;
    createdAt: string;
    sdkVersion: string;
    sdkGitHash?: string;
    runtimeGitHash?: string;
    aspnetCoreGitHash?: string;
    vmrGitHash?: string;
    bundledFrameworkTfm?: string | null;
    workflow?: {
        repository: string;
        runId?: number;
        runAttempt?: number;
        runUrl?: string;
        harnessSha?: string;
    };
    sources: {
        coreclr?: FocusExperimentSourcePlan;
        mono?: FocusExperimentSourcePlan;
        sdk?: FocusExperimentSourcePlan;
        aspnetcore?: FocusExperimentSourcePlan;
    };
    includeHostRuntime?: boolean;
    hostRuntimeSwitches?: Record<string, boolean>;
    artifacts?: Array<{
        logicalName: string;
        treeSha256: string;
        fileCount?: number;
        totalBytes?: number;
    }>;
    cells: FocusExperimentCell[];
}

const VALID_RUNTIMES = new Set(['coreclr', 'mono']);
const VALID_PRESETS = new Set(['default-publish', 'no-workload', 'native-relink', 'aot', 'r2r-pgo', 'r2r-split']);
const VALID_PROFILES = new Set(['desktop', 'mobile']);
const VALID_ENGINES = new Set(['chrome', 'firefox']);
const PRESET_ORDER = ['default-publish', 'no-workload', 'native-relink', 'aot', 'r2r-split', 'r2r-pgo'];

export function validateFocusExperimentId(id: string): string {
    const trimmed = id.trim();
    if (!FOCUS_EXPERIMENT_ID_PATTERN.test(trimmed)) {
        throw new Error(`Invalid experiment ID '${id}'. Expected 3-63 lowercase [a-z0-9-] characters.`);
    }
    return trimmed;
}

export function validateFocusExperimentBundle(raw: unknown, expectedId?: string): FocusExperimentBundle {
    if (!raw || typeof raw !== 'object') {
        throw new Error('Invalid experiment bundle: expected a JSON object.');
    }
    const data = raw as Partial<FocusExperimentBundle>;
    if (data.schemaVersion !== 1 || data.kind !== 'macro-benchmarks-experiment' || data.experimental !== true) {
        throw new Error('Unsupported or non-experimental bundle schema.');
    }
    if (typeof data.experimentId !== 'string' || !FOCUS_EXPERIMENT_ID_PATTERN.test(data.experimentId)) {
        throw new Error(`Invalid experimentId '${String(data.experimentId)}' in bundle.`);
    }
    if (expectedId && data.experimentId !== expectedId) {
        throw new Error(`Experiment bundle ID '${data.experimentId}' does not match requested '${expectedId}'.`);
    }
    if (typeof data.title !== 'string' || !data.title.trim()) {
        throw new Error('Experiment bundle is missing a title.');
    }
    if (typeof data.createdAt !== 'string' || !Number.isFinite(Date.parse(data.createdAt))) {
        throw new Error('Experiment bundle has an invalid createdAt timestamp.');
    }
    if (typeof data.sdkVersion !== 'string' || !data.sdkVersion.trim()) {
        throw new Error('Experiment bundle is missing sdkVersion.');
    }
    if (data.workflow?.runUrl !== undefined) {
        if (typeof data.workflow.runUrl !== 'string' || optionalSafeHttpUrl(data.workflow.runUrl) === null) {
            throw new Error('Experiment bundle has an invalid workflow.runUrl.');
        }
    }
    if (!data.sources || typeof data.sources !== 'object') {
        throw new Error('Experiment bundle is missing sources.');
    }
    if (!Array.isArray(data.cells) || data.cells.length === 0) {
        throw new Error('Experiment bundle contains no measurement cells.');
    }

    const seen = new Set<string>();
    for (const cell of data.cells) {
        if (!cell || typeof cell !== 'object' || typeof cell.app !== 'string' || !cell.app) {
            throw new Error('Invalid cell in experiment bundle.');
        }
        if (!VALID_RUNTIMES.has(cell.runtime) || !VALID_PRESETS.has(cell.preset)
            || !VALID_PROFILES.has(cell.profile) || !VALID_ENGINES.has(cell.engine)) {
            throw new Error(`Unsupported dimensions in experiment cell for '${cell.app}'.`);
        }
        const key = `${cell.app}|${cell.runtime}|${cell.preset}|${cell.profile}|${cell.engine}`;
        if (seen.has(key)) {
            throw new Error(`Duplicate experiment cell '${key}'.`);
        }
        seen.add(key);
        if (!cell.metrics || typeof cell.metrics !== 'object' || Object.keys(cell.metrics).length === 0) {
            throw new Error(`Experiment cell '${key}' has no metrics.`);
        }
        for (const [metricKey, val] of Object.entries(cell.metrics)) {
            if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) {
                throw new Error(`Invalid metric '${metricKey}' in experiment cell '${key}'.`);
            }
        }
        const checkEnv = (env: unknown, label: string) => {
            if (!env || typeof env !== 'object' || Array.isArray(env)) {
                throw new Error(`Invalid ${label} in experiment cell '${key}'.`);
            }
            const rec = env as Record<string, unknown>;
            if (typeof rec.os !== 'string' || !rec.os || typeof rec.arch !== 'string' || !rec.arch
                || (rec.cpu !== undefined && (typeof rec.cpu !== 'string' || !rec.cpu))) {
                throw new Error(`Invalid ${label} fields in experiment cell '${key}'.`);
            }
        };
        if (cell.environment !== undefined) checkEnv(cell.environment, 'environment');
        if (cell.buildEnvironment !== undefined) checkEnv(cell.buildEnvironment, 'buildEnvironment');
        if (cell.environments !== undefined) {
            if (!Array.isArray(cell.environments) || cell.environments.length === 0) {
                throw new Error(`Invalid environments list in experiment cell '${key}'.`);
            }
            for (const env of cell.environments) checkEnv(env, 'environments[]');
        }
    }

    return data as FocusExperimentBundle;
}

function optionalSafeHttpUrl(url: string | undefined | null): string | null {
    if (!url || typeof url !== 'string') return null;
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
    } catch {
        return null;
    }
}

function safeHttpsUrl(url: string | undefined, fallback: string): string {
    return optionalSafeHttpUrl(url) ?? fallback;
}

function buildSourceChips(bundle: FocusExperimentBundle): FocusExperimentChip[] {
    const chips: FocusExperimentChip[] = [];
    const entries: Array<['runtime' | 'sdk' | 'aspnetcore' | 'mono', FocusExperimentSourcePlan | undefined]> = [
        ['runtime', bundle.sources.coreclr],
        ['sdk', bundle.sources.sdk],
        ['aspnetcore', bundle.sources.aspnetcore],
        ['mono', bundle.sources.mono],
    ];

    for (const [slot, plan] of entries) {
        if (!plan?.base) continue;
        if (slot === 'mono' && (!plan.overlays || plan.overlays.length === 0)) {
            continue;
        }
        const shortBase = plan.base.commit.slice(0, 8);
        const isCustomBase = plan.base.repo !== `dotnet/${plan.component}` || !/^[a-f0-9]{40}$/i.test(plan.base.ref);
        if (isCustomBase || plan.overlays.length === 0) {
            const refSuffix = /^[a-f0-9]{40}$/i.test(plan.base.ref) ? shortBase : `${plan.base.ref} (${shortBase})`;
            chips.push({
                component: slot,
                kind: 'base',
                label: `${plan.base.repo}@${refSuffix}`,
                url: safeHttpsUrl(plan.base.url, `https://github.com/${plan.base.repo}/commit/${plan.base.commit}`),
                tooltip: plan.base.commitMessage,
            });
        }
        for (const overlay of plan.overlays ?? []) {
            if (overlay.kind === 'pr' && overlay.prNumber) {
                const upstreamRepo = plan.component === 'sdk' ? 'dotnet/sdk'
                    : plan.component === 'aspnetcore' ? 'dotnet/aspnetcore' : 'dotnet/runtime';
                const prDisplayRepo = overlay.url.includes('/pull/')
                    ? overlay.url.split('github.com/')[1]?.split('/pull/')[0] ?? upstreamRepo
                    : upstreamRepo;
                chips.push({
                    component: slot,
                    kind: 'pr',
                    label: `${prDisplayRepo}#${overlay.prNumber}`,
                    url: safeHttpsUrl(overlay.url, `https://github.com/${prDisplayRepo}/pull/${overlay.prNumber}`),
                    tooltip: overlay.title ? `${overlay.title} (${overlay.commit.slice(0, 8)})` : overlay.commit.slice(0, 12),
                });
            } else {
                chips.push({
                    component: slot,
                    kind: 'ref',
                    label: `${overlay.repo}@${overlay.ref} (${overlay.commit.slice(0, 8)})`,
                    url: safeHttpsUrl(overlay.url, `https://github.com/${overlay.repo}/commit/${overlay.commit}`),
                    tooltip: overlay.title,
                });
            }
        }
    }
    return chips;
}

export function applyExperimentToFocusReport(
    report: FocusReport,
    bundle: FocusExperimentBundle,
    presetOverride = 'auto',
): FocusReport {
    const measuredApps = [...new Set(
        bundle.cells
            .filter(c => c.runtime === 'coreclr' && c.engine === 'chrome')
            .map(c => c.app),
    )];
    const availablePresets = PRESET_ORDER.filter(preset =>
        bundle.cells.some(c => c.app === report.app && c.runtime === 'coreclr' && c.engine === 'chrome' && c.preset === preset),
    );
    const effectiveOverride = presetOverride !== 'auto' && availablePresets.includes(presetOverride)
        ? presetOverride
        : 'auto';

    const switches = Object.entries(bundle.hostRuntimeSwitches ?? {})
        .map(([k, v]) => `${k}=${v}`);

    const summary: FocusExperimentSummary = {
        experimentId: bundle.experimentId,
        title: bundle.title,
        note: bundle.note ?? null,
        createdAt: bundle.createdAt,
        sdkVersion: bundle.sdkVersion,
        workflowRunUrl: optionalSafeHttpUrl(bundle.workflow?.runUrl),
        workflowRunId: bundle.workflow?.runId ?? null,
        harnessSha: bundle.workflow?.harnessSha ?? null,
        includeHostRuntime: Boolean(bundle.includeHostRuntime),
        switches,
        measuredApps,
        availablePresets,
        selectedPresetOverride: effectiveOverride,
        chips: buildSourceChips(bundle),
    };

    const metrics: FocusMetricReport[] = report.metrics.map(metric => {
        const expCoreclrPreset = metric.coreclrPreset === 'aot' && effectiveOverride !== 'auto'
            ? effectiveOverride
            : availablePresets.includes(metric.coreclrPreset)
                ? metric.coreclrPreset
                : metric.coreclrPreset === 'aot'
                    ? (availablePresets.includes('r2r-split') ? 'r2r-split'
                        : availablePresets.includes('r2r-pgo') ? 'r2r-pgo' : metric.coreclrPreset)
                    : metric.coreclrPreset;
        const coreclrCell = bundle.cells.find(cell =>
            cell.app === report.app
            && cell.runtime === 'coreclr'
            && cell.preset === expCoreclrPreset
            && cell.profile === metric.profile
            && cell.engine === 'chrome');
        const monoCell = report.cohort.monoSource === 'net11-ga' ? undefined : bundle.cells.find(cell =>
            cell.app === report.app
            && cell.runtime === 'mono'
            && cell.preset === metric.monoPreset
            && cell.profile === metric.profile
            && cell.engine === 'chrome');

        const rawCore = metric.key && coreclrCell ? coreclrCell.metrics[metric.key] ?? null : null;
        const rawMono = metric.key && monoCell ? monoCell.metrics[metric.key] ?? null : null;
        const coreclrValue = isPositive(rawCore) ? rawCore : null;
        const monoValue = isPositive(rawMono) ? rawMono : null;
        const rawEager = metric.id === 'download' && coreclrCell
            ? coreclrCell.metrics['download-size-eager-cold'] ?? null
            : null;
        const coreclrEagerValue = isPositive(rawEager) && coreclrValue !== null && Math.abs(coreclrValue - rawEager) > 1024
            ? rawEager
            : null;

        const liveCoreclr = metric.latest?.coreclr ?? null;
        const liveMono = metric.latest?.mono ?? null;
        const monoBaseline = monoValue ?? liveMono;

        const pctVsMono = percentVsMono(coreclrValue, monoBaseline);
        const pctEagerVsMono = percentVsMono(coreclrEagerValue, monoBaseline);
        const pctVsLiveCoreclr = percentVsMono(coreclrValue, liveCoreclr);
        const pctEagerVsLiveCoreclr = percentVsMono(coreclrEagerValue, liveCoreclr);

        const shortLabel = expCoreclrPreset === metric.coreclrPreset && effectiveOverride === 'auto'
            ? 'Exp CoreCLR'
            : `Exp CoreCLR (${expCoreclrPreset})`;

        const overlay: FocusMetricExperimentOverlay = {
            experimentId: bundle.experimentId,
            shortLabel,
            coreclrPreset: expCoreclrPreset,
            monoPreset: monoValue !== null ? metric.monoPreset : null,
            coreclrValue,
            coreclrEagerValue,
            monoValue,
            percentValue: pctVsMono,
            percentBaselineKind: pctVsMono === null ? null : monoValue !== null ? 'experiment-mono' : 'live-mono',
            deltaVsLiveCoreclr: pctVsLiveCoreclr === null ? null : comparisonLabel(pctVsLiveCoreclr, metric.unit),
            deltaEagerVsLiveCoreclr: pctEagerVsLiveCoreclr === null ? null : comparisonLabel(pctEagerVsLiveCoreclr, metric.unit),
            deltaVsLiveMono: pctVsMono === null ? null : comparisonLabel(pctVsMono, metric.unit),
            deltaEagerVsLiveMono: pctEagerVsMono === null ? null : comparisonLabel(pctEagerVsMono, metric.unit),
            replicas: coreclrCell?.replicas ?? null,
            measuredAt: coreclrCell?.measuredAt ?? bundle.createdAt,
        };

        return {
            ...metric,
            experiment: overlay,
        };
    });

    return {
        ...report,
        experiment: summary,
        metrics,
    };
}

function sourceSection(title: string, plan: FocusExperimentSourcePlan): FocusDetailSection {
    const rows: FocusDetailRow[] = [
        {
            label: 'Base source',
            value: `${plan.base.repo}@${plan.base.ref} (${plan.base.commit.slice(0, 12)})`,
            href: safeHttpsUrl(plan.base.url, `https://github.com/${plan.base.repo}/commit/${plan.base.commit}`),
        },
    ];
    if (plan.base.commitMessage) {
        rows.push({ label: 'Base subject', value: plan.base.commitMessage });
    }
    plan.overlays.forEach((overlay, idx) => {
        const prefix = overlay.kind === 'pr' && overlay.prNumber
            ? `Overlay ${idx + 1} (PR #${overlay.prNumber})`
            : `Overlay ${idx + 1} (${overlay.ref})`;
        const desc = overlay.title
            ? `${overlay.title} · ${overlay.commit.slice(0, 12)}`
            : `${overlay.repo}@${overlay.commit.slice(0, 12)}`;
        rows.push({
            label: prefix,
            value: desc,
            href: safeHttpsUrl(overlay.url, `https://github.com/${overlay.repo}/commit/${overlay.commit}`),
        });
    });
    if (plan.mergedCommit) {
        rows.push({ label: 'Composed tree SHA', value: plan.mergedCommit });
    }
    return { title, rows };
}

export function focusExperimentDetail(report: FocusReport, bundle: FocusExperimentBundle): FocusPointDetail {
    const overviewRows: FocusDetailRow[] = [
        { label: 'Experiment ID', value: bundle.experimentId },
        { label: 'Title', value: bundle.title },
        ...(bundle.note ? [{ label: 'Note', value: bundle.note }] : []),
        { label: 'Created (UTC)', value: bundle.createdAt.replace('T', ' ').replace(/\.\d+Z$/, ' UTC') },
        { label: 'Anchor SDK', value: bundle.sdkVersion },
        { label: 'Target framework', value: bundle.bundledFrameworkTfm || 'Not recorded' },
        { label: 'Host BCL overlay', value: bundle.includeHostRuntime ? 'Enabled (host clr+libs)' : 'No (browser-wasm target only)' },
    ];
    const switches = Object.entries(bundle.hostRuntimeSwitches ?? {});
    if (switches.length > 0) {
        overviewRows.push({
            label: 'Host runtime switches',
            value: switches.map(([k, v]) => `${k}=${v}`).join('; '),
        });
    }
    const safeRunUrl = optionalSafeHttpUrl(bundle.workflow?.runUrl);
    if (safeRunUrl) {
        overviewRows.push({
            label: 'GitHub Actions run',
            value: bundle.workflow?.runId ? `Run #${bundle.workflow.runId}` : safeRunUrl,
            href: safeRunUrl,
        });
    }
    if (bundle.workflow?.harnessSha) {
        const repo = bundle.workflow.repository || 'Blazor-Playground/macro-benchmarks';
        overviewRows.push({
            label: 'Harness commit',
            value: bundle.workflow.harnessSha,
            href: `https://github.com/${repo}/commit/${bundle.workflow.harnessSha}`,
        });
    }

    const metricRows: FocusDetailRow[] = report.metrics.flatMap(metric => {
        const exp = metric.experiment;
        const expText = exp ? formatFocusValue(exp.coreclrValue, metric) : 'Not available';
        const liveText = formatFocusValue(metric.latest?.coreclr ?? null, metric);
        const delta = exp?.deltaVsLiveCoreclr
            ? ` (${signedPercent(exp.deltaVsLiveCoreclr.value)} vs live CoreCLR)`
            : '';
        const rows: FocusDetailRow[] = [{
            label: `${metric.title} (${exp?.coreclrPreset ?? metric.coreclrPreset})`,
            value: `${expText} vs live ${liveText}${delta}`,
        }];
        if (exp && isPositive(exp.coreclrEagerValue ?? null)) {
            const eagerText = formatFocusValue(exp.coreclrEagerValue ?? null, metric);
            const eagerDelta = exp.deltaEagerVsLiveCoreclr
                ? ` (${signedPercent(exp.deltaEagerVsLiveCoreclr.value)} vs live CoreCLR)`
                : '';
            rows.push({
                label: `${metric.title} eager (${exp.coreclrPreset})`,
                value: `${eagerText} vs live ${liveText}${eagerDelta}`,
            });
        }
        return rows;
    });

    const sections: FocusDetailSection[] = [
        { title: 'Experiment overview', rows: overviewRows },
        { title: `Horizontal overlay metrics (${report.app})`, rows: metricRows },
    ];

    if (bundle.sources.coreclr) sections.push(sourceSection('CoreCLR source composition', bundle.sources.coreclr));
    if (bundle.sources.sdk) sections.push(sourceSection('SDK StaticWebAssets composition', bundle.sources.sdk));
    if (bundle.sources.aspnetcore) sections.push(sourceSection('ASP.NET Core composition', bundle.sources.aspnetcore));
    if (bundle.sources.mono) sections.push(sourceSection('Mono control source', bundle.sources.mono));

    const appCells = bundle.cells.filter(c => c.app === report.app);
    const formatEnv = (env: { os: string; arch: string; cpu?: string }) =>
        `${env.os} · ${env.arch}${env.cpu ? ` · ${env.cpu}` : ''}`;
    const envRows: FocusDetailRow[] = [];
    const buildHosts = [...new Set(appCells.map(c => c.buildEnvironment).filter((e): e is NonNullable<typeof e> => Boolean(e)).map(formatEnv))];
    if (buildHosts.length > 0) {
        envRows.push({ label: 'Build host', value: buildHosts.join('; ') });
    }
    for (const cell of appCells) {
        const list = cell.environments?.length ? cell.environments : cell.environment ? [cell.environment] : [];
        if (list.length === 0) continue;
        const counts = new Map<string, number>();
        for (const env of list) {
            const formatted = formatEnv(env);
            counts.set(formatted, (counts.get(formatted) ?? 0) + 1);
        }
        const summaryText = [...counts.entries()]
            .map(([desc, n]) => list.length > 1 ? `${n}× ${desc}` : desc)
            .join('; ');
        envRows.push({ label: `${cell.runtime}/${cell.preset} (${cell.profile})`, value: summaryText });
    }
    if (envRows.length > 0) {
        sections.push({ title: `Execution environments (${report.app})`, rows: envRows });
    }

    if (bundle.artifacts?.length) {
        sections.push({
            title: 'Verified artifact digests',
            rows: bundle.artifacts.map(art => ({
                label: art.logicalName,
                value: `${art.treeSha256.slice(0, 16)}…${art.fileCount !== undefined ? ` (${art.fileCount} files)` : ''}`,
            })),
        });
    }

    return {
        title: bundle.title,
        subtitle: `Experiment ${bundle.experimentId} · SDK ${bundle.sdkVersion}`,
        sections,
    };
}
