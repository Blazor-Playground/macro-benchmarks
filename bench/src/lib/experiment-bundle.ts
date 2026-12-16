import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BenchContext, MeasurementEnvironment } from '../context.js';
import {
    EXPERIMENT_ID_PATTERN,
    type ComposedSourcePlan,
    validateExperimentId,
} from './experiment-sources.js';
import { mergeReplicaMetrics } from '../stages/transform-views.js';

export interface ExperimentWorkflowProvenance {
    repository: string;
    runId?: number;
    runAttempt?: number;
    runUrl?: string;
    harnessSha?: string;
}

export interface ExperimentArtifactProvenance {
    logicalName: string;
    treeSha256: string;
    fileCount?: number;
    totalBytes?: number;
}

export interface ExperimentCell {
    app: string;
    runtime: 'coreclr' | 'mono';
    preset: 'default-publish' | 'no-workload' | 'native-relink' | 'aot' | 'r2r-pgo' | 'r2r-split';
    profile: 'desktop' | 'mobile';
    engine: 'chrome' | 'firefox';
    metrics: Record<string, number>;
    replicas: number;
    measuredAt?: string;
    environment?: MeasurementEnvironment;
    environments?: MeasurementEnvironment[];
    buildEnvironment?: MeasurementEnvironment;
}

export interface ExperimentBundle {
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
    workflow?: ExperimentWorkflowProvenance;
    sources: {
        coreclr?: ComposedSourcePlan;
        mono?: ComposedSourcePlan;
        sdk?: ComposedSourcePlan;
        aspnetcore?: ComposedSourcePlan;
    };
    includeHostRuntime?: boolean;
    hostRuntimeSwitches?: Record<string, boolean>;
    artifacts?: ExperimentArtifactProvenance[];
    cells: ExperimentCell[];
}

interface RawResultFile {
    meta: {
        app: string;
        runtime: string;
        preset: string;
        profile: string;
        engine: string;
        sdkVersion?: string;
        benchmarkDateTime?: string;
        environment?: MeasurementEnvironment;
        buildEnvironment?: MeasurementEnvironment;
        experimental?: boolean;
        experimentId?: string;
        [key: string]: unknown;
    };
    metrics: Record<string, number>;
    rawSamples?: Record<string, number[]>;
}

const VALID_RUNTIMES = new Set(['coreclr', 'mono']);
const VALID_PRESETS = new Set(['default-publish', 'no-workload', 'native-relink', 'aot', 'r2r-pgo', 'r2r-split']);
const VALID_PROFILES = new Set(['desktop', 'mobile']);
const VALID_ENGINES = new Set(['chrome', 'firefox']);

export function mergeExperimentReplicas(
    replicas: { metrics: Record<string, number>; rawSamples?: Record<string, number[]> }[],
): Record<string, number> {
    const merged = replicas.length === 1 ? replicas[0].metrics : mergeReplicaMetrics(replicas);
    const clean: Record<string, number> = {};
    for (const [key, value] of Object.entries(merged)) {
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
            clean[key] = Math.round(value);
        }
    }
    return clean;
}

export function validateExperimentBundle(raw: unknown, expectedExperimentId?: string): ExperimentBundle {
    if (!raw || typeof raw !== 'object') {
        throw new Error('Invalid experiment bundle: expected a JSON object.');
    }
    const bundle = raw as Partial<ExperimentBundle>;
    if (bundle.schemaVersion !== 1) {
        throw new Error(`Unsupported experiment bundle schemaVersion '${String(bundle.schemaVersion)}'; expected 1.`);
    }
    if (bundle.kind !== 'macro-benchmarks-experiment' || bundle.experimental !== true) {
        throw new Error('Invalid experiment bundle: kind must be macro-benchmarks-experiment with experimental: true.');
    }
    if (typeof bundle.experimentId !== 'string' || !EXPERIMENT_ID_PATTERN.test(bundle.experimentId)) {
        throw new Error(`Invalid experimentId '${String(bundle.experimentId)}'.`);
    }
    if (expectedExperimentId && bundle.experimentId !== expectedExperimentId) {
        throw new Error(`Experiment bundle ID '${bundle.experimentId}' does not match expected '${expectedExperimentId}'.`);
    }
    if (typeof bundle.title !== 'string' || !bundle.title.trim()) {
        throw new Error('Invalid experiment bundle: missing title.');
    }
    if (typeof bundle.createdAt !== 'string' || !Number.isFinite(Date.parse(bundle.createdAt))) {
        throw new Error('Invalid experiment bundle: createdAt must be a valid ISO timestamp.');
    }
    if (typeof bundle.sdkVersion !== 'string' || !bundle.sdkVersion.trim()) {
        throw new Error('Invalid experiment bundle: missing sdkVersion.');
    }
    if (bundle.workflow?.runUrl !== undefined) {
        if (typeof bundle.workflow.runUrl !== 'string' || !/^https?:\/\//i.test(bundle.workflow.runUrl)) {
            throw new Error('Invalid experiment bundle: workflow.runUrl must be an http(s) URL.');
        }
    }
    if (!bundle.sources || typeof bundle.sources !== 'object') {
        throw new Error('Invalid experiment bundle: missing sources object.');
    }
    if (!Array.isArray(bundle.cells) || bundle.cells.length === 0) {
        throw new Error('Invalid experiment bundle: cells must be a non-empty array.');
    }

    const seenCells = new Set<string>();
    for (const cell of bundle.cells) {
        if (!cell || typeof cell !== 'object') {
            throw new Error('Invalid experiment cell.');
        }
        if (typeof cell.app !== 'string' || !cell.app) {
            throw new Error('Invalid experiment cell: missing app.');
        }
        if (!VALID_RUNTIMES.has(cell.runtime)) {
            throw new Error(`Invalid experiment cell runtime '${String(cell.runtime)}'.`);
        }
        if (!VALID_PRESETS.has(cell.preset)) {
            throw new Error(`Invalid experiment cell preset '${String(cell.preset)}'.`);
        }
        if (!VALID_PROFILES.has(cell.profile)) {
            throw new Error(`Invalid experiment cell profile '${String(cell.profile)}'.`);
        }
        if (!VALID_ENGINES.has(cell.engine)) {
            throw new Error(`Invalid experiment cell engine '${String(cell.engine)}'.`);
        }
        const key = `${cell.app}|${cell.runtime}|${cell.preset}|${cell.profile}|${cell.engine}`;
        if (seenCells.has(key)) {
            throw new Error(`Duplicate experiment cell '${key}'.`);
        }
        seenCells.add(key);

        if (!cell.metrics || typeof cell.metrics !== 'object') {
            throw new Error(`Invalid metrics map in cell '${key}'.`);
        }
        const entries = Object.entries(cell.metrics);
        if (entries.length === 0) {
            throw new Error(`Experiment cell '${key}' has no metrics.`);
        }
        for (const [metricKey, metricValue] of entries) {
            if (typeof metricValue !== 'number' || !Number.isFinite(metricValue) || metricValue <= 0) {
                throw new Error(`Invalid metric '${metricKey}' value '${String(metricValue)}' in cell '${key}'.`);
            }
        }
        if (!Number.isInteger(cell.replicas) || cell.replicas < 1) {
            throw new Error(`Invalid replica count '${String(cell.replicas)}' in cell '${key}'.`);
        }
        const checkEnv = (env: unknown, label: string) => {
            if (!env || typeof env !== 'object' || Array.isArray(env)) {
                throw new Error(`Invalid ${label} in cell '${key}'.`);
            }
            const rec = env as Record<string, unknown>;
            if (typeof rec.os !== 'string' || !rec.os || typeof rec.arch !== 'string' || !rec.arch
                || (rec.cpu !== undefined && (typeof rec.cpu !== 'string' || !rec.cpu))) {
                throw new Error(`Invalid ${label} fields in cell '${key}'.`);
            }
        };
        if (cell.environment !== undefined) checkEnv(cell.environment, 'environment');
        if (cell.buildEnvironment !== undefined) checkEnv(cell.buildEnvironment, 'buildEnvironment');
        if (cell.environments !== undefined) {
            if (!Array.isArray(cell.environments) || cell.environments.length === 0) {
                throw new Error(`Invalid environments list in cell '${key}'.`);
            }
            for (const env of cell.environments) checkEnv(env, 'environments[]');
        }
    }

    return bundle as ExperimentBundle;
}

const SKIP_JSON_FILES = new Set([
    'build-manifest.json',
    'build-report.json',
    'sdk-info.json',
    'index.json',
    'experiment.json',
    'toolchain-manifest.json',
    'overlay-manifest.json',
    'benchmark-source.json',
]);

export async function findExperimentResultFiles(dir: string): Promise<string[]> {
    const out: string[] = [];
    const entries = await readdir(dir, { recursive: true, withFileTypes: true });
    for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        if (SKIP_JSON_FILES.has(entry.name) || entry.name.startsWith('debug-')) continue;
        const parentPath = entry.parentPath || entry.path;
        out.push(join(parentPath, entry.name));
    }
    return out.sort();
}

export async function buildExperimentBundleFromResults(options: {
    ctx: BenchContext;
    resultsDir: string;
    expectedBuildCells?: Array<{ app: string; runtime: string; preset: string }>;
    harnessSha?: string;
}): Promise<{ bundle: ExperimentBundle; rawFiles: Array<{ path: string; sha256: string }> }> {
    const { ctx, resultsDir } = options;
    if (!ctx.experimental) {
        throw new Error('buildExperimentBundleFromResults requires ctx.experimental === true.');
    }
    const experimentId = validateExperimentId(ctx.experimentId || '');
    if (!ctx.sdkInfo?.sdkVersion) {
        throw new Error('buildExperimentBundleFromResults requires resolved ctx.sdkInfo.');
    }

    const files = await findExperimentResultFiles(resultsDir);
    if (files.length === 0) {
        throw new Error(`No measurement result JSON files found in ${resultsDir}`);
    }

    const rawFiles: Array<{ path: string; sha256: string }> = [];
    const groups = new Map<string, {
        app: string;
        runtime: 'coreclr' | 'mono';
        preset: 'default-publish' | 'no-workload' | 'native-relink' | 'aot' | 'r2r-pgo' | 'r2r-split';
        profile: 'desktop' | 'mobile';
        engine: 'chrome' | 'firefox';
        measuredAt?: string;
        environment?: MeasurementEnvironment;
        environments: MeasurementEnvironment[];
        buildEnvironment?: MeasurementEnvironment;
        replicas: Array<{ metrics: Record<string, number>; rawSamples?: Record<string, number[]> }>;
    }>();

    for (const filePath of files) {
        const rawText = await readFile(filePath, 'utf8');
        const sha256 = createHash('sha256').update(rawText).digest('hex');
        rawFiles.push({ path: filePath, sha256 });

        const parsed = JSON.parse(rawText) as RawResultFile;
        if (!parsed?.meta || !parsed?.metrics) continue;
        const m = parsed.meta;

        if (m.experimentId && m.experimentId !== experimentId) {
            throw new Error(
                `Result file ${filePath} belongs to experiment '${m.experimentId}', expected '${experimentId}'.`,
            );
        }
        if (!VALID_RUNTIMES.has(m.runtime) || !VALID_PRESETS.has(m.preset)
            || !VALID_PROFILES.has(m.profile) || !VALID_ENGINES.has(m.engine)) {
            continue;
        }

        const key = `${m.app}|${m.runtime}|${m.preset}|${m.profile}|${m.engine}`;
        let group = groups.get(key);
        if (!group) {
            group = {
                app: m.app,
                runtime: m.runtime as 'coreclr' | 'mono',
                preset: m.preset as 'default-publish' | 'no-workload' | 'native-relink' | 'aot' | 'r2r-pgo' | 'r2r-split',
                profile: m.profile as 'desktop' | 'mobile',
                engine: m.engine as 'chrome' | 'firefox',
                measuredAt: m.benchmarkDateTime,
                environment: m.environment,
                environments: [],
                buildEnvironment: m.buildEnvironment,
                replicas: [],
            };
            groups.set(key, group);
        } else {
            if (m.benchmarkDateTime && (!group.measuredAt || m.benchmarkDateTime > group.measuredAt)) {
                group.measuredAt = m.benchmarkDateTime;
            }
            group.environment ??= m.environment;
            group.buildEnvironment ??= m.buildEnvironment;
        }
        if (m.environment) group.environments.push(m.environment);
        group.replicas.push({ metrics: parsed.metrics, rawSamples: parsed.rawSamples });
    }

    if (options.expectedBuildCells?.length) {
        for (const expected of options.expectedBuildCells) {
            if (!VALID_RUNTIMES.has(expected.runtime) || !VALID_PRESETS.has(expected.preset)) continue;
            const hasAnyProfile = [...groups.values()].some(
                g => g.app === expected.app && g.runtime === expected.runtime && g.preset === expected.preset,
            );
            if (!hasAnyProfile) {
                throw new Error(
                    `Incomplete experiment: missing measurement results for built cell ${expected.app}/${expected.runtime}/${expected.preset}.`,
                );
            }
        }
    }

    const cells: ExperimentCell[] = [...groups.values()]
        .map(group => ({
            app: group.app,
            runtime: group.runtime,
            preset: group.preset,
            profile: group.profile,
            engine: group.engine,
            metrics: mergeExperimentReplicas(group.replicas),
            replicas: group.replicas.length,
            ...(group.measuredAt ? { measuredAt: group.measuredAt } : {}),
            ...(group.environment ? { environment: group.environment } : {}),
            ...(group.environments.length > 0 ? { environments: group.environments } : {}),
            ...(group.buildEnvironment ? { buildEnvironment: group.buildEnvironment } : {}),
        }))
        .sort((a, b) =>
            a.app.localeCompare(b.app)
            || a.runtime.localeCompare(b.runtime)
            || a.preset.localeCompare(b.preset)
            || a.profile.localeCompare(b.profile)
            || a.engine.localeCompare(b.engine));

    const monoSource = ctx.sdkInfo.runtimeSources?.mono;
    const coreclrPlan: ComposedSourcePlan | undefined = ctx.composedSources?.runtime
        ?? (ctx.sdkInfo.runtimeSources?.coreclr
            ? {
                component: 'runtime',
                base: {
                    repo: ctx.sdkInfo.runtimeSources.coreclr.repo,
                    ref: ctx.sdkInfo.runtimeSources.coreclr.ref,
                    commit: ctx.sdkInfo.runtimeSources.coreclr.commit,
                    committedAt: ctx.sdkInfo.runtimeSources.coreclr.committedAt,
                    commitAuthor: ctx.sdkInfo.runtimeSources.coreclr.commitAuthor,
                    commitMessage: ctx.sdkInfo.runtimeSources.coreclr.commitMessage,
                    url: `https://github.com/${ctx.sdkInfo.runtimeSources.coreclr.repo}/commit/${ctx.sdkInfo.runtimeSources.coreclr.commit}`,
                },
                overlays: [],
                mergedCommit: ctx.sdkInfo.runtimeSources.coreclr.commit,
            }
            : undefined);

    const monoPlan: ComposedSourcePlan | undefined = monoSource
        ? {
            component: 'runtime',
            base: {
                repo: monoSource.repo,
                ref: monoSource.ref,
                commit: monoSource.commit,
                committedAt: monoSource.committedAt,
                commitAuthor: monoSource.commitAuthor,
                commitMessage: monoSource.commitMessage,
                url: `https://github.com/${monoSource.repo}/commit/${monoSource.commit}`,
            },
            overlays: [],
            mergedCommit: monoSource.commit,
        }
        : undefined;

    const artifacts: ExperimentArtifactProvenance[] = [];
    for (const entry of ctx.buildManifest ?? []) {
        if (entry.integrity.treeSha256) {
            artifacts.push({
                logicalName: `publish:${entry.app}/${entry.runtime}/${entry.preset}`,
                treeSha256: entry.integrity.treeSha256,
                fileCount: entry.integrity.fileCount,
                totalBytes: entry.integrity.totalBytes,
            });
        }
    }

    const runIdNum = ctx.ciRunId ? Number(ctx.ciRunId) : undefined;
    const repo = ctx.repo || 'Blazor-Playground/macro-benchmarks';
    const workflow: ExperimentWorkflowProvenance | undefined = (runIdNum && Number.isFinite(runIdNum)) || options.harnessSha
        ? {
            repository: repo,
            ...(runIdNum && Number.isFinite(runIdNum) ? {
                runId: runIdNum,
                runUrl: `https://github.com/${repo}/actions/runs/${runIdNum}`,
            } : {}),
            ...(options.harnessSha ? { harnessSha: options.harnessSha } : {}),
        }
        : undefined;

    const switches = ctx.hostRuntimeSwitches && Object.keys(ctx.hostRuntimeSwitches).length > 0
        ? ctx.hostRuntimeSwitches
        : undefined;

    const bundle = validateExperimentBundle({
        schemaVersion: 1,
        kind: 'macro-benchmarks-experiment',
        experimental: true,
        experimentId,
        title: (ctx.experimentTitle || experimentId).trim(),
        ...(ctx.experimentNote?.trim() ? { note: ctx.experimentNote.trim() } : {}),
        createdAt: new Date().toISOString(),
        sdkVersion: ctx.sdkInfo.sdkVersion,
        sdkGitHash: ctx.sdkInfo.sdkGitHash,
        runtimeGitHash: ctx.sdkInfo.runtimeGitHash,
        aspnetCoreGitHash: ctx.sdkInfo.aspnetCoreGitHash,
        vmrGitHash: ctx.sdkInfo.vmrGitHash,
        bundledFrameworkTfm: ctx.sdkInfo.bundledFrameworkTfm ?? null,
        ...(workflow ? { workflow } : {}),
        sources: {
            ...(coreclrPlan ? { coreclr: coreclrPlan } : {}),
            ...(monoPlan ? { mono: monoPlan } : {}),
            ...(ctx.composedSources?.sdk ? { sdk: ctx.composedSources.sdk } : {}),
            ...(ctx.composedSources?.aspnetcore ? { aspnetcore: ctx.composedSources.aspnetcore } : {}),
        },
        ...(ctx.hostRuntimeBuildRequired || ctx.hostRuntimeOverlayDir ? { includeHostRuntime: true } : {}),
        ...(switches ? { hostRuntimeSwitches: switches } : {}),
        ...(artifacts.length > 0 ? { artifacts } : {}),
        cells,
    }, experimentId);

    return { bundle, rawFiles };
}
