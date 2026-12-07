import { RUNTIME_COLORS } from './constants.js';
import { formatFocusValue, isPositive, percentVsMono, signedPercent } from './focus-data.js';
import { DEFAULT_FOCUS_GRAPH_VISIBILITY } from './focus-selection.js';
import type {
    FocusFixedReference,
    FocusGraphVisibility,
    FocusMetricExperimentOverlay,
    FocusMetricReport,
    FocusPoint,
    FocusSeries,
    FocusWindow,
} from './focus-types.js';

export interface ComparisonObservation {
    sdkVersion: string;
    day: string;
    sdkGitHash: string | null;
    sdkCommitDateTime: string | null;
    runtimeGitHash: string | null;
    runtimePackVersion: string | null;
    runtimeCommitDateTime: string | null;
    vmrGitHash: string | null;
    vmrCommitDateTime: string | null;
    runtimeCommitAuthor: string | null;
    runtimeCommitMessage: string | null;
    measuredAt: string | null;
    sourceId: string | null;
}
export type ComparisonPoint = Omit<FocusPoint, 'observation'> & {
    observation: ComparisonObservation;
    monoBaselineNote?: string;
    monoFixed?: boolean;
};
export function baselineSourceTooltip(
    point: Pick<ComparisonPoint, 'baselineSources' | 'coreclrBefore'>,
    series: FocusSeries,
): string[] {
    if (!point.baselineSources) return [];
    const hasCoreclrBefore = point.coreclrBefore !== undefined;
    const sources = series === 'mono' ? [point.baselineSources.mono] :
        series === 'coreclrBefore' ? [point.baselineSources.coreclr] :
            series === 'coreclr' ? [hasCoreclrBefore ? undefined : point.baselineSources.coreclr] :
                hasCoreclrBefore ? [point.baselineSources.mono] :
                    [point.baselineSources.mono, point.baselineSources.coreclr];
    return sources.flatMap(source => source ? [
        `${source.repo ? source.repo + ' ' : ''}${source.ref.replace('refs/remotes/origin/', '')} ${source.commit.slice(0, 12)}; SDK ${source.sdk ?? 'Not recorded'}; ${source.tfm ?? 'TFM Not recorded'}`,
    ] : []);
}
export type ComparisonMetric = Pick<FocusMetricReport, 'id' | 'title' | 'unit' | 'divisor' | 'coreclrLabel' | 'monoLabel'
    | 'comparisonLabel' | 'coreclrBeforeLabel' | 'fixedReference' | 'experiment'> & {
    points: ComparisonPoint[];
};
export interface FocusHorizontalLine {
    key: 'exp-coreclr' | 'exp-coreclr-eager' | 'exp-mono' | 'exp-percent';
    axis: 'y' | 'comparison';
    value: number;
    rawValue: number;
    color: string;
    dash: readonly number[];
    width: number;
    label: string;
}
export interface FocusDetailRow { label: string; value: string; href?: string }
export interface FocusDetailSection { title: string; rows: FocusDetailRow[] }
export interface FocusPointDetail {
    title: string;
    subtitle: string;
    sections: FocusDetailSection[];
}

export const FOCUS_BAND_OPACITY = 0.2;
const SERIES: ReadonlyArray<{ key: FocusSeries; label: string; color: string; axis: string }> = [
    { key: 'coreclr', label: 'CoreCLR', color: RUNTIME_COLORS.coreclr, axis: 'y' },
    { key: 'mono', label: 'Mono', color: RUNTIME_COLORS.mono, axis: 'y' },
    { key: 'percent', label: 'CoreCLR vs Mono (%)', color: '#7b4bc4', axis: 'comparison' },
];

function windowFor(point: ComparisonPoint, series: FocusSeries): FocusWindow | null {
    if (series === 'coreclrBefore') return null;
    if (series === 'coreclr') return point.coreclrWindow;
    if (series === 'mono') return point.monoWindow;
    return point.percentWindow;
}

function rawValue(point: ComparisonPoint, series: FocusSeries): number | null {
    if (series === 'percent') return point.percent;
    const value = point[series] ?? null;
    return isPositive(value) ? value : null;
}

function commitRow(label: string, hash: string | null, repository: string): FocusDetailRow {
    const value = hash || 'Not recorded';
    return {
        label, value,
        ...(/^[a-f0-9]{40}$/i.test(value) ? { href: `https://github.com/${repository}/commit/${value}` } : {}),
    };
}

function utcTimestamp(value: string): string {
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) return value;
    return parsed.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

function windowDetail(window: FocusWindow, metric: ComparisonMetric, percentage = false): string {
    const format = (value: number) => percentage ? signedPercent(value) : formatFocusValue(value, metric);
    return `Mean ${format(window.mean)}; min ${format(window.min)}; max ${format(window.max)} · ${window.count}/5 points · ${window.firstDay} to ${window.lastDay}`;
}

export function focusPointDetail(metric: ComparisonMetric, point: ComparisonPoint, averaged: boolean): FocusPointDetail {
    const coreclrValue = metric.fixedReference ? metric.fixedReference.value : point.coreclr;
    const measurementRows: FocusDetailRow[] = [
        { label: metric.coreclrLabel, value: formatFocusValue(coreclrValue, metric) },
        { label: metric.monoLabel, value: formatFocusValue(point.mono, metric) },
    ];
    if (metric.coreclrBeforeLabel) {
        measurementRows.push({ label: metric.coreclrBeforeLabel, value: formatFocusValue(point.coreclrBefore ?? null, metric) });
    }
    measurementRows.push({
        label: metric.comparisonLabel ?? 'CoreCLR vs Mono',
        value: point.percent === null ? 'Not available' : signedPercent(point.percent),
    });
    if (point.issue) measurementRows.push({ label: 'Data note', value: point.issue });
    if (averaged) {
        if (point.coreclrWindow) measurementRows.push({ label: `${metric.coreclrLabel} window`, value: windowDetail(point.coreclrWindow, metric) });
        if (point.monoWindow) measurementRows.push({ label: `${metric.monoLabel} window`, value: windowDetail(point.monoWindow, metric) });
        if (point.percentWindow) measurementRows.push({ label: 'Comparison window', value: windowDetail(point.percentWindow, metric, true) });
    }

    const observation = point.observation;
    const hasCoreclrBefore = point.coreclrBefore !== undefined;
    const observationIsCoreclrAnchor = point.baselineSources !== undefined && !hasCoreclrBefore;
    const sections: FocusDetailSection[] = [
        { title: 'Measurement', rows: measurementRows },
        { title: observationIsCoreclrAnchor ? 'SDK (CoreCLR comparison anchor)' : 'SDK', rows: [
            { label: 'Version', value: observation.sdkVersion },
            { label: 'Build day', value: `${observation.day} (UTC)` },
            { label: 'SDK commit date', value: observation.sdkCommitDateTime
                ? utcTimestamp(observation.sdkCommitDateTime) : 'Not recorded' },
            commitRow('SDK commit', observation.sdkGitHash, 'dotnet/sdk'),
            ...(observation.vmrGitHash ? [
                { label: 'VMR commit date', value: observation.vmrCommitDateTime
                    ? utcTimestamp(observation.vmrCommitDateTime) : 'Not recorded' },
                commitRow('VMR commit', observation.vmrGitHash, 'dotnet/dotnet'),
            ] : []),
        ] },
        { title: observationIsCoreclrAnchor ? 'Runtime (CoreCLR comparison anchor)' : 'Runtime', rows: [
            { label: 'Runtime pack', value: observation.runtimePackVersion || 'Not recorded' },
            { label: 'Runtime commit date', value: observation.runtimeCommitDateTime
                ? utcTimestamp(observation.runtimeCommitDateTime) : 'Not recorded' },
            { label: 'Author', value: observation.runtimeCommitAuthor || 'Not recorded' },
            { label: 'Subject', value: observation.runtimeCommitMessage || 'Not recorded' },
            commitRow('Runtime commit', observation.runtimeGitHash, 'dotnet/runtime'),
        ] },
    ];
    if (point.baselineSources) {
        for (const runtime of ['mono', 'coreclr'] as const) {
            const source = point.baselineSources[runtime];
            const title = runtime === 'mono' ? 'Mono runtime source'
                : hasCoreclrBefore ? 'CoreCLR before runtime source' : 'CoreCLR runtime source';
            sections.push({ title, rows: source ? [
                { label: 'Repository', value: source.repo ?? 'dotnet/runtime' },
                { label: 'Source ref', value: source.ref },
                { label: 'SDK', value: source.sdk ?? 'Not recorded' },
                { label: 'Target framework', value: source.tfm ?? 'Not recorded' },
                { label: 'Runtime pack', value: source.runtimePackVersion ?? 'Not recorded' },
                { label: 'Runtime commit date', value: source.committedAt ? utcTimestamp(source.committedAt) : 'Not recorded' },
                { label: 'Author', value: source.commitAuthor || 'Not recorded' },
                { label: 'Subject', value: source.commitMessage || 'Not recorded' },
                commitRow('Runtime commit', source.commit, source.repo ?? 'dotnet/runtime'),
            ] : [{ label: 'Source', value: 'Not recorded' }] });
        }
    }
    const observationRows: FocusDetailRow[] = [];
    sections.push({ title: 'Environment', rows: (['coreclr', 'mono'] as const).flatMap(runtime => {
        const environments = point.environments?.[runtime];
        const label = runtime === 'coreclr' ? 'CoreCLR' : 'Mono';
        const values = (key: 'os' | 'arch') => environments?.length
            ? [...new Set(environments.map(env => env[key]))].join('; ') : 'Not recorded';
        return [{ label: `${label} OS`, value: values('os') }, { label: `${label} architecture`, value: values('arch') }];
    }) });
    if (point.monoBaseline) {
        const baseline = point.monoBaseline;
        sections.push({ title: 'Mono .NET11 GA baseline', rows: [
            { label: 'SDK', value: baseline.sdkVersion },
            { label: 'Release day', value: `${baseline.day} (UTC)` },
            { label: 'Runtime pack', value: baseline.runtimePackVersion || 'Not recorded' },
            commitRow('SDK commit', baseline.sdkGitHash, 'dotnet/sdk'),
            commitRow('Runtime commit', baseline.runtimeGitHash, 'dotnet/runtime'),
        ] });
    }
    if (observation.measuredAt) observationRows.push({ label: 'Measured at', value: utcTimestamp(observation.measuredAt) });
    if (observation.sourceId) observationRows.push({ label: 'Observation ID', value: observation.sourceId });
    if (observationRows.length) sections.push({ title: 'Observation', rows: observationRows });
    if (metric.fixedReference) {
        const reference = metric.fixedReference;
        sections.push({ title: 'Fixed reference', rows: [
            { label: reference.label, value: reference.value === null ? 'Not available' : formatFocusValue(reference.value, metric) },
            { label: 'Measured at', value: utcTimestamp(reference.measuredAt) },
            { label: 'SDK', value: reference.sdkVersion },
            commitRow('Runtime commit', reference.commit, 'dotnet/runtime'),
            ...(reference.rounds === null ? [] : [{ label: 'Rounds', value: reference.rounds.toString() }]),
        ] });
    }
    if (metric.experiment && (isPositive(metric.experiment.coreclrValue) || isPositive(metric.experiment.monoValue))) {
        const exp = metric.experiment;
        const delta = percentVsMono(exp.coreclrValue, point.coreclr);
        sections.push({ title: `Experiment overlay (${exp.experimentId})`, rows: [
            { label: `${exp.shortLabel} (${exp.coreclrPreset})`, value: formatFocusValue(exp.coreclrValue, metric) },
            ...(isPositive(exp.coreclrEagerValue ?? null)
                ? [{ label: `${exp.shortLabel} eager`, value: formatFocusValue(exp.coreclrEagerValue ?? null, metric) }]
                : []),
            ...(isPositive(exp.monoValue) ? [{ label: `Exp Mono (${exp.monoPreset ?? 'control'})`, value: formatFocusValue(exp.monoValue, metric) }] : []),
            { label: 'vs selected CoreCLR point', value: delta === null ? 'Not available' : signedPercent(delta) },
            ...(exp.replicas !== null ? [{ label: 'Replicas pooled', value: String(exp.replicas) }] : []),
        ] });
    }
    return {
        title: metric.title,
        subtitle: `${observation.sdkVersion} · ${observation.day} (UTC)`,
        sections,
    };
}

export function buildExperimentHorizontalLines(
    metric: Pick<ComparisonMetric, 'unit' | 'divisor' | 'experiment'>,
    visibility: FocusGraphVisibility,
): FocusHorizontalLine[] {
    const exp: FocusMetricExperimentOverlay | undefined = metric.experiment;
    if (!exp) return [];
    const lines: FocusHorizontalLine[] = [];
    if (visibility.measurements) {
        if (isPositive(exp.coreclrValue)) {
            lines.push({
                key: 'exp-coreclr',
                axis: 'y',
                value: exp.coreclrValue / metric.divisor,
                rawValue: exp.coreclrValue,
                color: '#0d9488',
                dash: [7, 4],
                width: 2.2,
                label: `${exp.shortLabel}: ${formatFocusValue(exp.coreclrValue, metric)}`,
            });
        }
        if (isPositive(exp.coreclrEagerValue ?? null)) {
            lines.push({
                key: 'exp-coreclr-eager',
                axis: 'y',
                value: exp.coreclrEagerValue! / metric.divisor,
                rawValue: exp.coreclrEagerValue!,
                color: '#0284c7',
                dash: [3, 3],
                width: 2.0,
                label: `${exp.shortLabel} eager: ${formatFocusValue(exp.coreclrEagerValue!, metric)}`,
            });
        }
        if (isPositive(exp.monoValue)) {
            lines.push({
                key: 'exp-mono',
                axis: 'y',
                value: exp.monoValue / metric.divisor,
                rawValue: exp.monoValue,
                color: '#d97706',
                dash: [3, 4],
                width: 1.7,
                label: `Exp Mono: ${formatFocusValue(exp.monoValue, metric)}`,
            });
        }
    }
    if (visibility.percentage && exp.percentValue !== null && Number.isFinite(exp.percentValue)) {
        lines.push({
            key: 'exp-percent',
            axis: 'comparison',
            value: exp.percentValue,
            rawValue: exp.percentValue,
            color: '#0d9488',
            dash: [7, 4],
            width: 2.1,
            label: `${exp.shortLabel} vs Mono: ${signedPercent(exp.percentValue)}`,
        });
    }
    return lines;
}

export function focusChartModel(metric: ComparisonMetric, averaged: boolean, showBands: boolean, visibility: FocusGraphVisibility = DEFAULT_FOCUS_GRAPH_VISIBILITY) {
    const configurations = metric.coreclrBeforeLabel
        ? [...SERIES, { key: 'coreclrBefore' as const, label: metric.coreclrBeforeLabel, color: '#72a5c4', axis: 'y' }]
        : SERIES;
    const series = configurations.filter(config => !(metric.fixedReference && config.key === 'coreclr') &&
        (config.key === 'percent' ? visibility.percentage : visibility.measurements)).map(config => ({
        ...config,
        label: config.key === 'coreclr' ? metric.coreclrLabel : config.key === 'mono' ? metric.monoLabel
            : config.key === 'percent' ? metric.comparisonLabel ?? config.label : config.label,
        data: metric.points.map(point => {
            const raw = rawValue(point, config.key);
            const value = averaged && !(config.key === 'mono' && point.monoFixed)
                ? windowFor(point, config.key)?.mean ?? null : raw;
            return { x: point.position, y: value === null ? null : value / (config.key === 'percent' ? 1 : metric.divisor) };
        }),
        windows: metric.points.map(point => windowFor(point, config.key)),
    }));
    const experimentLines = buildExperimentHorizontalLines(metric, visibility);
    // Keep domains stable across presentation toggles, including lookback-window extrema and experiment overlays.
    let runtimeMax = Math.max(
        metric.fixedReference?.value ?? 0,
        metric.experiment?.coreclrValue ?? 0,
        metric.experiment?.coreclrEagerValue ?? 0,
        metric.experiment?.monoValue ?? 0,
    );
    let percentMin = Math.min(0, metric.experiment?.percentValue ?? 0);
    let percentMax = Math.max(0, metric.experiment?.percentValue ?? 0);
    for (const point of metric.points) {
        for (const key of ['coreclr', 'mono', 'coreclrBefore'] as const) {
            runtimeMax = Math.max(runtimeMax, rawValue(point, key) ?? 0, windowFor(point, key)?.max ?? 0);
        }
        percentMin = Math.min(percentMin, point.percent ?? 0, point.percentWindow?.min ?? 0);
        percentMax = Math.max(percentMax, point.percent ?? 0, point.percentWindow?.max ?? 0);
    }
    const padding = Math.max((percentMax - percentMin) * 0.1, 5);
    return {
        series, bands: averaged && showBands && series.length > 0, bandOpacity: FOCUS_BAND_OPACITY,
        reference: visibility.measurements ? metric.fixedReference ?? null : null,
        experimentLines,
        runtimeMax: Math.max(runtimeMax / metric.divisor * 1.12, 1),
        percentMin: percentMin - padding, percentMax: percentMax + padding,
        xMin: metric.points.length === 1 ? -0.5 : 0,
        xMax: metric.points.length === 1 ? 0.5 : Math.max(metric.points.length - 1, 1),
    };
}

export function fixedReferenceTooltip(reference: FocusFixedReference, metric: Pick<FocusMetricReport, 'unit' | 'divisor'>): string[] {
    return [
        `${reference.label}: ${reference.value === null ? 'Not available' : formatFocusValue(reference.value, metric)}`,
        `Measured ${reference.measuredAt.slice(0, 10)} (UTC)`,
        `Base ${reference.commit.slice(0, 12)}${reference.dirty === true ? ' + local changes' : reference.dirty === null ? ' (source state unknown)' : ''}`,
        ...(reference.rounds === null ? [] : [`Pooled from ${reference.rounds} rounds`]),
    ];
}

interface BandPoint { x: number; min: number; max: number }

export function wrapFocusTooltipText(text: string, maxWidth: number, measure: (text: string) => number): string[] {
    if (!Number.isFinite(maxWidth) || maxWidth <= 0) throw new RangeError('Tooltip width must be finite and positive.');
    const lines: string[] = [];
    let line = '';
    // Keep measurement units with their values when wrapping at word boundaries.
    for (const word of text.match(/\S+(?: (?:ms|s|MiB)\b)?/g) ?? []) {
        const next = line ? `${line} ${word}` : word;
        if (line && measure(next) > maxWidth) {
            lines.push(line);
            line = word;
        } else {
            line = next;
        }
        while (line.length > 1 && measure(line) > maxWidth) {
            let end = 1;
            while (end < line.length && measure(line.slice(0, end + 1)) <= maxWidth) end++;
            lines.push(line.slice(0, end));
            line = line.slice(end);
        }
    }
    if (line) lines.push(line);
    return lines;
}

export function drawFocusBand(ctx: CanvasRenderingContext2D, points: readonly BandPoint[], color: string): void {
    if (points.length < 2) return;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = FOCUS_BAND_OPACITY;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].max);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.max);
    for (const point of [...points].reverse()) ctx.lineTo(point.x, point.min);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8;
    // Only the fill closes. Separate open boundary paths have no vertical end-cap strokes.
    for (const bound of ['min', 'max'] as const) {
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0][bound]);
        for (const point of points.slice(1)) ctx.lineTo(point.x, point[bound]);
        ctx.stroke();
    }
    ctx.restore();
}

export class FocusCharts {
    private readonly charts: ChartInstance[] = [];
    private readonly cleanups: (() => void)[] = [];
    private detailPanel: HTMLElement | null = null;
    private detailSelection: string | null = null;
    private detailReturnFocus: HTMLElement | null = null;

    dispose(): void {
        for (const cleanup of this.cleanups) cleanup();
        this.cleanups.length = 0;
        this.closeDetail(false);
        for (const chart of this.charts) chart.destroy();
        this.charts.length = 0;
    }

    private closeDetail(restoreFocus = true): void {
        this.detailPanel?.remove();
        this.detailPanel = null;
        this.detailSelection = null;
        const target = this.detailReturnFocus;
        this.detailReturnFocus = null;
        if (restoreFocus && target?.isConnected) target.focus();
    }

    showCustomDetail(detail: FocusPointDetail, selection = 'experiment-provenance', eyebrowText = 'EXPERIMENT PROVENANCE', returnFocus: HTMLElement | null = null): void {
        const container = document.querySelector?.('.net12-focus') ?? document.body;
        this.openDetailPanel(detail, selection, eyebrowText, 'focus-detail-title-experiment', returnFocus, container);
    }

    private showDetail(metric: ComparisonMetric, point: ComparisonPoint, averaged: boolean, canvas: HTMLCanvasElement): void {
        const selection = `${metric.id}:${point.position}`;
        const detail = focusPointDetail(metric, point, averaged);
        const container = canvas.closest('.net12-focus') ?? document.body;
        this.openDetailPanel(detail, selection, 'SELECTED GRAPH POINT', `focus-detail-title-${metric.id}`, canvas, container);
    }

    private openDetailPanel(
        detail: FocusPointDetail,
        selection: string,
        eyebrowText: string,
        titleId: string,
        returnFocus: HTMLElement | null,
        container: Element,
    ): void {
        if (this.detailPanel && this.detailSelection === selection) {
            this.closeDetail();
            return;
        }
        this.closeDetail(false);
        const panel = document.createElement('aside');
        panel.className = 'focus-detail-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'false');
        panel.setAttribute('aria-labelledby', titleId);

        const header = document.createElement('div');
        header.className = 'focus-detail-header';
        const heading = document.createElement('div');
        const eyebrow = document.createElement('p');
        eyebrow.className = 'focus-detail-eyebrow';
        eyebrow.textContent = eyebrowText;
        const title = document.createElement('h2');
        title.id = titleId;
        title.textContent = detail.title;
        const subtitle = document.createElement('p');
        subtitle.className = 'focus-detail-subtitle';
        subtitle.textContent = detail.subtitle;
        heading.append(eyebrow, title, subtitle);
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'focus-detail-close';
        close.setAttribute('aria-label', 'Close graph detail panel');
        close.textContent = '×';
        close.addEventListener('click', () => this.closeDetail());
        header.append(heading, close);
        panel.append(header);

        const body = document.createElement('div');
        body.className = 'focus-detail-body';
        for (const detailSection of detail.sections) {
            const section = document.createElement('section');
            const sectionTitle = document.createElement('h3');
            sectionTitle.textContent = detailSection.title;
            const rows = document.createElement('dl');
            rows.className = 'focus-detail-rows';
            for (const row of detailSection.rows) {
                const label = document.createElement('dt');
                label.textContent = row.label;
                const value = document.createElement('dd');
                if (row.href) {
                    value.className = 'focus-detail-hash';
                    const link = document.createElement('a');
                    link.href = row.href;
                    link.target = '_blank';
                    link.rel = 'noopener';
                    link.textContent = row.value;
                    value.append(link);
                } else {
                    value.textContent = row.value;
                }
                rows.append(label, value);
            }
            section.append(sectionTitle, rows);
            body.append(section);
        }
        panel.append(body);
        panel.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                this.closeDetail();
            }
        });
        container.append(panel);
        this.detailPanel = panel;
        this.detailSelection = selection;
        this.detailReturnFocus = returnFocus;
        close.focus();
    }

    render(owner: string, report: { metrics: ComparisonMetric[]; comparisonKind?: 'local' }, averaged: boolean, showBands: boolean, visibility: FocusGraphVisibility = DEFAULT_FOCUS_GRAPH_VISIBILITY): void {
        this.dispose();
        if (!visibility.percentage && !visibility.measurements) return;
        for (const metric of report.metrics) {
            const hasExpOverlay = buildExperimentHorizontalLines(metric, visibility).length > 0;
            if (!hasExpOverlay
                && !(visibility.measurements && isPositive(metric.fixedReference?.value ?? null))
                && !metric.points.some(point =>
                    (visibility.percentage && point.percent !== null)
                    || (visibility.measurements && (isPositive(point.coreclr) || isPositive(point.mono))))) continue;
            const canvas = document.getElementById(`focus-${owner}-${metric.id}`);
            if (!(canvas instanceof HTMLCanvasElement)) throw new Error(`Focus canvas '${metric.id}' was not rendered.`);
            const context = canvas.getContext('2d');
            if (!context) throw new Error(`A canvas context is unavailable for ${metric.title}.`);
            canvas.tabIndex = 0;
            canvas.setAttribute?.('aria-keyshortcuts', 'Enter Space');
            const accessibleLabel = canvas.getAttribute?.('aria-label');
            if (accessibleLabel && !accessibleLabel.includes('Press Enter')) {
                canvas.setAttribute('aria-label', `${accessibleLabel} Click a point to toggle SDK, VMR, and runtime commit details. Press Enter to toggle the latest visible point.`);
            }
            const model = focusChartModel(metric, averaged, showBands, visibility);
            const latestVisibleIndex = (() => {
                for (let index = metric.points.length - 1; index >= 0; index--) {
                    if (model.series.some(series => rawValue(metric.points[index], series.key) !== null)) return index;
                }
                return -1;
            })();
            if (typeof canvas.addEventListener === 'function') {
                const keydown = (event: KeyboardEvent) => {
                    if ((event.key === 'Enter' || event.key === ' ') && latestVisibleIndex >= 0) {
                        event.preventDefault();
                        this.showDetail(metric, metric.points[latestVisibleIndex], averaged, canvas);
                    }
                };
                canvas.addEventListener('keydown', keydown);
                this.cleanups.push(() => canvas.removeEventListener('keydown', keydown));
            }
            const tooltipSize = averaged ? 10 : 12;
            const tooltipPadding = 4;
            const wrapTooltip = (text: string, title = false) => {
                context.save();
                context.font = `${title ? 'bold ' : ''}${tooltipSize}px Arial`;
                // Reserve the native color box and padding, not just the text width.
                const inset = 2 * tooltipPadding + (title ? 0 : tooltipSize + 4);
                const lines = wrapFocusTooltipText(text, Math.max(1, canvas.clientWidth - inset), value => context.measureText(value).width);
                context.restore();
                return lines;
            };
            const plugin = {
                id: 'focusEnvelopes',
                beforeDatasetsDraw(chart: ChartInstance) {
                    const { ctx, chartArea, scales } = chart;
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top);
                    ctx.clip();
                    if (model.bands) {
                        for (const series of model.series) {
                            const scale = scales[series.axis];
                            let segment: BandPoint[] = [];
                            const paint = () => { drawFocusBand(ctx, segment, series.color); segment = []; };
                            series.windows.forEach((window, index) => {
                                if (!window) { paint(); return; }
                                const divisor = series.key === 'percent' ? 1 : metric.divisor;
                                segment.push({
                                    x: scales.x.getPixelForValue(metric.points[index].position),
                                    min: scale.getPixelForValue(window.min / divisor),
                                    max: scale.getPixelForValue(window.max / divisor),
                                });
                            });
                            paint();
                        }
                    }
                    if (visibility.percentage) {
                        const parity = scales.comparison.getPixelForValue(0);
                        ctx.strokeStyle = '#a99abc';
                        ctx.lineWidth = 1;
                        ctx.setLineDash([3, 4]);
                        ctx.beginPath();
                        ctx.moveTo(chartArea.left, parity);
                        ctx.lineTo(chartArea.right, parity);
                        ctx.stroke();
                        ctx.setLineDash([]);
                        ctx.fillStyle = '#765293';
                        ctx.font = '9px sans-serif';
                        ctx.fillText('0% parity', chartArea.left + 4, parity - 4);
                    }
                    if (model.reference?.value !== null && model.reference?.value !== undefined) {
                        const y = scales.y.getPixelForValue(model.reference.value / metric.divisor);
                        ctx.strokeStyle = RUNTIME_COLORS.coreclr;
                        ctx.lineWidth = 2;
                        ctx.setLineDash([6, 4]);
                        ctx.beginPath();
                        ctx.moveTo(chartArea.left, y);
                        ctx.lineTo(chartArea.right, y);
                        ctx.stroke();
                        ctx.setLineDash([]);
                    }
                    ctx.restore();
                },
                afterDatasetsDraw(chart: ChartInstance) {
                    if (model.experimentLines.length === 0) return;
                    const { ctx, chartArea, scales } = chart;
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(chartArea.left, chartArea.top, chartArea.right - chartArea.left, chartArea.bottom - chartArea.top);
                    ctx.clip();
                    const placedPills: number[] = [];
                    for (const line of model.experimentLines) {
                        const scale = scales[line.axis];
                        if (!scale) continue;
                        const y = scale.getPixelForValue(line.value);
                        ctx.strokeStyle = line.color;
                        ctx.lineWidth = line.width;
                        ctx.setLineDash([...line.dash]);
                        ctx.beginPath();
                        ctx.moveTo(chartArea.left, y);
                        ctx.lineTo(chartArea.right, y);
                        ctx.stroke();
                        ctx.setLineDash([]);

                        if (typeof ctx.fillText === 'function' && typeof ctx.measureText === 'function') {
                            ctx.font = '600 9px sans-serif';
                            const textWidth = ctx.measureText(line.label).width;
                            const padX = 5;
                            const pillHeight = 14;
                            const pillWidth = textWidth + padX * 2;
                            const pillX = Math.max(chartArea.left + 4, chartArea.right - pillWidth - 6);
                            let pillY = Math.min(Math.max(chartArea.top + 2, y - pillHeight - 3), chartArea.bottom - pillHeight - 2);
                            for (const usedY of placedPills) {
                                if (Math.abs(pillY - usedY) < pillHeight + 2) {
                                    pillY = Math.min(chartArea.bottom - pillHeight - 2, usedY + pillHeight + 3);
                                }
                            }
                            placedPills.push(pillY);
                            if (typeof ctx.fillRect === 'function') {
                                ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
                                ctx.fillRect(pillX, pillY, pillWidth, pillHeight);
                                if (typeof ctx.strokeRect === 'function') {
                                    ctx.strokeStyle = line.color;
                                    ctx.lineWidth = 1;
                                    ctx.strokeRect(pillX, pillY, pillWidth, pillHeight);
                                }
                            }
                            ctx.fillStyle = line.color;
                            ctx.fillText(line.label, pillX + padX, pillY + 10);
                        }
                    }
                    ctx.restore();
                },
            };
            const config: Record<string, unknown> = {
                type: 'line',
                data: { datasets: model.series.map(series => ({
                    label: series.label, data: series.data, yAxisID: series.axis,
                    borderColor: series.color, backgroundColor: series.color,
                    borderDash: series.key === 'percent' ? [5, 4] : [],
                    borderWidth: 2, pointRadius: metric.points.length === 1 ? 3 : 1.4,
                    pointHoverRadius: 4, tension: 0, spanGaps: false, fill: false,
                })) },
                plugins: [plugin],
                options: {
                    responsive: true, maintainAspectRatio: false, animation: false, parsing: false,
                    interaction: { mode: 'index', intersect: false },
                    onClick: (_event: unknown, elements: { index: number }[]) => {
                        const point = metric.points[elements[0]?.index];
                        if (point) this.showDetail(metric, point, averaged, canvas);
                    },
                    onHover: (_event: unknown, elements: unknown[]) => {
                        canvas.style.cursor = elements.length ? 'pointer' : 'default';
                    },
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            enabled: true,
                            titleFont: { family: 'Arial', size: tooltipSize, lineHeight: averaged ? 1 : 1.1 },
                            bodyFont: { family: 'Arial', size: tooltipSize, lineHeight: averaged ? 1 : 1.1 },
                            padding: tooltipPadding, bodySpacing: 0, titleSpacing: 0, titleMarginBottom: 2,
                            boxWidth: tooltipSize, boxHeight: tooltipSize, boxPadding: 2,
                            callbacks: {
                                title(items: { dataIndex: number }[]) {
                                    const point = metric.points[items[0]?.dataIndex];
                                    return point ? [
                                        point.observation.sdkVersion,
                                        `${metric.fixedReference ? 'Before source' : report.comparisonKind === 'local' ? 'Comparison' : 'SDK'} day ${point.observation.day} (UTC)`,
                                        ...(point.observation.runtimeCommitDateTime
                                            ? [`Runtime pack commit ${point.observation.runtimeCommitDateTime.slice(0, 10)} (UTC)`] : []),
                                    ].flatMap(text => wrapTooltip(text, true)) : [];
                                },
                                label(item: { datasetIndex: number; dataIndex: number }) {
                                    const series = model.series[item.datasetIndex];
                                    const point = metric.points[item.dataIndex];
                                    const raw = rawValue(point, series.key);
                                    const format = (value: number) => series.key === 'percent' ? signedPercent(value) : formatFocusValue(value, metric);
                                    const label = point.monoBaselineNote && series.key === 'mono' ? 'baseline' : 'raw';
                                    const lines = [`${model.series[item.datasetIndex].label} ${label}: ${raw === null ? 'Not available' : format(raw)}`];
                                    if (point.monoBaselineNote && (series.key === 'mono' || series.key === 'percent')) {
                                        lines.push(point.monoBaselineNote);
                                    }
                                    if (point.monoBaseline && (series.key === 'mono' || series.key === 'percent')) {
                                        lines.push(`Mono .NET11 GA SDK ${point.monoBaseline.sdkVersion} (${point.monoBaseline.day})`);
                                    }
                                    lines.push(...baselineSourceTooltip(point, series.key));
                                    const window = windowFor(point, series.key);
                                    if (averaged && window) {
                                        const unit = series.key === 'percent' ? '%' : ` ${metric.unit}`;
                                        const withoutUnit = (value: number) => {
                                            const text = format(value);
                                            return text.endsWith(unit) ? text.slice(0, -unit.length) : text;
                                        };
                                        lines.push(`Mean ${withoutUnit(window.mean)}; min ${withoutUnit(window.min)}; max ${format(window.max)}`);
                                        lines.push(`${window.count}/5 points: ${window.firstDay} to ${window.lastDay}`);
                                        lines.push(`From SDK ${window.firstSdk}`);
                                    }
                                    return lines.flatMap(text => wrapTooltip(text));
                                },
                                footer: (items?: { dataIndex: number }[]) => {
                                    const lines: string[] = [];
                                    if (metric.fixedReference) {
                                        lines.push(...fixedReferenceTooltip(metric.fixedReference, metric));
                                    }
                                    if (metric.experiment) {
                                        const exp = metric.experiment;
                                        if (visibility.measurements && isPositive(exp.coreclrValue)) {
                                            const hovered = metric.points[items?.[0]?.dataIndex ?? -1];
                                            const vsPoint = percentVsMono(exp.coreclrValue, hovered?.coreclr ?? null);
                                            lines.push(
                                                `${exp.shortLabel} (${exp.coreclrPreset}): ${formatFocusValue(exp.coreclrValue, metric)}` +
                                                (vsPoint !== null ? ` (${signedPercent(vsPoint)} vs point)` : ''),
                                            );
                                        }
                                        if (visibility.measurements && isPositive(exp.monoValue)) {
                                            lines.push(`Exp Mono: ${formatFocusValue(exp.monoValue, metric)}`);
                                        }
                                        if (visibility.percentage && exp.percentValue !== null) {
                                            lines.push(`${exp.shortLabel} vs Mono: ${signedPercent(exp.percentValue)}`);
                                        }
                                    }
                                    return lines.flatMap(text => wrapTooltip(text));
                                },
                            },
                        },
                    },
                    scales: {
                        x: {
                            type: 'linear', min: model.xMin, max: model.xMax,
                            title: { display: !!metric.fixedReference, text: 'Before source snapshot date (UTC)', font: { size: 8 } },
                            grid: { display: false },
                            ticks: {
                                stepSize: Math.max(1, Math.ceil((metric.points.length - 1) / 3)),
                                maxRotation: 0, font: { size: 8 },
                                callback(value: number | string) {
                                    return metric.points[Number(value)]?.observation.day.slice(5) ?? '';
                                },
                            },
                        },
                        ...(visibility.measurements ? { y: {
                            type: 'linear', position: 'left', min: 0, max: model.runtimeMax,
                            title: { display: true, text: metric.unit, font: { size: 9 } },
                            grid: { color: '#eceef5' },
                            ticks: { maxTicksLimit: 3, font: { size: 8 } },
                        } } : {}),
                        ...(visibility.percentage ? { comparison: {
                            type: 'linear', position: 'right', min: model.percentMin, max: model.percentMax,
                            title: { display: true, text: 'vs Mono %', color: '#765293', font: { size: 9 } },
                            grid: { drawOnChartArea: false },
                            ticks: { maxTicksLimit: 3, font: { size: 8 }, color: '#765293',
                                callback: (value: number) => `${value > 0 ? '+' : ''}${Number(value.toFixed(1))}%` },
                        } } : {}),
                    },
                },
            };
            this.charts.push(new Chart(context, config));
        }
    }
}
