import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deferredDownloadsSettled, deferredResourceNames, eagerDownloadSize, resourceFileName } from '../src/lib/measure-utils.js';

const aux = 'App.r2r.1.abc123.wasm';
const deferred = new Set([aux]);
const downloads = [
    { url: 'http://127.0.0.1:5000/_framework/dotnet.native.wasm', size: 3000 },
    { url: 'http://127.0.0.1:5000/_framework/App.r2r.wasm?v=1', size: 7000 },
    { url: `http://127.0.0.1:5000/_framework/${aux}`, size: 16000 },
];

test('resourceFileName strips origin, directories and query', () => {
    assert.equal(resourceFileName('http://localhost:5000/_framework/App.r2r.wasm?v=1#x'), 'App.r2r.wasm');
    assert.equal(resourceFileName('./_framework/App%20One.wasm'), 'App One.wasm');
    assert.equal(resourceFileName(aux), aux);
});

test('deferredResourceNames reads both top-level r2rAuxiliary arrays and extensions["r2rAuxiliary:<owner>"] maps', () => {
    assert.deepEqual(
        [...deferredResourceNames({
            r2rAuxiliary: [{ name: '_framework/TopAux.1.wasm' }],
            r2rAssembly: [{ resolvedUrl: 'http://127.0.0.1:5000/_framework/DeferredAsm.wasm?v=1' }],
            extensions: {
                'r2rAuxiliary:HavitBootstrap.r2r.wasm': {
                    [`_framework/${aux}`]: 'sha256-xyz',
                },
                'otherExtension:foo': {
                    '_framework/Ignored.wasm': 'sha256-abc',
                },
            },
        })].sort(),
        [aux, 'DeferredAsm.wasm', 'TopAux.1.wasm'],
    );
    assert.deepEqual([...deferredResourceNames(null)], []);
});

test('eagerDownloadSize excludes deferred resources', () => {
    assert.equal(eagerDownloadSize(downloads, deferred), 10000);
    assert.equal(eagerDownloadSize(downloads, new Set()), 26000);
});

test('deferredDownloadsSettled waits for in-flight and, for cold loads, missing deferred resources', () => {
    const eagerOnly = downloads.slice(0, 2);
    assert.equal(deferredDownloadsSettled([`http://x/_framework/${aux}`], eagerOnly, deferred, false), false);
    assert.equal(deferredDownloadsSettled(['http://x/other.js'], eagerOnly, deferred, false), true);
    assert.equal(deferredDownloadsSettled([], eagerOnly, deferred, true), false);
    assert.equal(deferredDownloadsSettled([], downloads, deferred, true), true);
});
