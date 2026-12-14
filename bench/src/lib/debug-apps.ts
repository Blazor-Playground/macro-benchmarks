import type { Page } from 'playwright';
import { App, MetricKey } from '../enums.js';
import { runHavitWalkthrough } from './havit-walkthrough.js';
import { runRadzenWalkthrough } from './radzen-walkthrough.js';
import type { WalkthroughOpts } from './walkthrough-types.js';

export type DebugWalkthroughKey = MetricKey.HavitWalkthrough | MetricKey.RadzenWalkthrough;

interface DebugApp {
    id: App;
    project: string;
    readySelector: string;
    walkthrough?: { key: DebugWalkthroughKey; run: (options: WalkthroughOpts<Page>) => Promise<number> };
}

const apps: readonly DebugApp[] = [
    { id: App.EmptyBlazor, project: 'EmptyBlazor.csproj', readySelector: '#app h1' },
    {
        id: App.HavitBootstrap, project: 'HavitBootstrap.csproj', readySelector: 'h1#getting-started',
        walkthrough: { key: MetricKey.HavitWalkthrough, run: runHavitWalkthrough },
    },
    {
        id: App.RadzenBlazor, project: 'RadzenBlazor.csproj', readySelector: '#page-content [data-benchmark-route]',
        walkthrough: { key: MetricKey.RadzenWalkthrough, run: runRadzenWalkthrough },
    },
];

export const DEBUG_APPS = apps.map(app => app.id);

export function getDebugApp(id: string): DebugApp | undefined {
    return apps.find(app => app.id === id);
}

export function debugWalkthroughKey(id: string): DebugWalkthroughKey {
    // Apps without a walkthrough retain the legacy unsupported outcome under this key.
    return getDebugApp(id)?.walkthrough?.key ?? MetricKey.HavitWalkthrough;
}
