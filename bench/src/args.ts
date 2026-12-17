import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import {
    Runtime, Preset, Engine, Profile, App, Stage,
    ALL_RUNTIMES, ALL_PRESETS, DEFAULT_PRESETS, ALL_ENGINES, ALL_PROFILES, ALL_APPS, ALL_STAGES, getDefaultApps,
    parseRuntime, parsePreset, parseEngine, parseProfile, parseApp, parseStage,
} from './enums.js';
import { type BenchContext, loadContext } from './context.js';
import { DEBUG_APPS } from './lib/debug-apps.js';
import { parseHostRuntimeSwitches, validateExperimentId } from './lib/experiment-sources.js';

// ── Help Text ────────────────────────────────────────────────────────────────

const HELP = `
bench — .NET Browser WASM Benchmark CLI

Usage: bench [options]

Pipeline control:
  --stages <list>          Comma-separated stage names (default: resolve-sdk,download-sdk,build,measure,transform-views)
                           Valid: ${ALL_STAGES.join(', ')}
  --context <path>         Load/save BenchContext from JSON file (cross-container handoff)
  --dry-run                Minimal run: empty-browser + dev-loop + chrome only

SDK & Runtime:
  --sdk-channel <ch>       SDK channel (default: 12.0)
  --sdk-version <ver>      Exact SDK version (overrides channel)
  --runtime <rt>           Runtime flavor: mono, coreclr, naotllvm (default: mono)
  --runtime-pack <ver>     Specific runtime pack version
  --runtime-commit <hash>  Specific dotnet/runtime commit hash (builds from source if not in catalog)
  --runtime-repo <repo>    GitHub repo for runtime fork (default: dotnet/runtime)
  --runtime-pr <number>    dotnet/runtime PR number — auto-resolves fork repo and head commit
  --split-r2r-profile <path>  Local .mibc override for experimental CoreCLR r2r-split builds

ASP.NET Core:
  --aspnetcore-commit <hash>  Specific dotnet/aspnetcore commit hash (builds from source)
  --aspnetcore-pr <number>    dotnet/aspnetcore PR number — auto-resolves fork repo and head commit
  --aspnetcore-repo <repo>    GitHub repo for aspnetcore fork (default: dotnet/aspnetcore)

Filters (comma-separated, restrict what gets built/measured):
  --app <list>             App filter (default: enabled suite)
                           Valid: ${ALL_APPS.join(', ')}
  --preset <list>          Preset filter (default: all; dry-run: dev-loop)
                           Valid: ${ALL_PRESETS.join(', ')}
  --engine <list>          Engine filter (default: all; dry-run: chrome)
                           Valid: ${ALL_ENGINES.join(', ')}
  --profile <list>         Profile filter (default: all)
                           Valid: ${ALL_PROFILES.join(', ')}

Measurement:
  --retries <n>            Max retries on timeout (default: 0)
  --timeout <ms>           Per-measurement timeout (default: 300000)
  --warm-runs <n>          Warm reload iterations (also drives walkthrough runs = warm-runs×4) (default: 5)
  --cold-runs <n>          Cold load iterations (fresh browser each) (default: 10)
  --walkthrough-runs <n>   Walkthrough iterations per node (0 = auto = warm-runs×4) (default: 0)
  --replica <id>           Replica id for multi-node sharding (tags result files; empty = single node)
  --deadline-minutes <n>   Time budget for measure stage (default: 0 = no limit)
  --no-headless            Launch browsers in headed mode

Clean Debug (measure-dev-loop; no publish, installs or tracking updates):
  --debug-dotnet <path>    Installed dotnet executable (default: context SDK or dotnet on PATH)
  --debug-runs <n>         Predetermined trials per scenario/runtime (default: 5; fewer = smoke only)
  --debug-scenarios <list> first-run,incremental-run,rebuild,hot-reload,walkthrough (default: all)
  --debug-browser-channel <name> Installed browser channel (default: bundled Playwright Chromium)
  --debug-views-dir <path> Local transform-debug-views output (default: artifacts/debug-views)
                           Clean dev-loop defaults: ${DEBUG_APPS.join(',')}; mono,coreclr; desktop/chrome.

Docker:
  --skip-docker-build      Reuse existing Docker images
  --force-docker-build     Rebuild Docker images even if they exist

Consolidation:
  --artifacts-dir <path>   CI artifacts input directory

Scheduling:
  --max-dispatches <n>     Max workflow dispatches (default: 1)
  --repo <owner/name>      GitHub repository (default: auto-detect)
  --branch <name>          Branch for dispatch (default: main)

Enumeration:
  --major <n>              .NET major version (default: 12)
  --months <n>             History months to scan (default: 1)
  --release-majors <list>  Comma-separated majors for release enumeration (default: 8,9,10,11)
  --vmr-branch <name>      Keep only daily packs from this dotnet/dotnet branch (default: main; empty = all)
  --force-enumerate        Re-resolve all versions (ignore cache)

General:
  --help                   Show this help
  --verbose                Verbose logging
`.trim();

// ── Argument Definition ──────────────────────────────────────────────────────

const ARG_OPTIONS = {
    // Pipeline control
    'stages': { type: 'string' as const, default: 'resolve-sdk,download-sdk,build,measure,transform-views' },
    'context': { type: 'string' as const, default: '' },
    'dry-run': { type: 'boolean' as const, default: false },
    'experimental': { type: 'boolean' as const, default: false },
    'experiment-id': { type: 'string' as const, default: '' },
    'experiment-title': { type: 'string' as const, default: '' },
    'experiment-note': { type: 'string' as const, default: '' },
    'experiment-bundle-dir': { type: 'string' as const, default: '' },
    'experiment-bundle': { type: 'string' as const, default: '' },
    'expected-sha256': { type: 'string' as const, default: '' },

    // SDK & Runtime
    'sdk-channel': { type: 'string' as const, default: '' },
    'sdk-version': { type: 'string' as const, default: '' },
    'sdk-repo': { type: 'string' as const, default: '' },
    'sdk-commit': { type: 'string' as const, default: '' },
    'sdk-prs': { type: 'string' as const, default: '' },
    'runtime': { type: 'string' as const, default: '' },
    'runtime-pack': { type: 'string' as const, default: '' },
    'runtime-commit': { type: 'string' as const, default: '' },
    'runtime-repo': { type: 'string' as const, default: '' },
    'runtime-pr': { type: 'string' as const, default: '' },
    'runtime-prs': { type: 'string' as const, default: '' },
    'runtime-target': { type: 'string' as const, default: '' },
    'host-runtime-libs': { type: 'string' as const, default: '' },
    'host-runtime-switches': { type: 'string' as const, default: '' },
    'split-r2r-profile': { type: 'string' as const, default: '' },

    // ASP.NET Core
    'aspnetcore-commit': { type: 'string' as const, default: '' },
    'aspnetcore-pr': { type: 'string' as const, default: '' },
    'aspnetcore-prs': { type: 'string' as const, default: '' },
    'aspnetcore-repo': { type: 'string' as const, default: '' },

    // Filters
    'app': { type: 'string' as const, default: '' },
    'preset': { type: 'string' as const, default: '' },
    'engine': { type: 'string' as const, default: '' },
    'profile': { type: 'string' as const, default: '' },

    // Measurement
    'retries': { type: 'string' as const, default: '0' },
    'timeout': { type: 'string' as const, default: '300000' },
    'warm-runs': { type: 'string' as const, default: '5' },
    'cold-runs': { type: 'string' as const, default: '10' },
    'walkthrough-runs': { type: 'string' as const, default: '0' },
    'replica': { type: 'string' as const, default: '' },
    'deadline-minutes': { type: 'string' as const, default: '0' },
    'no-headless': { type: 'boolean' as const, default: false },
    'chromium-channel': { type: 'string' as const, default: '' },
    'debug-dotnet': { type: 'string' as const, default: '' },
    'debug-runs': { type: 'string' as const, default: '5' },
    'debug-scenarios': { type: 'string' as const, default: 'first-run,incremental-run,rebuild,hot-reload,walkthrough' },
    'debug-browser-channel': { type: 'string' as const, default: '' },
    'debug-views-dir': { type: 'string' as const, default: '' },

    // Docker
    'skip-docker-build': { type: 'boolean' as const, default: false },
    'force-docker-build': { type: 'boolean' as const, default: false },

    // Consolidation
    'artifacts-dir': { type: 'string' as const, default: '' },

    // Scheduling
    'max-dispatches': { type: 'string' as const, default: '1' },
    'repo': { type: 'string' as const, default: '' },
    'branch': { type: 'string' as const, default: 'main' },

    // Enumeration
    'major': { type: 'string' as const, default: '12' },
    'months': { type: 'string' as const, default: '1' },
    'release-majors': { type: 'string' as const, default: '8,9,10,11' },
    'vmr-branch': { type: 'string' as const, default: 'main' },
    'force-enumerate': { type: 'boolean' as const, default: false },

    // General
    'help': { type: 'boolean' as const, default: false },
    'verbose': { type: 'boolean' as const, default: false },
    'print-apps': { type: 'boolean' as const, default: false },
} as const;

// ── Parsing Helpers ──────────────────────────────────────────────────────────

function parseCommaSeparated<T>(raw: string, parseFn: (v: string) => T): T[] {
    if (!raw) return [];
    return raw.split(',').map(s => parseFn(s.trim()));
}

function parseIntStrict(raw: string, name: string): number {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 0) {
        throw new Error(`Invalid ${name}: '${raw}' — expected a non-negative integer`);
    }
    return n;
}

function detectPlatform(): 'windows' | 'linux' | 'darwin' {
    switch (process.platform) {
        case 'win32': return 'windows';
        case 'darwin': return 'darwin';
        default: return 'linux';
    }
}

function detectIsDocker(): boolean {
    return existsSync('/.dockerenv') || process.env['container'] === 'docker';
}

function findRepoRoot(): string {
    // Walk up from this file's directory to find package.json at repo root
    let dir = resolve(import.meta.dirname ?? process.cwd(), '..');
    for (let i = 0; i < 10; i++) {
        if (existsSync(resolve(dir, 'NuGet.config'))) return dir;
        const parent = resolve(dir, '..');
        if (parent === dir) break;
        dir = parent;
    }
    // Fallback: cwd
    return process.cwd();
}

// ── Main Parse Function ──────────────────────────────────────────────────────

export async function buildContext(argv?: string[]): Promise<BenchContext> {
    const { values } = parseArgs({
        options: ARG_OPTIONS,
        strict: true,
        args: argv,
    });

    if (values.help) {
        console.log(HELP);
        process.exit(0);
    }

    // If --context provided, load base context from file.
    // The loaded context provides resolved state (sdkInfo, buildManifest, paths)
    // that earlier stages populated. CLI args always win for explicit parameters.
    const contextPath = values.context || '';
    let loaded: Partial<BenchContext> = {};
    if (contextPath && existsSync(contextPath)) {
        loaded = await loadContext(contextPath);
    }

    const dryRun = values['dry-run'] ?? false;

    // Parse comma-separated filters
    const stages = parseCommaSeparated(values.stages!, parseStage);
    const cleanDebug = stages.includes(Stage.MeasureDevLoop);
    const apps = parseCommaSeparated(values.app!, parseApp);
    const presets = parseCommaSeparated(values.preset!, parsePreset);
    const engines = parseCommaSeparated(values.engine!, parseEngine);
    const profiles = parseCommaSeparated(values.profile!, parseProfile);
    const runtimes = parseCommaSeparated(values.runtime!, parseRuntime);
    const sdkChannel = values['sdk-channel'] || loaded.sdkChannel || '12.0';
    const sdkVersion = values['sdk-version'] || loaded.sdkVersion || '';

    // Apply loaded-context inheritance and dry-run defaults
    const useLoadedFilters = !cleanDebug && (!dryRun || Boolean(loaded.dryRun));
    const effectiveApps = apps.length > 0 ? apps
        : useLoadedFilters && loaded.apps?.length ? loaded.apps
        : cleanDebug ? [...DEBUG_APPS]
        : dryRun
            ? [App.MicroBenchmarks]
            : getDefaultApps();
    const effectivePresets = presets.length > 0 ? presets
        : useLoadedFilters && loaded.presets?.length ? loaded.presets
        : cleanDebug ? [Preset.DevLoop]
        : dryRun
            ? [Preset.DevLoop]
            : [...DEFAULT_PRESETS];
    const effectiveEngines = engines.length > 0 ? engines
        : useLoadedFilters && loaded.engines?.length ? loaded.engines
        : cleanDebug ? [Engine.Chrome]
        : dryRun
            ? [Engine.Chrome]
            : [...Object.values(Engine)];
    const effectiveProfiles = profiles.length > 0 ? profiles
        : useLoadedFilters && loaded.profiles?.length ? loaded.profiles
        : cleanDebug ? [Profile.Desktop]
        : [...Object.values(Profile)];
    const effectiveRuntimes = runtimes.length > 0 ? runtimes
        : useLoadedFilters && loaded.runtimes?.length ? loaded.runtimes
        : [Runtime.Mono, Runtime.CoreCLR];

    const repoRoot = process.env['REPO_ROOT'] ?? loaded.repoRoot ?? findRepoRoot();
    const artifactsDir = process.env['ARTIFACTS_DIR'] ?? loaded.artifactsDir ?? resolve(repoRoot, 'artifacts');
    const debugRuns = Number(values['debug-runs']);
    const debugScenarios = values['debug-scenarios']!.split(',').map(value => value.trim());
    if (!Number.isInteger(debugRuns) || debugRuns < 1 || debugRuns > 50) {
        throw new Error('--debug-runs must be an integer from 1 to 50');
    }
    if (new Set(debugScenarios).size !== debugScenarios.length
        || debugScenarios.some(value => !['first-run', 'incremental-run', 'rebuild', 'hot-reload', 'walkthrough'].includes(value))) {
        throw new Error('Invalid or duplicate --debug-scenarios');
    }
    if (cleanDebug && (dryRun || effectivePresets.some(p => p !== Preset.DevLoop)
        || effectiveEngines.some(e => e !== Engine.Chrome) || effectiveProfiles.some(p => p !== Profile.Desktop)
        || stages.some(stage => ![Stage.MeasureDevLoop, Stage.TransformDebugViews].includes(stage)))) {
        throw new Error('measure-dev-loop requires dev-loop/desktop/chrome, no --dry-run, and only optional transform-debug-views. Use --debug-runs 1 for a real smoke run.');
    }

    const rawExperimentId = values['experiment-id'] || loaded.experimentId || '';
    const experimentId = rawExperimentId ? validateExperimentId(rawExperimentId) : undefined;
    const experimental = Boolean(values.experimental || loaded.experimental || experimentId);
    const rawSplitProfile = values['split-r2r-profile'] || (stages.includes(Stage.Build) ? loaded.splitR2RProfile : undefined);
    if (rawSplitProfile && (!experimental || !effectivePresets.includes(Preset.R2RSplit)
        || !effectiveRuntimes.includes(Runtime.CoreCLR) || !/\.mibc$/i.test(rawSplitProfile))) {
        throw new Error('--split-r2r-profile requires an experimental CoreCLR r2r-split build and a .mibc path.');
    }
    const parsedHostSwitches = values['host-runtime-switches']
        ? parseHostRuntimeSwitches(values['host-runtime-switches'])
        : loaded.hostRuntimeSwitches;
    const rawRuntimeTarget = values['runtime-target'] || loaded.runtimeTarget || '';
    if (rawRuntimeTarget && !['wasm', 'host', 'both'].includes(rawRuntimeTarget)) {
        throw new Error(`Invalid --runtime-target '${rawRuntimeTarget}'. Expected 'wasm', 'host', or 'both'.`);
    }
    const parsedHostLibs = values['host-runtime-libs']
        ? values['host-runtime-libs'].split(',').map(s => s.trim()).filter(Boolean)
        : loaded.hostRuntimeLibs;
    for (const lib of parsedHostLibs ?? []) {
        if (!/^[A-Za-z0-9_.]+$/.test(lib)) {
            throw new Error(`Invalid --host-runtime-libs library name '${lib}'.`);
        }
    }
    const runtimeTarget: 'wasm' | 'host' | 'both' = (rawRuntimeTarget as 'wasm' | 'host' | 'both')
        || (parsedHostLibs && parsedHostLibs.length > 0 ? 'both' : 'wasm');
    const hostRuntimeLibs = runtimeTarget === 'host' || runtimeTarget === 'both'
        ? (parsedHostLibs && parsedHostLibs.length > 0 ? parsedHostLibs : ['System.IO.Compression.Brotli'])
        : undefined;
    const rawChromiumChannel = values['chromium-channel'] || loaded.chromiumChannel || '';
    if (rawChromiumChannel && rawChromiumChannel !== 'chrome') {
        throw new Error(`Invalid --chromium-channel '${rawChromiumChannel}'. Only 'chrome' is supported.`);
    }

    const ctx: BenchContext = {
        // Pipeline control
        stages,
        dryRun,
        verbose: values.verbose ?? false,
        experimental,
        experimentId,
        experimentTitle: values['experiment-title'] || loaded.experimentTitle || undefined,
        experimentNote: values['experiment-note'] || loaded.experimentNote || undefined,
        experimentBundleDir: values['experiment-bundle-dir'] || loaded.experimentBundleDir || undefined,
        experimentBundlePath: values['experiment-bundle'] || loaded.experimentBundlePath || undefined,
        expectedExperimentSha256: values['expected-sha256'] || loaded.expectedExperimentSha256 || undefined,
        splitR2RProfile: rawSplitProfile ? resolve(rawSplitProfile) : undefined,

        // SDK & Runtime
        sdkChannel,
        sdkVersion,
        sdkRepo: values['sdk-repo'] || loaded.sdkRepo || 'dotnet/sdk',
        sdkCommit: values['sdk-commit'] || loaded.sdkCommit || '',
        sdkPRs: values['sdk-prs'] || loaded.sdkPRs || '',
        sdkBuildRequired: loaded.sdkBuildRequired ?? false,
        sdkOverlayDir: loaded.sdkOverlayDir,
        runtimes: effectiveRuntimes,
        runtimePack: values['runtime-pack'] || loaded.runtimePack || '',
        runtimeCommit: values['runtime-commit'] || loaded.runtimeCommit || '',
        runtimeRepo: values['runtime-repo'] || loaded.runtimeRepo || 'dotnet/runtime',
        runtimeRef: values['runtime-commit'] ? '' : loaded.runtimeRef || '',
        runtimePR: values['runtime-pr'] || loaded.runtimePR || '',
        runtimePRs: values['runtime-prs'] || loaded.runtimePRs || '',
        runtimeTarget,
        hostRuntimeBuildRequired: loaded.hostRuntimeBuildRequired ?? false,
        hostRuntimeLibs,
        hostRuntimeOverlayDir: loaded.hostRuntimeOverlayDir,
        hostRuntimeSwitches: parsedHostSwitches,
        runtimeBuildRequired: loaded.runtimeBuildRequired ?? false,

        // ASP.NET Core
        aspnetCoreCommit: values['aspnetcore-commit'] || loaded.aspnetCoreCommit || '',
        aspnetCorePR: values['aspnetcore-pr'] || loaded.aspnetCorePR || '',
        aspnetCorePRs: values['aspnetcore-prs'] || loaded.aspnetCorePRs || '',
        aspnetCoreRepo: values['aspnetcore-repo'] || loaded.aspnetCoreRepo || 'dotnet/aspnetcore',
        aspnetCoreBuildRequired: loaded.aspnetCoreBuildRequired ?? false,
        aspnetCorePackagesDir: loaded.aspnetCorePackagesDir,
        aspnetCorePackageVersion: loaded.aspnetCorePackageVersion,
        composedSources: loaded.composedSources,

        // Filters
        apps: effectiveApps,
        presets: effectivePresets,
        engines: effectiveEngines,
        profiles: effectiveProfiles,

        // Measurement
        retries: parseIntStrict(values.retries!, 'retries'),
        timeout: parseIntStrict(values.timeout!, 'timeout'),
        warmRuns: parseIntStrict(values['warm-runs']!, 'warm-runs'),
        coldRuns: parseIntStrict(values['cold-runs']!, 'cold-runs'),
        walkthroughRuns: parseIntStrict(values['walkthrough-runs']!, 'walkthrough-runs'),
        replica: values['replica'] || loaded.replica || '',
        deadlineMs: parseIntStrict(values['deadline-minutes']!, 'deadline-minutes') * 60_000 || 0,
        headless: !(values['no-headless'] ?? false),
        chromiumChannel: (rawChromiumChannel as 'chrome') || undefined,
        debugRuns,
        debugScenarios,
        debugDotnet: values['debug-dotnet'] || loaded.debugDotnet || loaded.dotnetBin || 'dotnet',
        debugMonoDotnet: loaded.debugMonoDotnet,
        debugMonoSdkInfo: loaded.debugMonoSdkInfo,
        debugMonoFallback: loaded.debugMonoFallback,
        debugMonoBaselines: loaded.debugMonoBaselines,
        debugBrowserChannel: values['debug-browser-channel'] || '',
        debugViewsDir: resolve(values['debug-views-dir'] || resolve(artifactsDir, 'debug-views')),

        // Docker
        skipDockerBuild: values['skip-docker-build'] ?? false,
        forceDockerBuild: values['force-docker-build'] ?? false,

        // Consolidation
        artifactsInputDir: values['artifacts-dir'] || undefined,

        // Scheduling
        maxDispatches: parseIntStrict(values['max-dispatches']!, 'max-dispatches'),
        repo: values.repo || process.env['GITHUB_REPOSITORY'] || undefined,
        branch: values.branch!,

        // Enumeration
        major: parseIntStrict(values.major!, 'major'),
        months: parseIntStrict(values.months!, 'months'),
        releaseMajors: values['release-majors']!.split(',').map(s => parseIntStrict(s.trim(), 'release-majors')),
        forceEnumerate: values['force-enumerate'] ?? false,
        vmrBranch: values['vmr-branch'] ?? loaded.vmrBranch ?? 'main',

        // Resolved paths
        repoRoot,
        artifactsDir,
        sdkDir: loaded.sdkDir!,
        dotnetBin: loaded.dotnetBin!,
        runtimePackDirs: loaded.runtimePackDirs,
        crossgen2Dir: loaded.crossgen2Dir,
        runtimePackagesDir: loaded.runtimePackagesDir,
        r2rPackVersion: loaded.r2rPackVersion,
        r2rSettings: loaded.r2rSettings,
        publishDir: loaded.publishDir!,
        resultsDir: loaded.resultsDir!,
        buildLabel: loaded.buildLabel!,
        runId: loaded.runId!,

        // Resolved state from earlier stages (via --context)
        sdkInfo: loaded.sdkInfo!,
        buildManifest: loaded.buildManifest!,
        isLatestDaily: loaded.isLatestDaily ?? false,

        // Environment detection
        platform: detectPlatform(),
        isCI: !!(process.env['CI'] || process.env['GITHUB_ACTIONS']),
        isDocker: detectIsDocker(),
        ciRunId: process.env['GITHUB_RUN_ID'] || undefined,
    };

    return ctx;
}
