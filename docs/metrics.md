# Metrics and Measurement

## Clean Debug developer loop

The [issue's Debug scenarios](https://github.com/dotnet/runtime/issues/133691)
use the existing configuration-only `dev-loop` preset. Empty Blazor, Havit and
Radzen Blazor are supported on macOS/Linux with Chromium.

Stock-SDK builds of these apps use the matching private
`Microsoft.AspNetCore.Components.WebAssembly.DevServer` package for `dotnet run`
and `dotnet watch`. The evaluated host command is retained in each trial.

| Key | Timed boundary (raw milliseconds; lower is better) |
|---|---|
| `debug-first-run-to-first-render` | Spawn `dotnet run` through host receipt of the first real route-render acknowledgement |
| `debug-incremental-run-to-first-render` | Spawn fresh `dotnet run` after an edit is saved and the previous run is stopped, retaining previous build outputs, through updated first render |
| `debug-rebuild-edit-to-render` | Save controlled edit, stop, incremental `dotnet build`, `dotnet run --no-build`, navigate and render |
| `debug-incremental-build` | The incremental build subprocess's start through successful exit, validated by subsequent rendered output |
| `debug-hot-reload-edit-to-render` | Save a managed method-body edit through applied-delta and changed-render acknowledgement, without reload/restart |
| `havit-walkthrough` | Existing in-browser Havit navigation scenario on the clean-Debug development host; initial load excluded |
| `radzen-walkthrough` | Visit every included offline gallery page and wait for it to render on the clean-Debug host; initial load and final return home excluded |

**Incremental run starts at the command; rebuild starts at the edit.**
Run excludes saving and previous shutdown. Rebuild includes shutdown and uses
a scripted build/restart, not automatic `dotnet watch` restart. Its build-only
duration is a breakdown, not another end-to-end scenario.

Dependencies are restored before timing; the normal `dotnet run` restore check
is included. The browser is prelaunched. First-run compilation outputs are clean;
incremental scenarios retain outputs and a warm browser cache at the same
loopback origin. Service workers are blocked. Desktop is unthrottled and no
managed debugger is attached. First render means the real initial route and
the probe's DOM commit plus two animation-frame callbacks, **not LCP or physical
display presentation**. Host and browser clocks are never subtracted.

Compiler policy v2 starts each trial with a cold private Roslyn pipe and leaves
SDK-default shared compilation enabled. It deliberately overrides MSBuild
server and node reuse, including on SDK 12 where the CLI enables its server by
default. Each command starts with fresh MSBuild state, so this is not a timing
of an unmodified SDK 12 dev loop with a warm MSBuild server.
The first launch starts with clean project outputs and no compiler on that pipe.
Edited build timings require the same compiler PID/birth as the initial build,
and another completed server compilation. Trial evidence records the pipe,
identities and completion counts. The trial's compiler stops after its clients;
other build servers stay untouched. Each SDK command has a private process group
so cleanup can find adopted children without signalling the whole group.

Hot reload waits for watch's `Waiting for changes` readiness before editing;
watch startup is untimed. A method-body edit must advance the applied-delta
generation, change rendered output, preserve component state and retain
document/runtime/host identities. Navigation or replaced contexts reject the
sample. Runtime capability is probed; CoreCLR support is tracked in
[dotnet/runtime#134337](https://github.com/dotnet/runtime/issues/134337).
Failures, unsupported cases and timeouts remain outcomes, never zero timings or
reload substitutes.

Each measured runtime has five predetermined trials; fresh pairs alternate
runtime order. Fresh results use the median without outlier removal; all outcomes
are kept, with no automatic retries. Fewer trials are smoke-only. Complete local
pairs may show descriptive comparisons labeled shared-host/non-CI; partial or
unclassified local data may not.
Watcher mode and logging are recorded.

Reused .NET11 GA Mono results are historical means of ten run medians after
per-metric 1.5 IQR filtering. Raw trials are unchanged;
see [baseline rules](dashboard.md#net12-dev-loop).

Raw `debug-dev-loop` records use the methodology
`debug-sdk-defaults-v2` for this isolated compiler policy, not to imply all
build-server settings are defaults. Legacy `debug-sdk-defaults-v1` records remain readable but
cannot seed v2 baselines or share their rolling averages. Raw records include
SDK/source/browser/runner provenance, the runtime-pack commit timestamp when
available, evaluated settings, phase offsets and per-attempt evidence. Missing
hashes and dates stay unknown. Local pairs record
`comparisonScope=local-paired` and `controlled=false`.

Source-built rows record both `runtimeSources` and the selected `runtimeSource`.
`runtimeGitHash`, commit metadata and `runtimePackVersion` describe that row's
runtime. Headers retain both sources. Older results without the map remain
same-source records.

Edits occur only in isolated copies. Cancellation closes owned browser/app/watch
processes and the trial's compiler, restores source and discards timing for the
cancelled attempt if the signal arrives before its result is committed. Repeated signals
do not skip cleanup. Shared SDK build servers are never stopped. Process cleanup
allows up to five seconds after each of SIGTERM and SIGKILL, ignores exited
zombies awaiting parent reaping, and reports the identities and states of any
remaining live processes.
See [pipeline/publication architecture](architecture.md#developer-loop-pipeline)
and [local commands](cli-reference.md#clean-debug).

## Metrics reference

### Build and size metrics

| Key | Unit | Description |
|-----|------|-------------|
| `compile-time` | ms | Wall-clock duration of `dotnet publish` |
| `disk-size-native` | bytes | Uncompressed `.wasm` files in `_framework/` |
| `disk-size-assemblies` | bytes | Managed `.dll` assemblies in `_framework/` |
| `download-size-cold` | bytes | Compressed bytes transferred over the wire (Chrome CDP `encodedDataLength`) |
| `download-size-warm` | bytes | Compressed bytes transferred over the wire (Chrome CDP `encodedDataLength`) |
| `download-size-eager-cold` | bytes | `download-size-cold` excluding resources the runtime boot config marks for background download (`r2rAuxiliary`, `r2rAssembly`); equals the total when there are none |
| `download-size-eager-warm` | bytes | `download-size-warm` excluding the same background resources |
| `server-requests-cold` | count | Number of HTTP requests which a hit the server |
| `server-requests-warm` | count | Number of HTTP requests which a hit the server |

### Timing metrics

| Key | Unit | Description |
|-----|------|-------------|
| `time-to-first-render-{cold,warm}` | ms | Navigation to the first paint opportunity after required initial app content is ready |
| `time-to-content-ready-{cold,warm}` | ms | Navigation to required initial content reaching the DOM or native view |
| `time-to-runtime-initialized-{cold,warm}` | ms | Navigation to the native/module initialization callback, where observable |
| `time-to-runtime-ready-{cold,warm}` | ms | Navigation to the runtime API-ready signal; its source is recorded per sample |
| `first-interaction-{cold,warm}` | ms | App-specific scripted action to a paint opportunity for its rendered response |
| `time-to-reach-managed-{cold,warm}` | ms | Normally benchmark JS start to app-specific managed initialization (not first render) |
| `time-to-create-dotnet-warm` | ms | Warm reload to dotnet runtime creation |
| `time-to-create-dotnet-cold` | ms | Cold load to dotnet runtime creation |
| `time-to-exit-warm` | ms | Warm reload to app exit |
| `time-to-exit-cold` | ms | Cold load to app exit |

### Memory metrics

| Key | Unit | Description |
|-----|------|-------------|
| `memory-peak` | bytes | Maximum `JSHeapUsedSize` sampled every 100 ms during load |
| `wasm-memory-size` | bytes | WASM linear memory size at managed ready |

### Walkthrough metrics (Chrome/desktop only)

| Key | Unit | Description |
|-----|------|-------------|
| `pizza-walkthrough` | ms | Blazing Pizza navigation scenario |
| `havit-walkthrough` | ms | Havit Bootstrap interaction scenario |
| `mud-walkthrough` | ms | MUD Blazor interaction scenario |
| `radzen-walkthrough` | ms | Visit every included offline Radzen gallery page and wait for async initialization and rendering; initial load and final return home excluded |
| `telerik-walkthrough` | ms | Visit all 24 offline Telerik Healthcare and Financial Dashboard pages and wait for async initialization and rendering; initial load and final return to the gallery excluded |
| `devexpress-walkthrough` | ms | Visit the first demo page of each of 61 offline DevExpress catalog components and wait for async initialization, demo data preparation and rendering; initial load and final return to the gallery excluded |
| `uno-walkthrough` | ms | Uno Gallery navigation scenario |
| `semi-walkthrough` | ms | Semi Avalonia: select each demo page and wait until it is rendered |

### Avalonia scenario metrics (avalonia-bench, Chrome/desktop only)

Each scenario runs in the page (see `src/avalonia-bench/README.md`). The reported value is the
interquartile mean of 3 runs, and each run is the median of several samples.

| Key | Unit | Description |
|-----|------|-------------|
| `avalonia-virtualized-scroll-ops` | ops/sec | Scroll steps (with layout) over 10,000 virtualized items |
| `avalonia-control-templates-ops` | ops/sec | Themed, templated Buttons created, laid out and removed |
| `avalonia-text-layout-ops` | ops/sec | Wrapped `TextLayout`s of pseudo-random sentences (HarfBuzz shaping, line breaking) |
| `avalonia-skia-drawing-ops` | ops/sec | Paths, shapes, gradients and transforms drawn into a CPU `RenderTargetBitmap` |
| `avalonia-fps-layout-resize` | fps | ~1200 Borders resized every frame (full measure/arrange) |
| `avalonia-fps-render-transforms` | fps | ~1500 Borders with UI-thread keyframe animations (transform, opacity) |
| `avalonia-property-set-get-ops` | ops/sec | Styled, direct and style-priority property operations |
| `avalonia-property-inheritance-ops` | ops/sec | Inherited property changes at the root of ~2100 controls |
| `avalonia-styles-class-toggle-ops` | ops/sec | Class changes under ~160 global style rules |
| `avalonia-styles-attach-ops` | ops/sec | Controls attached (and styled) under ~160 global style rules |
| `avalonia-hit-test-ops` | ops/sec | `InputHitTest` over ~2000 overlapping Borders |
| `avalonia-dispatcher-post-ops` | ops/sec | Dispatcher jobs posted at mixed priorities and drained |

### Microbenchmark metrics (CLI engines)

| Key | Unit | Description |
|-----|------|-------------|
| `js-interop-ops` | ops/sec | JS→C# `[JSImport]`/`[JSExport]` call loop |
| `json-parse-ops` | ops/sec | JS passes JSON to C# for deserialization |
| `exception-ops` | ops/sec | C# throw/catch exception round-trip |

## How measurement works

### Browser engines (Chrome, Firefox via Playwright)

1. **Start HTTP server** with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers (required for `SharedArrayBuffer`)
2. **Launch browser** via Playwright, set up CDP session (Chrome only)
3. **Apply throttle profile** — desktop: none; mobile: 3× CPU slowdown, 20 Mbps / 5 Mbps, 70 ms latency
4. **Track network** — `Network.loadingFinished` events, sum `encodedDataLength` for download size
5. **Sample memory** — poll `Performance.getMetrics` `JSHeapUsedSize` every 100 ms, record maximum
6. **Cold loads** — navigate with fresh browser state; collect app timing and counters at `bench_complete`, then collect the independent first-render milestone on instrumented apps
7. **Warm loads** — reload in the same context; browser caches may be warm but each reload creates a new runtime. Cold and warm startup times use the interquartile mean (IQM) of their respective samples
8. **Walkthroughs** — (Chrome/desktop only) run app-specific interactive scenarios, take median
9. **Collect results** — extract timing markers from `globalThis`

### CLI engines (V8 d8, Node)

1. Find entry module (`main*.mjs` or `main*.js`) in published `wwwroot/`
2. Execute: `d8 --module {entry}` or `node {entry}`
3. Parse stdout for JSON containing timing fields
4. For microbenchmarks: extract `bench_samples` array, compute stats

### Startup endpoints and clock origins

`bench_complete` means the app's benchmark results are available. For most Blazor apps the managed marker is root-component initialization, which can run before the first render. Native apps have their own launch callbacks; BlazorPerf's historical value uses navigation timing and a host/browser lifecycle callback, not managed initialization. These historical series do not change.

The new startup series use navigation-relative `performance.now()`. In raw result JSON, `startupSamples.cold` and `.warm` carry `jsStart`, `contentReady`, `firstRender`, and the available runtime timestamps on that same clock. Subtract `jsStart` for benchmark-JavaScript-start-relative durations. The runtime-ready source distinguishes the dedicated callback, older callback, native-init fallback, `dotnet.create()` resolution, and Uno bootstrap.

Each rendered app declares its initial content: the route heading (Empty Blazor), `#done` on Getting Started (Havit), populated pizza cards (Blazing Pizza), installation content (MudBlazor), gallery links (Ignite UI, Radzen, Telerik and DevExpress), the dashboard navigation (BenchViewer, independent of published data), Overview loaded (Uno), or the initial native view/tab (Avalonia). Two animation-frame callbacks after content readiness provide a paint opportunity, not confirmation of presented pixels, loading-screen FCP, or time to interactive. Neither initial render nor first interaction waits for deferred R2R. Empty Browser, Micro Benchmarks, BlazorPerf, and CLI runs do not report the new render metrics.

First interaction uses separate navigations so its work cannot change startup counters or warm the cache used for startup measurement. A warm interaction reloads a context primed only by the home page. Its clock starts just before the scripted click or managed action, not at navigation or JS start. These are app-specific measurements, not a general time-to-interactive metric or a substitute for walkthroughs.

| App | First interaction |
|-----|-------------------|
| Empty Blazor | Counter navigation to the initialized count |
| Blazing Pizza | First pizza card to the configuration dialog |
| Havit Bootstrap | Inputs sidebar link to the Inputs content |
| MudBlazor | Docs link to the component overview |
| Ignite UI Light | Input gallery link to the Input demo |
| Radzen Blazor | Accordion gallery link to the route-render acknowledgment and subsequent paint opportunity |
| Telerik Blazor | Healthcare Patients gallery link to the route-render acknowledgment and subsequent paint opportunity |
| DevExpress Blazor | Grid gallery link to the route-render acknowledgment, after the Grid demo data source is prepared, and subsequent paint opportunity |
| BenchViewer | NET12 Focus link to the initialized comparison controls, not the fetched charts |
| Uno Gallery | Managed navigation to the loaded Button demo |
| Semi Avalonia | Managed selection of the Palette tab |
| Avalonia Bench | Managed preparation and rendering of the virtualized scroll scenario; scrolling is not timed |

## Throttle profiles

| Profile | CPU | Network |
|---------|-----|---------|
| desktop | No throttling | No throttling |
| mobile | 3× slowdown | 20 Mbps down, 5 Mbps up, 70 ms latency |

## Dashboard views

The `transform-views` stage aggregates result JSON into view grids consumed by the Blazor dashboard:

- **Weekly views** — columns are runtime git hashes (daily SDK builds), grouped by week
- **Release views** — columns are SDK versions, grouped by .NET major version
- **Grid structure** — rows are `{app}/{metric}/{runtime}/{preset}/{profile}/{engine}`, values are sparse

Views are written to `gh-pages/data/views/` and committed by the `update-views` stage.
