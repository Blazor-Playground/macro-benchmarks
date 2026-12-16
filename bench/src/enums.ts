// ── Dimension Enums ──────────────────────────────────────────────────────────

import { BenchContext } from "./context.js";
import { compareVersions } from "./lib/version-utils.js";

export enum Runtime {
    Mono = 'mono',
    CoreCLR = 'coreclr',
    NativeAOTLLVM = 'naotllvm',
}

export enum Preset {
    DevLoop = 'dev-loop',
    DefaultPublish = 'default-publish',
    NoWorkload = 'no-workload',
    Aot = 'aot',
    R2RPgo = 'r2r-pgo',
    R2RSplit = 'r2r-split',
    NativeRelink = 'native-relink',
}

export enum Engine {
    Chrome = 'chrome',
    Firefox = 'firefox',
    V8 = 'v8',
    Node = 'node',
}

export enum Profile {
    Desktop = 'desktop',
    Mobile = 'mobile',
}

export enum App {
    EmptyBrowser = 'empty-browser',
    EmptyBlazor = 'empty-blazor',
    BlazorPerf = 'blazor-perf',
    BlazingPizza = 'blazing-pizza',
    HavitBootstrap = 'havit-bootstrap',
    MicroBenchmarks = 'micro-benchmarks',
    BenchViewer = 'bench-viewer',
    UnoGallery = 'uno-gallery',
    MudBlazor = 'mud-blazor',
    SemiAvalonia = 'semi-avalonia',
    IgniteUILight = 'igniteui-light',
    RadzenBlazor = 'radzen-blazor',
    TelerikBlazor = 'telerik-blazor',
    DevExpressBlazor = 'devexpress-blazor',
    AvaloniaBench = 'avalonia-bench',
}

export function getDefaultApps(): App[] {
    return [
        App.EmptyBrowser,
        App.MicroBenchmarks,
        App.EmptyBlazor,
        App.BlazingPizza,
        App.HavitBootstrap,
        App.MudBlazor,
        App.SemiAvalonia,
        App.AvaloniaBench,
        App.UnoGallery,
        App.IgniteUILight,
        App.RadzenBlazor,
        App.TelerikBlazor,
        App.DevExpressBlazor,
        App.BlazorPerf,
    ];
}

export enum Stage {
    CheckOutTracking = 'check-out-tracking',
    DockerImage = 'docker-image',
    EnumerateCommits = 'enumerate-commits',
    EnumerateDailyPacks = 'enumerate-daily-packs',
    EnumerateReleasePacks = 'enumerate-release-packs',
    UpdateCache = 'update-cache',
    ResolveSdk = 'resolve-sdk',
    DownloadSdk = 'download-sdk',
    BuildRuntime = 'build-runtime',
    BuildSdk = 'build-sdk',
    BuildAspNetCore = 'build-aspnetcore',
    Build = 'build',
    CollectBuilds = 'collect-builds',
    DeployLatestApp = 'deploy-latest-app',
    Measure = 'measure',
    MeasureDevLoop = 'measure-dev-loop',
    TransformDebugViews = 'transform-debug-views',
    PublishDebugViews = 'publish-debug-views',
    BundleExperiment = 'bundle-experiment',
    PublishExperiment = 'publish-experiment',
    TransformViews = 'transform-views',
    UpdateViews = 'update-views',
    Schedule = 'schedule',
}

export enum MetricKey {
    DebugFirstRun = 'debug-first-run-to-first-render',
    DebugIncrementalRun = 'debug-incremental-run-to-first-render',
    DebugHotReload = 'debug-hot-reload-edit-to-render',
    DebugRebuild = 'debug-rebuild-edit-to-render',
    DebugIncrementalBuild = 'debug-incremental-build',
    CompileTime = 'compile-time',
    DiskSizeNative = 'disk-size-native',
    DiskSizeAssemblies = 'disk-size-assemblies',
    DownloadSizeCold = 'download-size-cold',
    DownloadSizeWarm = 'download-size-warm',
    DownloadSizeEagerCold = 'download-size-eager-cold',
    DownloadSizeEagerWarm = 'download-size-eager-warm',
    ServerRequestsCold = 'server-requests-cold',
    ServerRequestsWarm = 'server-requests-warm',
    TimeToFirstRenderCold = 'time-to-first-render-cold',
    TimeToFirstRenderWarm = 'time-to-first-render-warm',
    TimeToContentReadyCold = 'time-to-content-ready-cold',
    TimeToContentReadyWarm = 'time-to-content-ready-warm',
    TimeToRuntimeInitializedCold = 'time-to-runtime-initialized-cold',
    TimeToRuntimeInitializedWarm = 'time-to-runtime-initialized-warm',
    TimeToRuntimeReadyCold = 'time-to-runtime-ready-cold',
    TimeToRuntimeReadyWarm = 'time-to-runtime-ready-warm',
    FirstInteractionCold = 'first-interaction-cold',
    FirstInteractionWarm = 'first-interaction-warm',
    TimeToReachManagedWarm = 'time-to-reach-managed-warm',
    TimeToReachManagedCold = 'time-to-reach-managed-cold',
    TimeToCreateDotnetWarm = 'time-to-create-dotnet-warm',
    TimeToCreateDotnetCold = 'time-to-create-dotnet-cold',
    TimeToExitWarm = 'time-to-exit-warm',
    TimeToExitCold = 'time-to-exit-cold',
    WasmMemorySize = 'wasm-memory-size',
    MemoryPeak = 'memory-peak',
    PizzaWalkthrough = 'pizza-walkthrough',
    HavitWalkthrough = 'havit-walkthrough',
    MudWalkthrough = 'mud-walkthrough',
    IgniteUIWalkthrough = 'igniteui-walkthrough',
    RadzenWalkthrough = 'radzen-walkthrough',
    TelerikWalkthrough = 'telerik-walkthrough',
    DevExpressWalkthrough = 'devexpress-walkthrough',
    UnoWalkthrough = 'uno-walkthrough',
    SemiWalkthrough = 'semi-walkthrough',
    BlazorJsToCsNumber = 'blazor-js-to-cs-number',
    BlazorJsToCsString = 'blazor-js-to-cs-string',
    BlazorJsToCsJson = 'blazor-js-to-cs-json',
    BlazorCsToJsNumber = 'blazor-cs-to-js-number',
    BlazorCsToJsString = 'blazor-cs-to-js-string',
    BlazorCsToJsJson = 'blazor-cs-to-js-json',
    BlazorCounterHeavyWasm = 'blazor-counter-heavy-wasm',
    BlazorCounterHeavyServer = 'blazor-counter-heavy-server',
    BlazorParamsCountWasm = 'blazor-params-count-wasm',
    BlazorParamsCountServer = 'blazor-params-count-server',
    BlazorTooManyComponentsWasm = 'blazor-too-many-components-wasm',
    BlazorTooManyComponentsServer = 'blazor-too-many-components-server',
    BlazorParamsCountSsr = 'blazor-params-count-ssr',
    BlazorTooManyComponentsSsr = 'blazor-too-many-components-ssr',
    BlazorParamsCountSsrStress = 'blazor-params-count-ssr-stress',
    BlazorTooManyComponentsSsrStress = 'blazor-too-many-components-ssr-stress',
    BlazorParamsCountHtmlRenderer = 'blazor-params-count-htmlrenderer',
    BlazorTooManyComponentsHtmlRenderer = 'blazor-too-many-components-htmlrenderer',
    BlazorParamsCountHtmlRendererStress = 'blazor-params-count-htmlrenderer-stress',
    BlazorTooManyComponentsHtmlRendererStress = 'blazor-too-many-components-htmlrenderer-stress',
    BlazorParamsCountServerStress = 'blazor-params-count-server-stress',
    BlazorTooManyComponentsServerStress = 'blazor-too-many-components-server-stress',
    JsInteropOps = 'js-interop-ops',
    JsonParseOps = 'json-parse-ops',
    ExceptionOps = 'exception-ops',
    AvaloniaVirtualizedScrollOps = 'avalonia-virtualized-scroll-ops',
    AvaloniaControlTemplatesOps = 'avalonia-control-templates-ops',
    AvaloniaTextLayoutOps = 'avalonia-text-layout-ops',
    AvaloniaSkiaDrawingOps = 'avalonia-skia-drawing-ops',
    AvaloniaFpsLayoutResize = 'avalonia-fps-layout-resize',
    AvaloniaFpsRenderTransforms = 'avalonia-fps-render-transforms',
    AvaloniaPropertySetGetOps = 'avalonia-property-set-get-ops',
    AvaloniaPropertyInheritanceOps = 'avalonia-property-inheritance-ops',
    AvaloniaStylesClassToggleOps = 'avalonia-styles-class-toggle-ops',
    AvaloniaStylesAttachOps = 'avalonia-styles-attach-ops',
    AvaloniaHitTestOps = 'avalonia-hit-test-ops',
    AvaloniaDispatcherPostOps = 'avalonia-dispatcher-post-ops',
}

// ── App Routing Configuration ────────────────────────────────────────────────

export interface AppConfig {
    /** Only runs in browser engines (chrome, firefox) — no CLI engines */
    browserOnly: boolean;
    /** Uses measure-internal instead of measure-external */
    internal: boolean;
    /** Only runs with Mono runtime (no CoreCLR support) */
    monoOnly: boolean;
    /** Reports initial content and paint-opportunity milestones in browser runs. */
    initialRender?: boolean;
    /**
     * App hosts its own ASP.NET Core Kestrel server instead of being served as a static site.
     * Effects:
     *  - build: skips `--no-restore` (the Blazor SDK strips the WASM client's RID only during
     *    publish, so restore must happen as part of publish) and builds `--self-contained` so the
     *    measure container can run the server without an installed SDK.
     *  - measure: starts a real Kestrel process (and restarts it between self-nav walkthroughs)
     *    instead of the static file server.
     *  - deploy: cannot be deployed as a static site.
     * Note: the Kestrel host always runs on CoreCLR regardless of the WASM client runtime; see
     * `clientRuntimeFor`.
     */
    kestrelHosted?: boolean;
    /** Published output contains commercially licensed binaries, so it is never deployed publicly. */
    licenseRestricted?: boolean;
    /** Relative path from src/<app>/ to the .csproj file (default: auto-detect in directory) */
    projectPath?: string;
}

export const APP_CONFIG: Record<App, AppConfig> = {
    [App.EmptyBrowser]: { browserOnly: false, internal: false, monoOnly: false },
    [App.MicroBenchmarks]: { browserOnly: false, internal: true, monoOnly: false },
    [App.EmptyBlazor]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
    [App.BlazorPerf]: { browserOnly: true, internal: false, monoOnly: false, kestrelHosted: true, projectPath: 'BlazorPerf/BlazorPerf.csproj' },
    [App.BlazingPizza]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
    [App.HavitBootstrap]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
    [App.MudBlazor]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
    [App.IgniteUILight]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
    [App.RadzenBlazor]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
    [App.TelerikBlazor]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true, licenseRestricted: true },
    [App.DevExpressBlazor]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true, licenseRestricted: true },

    [App.BenchViewer]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
    // Uno's WASM bootstrap isn't CoreCLR-compatible.
    [App.UnoGallery]: { browserOnly: true, internal: false, monoOnly: true, initialRender: true },
    // semi-avalonia gains CoreCLR from .NET 12 (gated in shouldSkipBuild).
    [App.SemiAvalonia]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
    // avalonia-bench: minimal Avalonia.Browser app for startup + Avalonia scenario benchmarks.
    [App.AvaloniaBench]: { browserOnly: true, internal: false, monoOnly: false, initialRender: true },
};

// ── Preset Constraints ───────────────────────────────────────────────────────

/** Presets that work without wasm-tools workload */
export const NON_WORKLOAD_PRESETS = new Set<Preset>([
    Preset.DevLoop,
    Preset.DefaultPublish,
    Preset.NoWorkload,
]);

/** Apps that use Blazor (DOM-dependent, no CLI engine support). */
export const BLAZOR_APPS = new Set<App>([App.EmptyBlazor, App.BlazorPerf, App.BlazingPizza, App.HavitBootstrap, App.BenchViewer, App.MudBlazor, App.IgniteUILight, App.RadzenBlazor, App.TelerikBlazor, App.DevExpressBlazor, App.BlazorPerf]);
export const CORECLR_R2R_PRESETS = new Set<Preset>([
    Preset.Aot, Preset.R2RPgo, Preset.R2RSplit,
]);
export const PGO_PRESETS = new Set<Preset>([Preset.R2RPgo]);
export const PROFILE_R2R_PRESETS = new Set<Preset>([Preset.R2RPgo, Preset.R2RSplit]);
export const OPT_IN_PRESETS = new Set<Preset>([Preset.R2RSplit]);
export const BLAZOR_REDUCED_PRESETS = new Set<Preset>([
    Preset.DevLoop,
    Preset.DefaultPublish,
    Preset.NoWorkload,
    ...CORECLR_R2R_PRESETS,
]);

export const NON_BLAZOR_APPS = new Set<App>([App.UnoGallery, App.SemiAvalonia, App.AvaloniaBench]);

/** Avalonia apps: Skia/HarfBuzz native assets make native relink mandatory. */
export const AVALONIA_APPS = new Set<App>([App.SemiAvalonia, App.AvaloniaBench]);
export const NON_BLAZOR_REDUCED_PRESETS = new Set<Preset>([Preset.NativeRelink, ...CORECLR_R2R_PRESETS]);

/**
 * Apps with native WASM components that must be relinked even for CoreCLR R2R (aot). For these apps
 * the `aot` preset needs `WasmBuildNative=true` and therefore the wasm-tools workload, unlike other
 * apps whose CoreCLR R2R build is native-free (WasmBuildNative=false) and workload-free.
 */
export const NATIVE_COMPONENT_APPS = new Set<App>([App.UnoGallery, App.SemiAvalonia, App.AvaloniaBench]);


export function deploymentRuntimeFor(app: App, sdkMajor: number): Runtime {
    if (app === App.BenchViewer || (sdkMajor >= 12 && !APP_CONFIG[app].monoOnly)) {
        return Runtime.CoreCLR;
    }
    return Runtime.Mono;
}

export function shouldSkipDeployment(runtime: Runtime, app: App, preset: Preset, ctx: BenchContext): string | null {
    const build = shouldSkipBuild(runtime, app, preset, ctx);
    if (build) {
        return build;
    }
    if (APP_CONFIG[app].kestrelHosted) {
        return `Kestrel-hosted app '${app}' cannot be deployed as static site`;
    }
    if (APP_CONFIG[app].licenseRestricted) {
        return `App '${app}' contains commercially licensed binaries and is not deployed publicly`;
    }
    const deploymentRuntime = deploymentRuntimeFor(app, ctx.sdkInfo.major);
    if (runtime !== deploymentRuntime) {
        return `App '${app}' deploys only with '${deploymentRuntime}'`;
    }
    if (BLAZOR_APPS.has(app) && preset !== Preset.NoWorkload) {
        return `Blazor app '${app}' deploy with no-workload preset only`;
    }
    if (NON_BLAZOR_APPS.has(app) && preset !== Preset.NativeRelink) {
        return `Non-Blazor app '${app}' deploy with native-relink preset only`;
    }

    return null;
}

/**
 * Returns a reason string if the app+preset combination should be skipped,
 * or null if the combination is valid.
 */
export function shouldSkipMeasurement(runtime: Runtime, app: App, preset: Preset, ctx: BenchContext): string | null {
    const build = shouldSkipBuild(runtime, app, preset, ctx);
    if (build) {
        return build;
    }

    return null;
}

/**
 * Returns a reason string if the app+preset combination should be skipped,
 * or null if the combination is valid.
 */
export function shouldSkipBuild(runtime: Runtime, app: App, preset: Preset, ctx: BenchContext): string | null {
    if (runtime === Runtime.Mono && ctx.sdkInfo.monoRuntimePackAvailable === false
        && !ctx.runtimeBuildRequired && !ctx.runtimePackDirs?.[Runtime.Mono]) {
        return `Mono runtime pack ${ctx.sdkInfo.runtimePackVersion} is not published`;
    }
    // blazor-perf hosts a CoreCLR Kestrel server, so its server-side metrics ALWAYS run on
    // CoreCLR — a CoreCLR build must exist even when CoreCLR WASM is unavailable. In that case the
    // WASM *client* of that build falls back to Mono via clientRuntimeFor() (see build.ts); the
    // manifest entry keeps runtime=CoreCLR so server metrics attribute correctly. Every other app
    // genuinely needs CoreCLR WASM, so it is skipped when unavailable.
    if ((app === App.SemiAvalonia || app === App.UnoGallery) && ctx.sdkInfo.major == 11) {
        return `Needs native parts recompiled for new LLVM https://github.com/unoplatform/uno/issues/23626`;
    }

    // Uno.Gallery only runs on Mono: its WASM bootstrap calls dotnet.js APIs (withRuntimeOptions)
    // the CoreCLR runtime doesn't provide, so it builds but fails to start on CoreCLR.
    if (app === App.UnoGallery && runtime !== Runtime.Mono) {
        return `Uno.Gallery is Mono-only (WASM bootstrap not supported on CoreCLR)`;
    }
    // Avalonia apps were Mono-only only because CoreCLR wasm had no native relink before .NET 12;
    // from .NET 12 they also build and run on CoreCLR. They never support NativeAOT-LLVM.
    if (AVALONIA_APPS.has(app) && runtime !== Runtime.Mono
        && !(runtime === Runtime.CoreCLR && ctx.sdkInfo.major >= 12)) {
        return `Avalonia app '${app}' is Mono-only before .NET 12 (CoreCLR wasm native relink starts in .NET 12)`;
    }
    if (runtime === Runtime.CoreCLR && !coreclrWasmAvailable(ctx.sdkInfo) && app !== App.BlazorPerf) {
        if (ctx.sdkInfo.major < 11) {
            return `CoreCLR runtime does not build with SDK versions below 11.0.0`;
        }
        return `CoreCLR runtime does not build with SDK versions below 11 preview.4`;
    }
    if (runtime === Runtime.NativeAOTLLVM && ctx.sdkInfo.major < 11) {
        return `NativeAOTLLVM runtime does not build with SDK versions below 11.0.0`;
    }
    if (runtime === Runtime.NativeAOTLLVM && preset !== Preset.Aot) {
        return `NativeAOTLLVM runtime does not build with preset '${preset}'`;
    }
    if (CORECLR_R2R_PRESETS.has(preset) && preset !== Preset.Aot && runtime !== Runtime.CoreCLR) {
        return `Preset '${preset}' requires CoreCLR`;
    }
    if (runtime === Runtime.CoreCLR && CORECLR_R2R_PRESETS.has(preset) && !coreclrR2RAvailable(ctx)) {
        return `CoreCLR ReadyToRun (preset 'aot') requires SDK ${CORECLR_R2R_MIN_SDK} or later (dotnet/runtime#133378), or a from-source runtime (--runtime-pr / --runtime-commit)`;
    }
    if (PGO_PRESETS.has(preset) && ctx.r2rSettings?.pgo === false) {
        return `Selected WebAssembly pack does not support profile-guided partial R2R (dotnet/runtime#134356)`;
    }
    if (preset === Preset.R2RSplit && ctx.r2rSettings?.auxiliary === false) {
        return `Selected WebAssembly pack does not support ReadyToRun auxiliary modules (dotnet/runtime#138163)`;
    }
    // CoreCLR native-relink generates P/Invoke portable call helpers with a crossgen2 that knows
    // the browser-wasm ABI (dotnet/runtime#133413), first available in .NET 12. Until that flows
    // into the SDK, the repo's Directory.Build.targets acquires the host crossgen2 pack, so a
    // from-source runtime is not required.
    if (runtime === Runtime.CoreCLR && preset === Preset.NativeRelink && ctx.sdkInfo.major < 12) {
        return `CoreCLR native-relink requires .NET 12 or later (crossgen2 via SDK, dotnet/runtime#133413)`;
    }
    if (BLAZOR_APPS.has(app) && !BLAZOR_REDUCED_PRESETS.has(preset)) {
        return `Blazor app '${app}' with '${preset}' is in reduced matrix `;
    }
    if (NON_BLAZOR_APPS.has(app) && !NON_BLAZOR_REDUCED_PRESETS.has(preset)) {
        return `Non-Blazor app '${app}' with '${preset}' is in reduced matrix `;
    }
    if (app === App.UnoGallery && ctx.sdkInfo.major < 9) {
        return `UnoGallery app '${app}' does not build with SDK versions below 9.0.0`;
    }
    if (app === App.UnoGallery && preset === Preset.Aot) {
        return `UnoGallery app '${app}' does not build AOT`;
    }
    if (app === App.MudBlazor && ctx.sdkInfo.major < 9) {
        return `MudBlazor app '${app}' does not build with SDK versions below 9.0.0`;
    }
    if (app === App.RadzenBlazor && ctx.sdkInfo.major < 9) {
        return `Radzen Blazor app '${app}' does not build with SDK versions below 9.0.0`;
    }
    if (app === App.TelerikBlazor && ctx.sdkInfo.major < 10) {
        return `Telerik Blazor app '${app}' does not build with SDK versions below 10.0.0`;
    }
    if (app === App.DevExpressBlazor && ctx.sdkInfo.major < 10) {
        return `DevExpress Blazor app '${app}' does not build with SDK versions below 10.0.0`;
    }
    if (AVALONIA_APPS.has(app) && ctx.sdkInfo.major < 10) {
        return `Avalonia app '${app}' does not build with SDK versions below 10.0.0`;
    }
    if (app === App.IgniteUILight && ctx.sdkInfo.major < 8) {
        return `Ignite UI Light app '${app}' does not build with SDK versions below 8.0.0`;
    }
    return null;
}

// ── Preset → MSBuild Mapping ─────────────────────────────────────────────────

/** Maps CLI preset to MSBuild BenchmarkPreset property value */
export const PRESET_MAP: Record<Preset, string> = {
    [Preset.DevLoop]: 'DevLoop',
    [Preset.DefaultPublish]: 'DefaultPublish',
    [Preset.NoWorkload]: 'NoWorkload',
    [Preset.Aot]: 'Aot',
    [Preset.R2RPgo]: 'R2RPgo',
    [Preset.R2RSplit]: 'R2RSplit',
    [Preset.NativeRelink]: 'NativeRelink',
};

/** Maps CLI presets that override the SDK-selected MSBuild Configuration. */
export const PRESET_CONFIG: Record<Preset, string | undefined> = {
    [Preset.DevLoop]: 'Debug',
    [Preset.DefaultPublish]: undefined,
    [Preset.NoWorkload]: 'Release',
    [Preset.Aot]: 'Release',
    [Preset.R2RPgo]: 'Release',
    [Preset.R2RSplit]: 'Release',
    [Preset.NativeRelink]: 'Release',
};

// ── Engine / Profile Constraints ─────────────────────────────────────────────

export const BROWSER_ENGINES = new Set<Engine>([Engine.Chrome, Engine.Firefox]);
export const CLI_ENGINES = new Set<Engine>([Engine.V8, Engine.Node]);

/** Mobile profile requires CDP → Chrome only */
export function profileRequiresCDP(profile: Profile): boolean {
    return profile === Profile.Mobile;
}

// ── Enum Value Lists (for parsing / validation) ─────────────────────────────

export const ALL_RUNTIMES = Object.values(Runtime);
export const ALL_PRESETS = Object.values(Preset);
export const DEFAULT_PRESETS = ALL_PRESETS.filter(preset => !OPT_IN_PRESETS.has(preset));
export const ALL_ENGINES = Object.values(Engine);
export const ALL_PROFILES = Object.values(Profile);
export const ALL_APPS = Object.values(App);
export const ALL_STAGES = Object.values(Stage);
export const ALL_METRIC_KEYS = Object.values(MetricKey);

// ── Enum Parsing Helpers ─────────────────────────────────────────────────────

function parseEnum<T extends string>(value: string, allValues: T[], enumName: string): T {
    if ((allValues as string[]).includes(value)) return value as T;
    throw new Error(`Invalid ${enumName}: '${value}'. Valid values: ${allValues.join(', ')}`);
}

export function parseRuntime(value: string): Runtime {
    return parseEnum(value, ALL_RUNTIMES, 'runtime');
}

export function parsePreset(value: string): Preset {
    return parseEnum(value, ALL_PRESETS, 'preset');
}

export function parseEngine(value: string): Engine {
    return parseEnum(value, ALL_ENGINES, 'engine');
}

export function parseProfile(value: string): Profile {
    return parseEnum(value, ALL_PROFILES, 'profile');
}

export function parseApp(value: string): App {
    return parseEnum(value, ALL_APPS, 'app');
}

export function parseStage(value: string): Stage {
    return parseEnum(value, ALL_STAGES, 'stage');
}

export function getRuntimesForApp(app: App, filter?: Runtime[]): Runtime[] {
    const config = APP_CONFIG[app];
    const available = config.monoOnly ? [Runtime.Mono] : [...ALL_RUNTIMES];
    return filter ? available.filter(r => filter.includes(r)) : available;
}

/**
 * Whether a usable CoreCLR WASM runtime exists for the given SDK.
 *
 * CoreCLR WASM did not exist before .NET 11, and net11 preview.3 shipped a broken one (fixed in
 * preview.4). Everywhere we decide whether the CoreCLR WASM *client* can run, this is the gate.
 */
export function coreclrWasmAvailable(sdkInfo: { major: number; isPrerelease: boolean; sdkVersion: string }): boolean {
    if (sdkInfo.major < 11) return false;
    if (sdkInfo.major === 11 && sdkInfo.isPrerelease && sdkInfo.sdkVersion.includes('preview.3')) return false;
    return true;
}

/** First stock SDK whose WebAssembly.Pack carries the CoreCLR browser-wasm R2R targets (dotnet/runtime#133378). */
export const CORECLR_R2R_MIN_SDK = '12.0.100-alpha.1.26467.103';

/**
 * Whether CoreCLR ReadyToRun (the `aot` preset for CoreCLR) is available.
 *
 * R2R for browser-wasm ships in the stock SDK's WebAssembly.Pack from CORECLR_R2R_MIN_SDK onward
 * (dotnet/runtime#133378). Older SDKs only support it when the runtime is built from source
 * (--runtime-pr / --runtime-commit), which injects the pack and a wasm-capable crossgen2.
 */
export function coreclrR2RAvailable(ctx: { runtimeBuildRequired: boolean; sdkInfo: { sdkVersion: string } }): boolean {
    if (ctx.runtimeBuildRequired) return true;
    return compareVersions(ctx.sdkInfo.sdkVersion, CORECLR_R2R_MIN_SDK) >= 0;
}

/**
 * The WASM client runtime actually compiled for a requested runtime + SDK.
 *
 * blazor-perf's Kestrel host is ALWAYS CoreCLR (it produces the server-side metrics), but the
 * WASM *client* has no usable CoreCLR flavor when `coreclrWasmAvailable` is false (pre-.NET 11 and
 * net11 preview.3), so a requested CoreCLR client falls back to Mono there. The build manifest
 * entry still keeps runtime=CoreCLR so server-side metrics are attributed to the coreclr bucket.
 * For every other app/runtime/SDK the requested runtime is used unchanged.
 */
export function clientRuntimeFor(app: App, requested: Runtime, sdkInfo: { major: number; isPrerelease: boolean; sdkVersion: string }): Runtime {
    if (app === App.BlazorPerf && requested === Runtime.CoreCLR && !coreclrWasmAvailable(sdkInfo)) {
        return Runtime.Mono;
    }
    return requested;
}

/** Get valid engines for an app, optionally filtered */
export function getEnginesForApp(app: App, filter?: Engine[]): Engine[] {
    const config = APP_CONFIG[app];
    const available = config.browserOnly
        ? ALL_ENGINES.filter(e => BROWSER_ENGINES.has(e))
        : [...ALL_ENGINES];
    return filter ? available.filter(e => filter.includes(e)) : available;
}

/** Get valid profiles for an engine, optionally filtered */
export function getProfilesForEngine(engine: Engine, filter?: Profile[]): Profile[] {
    const available = BROWSER_ENGINES.has(engine)
        ? (engine === Engine.Chrome ? [...ALL_PROFILES] : [Profile.Desktop])
        : [Profile.Desktop];
    return filter ? available.filter(p => filter.includes(p)) : available;
}
