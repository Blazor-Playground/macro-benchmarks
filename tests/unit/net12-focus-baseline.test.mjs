import assert from 'node:assert/strict';
import { test } from 'node:test';
import { focusFixture, monoGaFixture, publicationFor } from '../helpers/focus-fixture.mjs';
import { buildFocusReport } from '../../src/bench-viewer/wwwroot/chart/focus-data.js';
import { focusChartModel } from '../../src/bench-viewer/wwwroot/chart/focus-chart.js';
import { focusPointDetail } from '../../src/bench-viewer/wwwroot/chart/focus-chart.js';

const app = 'semi-avalonia';
const now = new Date('2026-09-20T12:00:00Z');
const flavors = ['release-release', 'default-release', 'r2r-release', 'r2r-aot'];
const report = (publication, flavor = 'release-release', startupProfile = 'mobile', range = '14d', date = now) =>
    buildFocusReport(publication, app, range, date, { flavor, startupProfile });

function removeRows(publication, matches) {
    for (const bucket of publication.buckets) {
        for (const rows of Object.values(bucket.metrics)) {
            for (const key of Object.keys(rows)) if (matches(key)) delete rows[key];
        }
    }
}

test('native baseline labels and row metadata are effective across all flavors and startup profiles', () => {
    const publication = publicationFor(app);
    const expectations = {
        'release-release': {
            coreclr: 'native-relink', mono: 'native-relink',
            labels: ['CoreCLR interp (native-relink)', 'Mono publish (native-relink)'], ready: true,
        },
        'default-release': {
            coreclr: 'default-publish', mono: 'native-relink',
            labels: ['CoreCLR publish', 'Mono .NET11 publish (native-relink)'], ready: false,
        },
        'r2r-release': {
            coreclr: 'aot', mono: 'native-relink',
            labels: ['CoreCLR publish/R2R', 'Mono publish (native-relink)'], ready: true,
        },
        'r2r-aot': {
            coreclr: 'aot', mono: 'aot',
            labels: ['CoreCLR publish/R2R', 'Mono publish/AOT'], ready: true,
        },
    };
    for (const flavor of flavors) {
        for (const profile of ['desktop', 'mobile']) {
            const result = report(publication, flavor, profile);
            assert.equal(result.cohort.baselinePreset, 'native-relink');
            assert.equal(result.cohort.usesBaseline, flavor !== 'r2r-aot');
            const { coreclr, mono, labels, ready } = expectations[flavor];
            for (const metric of result.metrics) {
                const effectiveProfile = metric.id === 'startup' ? profile : 'desktop';
                assert.equal(metric.coreclrRowKey, `coreclr/${coreclr}/${effectiveProfile}/chrome`);
                assert.equal(metric.monoRowKey, `mono/${mono}/${effectiveProfile}/chrome`);
                assert.deepEqual([metric.coreclrLabel, metric.monoLabel], labels);
                assert.equal(metric.status, ready ? 'ready' : 'incomplete-pair');
                if (!ready) {
                    assert.equal(metric.latest, null);
                    assert(metric.points.every(point => point.coreclr === null && point.mono === null));
                }
                assert(metric.description.includes(result.cohort.baselineDescription));
                assert.deepEqual(focusChartModel(metric, false, false).series.map(series => series.label), labels);
            }
        }
    }
    const mobile = report(publication);
    const desktop = report(publication, 'release-release', 'desktop');
    assert.deepEqual(mobile.metrics.slice(1), desktop.metrics.slice(1));
    assert.equal(mobile.metrics[0].latest.coreclr, 142090);
    assert.equal(mobile.metrics[0].latest.mono, 26031);
    assert.equal(desktop.metrics[0].latest.coreclr, 64010);
    assert.equal(desktop.metrics[0].latest.mono, 6939);
});

for (const row of ['mono/no-workload/desktop/firefox', 'coreclr/no-workload/mobile/chrome']) {
    for (const value of [null, 123]) {
        test(`${row} with ${value} values retains no-workload app-wide, even outside the date window`, () => {
            const publication = publicationFor(app);
            const bucket = publication.buckets[0];
            bucket.metrics['compile-time'][row] = bucket.header.columns.map(() => value);
            const date = new Date('2026-09-26T12:00:00Z');
            for (const range of ['14d', '1m']) {
                for (const flavor of flavors) {
                    for (const profile of ['mobile', 'desktop']) {
                        const result = report(publication, flavor, profile, range, date);
                        assert.equal(result.cohort.baselinePreset, 'no-workload');
                        for (const metric of result.metrics) {
                            assert.equal(metric.coreclrPreset, flavor === 'release-release' ? 'no-workload'
                                : flavor === 'default-release' ? 'default-publish' : 'aot');
                            assert.equal(metric.monoPreset, flavor === 'r2r-aot' ? 'aot' : 'no-workload');
                            assert(!metric.coreclrLabel.includes('native-relink'));
                            assert(!metric.monoLabel.includes('native-relink'));
                            if (flavor === 'r2r-aot') {
                                assert.equal(metric.status, 'ready');
                            } else {
                                assert.equal(metric.latest, null);
                                assert(metric.points.every(point => point.percent === null));
                                assert(metric.points.every(point => point.mono === null));
                                if (flavor === 'release-release' || flavor === 'default-release') {
                                    assert(metric.points.every(point => point.coreclr === null));
                                }
                            }
                        }
                    }
                }
            }
        });
    }
}

test('no-workload holes and a missing individual metric row never acquire native values', () => {
    const fixture = focusFixture();
    const publication = publicationFor('havit-bootstrap', fixture);
    for (const bucket of publication.buckets) {
        for (const rows of Object.values(bucket.metrics)) {
            for (const [key, values] of Object.entries(rows)) {
                if (key.includes('/no-workload/')) rows[key.replace('/no-workload/', '/native-relink/')] = values.map(() => 999999);
            }
        }
        delete bucket.metrics['compile-time']['coreclr/no-workload/desktop/chrome'];
    }
    const rows = publication.buckets[1].metrics['time-to-first-render-cold'];
    rows['coreclr/no-workload/mobile/chrome'][14] = null;
    rows['mono/no-workload/mobile/chrome'][13] = null;
    const result = buildFocusReport(publication, 'havit-bootstrap', '14d', now, { flavor: 'release-release', startupProfile: 'mobile' });
    assert.equal(result.cohort.baselinePreset, 'no-workload');
    const startup = result.metrics[0];
    assert.equal(startup.latest.observation.columnIndex, 12);
    assert.equal(startup.hasNewerIncomplete, true);
    assert.equal(startup.points.at(-1).coreclr, null);
    assert.equal(startup.points.at(-1).percentWindow, null);
    assert.equal(startup.points.at(-2).mono, null);
    assert.equal(result.metrics[3].status, 'incomplete-pair');
    assert(result.metrics[3].points.every(point => point.coreclr === null));
});

test('neither baseline preset means unavailable publish slots, not an AOT substitute', () => {
    const publication = publicationFor(app);
    removeRows(publication, key => key.includes('/native-relink/'));
    for (const flavor of ['release-release', 'default-release', 'r2r-release']) {
        const result = report(publication, flavor);
        assert.equal(result.cohort.baselinePreset, null);
        if (flavor !== 'default-release') {
            assert.match(result.cohort.baselineDescription, /neither no-workload nor native-relink/);
        }
        assert(result.metrics.every(metric => metric.latest === null));
        assert(result.metrics.every(metric => metric.points.every(point => point.mono === null)));
    }
    const aot = report(publication, 'r2r-aot');
    assert.equal(aot.cohort.usesBaseline, false);
    assert(aot.metrics.every(metric => metric.status === 'ready'));
    assert(aot.metrics.every(metric => metric.coreclrPreset === 'aot' && metric.monoPreset === 'aot'));
});

test('one native runtime stays one-sided; explicit R2R and Mono AOT never borrow native rows', () => {
    for (const preset of ['native-relink', 'aot']) {
        const publication = publicationFor(app);
        removeRows(publication, key => key.startsWith(`coreclr/${preset}/`));
        const result = report(publication, preset === 'aot' ? 'r2r-release' : 'release-release');
        assert.equal(result.cohort.baselinePreset, 'native-relink');
        for (const metric of result.metrics) {
            assert.equal(metric.status, 'incomplete-pair');
            assert.equal(metric.latest, null);
            assert.match(metric.message, /CoreCLR .* measurements are missing/);
            assert(metric.points.every(point => point.coreclr === null && point.percent === null));
            assert(metric.points.some(point => point.mono > 0));
        }
    }
    const publication = publicationFor(app);
    removeRows(publication, key => key.startsWith('mono/aot/'));
    const result = report(publication, 'r2r-aot');
    assert(result.metrics.every(metric => metric.status === 'incomplete-pair' && metric.latest === null));
    assert(result.metrics.every(metric => metric.points.every(point => point.mono === null)));
});

test('missing native mobile or Chromium rows never borrow desktop or Firefox measurements', () => {
    const publication = publicationFor(app);
    removeRows(publication, key => key.includes('/native-relink/mobile/'));
    for (const flavor of ['release-release', 'r2r-release']) {
        const mobile = report(publication, flavor);
        assert.equal(mobile.cohort.baselinePreset, 'native-relink');
        assert.equal(mobile.metrics[0].latest, null);
        assert(mobile.metrics.slice(1).every(metric => metric.status === 'ready'));
        assert(report(publication, flavor, 'desktop').metrics.every(metric => metric.status === 'ready'));
    }
    removeRows(publication, key => key.includes('/native-relink/') && key.endsWith('/chrome'));
    const firefoxOnly = report(publication, 'release-release', 'desktop');
    assert.equal(firefoxOnly.cohort.baselinePreset, 'native-relink');
    assert(firefoxOnly.metrics.every(metric => metric.status === 'unsupported-cohort'));
    assert(firefoxOnly.metrics.every(metric => metric.points.every(point => point.coreclr === null && point.mono === null)));
});

test('Uno shows its native Mono observations but never a fabricated CoreCLR comparison', () => {
    for (const flavor of flavors) {
        const result = buildFocusReport(publicationFor('uno-gallery'), 'uno-gallery', '14d', now, { flavor, startupProfile: 'mobile' });
        assert.equal(result.cohort.baselinePreset, 'native-relink');
        for (const metric of result.metrics) {
            assert.equal(metric.latest, null);
            assert.equal(metric.comparison, null);
            assert.equal(metric.averageComparison, null);
            assert(metric.points.every(point => point.coreclr === null));
            if (flavor === 'default-release') {
                assert.equal(metric.status, 'incomplete-pair');
                assert(metric.points.every(point => point.mono === null));
                assert.match(metric.message, /Both CoreCLR publish and Mono \.NET11 publish/);
            } else if (flavor !== 'r2r-aot') {
                assert.equal(metric.status, 'incomplete-pair');
                assert(metric.points.some(point => point.mono > 0));
                assert.match(metric.message, /CoreCLR .* measurements are missing/);
            } else {
                assert.equal(metric.status, 'unsupported-cohort');
                assert(metric.points.every(point => point.mono === null));
            }
        }
    }
});

test('ineligible-only buckets cannot change the SDK12 app baseline', () => {
    const publication = publicationFor(app);
    const custom = structuredClone(publication.buckets[0]);
    custom.path = 'custom-only';
    custom.header.columns.forEach(column => { column.isRuntimeCustomBuild = true; });
    custom.metrics['compile-time']['mono/no-workload/mobile/chrome'] = custom.header.columns.map(() => 1);
    publication.buckets.push(custom);
    assert.equal(report(publication).cohort.baselinePreset, 'native-relink');
});

test('missing Mono12 uses matching GA11 rows without adding GA dates to SDK12 history', () => {
    const fixture = monoGaFixture();
    for (const bucket of fixture.buckets.slice(0, -1)) {
        for (const rows of Object.values(bucket.appMetrics['havit-bootstrap'])) {
            for (const [key, values] of Object.entries(rows)) if (key.startsWith('mono/')) values.fill(null);
        }
    }
    for (const flavor of flavors) {
        for (const startupProfile of ['desktop', 'mobile']) {
            const result = buildFocusReport(publicationFor('havit-bootstrap', fixture), 'havit-bootstrap', '14d', now,
                { flavor, startupProfile });
            for (const metric of result.metrics) {
                assert.equal(metric.status, 'ready');
                const expected = (flavor === 'r2r-aot' ? 300 : 100) + (metric.id === 'startup' && startupProfile === 'mobile' ? 100 : 0);
                assert.equal(metric.latest.mono, expected);
                assert.equal(metric.latest.monoBaseline.sdkVersion, '11.0.100');
                assert.equal(metric.latest.monoBaseline.day, '2026-09-01');
                assert.equal(metric.latest.monoWindow.count, 1, 'one GA measurement is not five measurements');
                assert.equal(metric.latest.monoWindow.lastSdk, '11.0.100');
                assert(metric.points.every(p => p.observation.sdkVersion.startsWith('12.')));
                assert.equal(metric.comparison.value, 100 * (metric.latest.coreclr / expected - 1));
            }
        }
    }
});

test('default publish always uses Mono .NET11 GA even when matching Mono12 rows exist', () => {
    const fixture = monoGaFixture();
    for (const bucket of fixture.buckets.slice(0, -1)) {
        for (const rows of Object.values(bucket.appMetrics['havit-bootstrap'])) {
            for (const [key, values] of Object.entries(rows)) {
                if (key.startsWith('mono/no-workload/')) values.fill(9999);
            }
        }
    }
    const result = buildFocusReport(publicationFor('havit-bootstrap', fixture), 'havit-bootstrap', '14d', now,
        { flavor: 'default-release', startupProfile: 'mobile' });
    for (const metric of result.metrics) {
        const expected = metric.id === 'startup' ? 200 : 100;
        assert.equal(metric.coreclrPreset, 'default-publish');
        assert.equal(metric.monoPreset, 'no-workload');
        assert.equal(metric.latest.mono, expected);
        assert.equal(metric.latest.monoBaseline.sdkVersion, '11.0.100');
        assert(metric.points.every(point => point.mono === expected));
        assert(metric.points.every(point => point.monoBaseline?.sdkVersion === '11.0.100'));
        assert(metric.points.every(point => point.mono !== 9999));
    }
});

test('valid Mono12 wins, invalid values do not fall back, and comparison windows reset at transition', () => {
    const fixture = monoGaFixture();
    const rows = fixture.buckets[1].appMetrics['havit-bootstrap']['time-to-first-render-cold'];
    const original = rows['mono/no-workload/mobile/chrome'][12];
    rows['mono/no-workload/mobile/chrome'][13] = 0;
    rows['mono/no-workload/mobile/chrome'][14] = null;
    const startup = buildFocusReport(publicationFor('havit-bootstrap', fixture), 'havit-bootstrap', '14d', now).metrics[0];
    assert.equal(startup.points.at(-3).mono, original);
    assert.equal(startup.points.at(-3).monoBaseline, undefined);
    assert.equal(startup.points.at(-2).mono, 0);
    assert.equal(startup.points.at(-2).monoBaseline, undefined);
    assert.equal(startup.latest.mono, 200);
    assert.equal(startup.latest.percentWindow.count, 1);
    const detail = focusPointDetail(startup, startup.latest, false);
    assert(detail.sections.some(s => s.title === 'Mono .NET11 GA baseline' && s.rows.some(r => r.value === '11.0.100')));
});

test('latest valid GA measurement excludes previews, custom builds and wrong-profile rows', () => {
    const fixture = monoGaFixture();
    const ga = fixture.buckets.at(-1);
    ga.header.columns.push(
        { ...ga.header.columns[0], sdkVersion: '11.0.101', releaseDate: '2026-09-02', runtimePackVersion: '11.0.1' },
        { ...ga.header.columns[0], sdkVersion: '11.0.102-preview.1', releaseDate: '2026-09-03' },
        { ...ga.header.columns[0], sdkVersion: '11.0.103', releaseDate: '2026-09-04', isRuntimeCustomBuild: true });
    for (const rows of Object.values(ga.appMetrics['havit-bootstrap'])) {
        for (const values of Object.values(rows)) values.push(500, 700, 900);
    }
    for (const bucket of fixture.buckets.slice(0, -1)) {
        for (const rows of Object.values(bucket.appMetrics['havit-bootstrap'])) {
            for (const [key, values] of Object.entries(rows)) if (key.startsWith('mono/')) values.fill(null);
        }
    }
    const publication = publicationFor('havit-bootstrap', fixture);
    let metric = buildFocusReport(publication, 'havit-bootstrap', '14d', now).metrics[0];
    assert.equal(metric.latest.mono, 500);
    assert.equal(metric.latest.monoBaseline.sdkVersion, '11.0.101');
    delete ga.appMetrics['havit-bootstrap']['time-to-first-render-cold']['mono/no-workload/mobile/chrome'];
    metric = buildFocusReport(publicationFor('havit-bootstrap', fixture), 'havit-bootstrap', '14d', now).metrics[0];
    assert.equal(metric.latest, null, 'desktop and Firefox cannot replace the selected mobile/Chromium row');
});

test('point details keep separate main and GA-baseline environments; older records stay unknown', () => {
    const fixture = monoGaFixture();
    const latest = fixture.buckets[1];
    const key = 'time-to-first-render-cold';
    latest.appMetrics['havit-bootstrap'][key]['mono/no-workload/mobile/chrome'][14] = null;
    latest.environments = { 'havit-bootstrap': { [key]: {
        'coreclr/aot/mobile/chrome': latest.header.columns.map(() => [
            { os: 'Ubuntu 24.04', arch: 'arm64', cpu: 'Arm Neoverse-N1 (0x41:0xd0c r3p1)' },
            { os: 'Ubuntu 24.04', arch: 'arm64', cpu: 'Microsoft Azure Cobalt 100 (0x6d:0xd49 r0p0)' },
        ]),
    } } };
    const ga = fixture.buckets.at(-1);
    ga.environments = { 'havit-bootstrap': { [key]: {
        'mono/no-workload/mobile/chrome': [[{ os: 'Ubuntu 22.04', arch: 'x64' }]],
    } } };
    const metric = buildFocusReport(publicationFor('havit-bootstrap', fixture), 'havit-bootstrap', '14d', now).metrics[0];
    const environment = focusPointDetail(metric, metric.latest, false).sections.find(section => section.title === 'Environment');
    assert(environment.rows.some(row => row.label === 'CoreCLR architecture' && row.value === 'arm64'));
    assert(environment.rows.some(row => row.label === 'CoreCLR CPU'
        && row.value === 'Arm Neoverse-N1 (0x41:0xd0c r3p1); Microsoft Azure Cobalt 100 (0x6d:0xd49 r0p0)'));
    assert(environment.rows.some(row => row.label === 'Mono OS' && row.value === 'Ubuntu 22.04'));
    assert(environment.rows.some(row => row.label === 'Mono CPU' && row.value === 'Not recorded'));
    const old = focusPointDetail(metric, metric.points[0], false).sections.find(section => section.title === 'Environment');
    assert(old.rows.every(row => row.value === 'Not recorded'));
});
