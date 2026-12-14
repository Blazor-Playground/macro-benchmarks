import test from 'node:test';
import assert from 'node:assert/strict';
import { debugBatch, debugResources, mono11DebugBatch, monoGaDebugBatch, reusedMonoDebugBatch, withPrivateDebugCompiler } from '../helpers/debug-fixture.mjs';
import { parseDebugIndex, parseDebugPayload, DebugLoader } from '../../src/bench-viewer/wwwroot/chart/debug-loader.js';
import { buildDebugReport } from '../../src/bench-viewer/wwwroot/chart/debug-data.js';
import { DebugSession } from '../../src/bench-viewer/wwwroot/chart/debug-interop.js';
import { focusChartModel, focusPointDetail } from '../../src/bench-viewer/wwwroot/chart/focus-chart.js';

const now = new Date('2026-09-30T12:00:00Z');
function publication(batches = [debugBatch()]) {
    const resources = debugResources(batches);
    const index = parseDebugIndex(resources.get('index.json'));
    return { index, batches: parseDebugPayload(resources.get(index.apps[0].file), index, batches[0].app) };
}
function scaledBatch(day, scale) {
    const batch = debugBatch('havit-bootstrap', day);
    for (const runtime of Object.values(batch.runtimes)) for (const metric of Object.values(runtime.measurements)) {
        if (metric.valueMs !== null) metric.valueMs *= scale;
        for (const attempt of metric.attempts) if (attempt.valueMs !== null) attempt.valueMs *= scale;
    }
    return batch;
}
function monoSources(app = 'havit-bootstrap') {
    return Array.from({ length: 10 }, (_, i) => monoGaDebugBatch(app, `2026-09-${20 + i}`)).reverse();
}
function setMonoValue(batch, key, value) {
    const metric = batch.runtimes.mono.measurements[key];
    metric.valueMs = value;
    for (const attempt of metric.attempts) attempt.valueMs = value;
}
test('reused Mono is a ten-run mean with metric-specific outliers and no invented trials', () => {
    const sources = monoSources(), key = 'debug-first-run-to-first-render';
    for (const source of sources) source.environment.os = 'Ubuntu 24.04 LTS 7.0.0';
    sources.forEach((source, i) => setMonoValue(source, key, i === 9 ? 100_000 : 1000 + i));
    sources.at(-1).environment.os = 'Ubuntu 24.04 LTS 7.1.0';
    const current = reusedMonoDebugBatch(sources);
    current.environment.os = 'Current CoreCLR OS';
    const before = JSON.stringify([current, ...sources]);
    const metric = buildDebugReport(publication([current, ...sources]), current.app, '14d', now).metrics[0];
    assert.equal(metric.mono.valueMs, 1004);
    assert.equal(metric.mono.aggregation, 'mean');
    assert.equal(metric.mono.requested, 10);
    assert.equal(metric.mono.successful, 9);
    assert.deepEqual(current.monoBaseline.runs.map(run => run.id), sources.map(source => source.id));
    assert.deepEqual(metric.mono.excludedBatchIds, [sources.at(-1).id]);
    assert.equal(metric.reusedMono, true);
    assert.equal(metric.latest.monoWindow, null);
    const averaged = focusChartModel(metric, true, true);
    assert.equal(averaged.series.find(series => series.key === 'mono').data.at(-1).y, 1.004);
    assert.equal(averaged.series.find(series => series.key === 'mono').windows.at(-1), null);
    assert.equal(metric.latest.coreclrWindow.count, 5);
    assert.match(metric.comparisonNote, /Historical Mono mean: 9\/10 prior runs retained/);
    assert.match(metric.latest.monoBaselineNote, /Not a same-runner pair/);
    assert(!metric.latest.environments.mono.some(env => env.os === 'Ubuntu 24.04 LTS 7.1.0' || env.os === current.environment.os));
    assert.equal(metric.latest.environments.coreclr[0].os, current.environment.os);
    assert.equal(current.runtimes.mono.measurements[key].valueMs, 1004);
    assert.equal(current.runtimes.mono.measurements[key].attempts.length, 0);
    assert.equal(JSON.stringify([current, ...sources]), before);
    const build = buildDebugReport(publication([current, ...sources]), current.app, '14d', now).metrics.find(m => m.id === 'rebuild');
    assert.equal(build.buildMono.aggregation, 'mean');
    assert.equal(build.buildMono.successful, 10);
    assert.equal(build.buildMonoAverage, null);
});
test('outlier filtering leaves ordinary variation alone and handles zero IQR without trimming good runs', () => {
    const sources = monoSources(), key = 'debug-first-run-to-first-render';
    const savedMean = () => publication([reusedMonoDebugBatch(sources)]).batches[0].runtimes.mono.measurements[key];
    sources.forEach((source, i) => setMonoValue(source, key, 1000 + i));
    assert.equal(savedMean().valueMs, 1004.5);
    assert.deepEqual(savedMean().excludedBatchIds, []);
    sources.forEach(source => setMonoValue(source, key, 1000));
    setMonoValue(sources[0], key, 100_000);
    const filtered = savedMean();
    assert.equal(filtered.valueMs, 1000);
    assert.equal(filtered.successful, 9);
    assert.deepEqual(filtered.excludedBatchIds, [sources[0].id]);
});
test('repeated reuse does not count as another Mono observation or reset CoreCLR averages', () => {
    const sources = monoSources(), first = reusedMonoDebugBatch(sources);
    const second = structuredClone(first);
    first.id = 'earlier-reused-batch';
    first.measuredAt = '2026-09-30T10:00:00Z';
    const report = buildDebugReport(publication([...sources, first, second]), first.app, '14d', now);
    const metric = report.metrics[0];
    assert.equal(metric.mono.valueMs, 1000);
    assert.equal(metric.mono.successful, 10);
    assert.deepEqual(metric.mono.excludedBatchIds, []);
    assert.equal(metric.latest.coreclrWindow.count, 5);
    assert.equal(metric.latest.percentWindow.count, 2);
    assert.equal(metric.latest.monoWindow, null);
    assert.match(metric.comparisonNote, /10\/10 prior runs retained/);
});
test('reused Empty Blazor walkthrough stays unsupported instead of receiving an average', () => {
    const sources = monoSources('empty-blazor'), current = reusedMonoDebugBatch(sources);
    const metric = buildDebugReport(publication([...sources, current]), current.app, '14d', now).metrics.at(-1);
    assert.equal(metric.mono.status, 'unsupported-app');
    assert.equal(metric.mono.valueMs, null);
    assert.equal(metric.comparison, null);
});

test('Radzen displays the gallery metric for fresh and reused Mono evidence', () => {
    const app = 'radzen-blazor';
    const fresh = withPrivateDebugCompiler(debugBatch(app));
    const reused = reusedMonoDebugBatch(monoSources(app).map(withPrivateDebugCompiler));
    for (const batch of [fresh, reused]) {
        const report = buildDebugReport(publication([batch]), app, '14d', now);
        const walkthrough = report.metrics.find(metric => metric.id === 'walkthrough');
        assert.equal(report.metrics.length, 5);
        assert.equal(walkthrough.key, 'radzen-walkthrough');
        assert.match(walkthrough.description, /offline Radzen gallery/);
        assert.equal(walkthrough.mono.valueMs, 6000);
        assert.equal(walkthrough.coreclr.valueMs, 7500);
        assert.equal(walkthrough.reusedMono, !!batch.monoBaseline);
        const metrics = batch.runtimes.coreclr.measurements;
        metrics['havit-walkthrough'] = metrics['radzen-walkthrough'];
        delete metrics['radzen-walkthrough'];
        assert.throws(() => publication([batch]), /Missing Debug outcome for radzen-walkthrough/);
    }
    const empty = buildDebugReport(publication(), app, '14d', now);
    assert(empty.apps.includes(app));
    assert.equal(empty.metrics.at(-1).status, 'unavailable');
});
test('wire validation rejects missing, circular, future or tampered historical-mean evidence', () => {
    for (const modify of [
        (current, sources) => { delete current.monoBaseline.runs[0].values['debug-first-run-to-first-render']; },
        (current, sources) => { current.monoBaseline.runs.push(current.monoBaseline.runs[0]); },
        (current, sources) => { current.monoBaseline.runs.pop(); },
        (current, sources) => { current.monoBaseline.runs[0].id = current.id; },
        (current, sources) => { current.monoBaseline.runs[0].measuredAt = '2026-10-01T00:00:00Z'; },
        (current, sources) => { current.runtimes.mono.measurements['debug-first-run-to-first-render'].valueMs = 123; },
        (current, sources) => { current.runtimes.mono.measurements['debug-first-run-to-first-render'].excludedBatchIds = ['missing']; },
        (current, sources) => { current.source.appDigest = 'another-app'; },
        (current, sources) => { current.environment.arch = 'x64'; },
        (current, sources) => { current.environment.comparisonScope = 'ci-paired'; },
        (current, sources) => { current.runtimes.mono.measurements = sources[0].runtimes.mono.measurements; },
    ]) {
        const sources = monoSources(), current = reusedMonoDebugBatch(sources);
        modify(current, sources);
        assert.throws(() => publication([current]));
    }
});

test('historical means load without fetching or copying their original source batches', () => {
    const current = reusedMonoDebugBatch(monoSources());
    const metric = buildDebugReport(publication([current]), current.app, '14d', now).metrics[0];
    assert.equal(metric.mono.valueMs, 1000);
    assert.equal(metric.mono.successful, 10);
    assert.equal(metric.reusedMono, true);
    assert.equal(metric.comparison.value, 25);
});
test('clean Debug has four scenarios plus optional walkthrough, never publish metric aliases', () => {
    const report = buildDebugReport(publication(), 'havit-bootstrap', '14d', now);
    assert.deepEqual(report.metrics.map(m => m.id), ['first-run', 'incremental-run', 'hot-reload', 'rebuild', 'walkthrough']);
    assert.equal(report.metrics[0].mono.valueMs, 1000);
    assert.equal(report.metrics[0].coreclr.valueMs, 1250);
    assert.equal(report.metrics[0].comparison.value, 25);
    assert.equal(report.metrics[0].points[0].observation.sdkCommitDateTime, '2026-09-29T06:15:00Z');
    assert.equal(report.metrics[0].points[0].observation.runtimeCommitDateTime, '2026-09-28T08:30:00.000Z');
    assert.equal(report.metrics[0].points[0].observation.sdkGitHash, 'a'.repeat(40));
    assert.equal(report.metrics[0].points[0].observation.runtimeGitHash, 'b'.repeat(40));
    assert.equal(report.metrics[0].points[0].observation.runtimePackVersion, '12.0.0-alpha.1.26429.4');
    assert.equal(report.metrics[0].points[0].observation.vmrGitHash, 'd'.repeat(40));
    assert.equal(report.metrics[0].points[0].observation.vmrCommitDateTime, '2026-09-28T04:30:00.000Z');
    assert.equal(report.metrics[0].points[0].observation.measuredAt, '2026-09-29T12:00:00Z');
    assert.equal(report.metrics[0].points[0].observation.sourceId, 'fixture-2026-09-29-havit-bootstrap');
    assert.equal(report.metrics[2].comparison, null);
    assert.equal(report.metrics[2].mono.valueMs, 5000);
    assert.equal(report.metrics[2].coreclr.status, 'unsupported-runtime');
    assert.equal(report.metrics[3].buildMono.valueMs, 4000);
    assert.match(report.rawDataPath, /^data\/views\/debug\/generations\/[a-f0-9]{64}\/havit-bootstrap.json$/);
});
test('Debug labels distinguish command-start timing from save-to-render timing', () => {
    const report = buildDebugReport(publication(), 'havit-bootstrap', '14d', now);
    const byId = Object.fromEntries(report.metrics.map(metric => [metric.id, metric]));
    assert.equal(byId['first-run'].title, 'First dotnet run');
    assert.equal(byId['incremental-run'].title, 'Incremental dotnet run');
    assert.equal(byId['first-run'].boundary, 'Start dotnet run to first render');
    assert.equal(byId['incremental-run'].boundary, 'Start dotnet run to first render');
    assert.match(byId['incremental-run'].description, /not stopping the previous run/);
    assert.equal(byId.rebuild.title, 'Incremental rebuild');
    assert.equal(byId.rebuild.boundary, 'Save edit to updated render');
    assert.match(byId.rebuild.description, /Includes shutdown time/);
    assert.equal(byId['hot-reload'].boundary, byId.rebuild.boundary);
    assert.match(byId['hot-reload'].description, /without restarting or losing state/);
    assert.equal(byId.walkthrough.title, 'End-to-end walkthrough');
});

test('point details expose the recorded dev-loop OS and architecture', () => {
    const batch = debugBatch();
    batch.environment.os = 'Ubuntu 24.04.1 LTS';
    const metric = buildDebugReport(publication([batch]), batch.app, '14d', now).metrics[0];
    const environment = focusPointDetail(metric, metric.latest, false).sections.find(section => section.title === 'Environment');
    assert(environment.rows.some(row => row.label === 'Mono OS' && row.value === 'Ubuntu 24.04.1 LTS'));
    assert(environment.rows.some(row => row.label === 'CoreCLR architecture' && row.value === 'arm64'));
});
test('smoke, uncontrolled, partial and different-TFM results never produce comparable pairs', () => {
    for (const modify of [
        b => { b.smoke = true; },
        b => { b.environment.controlled = false; },
        b => { b.runtimes.coreclr.properties.TargetFramework = 'net11.0'; },
        b => { const m = b.runtimes.mono.measurements['debug-first-run-to-first-render']; m.requested = 6; m.status = 'partial'; m.reason = 'Partial'; },
    ]) {
        const batch = debugBatch(); modify(batch);
        assert.equal(buildDebugReport(publication([batch]), batch.app, '14d', now).metrics[0].comparison, null);
    }
});

test('full explicitly paired local batches compare without being mislabeled as CI controlled', () => {
    const batch = debugBatch();
    batch.environment.controlled = false;
    batch.environment.comparisonScope = 'local-paired';
    const report = buildDebugReport(publication([batch]), batch.app, '14d', now);
    assert.equal(report.metrics[0].comparison.value, 25);
    assert.equal(report.metrics[0].controlled, false);
    assert.equal(report.metrics[0].localPaired, true);
    batch.smoke = true;
    assert.equal(buildDebugReport(publication([batch]), batch.app, '14d', now).metrics[0].comparison, null);
    batch.environment.controlled = true;
    assert.throws(() => publication([batch]), /must not claim CI control/);
});
test('explicit release11 Mono fallback compares across TFMs and exposes the distinct SDKs', () => {
    const batch = mono11DebugBatch();
    const parsed = publication([batch]);
    const metric = buildDebugReport(parsed, batch.app, '14d', now).metrics[0];
    assert.equal(metric.comparison.value, 25);
    assert.match(metric.comparisonNote, /Mono\/net11.*11\.0\.100.*CoreCLR net12\.0/);
    assert.match(metric.points[0].issue, /Cross-version comparison/);
    assert.equal(parsed.batches[0].runtimes.mono.sdk.version, '11.0.100-rc.3.26522.148');
    delete batch.monoFallback;
    assert.throws(() => publication([batch]), /requires explicit Mono fallback/);
});
test('Mono fallback provenance cannot excuse the wrong SDK or target framework', () => {
    for (const modify of [
        b => { b.monoFallback.branch = 'main'; },
        b => { b.runtimes.mono.sdk.version = b.sdk.version; },
        b => { b.runtimes.mono.properties.TargetFramework = 'net12.0'; },
        b => { b.runtimes.mono.measurements['debug-first-run-to-first-render'].attempts.at(-1).properties.NETCoreSdkVersion = '12.0.100'; },
        b => { b.runtimes.coreclr.measurements['debug-first-run-to-first-render'].attempts[0].properties.TargetFramework = 'net13.0'; },
    ]) {
        const batch = mono11DebugBatch(); modify(batch);
        assert.throws(() => publication([batch]));
    }
});
test('rolling summaries reset at the cross-version Mono baseline transition', () => {
    const old = debugBatch('havit-bootstrap', '2026-09-28');
    const current = mono11DebugBatch();
    const metric = buildDebugReport(publication([old, current]), current.app, '14d', now).metrics[0];
    assert.equal(metric.points.length, 2);
    assert.equal(metric.latest.monoWindow.count, 1);
    assert.equal(metric.latest.coreclrWindow.count, 1);
    assert.equal(metric.latest.percentWindow.count, 1);
});

test('compiler-policy changes keep legacy graph points visible without mixing rolling windows', () => {
    const old = scaledBatch('2026-09-27', 4);
    setMonoValue(old, 'debug-first-run-to-first-render', 2500);
    const first = withPrivateDebugCompiler(scaledBatch('2026-09-28', 2));
    const latest = withPrivateDebugCompiler(debugBatch());
    const report = buildDebugReport(publication([old, first, latest]), latest.app, '14d', now);
    for (const metric of report.metrics) {
        assert.equal(metric.points.length, 3);
        assert.match(metric.points[0].issue, /Legacy compiler policy v1/);
        assert.match(metric.points[1].issue, /Compiler policy v2/);
        assert.match(metric.comparisonNote, /Compiler policy v2/);
        for (const key of ['monoWindow', 'coreclrWindow', 'percentWindow']) {
            if (!metric.latest[key]) continue;
            assert.equal(metric.points[1][key].count, 1);
            assert.equal(metric.latest[key].count, 2);
        }
    }
    const metric = report.metrics[0];
    assert.equal(metric.averageComparison.value, 25);
    const visibility = { measurements: true, percentage: true };
    const raw = focusChartModel(metric, false, false, visibility);
    const averaged = focusChartModel(metric, true, true, visibility);
    const series = (model, key) => model.series.find(series => series.key === key);
    assert.deepEqual(series(raw, 'coreclr').data.map(point => point.y), [5, 2.5, 1.25]);
    assert.deepEqual(series(averaged, 'coreclr').data.map(point => point.y), [5, 2.5, 1.875]);
    assert.deepEqual(series(averaged, 'mono').data.map(point => point.y), [2.5, 2, 1.5]);
    assert.deepEqual(series(averaged, 'percent').data.map(point => point.y), [100, 25, 25]);
    assert.equal(series(averaged, 'coreclr').windows[1].max, 2500);
});

test('reused Mono baselines for compiler policy v2 require matching methodology', () => {
    const reused = reusedMonoDebugBatch(monoSources().map(withPrivateDebugCompiler));
    const report = buildDebugReport(publication([reused]), reused.app, '14d', now);
    assert.equal(report.metrics[0].mono.valueMs, 1000);
    delete reused.monoBaseline.methodology;
    assert.throws(() => publication([reused]), /Invalid reused Mono baseline/);
});
test('date cropping, unavailable apps and older complete pairs stay honest', () => {
    const old = debugBatch('havit-bootstrap', '2026-09-28'), latest = debugBatch();
    latest.smoke = true;
    const pub = publication([old, latest]);
    const report = buildDebugReport(pub, latest.app, '14d', now);
    assert.equal(report.metrics[0].day, '2026-09-28');
    assert.equal(report.metrics[0].olderPair, true);
    assert.equal(report.metrics[0].latest.coreclrWindow.lastDay, '2026-09-28');
    assert.equal(report.metrics[0].latest.percentWindow.count, 1);
    assert.equal(buildDebugReport(pub, latest.app, '14d', new Date('2027-01-01')).metrics[0].mono, null);
    assert.equal(buildDebugReport(pub, 'empty-blazor', '14d', now).metrics[0].mono, null);
});
test('unpaired hot reload shows the latest failure without hiding earlier successful history', () => {
    const key = 'debug-hot-reload-edit-to-render';
    const old = debugBatch('havit-bootstrap', '2026-09-28'), latest = debugBatch();
    const failure = latest.runtimes.mono.measurements[key];
    failure.status = 'launch-failed';
    failure.reason = 'dotnet exited before the expected render';
    failure.successful = 0;
    failure.valueMs = null;
    for (const attempt of failure.attempts) {
        attempt.status = failure.status;
        attempt.reason = failure.reason;
        attempt.valueMs = null;
        attempt.before = null;
        attempt.after = null;
    }
    const hot = buildDebugReport(publication([old, latest]), latest.app, '14d', now)
        .metrics.find(metric => metric.id === 'hot-reload');
    assert.equal(hot.day, latest.sdk.day);
    assert.equal(hot.mono.status, 'launch-failed');
    assert.equal(hot.mono.valueMs, null);
    assert.equal(hot.olderPair, false);
    assert.equal(hot.latest.monoWindow, null);
    assert.ok(hot.points.some(point => point.mono === old.runtimes.mono.measurements[key].valueMs));
});
test('wire validation rejects status/value lies, count mismatches, duplicate IDs and legacy presets', () => {
    for (const modify of [
        b => { b.preset = 'no-workload'; },
        b => { b.runtimes.mono.measurements['debug-first-run-to-first-render'].valueMs = 0; },
        b => { b.runtimes.coreclr.measurements['debug-hot-reload-edit-to-render'].valueMs = 12; },
        b => { b.runtimes.mono.measurements['debug-first-run-to-first-render'].attempts.forEach(a => { a.valueMs = 2000; }); },
        b => { b.runtimes.mono.properties.Configuration = 'Release'; },
        b => { b.sdk.sdkHash = 'not-a-hash'; },
        b => { b.sdk.runtimePackVersion = ''; },
        b => { b.sdk.sdkCommitDateTime = 'not-a-timestamp'; },
        b => { b.sdk.runtimeCommitDateTime = 'not-a-timestamp'; },
        b => { b.sdk.vmrCommitDateTime = 'not-a-timestamp'; },
    ]) {
        const batch = debugBatch(); modify(batch);
        assert.throws(() => publication([batch]));
    }
    const batch = debugBatch();
    assert.throws(() => publication([batch, batch]), /Duplicate/);
});

test('clean DevLoop results and earlier clean-Debug prototype results remain readable, not tuned history', () => {
    const current = debugBatch();
    assert.equal(current.preset, 'dev-loop');
    assert.equal(publication([current]).batches.length, 1);
    const prototype = debugBatch();
    prototype.preset = 'debug';
    delete prototype.sdk.sdkCommitDateTime;
    delete prototype.sdk.vmrCommitDateTime;
    assert.equal(publication([prototype]).batches.length, 1);
    assert.equal(publication([prototype]).batches[0].sdk.sdkCommitDateTime, null);
    assert.equal(publication([prototype]).batches[0].sdk.vmrCommitDateTime, null);
    prototype.id = 'earlier-clean-debug-prototype';
    assert.equal(buildDebugReport(publication([prototype, current]), current.app, '14d', now).metrics[0].points.length, 2);
    const tuned = debugBatch();
    tuned.methodology = 'tuned-dev-loop';
    assert.throws(() => publication([tuned]), /Not a supported clean-Debug cohort/);
});

test('native, translated and unknown SDK hosts remain recorded without splitting history', () => {
    const hosts = [
        ['osx-arm64', 'osx-arm64'], ['osx-x64', 'osx-x64'],
        ['osx-arm64', 'osx-x64'], [undefined, 'osx-arm64'], ['osx-arm64', undefined],
    ];
    const batches = hosts.map(([mono, coreclr], i) => {
        const batch = debugBatch();
        batch.id = `host-${i}`;
        batch.environment.os = 'darwin';
        batch.environment.arch = 'arm64';
        for (const [runtime, rid] of [['mono', mono], ['coreclr', coreclr]]) {
            const properties = batch.runtimes[runtime].properties;
            if (rid) properties.NETCoreSdkRuntimeIdentifier = rid;
            else delete properties.NETCoreSdkRuntimeIdentifier;
            for (const metric of Object.values(batch.runtimes[runtime].measurements)) {
                for (const attempt of metric.attempts) {
                    if (rid) attempt.properties.NETCoreSdkRuntimeIdentifier = rid;
                    else delete attempt.properties.NETCoreSdkRuntimeIdentifier;
                }
            }
        }
        return batch;
    });
    const pub = publication(batches);
    const report = buildDebugReport(pub, batches[0].app, '14d', now);
    assert.equal(report.metrics[0].points.length, hosts.length);
    for (const [i, batch] of pub.batches.entries()) {
        assert.equal(batch.runtimes.mono.properties.NETCoreSdkRuntimeIdentifier, hosts[i][0]);
        assert.equal(batch.runtimes.coreclr.properties.NETCoreSdkRuntimeIdentifier, hosts[i][1]);
    }
    assert.equal('cohorts' in report, false);
});
test('14-day history includes every recorded environment and source revision in range', () => {
    const batches = [
        ['2026-09-27', 'AMD EPYC 9V74', 'linux 6.17', 'v24.21.0', 16766414848],
        ['2026-09-28', 'AMD EPYC 9V74', 'linux 7.0', 'v24.22.0', 16760344576],
        ['2026-09-29', 'Intel Xeon 8370C', 'linux 6.17', 'v24.21.0', 16765374464],
        ['2026-09-30', 'AMD EPYC 9V45', 'linux 7.0', 'v24.22.0', 16760344576],
    ].map(([day, cpu, os, node, memoryBytes], i) => {
        const batch = debugBatch('havit-bootstrap', day);
        Object.assign(batch.environment, { cpu, os, node, memoryBytes });
        batch.source.harnessDigest = `harness-${i}`;
        batch.source.appDigest = `app-${i}`;
        batch.runtimes.coreclr.properties.PublishReadyToRun = i < 3 ? 'false' : 'true';
        return batch;
    });
    const old = debugBatch('havit-bootstrap', '2026-09-15');
    const future = debugBatch('havit-bootstrap', '2026-10-01');
    const report = buildDebugReport(publication([future, ...batches.toReversed(), old]), 'havit-bootstrap', '14d', now);
    for (const metric of report.metrics) {
        assert.equal(metric.points.length, 4);
        assert.deepEqual(metric.points.map(p => p.observation.day), batches.map(b => b.sdk.day));
    }
    assert.equal(report.metrics[0].day, '2026-09-30');
});
test('showing all environments never forms a runtime comparison from separate batches', () => {
    const monoOnly = debugBatch('havit-bootstrap', '2026-09-28');
    const coreclrOnly = debugBatch('havit-bootstrap', '2026-09-29');
    coreclrOnly.environment.cpu = 'Another CPU';
    for (const [batch, runtime] of [[monoOnly, 'coreclr'], [coreclrOnly, 'mono']]) {
        const metric = batch.runtimes[runtime].measurements['debug-first-run-to-first-render'];
        metric.status = 'launch-failed';
        metric.reason = 'No successful render';
        metric.valueMs = null;
        metric.successful = 0;
        for (const attempt of metric.attempts) {
            attempt.status = metric.status;
            attempt.reason = metric.reason;
            attempt.valueMs = null;
        }
    }
    const metric = buildDebugReport(publication([monoOnly, coreclrOnly]), monoOnly.app, '14d', now).metrics[0];
    assert.equal(metric.points.length, 2);
    assert.ok(metric.points.every(p => p.percent === null));
    assert.equal(metric.comparison, null);
    assert.equal(metric.mono.valueMs, null);
    assert.equal(metric.coreclr.valueMs, 1250);
});
test('5 avg uses up to five consecutive batch medians, separately from latest values and raw graphs', () => {
    const batches = Array.from({ length: 6 }, (_, i) => scaledBatch(`2026-09-${24 + i}`, i + 1));
    const report = buildDebugReport(publication(batches), 'havit-bootstrap', '14d', now);
    const first = report.metrics[0];
    assert.equal(first.coreclr.valueMs, 7500);
    assert.equal(first.mono.valueMs, 6000);
    assert.equal(first.latest.coreclrWindow.mean, 5000);
    assert.equal(first.latest.monoWindow.mean, 4000);
    assert.equal(first.latest.coreclrWindow.count, 5);
    assert.equal(first.latest.coreclrWindow.firstDay, '2026-09-25');
    assert.equal(first.latest.coreclrWindow.lastDay, '2026-09-29');
    assert.deepEqual(first.points.map(point => point.coreclr), [1250, 2500, 3750, 5000, 6250, 7500]);
    assert.deepEqual(first.points.map(point => point.coreclrWindow.mean), [1250, 1875, 2500, 3125, 3750, 5000]);
    const raw = focusChartModel(first, false, true), averaged = focusChartModel(first, true, true);
    assert.equal(raw.series.find(series => series.key === 'coreclr').data.at(-1).y, 7.5);
    assert.equal(averaged.series.find(series => series.key === 'coreclr').data.at(-1).y, 5);
    assert.equal(averaged.bands, true);
    assert.equal(raw.bands, false);
    assert.equal(focusChartModel(first, true, false).bands, false);
    assert.equal(averaged.series[0].windows.at(-1).min, 2500);
    assert.equal(averaged.series[0].windows.at(-1).max, 7500);
    const short = buildDebugReport(publication(batches.slice(0, 2)), 'havit-bootstrap', '14d', now).metrics[0];
    assert.equal(short.latest.coreclrWindow.count, 2);
    assert.equal(short.latest.coreclrWindow.mean, 1875);
    const hot = report.metrics.find(metric => metric.id === 'hot-reload');
    assert.equal(hot.latest.coreclrWindow, null);
    assert.equal(hot.latest.monoWindow.mean, 20000);
    assert.equal(hot.averageComparison, null);
    const rebuild = report.metrics.find(metric => metric.id === 'rebuild');
    assert.equal(rebuild.buildMonoAverage.mean, 16000);
    assert.equal(rebuild.buildCoreclrAverage.mean, 20000);
});
test('5 avg resets at failed, partial and smoke observations without hiding valid one-runtime averages', () => {
    for (const mode of ['failed', 'partial', 'smoke']) {
        const batches = Array.from({ length: 6 }, (_, i) => scaledBatch(`2026-09-${24 + i}`, i + 1));
        const gap = batches[4];
        const metric = gap.runtimes.coreclr.measurements['debug-first-run-to-first-render'];
        if (mode === 'smoke') gap.smoke = true;
        else if (mode === 'partial') {
            metric.requested = 6; metric.status = 'partial'; metric.reason = 'Partial';
        } else {
            metric.successful = 0; metric.status = 'launch-failed'; metric.reason = 'No render'; metric.valueMs = null;
            for (const attempt of metric.attempts) {
                attempt.status = metric.status; attempt.reason = metric.reason; attempt.valueMs = null;
            }
        }
        const report = buildDebugReport(publication(batches), gap.app, '14d', now).metrics[0];
        const latest = report.latest;
        assert.equal(report.points[4].coreclrWindow, null, mode);
        assert.equal(report.points[4].percentWindow, null, mode);
        const averaged = focusChartModel(report, true, true, { measurements: true, percentage: true });
        assert.equal(averaged.series.find(series => series.key === 'coreclr').data[4].y, null, mode);
        assert.equal(averaged.series.find(series => series.key === 'percent').data[4].y, null, mode);
        assert.equal(latest.coreclrWindow.count, 1, mode);
        assert.equal(latest.percentWindow.count, 1, mode);
        assert.equal(latest.monoWindow.count, mode === 'smoke' ? 1 : 5, mode);
    }
    const smoke = debugBatch(); smoke.smoke = true;
    const first = buildDebugReport(publication([smoke]), smoke.app, '14d', now).metrics[0];
    assert.equal(first.latest.coreclrWindow, null);
    assert.equal(first.latest.monoWindow, null);
    assert.equal(first.averageComparison, null);
});
test('5 avg percentages are means of same-batch percentages, never ratios of runtime means', () => {
    const batches = [debugBatch('havit-bootstrap', '2026-09-28'), debugBatch('havit-bootstrap', '2026-09-29')];
    for (const [batch, mono, coreclr] of [[batches[0], 1000, 2000], [batches[1], 4000, 12000]]) {
        for (const [runtime, value] of [['mono', mono], ['coreclr', coreclr]]) {
            const metric = batch.runtimes[runtime].measurements['debug-first-run-to-first-render'];
            metric.valueMs = value;
            for (const attempt of metric.attempts) attempt.valueMs = value;
        }
    }
    const metric = buildDebugReport(publication(batches), 'havit-bootstrap', '14d', now).metrics[0];
    assert.equal(metric.comparison.value, 200);
    assert.equal(metric.averageComparison.value, 150);
    assert.equal(metric.latest.percentWindow.count, 2);
    assert.equal(metric.latest.coreclrWindow.mean, 7000);
    assert.equal(metric.latest.monoWindow.mean, 2500);
});
test('5 avg keeps its pre-crop lookback but never creates a summary outside the selected range', () => {
    const batches = ['2026-09-10', '2026-09-16', '2026-09-18', '2026-09-20', '2026-09-22', '2026-09-30']
        .map((day, i) => scaledBatch(day, i + 1));
    const pub = publication(batches);
    const narrow = buildDebugReport(pub, 'havit-bootstrap', '14d', now).metrics[0];
    const wide = buildDebugReport(pub, 'havit-bootstrap', '1m', now).metrics[0];
    assert.equal(narrow.points.length, 4);
    assert.equal(wide.points.length, 6);
    assert.deepEqual(narrow.latest.coreclrWindow, wide.latest.coreclrWindow);
    for (const point of narrow.points) {
        const other = wide.points.find(candidate => candidate.observation.sourceId === point.observation.sourceId);
        assert.deepEqual(point.coreclrWindow, other.coreclrWindow);
        assert.deepEqual(point.monoWindow, other.monoWindow);
        assert.deepEqual(point.percentWindow, other.percentWindow);
    }
    assert.equal(narrow.latest.coreclrWindow.count, 5);
    const empty = buildDebugReport(pub, 'havit-bootstrap', '14d', new Date('2027-01-01')).metrics[0];
    assert.equal(empty.latest, null);
    assert.equal(empty.averageComparison, null);
});
test('Debug loader uses immutable generation resources, exposes HTTP errors and keeps source caches separate', async () => {
    const resources = debugResources(), calls = [];
    const loader = new DebugLoader(new URL('https://example.test/data/views/debug/'), async url => {
        const key = url.pathname.split('/debug/')[1]; calls.push(key);
        return new Response(JSON.stringify(resources.get(key)));
    });
    const signal = new AbortController().signal;
    await loader.load('havit-bootstrap', signal);
    await loader.load('havit-bootstrap', signal);
    assert.equal(calls.filter(c => c.includes('havit-bootstrap.json')).length, 1);
    const bad = new DebugLoader(new URL('https://example.test/'), async () => new Response('', { status: 404 }));
    await assert.rejects(() => bad.load('havit-bootstrap', signal), /HTTP 404/);
});
test('Debug ownership ignores late responses and disposes charts on navigation', async () => {
    let resolve;
    let destroyed = 0;
    const session = new DebugSession({ load: () => new Promise(r => { resolve = r; }) }, {
        render() {}, dispose() { destroyed++; },
    }, () => now);
    const pending = session.load('havit-bootstrap', '14d', false);
    session.dispose(); resolve(publication());
    assert.equal(JSON.parse(await pending).status, 'cancelled');
    assert.ok(destroyed >= 2);
});

test('Debug graph settings reuse Focus rendering without reloading data or changing summaries', async () => {
    let loads = 0;
    const calls = [];
    const session = new DebugSession({ root: new URL('https://example.test/data/views/debug/'),
        load: async () => { loads++; return publication(); } }, {
        render(...args) { calls.push(args); }, dispose() {},
    }, () => now);
    const report = JSON.parse(await session.load('havit-bootstrap', '14d', false)).report;
    const visibility = { measurements: true, percentage: true };
    session.render('debug-graphs', false, true, visibility);
    session.render('debug-graphs', true, true, visibility);
    session.render('debug-graphs', true, false, visibility);
    assert.deepEqual(calls.map(args => args.slice(2)), [
        [false, true, visibility], [true, true, visibility], [true, false, visibility],
    ]);
    assert.equal(loads, 1);
    assert.deepEqual(calls[0][1].metrics, report.metrics);
    assert(calls.every(args => args[1] === calls[0][1]));
    session.dispose();
});
