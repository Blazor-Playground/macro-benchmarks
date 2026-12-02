import { comparisonLabel, historyBounds, isPositive, percentVsMono, rollingWindows } from './focus-data.js';
import { DEBUG_METHOD, DEBUG_METRICS, type DebugBatch, type DebugMetricReport, type DebugPublication, type DebugReport } from './debug-types.js';
import type { FocusRange } from './focus-types.js';

function measurementWindows(batches: readonly DebugBatch[], runtime: 'mono' | 'coreclr', key: string) {
    return comparisonWindows(batches, batches.map(batch => {
        const metric = batch.runtimes[runtime].measurements[key];
        return !batch.smoke && !(runtime === 'mono' && batch.monoBaseline)
            && metric?.status === 'ok' && isPositive(metric.valueMs) ? metric.valueMs : null;
    }), runtime !== 'coreclr');
}

function comparisonWindows(batches: readonly DebugBatch[], values: (number | null)[], resetBaseline = true) {
    const source = (batch: DebugBatch) => !resetBaseline ? !!batch.monoFallback
        : batch.monoBaseline ? batch.monoBaseline.runs.map(run => run.id).join(',')
            : batch.monoFallback ? batch.runtimes.mono.sdk!.version : 'paired';
    const result = [];
    for (let start = 0; start < batches.length;) {
        let end = start + 1;
        while (end < batches.length && batches[end].methodology === batches[start].methodology
            && source(batches[end]) === source(batches[start])) end++;
        result.push(...rollingWindows(values.slice(start, end),
            batches.slice(start, end).map(batch => ({ sdkVersion: batch.sdk.version, day: batch.sdk.day! }))));
        start = end;
    }
    return result;
}

function fallbackNote(batch: DebugBatch, key: string): string | null {
    const fallback = batch.monoFallback
        ? `Mono/net11 (SDK ${batch.runtimes.mono.sdk!.version}) vs CoreCLR ${batch.runtimes.coreclr.properties.TargetFramework || '(not collected)'} (SDK ${batch.sdk.version}). Cross-version comparison.`
        : null;
    if (!batch.monoBaseline) return fallback;
    const metric = batch.runtimes.mono.measurements[key];
    const days = batch.monoBaseline.runs.map(source => source.measuredAt.slice(0, 10)).sort();
    if (metric.valueMs === null) return `${fallback} Historical Mono baseline: ${metric.reason}`;
    return `${fallback} Historical Mono mean: ${metric.successful}/${metric.requested} prior runs retained (${days[0]} to ${days.at(-1)} UTC). ${metric.reason} Not a same-runner pair.`;
}

function compilerPolicyNote(batch: DebugBatch): string {
    return batch.methodology === DEBUG_METHOD ? 'Compiler policy v2: private Roslyn compiler reused for edited builds; MSBuild server and node reuse off.'
        : 'Legacy compiler policy v1: compiler state was not verified.';
}

export function buildDebugReport(publication: DebugPublication, app: string, range: FocusRange,
    now = new Date()): DebugReport {
    const bounds = historyBounds(range, now);
    const allBatches = publication.batches.filter(b => b.app === app && b.sdk.day !== null && b.sdk.version.startsWith('12.'))
        .sort((a, b) => a.sdk.day!.localeCompare(b.sdk.day!) || a.sdk.version.localeCompare(b.sdk.version, 'en', { numeric: true })
            || a.measuredAt.localeCompare(b.measuredAt) || a.id.localeCompare(b.id));
    const batches = allBatches.filter(b => b.sdk.day! >= bounds.startDay && b.sdk.day! <= bounds.endDay);
    const metrics: DebugMetricReport[] = DEBUG_METRICS.map(definition => {
        const allPoints: DebugMetricReport['points'] = allBatches.map((batch, position) => {
            const mono = batch.runtimes.mono.measurements[definition.key];
            const coreclr = batch.runtimes.coreclr.measurements[definition.key];
            const note = fallbackNote(batch, definition.key);
            const paired = batch.environment.controlled || batch.environment.comparisonScope === 'local-paired' || !!batch.monoBaseline;
            const match = !batch.smoke && paired && mono?.status === 'ok' && coreclr?.status === 'ok'
                && (batch.runtimes.mono.properties.TargetFramework === batch.runtimes.coreclr.properties.TargetFramework
                    || !!batch.monoFallback);
            const percent = match ? percentVsMono(coreclr.valueMs, mono.valueMs) : null;
            return {
                observation: {
                    sdkVersion: batch.sdk.version, day: batch.sdk.day!,
                    sdkGitHash: batch.sdk.sdkHash,
                    sdkCommitDateTime: batch.sdk.sdkCommitDateTime,
                    runtimeGitHash: batch.sdk.runtimeHash,
                    runtimePackVersion: batch.sdk.runtimePackVersion,
                    runtimeCommitDateTime: batch.sdk.runtimeCommitDateTime,
                    vmrGitHash: batch.sdk.vmrHash,
                    vmrCommitDateTime: batch.sdk.vmrCommitDateTime,
                    runtimeCommitAuthor: null,
                    runtimeCommitMessage: null,
                    measuredAt: batch.measuredAt,
                    sourceId: batch.id,
                }, position,
                environments: {
                    mono: batch.monoBaseline ? batch.monoBaseline.runs.filter(source => !mono.excludedBatchIds?.includes(source.id)).map(source => source.environment)
                        : [{ os: batch.environment.os, arch: batch.environment.arch }],
                    coreclr: [{ os: batch.environment.os, arch: batch.environment.arch }],
                },
                mono: mono?.valueMs ?? null, coreclr: coreclr?.valueMs ?? null, percent,
                issue: [compilerPolicyNote(batch), match || batch.monoBaseline ? note : 'No complete same-batch paired measurement']
                    .filter(Boolean).join(' '),
                ...(batch.monoBaseline ? { monoBaselineNote: note!, monoFixed: true } : {}),
                monoWindow: null, coreclrWindow: null, percentWindow: null,
            };
        });
        const monoWindows = measurementWindows(allBatches, 'mono', definition.key);
        const coreclrWindows = measurementWindows(allBatches, 'coreclr', definition.key);
        const percentWindows = comparisonWindows(allBatches, allPoints.map(point => point.percent));
        allPoints.forEach((point, index) => {
            point.monoWindow = monoWindows[index] ?? null;
            point.coreclrWindow = coreclrWindows[index] ?? null;
            point.percentWindow = percentWindows[index] ?? null;
        });
        const points = allPoints.filter(point => point.observation.day >= bounds.startDay && point.observation.day <= bounds.endDay);
        points.forEach((point, position) => { point.position = position; });
        const pairIndex = points.map(p => p.percent !== null).lastIndexOf(true);
        const displayIndex = pairIndex >= 0 ? pairIndex : batches.length - 1;
        const batch = batches[displayIndex];
        const fullIndex = batch ? allBatches.indexOf(batch) : -1;
        const latest = points[displayIndex] ?? null;
        const mono = batch?.runtimes.mono.measurements[definition.key], coreclr = batch?.runtimes.coreclr.measurements[definition.key];
        const anyData = points.some(p => isPositive(p.mono) || isPositive(p.coreclr));
        return {
            ...definition, coreclrLabel: 'CoreCLR Debug', monoLabel: 'Mono Debug', points, latest,
            status: pairIndex >= 0 ? 'ready' : anyData ? 'incomplete-pair' : 'unavailable',
            message: batches.length ? 'Comparisons require complete, non-smoke same-runner pairs or a labelled historical Mono baseline. Local experiments do not imply CI or hardware isolation. Unsupported and failed results remain gaps.'
                : 'No SDK12 Debug observations in this SDK date window. Tuned DevLoop history and publish measurements are not substitutes.',
            comparison: pairIndex >= 0 ? comparisonLabel(points[pairIndex].percent!, definition.unit) : null,
            averageComparison: latest?.percentWindow ? comparisonLabel(latest.percentWindow.mean, definition.unit) : null,
            mono: mono ?? null,
            coreclr: coreclr ?? null,
            buildMono: definition.id === 'rebuild' ? batch?.runtimes.mono.measurements['debug-incremental-build'] ?? null : null,
            buildCoreclr: definition.id === 'rebuild' ? batch?.runtimes.coreclr.measurements['debug-incremental-build'] ?? null : null,
            buildMonoAverage: definition.id === 'rebuild' ? measurementWindows(allBatches, 'mono', 'debug-incremental-build')[fullIndex] ?? null : null,
            buildCoreclrAverage: definition.id === 'rebuild' ? measurementWindows(allBatches, 'coreclr', 'debug-incremental-build')[fullIndex] ?? null : null,
            sdk: batch?.sdk.version ?? null, day: batch?.sdk.day ?? null, measuredAt: batch?.measuredAt ?? null,
            olderPair: pairIndex >= 0 && pairIndex < batches.length - 1,
            smoke: batch?.smoke ?? false, controlled: batch?.environment.controlled ?? false,
            localPaired: batch?.environment.comparisonScope === 'local-paired',
            reusedMono: !!batch?.monoBaseline,
            comparisonNote: batch ? [compilerPolicyNote(batch), fallbackNote(batch, definition.key)].filter(Boolean).join(' ') : null,
        };
    });
    return {
        app, apps: [...new Set(['empty-blazor', 'havit-bootstrap', ...publication.index.apps.map(a => a.id)])],
        range, ...bounds, lastUpdated: publication.index.lastUpdated,
        rawDataPath: publication.index.apps.some(a => a.id === app)
            ? `data/views/debug/${publication.index.apps.find(a => a.id === app)!.file}` : null,
        metrics,
    };
}
