import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { startStaticServer } from '../src/lib/measure-utils.js';
import { runDevExpressWalkthrough } from '../src/lib/devexpress-walkthrough.js';

test('DevExpress renders every gallery component page without external services or browser errors', {
    skip: !process.env.DEVEXPRESS_WWWROOT,
    timeout: 600_000,
}, async t => {
    const { chromium } = await import('playwright');
    const server = await startStaticServer(resolve(process.env.DEVEXPRESS_WWWROOT!));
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
        const route = message.text().match(/^\[devexpress-walkthrough\] navigating to \/(.*)$/);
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

    const duration = await runDevExpressWalkthrough({ page, url, timeout: 60_000, verbose: true });
    const expected = await page.locator('[data-benchmark-route]').evaluateAll(links =>
        links.map(link => link.getAttribute('data-benchmark-route')));
    assert.equal(expected.length, 61);
    assert.deepEqual(visited, expected);
    assert(duration > 0 && Number.isFinite(duration));
    assert.equal(await page.locator('#page-content').getAttribute('data-benchmark-rendered'), '/');

    // The render acknowledgment must wait for the demo data source, not the "being prepared" placeholder.
    const atSignal = await page.evaluate(() => new Promise<{ preparing: boolean; rows: number }>(done => {
        const content = document.querySelector<HTMLElement>('#page-content')!;
        delete content.dataset.benchmarkRendered;
        new MutationObserver((_, observer) => {
            if (content.dataset.benchmarkRendered !== '/Grid') return;
            observer.disconnect();
            done({
                preparing: document.body.innerText.includes('Required data source is being prepared'),
                rows: document.querySelectorAll('#page-content .dxbl-grid tbody tr').length,
            });
        }).observe(content, { attributes: true });
        document.querySelector<HTMLElement>('#page-content a[data-benchmark-route="Grid"]')!.click();
    }));
    assert.equal(atSignal.preparing, false);
    assert(atSignal.rows > 0, 'Grid rows were not rendered at the render acknowledgment');

    assert.deepEqual(external, [], 'Gallery requested external resources');
    assert.deepEqual(errors, [], 'Gallery emitted browser errors');
    t.diagnostic(`Rendered ${visited.length} pages in ${Math.round(duration)} ms`);
});
