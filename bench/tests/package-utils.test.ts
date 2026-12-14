import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { findNupkg, overlayWorkloadPack, WASM_WORKLOAD_SDK_PACK_ID } from '../src/lib/package-utils.js';

test('findNupkg ignores symbols packages', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'find-nupkg-'));
    t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 10 }));
    await writeFile(join(dir, `${WASM_WORKLOAD_SDK_PACK_ID}.12.0.0-dev.symbols.nupkg`), '');
    assert.equal(await findNupkg(dir, `${WASM_WORKLOAD_SDK_PACK_ID}.`), null);
    await writeFile(join(dir, `${WASM_WORKLOAD_SDK_PACK_ID}.12.0.0-dev.nupkg`), '');
    assert.equal(await findNupkg(dir, `${WASM_WORKLOAD_SDK_PACK_ID}.`), join(dir, `${WASM_WORKLOAD_SDK_PACK_ID}.12.0.0-dev.nupkg`));
});

test('overlayWorkloadPack requires the workload pack to be installed', async t => {
    const sdk = await mkdtemp(join(tmpdir(), 'overlay-sdk-'));
    t.after(() => rm(sdk, { recursive: true, force: true, maxRetries: 10 }));
    await assert.rejects(overlayWorkloadPack(sdk, WASM_WORKLOAD_SDK_PACK_ID, join(sdk, 'missing.nupkg')), /is not installed/);
    await mkdir(join(sdk, 'packs', WASM_WORKLOAD_SDK_PACK_ID), { recursive: true });
    await assert.rejects(overlayWorkloadPack(sdk, WASM_WORKLOAD_SDK_PACK_ID, join(sdk, 'missing.nupkg')), /is not installed/);
});
