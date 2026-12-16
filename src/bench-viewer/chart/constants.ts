// Visual encoding maps and metric configuration constants

export const RUNTIME_COLORS: Record<string, string> = {
    mono: '#F4B400',
    coreclr: '#4285F4',
    naotllvm: '#34A853',
};

export const PRESET_DASH: Record<string, number[]> = {
    'dev-loop': [5, 5],
    'default-publish': [2, 2],
    'no-workload': [],
    'aot': [10, 5],
    'r2r-pgo': [10, 2, 2, 2],
    'r2r-split': [6, 2, 2, 2],
    'native-relink': [3, 3],
};

export const ENGINE_MARKER: Record<string, string> = {
    chrome: 'circle',
    firefox: 'triangle',
    v8: 'rect',
    node: 'rectRot',
};

export const PROFILE_LINE_WIDTH: Record<string, number> = {
    desktop: 1,
    mobile: 2,
};

export const METRIC_UNITS: Record<string, string> = {
    'compile-time': 's',
    'disk-size-native': 'bytes',
    'disk-size-assemblies': 'bytes',
    'download-size-cold': 'bytes',
    'download-size-warm': 'bytes',
    'download-size-eager-cold': 'bytes',
    'download-size-eager-warm': 'bytes',
    'server-requests-cold': 'count',
    'server-requests-warm': 'count',
    'time-to-first-render-cold': 'ms',
    'time-to-first-render-warm': 'ms',
    'time-to-content-ready-cold': 'ms',
    'time-to-content-ready-warm': 'ms',
    'time-to-runtime-initialized-cold': 'ms',
    'time-to-runtime-initialized-warm': 'ms',
    'time-to-runtime-ready-cold': 'ms',
    'time-to-runtime-ready-warm': 'ms',
    'first-interaction-cold': 'ms',
    'first-interaction-warm': 'ms',
    'time-to-reach-managed-warm': 'ms',
    'time-to-reach-managed-cold': 'ms',
    'time-to-create-dotnet-warm': 'ms',
    'time-to-create-dotnet-cold': 'ms',
    'time-to-exit-warm': 'ms',
    'time-to-exit-cold': 'ms',
    'wasm-memory-size': 'bytes',
    'memory-peak': 'bytes',
    'pizza-walkthrough': 'ms',
    'havit-walkthrough': 'ms',
    'mud-walkthrough': 'ms',
    'radzen-walkthrough': 'ms',
    'telerik-walkthrough': 'ms',
    'devexpress-walkthrough': 'ms',
    'uno-walkthrough': 'ms',
    'semi-walkthrough': 'ms',
    'blazor-js-to-cs-number': 'ops/sec',
    'blazor-js-to-cs-string': 'ops/sec',
    'blazor-js-to-cs-json': 'ops/sec',
    'blazor-cs-to-js-number': 'ops/sec',
    'blazor-cs-to-js-string': 'ops/sec',
    'blazor-cs-to-js-json': 'ops/sec',
    'js-interop-ops': 'ops/sec',
    'json-parse-ops': 'ops/sec',
    'exception-ops': 'ops/sec',
    'blazor-counter-heavy-wasm': 'ops/sec',
    'blazor-counter-heavy-server': 'ops/sec',
    'blazor-params-count-wasm': 'ops/sec',
    'blazor-params-count-server': 'ops/sec',
    'blazor-params-count-ssr': 'ops/sec',
    'blazor-params-count-htmlrenderer': 'ops/sec',
    'blazor-params-count-ssr-stress': 'ops/sec',
    'blazor-params-count-htmlrenderer-stress': 'ops/sec',
    'blazor-params-count-server-stress': 'ops/sec',
    'blazor-too-many-components-wasm': 'ops/sec',
    'blazor-too-many-components-server': 'ops/sec',
    'blazor-too-many-components-ssr': 'ops/sec',
    'blazor-too-many-components-htmlrenderer': 'ops/sec',
    'blazor-too-many-components-ssr-stress': 'ops/sec',
    'blazor-too-many-components-htmlrenderer-stress': 'ops/sec',
    'blazor-too-many-components-server-stress': 'ops/sec',
    'avalonia-virtualized-scroll-ops': 'ops/sec',
    'avalonia-control-templates-ops': 'ops/sec',
    'avalonia-text-layout-ops': 'ops/sec',
    'avalonia-skia-drawing-ops': 'ops/sec',
    'avalonia-fps-layout-resize': 'fps',
    'avalonia-fps-render-transforms': 'fps',
    'avalonia-property-set-get-ops': 'ops/sec',
    'avalonia-property-inheritance-ops': 'ops/sec',
    'avalonia-styles-class-toggle-ops': 'ops/sec',
    'avalonia-styles-attach-ops': 'ops/sec',
    'avalonia-hit-test-ops': 'ops/sec',
    'avalonia-dispatcher-post-ops': 'ops/sec',
};

export const METRIC_DISPLAY: Record<string, string> = {
    'compile-time': 'Compile Time (s)',
    'disk-size-native': 'Naive runtime binary size - brotli',
    'disk-size-assemblies': 'Assemblies size - brotli',
    'download-size-cold': 'Download Size (Cold)',
    'download-size-warm': 'Download Size (Warm)',
    'download-size-eager-cold': 'Eager Download Size (Cold)',
    'download-size-eager-warm': 'Eager Download Size (Warm)',
    'server-requests-cold': 'Server Requests (Cold)',
    'server-requests-warm': 'Server Requests (Warm)',
    'time-to-first-render-cold': 'Time to First Render (Cold)',
    'time-to-first-render-warm': 'Time to First Render (Warm)',
    'time-to-content-ready-cold': 'Time to Initial Content Ready (Cold)',
    'time-to-content-ready-warm': 'Time to Initial Content Ready (Warm)',
    'time-to-runtime-initialized-cold': 'Time to Native Runtime Initialization (Cold)',
    'time-to-runtime-initialized-warm': 'Time to Native Runtime Initialization (Warm)',
    'time-to-runtime-ready-cold': 'Time to Runtime API Ready (Cold)',
    'time-to-runtime-ready-warm': 'Time to Runtime API Ready (Warm)',
    'first-interaction-cold': 'First Interaction (Cold)',
    'first-interaction-warm': 'First Interaction (Warm)',
    'time-to-reach-managed-warm': 'Time to Managed Initialization (Warm)',
    'time-to-reach-managed-cold': 'Time to Managed Initialization (Cold)',
    'time-to-create-dotnet-warm': 'Time to Create Dotnet (Warm)',
    'time-to-create-dotnet-cold': 'Time to Create Dotnet (Cold)',
    'time-to-exit-warm': 'Time to Exit (Warm)',
    'time-to-exit-cold': 'Time to Exit (Cold)',
    'wasm-memory-size': 'WASM Linear Memory Size',
    'memory-peak': 'Peak JS Heap',
    'pizza-walkthrough': 'Blazing Pizza Walkthrough',
    'havit-walkthrough': 'Havit Bootstrap Walkthrough',
    'mud-walkthrough': 'MudBlazor Walkthrough',
    'igniteui-walkthrough': 'Ignite Walkthrough',
    'radzen-walkthrough': 'Radzen Blazor Walkthrough',
    'telerik-walkthrough': 'Telerik Blazor Walkthrough',
    'devexpress-walkthrough': 'DevExpress Blazor Walkthrough',
    'uno-walkthrough': 'Uno Gallery Walkthrough',
    'semi-walkthrough': 'Semi Avalonia Walkthrough',

    'blazor-js-to-cs-number': 'Blazor JS\u2192CS Number/sec',
    'blazor-js-to-cs-string': 'Blazor JS\u2192CS String/sec',
    'blazor-js-to-cs-json': 'Blazor JS\u2192CS JSON/sec',
    'blazor-cs-to-js-number': 'Blazor CS\u2192JS Number/sec',
    'blazor-cs-to-js-string': 'Blazor CS\u2192JS String/sec',
    'blazor-cs-to-js-json': 'Blazor CS\u2192JS JSON/sec',
    'js-interop-ops': 'JS Interop',
    'json-parse-ops': 'JSON Parse',
    'exception-ops': 'Exception Handling',

    'blazor-counter-heavy-wasm': 'Counter Heavy (WASM)',
    'blazor-counter-heavy-server': 'Counter Heavy (Server)',
    'blazor-params-count-wasm': 'Params Count (WASM)',
    'blazor-params-count-server': 'Params Count (Server)',
    'blazor-params-count-ssr': 'Params Count (SSR)',
    'blazor-params-count-htmlrenderer': 'Params Count (HtmlRenderer)',
    'blazor-params-count-ssr-stress': 'Params Count (SSR ×100)',
    'blazor-params-count-htmlrenderer-stress': 'Params Count (HtmlRenderer ×10)',
    'blazor-params-count-server-stress': 'Params Count (Server ×25)',
    'blazor-too-many-components-wasm': 'Many Components (WASM)',
    'blazor-too-many-components-server': 'Many Components (Server)',
    'blazor-too-many-components-ssr': 'Many Components (SSR)',
    'blazor-too-many-components-htmlrenderer': 'Many Components (HtmlRenderer)',
    'blazor-too-many-components-ssr-stress': 'Many Components (SSR ×100)',
    'blazor-too-many-components-htmlrenderer-stress': 'Many Components (HtmlRenderer ×10)',
    'blazor-too-many-components-server-stress': 'Many Components (Server ×25)',

    'avalonia-virtualized-scroll-ops': 'Avalonia Virtualized Scroll',
    'avalonia-control-templates-ops': 'Avalonia Control Templates',
    'avalonia-text-layout-ops': 'Avalonia Text Layout',
    'avalonia-skia-drawing-ops': 'Avalonia Skia Drawing',
    'avalonia-fps-layout-resize': 'Avalonia FPS: Layout Resize',
    'avalonia-fps-render-transforms': 'Avalonia FPS: RenderTransform Animations',
    'avalonia-property-set-get-ops': 'Avalonia Property Set/Get',
    'avalonia-property-inheritance-ops': 'Avalonia Inherited Property Change',
    'avalonia-styles-class-toggle-ops': 'Avalonia Styles: Class Toggle',
    'avalonia-styles-attach-ops': 'Avalonia Styles: Attach',
    'avalonia-hit-test-ops': 'Avalonia Hit Test',
    'avalonia-dispatcher-post-ops': 'Avalonia Dispatcher Post',
};

// OTEL counter short-names → (display, unit). Used for dynamic "{base}-otel-{counter}" metrics.
export const OTEL_COUNTERS: Record<string, { display: string; unit: string }> = {
    'gc-gen0': { display: 'GC Gen0', unit: 'count' },
    'gc-gen1': { display: 'GC Gen1', unit: 'count' },
    'gc-gen2': { display: 'GC Gen2', unit: 'count' },
    'gc-pause-pct': { display: 'GC Pause %', unit: '%' },
    'alloc-rate': { display: 'Alloc Rate', unit: 'MiB/s' },
    'heap-mb': { display: 'Heap Size', unit: 'MiB' },
    'lock-contentions': { display: 'Lock Contentions', unit: 'count' },
    'threadpool-threads': { display: 'ThreadPool Threads', unit: 'count' },
    'threadpool-queue': { display: 'ThreadPool Queue', unit: 'count' },
    'cpu-pct': { display: 'CPU Usage', unit: '%' },
    'working-set-mb': { display: 'Working Set', unit: 'MiB' },
};

const OTEL_SEP = '-otel-';

/** Human-readable display name for a metric key, including dynamic OTEL counters. */
export function metricDisplay(metric: string): string {
    const known = METRIC_DISPLAY[metric];
    if (known) return known;
    const idx = metric.indexOf(OTEL_SEP);
    if (idx > 0) {
        const baseKey = metric.slice(0, idx);
        const counterKey = metric.slice(idx + OTEL_SEP.length);
        const baseDisplay = METRIC_DISPLAY[baseKey] || baseKey;
        const counterDisplay = OTEL_COUNTERS[counterKey]?.display || counterKey;
        return `${baseDisplay} · ${counterDisplay}`;
    }
    return metric;
}

/** Axis unit for a metric key, including dynamic OTEL counters. */
export function metricUnit(metric: string): string {
    const known = METRIC_UNITS[metric];
    if (known) return known;
    const idx = metric.indexOf(OTEL_SEP);
    if (idx > 0) {
        const counterKey = metric.slice(idx + OTEL_SEP.length);
        return OTEL_COUNTERS[counterKey]?.unit || '';
    }
    return '';
}

// Build-time metrics are identical across engines/profiles — only show chrome/desktop
export const BUILD_METRICS = new Set([
    'compile-time', 'disk-size-native', 'disk-size-assemblies', 'download-size-cold', 'download-size-warm', 'download-size-eager-cold', 'download-size-eager-warm', 'server-requests-cold', 'server-requests-warm',
]);

// Walkthrough metrics are only collected for chrome/desktop (includes avalonia-bench scenarios)
export const WALKTHROUGH_METRICS = new Set([
    'pizza-walkthrough', 'havit-walkthrough', 'mud-walkthrough', 'radzen-walkthrough', 'telerik-walkthrough', 'devexpress-walkthrough', 'uno-walkthrough', 'semi-walkthrough',
    'avalonia-virtualized-scroll-ops', 'avalonia-control-templates-ops',
    'avalonia-text-layout-ops', 'avalonia-skia-drawing-ops',
    'avalonia-fps-layout-resize', 'avalonia-fps-render-transforms',
    'avalonia-property-set-get-ops', 'avalonia-property-inheritance-ops',
    'avalonia-styles-class-toggle-ops', 'avalonia-styles-attach-ops', 'avalonia-hit-test-ops',
    'avalonia-dispatcher-post-ops',
]);

// blazor-perf server/wasm benchmarks — only collected for chrome/desktop (no mobile profile).
// Dynamic OTEL counters ("{base}-otel-{counter}") are matched by their base key via
// isBlazorPerfMetric(), so they don't need to be enumerated here.
export const BLAZOR_PERF_METRICS = new Set([
    'blazor-js-to-cs-number', 'blazor-js-to-cs-string', 'blazor-js-to-cs-json',
    'blazor-cs-to-js-number', 'blazor-cs-to-js-string', 'blazor-cs-to-js-json',
    'blazor-counter-heavy-wasm', 'blazor-counter-heavy-server',
    'blazor-params-count-wasm', 'blazor-params-count-server',
    'blazor-params-count-ssr', 'blazor-params-count-htmlrenderer',
    'blazor-params-count-ssr-stress', 'blazor-params-count-htmlrenderer-stress', 'blazor-params-count-server-stress',
    'blazor-too-many-components-wasm', 'blazor-too-many-components-server',
    'blazor-too-many-components-ssr', 'blazor-too-many-components-htmlrenderer',
    'blazor-too-many-components-ssr-stress', 'blazor-too-many-components-htmlrenderer-stress', 'blazor-too-many-components-server-stress',
]);

/** True for blazor-perf benchmark metrics, including their dynamic "{base}-otel-{counter}" keys. */
export function isBlazorPerfMetric(metric: string): boolean {
    if (BLAZOR_PERF_METRICS.has(metric)) return true;
    const idx = metric.indexOf(OTEL_SEP);
    return idx > 0 && BLAZOR_PERF_METRICS.has(metric.slice(0, idx));
}

// Metrics to skip for micro-benchmarks (not meaningful for internal throughput tests)
export const MICROBENCH_SKIP_METRICS: Set<string> = new Set([
    'compile-time', 'disk-size-native', 'disk-size-assemblies', 'download-size-cold', 'download-size-warm', 'download-size-eager-cold', 'download-size-eager-warm', 'server-requests-cold', 'server-requests-warm',
]);

// Release tick spacing
export const RELEASE_TICK_MS = 3 * 86400000;              // 3 days per release column (used for release-only mode)

// Assert helper — throws instead of silently propagating missing data
export function assert(condition: unknown, msg: string): asserts condition {
    if (!condition) throw new Error(`Assert: ${msg}`);
}
