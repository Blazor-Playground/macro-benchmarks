import { test, expect } from 'playwright/test';
import { debugBatch, debugResources, routeDebugFixture, monoGaDebugBatch, reusedMonoDebugBatch } from '../helpers/debug-fixture.mjs';

test('local Radzen selection displays the gallery walkthrough and can switch back to Havit', async ({ page }) => {
    const radzen = debugBatch('radzen-blazor');
    radzen.environment.controlled = false;
    radzen.environment.comparisonScope = 'local-paired';
    await routeDebugFixture(page, debugResources([debugBatch(), radzen]), true);
    await page.goto('/macro-benchmarks/net12-debug?local=true');
    await page.locator('#debug-app').selectOption('radzen-blazor');
    const walkthrough = page.locator('[data-metric="walkthrough"]');
    await expect(walkthrough).toContainText('offline Radzen gallery');
    await expect(walkthrough.locator('.focus-values dd')).toHaveText(['7.50 s', '6.00 s']);
    await expect(walkthrough).toContainText('Full local paired run');
    await page.locator('#debug-app').selectOption('havit-bootstrap');
    await expect(walkthrough).toContainText('existing Havit interaction');
});

test('clean Debug renders real cards, values, capability gaps and reusable Chart.js curves', async ({ page }) => {
    await routeDebugFixture(page);
    await page.goto('/macro-benchmarks/net12-debug');
    await expect(page.getByRole('heading', { name: 'NET12 dev-loop.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'NET12 dev-loop', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveTitle('NET12 dev-loop - .NET WASM Benchmarks');
    await expect(page.locator('.focus-cohort')).toContainText('dev-loop · Debug (SDK defaults)');
    await expect(page.locator('.debug-dashboard .focus-card')).toHaveCount(5);
    const first = page.locator('[data-metric="first-run"]');
    await expect(page.locator('.debug-dashboard .debug-provenance')).toHaveCount(0);
    await expect(first).not.toContainText('SDK day');
    await expect(first).not.toContainText('Batch started');
    await expect(first.locator('.focus-values dd')).toHaveText(['1.25 s', '1.00 s']);
    await expect(first.locator('.focus-percentage')).toHaveText('25.0%');
    const hot = page.locator('[data-metric="hot-reload"]');
    await expect(hot.locator('.focus-percentage')).toHaveCount(0);
    await expect(hot.locator('.focus-values dd')).toHaveText(['Not available', '5,000.0 ms']);
    await expect(hot.getByText(/MetadataUpdater.IsSupported=false/)).toBeVisible();
    const canvas = first.locator('canvas');
    await expect(canvas).toBeVisible();
    const point = await canvas.evaluate(element => {
        const chart = Chart.getChart(element);
        const rendered = chart.getDatasetMeta(0).data.at(-1);
        return { x: rendered.x, y: rendered.y };
    });
    await canvas.hover({ position: point });
    await expect.poll(() => canvas.evaluate(element => Chart.getChart(element).tooltip.opacity)).toBe(1);
    const tooltip = await canvas.evaluate(element => {
        const native = Chart.getChart(element).tooltip;
        return [...native.title, ...native.body.flatMap(item => item.lines)].join('\n');
    });
    expect(tooltip).toContain('SDK day 2026-09-29 (UTC)');
    expect(tooltip).toContain('Runtime pack commit 2026-09-28 (UTC)');
    await canvas.click({ position: point });
    const detail = page.getByRole('dialog', { name: 'First dotnet run' });
    await expect(detail).toBeVisible();
    await expect(detail).toContainText('12.0.0-alpha.1.26429.4');
    await expect(detail).toContainText('2026-09-29 06:15:00 UTC');
    await expect(detail).toContainText('2026-09-28 04:30:00 UTC');
    await expect(detail).toContainText('2026-09-28 08:30:00 UTC');
    await expect(detail).toContainText('2026-09-29 12:00:00 UTC');
    await expect(detail).toContainText('fixture-2026-09-29-havit-bootstrap');
    await expect(detail.getByRole('link', { name: 'a'.repeat(40) })).toHaveAttribute('href',
        `https://github.com/dotnet/sdk/commit/${'a'.repeat(40)}`);
    await expect(detail.getByRole('link', { name: 'b'.repeat(40) })).toHaveAttribute('href',
        `https://github.com/dotnet/runtime/commit/${'b'.repeat(40)}`);
    await detail.getByRole('button', { name: 'Close graph detail panel' }).click();
    await expect(detail).toHaveCount(0);
    await page.locator('#debug-measurements').uncheck();
    await expect(page.locator('.debug-dashboard canvas')).toHaveCount(0);
    await expect(first.locator('.focus-percentage')).toHaveText('25.0%');
    await page.locator('#debug-percentage').check();
    await expect(first.locator('canvas')).toBeVisible();
    await expect(hot.locator('canvas')).toHaveCount(0);
    await page.locator('#debug-app').selectOption('empty-blazor');
    await expect(page.locator('[data-metric="walkthrough"] .debug-reason')).toHaveCount(2);
    await expect(page.locator('[data-metric="walkthrough"] .debug-reason').first()).toContainText('No elapsed-time walkthrough for this app');
    await page.getByRole('button', { name: '14 days', exact: true }).click();
});

test('Debug fetch failures remain errors, never legacy fallback, and narrow layout is usable', async ({ page }) => {
    await routeDebugFixture(page);
    await page.route('**/data/views/debug/index.json', route => route.fulfill({ status: 503, body: 'unavailable' }));
    await page.goto('/macro-benchmarks/net12-debug');
    await expect(page.getByRole('alert')).toContainText('HTTP 503');
    await page.unroute('**/data/views/debug/index.json');
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await expect(page.locator('.debug-dashboard .focus-card')).toHaveCount(5);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('link', { name: 'NET12 focus', exact: true }).click();
    await expect(page.locator('.debug-dashboard')).toHaveCount(0);
    await page.getByRole('link', { name: 'NET12 dev-loop', exact: true }).click();
    await expect(page.locator('.debug-dashboard .focus-card')).toHaveCount(5);
});

test('14-day history shows every recorded environment without a cohort selector', async ({ page }) => {
    const batches = ['2026-09-27', '2026-09-28', '2026-09-29', '2026-09-30'].map((day, i) => {
        const batch = debugBatch('havit-bootstrap', day);
        batch.environment.cpu = i === 2 ? 'Intel Xeon' : `AMD EPYC ${i}`;
        batch.environment.os = i % 2 ? 'linux 7.0' : 'linux 6.17';
        batch.environment.node = i % 2 ? 'v24.22.0' : 'v24.21.0';
        batch.environment.memoryBytes += i * 4096;
        for (const runtime of Object.values(batch.runtimes)) {
            const host = i === 2 ? 'linux-arm64' : 'linux-x64';
            runtime.properties.NETCoreSdkRuntimeIdentifier = host;
            for (const metric of Object.values(runtime.measurements)) {
                if (metric.valueMs !== null) metric.valueMs *= i + 1;
                for (const attempt of metric.attempts) {
                    attempt.properties.NETCoreSdkRuntimeIdentifier = host;
                    if (attempt.valueMs !== null) attempt.valueMs *= i + 1;
                }
            }
        }
        return batch;
    });
    const old = debugBatch('havit-bootstrap', '2026-09-14');
    await routeDebugFixture(page, debugResources([old, ...batches]));
    await page.goto('/macro-benchmarks/net12-debug');
    await expect(page.locator('#debug-cohort')).toHaveCount(0);
    await expect(page.getByText('All recorded environments.', { exact: false })).toBeVisible();
    const first = page.locator('[data-metric="first-run"]');
    await expect(first.locator('.focus-values dd')).toHaveText(['5.00 s', '4.00 s']);
    const pointCount = () => first.locator('canvas').evaluate(element => Chart.getChart(element)?.data.datasets[0].data.length);
    await expect.poll(pointCount).toBe(4);
    await page.getByRole('button', { name: '1 month', exact: true }).click();
    await expect.poll(pointCount).toBe(5);
    await page.getByRole('button', { name: '14 days', exact: true }).click();
    await expect.poll(pointCount).toBe(4);
    await page.getByRole('button', { name: 'Refresh data', exact: true }).click();
    await expect(first.locator('.focus-values dd')).toHaveText(['5.00 s', '4.00 s']);
    await expect.poll(pointCount).toBe(4);
});

test('full local paired values and percentages are labeled as local experiments, not smoke or CI', async ({ page }) => {
    const batch = debugBatch();
    batch.environment.controlled = false;
    batch.environment.comparisonScope = 'local-paired';
    await routeDebugFixture(page, debugResources([batch]));
    await page.goto('/macro-benchmarks/net12-debug');
    const first = page.locator('[data-metric="first-run"]');
    await expect(first.locator('.focus-percentage')).toHaveText('25.0%');
    await expect(first.locator('.debug-result-status').last()).toContainText('Full local paired run');
    await expect(first.locator('.debug-result-status').last()).toContainText('not CI');
    await expect(first).not.toContainText('Smoke run');
});

test('historical Mono uses a filtered ten-run mean without claiming new trials or a same-runner pair', async ({ page }) => {
    const sources = Array.from({ length: 10 }, (_, i) => monoGaDebugBatch('havit-bootstrap', `2026-09-${20 + i}`));
    for (const source of sources) source.environment.os = 'Mono baseline OS';
    const outlier = sources.at(-1).runtimes.mono.measurements['debug-first-run-to-first-render'];
    outlier.valueMs = 100_000;
    for (const attempt of outlier.attempts) attempt.valueMs = outlier.valueMs;
    const current = reusedMonoDebugBatch(sources);
    current.environment.os = 'CoreCLR runner OS';
    await routeDebugFixture(page, debugResources([...sources, current]));
    await page.goto('/macro-benchmarks/net12-debug');
    const card = page.locator('[data-metric="first-run"]');
    await expect(card).toHaveAttribute('data-status', 'ready');
    await expect(card.locator('.focus-values dd')).toHaveText(['1.25 s', '1.00 s']);
    await expect(card.locator('.focus-summary-note')).toContainText('Historical Mono mean: 9/10 prior runs retained');
    await expect(card.locator('.focus-summary-note')).toContainText('Not a same-runner pair');
    await expect(card).toContainText('9/10 previous runs retained');
    await expect(card.locator('.debug-average-values [data-runtime="mono"]')).toHaveCount(0);
    const canvas = card.locator('canvas');
    await page.getByRole('button', { name: '5-point average', exact: true }).click();
    await expect.poll(() => canvas.evaluate(element => Chart.getChart(element).data.datasets[1].data.at(-2).y)).toBe(20.8);
    await expect.poll(() => canvas.evaluate(element => Chart.getChart(element).data.datasets[1].data.at(-1).y)).toBe(1);
    await expect(card.locator('.debug-average-values [data-runtime="mono"]')).toHaveCount(0);
    const point = await canvas.evaluate(element => {
        const point = Chart.getChart(element).getDatasetMeta(1).data.at(-1);
        return { x: point.x, y: point.y };
    });
    await canvas.hover({ position: point });
    await expect.poll(() => canvas.evaluate(element => Chart.getChart(element).tooltip.opacity)).toBe(1);
    const tooltip = await canvas.evaluate(element => Chart.getChart(element).tooltip.body.flatMap(item => item.lines).join(' '));
    expect(tooltip).toContain('Mono Debug baseline');
    expect(tooltip).toContain('Historical Mono mean: 9/10');
    await canvas.click({ position: point });
    const detail = page.getByRole('dialog', { name: 'First dotnet run' });
    await expect(detail).toContainText('Not a same-runner pair');
    await expect(detail).toContainText('Mono baseline OS');
    await expect(detail).toContainText('CoreCLR runner OS');
});

test('latest and 5 avg summaries remain distinct and visible with graphs off', async ({ page }) => {
    const batches = ['2026-09-27', '2026-09-28', '2026-09-29', '2026-09-30'].map((day, i) => {
        const batch = debugBatch('havit-bootstrap', day);
        batch.environment.cpu = `Runner ${i}`;
        for (const runtime of Object.values(batch.runtimes)) for (const metric of Object.values(runtime.measurements)) {
            if (metric.valueMs !== null) metric.valueMs *= i + 1;
            for (const attempt of metric.attempts) if (attempt.valueMs !== null) attempt.valueMs *= i + 1;
        }
        return batch;
    });
    await routeDebugFixture(page, debugResources(batches));
    await page.goto('/macro-benchmarks/net12-debug');
    const first = page.locator('[data-metric="first-run"]');
    await expect(first.locator('.focus-values dd')).toHaveText(['5.00 s', '4.00 s']);
    await expect(first.locator('.debug-average-values dd')).toHaveText(['3.12 s', '2.50 s']);
    await expect(first.locator('.debug-average-values [data-runtime="coreclr"]')).toHaveAttribute('data-count', '4');
    await expect(first.locator('.focus-rolling-caption')).toContainText('5 avg');
    await expect(first.locator('.focus-rolling-caption')).toHaveAttribute('data-count', '4');
    const canvas = first.locator('canvas'), average = page.getByRole('button', { name: '5-point average', exact: true });
    const raw = page.getByRole('button', { name: 'No average', exact: true }), bands = page.getByLabel('Show min-max bands', { exact: true });
    const lastCoreclr = () => canvas.evaluate(element => Chart.getChart(element).data.datasets[0].data.at(-1).y);
    await expect(raw).toHaveAttribute('aria-pressed', 'true');
    await expect(bands).toBeDisabled();
    await expect(bands).toBeChecked();
    await expect.poll(lastCoreclr).toBe(5);
    await average.click();
    await expect(average).toHaveAttribute('aria-pressed', 'true');
    await expect(bands).toBeEnabled();
    await expect.poll(lastCoreclr).toBe(3.125);
    const withBands = await canvas.screenshot();
    await bands.uncheck();
    await expect.poll(async () => (await canvas.screenshot()).equals(withBands)).toBe(false);
    await expect.poll(lastCoreclr).toBe(3.125);
    await raw.click();
    await expect(bands).toBeDisabled();
    await expect(bands).not.toBeChecked();
    await expect.poll(lastCoreclr).toBe(5);
    await average.click();
    await expect(bands).toBeEnabled();
    await expect(bands).not.toBeChecked();
    await expect.poll(lastCoreclr).toBe(3.125);
    await expect(first.locator('.focus-values dd')).toHaveText(['5.00 s', '4.00 s']);
    await expect(first.locator('.debug-average-values dd')).toHaveText(['3.12 s', '2.50 s']);
    const hot = page.locator('[data-metric="hot-reload"]');
    await expect(hot.locator('.debug-average-values dd')).toHaveText(['Not available', '12,500.0 ms']);
    await expect(hot.locator('.focus-rolling-caption')).toHaveCount(0);
    const rebuild = page.locator('[data-metric="rebuild"]');
    await rebuild.locator('.debug-build-breakdown summary').click();
    await expect(rebuild.locator('.debug-build-detail').last()).toContainText('CoreCLR 12.50 s (4/5)');
    await page.locator('#debug-measurements').uncheck();
    await expect(page.locator('.debug-dashboard canvas')).toHaveCount(0);
    await expect(average).toBeDisabled();
    await expect(raw).toBeDisabled();
    await expect(bands).toBeDisabled();
    await expect(first.locator('.debug-average-values dd')).toHaveText(['3.12 s', '2.50 s']);
    await page.locator('#debug-percentage').check();
    await expect(average).toBeEnabled();
    await expect.poll(() => first.locator('canvas').evaluate(element => Chart.getChart(element).data.datasets[0].label)).toBe('CoreCLR vs Mono (%)');
    await page.locator('#debug-percentage').uncheck();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('issue scenarios separate run-to-render from edit-to-render and keep build time as a breakdown', async ({ page }) => {
    await routeDebugFixture(page);
    await page.goto('/macro-benchmarks/net12-debug');
    const run = page.getByRole('region', { name: 'Run to first render', exact: true });
    const edit = page.getByRole('region', { name: 'Incremental development loop', exact: true });
    const optional = page.getByRole('region', { name: 'Walkthrough (optional)', exact: true });
    await expect(run.locator('.focus-card')).toHaveCount(2);
    await expect(edit.locator('.focus-card')).toHaveCount(2);
    await expect(optional.locator('.focus-card')).toHaveCount(1);
    await expect(run.getByRole('heading', { name: 'First dotnet run', level: 3, exact: true })).toBeVisible();
    await expect(run.getByRole('heading', { name: 'Incremental dotnet run', level: 3, exact: true })).toBeVisible();
    await expect(run.locator('.debug-boundary')).toHaveText([
        'Start dotnet run to first render', 'Start dotnet run to first render',
    ]);
    await expect(run.locator('[data-metric="incremental-run"]')).toContainText('not stopping the previous run');
    const rebuild = edit.locator('[data-metric="rebuild"]');
    await expect(rebuild.getByRole('heading', { name: 'Incremental rebuild', level: 3, exact: true })).toBeVisible();
    await expect(edit.locator('.debug-boundary')).toHaveText([
        'Save edit to updated render', 'Save edit to updated render',
    ]);
    await expect(rebuild).toContainText('Includes shutdown time');
    await expect(rebuild.locator('.debug-build-detail').first()).toBeHidden();
    await rebuild.locator('.debug-build-breakdown summary').click();
    await expect(rebuild.locator('.debug-build-detail').first()).toContainText('not a separate end-to-end metric');
    await expect(page.locator('.focus-heading a')).toHaveAttribute('href', 'https://github.com/dotnet/runtime/issues/133691');
    await page.locator('#debug-app').selectOption('empty-blazor');
    await page.getByRole('button', { name: '1 month', exact: true }).click();
    await page.getByRole('link', { name: 'Metric definitions', exact: true }).click();
    await expect(page).toHaveURL(/\/macro-benchmarks\/net12-debug#debug-methodology$/);
    await expect(page.locator('#debug-app')).toHaveValue('empty-blazor');
    await expect(page.getByRole('button', { name: '1 month', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-metric="first-run"] .focus-values dd')).toHaveText(['1.25 s', '1.00 s']);
    await expect(page.locator('.debug-dashboard .focus-card')).toHaveCount(5);
    const definitions = page.locator('#debug-methodology');
    await expect(definitions).toHaveAttribute('open', '');
    await expect(definitions.locator('summary')).toBeInViewport();
    await expect(definitions.locator('p').first()).toBeVisible();
    await expect(definitions).toContainText('previous process is already stopped');
    await expect(definitions).toContainText('while the app is running');
    await definitions.locator('summary').click();
    await expect(definitions).not.toHaveAttribute('open', '');
    await page.getByRole('link', { name: 'Metric definitions', exact: true }).click();
    await expect(definitions).toHaveAttribute('open', '');
    await expect(definitions.locator('summary')).toBeInViewport();
});

test('definitions deep link opens during loading, stays in view after data arrives and works on reload', async ({ page }) => {
    await routeDebugFixture(page);
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('**/data/views/debug/index.json', async route => {
        await pending;
        await route.fallback();
    });
    try {
        await page.goto('/macro-benchmarks/net12-debug#debug-methodology');
        const definitions = page.locator('#debug-methodology');
        await expect(definitions).toHaveAttribute('open', '');
        await expect(definitions.locator('summary')).toBeInViewport();
        release();
        await expect(page.locator('.debug-dashboard .focus-card')).toHaveCount(5);
        await expect(definitions.locator('summary')).toBeInViewport();
        await page.reload();
        await expect(page.locator('.debug-dashboard .focus-card')).toHaveCount(5);
        await expect(definitions).toHaveAttribute('open', '');
        await expect(definitions.locator('summary')).toBeInViewport();
    } finally { release(); }
});

test('definitions deep link remains usable when measurement loading fails', async ({ page }) => {
    await routeDebugFixture(page);
    await page.route('**/data/views/debug/index.json', route => route.fulfill({ status: 503, body: 'unavailable' }));
    await page.goto('/macro-benchmarks/net12-debug#debug-methodology');
    await expect(page.getByRole('alert')).toContainText('HTTP 503');
    const definitions = page.locator('#debug-methodology');
    await expect(definitions).toHaveAttribute('open', '');
    await expect(definitions.locator('p').first()).toBeVisible();
    await expect(definitions.locator('summary')).toBeInViewport();
});

test('14-day default excludes older SDKs until a wider history window is selected', async ({ page }) => {
    const batch = debugBatch('havit-bootstrap', '2026-09-14');
    batch.measuredAt = '2026-09-30T12:00:00Z';
    for (const runtime of Object.values(batch.runtimes)) {
        for (const metric of Object.values(runtime.measurements)) {
            for (const attempt of metric.attempts) attempt.startedAt = batch.measuredAt;
        }
    }
    await routeDebugFixture(page, debugResources([batch]));
    await page.goto('/macro-benchmarks/net12-debug');
    const first = page.locator('[data-metric="first-run"]');
    await expect(page.getByRole('button', { name: '14 days', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(first.locator('.focus-values dd')).toHaveText(['Not available', 'Not available']);
    await page.getByRole('button', { name: '1 month', exact: true }).click();
    await expect(page.getByRole('button', { name: '1 month', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(first.locator('.focus-values dd')).toHaveText(['1.25 s', '1.00 s']);
    await expect(first).not.toContainText('SDK day');
    await expect(first).not.toContainText('Batch started');
    await page.getByRole('button', { name: '14 days', exact: true }).click();
    await expect(first.locator('.focus-values dd')).toHaveText(['Not available', 'Not available']);
    await page.getByRole('button', { name: '1 month', exact: true }).click();
    await expect(first.locator('.focus-values dd')).toHaveText(['1.25 s', '1.00 s']);
});
