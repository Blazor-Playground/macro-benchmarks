import assert from 'node:assert/strict';
import test from 'node:test';
import { FocusCharts, focusChartModel } from '../../src/bench-viewer/wwwroot/chart/focus-chart.js';
import { buildFocusReport } from '../../src/bench-viewer/wwwroot/chart/focus-data.js';
import {
    applyExperimentToFocusReport,
    focusExperimentDetail,
    validateFocusExperimentBundle,
} from '../../src/bench-viewer/wwwroot/chart/focus-experiment.js';
import { FocusSession } from '../../src/bench-viewer/wwwroot/chart/focus-interop.js';
import { monoGaFixture, publicationFor } from '../helpers/focus-fixture.mjs';

function sampleExperimentBundle() {
    return {
        schemaVersion: 1,
        kind: 'macro-benchmarks-experiment',
        experimental: true,
        experimentId: 'wasm-p1-parallel-brotli',
        title: 'WASM P1 + Parallel Brotli 3-PR stack',
        note: 'Composite split-PGO + parallel Brotli BCL & StaticWebAssets batching',
        createdAt: '2026-12-05T18:00:00Z',
        sdkVersion: '12.0.100-alpha.1.26602.107',
        bundledFrameworkTfm: 'net12.0',
        includeHostRuntime: true,
        hostRuntimeSwitches: {
            'System.IO.Compression.Brotli.EnableParallelCompression': true,
        },
        workflow: {
            repository: 'Blazor-Playground/macro-benchmarks',
            runId: 47150169366,
            runUrl: 'https://github.com/Blazor-Playground/macro-benchmarks/actions/runs/47150169366',
            harnessSha: '8984ca28b0000000000000000000000000000000',
        },
        sources: {
            coreclr: {
                component: 'runtime',
                base: {
                    repo: 'kotlarmilos/runtime',
                    ref: 'kotlarmilos-wasm-p1-perf-stack',
                    commit: 'a026aaf52b7a2515706516f200708d7118bb0100',
                    commitMessage: 'Prototype earlier WebCIL download-slot release',
                    url: 'https://github.com/kotlarmilos/runtime/commit/a026aaf52b7a2515706516f200708d7118bb0100',
                },
                overlays: [
                    {
                        kind: 'pr',
                        repo: 'radekdoulik/runtime',
                        ref: 'radekdoulik-runtime-internal-brotli',
                        commit: '19f011e423c73cd57f0940cfeb6dcf8d15f9f915',
                        prNumber: 138778,
                        title: 'Add opt-in bounded parallel Brotli writes',
                        url: 'https://github.com/dotnet/runtime/pull/138778',
                    },
                ],
                mergedCommit: '1111111111111111111111111111111111111111',
            },
            sdk: {
                component: 'sdk',
                base: {
                    repo: 'dotnet/sdk',
                    ref: '3333333333333333333333333333333333333333',
                    commit: '3333333333333333333333333333333333333333',
                    url: 'https://github.com/dotnet/sdk/commit/3333333333333333333333333333333333333333',
                },
                overlays: [
                    {
                        kind: 'pr',
                        repo: 'radekdoulik/sdk',
                        ref: 'radekdoulik-sdk-parallel-brotli',
                        commit: 'a4344e5101cd26cdc1aa159b10af07b3e3009c58',
                        prNumber: 57447,
                        title: 'Feed one large static asset to BrotliStream in batches',
                        url: 'https://github.com/dotnet/sdk/pull/57447',
                    },
                ],
                mergedCommit: '2222222222222222222222222222222222222222',
            },
        },
        cells: [
            {
                app: 'havit-bootstrap',
                runtime: 'coreclr',
                preset: 'aot',
                profile: 'mobile',
                engine: 'chrome',
                replicas: 2,
                metrics: {
                    'time-to-first-render-cold': 1850,
                },
            },
            {
                app: 'havit-bootstrap',
                runtime: 'coreclr',
                preset: 'aot',
                profile: 'desktop',
                engine: 'chrome',
                replicas: 2,
                metrics: {
                    'time-to-first-render-cold': 620,
                    'havit-walkthrough': 4100,
                    'download-size-cold': 4 * 1048576,
                    'compile-time': 26060,
                },
            },
            {
                app: 'havit-bootstrap',
                runtime: 'coreclr',
                preset: 'r2r-pgo',
                profile: 'mobile',
                engine: 'chrome',
                replicas: 2,
                metrics: {
                    'time-to-first-render-cold': 1520,
                },
            },
            {
                app: 'havit-bootstrap',
                runtime: 'coreclr',
                preset: 'r2r-pgo',
                profile: 'desktop',
                engine: 'chrome',
                replicas: 2,
                metrics: {
                    'time-to-first-render-cold': 540,
                    'havit-walkthrough': 4250,
                    'download-size-cold': 3 * 1048576,
                    'compile-time': 24800,
                },
            },
        ],
    };
}

test('validateFocusExperimentBundle enforces schema, slug, safe URLs, and positive metrics', () => {
    const valid = validateFocusExperimentBundle(sampleExperimentBundle(), 'wasm-p1-parallel-brotli');
    assert.equal(valid.experimentId, 'wasm-p1-parallel-brotli');
    const defaultPublish = structuredClone(sampleExperimentBundle());
    defaultPublish.cells[0].preset = 'default-publish';
    assert.equal(validateFocusExperimentBundle(defaultPublish).cells[0].preset, 'default-publish');
    assert.throws(() => validateFocusExperimentBundle({ ...sampleExperimentBundle(), experimental: false }), /non-experimental/);
    assert.throws(() => validateFocusExperimentBundle(sampleExperimentBundle(), 'different-id'), /does not match requested/);
    assert.throws(
        () => validateFocusExperimentBundle({
            ...sampleExperimentBundle(),
            workflow: { repository: 'Blazor-Playground/macro-benchmarks', runUrl: 'javascript:alert(1)' },
        }),
        /invalid workflow\.runUrl/,
    );
});

test('applyExperimentToFocusReport attaches horizontal lines across all four metrics and scales domains', () => {
    const base = buildFocusReport(publicationFor('havit-bootstrap'), 'havit-bootstrap', '14d', new Date('2026-09-20'));
    const bundle = validateFocusExperimentBundle(sampleExperimentBundle());
    const overlaid = applyExperimentToFocusReport(base, bundle, 'auto');

    assert.equal(overlaid.experiment.experimentId, 'wasm-p1-parallel-brotli');
    assert.deepEqual(
        overlaid.experiment.chips.map(c => c.label),
        [
            'kotlarmilos/runtime@kotlarmilos-wasm-p1-perf-stack (a026aaf5)',
            'dotnet/runtime#138778',
            'dotnet/sdk#57447',
        ],
    );
    assert(overlaid.experiment.availablePresets.includes('r2r-pgo'));
    assert.deepEqual(overlaid.experiment.measuredApps, ['havit-bootstrap']);

    for (const metric of overlaid.metrics) {
        assert(metric.experiment.coreclrValue > 0, `expected horizontal line value for ${metric.id}`);
        assert(metric.experiment.percentValue !== null, `expected percentage line value for ${metric.id}`);
        assert(metric.experiment.deltaVsLiveCoreclr !== null, `expected delta vs live CoreCLR for ${metric.id}`);

        const measModel = focusChartModel(metric, false, false, { measurements: true, percentage: false });
        assert.equal(measModel.experimentLines.length, 1);
        assert.equal(measModel.experimentLines[0].axis, 'y');
        assert(measModel.runtimeMax > measModel.experimentLines[0].value, 'y-axis domain includes horizontal line');

        const pctModel = focusChartModel(metric, false, false, { measurements: false, percentage: true });
        assert.equal(pctModel.experimentLines.length, 1);
        assert.equal(pctModel.experimentLines[0].axis, 'comparison');
        assert(pctModel.percentMin < pctModel.experimentLines[0].value && pctModel.percentMax > pctModel.experimentLines[0].value);
    }

    const pgoOverlaid = applyExperimentToFocusReport(base, bundle, 'r2r-pgo');
    assert.equal(pgoOverlaid.metrics[0].experiment.coreclrPreset, 'r2r-pgo');
    assert.equal(pgoOverlaid.metrics[0].experiment.coreclrValue, 1520);

    const detail = focusExperimentDetail(pgoOverlaid, bundle);
    assert(detail.sections.some(s => s.title === 'CoreCLR source composition'));
    assert(detail.sections.some(s => s.title === 'SDK StaticWebAssets composition'));

    // Split-R2R bundle without 'aot': auto falls back to r2r-split and adds eager download line
    const splitOnlyBundle = validateFocusExperimentBundle({
        ...sampleExperimentBundle(),
        cells: [
            {
                app: 'havit-bootstrap',
                runtime: 'coreclr',
                preset: 'r2r-split',
                profile: 'desktop',
                engine: 'chrome',
                metrics: {
                    'compile-time': 51000,
                    'download-size-cold': 8_297_000,
                    'download-size-eager-cold': 5_038_000,
                    'time-to-first-render-cold': 1320,
                    'havit-walkthrough': 7500,
                },
                replicas: 3,
                buildEnvironment: { os: 'Ubuntu 24.04.5 LTS', arch: 'x64', cpu: 'AMD EPYC 7763 64-Core Processor' },
                environments: [
                    { os: 'Ubuntu 24.04.5 LTS', arch: 'arm64', cpu: 'Arm Neoverse-N1 (0x41:0xd0c r3p1)' },
                    { os: 'Ubuntu 24.04.5 LTS', arch: 'arm64', cpu: 'Arm Neoverse-N1 (0x41:0xd0c r3p1)' },
                    { os: 'Ubuntu 24.04.5 LTS', arch: 'arm64', cpu: 'Microsoft Azure Cobalt 100 (0x6d:0xd49 r0p0)' },
                ],
            },
            {
                app: 'havit-bootstrap',
                runtime: 'coreclr',
                preset: 'r2r-split',
                profile: 'mobile',
                engine: 'chrome',
                metrics: {
                    'compile-time': 51000,
                    'download-size-cold': 8_297_000,
                    'download-size-eager-cold': 5_038_000,
                    'time-to-first-render-cold': 6200,
                },
                replicas: 2,
            },
        ],
    });
    const splitOverlaid = applyExperimentToFocusReport(base, splitOnlyBundle, 'auto');
    const downloadMetric = splitOverlaid.metrics.find(m => m.id === 'download');
    assert.equal(downloadMetric.experiment.coreclrPreset, 'r2r-split');
    assert.equal(downloadMetric.experiment.shortLabel, 'Exp CoreCLR (r2r-split)');
    assert.equal(downloadMetric.experiment.coreclrValue, 8_297_000);
    assert.equal(downloadMetric.experiment.coreclrEagerValue, 5_038_000);
    assert(downloadMetric.experiment.deltaVsLiveMono !== null, 'primary KPI comparison vs Mono exists');
    assert(downloadMetric.experiment.deltaEagerVsLiveMono !== null, 'eager comparison vs Mono exists');
    const dlModel = focusChartModel(downloadMetric, false, false, { measurements: true, percentage: false });
    assert.deepEqual(dlModel.experimentLines.map(l => l.key), ['exp-coreclr', 'exp-coreclr-eager']);

    const splitDetail = focusExperimentDetail(splitOverlaid, splitOnlyBundle);
    const execEnv = splitDetail.sections.find(s => s.title === 'Execution environments (havit-bootstrap)');
    assert(execEnv, 'expected Execution environments section');
    assert(execEnv.rows.some(r => r.label === 'Build host' && r.value.includes('AMD EPYC 7763')));
    assert(execEnv.rows.some(r => r.label === 'coreclr/r2r-split (desktop)'
        && r.value.includes('2× Ubuntu 24.04.5 LTS · arm64 · Arm Neoverse-N1')
        && r.value.includes('1× Ubuntu 24.04.5 LTS · arm64 · Microsoft Azure Cobalt 100')));
});

test('default publish experiment overlays keep the fixed Mono .NET11 GA baseline', () => {
    const fixture = monoGaFixture();
    const base = buildFocusReport(publicationFor('havit-bootstrap', fixture), 'havit-bootstrap', '14d',
        new Date('2026-09-20'), { flavor: 'default-release', startupProfile: 'mobile' });
    const bundle = sampleExperimentBundle();
    bundle.cells = bundle.cells.slice(0, 2).map(cell => ({ ...cell, preset: 'default-publish' }));
    bundle.cells.push(
        {
            app: 'havit-bootstrap', runtime: 'mono', preset: 'no-workload', profile: 'mobile', engine: 'chrome',
            replicas: 2, metrics: { 'time-to-first-render-cold': 9999 },
        },
        {
            app: 'havit-bootstrap', runtime: 'mono', preset: 'no-workload', profile: 'desktop', engine: 'chrome',
            replicas: 2, metrics: {
                'time-to-first-render-cold': 9999,
                'havit-walkthrough': 9999,
                'download-size-cold': 9999,
                'compile-time': 9999,
            },
        },
    );
    const overlaid = applyExperimentToFocusReport(base, validateFocusExperimentBundle(bundle));
    for (const metric of overlaid.metrics) {
        assert.equal(metric.experiment.coreclrPreset, 'default-publish');
        assert.equal(metric.experiment.monoValue, null);
        assert.equal(metric.experiment.monoPreset, null);
        assert.equal(metric.experiment.percentBaselineKind, 'live-mono');
        assert.equal(metric.latest.mono, metric.id === 'startup' ? 200 : 100);
    }
});

test('FocusCharts draws horizontal experiment lines across full chart width without altering datasets', () => {
    const names = ['Chart', 'document', 'HTMLCanvasElement'];
    const originals = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
    const charts = [];
    const drawCalls = [];
    const context = {
        save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, stroke() {},
        fillRect() { drawCalls.push(['fillRect']); },
        strokeRect() { drawCalls.push(['strokeRect']); },
        fillText(text, x, y) { drawCalls.push(['text', text, x, y]); },
        setLineDash(value) { drawCalls.push(['dash', value]); },
        moveTo(x, y) { drawCalls.push(['move', x, y]); },
        lineTo(x, y) { drawCalls.push(['line', x, y]); },
        measureText(value) { return { width: value.length * 5 }; },
    };
    class Canvas {
        clientWidth = 420;
        getContext() { return context; }
    }
    class Chart {
        constructor(_ctx, config) { this.config = config; charts.push(this); }
        destroy() {}
    }
    Object.assign(globalThis, { Chart, HTMLCanvasElement: Canvas, document: { getElementById: () => new Canvas() } });
    try {
        const base = buildFocusReport(publicationFor('havit-bootstrap'), 'havit-bootstrap', '14d', new Date('2026-09-20'));
        const overlaid = applyExperimentToFocusReport(base, validateFocusExperimentBundle(sampleExperimentBundle()));
        new FocusCharts().render('exp-owner', overlaid, false, false, { measurements: true, percentage: false });
        assert.equal(charts.length, 4);
        assert.equal(charts[3].config.data.datasets.length, 2, 'live datasets remain CoreCLR + Mono');

        drawCalls.length = 0;
        charts[3].config.plugins[0].afterDatasetsDraw({
            ctx: context,
            chartArea: { left: 20, right: 380, top: 10, bottom: 160 },
            scales: { y: { getPixelForValue: () => 95 } },
        });
        assert(drawCalls.some(c => c[0] === 'move' && c[1] === 20 && c[2] === 95));
        assert(drawCalls.some(c => c[0] === 'line' && c[1] === 380 && c[2] === 95));
        assert(!drawCalls.some(c => c[0] === 'fillRect' || c[0] === 'strokeRect' || c[0] === 'text'),
            'no pill rectangles or text labels are drawn inside the canvas plot area');
    } finally {
        names.forEach((name, index) => originals[index]
            ? Object.defineProperty(globalThis, name, originals[index]) : Reflect.deleteProperty(globalThis, name));
    }
});

test('default FocusSession.load makes zero experiment requests while loadExperiment fetches and caches bundle', async () => {
    const originalFetch = globalThis.fetch;
    const fetchedUrls = [];
    globalThis.fetch = async url => {
        fetchedUrls.push(String(url));
        return {
            ok: true,
            status: 200,
            async json() { return sampleExperimentBundle(); },
        };
    };
    try {
        const session = new FocusSession(
            { async load(app) { return publicationFor(app); } },
            { dispose() {}, render() {} },
            () => new Date('2026-09-20T12:00:00Z'),
        );
        const normal = JSON.parse(await session.load('havit-bootstrap', '14d'));
        assert.equal(fetchedUrls.length, 0, 'default load never fetches data/experiments/*');
        assert.equal(normal.report.experiment, undefined);

        const exp1 = JSON.parse(await session.loadExperiment(
            'http://127.0.0.1:8080/macro-benchmarks/',
            'wasm-p1-parallel-brotli',
            'havit-bootstrap',
            '14d',
        ));
        assert.equal(fetchedUrls.length, 1);
        assert.equal(fetchedUrls[0], 'http://127.0.0.1:8080/macro-benchmarks/data/experiments/wasm-p1-parallel-brotli.json');
        assert.equal(exp1.report.experiment.experimentId, 'wasm-p1-parallel-brotli');

        // Range/flavor change reuses cached experiment bundle without another fetch
        await session.loadExperiment(
            'http://127.0.0.1:8080/macro-benchmarks/',
            'wasm-p1-parallel-brotli',
            'havit-bootstrap',
            '1m',
        );
        assert.equal(fetchedUrls.length, 1);
    } finally {
        globalThis.fetch = originalFetch;
    }
});
