namespace BenchViewer.Models;

public static class DashboardConfig
{
    // Keep in sync with the CoreCLR R2R presets in src/presets.props.
    public static readonly string[] ReadyToRunPresets =
    {
        "aot", "r2r-pgo", "r2r-split"
    };

    // GitHub repository (owner/name) — injected from MSBuild property at build time
    public static string GitHubRepo => BuildConfig.GitHubRepo;
    public static string GitHubUrl => $"https://github.com/{GitHubRepo}";
    public static string GitHubPagesUrl => $"https://{GitHubRepo.Split('/')[0]}.github.io/{GitHubRepo.Split('/')[1]}";

    public static string AppName(string app) => app switch
    {
        "empty-browser" => "Empty Template",
        "empty-blazor" => "Empty Blazor",
        "blazing-pizza" => "Blazing Pizza",
        "blazor-perf" => "Blazor Perf",
        "micro-benchmarks" => "Micro Benchmarks",
        "havit-bootstrap" => "Havit Bootstrap",
        "mud-blazor" => "Mud Blazor",
        "igniteui-light" => "Ignite UI Light",
        "radzen-blazor" => "Radzen Blazor",
        "telerik-blazor" => "Telerik Blazor",
        "devexpress-blazor" => "DevExpress Blazor",
        "uno-gallery" => "Uno Gallery",
        "semi-avalonia" => "Semi Avalonia",
        "avalonia-bench" => "Avalonia Bench",
        "bench-viewer" => "Bench Viewer",
        _ => app
    };

    // Metrics to skip for all apps
    public static readonly HashSet<string> SkipMetrics = new()
    {
    };

    // Metrics to skip for micro-benchmarks (build/disk not meaningful)
    public static readonly HashSet<string> MicrobenchSkipMetrics = new()
    {
        "compile-time", "disk-size-native", "disk-size-assemblies",
        "download-size-cold", "download-size-warm", "download-size-eager-cold", "download-size-eager-warm",
        "server-requests-cold", "server-requests-warm"
    };

    // Preferred app display order
    public static readonly List<string> AppOrder = new()
    {
        "havit-bootstrap", "blazing-pizza", "mud-blazor", "igniteui-light", "radzen-blazor", "telerik-blazor", "devexpress-blazor", "blazor-perf", "empty-blazor",
        "semi-avalonia", "avalonia-bench", "uno-gallery",
        "empty-browser", "empty-browser",
        "micro-benchmarks", "blazor-perf",
        "bench-viewer", 
    };

    // Preferred metric display order
    public static readonly List<string> MetricOrder = new()
    {
        "pizza-walkthrough", "havit-walkthrough", "mud-walkthrough", "igniteui-walkthrough", "radzen-walkthrough", "telerik-walkthrough", "devexpress-walkthrough", "semi-walkthrough", "uno-walkthrough",
        "blazor-counter-heavy-wasm", "blazor-counter-heavy-server",
        "blazor-params-count-wasm", "blazor-params-count-server", "blazor-params-count-ssr", "blazor-params-count-htmlrenderer",
        "blazor-params-count-ssr-stress", "blazor-params-count-htmlrenderer-stress", "blazor-params-count-server-stress",
        "blazor-too-many-components-wasm", "blazor-too-many-components-server", "blazor-too-many-components-ssr", "blazor-too-many-components-htmlrenderer",
        "blazor-too-many-components-ssr-stress", "blazor-too-many-components-htmlrenderer-stress", "blazor-too-many-components-server-stress",
        "blazor-js-to-cs-number", "blazor-js-to-cs-string", "blazor-js-to-cs-json",
        "blazor-cs-to-js-number", "blazor-cs-to-js-string", "blazor-cs-to-js-json",
        "json-parse-ops", "js-interop-ops", "exception-ops",
        "avalonia-fps-layout-resize", "avalonia-fps-render-transforms",
        "avalonia-virtualized-scroll-ops", "avalonia-control-templates-ops", "avalonia-text-layout-ops", "avalonia-skia-drawing-ops",
        "avalonia-property-set-get-ops", "avalonia-property-inheritance-ops",
        "avalonia-styles-class-toggle-ops", "avalonia-styles-attach-ops", "avalonia-hit-test-ops",
        "avalonia-dispatcher-post-ops",
        "time-to-first-render-cold", "time-to-first-render-warm",
        "time-to-reach-managed-cold", "time-to-reach-managed-warm",
        "time-to-content-ready-cold", "time-to-content-ready-warm",
        "time-to-runtime-initialized-cold", "time-to-runtime-initialized-warm",
        "time-to-runtime-ready-cold", "time-to-runtime-ready-warm",
        "first-interaction-cold", "first-interaction-warm",
        "time-to-create-dotnet-cold", "time-to-create-dotnet-warm",
        "download-size-cold", "download-size-warm", "download-size-eager-cold", "download-size-eager-warm",
        "server-requests-cold", "server-requests-warm",
        "disk-size-native", "disk-size-assemblies",
        "wasm-memory-size", "memory-peak", "compile-time",
        "time-to-exit-cold", "time-to-exit-warm",
    };

    // Apps that are Blazor-based (cannot run in v8/node CLI engines)
    public static readonly HashSet<string> BlazorApps = new()
    {
        "empty-blazor", "blazing-pizza", "havit-bootstrap", "bench-viewer", "mud-blazor", "igniteui-light", "radzen-blazor", "telerik-blazor", "devexpress-blazor", "blazor-perf"
    };

    // Apps measured but never published to GitHub Pages (commercially licensed binaries).
    public static readonly HashSet<string> UndeployedApps = new()
    {
        "telerik-blazor", "devexpress-blazor"
    };
}
