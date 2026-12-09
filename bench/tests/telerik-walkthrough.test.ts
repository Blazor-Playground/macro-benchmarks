import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { startStaticServer } from '../src/lib/measure-utils.js';
import { runTelerikWalkthrough } from '../src/lib/telerik-walkthrough.js';

test('Telerik renders every included sample page without external services or browser errors', {
    skip: !process.env.TELERIK_WWWROOT,
    timeout: 600_000,
}, async t => {
    const { chromium } = await import('playwright');
    const server = await startStaticServer(resolve(process.env.TELERIK_WWWROOT!));
    t.after(() => server.close());
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome', headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const url = `http://127.0.0.1:${server.port}/`;
    const external: string[] = [];
    const errors: string[] = [];
    const visited: string[] = [];
    t.after(() => {
        if (errors.length) t.diagnostic(errors.slice(0, 20).join('\n'));
        if (external.length) t.diagnostic(`External requests: ${external.join(', ')}`);
        if (visited.length) t.diagnostic(`Last route: ${visited.at(-1)}`);
    });
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
        const route = message.text().match(/^\[telerik-walkthrough\] navigating to \/(.*)$/);
        if (route) visited.push(route[1]);
    });
    page.on('response', response => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });
    await page.route('**/*', async route => {
        if (new URL(route.request().url()).origin !== new URL(url).origin) {
            external.push(route.request().url());
            await route.abort();
        } else {
            await route.continue();
        }
    });

    const duration = await runTelerikWalkthrough({ page, url, timeout: 60_000, verbose: true });
    const expected = await page.locator('[data-benchmark-route]').evaluateAll(links =>
        links.map(link => link.getAttribute('data-benchmark-route')));
    assert.equal(expected.length, 24);
    assert.deepEqual(visited, expected);
    assert(duration > 0 && Number.isFinite(duration));
    assert.equal(await page.locator('#page-content').getAttribute('data-benchmark-rendered'), '/');

    await page.locator('[data-benchmark-route="healthcare/patients"]').click();
    await page.waitForFunction(() =>
        document.querySelector<HTMLElement>('#page-content')?.dataset.benchmarkRendered === '/healthcare/patients');
    await page.locator('#page-content .k-grid').getByText('James Wilson', { exact: true }).first().waitFor();
    assert.equal(await page.locator('head link[href="css/healthcare.css"]').count(), 1);

    await page.goto(new URL('finance/transactions', url).href);
    await page.waitForFunction(() =>
        document.querySelector<HTMLElement>('#page-content')?.dataset.benchmarkRendered === '/finance/transactions');
    await page.locator('#page-content .k-grid tbody tr').first().waitFor();
    assert.equal(await page.locator('head link[href="css/healthcare.css"]').count(), 0);
    assert.equal(await page.locator('head link[href="css/finance.css"]').count(), 1);

    assert.deepEqual(external, [], 'Gallery requested external resources');
    assert.deepEqual(errors, [], 'Gallery emitted browser errors');
    t.diagnostic(`Rendered ${visited.length} pages in ${Math.round(duration)} ms`);
});
