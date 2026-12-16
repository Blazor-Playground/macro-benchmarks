import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildContext } from '../src/args.js';
import { saveContext } from '../src/context.js';
import { App, Engine, Preset, Profile, Runtime, Stage } from '../src/enums.js';
import {
    applyHostRuntimeOverlay,
    applySdkStaticWebAssetsOverlay,
    checkoutAndComposeSource,
    parseHostRuntimeSwitches,
    parseOverlaySpecs,
    type SourceLookupApi,
} from '../src/lib/experiment-sources.js';
import { verifyIntegrity } from '../src/lib/measure-utils.js';
import { computeTreeDigest, PUBLISH_TREE_DIGEST_OPTIONS } from '../src/lib/tree-digest.js';
import { populateVersionFields } from '../src/lib/version-utils.js';
import { stageHostRuntimeNativeLibraries, validatePrebuiltCoreClrToolchain } from '../src/stages/build-runtime.js';
import { run as bundleExperiment } from '../src/stages/bundle-experiment.js';
import { run as deployLatestApp } from '../src/stages/deploy-latest-app.js';
import { run as publishDebugViews } from '../src/stages/publish-debug-views.js';
import { stageExperimentForPages } from '../src/stages/publish-experiment.js';
import { run as resolveSdk } from '../src/stages/resolve-sdk.js';
import { run as schedule } from '../src/stages/schedule.js';
import { run as transformViews } from '../src/stages/transform-views.js';
import { run as updateCache } from '../src/stages/update-cache.js';
import { run as updateViews } from '../src/stages/update-views.js';

test('parseOverlaySpecs and parseHostRuntimeSwitches validate multi-PR inputs strictly', () => {
    assert.deepEqual(
        parseOverlaySpecs('138778, #138779, kotlarmilos/runtime@kotlarmilos-wasm-p1-perf-stack', 'dotnet/runtime'),
        [
            { kind: 'pr', repo: 'dotnet/runtime', prNumber: 138778 },
            { kind: 'pr', repo: 'dotnet/runtime', prNumber: 138779 },
            { kind: 'ref', repo: 'kotlarmilos/runtime', ref: 'kotlarmilos-wasm-p1-perf-stack' },
        ],
    );
    assert.deepEqual(
        parseHostRuntimeSwitches('System.IO.Compression.Brotli.EnableParallelCompression=true,Other.Switch=false'),
        {
            'System.IO.Compression.Brotli.EnableParallelCompression': true,
            'Other.Switch': false,
        },
    );
    assert.throws(() => parseOverlaySpecs('dotnet/runtime@--upload-pack=bad', 'dotnet/runtime'), /Invalid git ref/);
    assert.throws(() => parseHostRuntimeSwitches('BadSwitch=maybe'), /Expected 'true' or 'false'/);
});

test('resolve-sdk composes 3 PRs across runtime and sdk while preserving Mono release/11.0 control', async t => {
    const root = await mkdtemp(join(tmpdir(), 'exp-resolve-'));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10 }));

    const dailySdk = populateVersionFields({
        sdkVersion: '12.0.100-alpha.1.26602.107',
        runtimeGitHash: '1'.repeat(40),
        aspnetCoreGitHash: '2'.repeat(40),
        sdkGitHash: '3'.repeat(40),
        vmrGitHash: '4'.repeat(40),
        runtimeCommitDateTime: '2026-12-02T00:00:00Z',
        runtimeCommitAuthor: 'VMR',
        runtimeCommitMessage: 'Daily runtime',
        aspnetCoreCommitDateTime: '2026-12-02T00:00:00Z',
        aspnetCoreCommitAuthor: 'VMR',
        aspnetCoreCommitMessage: 'Daily aspnetcore',
        aspnetCoreVersion: '12.0.0-alpha.1.26602.107',
        runtimePackVersion: '12.0.0-alpha.1.26602.107',
        workloadVersion: '12.0.0-alpha.1.26602.107',
        bootstrapSdkVersion: '12.0.100-alpha.1.26602.107',
        releaseDate: '2026-12-02',
    });
    const ga11Sdk = populateVersionFields({
        sdkVersion: '11.0.100',
        runtimeGitHash: '5'.repeat(40),
        aspnetCoreGitHash: '6'.repeat(40),
        sdkGitHash: '7'.repeat(40),
        vmrGitHash: '8'.repeat(40),
        runtimeCommitDateTime: '2026-11-10T00:00:00Z',
        runtimeCommitAuthor: 'GA',
        runtimeCommitMessage: '11 GA',
        aspnetCoreCommitDateTime: '2026-11-10T00:00:00Z',
        aspnetCoreCommitAuthor: 'GA',
        aspnetCoreCommitMessage: '11 GA',
        aspnetCoreVersion: '11.0.0',
        runtimePackVersion: '11.0.0',
        workloadVersion: '11.0.0',
        bootstrapSdkVersion: '11.0.100',
        releaseDate: '2026-11-10',
    });
    await writeFile(join(root, 'daily-packs-list.json'), JSON.stringify({ packs: [dailySdk] }));
    await writeFile(join(root, 'release-packs-list.json'), JSON.stringify({ packs: [ga11Sdk] }));

    const shaP1 = 'a026aaf52b7a2515706516f200708d7118bb0100';
    const shaBrotliRt = '19f011e423c73cd57f0940cfeb6dcf8d15f9f915';
    const shaBrotliSdk = 'a4344e5101cd26cdc1aa159b10af07b3e3009c58';
    const shaEnableSdk = 'b5455f6212de37ded2bb260c21bg18c4f4110d69'.replace('g', 'f');
    const shaMono11 = '9'.repeat(40);

    const mockApi: SourceLookupApi = {
        async resolveRef(repo, ref) {
            if (repo === 'kotlarmilos/runtime' && ref === 'kotlarmilos-wasm-p1-perf-stack') {
                return { sha: shaP1, commitDateTime: '2026-12-03T16:14:52Z', commitAuthor: 'Milos', commitMessage: 'WASM P1 stack' };
            }
            if (repo === 'dotnet/sdk' && ref === '3'.repeat(40)) {
                return { sha: '3'.repeat(40), commitDateTime: '2026-12-02T00:00:00Z', commitAuthor: 'SDK', commitMessage: 'SDK base' };
            }
            if (repo === 'dotnet/runtime' && ref === 'release/11.0') {
                return { sha: shaMono11, commitDateTime: '2026-12-01T00:00:00Z', commitAuthor: 'Mono', commitMessage: 'Mono 11' };
            }
            throw new Error(`Unexpected ref lookup: ${repo}@${ref}`);
        },
        async resolvePullRequest(repo, prNumber) {
            if (repo === 'dotnet/runtime' && prNumber === 138778) {
                return {
                    headRepo: 'radekdoulik/runtime',
                    headRef: 'radekdoulik-runtime-internal-brotli',
                    headSha: shaBrotliRt,
                    title: 'Add opt-in bounded parallel Brotli writes',
                    author: 'radekdoulik',
                    url: 'https://github.com/dotnet/runtime/pull/138778',
                    committedAt: '2026-12-05T17:17:00Z',
                };
            }
            if (repo === 'dotnet/sdk' && prNumber === 57447) {
                return {
                    headRepo: 'radekdoulik/sdk',
                    headRef: 'radekdoulik-sdk-parallel-brotli',
                    headSha: shaBrotliSdk,
                    title: 'Feed one large static asset to BrotliStream in batches',
                    author: 'radekdoulik',
                    url: 'https://github.com/dotnet/sdk/pull/57447',
                    committedAt: '2026-12-05T17:18:00Z',
                };
            }
            if (repo === 'dotnet/sdk' && prNumber === 57448) {
                return {
                    headRepo: 'radekdoulik/sdk',
                    headRef: 'enable-parallel-brotli-default',
                    headSha: shaEnableSdk,
                    title: 'Enable parallel Brotli switch for StaticWebAssets tool',
                    author: 'radekdoulik',
                    url: 'https://github.com/dotnet/sdk/pull/57448',
                    committedAt: '2026-12-05T18:00:00Z',
                };
            }
            throw new Error(`Unexpected PR lookup: ${repo}#${prNumber}`);
        },
    };

    const ctx = await buildContext([
        '--stages', 'resolve-sdk',
        '--experimental',
        '--experiment-id', 'wasm-p1-brotli-3pr',
        '--sdk-version', '12.0.100-alpha.1.26602.107',
        '--runtime', 'coreclr',
        '--app', 'havit-bootstrap,radzen-blazor',
        '--preset', 'no-workload,aot',
        '--engine', 'chrome',
        '--profile', 'desktop,mobile',
        '--runtime-repo', 'kotlarmilos/runtime',
        '--runtime-commit', 'kotlarmilos-wasm-p1-perf-stack',
        '--runtime-prs', '138778',
        '--runtime-target', 'both',
        '--sdk-prs', '57447,57448',
        '--host-runtime-switches', 'System.IO.Compression.Brotli.EnableParallelCompression=true',
    ]);
    ctx.artifactsDir = root;
    ctx.repoRoot = root;

    // Pre-populate a mock resolveRuntimeSource bypass by passing mockApi; first clear runtimeCommit pre-resolution by testing runtimePRs + base repo/ref via mockApi
    ctx.runtimeRef = 'kotlarmilos-wasm-p1-perf-stack';
    const resolved = await resolveSdk({ ...ctx, runtimeCommit: '' }, {
        ...mockApi,
        async resolveRef(repo, ref) {
            if (repo === 'dotnet/runtime' && ref === '1'.repeat(40)) {
                return { sha: shaP1, commitDateTime: '2026-12-03T16:14:52Z', commitAuthor: 'Milos', commitMessage: 'WASM P1 stack' };
            }
            return mockApi.resolveRef(repo, ref);
        },
    });

    assert.equal(resolved.runtimeBuildRequired, true);
    assert.equal(resolved.hostRuntimeBuildRequired, true);
    assert.equal(resolved.sdkBuildRequired, true);
    assert.match(resolved.sdkDir, /\.exp-wasm-p1-brotli-3pr$/, 'mutated SDK install uses an isolated directory');
    assert.equal(resolved.composedSources?.runtime?.overlays.length, 1);
    assert.equal(resolved.composedSources?.runtime?.overlays[0].prNumber, 138778);
    assert.equal(resolved.composedSources?.sdk?.overlays.length, 2);
    assert.deepEqual(resolved.composedSources?.sdk?.overlays.map(o => o.prNumber), [57447, 57448]);
    assert.equal(resolved.sdkInfo.runtimeSources?.mono?.commit, shaMono11);

    const savedPath = join(root, 'bench-context.json');
    await saveContext(resolved, savedPath);
    const reloaded = await buildContext(['--stages', 'collect-builds', '--context', savedPath]);
    assert.deepEqual(reloaded.apps, [App.HavitBootstrap, App.RadzenBlazor]);
    assert.deepEqual(reloaded.presets, [Preset.NoWorkload, Preset.Aot]);
    assert.deepEqual(reloaded.runtimes, [Runtime.CoreCLR]);
    assert.deepEqual(reloaded.engines, [Engine.Chrome]);
    assert.deepEqual(reloaded.profiles, [Profile.Desktop, Profile.Mobile]);

    const hostOnlyCtx = await buildContext([
        '--stages', 'resolve-sdk',
        '--experimental',
        '--experiment-id', 'host-only-brotli',
        '--sdk-version', '12.0.100-alpha.1.26602.107',
        '--runtime-prs', '138778',
        '--runtime-target', 'host',
    ]);
    hostOnlyCtx.artifactsDir = root;
    hostOnlyCtx.repoRoot = root;
    const resolvedHostOnly = await resolveSdk(hostOnlyCtx, {
        ...mockApi,
        async resolveRef(repo, ref) {
            if (repo === 'dotnet/runtime' && ref === '1'.repeat(40)) {
                return { sha: '1'.repeat(40), commitDateTime: '2026-12-02T00:00:00Z', commitAuthor: 'VMR', commitMessage: 'Daily runtime' };
            }
            return mockApi.resolveRef(repo, ref);
        },
    });
    assert.equal(resolvedHostOnly.runtimeBuildRequired, false);
    assert.equal(resolvedHostOnly.hostRuntimeBuildRequired, true);
    assert.equal(resolvedHostOnly.sdkInfo.isRuntimeCustomBuild, undefined);
    assert.equal(resolvedHostOnly.sdkInfo.runtimeSources, undefined);
    assert.equal(resolvedHostOnly.sdkInfo.runtimeGitHash, '1'.repeat(40));
    assert.match(resolvedHostOnly.sdkDir, /\.exp-host-only-brotli$/);
});

test('checkoutAndComposeSource merges multiple commits cleanly and aborts on conflict', async t => {
    const root = await mkdtemp(join(tmpdir(), 'exp-git-compose-'));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10 }));
    // Isolate from machine Git settings such as Git for Windows' system core.autocrlf=true.
    for (const [name, value] of [['GIT_CONFIG_NOSYSTEM', '1'], ['GIT_CONFIG_GLOBAL', join(root, 'gitconfig')]] as const) {
        const previous = process.env[name];
        process.env[name] = value;
        t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
    }

    const upstream = join(root, 'upstream.git');
    const work = join(root, 'work');
    await mkdir(work, { recursive: true });
    const git = (args: string[], cwd = work) =>
        execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], {
            cwd,
            encoding: 'utf8',
        }).trim();

    execFileSync('git', ['init', '--bare', upstream]);
    git(['init']);
    git(['remote', 'add', 'origin', upstream]);
    await writeFile(join(work, 'base.txt'), 'base\n');
    git(['add', '.']);
    git(['commit', '-m', 'base']);
    const baseSha = git(['rev-parse', 'HEAD']);
    git(['push', 'origin', 'HEAD:refs/heads/main']);

    git(['checkout', '-b', 'pr1', baseSha]);
    await writeFile(join(work, 'brotli.cs'), 'parallel brotli\n');
    git(['add', '.']);
    git(['commit', '-m', 'pr1']);
    const pr1Sha = git(['rev-parse', 'HEAD']);
    git(['push', 'origin', 'HEAD:refs/heads/pr1']);

    git(['checkout', '-b', 'pr2', baseSha]);
    await writeFile(join(work, 'wasm.cs'), 'wasm split pgo\n');
    git(['add', '.']);
    git(['commit', '-m', 'pr2']);
    const pr2Sha = git(['rev-parse', 'HEAD']);
    git(['push', 'origin', 'HEAD:refs/heads/pr2']);

    git(['checkout', '-b', 'conflict', baseSha]);
    await writeFile(join(work, 'brotli.cs'), 'conflicting edit\n');
    git(['add', '.']);
    git(['commit', '-m', 'conflict']);
    const conflictSha = git(['rev-parse', 'HEAD']);
    git(['push', 'origin', 'HEAD:refs/heads/conflict']);

    const cloneDir = join(root, 'composed');
    const composed = await checkoutAndComposeSource({
        component: 'runtime',
        base: { repo: upstream, ref: 'main', commit: baseSha, url: upstream },
        overlays: [
            { kind: 'pr', repo: upstream, ref: 'pr1', commit: pr1Sha, prNumber: 138778, url: upstream },
            { kind: 'pr', repo: upstream, ref: 'pr2', commit: pr2Sha, prNumber: 138163, url: upstream },
        ],
    }, cloneDir);

    assert.match(composed.mergedCommit!, /^[0-9a-f]{40}$/);
    assert.notEqual(composed.mergedCommit, baseSha);
    assert.equal(await readFile(join(cloneDir, 'brotli.cs'), 'utf8'), 'parallel brotli\n');
    assert.equal(await readFile(join(cloneDir, 'wasm.cs'), 'utf8'), 'wasm split pgo\n');

    await assert.rejects(
        checkoutAndComposeSource({
            component: 'runtime',
            base: { repo: upstream, ref: 'main', commit: baseSha, url: upstream },
            overlays: [
                { kind: 'pr', repo: upstream, ref: 'pr1', commit: pr1Sha, prNumber: 138778, url: upstream },
                { kind: 'pr', repo: upstream, ref: 'conflict', commit: conflictSha, prNumber: 999999, url: upstream },
            ],
        }, join(root, 'conflicted')),
        /Clean merge failed/,
    );
});

test('host runtime overlay stages the matching native dependency and ignores browser outputs', async t => {
    const root = await mkdtemp(join(tmpdir(), 'exp-host-native-overlay-'));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10 }));

    const buildArtifacts = join(root, 'runtime-artifacts');
    const hostNativeDir = join(buildArtifacts, 'bin', 'native', 'net12.0-linux-Release-x64');
    const browserNativeDir = join(buildArtifacts, 'bin', 'native', 'browser-wasm-Release');
    const hostOverlay = join(root, 'host-overlay');
    await mkdir(hostNativeDir, { recursive: true });
    await mkdir(browserNativeDir, { recursive: true });
    await mkdir(hostOverlay, { recursive: true });
    await writeFile(join(hostNativeDir, 'libSystem.IO.Compression.Native.so'), 'host-parallel-brotli');
    await writeFile(join(browserNativeDir, 'libSystem.IO.Compression.Native.so'), 'browser-brotli');

    const copied = await stageHostRuntimeNativeLibraries(
        buildArtifacts,
        hostOverlay,
        'linux',
        ['System.IO.Compression.Brotli'],
    );

    assert.deepEqual(copied, ['libSystem.IO.Compression.Native.so']);
    assert.equal(
        await readFile(join(hostOverlay, 'libSystem.IO.Compression.Native.so'), 'utf8'),
        'host-parallel-brotli',
    );
    assert.deepEqual(
        await stageHostRuntimeNativeLibraries(buildArtifacts, hostOverlay, 'linux', ['System.Text.Json']),
        [],
    );

    await rm(join(hostNativeDir, 'libSystem.IO.Compression.Native.so'));
    await assert.rejects(
        stageHostRuntimeNativeLibraries(buildArtifacts, hostOverlay, 'linux', ['System.IO.Compression.Brotli']),
        /Expected exactly one host libSystem\.IO\.Compression\.Native\.so .* found 0/,
    );
});

test('host BCL and StaticWebAssets overlays patch isolated SDK and inject runtimeconfig switches', async t => {
    const root = await mkdtemp(join(tmpdir(), 'exp-sdk-overlay-'));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10 }));

    const sdkVersion = '12.0.100-alpha.1.test';
    const fxVersion = '12.0.0-alpha.1.test';
    const sdkDir = join(root, 'sdk-install');
    const sharedFx = join(sdkDir, 'shared', 'Microsoft.NETCore.App', fxVersion);
    const swaTools = join(sdkDir, 'sdk', sdkVersion, 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets', 'tools', 'net12.0');
    await mkdir(sharedFx, { recursive: true });
    await mkdir(swaTools, { recursive: true });
    await writeFile(join(sharedFx, 'System.IO.Compression.Brotli.dll'), 'stock-brotli');
    await writeFile(join(sharedFx, 'libSystem.IO.Compression.Native.so'), 'stock-native-brotli');
    await writeFile(join(swaTools, 'Microsoft.NET.Sdk.StaticWebAssets.Tool.dll'), 'stock-tool');
    await writeFile(join(swaTools, 'Microsoft.NET.Sdk.StaticWebAssets.Tool.runtimeconfig.json'), JSON.stringify({
        runtimeOptions: { tfm: 'net12.0', rollForward: 'LatestMajor' },
    }));

    const hostOverlay = join(root, 'host-overlay');
    await mkdir(hostOverlay, { recursive: true });
    await writeFile(join(hostOverlay, 'System.IO.Compression.Brotli.dll'), 'parallel-brotli');
    await writeFile(join(hostOverlay, 'libSystem.IO.Compression.Native.so'), 'parallel-native-brotli');
    await writeFile(join(hostOverlay, 'benchmark-source.json'), '{}');

    const sdkOverlay = join(root, 'sdk-overlay', 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets', 'tools', 'net12.0');
    await mkdir(sdkOverlay, { recursive: true });
    await writeFile(join(sdkOverlay, 'Microsoft.NET.Sdk.StaticWebAssets.Tool.dll'), 'batched-tool');

    const copiedHost = await applyHostRuntimeOverlay(sdkDir, fxVersion, hostOverlay);
    assert.deepEqual(copiedHost, ['System.IO.Compression.Brotli.dll', 'libSystem.IO.Compression.Native.so']);
    assert.equal(await readFile(join(sharedFx, 'System.IO.Compression.Brotli.dll'), 'utf8'), 'parallel-brotli');
    assert.equal(await readFile(join(sharedFx, 'libSystem.IO.Compression.Native.so'), 'utf8'), 'parallel-native-brotli');

    const appliedSdk = await applySdkStaticWebAssetsOverlay(sdkDir, sdkVersion, join(root, 'sdk-overlay'), {
        'System.IO.Compression.Brotli.EnableParallelCompression': true,
    });
    assert.equal(appliedSdk.overlaidFiles, 1);
    assert.equal(appliedSdk.updatedRuntimeConfigs.length, 1);
    assert.equal(await readFile(join(swaTools, 'Microsoft.NET.Sdk.StaticWebAssets.Tool.dll'), 'utf8'), 'batched-tool');

    const rc = JSON.parse(await readFile(join(swaTools, 'Microsoft.NET.Sdk.StaticWebAssets.Tool.runtimeconfig.json'), 'utf8'));
    assert.equal(rc.runtimeOptions.tfm, 'net12.0');
    assert.equal(rc.runtimeOptions.configProperties['System.IO.Compression.Brotli.EnableParallelCompression'], true);
});

test('all live-mutating stages refuse to execute in experimental mode', async () => {
    const ctx = await buildContext(['--experimental', '--experiment-id', 'guard-check']);
    for (const [name, fn] of [
        ['update-cache', updateCache],
        ['update-views', updateViews],
        ['schedule', schedule],
        ['deploy-latest-app', deployLatestApp],
        ['publish-debug-views', publishDebugViews],
        ['transform-views', transformViews],
    ] as const) {
        await assert.rejects(() => fn(ctx), new RegExp(`Refusing to run live-mutating stage '${name}' in experimental mode`));
    }
});

test('publish integrity ignores executable bits dropped by artifact transfer but detects content changes', async t => {
    const root = await mkdtemp(join(tmpdir(), 'exp-publish-'));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10 }));

    const dll = join(root, 'wwwroot', '_framework', 'App.dll');
    await mkdir(join(root, 'wwwroot', '_framework'), { recursive: true });
    await writeFile(dll, 'app');
    await chmod(dll, 0o755);
    const built = await computeTreeDigest(root, undefined, PUBLISH_TREE_DIGEST_OPTIONS);

    await chmod(dll, 0o644);
    assert.equal((await verifyIntegrity(root, built)).valid, true);

    await writeFile(dll, 'APP');
    assert.equal((await verifyIntegrity(root, built)).valid, false);
});

test('tree digest and toolchain validator detect content and executable-bit tampering', async t => {
    const root = await mkdtemp(join(tmpdir(), 'exp-toolchain-'));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10 }));

    const tcDir = join(root, 'runtime-toolchain-coreclr');
    const payload = join(tcDir, 'payload');
    await mkdir(join(payload, 'runtime-pack'), { recursive: true });
    await mkdir(join(payload, 'crossgen2'), { recursive: true });
    await mkdir(join(payload, 'wasm-sdk-pack'), { recursive: true });

    const cgBin = join(payload, 'crossgen2', 'crossgen2');
    await writeFile(cgBin, '#!/bin/sh\nexit 0\n');
    await chmod(cgBin, 0o755);
    await writeFile(join(payload, 'runtime-pack', 'System.Private.CoreLib.dll'), 'corelib');
    await writeFile(join(payload, 'wasm-sdk-pack', 'Microsoft.NET.Sdk.WebAssembly.Pack.12.0.0.nupkg'), 'nupkg');

    const digest1 = await computeTreeDigest(payload);
    await chmod(cgBin, 0o644);
    const digestNoExec = await computeTreeDigest(payload);
    // Windows file systems have no POSIX executable bit to tamper with.
    if (process.platform !== 'win32') {
        assert.notEqual(digest1.treeSha256, digestNoExec.treeSha256, 'executable bit is part of tree digest');
    }
    await chmod(cgBin, 0o755);

    await writeFile(join(tcDir, 'toolchain-manifest.json'), JSON.stringify({
        schemaVersion: 1,
        repo: 'kotlarmilos/runtime',
        ref: 'kotlarmilos-wasm-p1-perf-stack',
        commit: 'a'.repeat(40),
        runtimePackVersion: '12.0.0-dev',
        r2rPackVersion: '12.0.0-dev',
        hasCrossgen2: true,
        hasHostRuntime: false,
        treeSha256: digest1.treeSha256,
    }));

    const verified = await validatePrebuiltCoreClrToolchain(tcDir);
    assert.equal(verified.r2rPackVersion, '12.0.0-dev');

    await writeFile(join(payload, 'runtime-pack', 'System.Private.CoreLib.dll'), 'tampered');
    await assert.rejects(() => validatePrebuiltCoreClrToolchain(tcDir), /tree digest mismatch/);
});

test('bundle-experiment pools replicas and publish-experiment enforces immutability', async t => {
    const root = await mkdtemp(join(tmpdir(), 'exp-bundle-'));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10 }));

    const resultsDir = join(root, 'results');
    await mkdir(resultsDir, { recursive: true });

    for (const [replica, coldSamples, compileTime, cpu] of [
        ['1', [920, 940, 930, 935], 26100, 'Arm Neoverse-N1 (0x41:0xd0c r3p1)'],
        ['2', [910, 925, 930, 928], 25900, 'Microsoft Azure Cobalt 100 (0x6d:0xd49 r0p0)'],
    ] as const) {
        await writeFile(join(resultsDir, `r${replica}.json`), JSON.stringify({
            meta: {
                app: 'havit-bootstrap',
                runtime: 'coreclr',
                preset: 'aot',
                profile: 'mobile',
                engine: 'chrome',
                benchmarkDateTime: '2026-12-05T18:00:00Z',
                experimental: true,
                experimentId: 'parallel-brotli-demo',
                environment: { os: 'Ubuntu 24.04.5 LTS', arch: 'arm64', cpu },
                buildEnvironment: { os: 'Ubuntu 24.04.5 LTS', arch: 'x64', cpu: 'AMD EPYC 7763 64-Core Processor' },
            },
            metrics: {
                'time-to-first-render-cold': coldSamples[0],
                'compile-time': compileTime,
            },
            rawSamples: {
                'time-to-first-render-cold': [...coldSamples],
            },
        }));
    }

    const ctx = await buildContext([
        '--stages', 'bundle-experiment',
        '--experimental',
        '--experiment-id', 'parallel-brotli-demo',
        '--experiment-title', 'Parallel Brotli 3-PR test',
    ]);
    ctx.artifactsDir = root;
    ctx.resultsDir = resultsDir;
    ctx.sdkInfo = populateVersionFields({
        sdkVersion: '12.0.100-alpha.1.26602.107',
        runtimeGitHash: 'a'.repeat(40),
        aspnetCoreGitHash: 'b'.repeat(40),
        sdkGitHash: 'c'.repeat(40),
        vmrGitHash: 'd'.repeat(40),
        runtimeCommitDateTime: '2026-12-05T00:00:00Z',
        runtimeCommitAuthor: 'Author',
        runtimeCommitMessage: 'Msg',
        aspnetCoreCommitDateTime: '2026-12-05T00:00:00Z',
        aspnetCoreCommitAuthor: 'Author',
        aspnetCoreCommitMessage: 'Msg',
        aspnetCoreVersion: '12.0.0',
        runtimePackVersion: '12.0.0',
        workloadVersion: '12.0.0',
        bootstrapSdkVersion: '12.0.100',
        releaseDate: '2026-12-05',
    });
    ctx.buildManifest = [{
        app: App.HavitBootstrap,
        runtime: Runtime.CoreCLR,
        preset: Preset.Aot,
        compileTimeMs: 26000,
        integrity: { fileCount: 10, totalBytes: 1000, treeSha256: 'e'.repeat(64) },
        publishDir: '/tmp/pub',
    }];
    ctx.engines = [Engine.Chrome];
    ctx.profiles = [Profile.Mobile];

    const bundledCtx = await bundleExperiment(ctx);
    const bundleJsonPath = join(bundledCtx.experimentBundleDir!, 'experiment.json');
    const bundle = JSON.parse(await readFile(bundleJsonPath, 'utf8'));
    assert.equal(bundle.experimentId, 'parallel-brotli-demo');
    assert.equal(bundle.cells.length, 1);
    assert.equal(bundle.cells[0].buildEnvironment.cpu, 'AMD EPYC 7763 64-Core Processor');
    assert.deepEqual(
        bundle.cells[0].environments.map((e: { cpu?: string }) => e.cpu),
        ['Arm Neoverse-N1 (0x41:0xd0c r3p1)', 'Microsoft Azure Cobalt 100 (0x6d:0xd49 r0p0)'],
    );
    assert.equal(bundle.cells[0].replicas, 2);
    assert.equal(bundle.cells[0].metrics['compile-time'], 26000);
    assert.equal(bundle.cells[0].metrics['time-to-first-render-cold'], 928);

    const ghPagesDir = join(root, 'gh-pages');
    const firstStage = await stageExperimentForPages({
        bundlePath: bundleJsonPath,
        ghPagesDir,
        expectedExperimentId: 'parallel-brotli-demo',
    });
    assert.equal(firstStage.alreadyIdentical, false);

    const repeatStage = await stageExperimentForPages({
        bundlePath: bundleJsonPath,
        ghPagesDir,
        expectedExperimentId: 'parallel-brotli-demo',
        expectedSha256: firstStage.sha256,
    });
    assert.equal(repeatStage.alreadyIdentical, true);

    const modifiedBundlePath = join(root, 'modified-experiment.json');
    await writeFile(modifiedBundlePath, JSON.stringify({ ...bundle, title: 'Different content' }, null, 2) + '\n');
    await assert.rejects(
        () => stageExperimentForPages({
            bundlePath: modifiedBundlePath,
            ghPagesDir,
            expectedExperimentId: 'parallel-brotli-demo',
        }),
        /Refusing to overwrite existing published experiment/,
    );
});
