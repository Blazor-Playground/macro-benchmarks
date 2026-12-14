import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { monoGaDebugBatch, reusedMonoDebugBatch, withPrivateDebugCompiler } from '../../tests/helpers/debug-fixture.mjs';
import { createMonoBaseline, publishedDebugHistory, selectMonoBaseline } from '../src/lib/debug-baseline.js';
import { emptyDebugMeasurements, validateDebugBatch, type DebugBatch } from '../src/lib/debug-results.js';
import { populateVersionFields } from '../src/lib/version-utils.js';
import { writeDebugViews } from '../src/lib/debug-views.js';
import { hashDebugSource } from '../src/lib/debug-source.js';
import { buildContext } from '../src/args.js';

const sdk = populateVersionFields({
    sdkVersion: '11.0.100', runtimePackVersion: '11.0.0', runtimeGitHash: 'b'.repeat(40),
    sdkGitHash: 'a'.repeat(40), aspnetCoreGitHash: 'c'.repeat(40), vmrGitHash: 'd'.repeat(40),
    runtimeCommitDateTime: '', runtimeCommitAuthor: '', runtimeCommitMessage: '',
    aspnetCoreCommitDateTime: '', aspnetCoreCommitAuthor: '', aspnetCoreCommitMessage: '',
    aspnetCoreVersion: '11.0.0', workloadVersion: '', bootstrapSdkVersion: '', releaseDate: '2026-09-10',
});
const privateMonoBatch = (app?: string, day?: string): DebugBatch => withPrivateDebugCompiler(monoGaDebugBatch(app, day));
const sources = (): DebugBatch[] => Array.from({ length: 12 }, (_, i) =>
    privateMonoBatch('havit-bootstrap', `2026-09-${18 + i}`));
const select = (batches: DebugBatch[], release = sdk, appDigest = 'c'.repeat(64)) =>
    selectMonoBaseline(batches, 'havit-bootstrap', appDigest, release, 'linux-arm64');

test('a known GA release reuses the latest ten actual Mono runs, not reused observations', () => {
    const batches = sources();
    const reused: DebugBatch = reusedMonoDebugBatch(batches.slice(-10).reverse());
    validateDebugBatch(reused);
    const selected = select([reused, ...batches]);
    assert.equal(selected.length, 10);
    assert.deepEqual(selected.map(batch => batch.sdk.day), Array.from({ length: 10 }, (_, i) => `2026-09-${29 - i}`));
    assert.deepEqual(select(batches.toReversed()), selected);
});

test('a new GA release requires measurement and never borrows the previous release', () => {
    const batches = sources();
    assert.deepEqual(select(batches, { ...sdk, sdkVersion: '11.0.101', runtimePackVersion: '11.0.1' }), []);
    assert.deepEqual(select(batches, { ...sdk, runtimeGitHash: 'e'.repeat(40) }), []);
    assert.deepEqual(select(batches, sdk, 'changed-app'), []);
    assert.equal(select([batches[0]]).length, 1);
    assert.deepEqual(select([]), []);
});

test('legacy results remain readable but cannot provide a corrected compiler-policy baseline', () => {
    const legacy: DebugBatch[] = Array.from({ length: 10 }, (_, i) => monoGaDebugBatch('havit-bootstrap', `2026-09-${20 + i}`));
    const retained: DebugBatch = reusedMonoDebugBatch(legacy);
    validateDebugBatch(legacy[0]);
    validateDebugBatch(retained);
    assert.deepEqual(select(legacy), []);
    assert.throws(() => createMonoBaseline(legacy, 'e'.repeat(64)), /current-policy/);

    const current: DebugBatch = reusedMonoDebugBatch(select(sources()));
    delete current.monoBaseline!.methodology;
    assert.throws(() => validateDebugBatch(current), /Invalid/);
});

test('baseline construction rejects duplicate runs and mixed app or measurement policy cohorts', () => {
    const selected = select(sources()), generation = 'e'.repeat(64);
    for (const other of [
        selected[0],
        privateMonoBatch('empty-blazor', '2026-09-30'),
        { ...selected[9], environment: { ...selected[9].environment, policy: 'another policy' } },
    ]) {
        assert.throws(() => createMonoBaseline([...selected.slice(0, 9), other], generation), /distinct, compatible/);
    }
});

test('Radzen baselines use only Radzen runs with a measured gallery walkthrough', () => {
    const runs = Array.from({ length: 10 }, (_, i) => privateMonoBatch('radzen-blazor', `2026-09-${20 + i}`));
    const selectRadzen = (batches: DebugBatch[]) => selectMonoBaseline(batches, 'radzen-blazor', 'c'.repeat(64), sdk, 'linux-arm64');
    const selected = selectRadzen([...sources(), ...runs]);
    assert.equal(selected.length, 10);
    assert(selected.every(batch => batch.app === 'radzen-blazor'));
    const { baseline, ...runtime } = createMonoBaseline(selected, 'e'.repeat(64));
    const current: DebugBatch = reusedMonoDebugBatch(selected);
    current.monoBaseline = baseline;
    current.runtimes.mono = runtime;
    validateDebugBatch(current);
    assert.equal(runtime.measurements['radzen-walkthrough']?.valueMs, 6000);
    assert(!('havit-walkthrough' in runtime.measurements));
    delete baseline.runs[0].values['radzen-walkthrough'];
    assert.throws(() => validateDebugBatch(current), /Invalid/);
    delete runs[0].runtimes.mono.measurements['radzen-walkthrough'];
    assert.equal(selectRadzen(runs).length, 9);
});

test('smoke, incomplete, unverified, foreign-host and incompatible Mono runs are not baseline inputs', () => {
    const good = privateMonoBatch();
    for (const change of [
        (b: DebugBatch) => { b.smoke = true; },
        (b: DebugBatch) => { b.environment.controlled = false; },
        (b: DebugBatch) => { b.environment.arch = 'x64'; },
        (b: DebugBatch) => { b.runtimes.mono.properties.NETCoreSdkRuntimeIdentifier = 'osx-arm64'; },
        (b: DebugBatch) => { b.runtimes.mono.measurements = emptyDebugMeasurements(5, b.app); },
        (b: DebugBatch) => { b.measuredAt = '2099-01-01T00:00:00Z'; },
        (b: DebugBatch) => { b.runtimes.mono.sdk!.version = '11.0.100-rc.3'; },
    ]) {
        const bad = structuredClone(good);
        change(bad);
        assert.deepEqual(select([bad]), []);
    }
});

test('unrelated harness or browser-version changes do not restart baseline collection', () => {
    for (const change of [
        (b: DebugBatch) => { b.source.harnessDigest = 'new-harness'; },
        (b: DebugBatch) => { b.environment.browser = '146.0'; },
    ]) {
        const batches = sources(), newest = privateMonoBatch('havit-bootstrap', '2026-09-30');
        change(newest);
        const selected = select([...batches, newest]);
        assert.equal(selected.length, 10);
        assert.equal(selected[0].id, newest.id);
    }
});

test('different build settings or measurement policies do not mix into a baseline', () => {
    for (const change of [
        (b: DebugBatch) => { b.runtimes.mono.properties.PublishTrimmed = 'true'; },
        (b: DebugBatch) => { b.environment.policy += ';watcher=polling'; },
    ]) {
        const newest = privateMonoBatch('havit-bootstrap', '2026-09-30');
        change(newest);
        assert.deepEqual(select([...sources(), newest]).map(batch => batch.id), [newest.id]);
    }
});

test('a compact baseline publishes without copying or joining old raw batches', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'debug-baseline-views-'));
    try {
        const baseline = select(sources()), before = JSON.stringify(baseline);
        const current: DebugBatch = reusedMonoDebugBatch(baseline);
        const { baseline: evidence, ...runtime } = createMonoBaseline(baseline, 'e'.repeat(64));
        current.monoBaseline = evidence;
        current.runtimes.mono = runtime;
        validateDebugBatch(current);
        await writeDebugViews([current], dir);
        const index = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8'));
        const payload = JSON.parse(await readFile(join(dir, index.apps[0].file), 'utf8'));
        assert.equal(payload.batches.length, 1);
        assert.equal(JSON.stringify(baseline), before);
        assert.deepEqual(payload.batches.find((b: DebugBatch) => b.id === current.id), current);
        assert.equal(current.runtimes.mono.measurements['debug-first-run-to-first-render'].attempts.length, 0);
    } finally { await rm(dir, { recursive: true }); }
});

test('saved means reject tampered inputs, counts, exclusions, SDK settings and invented trials', () => {
    const baseline = select(sources()), current: DebugBatch = reusedMonoDebugBatch(baseline);
    validateDebugBatch(current);
    for (const change of [
        (b: DebugBatch) => { b.measuredAt = '2026-09-01T00:00:00Z'; },
        (b: DebugBatch) => { b.source.appDigest = 'different-app'; },
        (b: DebugBatch) => { b.environment.arch = 'x64'; },
        (b: DebugBatch) => { b.runtimes.mono.properties.TargetFramework = 'net12.0'; },
        (b: DebugBatch) => { b.runtimes.mono.measurements['debug-first-run-to-first-render'].valueMs = 123; },
        (b: DebugBatch) => { b.runtimes.mono.measurements['debug-first-run-to-first-render'].excludedBatchIds = ['invented']; },
        (b: DebugBatch) => { b.monoBaseline!.runs.push(b.monoBaseline!.runs[0]); },
    ]) {
        const bad = structuredClone(current);
        change(bad);
        assert.throws(() => validateDebugBatch(bad), /Invalid/);
    }
    current.runtimes.mono.measurements = baseline[0].runtimes.mono.measurements;
    assert.throws(() => validateDebugBatch(current), /Invalid/);
});

test('preparation averages run medians and excludes only per-metric IQR outliers', () => {
    const runs = select(sources()), key = 'debug-first-run-to-first-render';
    const value = (i: number, ms: number) => {
        const metric = runs[i].runtimes.mono.measurements[key];
        metric.valueMs = ms;
        for (const attempt of metric.attempts) attempt.valueMs = ms;
    };
    runs.forEach((_, i) => value(i, 1000 + i));
    const ordinary = createMonoBaseline(runs, 'e'.repeat(64)).measurements[key];
    assert.equal(ordinary.valueMs, 1004.5);
    assert.deepEqual(ordinary.excludedBatchIds, []);
    runs.forEach((_, i) => value(i, 1000));
    value(0, 100_000);
    const filtered = createMonoBaseline(runs, 'e'.repeat(64)).measurements[key];
    assert.equal(filtered.valueMs, 1000);
    assert.equal(filtered.successful, 9);
    assert.deepEqual(filtered.excludedBatchIds, [runs[0].id]);
    for (const count of [0, 1, 9]) {
        assert.throws(() => createMonoBaseline(runs.slice(0, count), 'e'.repeat(64)), /ten actual source runs/);
    }
});

test('baseline history loads a validated immutable generation; only an absent index means no history', async () => {
    const batch: DebugBatch = monoGaDebugBatch(), generation = 'e'.repeat(64);
    const file = `generations/${generation}/${batch.app}.json`;
    const index = { schemaVersion: 1, generation, apps: [{ id: batch.app, file }] };
    const payload = { schemaVersion: 1, generation, app: batch.app, batches: [batch] };
    const calls: string[] = [];
    const request: typeof fetch = async input => {
        const path = String(input).split('/debug/')[1];
        calls.push(path);
        return Response.json(path === 'index.json' ? index : payload);
    };
    assert.deepEqual(await publishedDebugHistory([batch.app], request), { generation, batches: [batch] });
    assert.deepEqual(calls, ['index.json', file]);
    assert.deepEqual(await publishedDebugHistory([batch.app], async () => new Response('', { status: 404 })), { generation: null, batches: [] });
    await assert.rejects(() => publishedDebugHistory([batch.app], async () => Response.json(null)), /Invalid dev-loop baseline index/);
    for (const status of [401, 403, 429, 500]) {
        await assert.rejects(() => publishedDebugHistory([batch.app], async () => new Response('', { status })), new RegExp(`HTTP ${status}`));
    }
    index.apps[0].file = '../wrong-generation.json';
    await assert.rejects(() => publishedDebugHistory([batch.app], request), /Invalid dev-loop baseline path/);
});

test('preparation reuses ten runs but collects a new release or incomplete baseline', {
    // The fixture SDK and installer are POSIX scripts; clean Debug measurement supports macOS/Linux only (docs/metrics.md).
    skip: process.platform === 'win32' && 'Clean Debug preparation is macOS/Linux only',
}, async () => {
    const root = await mkdtemp(join(tmpdir(), 'debug-baseline-prepare-'));
    const repo = fileURLToPath(new URL('../..', import.meta.url));
    try {
        const app = 'havit-bootstrap', appDigest = await hashDebugSource(join(repo, 'src', app));
        for (const [caseId, { patch, count }] of [{ patch: 0, count: 10 }, { patch: 1, count: 10 }, { patch: 0, count: 9 }].entries()) {
            const dir = join(root, String(caseId));
            await mkdir(dir);
            const primary = populateVersionFields({ ...sdk, sdkVersion: '12.0.100-alpha.1.26565.106',
                runtimePackVersion: '12.0.0-alpha.1.26565.106', monoRuntimePackAvailable: false });
            const sdkDir = join(dir, 'primary'), template = join(dir, 'mono-template'), marker = join(dir, 'installed');
            const makeSdk = async (target: string, version: string, runtimeVersion: string) => {
                await mkdir(join(target, 'sdk', version), { recursive: true });
                await writeFile(join(target, 'version.txt'), version);
                await writeFile(join(target, 'dotnet'), `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path');
const version = fs.readFileSync(path.join(__dirname, 'version.txt'), 'utf8');
if (process.argv[2] !== '--list-sdks') process.exit(99);
console.log(version + ' [' + path.join(__dirname, 'sdk') + ']');
`, { mode: 0o755 });
                await writeFile(join(target, 'sdk', version, 'Microsoft.NETCoreSdk.BundledVersions.props'),
                    `<Project><BundledNETCoreAppPackageVersion>${runtimeVersion}</BundledNETCoreAppPackageVersion><NETCoreSdkRuntimeIdentifier>linux-arm64</NETCoreSdkRuntimeIdentifier></Project>`);
                await writeFile(join(target, 'sdk', version, '.version'), 'a'.repeat(40));
            };
            const version = `11.0.${100 + patch}`, runtimeVersion = `11.0.${patch}`;
            await makeSdk(sdkDir, primary.sdkVersion, primary.runtimePackVersion);
            await makeSdk(template, version, runtimeVersion);
            const installer = join(dir, 'install.sh');
            await writeFile(installer, `set -eu
while [ "$#" -gt 0 ]; do
    case "$1" in --install-dir) dest="$2"; shift 2 ;; *) shift ;; esac
done
mkdir -p "$dest"
cp -R "$MONO_SDK_TEMPLATE/." "$dest/"
printf installed > "$MONO_INSTALL_MARKER"
`);
            const batches = select(sources()).slice(0, count);
            for (const batch of batches) batch.source.appDigest = appDigest;
            const generation = 'e'.repeat(64), file = `generations/${generation}/${app}.json`;
            const responses: Record<string, unknown> = {
                'https://builds.dotnet.microsoft.com/dotnet/release-metadata/11.0/releases.json': {
                    releases: [{ 'release-date': '2026-09-10', runtime: { version: runtimeVersion }, sdks: [{ version }] }],
                },
                'https://api.nuget.org/v3-flatcontainer/microsoft.netcore.app.runtime.mono.browser-wasm/index.json': { versions: [runtimeVersion] },
                [`https://builds.dotnet.microsoft.com/dotnet/Sdk/${version}/productCommit-linux-arm64.json`]: {
                    sdk: { commit: 'd'.repeat(40) }, runtime: { version: runtimeVersion }, aspnetcore: { version: runtimeVersion },
                },
                [`https://raw.githubusercontent.com/dotnet/dotnet/${'d'.repeat(40)}/src/source-manifest.json`]: {
                    repositories: ['runtime', 'aspnetcore', 'sdk'].map((path, i) => ({ path, commitSha: ['b', 'c', 'a'][i].repeat(40) })),
                },
                [`https://api.github.com/repos/dotnet/runtime/compare/release/11.0...${'b'.repeat(40)}`]: { status: 'behind' },
                [`https://api.github.com/repos/dotnet/dotnet/compare/release/11.0.1xx...${'d'.repeat(40)}`]: { status: 'behind' },
                'https://blazor-playground.github.io/macro-benchmarks/data/views/debug/index.json': {
                    schemaVersion: 1, generation, apps: [{ id: app, file }],
                },
                [`https://blazor-playground.github.io/macro-benchmarks/data/views/debug/${file}`]: {
                    schemaVersion: 1, generation, app, batches,
                },
            };
            for (const [repo, hash] of [['runtime', 'b'], ['aspnetcore', 'c'], ['sdk', 'a'], ['dotnet', 'd']]) {
                responses[`https://api.github.com/repos/dotnet/${repo}/commits/${hash.repeat(40)}`] = {
                    commit: { committer: { date: '2026-09-09T00:00:00Z' }, author: { name: 'Fixture' }, message: 'Fixture' },
                };
            }
            const preloader = join(dir, 'fetch.mjs'), context = join(dir, 'context.json');
            await writeFile(preloader, `const responses = ${JSON.stringify(responses)};\nglobalThis.fetch = async input => {
const url = input instanceof Request ? input.url : String(input);
if (!(url in responses)) throw new Error('Unexpected fixture request: ' + url);
return Response.json(responses[url]); };\n`);
            await writeFile(context, JSON.stringify({ sdkInfo: primary }));
            // --import takes module URLs; a Windows drive path is not a valid URL.
            await promisify(execFile)(process.execPath, ['--import', pathToFileURL(join(repo, 'bench/node_modules/tsx/dist/loader.mjs')).href,
                '--import', pathToFileURL(preloader).href, join(repo, 'bench/prepare-dev-loop.ts'), '--context', context,
                '--app', app, '--dotnet', join(sdkDir, 'dotnet'), '--install-script', installer, '--mono-sdk-dir', join(dir, 'mono')],
            { cwd: repo, env: { ...process.env, GITHUB_TOKEN: 'synthetic-fixture-token', MONO_SDK_TEMPLATE: template, MONO_INSTALL_MARKER: marker },
                timeout: 30_000, maxBuffer: 2 * 1024 * 1024 });
            const prepared = JSON.parse(await readFile(context, 'utf8'));
            const loaded = await buildContext(['--stages', 'measure-dev-loop', '--context', context,
                '--app', app, '--runtime', 'mono,coreclr', '--debug-dotnet', join(sdkDir, 'dotnet'),
                '--sdk-version', primary.sdkVersion]);
            assert.deepEqual(loaded.debugMonoBaselines, prepared.debugMonoBaselines);
            assert.equal(prepared.debugMonoSdkInfo.sdkVersion, version);
            if (patch === 0 && count === 10) {
                assert.equal(prepared.debugMonoDotnet, undefined);
                await assert.rejects(readFile(marker), { code: 'ENOENT' });
                const retained = prepared.debugMonoBaselines[app];
                assert.deepEqual(retained.baseline.runs.map((b: { id: string }) => b.id), batches.map(b => b.id));
                assert.equal(retained.measurements['debug-first-run-to-first-render'].aggregation, 'mean');
                assert.ok(JSON.stringify(retained).length < JSON.stringify(batches).length / 5);
            } else {
                assert.equal(prepared.debugMonoDotnet, await realpath(join(dir, 'mono', 'dotnet')));
                assert.equal(await readFile(marker, 'utf8'), 'installed');
                assert.deepEqual(prepared.debugMonoBaselines, {});
            }
        }
    } finally { await rm(root, { recursive: true }); }
});
