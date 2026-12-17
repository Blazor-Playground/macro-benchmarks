import { readFile, writeFile, readdir, rm, mkdir, stat } from 'node:fs/promises';
import { join, basename, dirname } from 'node:path';
import { recordRuntimeSdk, runtimeBuildContext, sdkInfoForRuntime, type BenchContext, type BuildManifestEntry } from '../context.js';
import {
    Preset, type Runtime,
    App,
    Runtime as R,
    APP_CONFIG,
    NON_WORKLOAD_PRESETS,
    NATIVE_COMPONENT_APPS,
    PRESET_MAP,
    shouldSkipBuild,
    clientRuntimeFor,
    CORECLR_R2R_PRESETS,
} from '../enums.js';
import { dotnetRestore, dotnetPublish, dotnetWorkloadInstall, dotnetWorkloadList, ExecError, exec } from '../exec.js';
import { banner, info, err } from '../log.js';
import { type BuildFailure, getBuildResultsDir, writeBuildShardReport } from '../lib/build-reports.js';
import { buildExecutionArgs, buildSettings, DEV_LOOP_REVISION, msbuildArgs } from '../lib/build-settings.js';
import { r2rSettings, readyToRunMetadata } from '../lib/r2r-settings.js';
import { measurementEnvironment } from '../lib/environment.js';
import { applyHostRuntimeOverlay, applySdkStaticWebAssetsOverlay } from '../lib/experiment-sources.js';
import { computeTreeDigest, PUBLISH_TREE_DIGEST_OPTIONS } from '../lib/tree-digest.js';
import { findNupkg, overlayWorkloadPack, WASM_WORKLOAD_SDK_PACK_ID } from '../lib/package-utils.js';

// MSBuildProjectName drives the artifacts/{bin,obj}/<name>/<label>/<flavor>/<preset> layout
// (see src/Directory.Build.props). appDir may be a .csproj (projectPath apps) or a directory.
async function getProjectName(appDir: string): Promise<string> {
    if (appDir.endsWith('.csproj')) return basename(appDir, '.csproj');
    const entries = await readdir(appDir);
    const csproj = entries.find(e => e.endsWith('.csproj'));
    return csproj ? basename(csproj, '.csproj') : basename(appDir);
}

// ── Workload detection helpers ───────────────────────────────────────────────

function parseWorkloadVersion(output: string): string | null {
    const match = output.match(/^\s*wasm-tools\s+([\w.\-]+)/m);
    return match ? match[1] : null;
}

function isWorkloadInstalled(output: string): boolean {
    return parseWorkloadVersion(output) !== null;
}

// ── Integrity computation ────────────────────────────────────────────────────

    // ── Publish arg builder ──────────────────────────────────────────────────────

// The `aot` preset means Mono AOT for Mono and ReadyToRun (R2R) for CoreCLR. R2R needs the
// from-source crossgen2 and WebAssembly SDK pack injected (until they ship in the base SDK).
function isCoreClrR2R(effectiveRuntime: Runtime, preset: Preset): boolean {
    return effectiveRuntime === R.CoreCLR && CORECLR_R2R_PRESETS.has(preset);
}

function presetNeedsWorkload(runtime: Runtime, preset: Preset, app: App): boolean {
    if (NATIVE_COMPONENT_APPS.has(app)) return true;
    if (isCoreClrR2R(runtime, preset)) return false;
    if (NON_WORKLOAD_PRESETS.has(preset)) return false;
    return true;
}

function getAdditionalRestoreSources(ctx: BenchContext, r2r: boolean): string[] {
    const sources: string[] = [];
    if (ctx.aspnetCorePackagesDir) sources.push(ctx.aspnetCorePackagesDir);
    if (r2r && ctx.runtimePackagesDir) sources.push(ctx.runtimePackagesDir);
    return sources;
}

// TODO: temporary injection — drop once both land in the daily SDK:
//   - WebAssembly.Pack R2R targets: https://github.com/dotnet/runtime/pull/133378
//   - browser-wasm crossgen2 pack:  https://github.com/dotnet/sdk/issues/55785
// crossgen2 (from a source build) both emits R2R images and generates the native-relink portable
// call helpers, so it is passed for CoreCLR R2R (aot) and CoreCLR native-relink. The R2R pack
// version / restore source are R2R-only.
function getCoreClrNativeArgs(ctx: BenchContext, effectiveRuntime: Runtime, preset: Preset, app: App): string[] {
    const args: string[] = [];
    const r2r = isCoreClrR2R(effectiveRuntime, preset);
    const needsCrossgen2 = r2r || (effectiveRuntime === R.CoreCLR && preset === Preset.NativeRelink);
    if (needsCrossgen2 && ctx.crossgen2Dir) {
        args.push(`/p:Crossgen2InBuildDir=${ctx.crossgen2Dir}`);
    }
    if (r2r && ctx.r2rPackVersion) {
        args.push(`/p:WasmR2RPackVersion=${ctx.r2rPackVersion}`);
    }
    if (effectiveRuntime === R.CoreCLR && preset === Preset.R2RSplit && ctx.splitR2RProfile) {
        args.push(`/p:BenchmarkSplitR2RProfile=${ctx.splitR2RProfile}`);
    }
    if ((NATIVE_COMPONENT_APPS.has(app))) {
        args.push('/p:WasmBuildNative=true');
    }
    return args;
}

// Uno.Gallery is single-TFM, but Uno.Sdk needs the TFM as an early global property (it reads it
// before Directory.Build.props sets $(BenchmarkTargetFramework)). Keep this transition workaround
// aligned with versions.props until .NET 12 SDK metadata stops advertising a net11.0 maximum.
function unoTargetFramework(ctx: BenchContext): string {
    const bundledFramework = ctx.sdkInfo.bundledFrameworkTfm || `net${ctx.sdkInfo.major}.0`;
    const fw = bundledFramework === 'net11.0' && ctx.sdkInfo.major === 12
        ? 'net12.0'
        : bundledFramework;
    return `${fw}-browserwasm`;
}

function getRestoreArgs(
    ctx: BenchContext,
    appDir: string,
    runtime: Runtime,
    app: App,
    preset: Preset,
): string[] {
    // blazor-perf: when no usable CoreCLR WASM runtime exists, build the Client with Mono WASM
    // (server-side always runs on CoreCLR regardless of this flag)
    const effectiveRuntime = clientRuntimeFor(app, runtime, ctx.sdkInfo);
    const { Configuration: _configuration, ...restoreSettings } = buildSettings(preset, effectiveRuntime);
    const args = [
        appDir,
        ...msbuildArgs(restoreSettings),
        `/p:BuildLabel=${ctx.buildLabel}`,
        ...buildExecutionArgs(preset),
    ];
    if (ctx.runtimePackDirs?.[effectiveRuntime]) {
        args.push(`/p:RuntimePackDir=${ctx.runtimePackDirs[effectiveRuntime]}`);
    }
    const r2r = isCoreClrR2R(effectiveRuntime, preset);
    const restoreSources = getAdditionalRestoreSources(ctx, r2r);
    if (restoreSources.length > 0) {
        args.push(`/p:RestoreAdditionalProjectSources=${restoreSources.join(';')}`);
    }
    if (ctx.aspnetCorePackagesDir) {
        args.push(`/p:MicrosoftAspNetCoreVersion=${ctx.aspnetCorePackageVersion}`);
    }
    args.push(...getCoreClrNativeArgs(ctx, effectiveRuntime, preset, app));
    if (app === App.UnoGallery) {
        args.push(`/p:TargetFramework=${unoTargetFramework(ctx)}`);
    }
    return args;
}

function getPublishArgs(
    ctx: BenchContext,
    appDir: string,
    runtime: Runtime,
    app: App,
    preset: Preset,
    publishDir: string,
): string[] {
    // blazor-perf: when no usable CoreCLR WASM runtime exists, build the Client with Mono WASM
    const effectiveRuntime = clientRuntimeFor(app, runtime, ctx.sdkInfo);
    const args = [
        appDir,
    ];
    // Kestrel-hosted apps do their own restore during publish (the Blazor SDK strips
    // RuntimeIdentifier from the WASM client only during publish, not standalone restore)
    if (!APP_CONFIG[app].kestrelHosted) {
        args.push('--no-restore');
    }
    if (app === App.UnoGallery) {
        args.push('--framework', unoTargetFramework(ctx));
    }
    // Kestrel-hosted apps must be self-contained so the measure container can run them without the SDK
    if (APP_CONFIG[app].kestrelHosted) {
        const rid = ctx.platform === 'windows' ? 'win-x64' : ctx.platform === 'darwin' ? 'osx-x64' : 'linux-x64';
        args.push('--self-contained', '-r', rid);
    }
    args.push(
        ...msbuildArgs(buildSettings(preset, effectiveRuntime)),
        `/p:BuildLabel=${ctx.buildLabel!}`,
        ...(ctx.repo ? [`/p:GitHubRepo=${ctx.repo}`] : []),
        ...buildExecutionArgs(preset, true),
        `-bl:${publishDir}/publish.binlog`,
        '-o', publishDir,
    );
    if (ctx.runtimePackDirs?.[effectiveRuntime]) {
        args.push(`/p:RuntimePackDir=${ctx.runtimePackDirs[effectiveRuntime]}`);
    }
    const r2r = isCoreClrR2R(effectiveRuntime, preset);
    const restoreSources = getAdditionalRestoreSources(ctx, r2r);
    if (restoreSources.length > 0) {
        args.push(`/p:RestoreAdditionalProjectSources=${restoreSources.join(';')}`);
    }
    if (ctx.aspnetCorePackagesDir) {
        args.push(`/p:MicrosoftAspNetCoreVersion=${ctx.aspnetCorePackageVersion}`);
    }
    args.push(...getCoreClrNativeArgs(ctx, effectiveRuntime, preset, app));
    return args;
}

// ── Build phase (shared for non-workload and workload presets) ───────────────

async function buildPhase(
    context: BenchContext,
    presets: Preset[],
    succeeded: BuildManifestEntry[],
    failed: BuildFailure[],
): Promise<void> {
    const nugetPackagesDir = join(context.artifactsDir, 'nuget-packages');
    const dotnetEnv = { NUGET_PACKAGES: nugetPackagesDir };

    for (const runtime of context.runtimes) {
        const ctx = runtimeBuildContext(context, runtime);
        for (const app of ctx.apps) {
            const appBase = join(ctx.repoRoot, 'src', app);
            const appDir = APP_CONFIG[app].projectPath
                ? join(appBase, APP_CONFIG[app].projectPath!)
                : appBase;
            for (const preset of presets) {
                const skipReason = shouldSkipBuild(runtime, app, preset, ctx);
                if (skipReason) {
                    info(`Skipping ${app}/${preset}: ${skipReason}`);
                    continue;
                }

                const publishDir = join(ctx.artifactsDir, 'publish', app, runtime, ctx.buildLabel!, preset);

                try {
                    // Clean this app+preset's bin/obj/publish so every build starts from a clean state.
                    // A stale obj (e.g. ILLink up-to-date) otherwise leaves the WASM publish asset staging
                    // up-to-date and the served bundle ends up missing framework assemblies.
                    const effectiveRuntime = clientRuntimeFor(app, runtime, ctx.sdkInfo);
                    const flavor = effectiveRuntime === R.CoreCLR ? 'CoreCLR' : 'Mono';
                    const projectName = await getProjectName(appDir);
                    const presetFolder = PRESET_MAP[preset];
                    await rm(join(ctx.artifactsDir, 'bin', projectName, ctx.buildLabel!, flavor, presetFolder), { recursive: true, force: true });
                    await rm(join(ctx.artifactsDir, 'obj', projectName, ctx.buildLabel!, flavor, presetFolder), { recursive: true, force: true });
                    await rm(publishDir, { recursive: true, force: true });
                    await mkdir(publishDir, { recursive: true });

                    info(`Building ${app} (runtime=${runtime}, preset=${preset})`);

                    const publishArgs = getPublishArgs(ctx, appDir, runtime, app, preset, publishDir);

                    // Kestrel-hosted apps do restore as part of publish (Blazor SDK strips RID from client only during publish).
                    // Uno.Gallery uses Uno.Sdk with complex build targets that also need implicit restore.
                    if (!APP_CONFIG[app].kestrelHosted) {
                        const restoreArgs = getRestoreArgs(ctx, appDir, runtime, app, preset);
                        await dotnetRestore(ctx.dotnetBin!, restoreArgs, { cwd: ctx.repoRoot, env: dotnetEnv });
                    }

                    const startTime = performance.now();
                    await dotnetPublish(ctx.dotnetBin!, publishArgs, { cwd: ctx.repoRoot, env: dotnetEnv });
                    const compileTimeMs = Math.round(performance.now() - startTime);

                    await writeFile(
                        join(publishDir, 'compile-time.json'),
                        JSON.stringify({ compileTimeMs, app, runtime, preset }, null, 2) + '\n',
                    );

                    const integrity = await computeTreeDigest(publishDir, undefined, PUBLISH_TREE_DIGEST_OPTIONS);
                    info(`  ${app}/${preset}: ${integrity.fileCount} files, ${(integrity.totalBytes / 1024 / 1024).toFixed(1)} MB, ${compileTimeMs}ms`);

                    if (preset === Preset.R2RSplit && effectiveRuntime === R.CoreCLR) {
                        const fwDir = join(publishDir, 'wwwroot', '_framework');
                        const fwFiles = await readdir(fwDir);
                        const auxWasm = fwFiles.filter(f => /\.1(\.[a-z0-9]+)?\.wasm$/i.test(f));
                        if (auxWasm.length === 0) {
                            throw new Error(`Split R2R publish for ${app} did not stage any .1*.wasm auxiliary module in ${fwDir}`);
                        }
                        const eagerWasm = fwFiles.filter(f => /\.r2r(\.[a-z0-9]+)?\.wasm$/i.test(f) && !auxWasm.includes(f));
                        const describeWasm = async (names: string[]) => Promise.all(names.map(async name => {
                            const rawStat = await stat(join(fwDir, name));
                            let brText = '';
                            try {
                                const brStat = await stat(join(fwDir, `${name}.br`));
                                brText = ` (br ${(brStat.size / 1024 / 1024).toFixed(2)} MiB)`;
                            } catch { /* optional .br */ }
                            return `${name} ${(rawStat.size / 1024 / 1024).toFixed(2)} MiB${brText}`;
                        }));
                        info(`  ${app}/r2r-split eager R2R: ${(await describeWasm(eagerWasm)).join(', ') || 'per-assembly'}`);
                        info(`  ${app}/r2r-split late auxiliary R2R: ${(await describeWasm(auxWasm)).join(', ')}`);
                    }

                    let readyToRun: BuildManifestEntry['readyToRun'];
                    if (isCoreClrR2R(effectiveRuntime, preset)) {
                        if (!ctx.r2rSettings) throw new Error('Missing evaluated CoreCLR R2R settings');
                        readyToRun = await readyToRunMetadata(preset, nugetPackagesDir, ctx.repoRoot,
                            ctx.r2rSettings.composite, ctx.splitR2RProfile);
                    }
                    succeeded.push({ app: app as App, preset, runtime, compileTimeMs, integrity, publishDir,
                        environment: measurementEnvironment(),
                        ...(ctx.sdkInfo.runtimeSources ? { runtimeSources: ctx.sdkInfo.runtimeSources } : {}),
                        ...(readyToRun ? { readyToRun } : {}),
                        ...(preset === Preset.DevLoop ? { presetRevision: DEV_LOOP_REVISION } : {}) });
                } catch (e) {
                    err(`Build failed for ${app}/${preset}: ${e instanceof Error ? e.message : e}`);
                    const errorOutput = e instanceof ExecError
                        ? e.stdout + '\n' + e.stderr
                        : (e instanceof Error ? e.message : String(e));
                    failed.push({ target: `${app}/${preset}`, errorOutput });
                }
            }
        }
    }
}

// ── Stage entry point ────────────────────────────────────────────────────────

export async function run(ctx: BenchContext): Promise<BenchContext> {
    // Validate prerequisites
    if (!ctx.sdkInfo) throw new Error('build stage requires ctx.sdkInfo (run resolve-sdk first)');
    if (!ctx.sdkDir) throw new Error('build stage requires ctx.sdkDir (run resolve-sdk first)');
    if (!ctx.dotnetBin) throw new Error('build stage requires ctx.dotnetBin (run resolve-sdk first)');
    if (!ctx.buildLabel) throw new Error('build stage requires ctx.buildLabel (run resolve-sdk first)');

    const sdkInfoPath = join(ctx.sdkDir, 'sdk-info.json');

    // Apply optional host runtime BCL and SDK StaticWebAssets overlays onto the isolated CoreCLR SDK directory.
    if (ctx.runtimes.includes(R.CoreCLR)) {
        if (ctx.hostRuntimeOverlayDir) {
            const bundledPropsPath = join(ctx.sdkDir, 'sdk', ctx.sdkInfo.sdkVersion, 'Microsoft.NETCoreSdk.BundledVersions.props');
            const bundledProps = await readFile(bundledPropsPath, 'utf8');
            const bundledMatch = bundledProps.match(/<BundledNETCoreAppPackageVersion>([^<]+)<\/BundledNETCoreAppPackageVersion>/);
            if (!bundledMatch) {
                throw new Error(`Could not determine BundledNETCoreAppPackageVersion from ${bundledPropsPath}`);
            }
            const overlaidHost = await applyHostRuntimeOverlay(ctx.sdkDir, bundledMatch[1], ctx.hostRuntimeOverlayDir);
            info(`Applied host runtime overlay (${overlaidHost.join(', ')}) to shared framework ${bundledMatch[1]}`);
        }
        const switches = ctx.hostRuntimeSwitches ?? {};
        if (ctx.sdkOverlayDir || Object.keys(switches).length > 0) {
            const applied = await applySdkStaticWebAssetsOverlay(
                ctx.sdkDir,
                ctx.sdkInfo.sdkVersion,
                ctx.sdkOverlayDir,
                switches,
            );
            info(
                `Applied SDK StaticWebAssets overlay (${applied.overlaidFiles} file(s), ` +
                `${applied.updatedRuntimeConfigs.length} runtimeconfig file(s))`,
            );
        }
    }

    // Probe the actual imported pack once, using full R2R so older packs can restore too.
    if (ctx.presets.some(p => CORECLR_R2R_PRESETS.has(p))
        && ctx.runtimes.includes(R.CoreCLR)
        && !shouldSkipBuild(R.CoreCLR, App.EmptyBrowser, Preset.Aot, ctx)) {
        const probeContext = { ...ctx, buildLabel: `${ctx.buildLabel}-r2r-probe` };
        const probeDir = join(ctx.artifactsDir, 'obj', 'r2r-probe', ctx.buildLabel, ctx.apps.join('-'));
        await mkdir(probeDir, { recursive: true });
        const args = getRestoreArgs(probeContext, join(ctx.repoRoot, 'src', 'empty-browser'), R.CoreCLR, App.EmptyBrowser, Preset.Aot);
        const env = { NUGET_PACKAGES: join(ctx.artifactsDir, 'nuget-packages') };
        await dotnetRestore(ctx.dotnetBin, [...args, `-bl:${join(probeDir, 'restore.binlog')}`], { cwd: ctx.repoRoot, env });
        const project = join(probeDir, 'project.xml');
        try {
            await exec(ctx.dotnetBin, ['msbuild', ...args, `-preprocess:${project}`], { cwd: ctx.repoRoot, env });
            const composite = await exec(ctx.dotnetBin, ['msbuild', ...args, '-p:Configuration=Release', '-getProperty:PublishReadyToRunComposite'],
                { cwd: ctx.repoRoot, env, stdio: 'pipe' });
            ctx.r2rSettings = r2rSettings(await readFile(project, 'utf8'), composite.stdout);
        } finally {
            await rm(project, { force: true });
        }
        info(`Selected WebAssembly pack R2R settings: ${JSON.stringify(ctx.r2rSettings)}`);
    }

    // Partition presets
    const nonWorkloadPresets = ctx.presets.filter(p => NON_WORKLOAD_PRESETS.has(p));
    const workloadPresets = ctx.presets.filter(p => !NON_WORKLOAD_PRESETS.has(p));

    const sdkContexts = new Map<string, BenchContext>();
    for (const runtime of ctx.runtimes) {
        const selected = runtimeBuildContext(ctx, runtime);
        const existing = sdkContexts.get(selected.dotnetBin);
        if (existing) existing.runtimes.push(runtime);
        else sdkContexts.set(selected.dotnetBin, { ...selected, runtimes: [runtime] });
    }

    // Validate each SDK before installing its workload.
    banner('Validate wasm-tools workload is NOT installed');
    for (const sdk of sdkContexts.values()) {
        const wlOutput = await dotnetWorkloadList(sdk.dotnetBin);
        if (isWorkloadInstalled(wlOutput)) {
            if (ctx.isCI) {
                throw new Error(
                    'wasm-tools workload is already installed before non-workload builds. '
                    + 'The SDK should not have a workload pre-installed.\n'
                    + `dotnet workload list output:\n${wlOutput}`,
                );
            }
            info('wasm-tools is already installed (cached SDK). Non-workload results may differ from CI.');
        } else {
            info(`SDK ${sdk.sdkInfo.sdkVersion}: wasm-tools is not installed`);
        }
    }

    const succeeded: BuildManifestEntry[] = [];
    const failed: BuildFailure[] = [];

    // Phase A: Non-workload presets (before wasm-tools install)
    if (nonWorkloadPresets.length > 0) {
        banner('Build non-workload presets');
        await buildPhase(ctx, nonWorkloadPresets, succeeded, failed);
    }

    // Phase: Install workload (only if a requested workload-preset build actually needs it).
    // CoreCLR aot is ReadyToRun (WasmBuildNative=false) and does not need the wasm-tools workload,
    // except for native-component apps (uno-gallery, semi-avalonia) whose R2R build still relinks.
    if (workloadPresets.length > 0) {
        for (const sdk of sdkContexts.values()) {
            const workloadNeeded = workloadPresets.some(p =>
                sdk.runtimes.some(r => sdk.apps.some(a => !shouldSkipBuild(r, a, p, sdk) && presetNeedsWorkload(r, p, a))));
            if (!workloadNeeded) continue;
            banner(`Install wasm-tools for SDK ${sdk.sdkInfo.sdkVersion}`);
            await dotnetWorkloadInstall(sdk.dotnetBin, 'wasm-tools', { cwd: ctx.repoRoot });

            const verifyOutput = await dotnetWorkloadList(sdk.dotnetBin);
            const workloadVersion = parseWorkloadVersion(verifyOutput);
            if (!workloadVersion) {
                throw new Error(
                    'wasm-tools workload was not found after install.\n'
                    + `dotnet workload list output:\n${verifyOutput}`,
                );
            }
            info(`wasm-tools workload installed: ${workloadVersion}`);

            // A source-built CoreCLR runtime pack must be linked by the workload targets from the same source
            // (native relink link inputs change with the runtime), so replace the installed workload SDK pack.
            const workloadPackNupkg = ctx.runtimePackagesDir && sdk.runtimes.includes(R.CoreCLR)
                ? await findNupkg(ctx.runtimePackagesDir, `${WASM_WORKLOAD_SDK_PACK_ID}.`)
                : null;
            if (workloadPackNupkg && sdk.runtimes.includes(R.Mono)) {
                info(`Not overlaying ${basename(workloadPackNupkg)}: SDK ${sdk.sdkInfo.sdkVersion} also builds Mono`);
            } else if (workloadPackNupkg) {
                const versions = await overlayWorkloadPack(dirname(sdk.dotnetBin), WASM_WORKLOAD_SDK_PACK_ID, workloadPackNupkg);
                info(`Overlaid ${WASM_WORKLOAD_SDK_PACK_ID} ${versions.join(', ')} with ${basename(workloadPackNupkg)}`);
            }

            sdk.sdkInfo.workloadVersion = workloadVersion;
            if (ctx.sdkInfo.runtimeSources) {
                for (const runtime of sdk.runtimes) {
                    if (runtime !== R.Mono && runtime !== R.CoreCLR) continue;
                    const source = ctx.sdkInfo.runtimeSources[runtime];
                    if (source) ctx.sdkInfo.runtimeSources[runtime] = recordRuntimeSdk(source, sdk.sdkInfo);
                }
            } else {
                ctx.sdkInfo.workloadVersion = workloadVersion;
            }
        }

        // Phase B: Workload presets (native-free CoreCLR R2R builds here too, without the workload)
        banner('Build workload presets');
        await buildPhase(ctx, workloadPresets, succeeded, failed);
    }

    // Generate run ID and write manifest. BENCH_RUN_ID keeps the results path identical
    // across per-app build shards so their partial manifests merge under one run.
    const runId = process.env['BENCH_RUN_ID'] || new Date().toISOString().replace(/:/g, '-').replace(/\.\d+Z$/, 'Z');
    const resultsDir = getBuildResultsDir(ctx);
    await mkdir(resultsDir, { recursive: true });
    await writeBuildShardReport(ctx, succeeded, failed);

    if (succeeded.length === 0 && failed.length > 0) {
        throw new Error('All builds failed — nothing to measure');
    }
    if (failed.length > 0) {
        info(`${succeeded.length} builds succeeded, ${failed.length} failed`);
        throw new Error(`Build failed for: ${failed.map(f => f.target).join(', ')}`);
    }
    info(succeeded.length > 0 ? `${succeeded.length} builds succeeded` : 'All requested builds were skipped — nothing to measure');

    await writeFile(
        join(resultsDir, 'build-manifest.json'),
        JSON.stringify(succeeded, null, 2) + '\n',
    );

    ctx.sdkInfo = sdkInfoForRuntime(ctx.sdkInfo, R.CoreCLR);
    const sdkInfoContent = JSON.stringify(ctx.sdkInfo, null, 2) + '\n';
    await writeFile(sdkInfoPath, sdkInfoContent);
    await writeFile(join(resultsDir, 'sdk-info.json'), sdkInfoContent);
    await writeFile(join(ctx.artifactsDir, 'results', '.run-id'), runId);

    info(`Build manifest written to ${resultsDir}`);

    return { ...ctx, buildManifest: succeeded, runId, resultsDir };
}
