export const LEGACY_DEBUG_METHOD = 'debug-sdk-defaults-v1';
export const DEBUG_METHOD = 'debug-sdk-defaults-v2';
const DEBUG_METRICS = [
    { id: 'first-run', key: 'debug-first-run-to-first-render', title: 'First dotnet run', unit: 's', divisor: 1000,
        boundary: 'Start dotnet run to first render',
        description: 'Includes build and startup with clean compilation outputs. Dependencies are prepared and the browser is already open.' },
    { id: 'incremental-run', key: 'debug-incremental-run-to-first-render', title: 'Incremental dotnet run', unit: 's', divisor: 1000,
        boundary: 'Start dotnet run to first render',
        description: 'The edit is already saved; previous build outputs and browser cache are reused. Includes build and startup, but not stopping the previous run.' },
    { id: 'hot-reload', key: 'debug-hot-reload-edit-to-render', title: 'Hot reload', unit: 'ms', divisor: 1,
        boundary: 'Save edit to updated render',
        description: 'Apply a managed-code change in the running app without restarting or losing state. Watch startup is not timed.' },
    { id: 'rebuild', key: 'debug-rebuild-edit-to-render', title: 'Incremental rebuild', unit: 's', divisor: 1000,
        boundary: 'Save edit to updated render',
        description: 'Scripted stop, incremental build and restart. Includes shutdown time; the restart uses the already-built output.' },
    { id: 'walkthrough', key: 'havit-walkthrough', title: 'End-to-end walkthrough', unit: 's', divisor: 1000,
        boundary: 'Start interactions to scenario completion',
        description: 'Time to complete the existing Havit interaction scenario after startup. Initial page loading is not timed.' },
];
export function debugMetrics(app) {
    return DEBUG_METRICS.map(metric => app === 'radzen-blazor' && metric.id === 'walkthrough'
        ? { ...metric, key: 'radzen-walkthrough',
            description: 'Navigate every included offline Radzen gallery page and wait for it to render. Initial loading and the final return home are not timed.' }
        : metric);
}
