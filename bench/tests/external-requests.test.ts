import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { externalRequestUrl, recordExternalRequests } from '../src/lib/external-requests.js';
import { startStaticServer } from '../src/lib/measure-utils.js';

test('externalRequestUrl ignores the local server and non-network schemes', () => {
    assert.equal(externalRequestUrl('http://127.0.0.1:5000/_framework/dotnet.js'), null);
    assert.equal(externalRequestUrl('ws://localhost:5000/_blazor'), null);
    assert.equal(externalRequestUrl('data:text/css,body{}'), null);
    assert.equal(externalRequestUrl('blob:http://127.0.0.1:5000/1234'), null);
    assert.equal(externalRequestUrl('https://cdn.example.com/lib.css?v=1#x'), 'https://cdn.example.com/lib.css');
});

test('recordExternalRequests captures non-local requests from every new context', { timeout: 60_000 }, async t => {
    const root = await mkdtemp(join(tmpdir(), 'external-requests-'));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10 }));
    await writeFile(join(root, 'index.html'),
        '<!DOCTYPE html><link rel="stylesheet" href="https://cdn.example.invalid/lib.css"><link rel="stylesheet" href="local.css">');
    await writeFile(join(root, 'local.css'), 'body{}');
    const server = await startStaticServer(root);
    t.after(() => server.close());

    const { chromium } = await import('playwright');
    const sink = new Set<string>();
    const browser = recordExternalRequests(await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome', headless: true }), sink);
    t.after(() => browser.close());
    const context = await browser.newContext();
    // Keep the test itself offline; aborted requests are still reported.
    await context.route('https://cdn.example.invalid/**', route => route.abort());
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: 'load' });

    assert.deepEqual([...sink], ['https://cdn.example.invalid/lib.css']);
});
