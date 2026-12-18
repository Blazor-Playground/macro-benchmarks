import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { buildContext } from '../src/args.js';
import { App, CORECLR_R2R_PRESETS, OPT_IN_PRESETS, PGO_PRESETS, Preset, Runtime, shouldSkipBuild } from '../src/enums.js';
import { buildSettings } from '../src/lib/build-settings.js';
import { r2rSettings, readyToRunMetadata } from '../src/lib/r2r-settings.js';

test('default matrix retains full and partial R2R while keeping split R2R opt-in', async () => {
    const ctx = await buildContext([]);
    ctx.sdkInfo = { ...ctx.sdkInfo, major: 12, sdkVersion: '12.0.100-alpha.1.26531.102' };
    for (const preset of CORECLR_R2R_PRESETS) {
        assert.equal(ctx.presets.includes(preset), !OPT_IN_PRESETS.has(preset));
        assert.equal(shouldSkipBuild(Runtime.CoreCLR, App.EmptyBlazor, preset, ctx), null);
        assert.equal(shouldSkipBuild(Runtime.CoreCLR, App.EmptyBrowser, preset, ctx), null);
        assert.equal(shouldSkipBuild(Runtime.CoreCLR, App.MicroBenchmarks, preset, ctx), null);
        assert.equal(buildSettings(preset, Runtime.CoreCLR).Configuration, 'Release');
        if (preset !== Preset.Aot) {
            assert.match(shouldSkipBuild(Runtime.Mono, App.EmptyBlazor, preset, ctx) ?? '', /requires CoreCLR/);
            assert.ok(shouldSkipBuild(Runtime.NativeAOTLLVM, App.EmptyBrowser, preset, ctx));
        }
    }
    assert.equal(new Set([...CORECLR_R2R_PRESETS].map(p => buildSettings(p, Runtime.CoreCLR).BenchmarkPreset)).size, 3);
});

test('unsupported selected packs skip only unsupported variants, including from-source packs', async () => {
    const ctx = await buildContext([]);
    ctx.sdkInfo = { ...ctx.sdkInfo, major: 12, sdkVersion: '12.0.100-alpha.1.26531.102' };
    ctx.runtimeBuildRequired = true;
    ctx.r2rSettings = { pgo: false, auxiliary: false, composite: true };
    for (const preset of PGO_PRESETS) {
        assert.match(shouldSkipBuild(Runtime.CoreCLR, App.EmptyBlazor, preset, ctx) ?? '', /134356/);
    }
    assert.match(shouldSkipBuild(Runtime.CoreCLR, App.EmptyBlazor, Preset.R2RSplit, ctx) ?? '', /138163/);
    assert.equal(shouldSkipBuild(Runtime.CoreCLR, App.EmptyBlazor, Preset.Aot, ctx), null);
    ctx.r2rSettings = { pgo: true, auxiliary: true, composite: false };
    assert.equal(shouldSkipBuild(Runtime.CoreCLR, App.EmptyBlazor, Preset.R2RPgo, ctx), null);
    assert.equal(shouldSkipBuild(Runtime.CoreCLR, App.EmptyBlazor, Preset.R2RSplit, ctx), null);
    ctx.runtimeBuildRequired = false;
    ctx.sdkInfo.sdkVersion = '12.0.100-alpha.1.26460.100';
    assert.match(shouldSkipBuild(Runtime.CoreCLR, App.EmptyBlazor, Preset.R2RPgo, ctx) ?? '', /requires SDK/);
});

test('R2R settings use imported PGO/auxiliary targets and evaluated SDK composite defaults', () => {
    assert.deepEqual(r2rSettings('<Target DependsOnTargets="_WasmCoreClrConfigureReadyToRunPgo" /><PublishReadyToRunComposite>true</PublishReadyToRunComposite>', ''),
        { pgo: false, auxiliary: false, composite: false });
    assert.deepEqual(r2rSettings('<Target Name="_WasmCoreClrConfigureReadyToRunPgo" />', 'true\n'),
        { pgo: true, auxiliary: false, composite: true });
    assert.deepEqual(r2rSettings('<Target Name="_WasmCoreClrConfigureReadyToRunPgo" /><_WasmAuxiliaryR2ROutputsFile>out</_WasmAuxiliaryR2ROutputsFile>', 'false'),
        { pgo: true, auxiliary: true, composite: false });
    assert.deepEqual(r2rSettings('<_PublishReadyToRunAuxiliaryModules>true</_PublishReadyToRunAuxiliaryModules><Target Name="_WasmCoreClrConfigureReadyToRunPgo"><RunReadyToRunCompiler AuxiliaryModules="@(_WasmAuxiliaryModules)" Outputs="@(_ReadyToRunCompileList->\'%(OutputAuxiliaryR2RImage)\')" /></Target>', 'true'),
        { pgo: true, auxiliary: true, composite: true });
    assert.deepEqual(r2rSettings(`<PropertyGroup>
        <_WasmAuxiliaryR2RFileName>$(AssemblyName).r2r.1.wasm</_WasmAuxiliaryR2RFileName>
    </PropertyGroup>
    <Target Name="_WasmCoreClrConfigureReadyToRunPgo">
        <PropertyGroup>
            <PublishReadyToRunCrossgen2ExtraArgs>$(PublishReadyToRunCrossgen2ExtraArgs);--auxiliary-modules:$(_WasmAuxiliaryR2RFileName)</PublishReadyToRunCrossgen2ExtraArgs>
        </PropertyGroup>
    </Target>`, 'true'), { pgo: true, auxiliary: true, composite: true });
    assert.deepEqual(r2rSettings('<OutputAuxiliaryR2RImage>out</OutputAuxiliaryR2RImage>', 'true'),
        { pgo: false, auxiliary: false, composite: true });
    assert.throws(() => r2rSettings('', 'unexpected output'), /Invalid evaluated PublishReadyToRunComposite/);
});

test('R2R metadata records exact profile identity for partial and split R2R and omits it for full controls', async () => {
    const root = await mkdtemp(join(tmpdir(), 'benchmark-r2r-'));
    try {
        for (const composite of [false, true]) {
            assert.deepEqual(await readyToRunMetadata(Preset.Aot, root, root, composite), { compilation: 'full', composite });
        }
        await mkdir(join(root, 'src'));
        const version = '1.0.0-prerelease.26502.1';
        await writeFile(join(root, 'src', 'versions.props'), `<Project><BrowserWasmMibcProfileVersion>${version}</BrowserWasmMibcProfileVersion></Project>`);
        await assert.rejects(readyToRunMetadata(Preset.R2RPgo, root, root, true), /ENOENT/);
        await assert.rejects(readyToRunMetadata(Preset.R2RSplit, root, root, true), /ENOENT/);
        const directory = join(root, 'optimization.browser-wasm.mibc.runtime', version, 'data');
        await mkdir(directory, { recursive: true });
        await writeFile(join(directory, 'DotNet_Blazor_Wasm.mibc'), 'profile-test-bytes');
        for (const composite of [false, true]) {
            assert.deepEqual(await readyToRunMetadata(Preset.R2RPgo, root, root, composite), {
                compilation: 'partial-pgo', composite,
                profile: {
                    package: 'optimization.browser-wasm.MIBC.Runtime', version, file: 'DotNet_Blazor_Wasm.mibc',
                    sha256: createHash('sha256').update('profile-test-bytes').digest('hex'),
                },
            });
            assert.deepEqual(await readyToRunMetadata(Preset.R2RSplit, root, root, composite), {
                compilation: 'split-pgo', composite,
                profile: {
                    package: 'optimization.browser-wasm.MIBC.Runtime', version, file: 'DotNet_Blazor_Wasm.mibc',
                    sha256: createHash('sha256').update('profile-test-bytes').digest('hex'),
                },
            });
        }
    } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10 });
    }
});

test('a local MIBC overrides only the experimental split profile and records its bytes', async () => {
    const root = await mkdtemp(join(tmpdir(), 'benchmark-custom-split-profile-'));
    try {
        const path = join(root, 'Havit Bootstrap.mibc');
        const args = ['--runtime', 'coreclr', '--preset', 'r2r-split', '--split-r2r-profile', path];
        await assert.rejects(buildContext(args), /requires an experimental CoreCLR r2r-split build/);
        const ctx = await buildContext([...args, '--experimental']);
        assert.equal(ctx.splitR2RProfile, resolve(path));
        await assert.rejects(readyToRunMetadata(Preset.R2RSplit, root, root, true, path), /ENOENT/);
        await writeFile(path, 'historical-profile');
        assert.deepEqual(await readyToRunMetadata(Preset.R2RSplit, root, root, true, path), {
            compilation: 'split-pgo', composite: true,
            profile: { file: 'Havit Bootstrap.mibc', sha256: createHash('sha256').update('historical-profile').digest('hex') },
        });
        assert.deepEqual(await readyToRunMetadata(Preset.Aot, root, root, true, path), { compilation: 'full', composite: true });
    } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10 });
    }
});

test('MSBuild R2R presets inherit composite defaults and only split accepts a local profile', {
    skip: !process.env.BENCH_TEST_DOTNET,
}, async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'benchmark-r2r-msbuild-')));
    try {
        const props = fileURLToPath(new URL('../../src/Directory.Build.props', import.meta.url));
        const targets = fileURLToPath(new URL('../../src/Directory.Build.targets', import.meta.url));
        const project = join(root, 'test.proj');
        await writeFile(project, `<Project>
  <PropertyGroup>
    <RuntimeIdentifier>browser-wasm</RuntimeIdentifier>
    <NuGetPackageRoot>${root}</NuGetPackageRoot>
    <BrowserWasmMibcProfileVersion>1.0.0-prerelease.26502.1</BrowserWasmMibcProfileVersion>
  </PropertyGroup>
  <Import Project="${props}" />
  <Import Project="${targets}" />
  <PropertyGroup>
    <PublishReadyToRunComposite Condition="'$(PublishReadyToRunComposite)' == ''">$(TestSdkCompositeDefault)</PublishReadyToRunComposite>
  </PropertyGroup>
</Project>`);
        for (const composite of ['true', 'false']) {
            for (const preset of CORECLR_R2R_PRESETS) {
                const result = JSON.parse(execFileSync(process.env.BENCH_TEST_DOTNET!, [
                    'msbuild', project, ...Object.entries(buildSettings(preset, Runtime.CoreCLR)).map(([key, value]) => `-p:${key}=${value}`),
                    `-p:TestSdkCompositeDefault=${composite}`,
                    '-getProperty:PublishReadyToRun,PublishReadyToRunComposite,Configuration,PublishReadyToRunCrossgen2ExtraArgs,WasmEnableAuxiliaryR2RModules,WasmDefaultReadyToRunPgo',
                    '-getItem:PackageDownload,PublishReadyToRunPgoFiles',
                ], { encoding: 'utf8' }));
                assert.equal(result.Properties.PublishReadyToRun, 'true');
                assert.equal(result.Properties.Configuration, 'Release');
                assert.equal(result.Properties.PublishReadyToRunComposite, composite);
                const needsProfile = PGO_PRESETS.has(preset) || preset === Preset.R2RSplit;
                assert.equal(result.Items.PackageDownload.length, needsProfile ? 1 : 0);
                assert.equal(result.Items.PublishReadyToRunPgoFiles.length, PGO_PRESETS.has(preset) ? 1 : 0);
                if (needsProfile) {
                    assert.equal(result.Items.PackageDownload[0].Identity, 'optimization.browser-wasm.MIBC.Runtime');
                    assert.equal(result.Items.PackageDownload[0].Version, '[1.0.0-prerelease.26502.1]');
                }
                if (preset === Preset.R2RSplit) {
                    assert.equal(result.Properties.WasmEnableAuxiliaryR2RModules, 'true');
                    assert.equal(result.Properties.WasmDefaultReadyToRunPgo, 'false');
                    assert.match(result.Properties.PublishReadyToRunCrossgen2ExtraArgs, /--mibc:/);
                    assert.doesNotMatch(result.Properties.PublishReadyToRunCrossgen2ExtraArgs, /--partial/);
                } else {
                    assert.equal(result.Properties.WasmEnableAuxiliaryR2RModules, 'false');
                }
            }
        }
        const override = join(root, 'Havit Bootstrap.mibc');
        for (const preset of [Preset.R2RSplit, Preset.R2RPgo]) {
            const result = JSON.parse(execFileSync(process.env.BENCH_TEST_DOTNET!, [
                'msbuild', project, ...Object.entries(buildSettings(preset, Runtime.CoreCLR)).map(([key, value]) => `-p:${key}=${value}`),
                `-p:BenchmarkSplitR2RProfile=${override}`,
                '-getProperty:BrowserWasmMibcProfile,PublishReadyToRunCrossgen2ExtraArgs',
                '-getItem:PackageDownload,PublishReadyToRunPgoFiles,_ReadyToRunCompilerInputs',
            ], { encoding: 'utf8' }));
            if (preset === Preset.R2RSplit) {
                assert.equal(result.Properties.BrowserWasmMibcProfile, override);
                assert.ok(result.Properties.PublishReadyToRunCrossgen2ExtraArgs.includes(`--mibc:${override}`));
                assert.equal(result.Items._ReadyToRunCompilerInputs[0].Identity, override);
                assert.deepEqual(result.Items.PackageDownload, []);
            } else {
                assert.match(result.Properties.BrowserWasmMibcProfile, /DotNet_Blazor_Wasm\.mibc$/);
                assert.equal(result.Items.PublishReadyToRunPgoFiles[0].Identity, result.Properties.BrowserWasmMibcProfile);
                assert.equal(result.Items.PackageDownload.length, 1);
            }
        }
        const server = JSON.parse(execFileSync(process.env.BENCH_TEST_DOTNET!, [
            'msbuild', project, '-p:BenchmarkPreset=R2RPgo', '-p:RuntimeFlavor=CoreCLR',
            '-p:RuntimeIdentifier=win-x64', '-getProperty:PublishReadyToRun,PublishReadyToRunComposite',
            '-getItem:PackageDownload,PublishReadyToRunPgoFiles',
        ], { encoding: 'utf8' }));
        assert.equal(server.Properties.PublishReadyToRun, 'true');
        assert.equal(server.Properties.PublishReadyToRunComposite, '');
        assert.deepEqual(server.Items.PublishReadyToRunPgoFiles, []);
        assert.deepEqual(server.Items.PackageDownload, []);
    } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10 });
    }
});

test('MSBuild split validation uses the pack compiler switch and requires the actual auxiliary output', {
    skip: !process.env.BENCH_TEST_DOTNET,
}, async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'benchmark-r2r-split-msbuild-')));
    try {
        const targets = fileURLToPath(new URL('../../src/Directory.Build.targets', import.meta.url));
        const profile = join(root, 'profile.mibc');
        const auxiliary = join(root, 'app.r2r.1.wasm');
        await writeFile(profile, 'profile');
        const project = join(root, 'test.proj');
        await writeFile(project, `<Project>
  <PropertyGroup>
    <BenchmarkReadyToRunSplit>true</BenchmarkReadyToRunSplit>
    <RuntimeIdentifier>browser-wasm</RuntimeIdentifier>
    <RuntimeFlavor>CoreCLR</RuntimeFlavor>
    <WasmEnableAuxiliaryR2RModules>true</WasmEnableAuxiliaryR2RModules>
    <_PublishReadyToRunAuxiliaryModules Condition="'$(TestNamedAuxiliary)' != 'true'">true</_PublishReadyToRunAuxiliaryModules>
    <_WasmAuxiliaryR2RFileName Condition="'$(TestNamedAuxiliary)' == 'true'">app.r2r.1.wasm</_WasmAuxiliaryR2RFileName>
    <PublishReadyToRun>true</PublishReadyToRun>
    <_WasmPublishR2RDir>${root}</_WasmPublishR2RDir>
  </PropertyGroup>
  <ItemGroup Condition="'$(TestNamedAuxiliary)' != 'true'">
    <_ReadyToRunCompileList Include="app.dll">
      <OutputAuxiliaryR2RImage>${auxiliary}</OutputAuxiliaryR2RImage>
    </_ReadyToRunCompileList>
  </ItemGroup>
  <Target Name="_WasmCoreClrSelectR2RDirectories" />
  <Target Name="_WasmCoreClrConfigureReadyToRunPgo">
    <PropertyGroup Condition="'$(TestNamedAuxiliary)' == 'true'">
      <PublishReadyToRunCrossgen2ExtraArgs>$(PublishReadyToRunCrossgen2ExtraArgs);--auxiliary-modules:$(_WasmAuxiliaryR2RFileName)</PublishReadyToRunCrossgen2ExtraArgs>
    </PropertyGroup>
  </Target>
  <Import Project="${targets}" />
  <PropertyGroup>
    <BrowserWasmMibcProfile>${profile}</BrowserWasmMibcProfile>
  </PropertyGroup>
</Project>`);
        for (const named of [false, true]) {
            const args = ['msbuild', project, '-target:ValidateBenchmarkReadyToRunSplit;ValidateBenchmarkReadyToRunSplitOutputs', `-p:TestNamedAuxiliary=${named}`];
            const missing = spawnSync(process.env.BENCH_TEST_DOTNET!, args, { encoding: 'utf8' });
            assert.notEqual(missing.status, 0);
            assert.match(`${missing.stdout}\n${missing.stderr}`, /Split R2R compilation did not emit any \.1\.wasm auxiliary module/);
            await writeFile(auxiliary, 'auxiliary');
            const result = execFileSync(process.env.BENCH_TEST_DOTNET!, [...args, '-getProperty:PublishReadyToRunCrossgen2ExtraArgs'], { encoding: 'utf8' });
            const auxiliaryArgs = result.trim().split(';').filter(arg => arg.startsWith('--auxiliary-modules'));
            assert.deepEqual(auxiliaryArgs, [named ? '--auxiliary-modules:app.r2r.1.wasm' : '--auxiliary-modules']);
            await rm(auxiliary);
        }
    } finally {
        await rm(root, { recursive: true, force: true, maxRetries: 10 });
    }
});
