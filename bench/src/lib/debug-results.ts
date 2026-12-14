import { createHash } from 'node:crypto';
import { debugWalkthroughKey, type DebugWalkthroughKey } from './debug-apps.js';
import { median, sortedMedian } from './stats.js';

export const LEGACY_DEBUG_METHOD = 'debug-sdk-defaults-v1';
export const DEBUG_METHOD = 'debug-sdk-defaults-v2';
export const DEBUG_COMPILER_PIPE = /^mb-[a-f0-9]{24}$/;
export const DEBUG_SCENARIOS = ['first-run', 'incremental-run', 'rebuild', 'hot-reload', 'walkthrough'] as const;
export type DebugScenario = typeof DEBUG_SCENARIOS[number];
export type DebugRuntime = 'mono' | 'coreclr';
const DEBUG_LIFECYCLE_KEYS = [
    'debug-first-run-to-first-render', 'debug-incremental-run-to-first-render',
    'debug-rebuild-edit-to-render', 'debug-incremental-build', 'debug-hot-reload-edit-to-render',
] as const;
type DebugLifecycleKey = typeof DEBUG_LIFECYCLE_KEYS[number];
export type DebugKey = DebugLifecycleKey | DebugWalkthroughKey;
type DebugValues<T> = Record<DebugLifecycleKey, T> & Partial<Record<DebugWalkthroughKey, T>>;

export function debugKeys(app: string): DebugKey[] {
    return [...DEBUG_LIFECYCLE_KEYS, debugWalkthroughKey(app)];
}
export const DEBUG_OUTCOMES = [
    'ok', 'not-run', 'unsupported-runtime', 'unsupported-app', 'unsupported-edit',
    'build-failed', 'launch-failed', 'transport-failed', 'timeout', 'unexpected-reload',
    'unexpected-restart', 'invalid-sample', 'cancelled',
] as const;
export type DebugOutcome = typeof DEBUG_OUTCOMES[number];

export interface RenderEvidence {
    version: string;
    documentId: string;
    runtimeId: string;
    generation: number;
    counter: number;
    debuggerAttached: boolean;
    metadataUpdates: boolean;
    runtime: DebugRuntime;
}

export interface DebugProcessIdentity { pid: number; birth: string }

export function sameDebugProcess(a?: DebugProcessIdentity | null, b?: DebugProcessIdentity | null): boolean {
    return !!a && !!b && a.pid === b.pid && a.birth === b.birth;
}

export interface DebugCompilerSample {
    server: DebugProcessIdentity | null;
    completed: number;
}

export interface DebugCompilerEvidence {
    pipe: string;
    beforeLaunch?: DebugCompilerSample;
    afterLaunch?: DebugCompilerSample;
    afterEdit?: DebugCompilerSample;
    stopped?: boolean;
}

export interface DebugAttempt {
    trial: number;
    status: DebugOutcome;
    reason: string;
    startedAt: string;
    valueMs: number | null;
    phases: Record<string, number>;
    commands: string[][];
    sourceBefore: string;
    sourceAfter: string;
    before?: RenderEvidence;
    after?: RenderEvidence;
    navigations?: number;
    contextResets?: number;
    hostPidsBefore?: number[];
    hostPidsAfter?: number[];
    properties?: Record<string, string>;
    compiler?: DebugCompilerEvidence;
}

export interface DebugMeasurement {
    status: DebugOutcome | 'partial';
    reason: string;
    requested: number;
    successful: number;
    valueMs: number | null;
    aggregation: 'median' | 'mean';
    excludedBatchIds?: string[];
    attempts: DebugAttempt[];
}

export interface DebugSdk {
    version: string;
    day: string | null;
    sdkHash: string | null;
    sdkCommitDateTime?: string | null;
    runtimeHash: string | null;
    runtimePackVersion?: string | null;
    runtimeCommitDateTime?: string | null;
    aspnetHash: string | null;
    vmrHash: string | null;
    vmrCommitDateTime?: string | null;
}

export interface DebugBatch {
    kind: 'debug-dev-loop';
    schemaVersion: 1;
    methodology: string;
    id: string;
    app: string;
    // "debug" is read-only compatibility for earlier clean-Debug prototype results.
    preset: 'dev-loop' | 'debug';
    configuration: 'Debug';
    measuredAt: string;
    smoke: boolean;
    sdk: DebugSdk;
    monoFallback?: { branch: 'release/11.0'; reason: string };
    monoBaseline?: DebugMonoBaseline;
    source: { harnessSha: string; harnessDigest: string; appDigest: string };
    environment: {
        os: string;
        arch: string;
        cpu: string;
        cpuCount: number;
        memoryBytes: number;
        browser: string;
        browserChannel: string;
        playwright: string;
        node?: string;
        headless: boolean;
        runnerClass: string;
        runnerId: string;
        controlled: boolean;
        comparisonScope?: 'local-paired' | 'ci-paired' | 'historical-baseline';
        policy: string;
    };
    runtimes: Record<DebugRuntime, {
        sdk?: DebugSdk;
        properties: Record<string, string>;
        measurements: DebugValues<DebugMeasurement>;
    }>;
}

export interface DebugMonoBaseline {
    generation: string;
    outlierFilter: 'tukey-1.5-iqr';
    appDigest: string;
    methodology?: typeof DEBUG_METHOD;
    runs: {
        id: string;
        measuredAt: string;
        environment: Pick<DebugBatch['environment'], 'os' | 'arch'>;
        values: DebugValues<number | null>;
    }[];
}

export interface DebugMonoBaselineRuntime {
    sdk: DebugSdk;
    properties: Record<string, string>;
    measurements: DebugValues<DebugMeasurement>;
    baseline: DebugMonoBaseline;
}

export function summarizeMonoBaseline(baseline: DebugMonoBaseline, key: DebugKey,
    unsupportedReason = 'This app has no elapsed-time walkthrough'): DebugMeasurement {
    if (baseline.runs.length !== 10) throw new Error('A Mono baseline requires ten actual source runs');
    const values = baseline.runs.map(run => run.values[key]);
    if (values.every(value => value === null)) {
        return { status: 'unsupported-app', reason: unsupportedReason, requested: values.length,
            successful: 0, valueMs: null, aggregation: 'mean', attempts: [], excludedBatchIds: [] };
    }
    const sorted = values.map(value => value!).sort((a, b) => a - b);
    const q1 = median(sorted.slice(0, 5)), q3 = median(sorted.slice(5));
    const lower = q1 - 1.5 * (q3 - q1), upper = q3 + 1.5 * (q3 - q1);
    const retained = baseline.runs.filter(run => run.values[key]! >= lower && run.values[key]! <= upper);
    const excludedBatchIds = baseline.runs.filter(run => !retained.includes(run)).map(run => run.id);
    return {
        status: 'ok', reason: excludedBatchIds.length ? `${excludedBatchIds.length} outlier run(s) excluded by the 1.5 IQR rule.` : '',
        requested: values.length, successful: retained.length,
        valueMs: retained.reduce((sum, run) => sum + run.values[key]!, 0) / retained.length,
        aggregation: 'mean', attempts: [], excludedBatchIds,
    };
}

export function digest(value: string | Uint8Array): string {
    return createHash('sha256').update(value).digest('hex');
}

export function summarizeDebug(attempts: DebugAttempt[], requested: number): DebugMeasurement {
    const good = attempts.filter(attempt => attempt.status === 'ok');
    if (good.some(attempt => attempt.valueMs === null || !Number.isFinite(attempt.valueMs) || attempt.valueMs <= 0)) {
        throw new Error('Successful Debug attempts require a finite positive duration');
    }
    const status = good.length === requested ? 'ok' : good.length ? 'partial' : attempts[0]?.status ?? 'not-run';
    return {
        status, reason: status === 'ok' ? '' : [...new Set(attempts.filter(a => a.status !== 'ok').map(a => a.reason))].join('; ')
            || (attempts.length ? 'Incomplete sample set' : 'Not requested'),
        requested, successful: good.length, valueMs: sortedMedian(good.map(a => a.valueMs!)),
        aggregation: 'median', attempts,
    };
}

export function emptyDebugMeasurements(requested: number, app: string): DebugValues<DebugMeasurement> {
    return Object.fromEntries(debugKeys(app).map(key => [key, summarizeDebug([], requested)])) as DebugValues<DebugMeasurement>;
}

export function scenarioKeys(scenario: DebugScenario, app: string): DebugKey[] {
    switch (scenario) {
        case 'first-run': return ['debug-first-run-to-first-render'];
        case 'incremental-run': return ['debug-incremental-run-to-first-render'];
        case 'rebuild': return ['debug-rebuild-edit-to-render', 'debug-incremental-build'];
        case 'hot-reload': return ['debug-hot-reload-edit-to-render'];
        case 'walkthrough': return [debugWalkthroughKey(app)];
    }
}

export function hotReloadFailure(before: RenderEvidence, after: RenderEvidence, navigations: number,
    contextResets: number, beforePids: number[], afterPids: number[]): DebugOutcome | null {
    if (navigations || contextResets || before.documentId !== after.documentId) return 'unexpected-reload';
    if (before.runtimeId !== after.runtimeId || !beforePids.length
        || JSON.stringify(beforePids) !== JSON.stringify(afterPids)) return 'unexpected-restart';
    if (after.version !== 'after--0001' || after.generation <= before.generation
        || after.counter !== before.counter || after.counter < 1 || after.debuggerAttached
        || !after.metadataUpdates || after.runtime !== before.runtime) return 'invalid-sample';
    return null;
}

export function allowsSharedCompilation(value: unknown): boolean {
    // The SDK defaults the empty property during the build, not evaluation.
    return typeof value === 'string' && (value === '' || value.toLowerCase() === 'true');
}

export function compilerReused(before: DebugCompilerSample, after: DebugCompilerSample): boolean {
    return sameDebugProcess(before.server, after.server) && after.completed > before.completed;
}

function validCompilerSample(sample?: DebugCompilerSample): sample is DebugCompilerSample {
    return !!sample && Number.isSafeInteger(sample.completed) && sample.completed >= 0
        && (sample.server === null ? sample.completed === 0 : Number.isSafeInteger(sample.server?.pid)
            && sample.server.pid > 0 && typeof sample.server.birth === 'string' && !!sample.server.birth);
}

function validCompilerEvidence(evidence: DebugCompilerEvidence | undefined, key: DebugKey): boolean {
    if (!evidence || typeof evidence.pipe !== 'string' || !DEBUG_COMPILER_PIPE.test(evidence.pipe)
        || evidence.stopped !== true) return false;
    const { beforeLaunch, afterLaunch, afterEdit } = evidence;
    if (!validCompilerSample(beforeLaunch) || beforeLaunch.server !== null || !validCompilerSample(afterLaunch)) return false;
    if (key === 'debug-hot-reload-edit-to-render') return true; // Watch's managed delta is not a Csc server request.
    if (!afterLaunch?.server || afterLaunch.completed === 0) return false;
    if (key !== 'debug-incremental-run-to-first-render' && key !== 'debug-rebuild-edit-to-render' && key !== 'debug-incremental-build') return true;
    return validCompilerSample(afterEdit) && compilerReused(afterLaunch, afterEdit);
}

/** Reject malformed input before any publication can turn failed trials into numbers. */
export function validateDebugBatch(value: unknown): asserts value is DebugBatch {
    const fail = () => { throw new Error('Invalid clean-Debug result schema'); };
    if (!value || typeof value !== 'object') return fail();
    const b = value as DebugBatch;
    if (b.kind !== 'debug-dev-loop' || b.schemaVersion !== 1 || (b.preset !== 'dev-loop' && b.preset !== 'debug') || b.configuration !== 'Debug'
        || typeof b.id !== 'string' || !b.id || typeof b.app !== 'string' || !/^[a-z0-9-]+$/.test(b.app)
        || (b.methodology !== DEBUG_METHOD && b.methodology !== LEGACY_DEBUG_METHOD) || !Number.isFinite(Date.parse(b.measuredAt))
        || typeof b.smoke !== 'boolean' || !validDebugSdk(b.sdk)
        || !b.source || Object.values(b.source).length !== 3 || Object.values(b.source).some(v => typeof v !== 'string' || !v)
        || !b.environment || typeof b.environment.runnerId !== 'string' || !b.environment.runnerId
        || typeof b.environment.controlled !== 'boolean' || !b.runtimes
        || (b.environment.comparisonScope !== undefined
            && !['local-paired', 'ci-paired', 'historical-baseline'].includes(b.environment.comparisonScope))
        || (b.environment.comparisonScope === 'local-paired' && b.environment.controlled)) return fail();
    const keys = debugKeys(b.app);
    if (b.monoBaseline !== undefined) {
        const baseline = b.monoBaseline;
        if (!b.monoFallback || !baseline || !/^[a-f0-9]{64}$/.test(baseline.generation)
            || baseline.outlierFilter !== 'tukey-1.5-iqr'
            || baseline.appDigest !== b.source.appDigest
            || baseline.methodology !== (b.methodology === DEBUG_METHOD ? DEBUG_METHOD : undefined)
            || !Array.isArray(baseline.runs) || baseline.runs.length !== 10
            || new Set(baseline.runs.map(run => run.id)).size !== baseline.runs.length
            || baseline.runs.some(run => !run || typeof run.id !== 'string' || !run.id || run.id === b.id
                || !Number.isFinite(Date.parse(run.measuredAt)) || Date.parse(run.measuredAt) > Date.parse(b.measuredAt)
                || !run.environment || typeof run.environment.os !== 'string' || !run.environment.os
                || run.environment.arch !== b.environment.arch || !run.values
                || keys.some(key => b.app === 'empty-blazor' && key === 'havit-walkthrough'
                    ? run.values[key] !== null : !Number.isFinite(run.values[key]) || run.values[key]! <= 0))
            || b.environment.comparisonScope !== 'historical-baseline'
            || !/^11\.0\.\d+$/.test(b.runtimes.mono?.sdk?.version ?? '')
            || !/^11\.0\.\d+$/.test(b.runtimes.mono?.sdk?.runtimePackVersion ?? '')
            || b.runtimes.mono.properties.Configuration !== 'Debug' || b.runtimes.mono.properties.TargetFramework !== 'net11.0'
            || b.runtimes.mono.properties.NETCoreSdkVersion !== b.runtimes.mono.sdk?.version) return fail();
    } else if (b.environment.comparisonScope === 'historical-baseline') return fail();
    if (b.monoFallback && (b.monoFallback.branch !== 'release/11.0'
        || typeof b.monoFallback.reason !== 'string' || !b.monoFallback.reason
        || !b.runtimes.mono?.sdk?.version.startsWith('11.') || Number(b.sdk.version.split('.')[0]) < 12)) return fail();
    for (const runtime of ['mono', 'coreclr'] as const) {
        const r = b.runtimes[runtime];
        if (!r || !r.properties || Object.values(r.properties).some(v => typeof v !== 'string') || !r.measurements
            || (r.sdk !== undefined && !validDebugSdk(r.sdk))) return fail();
        if (r.sdk && r.sdk.version !== b.sdk.version && (runtime !== 'mono' || !b.monoFallback)) return fail();
        for (const key of keys) {
            const m = r.measurements[key];
            if (!m || !Number.isInteger(m.requested) || m.requested < 1 || !Array.isArray(m.attempts)
                || m.attempts.length > m.requested || (runtime === 'mono' && b.monoBaseline && m.attempts.length)) return fail();
            if (runtime === 'mono' && b.monoBaseline) {
                const expected = summarizeMonoBaseline(b.monoBaseline, key, m.reason);
                if (typeof m.reason !== 'string' || (expected.status !== 'ok' && !m.reason)
                    || m.status !== expected.status || m.successful !== expected.successful || m.requested !== expected.requested
                    || m.valueMs !== expected.valueMs || m.aggregation !== 'mean' || m.reason !== expected.reason
                    || JSON.stringify(m.excludedBatchIds) !== JSON.stringify(expected.excludedBatchIds)) return fail();
                continue;
            }
            const trials = new Set<number>();
            for (const a of m.attempts) {
                if (!DEBUG_OUTCOMES.includes(a.status) || !Number.isInteger(a.trial) || a.trial < 1 || a.trial > m.requested
                    || trials.has(a.trial) || !Number.isFinite(Date.parse(a.startedAt)) || typeof a.reason !== 'string'
                    || !a.phases || Object.values(a.phases).some(v => !Number.isFinite(v) || v < 0)
                    || !Array.isArray(a.commands) || typeof a.sourceBefore !== 'string' || typeof a.sourceAfter !== 'string'
                    || (a.status !== 'ok' && a.valueMs !== null)) return fail();
                trials.add(a.trial);
                if (a.status === 'ok' && (r.properties.Configuration !== 'Debug' || !r.properties.TargetFramework
                    || a.properties?.Configuration !== 'Debug' || !a.properties.TargetFramework)) return fail();
                if (a.status === 'ok' && b.methodology === DEBUG_METHOD
                    && (!allowsSharedCompilation(a.properties?.UseSharedCompilation) || !validCompilerEvidence(a.compiler, key))) return fail();
                if (a.status === 'ok' && r.sdk && (a.properties?.NETCoreSdkVersion !== r.sdk.version
                    || r.properties.NETCoreSdkVersion !== r.sdk.version)) return fail();
                if (a.status === 'ok' && b.monoFallback) {
                    const target = runtime === 'mono' ? 'net11.0' : `net${b.sdk.version.split('.')[0]}.0`;
                    if (a.properties?.TargetFramework !== target || r.properties.TargetFramework !== target) return fail();
                }
                if (a.status === 'ok' && key === 'debug-hot-reload-edit-to-render'
                    && (!a.before || !a.after || hotReloadFailure(a.before, a.after,
                        a.navigations ?? -1, a.contextResets ?? -1, a.hostPidsBefore ?? [], a.hostPidsAfter ?? []))) return fail();
            }
            const expected = summarizeDebug(m.attempts, m.requested);
            if (m.status !== expected.status || m.successful !== expected.successful
                || m.valueMs !== expected.valueMs || m.aggregation !== 'median' || m.reason !== expected.reason) return fail();
        }
    }

    function validDebugSdk(sdk: DebugSdk): boolean {
        return !!sdk && /^\d+\.\d+\.\d+/.test(sdk.version)
            && (sdk.day === null || (/^\d{4}-\d{2}-\d{2}$/.test(sdk.day)
                && new Date(sdk.day).toISOString().slice(0, 10) === sdk.day))
            && [sdk.sdkHash, sdk.runtimeHash, sdk.aspnetHash, sdk.vmrHash]
                .every(hash => hash === null || (typeof hash === 'string' && /^[a-f0-9]{40}$/i.test(hash)))
            && (sdk.runtimePackVersion === undefined || sdk.runtimePackVersion === null
                || (typeof sdk.runtimePackVersion === 'string' && !!sdk.runtimePackVersion))
            && [sdk.sdkCommitDateTime, sdk.runtimeCommitDateTime, sdk.vmrCommitDateTime]
                .every(value => value === undefined || value === null
                    || (typeof value === 'string' && Number.isFinite(Date.parse(value))));
    }
}
