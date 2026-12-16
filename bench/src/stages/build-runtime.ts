import { cp, mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { existsSync } from 'node:fs';
import { getRuntimeSource, type BenchContext, type RuntimeSourceInfo, type RuntimeSources } from '../context.js';
import { Runtime } from '../enums.js';
import { exec } from '../exec.js';
import { banner, info } from '../log.js';
import { extractNupkg, findNupkg, parseVersionFromNupkg, WASM_WORKLOAD_SDK_PACK_ID } from '../lib/package-utils.js';
import { checkoutAndComposeSource } from '../lib/experiment-sources.js';
import { computeTreeDigest } from '../lib/tree-digest.js';
// ── Constants ────────────────────────────────────────────────────────────────

const MONO_RUNTIME_PACK_GLOB = 'Microsoft.NETCore.App.Runtime.Mono.browser-wasm';
const CORECLR_RUNTIME_PACK_GLOB = 'Microsoft.NETCore.App.Runtime.browser-wasm';
const WEBASSEMBLY_SDK_PACK_ID = 'Microsoft.NET.Sdk.WebAssembly.Pack';
const SOURCE_RECORD = 'benchmark-source.json';
const TOOLCHAIN_DIR_NAME = 'runtime-toolchain-coreclr';
const TOOLCHAIN_MANIFEST = 'toolchain-manifest.json';
const HOST_NATIVE_DEPENDENCIES: Readonly<Record<string, Readonly<Record<'windows' | 'linux' | 'darwin', string>>>> = {
    'System.IO.Compression.Brotli': {
        windows: 'System.IO.Compression.Native.dll',
        linux: 'libSystem.IO.Compression.Native.so',
        darwin: 'libSystem.IO.Compression.Native.dylib',
    },
};

export interface CoreClrToolchainManifest {
    schemaVersion: 1;
    repo: string;
    ref: string;
    commit: string;
    mergedCommit?: string;
    runtimePackVersion: string;
    r2rPackVersion?: string;
    hasCrossgen2: boolean;
    hasHostRuntime: boolean;
    treeSha256: string;
}

export async function validatePrebuiltCoreClrToolchain(
    toolchainDir: string,
    expectedSource?: RuntimeSourceInfo,
): Promise<{
    manifest: CoreClrToolchainManifest;
    runtimePackDir: string;
    crossgen2Dir?: string;
    runtimePackagesDir?: string;
    r2rPackVersion?: string;
    hostRuntimeOverlayDir?: string;
}> {
    const manifestPath = join(toolchainDir, TOOLCHAIN_MANIFEST);
    if (!existsSync(manifestPath)) {
        throw new Error(`Missing CoreCLR toolchain manifest: ${manifestPath}`);
    }
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as CoreClrToolchainManifest;
    if (manifest.schemaVersion !== 1 || !manifest.runtimePackVersion || !manifest.treeSha256) {
        throw new Error(`Malformed CoreCLR toolchain manifest at ${manifestPath}`);
    }
    if (expectedSource && (manifest.repo !== expectedSource.repo || manifest.commit !== expectedSource.commit)) {
        throw new Error(
            `CoreCLR toolchain ${manifest.repo}@${manifest.commit} does not match expected ${expectedSource.repo}@${expectedSource.commit}`,
        );
    }

    const payloadDir = join(toolchainDir, 'payload');
    const digest = await computeTreeDigest(payloadDir);
    if (digest.treeSha256 !== manifest.treeSha256) {
        throw new Error(
            `CoreCLR toolchain tree digest mismatch: expected ${manifest.treeSha256}, got ${digest.treeSha256}`,
        );
    }

    const runtimePackDir = join(payloadDir, 'runtime-pack');
    const crossgen2Dir = manifest.hasCrossgen2 ? join(payloadDir, 'crossgen2') : undefined;
    const runtimePackagesDir = manifest.r2rPackVersion ? join(payloadDir, 'wasm-sdk-pack') : undefined;
    const hostRuntimeOverlayDir = manifest.hasHostRuntime ? join(payloadDir, 'host-runtime') : undefined;

    if (!existsSync(runtimePackDir)) {
        throw new Error(`CoreCLR toolchain is missing payload/runtime-pack at ${runtimePackDir}`);
    }
    if (crossgen2Dir && !existsSync(crossgen2Dir)) {
        throw new Error(`CoreCLR toolchain is missing payload/crossgen2 at ${crossgen2Dir}`);
    }
    if (runtimePackagesDir && !existsSync(runtimePackagesDir)) {
        throw new Error(`CoreCLR toolchain is missing payload/wasm-sdk-pack at ${runtimePackagesDir}`);
    }
    if (hostRuntimeOverlayDir && !existsSync(hostRuntimeOverlayDir)) {
        throw new Error(`CoreCLR toolchain is missing payload/host-runtime at ${hostRuntimeOverlayDir}`);
    }

    return {
        manifest,
        runtimePackDir,
        crossgen2Dir,
        runtimePackagesDir,
        r2rPackVersion: manifest.r2rPackVersion,
        hostRuntimeOverlayDir,
    };
}

export function validateRuntimePackSource(value: unknown, source: RuntimeSourceInfo): string {
    if (!value || typeof value !== 'object'
        || !('repo' in value) || value.repo !== source.repo
        || !('ref' in value) || value.ref !== source.ref
        || !('commit' in value) || value.commit !== source.commit
        || !('runtimePackVersion' in value) || typeof value.runtimePackVersion !== 'string'
        || !value.runtimePackVersion) {
        throw new Error(`Runtime pack does not match ${source.repo}@${source.commit}; rebuild or download the matching pack.`);
    }
    return value.runtimePackVersion;
}

async function sourceRecord(directory: string, source: RuntimeSourceInfo): Promise<string> {
    let text: string;
    try { text = await readFile(join(directory, SOURCE_RECORD), 'utf8'); }
    catch (error) {
        if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error;
        throw new Error(`Missing source record in ${directory}; rebuild the matching runtime.`, { cause: error });
    }
    return validateRuntimePackSource(JSON.parse(text), source);
}

async function prebuiltSources(ctx: BenchContext, packs: Partial<Record<Runtime, string>>): Promise<RuntimeSources | undefined> {
    if (!ctx.sdkInfo.runtimeSources) return undefined;
    const sources = { ...ctx.sdkInfo.runtimeSources };
    for (const runtime of [Runtime.Mono, Runtime.CoreCLR] as const) {
        const source = sources[runtime];
        const directory = packs[runtime];
        if (!source || !directory) continue;
        sources[runtime] = { ...source, runtimePackVersion: await sourceRecord(directory, source) };
    }
    return sources;
}

// ── R2R artifact capture ─────────────────────────────────────────────────────

// Locate the host crossgen2 (emits browser-wasm R2R images) and the built WebAssembly SDK pack
// (carries the CoreCLR R2R targets). These are consumed by build.ts for the CoreCLR `aot` preset.
async function captureR2RArtifacts(ctx: BenchContext): Promise<Pick<BenchContext, 'crossgen2Dir' | 'runtimePackagesDir' | 'r2rPackVersion'>> {
    const result: Pick<BenchContext, 'crossgen2Dir' | 'runtimePackagesDir' | 'r2rPackVersion'> = {};
    if (!ctx.runtimes.includes(Runtime.CoreCLR)) return result;
    const cloneDir = getSourceCloneDir(ctx, Runtime.CoreCLR);
    const r2rRoot = join(cloneDir, 'artifacts', 'bin', 'coreclr', 'browser.wasm.Release');
    const shippingDir = join(cloneDir, 'artifacts', 'packages', 'Release', 'Shipping');
    const source = getRuntimeSource(ctx.sdkInfo, Runtime.CoreCLR);
    if (source && (existsSync(r2rRoot) || existsSync(shippingDir))) {
        await sourceRecord(getBuildArtifactsDir(cloneDir), source);
    }
    if (existsSync(r2rRoot)) {
        for (const arch of ['x64', 'arm64', 'x86']) {
            const cg = join(r2rRoot, arch, 'crossgen2');
            if (existsSync(cg)) { result.crossgen2Dir = cg; break; }
        }
    }
    if (existsSync(shippingDir)) {
        const packNupkg = await findNupkg(shippingDir, WEBASSEMBLY_SDK_PACK_ID);
        if (packNupkg) {
            result.runtimePackagesDir = shippingDir;
            result.r2rPackVersion = parseVersionFromNupkg(packNupkg, WEBASSEMBLY_SDK_PACK_ID);
        }
    }
    return result;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function getRuntimeCloneDir(artifactsDir: string, flavor?: 'mono' | 'coreclr'): string {
    return join(artifactsDir, flavor ? `runtime-src-${flavor}` : 'runtime-src');
}

function getBuildArtifactsDir(cloneDir: string): string {
    return join(cloneDir, 'artifacts');
}

function getExtractDir(artifactsDir: string, flavor: 'mono' | 'coreclr'): string {
    return join(artifactsDir, `runtime-pack-${flavor}`);
}

function getSourceCloneDir(ctx: BenchContext, runtime: Runtime): string {
    const source = getRuntimeSource(ctx.sdkInfo, runtime);
    if (!source) return getRuntimeCloneDir(ctx.artifactsDir);
    return getRuntimeCloneDir(
        ctx.artifactsDir,
        runtime === Runtime.CoreCLR ? 'coreclr' : 'mono',
    );
}

// ── Clone ────────────────────────────────────────────────────────────────────

async function cloneRuntime(repo: string, commit: string, cloneDir: string): Promise<void> {
    if (existsSync(join(cloneDir, '.git'))) {
        info(`Runtime repo already cloned at ${cloneDir} — fetching latest`);
        await exec('git', ['-C', cloneDir, 'fetch', 'origin'], { label: 'git fetch' });
    } else {
        await mkdir(cloneDir, { recursive: true });
        const repoUrl = `https://github.com/${repo}.git`;
        info(`Cloning ${repoUrl}...`);
        await exec('git', [
            'clone', '--no-checkout', '--filter=blob:none', repoUrl, cloneDir,
        ], { label: 'git clone' });
    }

    info(`Checking out ${commit.slice(0, 10)}...`);
    await exec('git', ['-C', cloneDir, 'checkout', commit], { label: 'git checkout' });
}

// ── Build ────────────────────────────────────────────────────────────────────

async function buildFlavor(
    cloneDir: string,
    flavor: 'mono' | 'coreclr',
    platform: 'windows' | 'linux' | 'darwin',
): Promise<void> {
    const isWin = platform === 'windows';
    const buildScript = isWin ? join(cloneDir, 'build.cmd') : join(cloneDir, 'build.sh');
    const shell = isWin ? 'cmd' : 'bash';

    const subset = flavor === 'mono' ? 'mono+libs' : 'clr+libs';

    // Always clean artifacts before building to avoid cross-flavor contamination
    // (e.g. mono ICU files causing NU5118 duplicate-file errors in coreclr packs).
    const buildArtifactsDir = getBuildArtifactsDir(cloneDir);
    if (existsSync(buildArtifactsDir)) {
        banner(`Cleaning previous build artifacts`);
        await rm(buildArtifactsDir, { recursive: true, force: true });
    }

    // Step 1: Build runtime + libs
    // Do NOT override ArtifactsDir — the runtime's build system generates files
    // (e.g. mintops.ts) with paths relative to the default artifacts location.
    banner(`Build runtime: ${flavor} (${subset})`);
    const buildArgs = isWin
        ? ['/c', buildScript, subset, '-os', 'browser', '-arch', 'wasm', '-c', 'Release']
        : [buildScript, subset, '-os', 'browser', '-arch', 'wasm', '-c', 'Release'];

    await exec(shell, buildArgs, { cwd: cloneDir, label: `build ${subset}` });

    // Step 2: Build packs (only needed for mono; clr+libs already produces the nupkg)
    if (flavor === 'mono') {
        banner(`Build packs: ${flavor}`);
        const packArgs = isWin
            ? ['/c', buildScript, 'packs.product', '-os', 'browser', '-arch', 'wasm', '-c', 'Release']
            : [buildScript, 'packs.product', '-os', 'browser', '-arch', 'wasm', '-c', 'Release'];

        await exec(shell, packArgs, { cwd: cloneDir, label: `build packs.product (${flavor})` });
    }
}

function getHostRuntimeNativeLibraries(
    platform: 'windows' | 'linux' | 'darwin',
    hostRuntimeLibs: string[],
): string[] {
    return [...new Set(hostRuntimeLibs
        .map(lib => HOST_NATIVE_DEPENDENCIES[lib]?.[platform])
        .filter((name): name is string => Boolean(name)))].sort();
}

export async function stageHostRuntimeNativeLibraries(
    buildArtifactsDir: string,
    hostOverlayDir: string,
    platform: 'windows' | 'linux' | 'darwin',
    hostRuntimeLibs: string[],
): Promise<string[]> {
    const required = getHostRuntimeNativeLibraries(platform, hostRuntimeLibs);
    if (required.length === 0) return [];

    const nativeBinRoot = join(buildArtifactsDir, 'bin', 'native');
    if (!existsSync(nativeBinRoot)) {
        throw new Error(`Host native runtime output directory not found: ${nativeBinRoot}`);
    }

    const entries = await readdir(nativeBinRoot, { recursive: true, withFileTypes: true });
    const copied: string[] = [];
    for (const fileName of required) {
        const matches = entries
            .filter(entry => entry.isFile() && entry.name === fileName)
            .map(entry => join(entry.parentPath || entry.path, entry.name))
            .filter(path => !/(^|[/\\])(browser|wasi)[^/\\]*([/\\]|$)/i.test(path))
            .filter(path => /(^|[/\\])[^/\\]*-Release(?:-[^/\\]+)?([/\\]|$)/i.test(path))
            .sort();
        if (matches.length !== 1) {
            throw new Error(
                `Expected exactly one host ${fileName} under ${nativeBinRoot}, found ${matches.length}: ${matches.join(', ') || '(none)'}`,
            );
        }

        await cp(matches[0], join(hostOverlayDir, fileName));
        copied.push(fileName);
        info(`Staged host native library ${fileName} from ${matches[0]}`);
    }

    return copied;
}

async function buildHostRuntimeOverlay(options: {
    cloneDir: string;
    artifactsDir: string;
    platform: 'windows' | 'linux' | 'darwin';
    hostRuntimeLibs?: string[];
    sourceRecord?: { repo: string; ref: string; commit: string; mergedCommit?: string; runtimePackVersion: string };
}): Promise<string> {
    const { cloneDir, artifactsDir, platform, sourceRecord: rec } = options;
    const libs = options.hostRuntimeLibs && options.hostRuntimeLibs.length > 0
        ? options.hostRuntimeLibs
        : ['System.IO.Compression.Brotli'];
    const isWin = platform === 'windows';
    const buildScript = isWin ? join(cloneDir, 'build.cmd') : join(cloneDir, 'build.sh');
    const shell = isWin ? 'cmd' : 'bash';
    const buildArtifactsDir = getBuildArtifactsDir(cloneDir);

    if (!isWin) {
        await exec('bash', ['-c', `chmod +x "${buildScript}" "${join(cloneDir, 'eng', 'common', 'build.sh')}" 2>/dev/null || true`]);
    }

    const hostOverlayDir = join(artifactsDir, 'host-runtime-coreclr');
    await rm(hostOverlayDir, { recursive: true, force: true });
    await mkdir(hostOverlayDir, { recursive: true });

    banner(`Build targeted host BCL libraries: ${libs.join(', ')}`);
    const nativeLibraries = getHostRuntimeNativeLibraries(platform, libs);
    const hostSubset = nativeLibraries.length > 0 ? 'clr.corelib+libs.native' : 'clr.corelib';
    const corelibArgs = isWin
        ? ['/c', buildScript, hostSubset, '-c', 'Release']
        : [buildScript, hostSubset, '-c', 'Release'];
    await exec(shell, corelibArgs, { cwd: cloneDir, label: `build host ${hostSubset}` });

    for (const lib of libs) {
        const proj = join(cloneDir, 'src', 'libraries', lib, 'src', `${lib}.csproj`);
        if (!existsSync(proj)) {
            throw new Error(`Requested --host-runtime-libs project not found: ${proj}`);
        }
        const libArgs = isWin
            ? ['/c', buildScript, '-projects', proj, '-c', 'Release']
            : [buildScript, '-projects', proj, '-c', 'Release'];
        await exec(shell, libArgs, { cwd: cloneDir, label: `build host ${basename(proj)}` });
    }

    for (const lib of libs) {
        let foundDll: string | undefined;
        const runtimeBinRoot = join(buildArtifactsDir, 'bin', 'runtime');
        if (existsSync(runtimeBinRoot)) {
            for (const cfgDir of await readdir(runtimeBinRoot, { withFileTypes: true })) {
                if (!cfgDir.isDirectory() || cfgDir.name.includes('browser') || cfgDir.name.includes('wasi')) continue;
                const candidate = join(runtimeBinRoot, cfgDir.name, `${lib}.dll`);
                if (existsSync(candidate)) {
                    foundDll = candidate;
                    break;
                }
            }
        }
        if (!foundDll) {
            const libBinRoot = join(buildArtifactsDir, 'bin', lib, 'Release');
            if (existsSync(libBinRoot)) {
                for (const tfmDir of await readdir(libBinRoot, { withFileTypes: true })) {
                    if (!tfmDir.isDirectory() || tfmDir.name.includes('browser') || tfmDir.name.includes('wasi') || tfmDir.name === 'ref') continue;
                    const candidate = join(libBinRoot, tfmDir.name, `${lib}.dll`);
                    if (existsSync(candidate)) {
                        foundDll = candidate;
                        break;
                    }
                }
            }
        }
        if (!foundDll) {
            throw new Error(`Targeted host library '${lib}.dll' was not found after build under ${buildArtifactsDir}/bin`);
        }
        await cp(foundDll, join(hostOverlayDir, `${lib}.dll`));
        info(`Staged host library ${lib}.dll from ${foundDll}`);
    }
    await stageHostRuntimeNativeLibraries(buildArtifactsDir, hostOverlayDir, platform, libs);

    const digest = await computeTreeDigest(hostOverlayDir, new Set([SOURCE_RECORD]));
    if (rec) {
        await writeFile(join(hostOverlayDir, SOURCE_RECORD), JSON.stringify({
            ...rec,
            treeSha256: digest.treeSha256,
        }) + '\n');
    }
    return hostOverlayDir;
}

// ── Stage Entry Point ────────────────────────────────────────────────────────

export async function run(ctx: BenchContext): Promise<BenchContext> {
    banner('Build Runtime');

    if (!ctx.runtimeBuildRequired && !ctx.hostRuntimeBuildRequired) {
        info('Runtime build not required — skipping');
        return ctx;
    }

    if (!ctx.runtimeBuildRequired && ctx.hostRuntimeBuildRequired) {
        const plan = ctx.composedSources?.runtime;
        if (!plan) {
            throw new Error('Host-only runtime build requires ctx.composedSources.runtime (run resolve-sdk first)');
        }
        const prebuiltHostDir = join(ctx.artifactsDir, 'host-runtime-coreclr');
        const expectedCommit = plan.overlays.at(-1)?.commit ?? plan.base.commit;
        if (existsSync(join(prebuiltHostDir, SOURCE_RECORD))) {
            const rawRecord = JSON.parse(await readFile(join(prebuiltHostDir, SOURCE_RECORD), 'utf8')) as {
                repo: string; ref: string; commit: string; mergedCommit?: string; runtimePackVersion: string; treeSha256?: string;
            };
            validateRuntimePackSource(rawRecord, {
                repo: plan.base.repo,
                ref: ctx.runtimeRef || plan.base.ref,
                commit: expectedCommit,
                committedAt: plan.base.committedAt || '',
                commitAuthor: plan.base.commitAuthor || '',
                commitMessage: plan.base.commitMessage || '',
            });
            if (rawRecord.treeSha256) {
                const actualDigest = await computeTreeDigest(prebuiltHostDir, new Set([SOURCE_RECORD]));
                if (actualDigest.treeSha256 !== rawRecord.treeSha256) {
                    throw new Error(`Host runtime overlay digest mismatch: expected ${rawRecord.treeSha256}, got ${actualDigest.treeSha256}`);
                }
            }
            info(`Verified pre-built host runtime overlay at ${prebuiltHostDir}`);
            return {
                ...ctx,
                hostRuntimeOverlayDir: prebuiltHostDir,
                ...(rawRecord.mergedCommit ? {
                    composedSources: {
                        ...ctx.composedSources,
                        runtime: { ...plan, mergedCommit: rawRecord.mergedCommit },
                    },
                } : {}),
            };
        }

        const cloneDir = getRuntimeCloneDir(ctx.artifactsDir, 'coreclr');
        await exec('git', ['config', '--global', '--add', 'safe.directory', cloneDir], { throwOnError: false });
        const checkedOut = await checkoutAndComposeSource(plan, cloneDir);
        const hostOverlayDir = await buildHostRuntimeOverlay({
            cloneDir,
            artifactsDir: ctx.artifactsDir,
            platform: ctx.platform,
            hostRuntimeLibs: ctx.hostRuntimeLibs,
            sourceRecord: {
                repo: plan.base.repo,
                ref: ctx.runtimeRef || plan.base.ref,
                commit: expectedCommit,
                mergedCommit: checkedOut.mergedCommit,
                runtimePackVersion: ctx.sdkInfo?.runtimePackVersion || 'host-overlay',
            },
        });
        return {
            ...ctx,
            hostRuntimeOverlayDir: hostOverlayDir,
            composedSources: {
                ...ctx.composedSources,
                runtime: checkedOut,
            },
        };
    }

    if (!ctx.runtimeCommit) {
        throw new Error('build-runtime stage requires ctx.runtimeCommit');
    }
    if (!ctx.sdkInfo) {
        throw new Error('build-runtime stage requires ctx.sdkInfo (run resolve-sdk first)');
    }

    const { runtimeCommit, runtimeRepo, artifactsDir, platform } = ctx;

    info(`Runtime repo: ${runtimeRepo}`);
    info(`Runtime commit: ${runtimeCommit.slice(0, 10)}`);

    // ── Step 1: Check for pre-built runtime packs / toolchains (CI artifact download) ──
    let hasPrebuiltPacks = false;
    const prebuiltPackDirs: Partial<Record<Runtime, string>> = {};
    let prebuiltR2R: Pick<BenchContext, 'crossgen2Dir' | 'runtimePackagesDir' | 'r2rPackVersion' | 'hostRuntimeOverlayDir'> = {};
    let prebuiltMergedCommit: string | undefined;

    const toolchainDir = join(artifactsDir, TOOLCHAIN_DIR_NAME);
    if (ctx.runtimes.includes(Runtime.CoreCLR) && existsSync(join(toolchainDir, TOOLCHAIN_MANIFEST))) {
        const expectedCore = getRuntimeSource(ctx.sdkInfo, Runtime.CoreCLR);
        const validated = await validatePrebuiltCoreClrToolchain(toolchainDir, expectedCore);
        info(`Verified pre-built CoreCLR toolchain at ${toolchainDir} (tree SHA-256 ${validated.manifest.treeSha256.slice(0, 12)})`);
        prebuiltPackDirs[Runtime.CoreCLR] = validated.runtimePackDir;
        prebuiltR2R = {
            crossgen2Dir: validated.crossgen2Dir,
            runtimePackagesDir: validated.runtimePackagesDir,
            r2rPackVersion: validated.r2rPackVersion,
            hostRuntimeOverlayDir: validated.hostRuntimeOverlayDir,
        };
        prebuiltMergedCommit = validated.manifest.mergedCommit;
        hasPrebuiltPacks = true;
    }

    for (const runtime of ctx.runtimes) {
        if (runtime === Runtime.NativeAOTLLVM || prebuiltPackDirs[runtime]) continue;
        const flavor = runtime === Runtime.CoreCLR ? 'coreclr' : 'mono';
        const prebuiltDir = getExtractDir(artifactsDir, flavor);
        if (existsSync(prebuiltDir)) {
            info(`Found pre-built ${flavor} runtime pack at ${prebuiltDir}`);
            prebuiltPackDirs[runtime] = prebuiltDir;
            hasPrebuiltPacks = true;
        }
    }

    if (hasPrebuiltPacks && Object.keys(prebuiltPackDirs).length >= ctx.runtimes.filter(r => r !== Runtime.NativeAOTLLVM).length) {
        info('All runtime packs found as pre-built artifacts — skipping build');

        const sources = await prebuiltSources(ctx, prebuiltPackDirs);
        const buildLabel = `${ctx.sdkInfo.sdkVersion}_${runtimeCommit.slice(0, 10)}`;
        const fallbackR2R = prebuiltR2R.crossgen2Dir || prebuiltR2R.r2rPackVersion
            ? prebuiltR2R
            : { ...(await captureR2RArtifacts(ctx)), hostRuntimeOverlayDir: prebuiltR2R.hostRuntimeOverlayDir };
        if (ctx.experimental && ctx.runtimes.includes(Runtime.CoreCLR) && (!fallbackR2R.crossgen2Dir || !fallbackR2R.r2rPackVersion)) {
            throw new Error(
                'Experimental CoreCLR source build requires pre-built crossgen2 and Microsoft.NET.Sdk.WebAssembly.Pack (refusing SDK fallback).',
            );
        }
        if (ctx.hostRuntimeBuildRequired && ctx.runtimes.includes(Runtime.CoreCLR) && !fallbackR2R.hostRuntimeOverlayDir) {
            throw new Error(
                'Host runtime overlay was requested, but no pre-built host runtime overlay was found in CoreCLR toolchain.',
            );
        }
        return {
            ...ctx,
            sdkInfo: {
                ...ctx.sdkInfo,
                ...(sources ? {
                    runtimeSources: sources,
                    runtimePackVersion: sources.coreclr?.runtimePackVersion ?? ctx.sdkInfo.runtimePackVersion,
                } : {}),
            },
            ...(prebuiltMergedCommit && ctx.composedSources?.runtime ? {
                composedSources: {
                    ...ctx.composedSources,
                    runtime: { ...ctx.composedSources.runtime, mergedCommit: prebuiltMergedCommit },
                },
            } : {}),
            runtimePackDirs: prebuiltPackDirs,
            buildLabel,
            ...fallbackR2R,
        };
    }

    // ── Step 2: Build each requested flavor ──────────────────────────────
    const runtimePackDirs: Partial<Record<Runtime, string>> = ctx.runtimePackDirs ?? {};
    let runtimePackVersion = ctx.sdkInfo.runtimePackVersion;
    let runtimeSources: RuntimeSources | undefined = ctx.sdkInfo.runtimeSources;
    let stagedCoreClrR2R: Pick<BenchContext, 'crossgen2Dir' | 'runtimePackagesDir' | 'r2rPackVersion' | 'hostRuntimeOverlayDir'> | undefined;
    let composedRuntimePlan = ctx.composedSources?.runtime;

    for (const runtime of ctx.runtimes) {
        if (runtime === Runtime.NativeAOTLLVM) {
            info(`Skipping NativeAOTLLVM — not supported for custom builds`);
            continue;
        }

        const flavor = runtime === Runtime.CoreCLR ? 'coreclr' : 'mono';
        const source = getRuntimeSource(ctx.sdkInfo, runtime);
        const sourceRepo = source?.repo ?? runtimeRepo;
        const sourceCommit = source?.commit ?? runtimeCommit;
        if (!sourceCommit) {
            throw new Error(`No source commit resolved for ${flavor}`);
        }
        const cloneDir = getSourceCloneDir(ctx, runtime);
        if (runtime === Runtime.CoreCLR && composedRuntimePlan && composedRuntimePlan.overlays.length > 0) {
            info(`Composing CoreCLR source: ${composedRuntimePlan.base.repo}@${composedRuntimePlan.base.commit.slice(0, 10)} + ${composedRuntimePlan.overlays.length} overlay(s)`);
            await exec('git', ['config', '--global', '--add', 'safe.directory', cloneDir], { throwOnError: false });
            composedRuntimePlan = await checkoutAndComposeSource(composedRuntimePlan, cloneDir);
        } else {
            info(`${flavor} source: ${sourceRepo}@${sourceCommit.slice(0, 10)}${source ? ` (${source.ref})` : ''}`);
            await cloneRuntime(sourceRepo, sourceCommit, cloneDir);
        }

        // Prevent runtime's eslint from walking up to the workspace root
        const eslintSentinel = join(cloneDir, '.eslintrc.cjs');
        if (!existsSync(eslintSentinel)) {
            await writeFile(eslintSentinel, 'module.exports = { root: true };\n');
        }

        const buildArtifactsDir = getBuildArtifactsDir(cloneDir);

        // Build
        await buildFlavor(cloneDir, flavor, platform);

        // Find nupkg
        const shippingDir = join(buildArtifactsDir, 'packages', 'Release', 'Shipping');
        const packPrefix = runtime === Runtime.CoreCLR
            ? CORECLR_RUNTIME_PACK_GLOB
            : MONO_RUNTIME_PACK_GLOB;

        const nupkgPath = await findNupkg(shippingDir, packPrefix);
        if (!nupkgPath) {
            // Also try the non-shipping dir
            const nonShippingDir = join(buildArtifactsDir, 'packages', 'Release', 'NonShipping');
            const altPath = await findNupkg(nonShippingDir, packPrefix);
            if (!altPath) {
                throw new Error(
                    `Runtime pack nupkg not found for ${flavor}.\n`
                    + `Searched: ${shippingDir}\n`
                    + `Expected prefix: ${packPrefix}`,
                );
            }
        }

        const foundNupkg = nupkgPath ?? (await findNupkg(
            join(buildArtifactsDir, 'packages', 'Release', 'NonShipping'), packPrefix,
        ))!;

        // Parse version from nupkg filename
        const version = parseVersionFromNupkg(foundNupkg, packPrefix);
        info(`Built ${flavor} runtime pack: ${version}`);
        runtimePackVersion = version;
        if (source) {
            await writeFile(join(buildArtifactsDir, SOURCE_RECORD), JSON.stringify({
                repo: source.repo, ref: source.ref, commit: source.commit, runtimePackVersion: version,
            }) + '\n');
            runtimeSources = {
                ...runtimeSources,
                [runtime]: {
                    ...source,
                    runtimePackVersion: version,
                },
            };
        }

        // Extract
        const extractDir = getExtractDir(artifactsDir, flavor);
        await rm(extractDir, { recursive: true, force: true });
        await extractNupkg(foundNupkg, extractDir);
        if (source) {
            await writeFile(join(extractDir, SOURCE_RECORD), JSON.stringify({
                repo: source.repo, ref: source.ref, commit: source.commit, runtimePackVersion: version,
            }) + '\n');
        }
        runtimePackDirs[runtime] = extractDir;

        info(`Runtime pack for ${runtime}: ${extractDir}`);

        if (runtime === Runtime.CoreCLR) {
            const captured = await captureR2RArtifacts({
                ...ctx,
                sdkInfo: { ...ctx.sdkInfo, ...(runtimeSources ? { runtimeSources } : {}) },
            });
            let hostOverlayDir: string | undefined;
            if (ctx.hostRuntimeBuildRequired) {
                hostOverlayDir = await buildHostRuntimeOverlay({
                    cloneDir,
                    artifactsDir,
                    platform,
                    hostRuntimeLibs: ctx.hostRuntimeLibs,
                    sourceRecord: source ? {
                        repo: source.repo,
                        ref: source.ref,
                        commit: source.commit,
                        mergedCommit: composedRuntimePlan?.mergedCommit,
                        runtimePackVersion: version,
                    } : undefined,
                });
            }

            if (ctx.experimental) {
                if (!captured.crossgen2Dir || !captured.runtimePackagesDir || !captured.r2rPackVersion) {
                    throw new Error('Experimental CoreCLR build did not produce crossgen2 and Microsoft.NET.Sdk.WebAssembly.Pack.');
                }
                await rm(toolchainDir, { recursive: true, force: true });
                const payloadDir = join(toolchainDir, 'payload');
                const destPack = join(payloadDir, 'runtime-pack');
                const destCrossgen2 = join(payloadDir, 'crossgen2');
                const destWasmPack = join(payloadDir, 'wasm-sdk-pack');
                await mkdir(destWasmPack, { recursive: true });
                await cp(extractDir, destPack, { recursive: true });
                await cp(captured.crossgen2Dir, destCrossgen2, { recursive: true });
                const wasmPackNupkg = await findNupkg(captured.runtimePackagesDir, WEBASSEMBLY_SDK_PACK_ID);
                if (!wasmPackNupkg) {
                    throw new Error(`Missing ${WEBASSEMBLY_SDK_PACK_ID} nupkg in ${captured.runtimePackagesDir}`);
                }
                await cp(wasmPackNupkg, join(destWasmPack, basename(wasmPackNupkg)));
                const workloadPackNupkg = await findNupkg(captured.runtimePackagesDir, `${WASM_WORKLOAD_SDK_PACK_ID}.`);
                if (workloadPackNupkg) {
                    await cp(workloadPackNupkg, join(destWasmPack, basename(workloadPackNupkg)));
                }
                let destHost: string | undefined;
                if (hostOverlayDir) {
                    destHost = join(payloadDir, 'host-runtime');
                    await cp(hostOverlayDir, destHost, { recursive: true });
                }
                const digest = await computeTreeDigest(payloadDir);
                const tcManifest: CoreClrToolchainManifest = {
                    schemaVersion: 1,
                    repo: source?.repo ?? sourceRepo,
                    ref: source?.ref ?? sourceCommit,
                    commit: source?.commit ?? sourceCommit,
                    ...(composedRuntimePlan?.mergedCommit ? { mergedCommit: composedRuntimePlan.mergedCommit } : {}),
                    runtimePackVersion: version,
                    r2rPackVersion: captured.r2rPackVersion,
                    hasCrossgen2: true,
                    hasHostRuntime: Boolean(destHost),
                    treeSha256: digest.treeSha256,
                };
                await writeFile(join(toolchainDir, TOOLCHAIN_MANIFEST), JSON.stringify(tcManifest, null, 2) + '\n', 'utf8');
                runtimePackDirs[runtime] = destPack;
                stagedCoreClrR2R = {
                    crossgen2Dir: destCrossgen2,
                    runtimePackagesDir: destWasmPack,
                    r2rPackVersion: captured.r2rPackVersion,
                    hostRuntimeOverlayDir: destHost,
                };
            } else {
                stagedCoreClrR2R = { ...captured, hostRuntimeOverlayDir: hostOverlayDir };
            }
        }
    }

    // ── Step 3: Update context ───────────────────────────────────────────
    const updatedSdkInfo = {
        ...ctx.sdkInfo,
        runtimePackVersion: runtimeSources?.coreclr?.runtimePackVersion ?? runtimePackVersion,
        ...(runtimeSources ? { runtimeSources } : {}),
    };

    const buildLabel = `${ctx.sdkInfo.sdkVersion}_${runtimeCommit.slice(0, 10)}`;
    const r2r = stagedCoreClrR2R ?? await captureR2RArtifacts({ ...ctx, sdkInfo: updatedSdkInfo });

    return {
        ...ctx,
        sdkInfo: updatedSdkInfo,
        ...(composedRuntimePlan ? {
            composedSources: {
                ...ctx.composedSources,
                runtime: composedRuntimePlan,
            },
        } : {}),
        runtimePackDirs,
        buildLabel,
        ...r2r,
    };
}
