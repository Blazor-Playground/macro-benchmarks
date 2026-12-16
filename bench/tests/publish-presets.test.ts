import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { NON_WORKLOAD_PRESETS, Preset, Runtime } from '../src/enums.js';
import { validateExperimentBundle } from '../src/lib/experiment-bundle.js';
import { buildExecutionArgs, buildSettings, msbuildArgs } from '../src/lib/build-settings.js';

function propertyGroupBody(xml: string, preset: string): string | null {
    return xml.match(new RegExp(
        `<PropertyGroup Condition="'\\$\\(BenchmarkPreset\\)' == '${preset}'">([\\s\\S]*?)<\\/PropertyGroup>`,
    ))?.[1] ?? null;
}

function properties(body: string): Record<string, string> {
    return Object.fromEntries(
        [...body.matchAll(/<(\w+)>([^<]*)<\/\1>/g)].map(match => [match[1], match[2]]),
    );
}

test('no-workload explicitly disables ReadyToRun and preserves its other publish settings', async () => {
    const xml = await readFile(new URL('../../src/presets.props', import.meta.url), 'utf8');
    const body = propertyGroupBody(xml, 'NoWorkload');
    assert(body);
    assert.deepEqual(properties(body), {
        Configuration: 'Release',
        WasmBuildNative: 'false',
        PublishReadyToRun: 'false',
        EnableAggressiveTrimming: 'true',
        PublishTrimmed: 'true',
        UsingBrowserRuntimeWorkload: 'false',
    });
});

test('default-publish adds only result-lane and runtime routing arguments', async () => {
    const xml = await readFile(new URL('../../src/presets.props', import.meta.url), 'utf8');
    assert.equal(propertyGroupBody(xml, 'DefaultPublish'), null);
    assert.equal(NON_WORKLOAD_PRESETS.has(Preset.DefaultPublish), true);

    const settings = buildSettings(Preset.DefaultPublish, Runtime.CoreCLR);
    assert.deepEqual(settings, {
        BenchmarkPreset: 'DefaultPublish',
        RuntimeFlavor: 'CoreCLR',
    });
    assert.deepEqual(msbuildArgs(settings), [
        '-p:BenchmarkPreset=DefaultPublish',
        '-p:RuntimeFlavor=CoreCLR',
    ]);
    assert.deepEqual(buildExecutionArgs(Preset.DefaultPublish), []);
    assert.deepEqual(buildExecutionArgs(Preset.DefaultPublish, true), []);

    const shared = await readFile(new URL('../../src/Directory.Build.props', import.meta.url), 'utf8');
    const groups = [...shared.matchAll(
        /<PropertyGroup Condition="([^"]+)">([\s\S]*?)<\/PropertyGroup>/g,
    )];
    for (const property of [
        'WasmFingerprintAssets',
        'BlazorFingerprintBlazorJs',
        'OverrideHtmlAssetPlaceholders',
    ]) {
        const group = groups.find(([, , body]) => body.includes(`<${property}>`));
        assert(group, `missing shared group for ${property}`);
        assert.match(group[1], /'\$\(BenchmarkPreset\)' != 'DefaultPublish'/);
    }
    const fingerprintItems = shared.match(
        /<ItemGroup Condition="([^"]+)">[\s\S]*?<StaticWebAssetFingerprintPattern/,
    );
    assert(fingerprintItems);
    assert.match(fingerprintItems[1], /'\$\(BenchmarkPreset\)' != 'DefaultPublish'/);
});

test('default-publish is retained as an experiment result dimension', () => {
    const bundle = validateExperimentBundle({
        schemaVersion: 1,
        kind: 'macro-benchmarks-experiment',
        experimental: true,
        experimentId: 'default-publish-control',
        title: 'Default publish control',
        createdAt: '2026-12-16T00:00:00Z',
        sdkVersion: '12.0.100',
        sources: {},
        cells: [{
            app: 'empty-blazor',
            runtime: 'coreclr',
            preset: 'default-publish',
            profile: 'desktop',
            engine: 'chrome',
            metrics: { 'compile-time': 1 },
            replicas: 1,
        }],
    });
    assert.equal(bundle.cells[0].preset, 'default-publish');
});
