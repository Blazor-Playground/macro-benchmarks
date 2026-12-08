// Synthetic protocol fixtures, not measured performance results.
import { routeLocalNavigation } from './local-navigation-fixture.mjs';

const debugKeys = [
    'debug-first-run-to-first-render', 'debug-incremental-run-to-first-render',
    'debug-rebuild-edit-to-render', 'debug-incremental-build', 'debug-hot-reload-edit-to-render',
];

export function debugBatch(app = 'havit-bootstrap', day = '2026-09-29') {
    const runtimeCommitDateTime = new Date(Date.parse(`${day}T08:30:00Z`) - 86_400_000).toISOString();
    const sdkCommitDateTime = `${day}T06:15:00Z`;
    const vmrCommitDateTime = new Date(Date.parse(`${day}T04:30:00Z`) - 86_400_000).toISOString();
    const before = { version: 'before-0001', documentId: 'fixture-document', runtimeId: 'fixture-runtime',
        generation: 0, counter: 1, debuggerAttached: false, metadataUpdates: true, runtime: 'mono' };
    const walkthrough = app === 'radzen-blazor' ? 'radzen-walkthrough' : 'havit-walkthrough';
    const measurements = runtime => Object.fromEntries([...debugKeys, walkthrough].map((key, index) => {
        const unsupported = (key === 'debug-hot-reload-edit-to-render' && runtime === 'coreclr')
            || (key === 'havit-walkthrough' && app !== 'havit-bootstrap');
        const status = unsupported ? key === 'havit-walkthrough' ? 'unsupported-app' : 'unsupported-runtime' : 'ok';
        const reason = unsupported ? key === 'havit-walkthrough' ? 'No elapsed-time walkthrough for this app'
            : 'MetadataUpdater.IsSupported=false; CoreCLR WASM hot reload is not available' : '';
        const valueMs = unsupported ? null : (index + 1) * (runtime === 'mono' ? 1000 : 1250);
        const attempts = Array.from({ length: 5 }, (_, i) => ({
            trial: i + 1, status, reason, startedAt: `${day}T12:00:00Z`, valueMs, phases: { deltaApplied: 100 },
            commands: [['dotnet', 'run']], sourceBefore: 'before-hash', sourceAfter: 'after-hash',
            before, after: { ...before, version: 'after--0001', generation: 1 },
            navigations: 0, contextResets: 0, hostPidsBefore: [1234], hostPidsAfter: [1234],
            properties: { Configuration: 'Debug', TargetFramework: 'net12.0', NETCoreSdkRuntimeIdentifier: 'linux-arm64' },
        }));
        return [key, { status, reason,
            valueMs, successful: unsupported ? 0 : 5, requested: 5, aggregation: 'median', attempts }];
    }));
    return {
        kind: 'debug-dev-loop', schemaVersion: 1, methodology: 'debug-sdk-defaults-v1',
        id: `fixture-${day}-${app}`, app, preset: 'dev-loop', configuration: 'Debug', measuredAt: `${day}T12:00:00Z`, smoke: false,
        sdk: { version: `12.0.100-alpha.1.264${day.slice(-2)}.101`, day,
            sdkHash: 'a'.repeat(40), sdkCommitDateTime,
            runtimeHash: 'b'.repeat(40), runtimePackVersion: '12.0.0-alpha.1.26429.4',
            runtimeCommitDateTime,
            aspnetHash: 'c'.repeat(40), vmrHash: 'd'.repeat(40), vmrCommitDateTime },
        source: { harnessSha: 'a'.repeat(40), harnessDigest: 'b'.repeat(64), appDigest: 'c'.repeat(64) },
        environment: { os: 'linux 6.8', arch: 'arm64', cpu: 'Fixture CPU', cpuCount: 4, memoryBytes: 16_000_000_000,
            browser: '140.0', browserChannel: 'chromium', playwright: '1.58.2', node: 'v24.0.0', headless: true,
            runnerClass: 'github-hosted', runnerId: `fixture-runner-${day}`, controlled: true, policy: 'fixture-prepared-dependencies' },
        runtimes: Object.fromEntries(['mono', 'coreclr'].map(runtime => [runtime, {
            properties: { Configuration: 'Debug', TargetFramework: 'net12.0', RuntimeFlavor: runtime === 'mono' ? 'Mono' : 'CoreCLR',
                NETCoreSdkRuntimeIdentifier: 'linux-arm64' },
            measurements: measurements(runtime),
        }])),
    };
}

export function debugResources(batches = [debugBatch(), debugBatch('empty-blazor')]) {
    const generation = 'a'.repeat(64);
    const apps = [...new Set(batches.map(b => b.app))].map(id => ({ id, file: `generations/${generation}/${id}.json` }));
    const index = { schemaVersion: 1, generation, lastUpdated: '2026-09-30T12:00:00Z', apps };
    return new Map([
        ['index.json', index],
        ...apps.map(app => [app.file, { schemaVersion: 1, generation, app: app.id, batches: batches.filter(b => b.app === app.id) }]),
    ]);
}

export function mono11DebugBatch(app = 'havit-bootstrap', day = '2026-09-29') {
    const batch = debugBatch(app, day);
    batch.monoFallback = { branch: 'release/11.0', reason: 'Matching Mono pack is unavailable (synthetic fixture)' };
    for (const runtime of ['mono', 'coreclr']) {
        const version = runtime === 'mono' ? '11.0.100-rc.3.26522.148' : batch.sdk.version;
        const tfm = runtime === 'mono' ? 'net11.0' : 'net12.0';
        batch.runtimes[runtime].sdk = { ...batch.sdk, version };
        Object.assign(batch.runtimes[runtime].properties, { NETCoreSdkVersion: version, TargetFramework: tfm });
        for (const metric of Object.values(batch.runtimes[runtime].measurements)) {
            for (const attempt of metric.attempts) Object.assign(attempt.properties, { NETCoreSdkVersion: version, TargetFramework: tfm });
        }
    }
    batch.runtimes.mono.sdk.runtimePackVersion = '11.0.0-rc.3.26522.148';
    return batch;
}

export function monoGaDebugBatch(app = 'havit-bootstrap', day = '2026-09-29') {
    const batch = mono11DebugBatch(app, day), mono = batch.runtimes.mono;
    Object.assign(mono.sdk, {
        version: '11.0.100', runtimePackVersion: '11.0.0', day: '2026-09-10',
        sdkCommitDateTime: '2026-09-09T00:00:00Z', runtimeCommitDateTime: '2026-09-09T00:00:00Z',
        vmrCommitDateTime: '2026-09-09T00:00:00Z',
    });
    mono.properties.NETCoreSdkVersion = mono.sdk.version;
    for (const metric of Object.values(mono.measurements)) {
        for (const attempt of metric.attempts) attempt.properties.NETCoreSdkVersion = mono.sdk.version;
    }
    return batch;
}

export function withPrivateDebugCompiler(batch) {
    batch.methodology = 'debug-sdk-defaults-v2';
    batch.environment.policy += ';trial-private-roslyn;msbuild-reuse-off';
    for (const runtime of Object.values(batch.runtimes)) {
        runtime.properties.UseSharedCompilation = '';
        for (const metric of Object.values(runtime.measurements)) for (const attempt of metric.attempts) {
            const server = { pid: 4000 + attempt.trial, birth: batch.measuredAt };
            attempt.properties.UseSharedCompilation = '';
            attempt.compiler = {
                pipe: `mb-${'0123456789abcdef01234567'}`,
                beforeLaunch: { server: null, completed: 0 },
                afterLaunch: { server, completed: 1 },
                afterEdit: { server: { ...server }, completed: 2 },
                stopped: true,
            };
        }
    }
    return batch;
}

export function reusedMonoDebugBatch(sources, day = '2026-09-30') {
    const batch = monoGaDebugBatch(sources[0].app, day);
    const keys = Object.keys(batch.runtimes.mono.measurements);
    if (sources[0].methodology === 'debug-sdk-defaults-v2') withPrivateDebugCompiler(batch);
    batch.monoBaseline = {
        generation: 'e'.repeat(64), outlierFilter: 'tukey-1.5-iqr', appDigest: sources[0].source.appDigest,
        ...(batch.methodology === 'debug-sdk-defaults-v2' ? { methodology: batch.methodology } : {}),
        runs: sources.map(source => ({
            id: source.id, measuredAt: source.measuredAt,
            environment: { os: source.environment.os, arch: source.environment.arch },
            values: Object.fromEntries(keys.map(key => [key, source.runtimes.mono.measurements[key].valueMs])),
        })),
    };
    batch.source.harnessDigest = 'd'.repeat(64);
    batch.environment.comparisonScope = 'historical-baseline';
    batch.runtimes.mono = {
        sdk: { ...sources[0].runtimes.mono.sdk }, properties: { ...sources[0].runtimes.mono.properties },
        measurements: Object.fromEntries(keys.map(key => {
            const values = sources.map(source => source.runtimes.mono.measurements[key].valueMs);
            const unavailable = values.every(value => value === null), sorted = [...values].sort((a, b) => a - b);
            const median = a => (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2;
            const half = Math.floor(values.length / 2), q1 = median(sorted.slice(0, half)), q3 = median(sorted.slice(-half));
            const keep = sources.filter((source, i) => !unavailable && (values.length < 4
                || (values[i] >= q1 - 1.5 * (q3 - q1) && values[i] <= q3 + 1.5 * (q3 - q1))));
            const excludedBatchIds = unavailable ? [] : sources.filter(source => !keep.includes(source)).map(source => source.id);
            return [key, {
                status: unavailable ? 'unsupported-app' : 'ok',
                reason: unavailable ? sources[0].runtimes.mono.measurements[key].reason
                    : excludedBatchIds.length ? `${excludedBatchIds.length} outlier run(s) excluded by the 1.5 IQR rule.` : '',
                requested: sources.length, successful: keep.length, valueMs: unavailable ? null
                    : keep.reduce((sum, source) => sum + source.runtimes.mono.measurements[key].valueMs, 0) / keep.length,
                aggregation: 'mean', attempts: [], excludedBatchIds,
            }];
        })),
    };
    return batch;
}

export async function routeDebugFixture(page, resources = debugResources(), local = false) {
    await page.clock.setFixedTime(new Date('2026-09-30T12:00:00Z'));
    await routeLocalNavigation(page, { debug: local });
    const prefix = local ? '/data/local-debug/' : '/data/views/debug/';
    await page.route(`**${prefix}**`, route => {
        const key = new URL(route.request().url()).pathname.split(prefix)[1];
        return resources.has(key) ? route.fulfill({ json: resources.get(key) })
            : route.fulfill({ status: 404, body: 'No fixture resource' });
    });
}
