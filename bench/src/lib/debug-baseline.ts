import type { SdkInfo } from '../context.js';
import {
    debugKeys, DEBUG_METHOD, summarizeMonoBaseline, validateDebugBatch, type DebugBatch, type DebugMonoBaselineRuntime,
} from './debug-results.js';

const ROOT = 'https://blazor-playground.github.io/macro-benchmarks/data/views/debug/';

export async function publishedDebugHistory(apps: readonly string[], request: typeof fetch = fetch): Promise<{
    generation: string | null; batches: DebugBatch[];
}> {
    const json = async (path: string) => {
        const response = await request(new URL(path, ROOT), { signal: AbortSignal.timeout(60_000), cache: 'no-store' });
        if (path === 'index.json' && response.status === 404) return undefined;
        if (!response.ok) throw new Error(`Dev-loop baseline ${path}: HTTP ${response.status}`);
        return response.json();
    };
    const index = await json('index.json');
    if (index === undefined) return { generation: null, batches: [] };
    if (!index || index.schemaVersion !== 1 || typeof index.generation !== 'string'
        || !/^[a-f0-9]{64}$/.test(index.generation) || !Array.isArray(index.apps)) {
        throw new Error('Invalid dev-loop baseline index');
    }
    const batches: DebugBatch[] = [];
    for (const app of apps) {
        const resource = index.apps.find((entry: { id: string }) => entry.id === app);
        if (!resource) continue;
        if (resource.file !== `generations/${index.generation}/${app}.json`) throw new Error('Invalid dev-loop baseline path');
        const payload = await json(resource.file);
        if (payload?.schemaVersion !== 1 || payload.generation !== index.generation
            || payload.app !== app || !Array.isArray(payload.batches)) throw new Error('Inconsistent dev-loop baseline generation');
        for (const batch of payload.batches) {
            validateDebugBatch(batch);
            if (batch.app !== app) throw new Error('Dev-loop baseline app does not match its resource');
            batches.push(batch);
        }
    }
    if (new Set(batches.map(batch => batch.id)).size !== batches.length) throw new Error('Duplicate dev-loop baseline batch');
    return { generation: index.generation, batches };
}

export function isMonoBaselineSource(batch: DebugBatch): boolean {
    const mono = batch.runtimes.mono;
    return batch.preset === 'dev-loop' && batch.methodology === DEBUG_METHOD && !batch.smoke && !batch.monoBaseline
        && batch.monoFallback?.branch === 'release/11.0' && batch.environment.controlled
        && /^11\.0\.\d+$/.test(mono.sdk?.version ?? '') && /^11\.0\.\d+$/.test(mono.sdk?.runtimePackVersion ?? '')
        && mono.properties.Configuration === 'Debug' && mono.properties.TargetFramework === 'net11.0'
        && debugKeys(batch.app).every(key => {
            const metric = mono.measurements[key];
            return key === 'havit-walkthrough' && batch.app === 'empty-blazor' ? metric?.status === 'unsupported-app'
                : metric?.status === 'ok' && metric.requested >= 5;
        });
}

export function monoBaselineCohort(batch: DebugBatch): string {
    const mono = batch.runtimes.mono, sdk = mono.sdk;
    const properties = Object.fromEntries(Object.entries(mono.properties)
        .filter(([key]) => !['RunCommand', 'RunArguments', 'RuntimePackDir'].includes(key))
        .sort(([a], [b]) => a.localeCompare(b)));
    return JSON.stringify([
        batch.app, batch.source.appDigest, sdk?.version, sdk?.runtimePackVersion, sdk?.runtimeHash, sdk?.sdkHash, batch.environment.arch,
        properties, batch.environment.policy, batch.environment.headless, batch.environment.browserChannel,
    ]);
}

export function selectMonoBaseline(batches: readonly DebugBatch[], app: string, appDigest: string,
    sdk: SdkInfo, rid: string): DebugBatch[] {
    const candidates = batches.filter(batch => isMonoBaselineSource(batch) && batch.app === app
        && batch.source.appDigest === appDigest && batch.runtimes.mono.sdk!.version === sdk.sdkVersion
        && batch.runtimes.mono.sdk!.runtimePackVersion === sdk.runtimePackVersion
        && batch.runtimes.mono.sdk!.runtimeHash === sdk.runtimeGitHash
        && batch.runtimes.mono.sdk!.sdkHash === sdk.sdkGitHash
        && batch.runtimes.mono.properties.NETCoreSdkRuntimeIdentifier === rid
        && batch.environment.arch === rid.split('-').at(-1) && Date.parse(batch.measuredAt) <= Date.now())
        .sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt) || b.id.localeCompare(a.id));
    if (!candidates.length) return [];
    const cohort = monoBaselineCohort(candidates[0]);
    return candidates.filter(batch => monoBaselineCohort(batch) === cohort).slice(0, 10);
}

export function createMonoBaseline(sources: readonly DebugBatch[], generation: string): DebugMonoBaselineRuntime {
    if (sources.length !== 10) throw new Error('A Mono baseline requires ten actual source runs');
    const cohort = monoBaselineCohort(sources[0]);
    if (new Set(sources.map(source => source.id)).size !== sources.length
        || sources.some(source => !isMonoBaselineSource(source) || monoBaselineCohort(source) !== cohort)) {
        throw new Error('A Mono baseline requires distinct, compatible current-policy source runs');
    }
    const mono = sources[0].runtimes.mono;
    const keys = debugKeys(sources[0].app);
    const baseline: DebugMonoBaselineRuntime['baseline'] = {
        generation, outlierFilter: 'tukey-1.5-iqr', appDigest: sources[0].source.appDigest, methodology: DEBUG_METHOD,
        runs: sources.map(source => ({
            id: source.id, measuredAt: source.measuredAt,
            environment: {
                os: source.environment.os,
                arch: source.environment.arch,
                ...(source.environment.cpu && source.environment.cpu !== 'unknown' ? { cpu: source.environment.cpu } : {}),
            },
            values: Object.fromEntries(keys.map(key => [key, source.runtimes.mono.measurements[key]!.valueMs])) as DebugMonoBaselineRuntime['baseline']['runs'][number]['values'],
        })),
    };
    return {
        sdk: { ...mono.sdk! }, properties: { ...mono.properties }, baseline,
        measurements: Object.fromEntries(keys.map(key => [
            key, summarizeMonoBaseline(baseline, key, mono.measurements[key]!.reason),
        ])) as DebugMonoBaselineRuntime['measurements'],
    };
}
