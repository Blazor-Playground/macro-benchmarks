import { readFileSync } from 'node:fs';
import { routeLocalNavigation } from './local-navigation-fixture.mjs';

export const FOCUS_FIXTURE_TIME = new Date('2026-09-20T12:00:00Z');

export function focusFixture() {
    const fixture = JSON.parse(readFileSync(new URL('../fixtures/net12-focus.json', import.meta.url), 'utf8'));
    fixture.index.dimensions.presets.push('default-publish');
    fixture.index.dimensions.presets.sort();
    for (const bucket of fixture.buckets) {
        for (const column of bucket.header.columns) {
            column.sdkCommitDateTime ??= `${column.releaseDate}T06:15:00Z`;
            column.vmrCommitDateTime ??= `${column.releaseDate}T04:30:00Z`;
        }
        // The recorded fixture predates first render. Reuse its series shape for the synthetic first-render tests.
        for (const [app, rows] of Object.entries(bucket.appMetrics)) {
            const legacy = 'time-to-reach-managed-cold';
            const firstRender = 'time-to-first-render-cold';
            if (!rows[legacy]) continue;
            rows[firstRender] = structuredClone(rows[legacy]);
            bucket.header.apps[app].push(firstRender);
            const environments = bucket.environments?.[app];
            if (environments?.[legacy]) environments[firstRender] = structuredClone(environments[legacy]);
        }
        // The recorded fixture predates default-publish. Distinct synthetic values
        // ensure source-row tests cannot pass by accidentally reading no-workload.
        for (const metrics of Object.values(bucket.appMetrics)) {
            for (const rows of Object.values(metrics)) {
                for (const [row, values] of Object.entries(rows)) {
                    if (!row.startsWith('coreclr/no-workload/')) continue;
                    rows[row.replace('coreclr/no-workload/', 'coreclr/default-publish/')] =
                        values.map(value => typeof value === 'number' && value > 0 ? value + 123 : value);
                }
            }
        }
    }
    return fixture;
}

export function fixtureResources(fixture = focusFixture()) {
    const resources = new Map([['index.json', fixture.index]]);
    for (const bucket of fixture.buckets) {
        resources.set(`${bucket.path}/header.json`, bucket.header);
        for (const [app, metrics] of Object.entries(bucket.appMetrics)) {
            for (const [key, rows] of Object.entries(metrics)) {
                resources.set(`${bucket.path}/${app}_${key}.json`, rows);
                const environments = bucket.environments?.[app]?.[key];
                if (environments) resources.set(`${bucket.path}/${app}_${key}.environment.json`, environments);
            }
        }
    }
    if (fixture.delta) {
        resources.set('delta/index.json', fixture.delta.index);
        resources.set(`delta/${fixture.delta.file}`, fixture.delta.report);
    }
    return resources;
}

export function publicationFor(app, fixture = focusFixture()) {
    return {
        index: fixture.index,
        buckets: fixture.buckets.map(bucket => ({
            path: bucket.path,
            header: bucket.header,
            metrics: bucket.appMetrics[app],
            environments: bucket.environments?.[app],
        })),
    };
}

export function monoGaFixture() {
    const fixture = focusFixture();
    const column = { ...fixture.buckets[0].header.columns[0],
        sdkVersion: '11.0.100', releaseDate: '2026-09-01', major: 11, channel: '11.0',
        runtimePackVersion: '11.0.0', bundledFrameworkTfm: 'net11.0',
        isRuntimeCustomBuild: false, isAspnetCoreCustomBuild: false };
    const metrics = Object.fromEntries(Object.keys(fixture.buckets[0].appMetrics['havit-bootstrap']).map(key => [key, {
        'mono/no-workload/desktop/chrome': [100],
        'mono/no-workload/mobile/chrome': [200],
        'mono/aot/desktop/chrome': [300],
        'mono/aot/mobile/chrome': [400],
        'mono/no-workload/mobile/firefox': [900],
    }]));
    fixture.index.releases.push('net11');
    fixture.buckets.push({ path: 'releases/net11',
        header: { columns: [column], apps: { 'havit-bootstrap': Object.keys(metrics) } },
        appMetrics: { 'havit-bootstrap': metrics } });
    return fixture;
}

export function expectedComparison(app, flavor, startupProfile, fixture = focusFixture()) {
    // These two apps have only native baselines in this immutable fixture.
    // Synthetic absence/partial-row cases use literal expectations in their tests.
    const baseline = ['semi-avalonia', 'uno-gallery'].includes(app) ? 'native-relink' : 'no-workload';
    const presets = {
        'release-release': [baseline, baseline],
        'default-release': ['default-publish', baseline],
        'r2r-release': ['aot', baseline],
        'r2r-aot': ['aot', 'aot'],
    }[flavor];
    if (!presets) throw new Error(`Unknown fixture flavor ${flavor}`);
    const walkthrough = {
        'havit-bootstrap': 'havit-walkthrough', 'blazing-pizza': 'pizza-walkthrough',
        'mud-blazor': 'mud-walkthrough', 'igniteui-light': 'igniteui-walkthrough',
        'semi-avalonia': 'semi-walkthrough', 'uno-gallery': 'uno-walkthrough',
    }[app];
    const observations = fixture.buckets.flatMap(bucket => bucket.header.columns.map((column, index) => ({ bucket, column, index })))
        .filter(({ column }) => column.major === 12 && column.channel === '12.0' && !column.isRuntimeCustomBuild && !column.isAspnetCoreCustomBuild)
        .sort((a, b) => a.column.releaseDate.localeCompare(b.column.releaseDate)
            || a.column.sdkVersion.localeCompare(b.column.sdkVersion, 'en', { numeric: true })
            || a.column.vmrGitHash.localeCompare(b.column.vmrGitHash));
    // Boundary tests use literal expectations instead of this frozen-fixture calculation.
    const identities = new Set();
    for (const { column } of observations) {
        const identity = `${column.releaseDate}/${column.sdkVersion}`;
        if (identities.has(identity) || column.releaseDate < '2026-09-07' || column.releaseDate > '2026-09-20') {
            throw new Error('This fixture oracle requires unique day/SDK pairs inside the frozen 14-day window.');
        }
        identities.add(identity);
    }
    return ['time-to-first-render-cold', walkthrough, 'download-size-cold', 'compile-time'].map((key, metricIndex) => {
        const profile = metricIndex === 0 ? startupProfile : 'desktop';
        const coreclrRow = `coreclr/${presets[0]}/${profile}/chrome`;
        const monoRow = `mono/${presets[1]}/${profile}/chrome`;
        const window = [];
        const points = observations.map(({ bucket, column, index }) => {
            const rows = bucket.appMetrics[app]?.[key] ?? {};
            const coreclr = rows[coreclrRow]?.[index] ?? null;
            const mono = flavor === 'default-release' ? null : rows[monoRow]?.[index] ?? null;
            const percent = Number.isFinite(coreclr) && coreclr > 0 && Number.isFinite(mono) && mono > 0
                ? 100 * (coreclr / mono - 1) : null;
            if (percent === null) window.length = 0;
            else {
                window.push(percent);
                if (window.length > 5) window.shift();
            }
            return {
                sdk: column.sdkVersion, vmr: column.vmrGitHash, bucket: bucket.path, columnIndex: index,
                sdkHash: column.sdkGitHash, runtimeHash: column.runtimeGitHash,
                sdkCommitDateTime: column.sdkCommitDateTime, vmrCommitDateTime: column.vmrCommitDateTime,
                runtimePackVersion: column.runtimePackVersion,
                runtimeCommitDate: column.runtimeCommitDateTime?.slice(0, 10) ?? null,
                mono, coreclr, percent, count: window.length,
                average: window.length ? window.reduce((a, b) => a + b, 0) / window.length : null,
            };
        });
        return { key, profile, coreclrRow, monoRow, points, latest: points.filter(point => point.percent !== null).at(-1) ?? null };
    });
}

export async function routeFocusFixture(page, fixture = focusFixture()) {
    await routeLocalNavigation(page);
    const resources = fixtureResources(fixture);
    await page.route('**/data/views/**', route => {
        const key = new URL(route.request().url()).pathname.split('/data/views/')[1];
        if (!resources.has(key)) return route.fulfill({ status: 404, body: `Fixture has no ${key}` });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(resources.get(key)) });
    });
}
