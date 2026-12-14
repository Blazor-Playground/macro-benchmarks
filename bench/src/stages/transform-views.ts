import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { sdkInfoForRuntime, type BenchContext, type MeasurementEnvironment, type SdkInfo } from '../context.js';
import { Runtime } from '../enums.js';
import { banner, info, debug } from '../log.js';
import { ensureBranchCheckout } from '../lib/branch-checkout.js';
import { isPrerelease, getVersionMajor, compareVersions } from '../lib/version-utils.js';
import { sortedIQM, sortedMedian } from '../lib/stats.js';
import { computeAndWriteDelta } from '../lib/delta.js';
import { assertLiveMutationAllowed } from '../lib/live-mutation-guard.js';

// ── Types ────────────────────────────────────────────────────────────────────

interface ResultFile {
    meta: SdkInfo & {
        runtime: string;
        preset: string;
        profile: string;
        engine: string;
        app: string;
        environment?: MeasurementEnvironment;
        buildEnvironment?: MeasurementEnvironment;
        [key: string]: unknown;
    };
    metrics: Record<string, number>;
    rawSamples?: Record<string, number[]>;
}

interface LoadedResult extends SdkInfo {
    rowKey: string;
    app: string;
    metrics: Record<string, number>;
    environments: Record<string, MeasurementEnvironment[]>;
}

type EnvironmentRows = Record<string, (MeasurementEnvironment[] | null)[]>;

interface ViewHeader {
    columns?: SdkInfo[];
    apps?: Record<string, string[]>;
    week?: string;
    release?: string;
    environments?: Record<string, string[]>;
}

interface ViewIndex {
    lastUpdated?: string;
    activeRelease?: string;
    releases?: string[];
    weeks?: string[];
    apps?: string[];
    metrics?: Record<string, string[]>;
    dimensions?: {
        runtimes?: string[];
        presets?: string[];
        profiles?: string[];
        engines?: string[];
    };
}

// ── Stage Entry ──────────────────────────────────────────────────────────────

export async function run(ctx: BenchContext): Promise<BenchContext> {
    assertLiveMutationAllowed(ctx, 'transform-views');
    await ensureBranchCheckout(ctx.repoRoot, 'gh-pages', 'gh-pages', {
        verbose: ctx.verbose,
        sparsePaths: ['data'],
    });

    const viewsDir = join(ctx.repoRoot, 'gh-pages', 'data', 'views');
    const results = await loadResults(ctx);
    const weekKeys = await buildViews(ctx, results, viewsDir);

    // Compute delta report for preview/daily builds
    if (ctx.sdkInfo && isPrerelease(ctx.sdkInfo.sdkVersion) && weekKeys.length > 0) {
        try {
            await computeAndWriteDelta(viewsDir, ctx.sdkInfo, weekKeys, ctx.verbose);
        } catch (e) {
            info(`Delta: failed — ${e instanceof Error ? e.message : e}`);
        }
    }

    return ctx;
}

// ── Result Loading ───────────────────────────────────────────────────────────

async function loadResults(ctx: BenchContext): Promise<LoadedResult[]> {
    banner('Load results');

    const resultsDir = ctx.artifactsInputDir || ctx.resultsDir;
    if (!resultsDir || !existsSync(resultsDir)) {
        info('No results directory — skipping view generation');
        return [];
    }

    const resultFiles = await findResultFiles(resultsDir);
    if (resultFiles.length === 0) {
        info('No result files found');
        return [];
    }

    const results: LoadedResult[] = [];

    // Group files by (commit, rowKey, app) so multiple replica nodes of the same
    // measurement pool together instead of overwriting each other in the grid.
    const groups = new Map<string, { base: Omit<LoadedResult, 'metrics' | 'environments'>; replicas: {
        metrics: Record<string, number>; rawSamples?: Record<string, number[]>;
        environment?: MeasurementEnvironment; buildEnvironment?: MeasurementEnvironment;
    }[] }>();

    for (const { path: filepath, filename } of resultFiles) {
        const raw = await readFile(filepath, 'utf-8');
        if (filename.startsWith('debug-')) continue;
        const data: ResultFile = JSON.parse(raw);
        if (data && typeof data === 'object' && 'kind' in data
            && (data.kind === 'debug-dev-loop' || data.kind === 'debug-view')) continue;
        const m = data.meta;

        requireField(m.runtimeGitHash, 'runtimeGitHash', filename);
        requireField(m.runtimeCommitDateTime, 'runtimeCommitDateTime', filename);
        requireField(m.runtime, 'runtime', filename);
        requireField(m.preset, 'preset', filename);
        requireField(m.profile, 'profile', filename);
        requireField(m.engine, 'engine', filename);
        requireField(m.app, 'app', filename);
        if (!m.sdkVersion || m.sdkVersion === 'unknown') {
            throw new Error(`Missing or unknown sdkVersion in ${filename}`);
        }

        const {
            runtime, preset, profile: rawProfile, engine, app, environment, buildEnvironment,
            runtimeSource: _runtimeSource, ...sdkFields
        } = m;
        for (const env of [environment, buildEnvironment]) {
            if (env !== undefined && (!env || typeof env.os !== 'string' || !env.os
                || typeof env.arch !== 'string' || !env.arch
                || (env.cpu !== undefined && (typeof env.cpu !== 'string' || !env.cpu)))) {
                throw new Error(`Invalid environment in ${filename}`);
            }
        }
        const profile = rawProfile || 'desktop';
        const rowKey = `${runtime}/${preset}/${profile}/${engine}`;
        const key = [
            runtimeComparisonKey(sdkFields),
            sdkFields.runtimeGitHash,
            sdkFields.sdkVersion,
            rowKey,
            app,
        ].join('|');
        let g = groups.get(key);
        if (!g) {
            g = { base: { ...comparisonSdkInfo(sdkFields), rowKey, app }, replicas: [] };
            groups.set(key, g);
        }
        g.replicas.push({ metrics: data.metrics, rawSamples: data.rawSamples, environment, buildEnvironment });
    }

    let pooledGroups = 0;
    for (const g of groups.values()) {
        const metrics = g.replicas.length === 1
            ? g.replicas[0].metrics
            : mergeReplicaMetrics(g.replicas);
        if (g.replicas.length > 1) pooledGroups++;
        const environments = Object.fromEntries(Object.keys(metrics).map(key => {
            const recorded = new Map<string, MeasurementEnvironment>();
            const usesSamples = g.replicas.length > 1 && g.replicas.some(replica => replica.rawSamples?.[key]?.length);
            let complete = true;
            for (const replica of g.replicas) {
                if (usesSamples ? !replica.rawSamples?.[key]?.length : !Number.isFinite(replica.metrics[key])) continue;
                const env = key === 'compile-time' ? replica.buildEnvironment : replica.environment;
                if (!env) complete = false;
                else {
                    const normalized: MeasurementEnvironment = {
                        os: env.os,
                        arch: env.arch,
                        ...(env.cpu ? { cpu: env.cpu } : {}),
                    };
                    recorded.set(JSON.stringify(normalized), normalized);
                }
            }
            return [key, complete ? [...recorded.values()] : []];
        }));
        results.push({ ...g.base, metrics, environments });
    }

    if (ctx.verbose && pooledGroups > 0) {
        debug(`Pooled replicas for ${pooledGroups}/${groups.size} measurements`);
    }

    if (ctx.verbose) {
        debug(`Loaded ${results.length} results from ${resultFiles.length} files`);
        const apps = new Set(results.map(r => r.app));
        const sdks = new Set(results.map(r => r.sdkVersion));
        debug(`  apps: ${[...apps].sort().join(', ')}`);
        debug(`  SDK versions: ${[...sdks].sort().join(', ')}`);
    }
    return results;
}

// Pool N replica measurements of the same cell into one metric map. For metrics with raw
// per-run samples, all replicas' samples are pooled and IQM-trimmed (balanced design →
// machine noise divided by replica count + global outlier rejection). Metrics without raw
// samples (sizes, memory) fall back to the median of the replica point values.
export function mergeReplicaMetrics(
    replicas: { metrics: Record<string, number>; rawSamples?: Record<string, number[]> }[],
): Record<string, number> {
    const keys = new Set<string>();
    for (const r of replicas) for (const k of Object.keys(r.metrics)) keys.add(k);

    const out: Record<string, number> = {};
    for (const key of keys) {
        const pooled: number[] = [];
        for (const r of replicas) {
            const arr = r.rawSamples?.[key];
            if (arr?.length) pooled.push(...arr);
        }
        if (pooled.length > 0) {
            const v = sortedIQM(pooled);
            if (v != null) out[key] = Math.round(v);
        } else {
            const points = replicas
                .map(r => r.metrics[key])
                .filter((v): v is number => v != null && Number.isFinite(v));
            const v = sortedMedian(points);
            if (v != null) out[key] = Math.round(v);
        }
    }
    return out;
}

async function findResultFiles(dir: string): Promise<{ path: string; filename: string }[]> {
    const SKIP = new Set(['build-manifest.json', 'sdk-info.json', 'index.json']);
    const results: { path: string; filename: string }[] = [];

    let entries;
    try {
        entries = await readdir(dir, { withFileTypes: true });
    } catch {
        return results;
    }

    for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith('.json') && !SKIP.has(entry.name)) {
            results.push({ path: join(dir, entry.name), filename: entry.name });
        } else if (entry.isDirectory()) {
            const sub = await findResultFiles(join(dir, entry.name));
            results.push(...sub);
        }
    }
    return results;
}

function requireField(value: unknown, name: string, filename: string): asserts value is string {
    if (!value || typeof value !== 'string') {
        throw new Error(`Missing ${name} in ${filename}`);
    }
}

export function comparisonSdkInfo(sdkInfo: SdkInfo): SdkInfo {
    const anchored = sdkInfoForRuntime(sdkInfo, Runtime.CoreCLR);
    if (anchored === sdkInfo) return sdkInfo;
    return {
        ...anchored,
        ...('benchmarkDateTime' in sdkInfo ? { benchmarkDateTime: sdkInfo.benchmarkDateTime } : {}),
        ...('ciRunId' in sdkInfo ? { ciRunId: sdkInfo.ciRunId } : {}),
        ...('ciRunUrl' in sdkInfo ? { ciRunUrl: sdkInfo.ciRunUrl } : {}),
    };
}

export function runtimeComparisonKey(sdkInfo: SdkInfo): string {
    const coreclr = sdkInfo.runtimeSources?.[Runtime.CoreCLR];
    const mono = sdkInfo.runtimeSources?.[Runtime.Mono];
    if (!coreclr && !mono) return sdkInfo.runtimeGitHash;
    return JSON.stringify([coreclr, mono].map(source => source ? [
        source.repo, source.ref, source.commit, source.runtimePackVersion ?? null,
        source.sdkVersion ?? null, source.targetFramework ?? null,
        source.sdkInfo?.sdkGitHash ?? null, source.sdkInfo?.vmrGitHash ?? null,
        source.sdkInfo?.aspnetCoreVersion ?? null, source.sdkInfo?.aspnetCoreGitHash ?? null,
        source.sdkInfo?.workloadVersion ?? null,
    ] : null));
}

// ── Build Views ──────────────────────────────────────────────────────────────

async function buildViews(ctx: BenchContext, allResults: LoadedResult[], viewsDir: string): Promise<string[]> {
    banner('Build views');

    if (allResults.length === 0) {
        info('No results to build views from');
        return [];
    }

    // Split results: daily builds (prerelease SDK) vs GA releases (stable SDK)
    const dailyResults = allResults.filter(r => isPrerelease(r.sdkVersion));
    const releaseResults = allResults.filter(r => !isPrerelease(r.sdkVersion));

    // Week views: only the highest-major daily builds
    const dailyMajors = [...new Set(dailyResults.map(r => getVersionMajor(r.sdkVersion)))];
    const activeDailyMajor = dailyMajors.length > 0 ? Math.max(...dailyMajors) : 0;
    const activeRelease = activeDailyMajor > 0 ? `net${activeDailyMajor}` : '';

    if (ctx.verbose) {
        debug(`Active daily release: ${activeRelease || '(none)'}`);
        debug(`Daily results: ${dailyResults.length}, release results: ${releaseResults.length}`);
    }

    // Bucket results
    const weekBuckets = new Map<string, LoadedResult[]>();
    const releaseBuckets = new Map<string, LoadedResult[]>();

    for (const result of dailyResults) {
        if (getVersionMajor(result.sdkVersion) !== activeDailyMajor) continue;
        const week = getWeekMonday(comparisonSdkInfo(result).runtimeCommitDateTime.slice(0, 10));
        if (!weekBuckets.has(week)) weekBuckets.set(week, []);
        weekBuckets.get(week)!.push(result);
    }

    for (const result of releaseResults) {
        const release = `net${getVersionMajor(result.sdkVersion)}`;
        if (!releaseBuckets.has(release)) releaseBuckets.set(release, []);
        releaseBuckets.get(release)!.push(result);
    }

    // Write week views
    const weekKeys = [...weekBuckets.keys()].sort().reverse();
    for (const week of weekKeys) {
        await writeBucketView(join(viewsDir, week), weekBuckets.get(week)!, 'week', week, ctx);
    }

    // Write release views
    const releaseKeys = [...releaseBuckets.keys()].sort(compareNetLabel);
    for (const release of releaseKeys) {
        await writeBucketView(
            join(viewsDir, 'releases', release),
            releaseBuckets.get(release)!, 'release', release, ctx,
        );
    }

    // Write global views index LAST (makes update atomic from UI perspective)
    const existingIndex = await readJsonIfExists<ViewIndex>(join(viewsDir, 'index.json'));
    const currentIndex = buildViewIndex(allResults, activeRelease, weekKeys, releaseKeys);
    const viewIndex = mergeViewIndex(existingIndex, currentIndex);
    await mkdir(viewsDir, { recursive: true });
    await writeFile(join(viewsDir, 'index.json'), JSON.stringify(viewIndex, null, 2), 'utf-8');
    if (ctx.verbose) {
        debug(`  wrote views/index.json`);
        if (existingIndex) {
            const existingWeeks = existingIndex.weeks?.length || 0;
            const existingReleases = existingIndex.releases?.length || 0;
            const mergedWeeks = viewIndex.weeks?.length || 0;
            const mergedReleases = viewIndex.releases?.length || 0;
            debug(`  index merge: weeks ${existingWeeks}→${mergedWeeks}, releases ${existingReleases}→${mergedReleases}`);
        }
    }

    info(`Views: ${weekKeys.length} weeks, ${releaseKeys.length} releases`);

    // Also include existing weeks from the merged index (for delta lookback)
    const allWeekKeys = viewIndex.weeks || weekKeys;
    return allWeekKeys;
}

// ── Unified Bucket Writer ────────────────────────────────────────────────────

async function writeBucketView(
    dir: string,
    results: LoadedResult[],
    type: 'week' | 'release',
    label: string,
    ctx: BenchContext,
): Promise<void> {
    await mkdir(dir, { recursive: true });

    const weekKey = (col: SdkInfo) => {
        let key = col.vmrGitHash;
        if (col.isRuntimeCustomBuild) key += `_rt_${runtimeComparisonKey(col)}`;
        if (col.isAspnetCoreCustomBuild) key += `_asp_${col.aspnetCoreGitHash}`;
        return key;
    };
    const columnFor = (result: LoadedResult): SdkInfo => comparisonSdkInfo(result);
    const columnKey = type === 'week'
        ? (r: LoadedResult) => weekKey(columnFor(r))
        : (r: LoadedResult) => r.runtimeSources
            ? `${r.sdkVersion}|${runtimeComparisonKey(r)}`
            : r.sdkVersion;
    const getColumnId = type === 'week'
        ? (column: SdkInfo) => weekKey(column)
        : (column: SdkInfo) => column.runtimeSources
            ? `${column.sdkVersion}|${runtimeComparisonKey(column)}`
            : column.sdkVersion;

    // Deduplicate columns
    const columnMap = new Map<string, SdkInfo>();
    for (const r of results) {
        const key = columnKey(r);
        if (!columnMap.has(key)) {
            const { rowKey, app, metrics, environments, ...rawColumn } = r;
            const column = comparisonSdkInfo(rawColumn);
            columnMap.set(key, column);
        }
    }

    const existingHeader = await readJsonIfExists<ViewHeader>(join(dir, 'header.json'));
    const existingColumnCount = existingHeader?.columns?.length || 0;
    const newColumnsBefore = columnMap.size;
    for (const column of existingHeader?.columns || []) {
        const key = getColumnId(column);
        if (!columnMap.has(key)) {
            columnMap.set(key, column);
        }
    }
    if (ctx.verbose && existingHeader) {
        const keptFromExisting = columnMap.size - newColumnsBefore;
        debug(`  ${type} ${label}: merging ${newColumnsBefore} new columns with ${existingColumnCount} existing (${keptFromExisting} unique from existing)`);
    }

    // Sort columns
    const columns: SdkInfo[] = type === 'week'
        ? [...columnMap.values()].sort((a, b) =>
            a.runtimeCommitDateTime.localeCompare(b.runtimeCommitDateTime)
            || a.sdkVersion.localeCompare(b.sdkVersion))
        : [...columnMap.values()].sort((a, b) =>
            compareSdkVersion(a.sdkVersion, b.sdkVersion));

    const colIndex = new Map(columns.map((c, i) => [getColumnId(c), i]));

    // Build grid: app → metric → rowKey → values[]
    // For build-time and size metrics, only keep chrome/desktop to avoid redundant rows
    const BUILD_SIZE_METRICS = new Set([
        'compile-time', 'disk-size-native',
        'disk-size-assemblies',
        'download-size-cold', 'download-size-warm', 'download-size-eager-cold', 'download-size-eager-warm',
        'server-requests-cold', 'server-requests-warm',
    ]);
    const grid = new Map<string, Map<string, Map<string, (number | null)[]>>>();
    const environmentGrid = new Map<string, EnvironmentRows>();

    for (const r of results) {
        const ci = colIndex.get(columnKey(r))!;
        for (const [metricKey, value] of Object.entries(r.metrics)) {
            // Only include chrome/desktop for build-time and size metrics
            if (BUILD_SIZE_METRICS.has(metricKey) && !r.rowKey.endsWith('/desktop/chrome')) continue;

            if (!grid.has(r.app)) grid.set(r.app, new Map());
            const metricMap = grid.get(r.app)!;
            if (!metricMap.has(metricKey)) metricMap.set(metricKey, new Map());
            const rowMap = metricMap.get(metricKey)!;
            if (!rowMap.has(r.rowKey)) {
                rowMap.set(r.rowKey, new Array(columns.length).fill(null));
            }
            rowMap.get(r.rowKey)![ci] = Math.round(value);
            const environmentKey = `${r.app}_${metricKey}`;
            if (!environmentGrid.has(environmentKey)) environmentGrid.set(environmentKey, {});
            const environmentRows = environmentGrid.get(environmentKey)!;
            environmentRows[r.rowKey] ??= new Array(columns.length).fill(null);
            environmentRows[r.rowKey][ci] = r.environments[metricKey]?.length ? r.environments[metricKey] : null;
        }
    }

    // Write data files and collect app manifest
    const appsManifest: Record<string, string[]> = {};
    const environmentManifest: Record<string, string[]> = {};

    for (const [app, metricMap] of grid) {
        appsManifest[app] = [];
    }

    for (const [app, metricKeys] of Object.entries(existingHeader?.apps || {})) {
        if (!appsManifest[app]) {
            appsManifest[app] = [];
        }
        for (const metricKey of metricKeys) {
            if (!appsManifest[app].includes(metricKey)) {
                appsManifest[app].push(metricKey);
            }
        }
    }

    const existingColumnIndex = new Map(
        (existingHeader?.columns || []).map((column, index) => [getColumnId(column), index]),
    );

    for (const app of Object.keys(appsManifest).sort()) {
        const metricKeys = new Set<string>([
            ...(appsManifest[app] || []),
            ...(metricMapKeys(grid.get(app))),
        ]);

        const writtenMetricKeys: string[] = [];
        for (const metricKey of [...metricKeys].sort()) {
            const dataFile = `${app}_${metricKey}.json`;
            const existingData = await readJsonIfExists<Record<string, (number | null)[]>>(
                join(dir, dataFile),
            );
            const data: Record<string, (number | null)[]> = {};
            const environmentFile = `${app}_${metricKey}.environment.json`;
            const existingEnvironments = existingHeader?.environments?.[app]?.includes(metricKey)
                ? await readJsonIfExists<EnvironmentRows>(join(dir, environmentFile)) : null;
            if (existingHeader?.environments?.[app]?.includes(metricKey) && !existingEnvironments) {
                throw new Error(`Missing advertised environment file: ${join(dir, environmentFile)}`);
            }
            const environmentData: EnvironmentRows = {};

            let existingRowsKept = 0;
            let existingValuesCarried = 0;
            for (const [rowKey, values] of Object.entries(existingData || {})) {
                const merged = new Array(columns.length).fill(null) as (number | null)[];
                const mergedEnvironments: (MeasurementEnvironment[] | null)[] = new Array(columns.length).fill(null);
                for (const [columnId, oldIndex] of existingColumnIndex) {
                    const newIndex = colIndex.get(columnId);
                    if (newIndex === undefined || oldIndex >= values.length) continue;
                    if (values[oldIndex] !== null && values[oldIndex] !== undefined) {
                        merged[newIndex] = values[oldIndex];
                        mergedEnvironments[newIndex] = existingEnvironments?.[rowKey]?.[oldIndex] ?? null;
                        existingValuesCarried++;
                    }
                }
                if (merged.some(v => v !== null)) {
                    data[rowKey] = merged;
                    environmentData[rowKey] = mergedEnvironments;
                    existingRowsKept++;
                }
            }

            const rowMap = grid.get(app)?.get(metricKey);
            let newRowsAdded = 0;
            let newValuesWritten = 0;
            let valuesOverwritten = 0;
            for (const [rowKey, values] of rowMap || []) {
                if (!data[rowKey]) {
                    data[rowKey] = new Array(columns.length).fill(null);
                    environmentData[rowKey] = new Array(columns.length).fill(null);
                    newRowsAdded++;
                }
                for (let index = 0; index < values.length; index++) {
                    if (values[index] !== null) {
                        if (data[rowKey][index] !== null) valuesOverwritten++;
                        data[rowKey][index] = values[index];
                        environmentData[rowKey][index] = environmentGrid.get(`${app}_${metricKey}`)?.[rowKey]?.[index] ?? null;
                        newValuesWritten++;
                    }
                }
            }

            if (ctx.verbose && existingData) {
                debug(`    ${dataFile}: ${existingRowsKept} existing rows (${existingValuesCarried} values), ${newRowsAdded} new rows, ${newValuesWritten} new values (${valuesOverwritten} overwrites)`);
            }

            if (Object.keys(data).length > 0) {
                await writeFile(join(dir, dataFile), JSON.stringify(data), 'utf-8');
                if (ctx.verbose) debug(`  wrote ${dataFile}`);
                writtenMetricKeys.push(metricKey);
                if (Object.values(environmentData).some(cells => cells.some(cell => cell?.length))) {
                    await writeFile(join(dir, environmentFile), JSON.stringify(environmentData), 'utf8');
                    (environmentManifest[app] ??= []).push(metricKey);
                }
            }
        }

        if (writtenMetricKeys.length > 0) {
            appsManifest[app] = writtenMetricKeys;
        } else {
            delete appsManifest[app];
        }
    }

    // Write header AFTER data files
    const header: ViewHeader = { columns, apps: sortAppsManifest(appsManifest),
        ...(Object.keys(environmentManifest).length ? { environments: environmentManifest } : {}) };
    if (type === 'week') header.week = label;
    else header.release = label;

    await writeFile(join(dir, 'header.json'), JSON.stringify(header, null, 2), 'utf-8');
    if (ctx.verbose) debug(`  wrote header.json`);

    if (ctx.verbose) {
        debug(`${type} ${label}: ${columns.length} cols, ${Object.keys(appsManifest).length} apps`);
    }
}

// ── View Index Builder ───────────────────────────────────────────────────────

function buildViewIndex(
    results: LoadedResult[],
    activeRelease: string,
    weeks: string[],
    releases: string[],
): ViewIndex {
    const apps = new Set<string>();
    const runtimes = new Set<string>();
    const presets = new Set<string>();
    const profiles = new Set<string>();
    const engines = new Set<string>();
    const appMetrics = new Map<string, Set<string>>();

    for (const r of results) {
        apps.add(r.app);
        const [runtime, preset, profile, engine] = r.rowKey.split('/');
        runtimes.add(runtime);
        presets.add(preset);
        profiles.add(profile);
        engines.add(engine);

        if (!appMetrics.has(r.app)) appMetrics.set(r.app, new Set());
        for (const key of Object.keys(r.metrics)) {
            appMetrics.get(r.app)!.add(key);
        }
    }

    const metrics: Record<string, string[]> = {};
    for (const [app, metricSet] of appMetrics) {
        metrics[app] = [...metricSet].sort();
    }

    return {
        lastUpdated: new Date().toISOString(),
        activeRelease,
        releases,
        weeks,
        apps: [...apps].sort(),
        metrics,
        dimensions: {
            runtimes: [...runtimes].sort(),
            presets: [...presets].sort(),
            profiles: [...profiles].sort(),
            engines: [...engines].sort(),
        },
    };
}

function mergeViewIndex(existing: ViewIndex | null, current: ViewIndex): ViewIndex {
    const mergedMetrics: Record<string, string[]> = {};
    for (const [app, metricKeys] of Object.entries(existing?.metrics || {})) {
        mergedMetrics[app] = [...metricKeys].sort();
    }
    for (const [app, metricKeys] of Object.entries(current.metrics || {})) {
        mergedMetrics[app] = [...new Set([...(mergedMetrics[app] || []), ...metricKeys])].sort();
    }

    return {
        lastUpdated: new Date().toISOString(),
        activeRelease: current.activeRelease || existing?.activeRelease || '',
        releases: [...new Set([...(existing?.releases || []), ...(current.releases || [])])].sort(compareNetLabel),
        weeks: [...new Set([...(existing?.weeks || []), ...(current.weeks || [])])].sort().reverse(),
        apps: [...new Set([...(existing?.apps || []), ...(current.apps || [])])].sort(),
        metrics: mergedMetrics,
        dimensions: {
            runtimes: [...new Set([
                ...(existing?.dimensions?.runtimes || []),
                ...(current.dimensions?.runtimes || []),
            ])].sort(),
            presets: [...new Set([
                ...(existing?.dimensions?.presets || []),
                ...(current.dimensions?.presets || []),
            ])].sort(),
            profiles: [...new Set([
                ...(existing?.dimensions?.profiles || []),
                ...(current.dimensions?.profiles || []),
            ])].sort(),
            engines: [...new Set([
                ...(existing?.dimensions?.engines || []),
                ...(current.dimensions?.engines || []),
            ])].sort(),
        },
    };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

async function readJsonIfExists<T>(path: string): Promise<T | null> {
    if (!existsSync(path)) return null;
    return JSON.parse(await readFile(path, 'utf-8')) as T;
}

function metricMapKeys(metricMap?: Map<string, Map<string, (number | null)[]>>): string[] {
    return metricMap ? [...metricMap.keys()] : [];
}

function sortAppsManifest(appsManifest: Record<string, string[]>): Record<string, string[]> {
    const sorted: Record<string, string[]> = {};
    for (const app of Object.keys(appsManifest).sort()) {
        sorted[app] = [...new Set(appsManifest[app])].sort();
    }
    return sorted;
}

function getWeekMonday(dateStr: string): string {
    const d = new Date(dateStr + 'T00:00:00Z');
    const day = d.getUTCDay();
    const diff = day === 0 ? 6 : day - 1;
    d.setUTCDate(d.getUTCDate() - diff);
    return d.toISOString().slice(0, 10);
}

function compareNetLabel(a: string, b: string): number {
    return (parseInt(a.replace('net', ''), 10) || 0) - (parseInt(b.replace('net', ''), 10) || 0);
}

function compareSdkVersion(a: string, b: string): number {
    return compareVersions(a, b);
}
