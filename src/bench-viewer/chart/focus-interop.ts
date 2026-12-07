import { buildFocusReport } from './focus-data.js';
import { FocusCharts } from './focus-chart.js';
import {
    applyExperimentToFocusReport,
    focusExperimentDetail,
    validateFocusExperimentBundle,
    validateFocusExperimentId,
    type FocusExperimentBundle,
} from './focus-experiment.js';
import { FocusLoader } from './focus-loader.js';
import { DEFAULT_FOCUS_GRAPH_VISIBILITY, DEFAULT_FOCUS_SELECTION, focusConfiguration, resolveFocusSelection } from './focus-selection.js';
import { localFocusReport } from './local-focus.js';
import type { FocusFlavor, FocusGraphVisibility, FocusProfile, FocusPublication, FocusRange, FocusReport, FocusSelection } from './focus-types.js';

export class FocusSession {
    private controller: AbortController | null = null;
    private generation = 0;
    private disposed = false;
    private report: FocusReport | null = null;
    private publication: { app: string; data: FocusPublication } | null = null;
    private experimentCache: { id: string; bundle: FocusExperimentBundle } | null = null;

    constructor(
        private readonly loader: FocusLoader,
        private readonly charts: Pick<FocusCharts, 'render' | 'dispose'> & Partial<Pick<FocusCharts, 'showCustomDetail'>> = new FocusCharts(),
        private readonly now: () => Date = () => new Date(),
    ) {}

    async load(
        app: string,
        range: FocusRange,
        force = false,
        selection: FocusSelection = DEFAULT_FOCUS_SELECTION,
        experiment?: { baseUri: string; id: string; presetOverride?: string },
    ): Promise<string> {
        if (this.disposed) throw new Error('This focus view has been disposed.');
        const validExpId = experiment ? validateFocusExperimentId(experiment.id) : null;
        resolveFocusSelection(selection);
        this.controller?.abort();
        const controller = new AbortController();
        this.controller = controller;
        const generation = ++this.generation;
        this.report = null;
        this.charts.dispose();
        try {
            const cached = !force && this.publication?.app === app ? this.publication.data : null;
            if (!cached) this.publication = null;
            if (!validExpId) {
                this.experimentCache = null;
            }
            const cachedExp = validExpId && !force && this.experimentCache?.id === validExpId
                ? this.experimentCache.bundle
                : null;
            if (validExpId && !cachedExp) this.experimentCache = null;

            const fetchBundle = async (): Promise<FocusExperimentBundle | null> => {
                if (!experiment || !validExpId) return null;
                const url = new URL(`data/experiments/${encodeURIComponent(validExpId)}.json`, experiment.baseUri);
                const response = await fetch(url, {
                    ...(force ? { cache: 'no-cache' } : {}),
                    signal: controller.signal,
                });
                if (!response.ok) {
                    throw new Error(
                        `Experiment '${validExpId}' returned HTTP ${response.status}. Verify data/experiments/${validExpId}.json exists.`,
                    );
                }
                return validateFocusExperimentBundle(await response.json(), validExpId);
            };

            const [publication, bundle] = await Promise.all([
                cached ?? this.loader.load(app, controller.signal, force),
                cachedExp ? Promise.resolve(cachedExp) : fetchBundle(),
            ]);
            if (controller.signal.aborted || generation !== this.generation || this.disposed) {
                return JSON.stringify({ status: 'cancelled' });
            }
            const baseReport = buildFocusReport(publication, app, range, this.now(), selection);
            this.report = bundle
                ? applyExperimentToFocusReport(baseReport, bundle, experiment?.presetOverride ?? 'auto')
                : baseReport;
            this.publication = { app, data: publication };
            if (validExpId && bundle) this.experimentCache = { id: validExpId, bundle };
            return JSON.stringify({ status: 'ready', report: this.report });
        } catch (error) {
            if (controller.signal.aborted || this.disposed) return JSON.stringify({ status: 'cancelled' });
            throw error;
        }
    }

    loadExperiment(
        baseUri: string,
        experimentId: string,
        app: string,
        range: FocusRange,
        force = false,
        selection: FocusSelection = DEFAULT_FOCUS_SELECTION,
        presetOverride = 'auto',
    ): Promise<string> {
        return this.load(app, range, force, selection, { baseUri, id: experimentId, presetOverride });
    }

    render(owner: string, averaged: boolean, bands: boolean, visibility: FocusGraphVisibility = DEFAULT_FOCUS_GRAPH_VISIBILITY): void {
        if (this.disposed || !this.report) throw new Error('The focus view has no current report to render.');
        try {
            this.charts.render(owner, this.report, averaged, bands, visibility);
        } catch (error) {
            this.charts.dispose();
            throw error;
        }
    }

    async loadLocal(baseUri: string, startupProfile: FocusProfile, view: 'history' | 'matched' = 'history'): Promise<string> {
        if (this.disposed) throw new Error('This focus view has been disposed.');
        this.controller?.abort();
        const controller = new AbortController();
        this.controller = controller;
        const generation = ++this.generation;
        this.charts.dispose();
        this.publication = null;
        this.experimentCache = null;
        this.report = null;
        try {
            const response = await fetch(new URL('data/local-runtime-comparison.json', baseUri), {
                cache: 'no-store', signal: controller.signal,
            });
            if (!response.ok) throw new Error(`Local comparison data returned HTTP ${response.status}. Copy a dashboard.json bundle into the local viewer first.`);
            const result = localFocusReport(await response.json(), startupProfile, view);
            if (controller.signal.aborted || generation !== this.generation || this.disposed) return JSON.stringify({ status: 'cancelled' });
            this.report = result.report;
            return JSON.stringify(result);
        } catch (error) {
            if (controller.signal.aborted || this.disposed) return JSON.stringify({ status: 'cancelled' });
            throw error;
        }
    }

    showExperimentDetail(): void {
        if (this.disposed || !this.report || !this.experimentCache) return;
        const detail = focusExperimentDetail(this.report, this.experimentCache.bundle);
        const trigger = document.getElementById?.('focus-experiment-provenance-btn') ?? null;
        this.charts.showCustomDetail?.(detail, `experiment:${this.experimentCache.id}`, 'EXPERIMENT PROVENANCE', trigger);
    }

    dispose(): void {
        this.disposed = true;
        this.generation++;
        this.controller?.abort();
        this.report = null;
        this.publication = null;
        this.experimentCache = null;
        this.charts.dispose();
    }
}

const sessions = new Map<string, FocusSession>();

function sessionFor(id: string): FocusSession {
    const session = sessions.get(id);
    if (!session) throw new Error('The focus view session is no longer available.');
    return session;
}

export function createFocusSession(baseUri: string): string {
    const id = crypto.randomUUID();
    sessions.set(id, new FocusSession(new FocusLoader(new URL('data/views/', baseUri))));
    return id;
}

export function getFocusConfiguration(): string {
    return JSON.stringify(focusConfiguration());
}

export function loadFocusReport(id: string, app: string, range: FocusRange, flavor: FocusFlavor, startupProfile: FocusProfile, force: boolean): Promise<string> {
    return sessionFor(id).load(app, range, force, { flavor, startupProfile });
}

export function loadFocusExperimentReport(
    id: string,
    baseUri: string,
    experimentId: string,
    app: string,
    range: FocusRange,
    flavor: FocusFlavor,
    startupProfile: FocusProfile,
    presetOverride: string,
    force: boolean,
): Promise<string> {
    return sessionFor(id).loadExperiment(baseUri, experimentId, app, range, force, { flavor, startupProfile }, presetOverride);
}

export function showFocusExperimentDetail(id: string): void {
    sessionFor(id).showExperimentDetail();
}

export async function loadLocalFocusReport(id: string, baseUri: string, startupProfile: FocusProfile, view: 'history' | 'matched'): Promise<string> {
    return sessionFor(id).loadLocal(baseUri, startupProfile, view);
}
export function renderFocusCharts(id: string, averaged: boolean, bands: boolean, percentage: boolean, measurements: boolean): void {
    sessionFor(id).render(id, averaged, bands, { percentage, measurements });
}

export function disposeFocusSession(id: string): void {
    sessions.get(id)?.dispose();
    sessions.delete(id);
}
