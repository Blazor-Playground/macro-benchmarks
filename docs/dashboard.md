# Dashboard and NET12 focus

## GA releases

The main dashboard's release charts include .NET 8, 9, 10 and 11 as their
measurements are published. .NET 11 GA uses SDK `11.0.100` / runtime `11.0.0`,
with later servicing releases discovered automatically. Results use the existing
supported Mono/CoreCLR presets; .NET 11 does not enable the .NET 12-only stock
CoreCLR R2R or native-relink configurations. NET12 Focus and dev-loop remain
SDK12-only.

## Dashboard preset filters

The main dashboard includes full and profile-guided CoreCLR R2R presets even
before their first results appear in the published index. Only supported presets
from the index are shown and duplicates are removed. The default selection keeps
**no-workload** and **native-relink** enabled alongside **AOT/R2R** (`aot`):
Mono AOT or CoreCLR R2R. **R2R PGO** (`r2r-pgo`) remains opt-in. If a selected
preset has no measurements, the dashboard does not substitute results from
another preset.

The **Default publish** (`default-publish`) series is shown when present and
starts unchecked. It records the SDK/app publish defaults separately from the
configured `no-workload` baseline.

The R2R presets are `aot` and `r2r-pgo`, which follow the selected SDK's
composite default. Retired and unknown presets in historical data are ignored
by filters and charts.

The Radzen, Telerik and DevExpress walkthroughs are measured only on desktop Chrome. Their
charts use those measurements even when the profile filter is set to mobile.
Runtime and preset filters still apply.

Byte-valued charts and detail panels use binary units: MiB is 1,048,576 bytes
and KiB is 1,024 bytes. OpenTelemetry heap, working-set, and allocation-rate
values are likewise displayed as MiB or MiB/s; their historical persisted
metric keys are unchanged. NET12 Focus and dev-loop chart tooltips show the
runtime-pack commit date in UTC when that provenance is available. Selecting a
graph point toggles a persistent detail panel with exact metric values plus the
recorded SDK and runtime-pack versions, SDK/VMR/runtime commit timestamps, and
full commit hashes.

## NET12 dev-loop

**NET12 dev-loop** at `/net12-debug` uses the existing configuration-only Debug
preset. Havit is the default app; Empty Blazor and Radzen Blazor are also supported. Measurements
use desktop/unthrottled Chromium without a managed debugger. The
[issue's scenarios](https://github.com/dotnet/runtime/issues/133691) are grouped by
what the user is waiting for:

- **Run to first render:** first `dotnet run` and incremental `dotnet run`.
  Both timers start with the command, after any edit and previous shutdown.
- **Incremental development loop:** hot reload and incremental rebuild.
  Both start at saving an edit; only rebuild stops and restarts the app.
- **Walkthrough (optional):** interactions after startup, excluding initial loading.
  Radzen uses its offline gallery walkthrough; Empty Blazor has no walkthrough.

Cards show timer boundaries, medians, trial counts and failure/unsupported
reasons. Build-only time is an expandable rebuild breakdown, not another primary
metric. See [exact timing definitions](metrics.md#clean-debug-developer-loop).
The **Metric definitions** link opens and scrolls to the disclosure; its fragment
URL also works on direct navigation and reload.

Published results come from `data/views/debug/`; local dev-loop results use
`data/local-debug/`. Loaders do not fall back between these paths, and publish
or historical tuned DevLoop data never fills missing cells. Malformed resources are errors.
Graphs default to per-batch medians or labelled historical Mono means; percentages
default off. **5-point average** and **Show min-max bands** use Focus's
trailing-window renderer. Bands show observed extrema at 20% opacity, not
confidence intervals. Historical Mono
baselines stay fixed. These controls do not change card summaries.
When Mono packs are missing, the baseline uses the latest .NET11 GA SDK/net11.0.
After ten compatible runs for a release, Mono reuses the mean of the latest ten
run medians. Each metric excludes values outside 1.5 IQR fences before averaging;
quartiles are medians of the lower and upper five values.
Compatibility requires matching app source, SDK/runtime, host RID, methodology,
build settings and measurement policy. Unrelated harness and browser-version
changes do not restart collection.
Legacy points remain visible and labelled, but never contribute to v2 baselines.
All rolling windows reset when the [compiler policy](metrics.md#clean-debug-developer-loop) changes.
Reused batches retain input medians, source generation/run IDs, environments and
exclusions. Original runs are unchanged. Reuse is labelled historical, not a
same-runner pair or new Mono observation. Percentage windows reset on baseline
changes; those baseline changes do not reset CoreCLR's window.
Cards separately show latest values and **5 avg** trailing means of up to five
complete, non-smoke observations, including available counts. Gaps reset each
runtime's window; unsupported values remain unavailable. Percentage averages
are means of individual percentages, not ratios of means. Build-only averages
remain inside the rebuild breakdown. Summaries stay visible with graphs off.
History defaults to 14 days of SDK build dates, not measurement dates.
Only in-range observations are displayed. As on Focus, rolling averages can use
the immediately preceding four observations outside the visible window so the
same endpoint keeps the same average when the date range changes.

Percentages use the latest complete, non-smoke same-runner pair or explicit
historical Mono baseline.
TFMs must match unless the .NET11 fallback is recorded. Positive means longer
duration. Older pairs and local
shared-host experiments are labeled; colors do not imply significance.
Smoke/partial batches have no comparative headline. Supported Mono hot-reload
values remain visible when CoreCLR is unsupported.

History includes every observation for the selected app and SDK date window,
without requiring identical recorded environments or source revisions.
SDK day and measurement UTC are distinct; reruns remain separate observations.
Raw evidence retains the environment, each runtime's SDK host RID, source
identity, code-generation settings and individual trials. Runtime comparisons
use same-batch pairs unless the batch carries an explicit historical Mono
baseline. Reused baselines retain their own recorded environments.

The preview helper reads local dev-loop views directly from `artifacts/debug-views`
(the `transform-debug-views` output). Set `VIEWER_LOCAL_DEBUG_ROOT` for another
output directory; no copy into the viewer is needed. `VIEWER_DATA_URL` selects
published data independently. Test fixtures are synthetic, not measurements.

The Blazor viewer is in `src/bench-viewer`. Home and `/net12-focus` share
branding and mode links at the top of their left pane. On Home, Havit Bootstrap
is the first app tab and opens by default when its data is available. Delta
reports remain accessible through point details or their existing route, not a
mode tab.

## Focus selections

Defaults are **Blazor Havit**, **publish/R2R vs publish**, **mobile startup**,
and the last **14 inclusive UTC calendar days**. All published apps remain
selectable; unavailable measurements keep their cards with an explanation.

Flavor direction is always **CoreCLR versus Mono**:

| Choice | CoreCLR preset | Mono preset |
|---|---|---|
| publish/interp vs publish | App publish baseline (interpreter) | App publish baseline |
| publish vs publish | `default-publish` | Latest eligible .NET 11 GA app publish baseline |
| publish/R2R vs publish | `aot` (ReadyToRun) | App publish baseline |
| publish/R2R vs publish/AOT | `aot` (ReadyToRun) | `aot` (Mono AOT) |

`default-publish` adds no lane-specific publish properties and therefore follows
the project/SDK publish defaults rather than inheriting the `no-workload` trimming
or R2R overrides. The other choices use existing **configured publish** presets.
Existing flavor selection IDs remain stable; the new `publish vs publish` choice
uses `default-release`. `chart/focus-selection.ts` is the shared authority for
effective cohorts, labels and selection defaults.

The **app publish baseline** is resolved once from all its loaded eligible SDK 12
Focus metric row identities, before cropping dates or selecting a startup
profile. Any `no-workload` row retains `no-workload` throughout the app, including
all-null rows or rows covering only one runtime, metric, profile or engine.
Only when no `no-workload` rows exist can published `native-relink` rows supply
the baseline slots. When neither preset is published, the baseline is unavailable;
no other preset is substituted. Explicit CoreCLR R2R and Mono AOT slots always
remain `aot`.

Effective labels, comparison context, tooltips and card row metadata disclose the
choice. Missing values never switch presets. A Mono-only app has no CoreCLR
comparison.

The `publish vs publish` choice always pins Mono to the latest eligible .NET 11
GA row for the selected app baseline preset, profile and Chromium. It never uses
a same-column Mono 12 row. Other flavors use that .NET 11 row only when the
selected Mono 12 value is absent at a valid CoreCLR point.

**Startup profile** affects only cold startup. Mobile emulates 3x CPU slowdown,
20 Mbps download, 5 Mbps upload and 70 ms latency; desktop has no throttling.
The other three metrics use the selected flavor's **desktop/Chromium rows**.
Download measurements are not assumed to be profile-independent.

| Card | Published key | Display and boundary |
|---|---|---|
| Cold first render | `time-to-first-render-cold` | Milliseconds from navigation to the first paint opportunity for required app content; not confirmed pixel presentation or time to interactive |
| Walkthrough | App-specific, e.g. `havit-walkthrough` | Scenario milliseconds converted to seconds; initial load excluded |
| Cold download size | `download-size-cold` | First cold-load encoded bytes in binary MiB (1,048,576 bytes) |
| Build time | `compile-time` | Clean publish milliseconds converted to seconds; preceding restore excluded |

Focus selects SDK channel 12 and excludes known custom runtime/ASP.NET builds.
The actual recorded TFM is shown separately: an SDK 12 build can target
`net11.0`. Missing metadata is unknown, not proof of a stock build.

### Opt-in experiment horizontal overlays (`?experiment=<id>`)

Default `/net12-focus` never fetches experiment files. Passing
`/net12-focus?experiment=<id>` loads `data/experiments/<id>.json` (from local
`artifacts/experiments/` in `serve-viewer.mjs` or unindexed
`gh-pages/data/experiments/<id>.json` when explicitly published) and renders
full-width horizontal dashed reference lines across all four metric charts on
both the measurement (`y`) and percentage (`comparison`) axes, alongside an
experiment provenance banner with clickable PR/commit chips and a detail slide-over.

## Comparisons and history

Each card uses its newest SDK12 point with a valid Mono comparison in range.
Values must be finite and positive, with the selected presets, profile and engine.
Mono12 comes from the same SDK column.
If Mono12 is missing at a valid CoreCLR point, it uses the latest valid .NET11
GA Mono measurement for the same app and row. The baseline SDK/day is shown
and may be outside the history window. Valid Mono12 values are unchanged;
other gaps stay missing.

The percentage is `100 * (CoreCLR / Mono - 1)`. Positive means slower/larger;
negative means faster/smaller. The headline shows the magnitude and verdict.
One-decimal values rounding to zero are neutral. Colors do not imply statistical
significance or reciprocal throughput speedup. Zero/invalid baselines never
produce a ratio.

The smaller **5 avg** is the mean of up to five consecutive per-SDK percentages
ending at that same matched SDK. It is not a ratio of runtime means and remains
visible when graph smoothing or visibility changes. Its accessible description
states the actual count and SDK/day span. Baseline changes reset the window.

If newer data is incomplete, the older complete pair is labeled. SDK day, age and
version appear once below the grid when cards share a build; differing latest
variants are grouped there by metric name. Out-of-range SDK12 points never
supply a headline.

The 14-day window includes today and the preceding thirteen UTC days. Month
ranges subtract one, three, six or twelve calendar months with end-of-month
clamping. Filtering uses `releaseDate`, the **SDK build/release day**, not the
storage bucket's runtime-commit week or representative measurement timestamp.
Each ordered SDK variant gets a distinct, equally spaced x position, including
builds sharing a day. Date labels indicate **SDK order, not elapsed time**.
GA references do not add SDK12 history points.

## Graph settings

Defaults: **Actual measurements on**, **Percentage curve off**, **No average**.

- Actual measurements controls both runtime curves and their shared units axis.
- Percentage curve controls the comparison curve, percentage axis and 0% parity.
- Both on shows three curves. Both off removes chart instances, canvases, axes,
  bands and the legend, leaving compact summary cards and active data selectors.

Graph-only changes do not fetch data or alter either summary. With graphs off,
smoothing/band controls disable but retain their preferences.

Selecting **5-point average** averages the current observation and up to four
preceding contiguous valid observations, independently per series. Missing or
invalid values create gaps and reset the affected window. Percentage smoothing
averages individual percentages, not the ratio of runtime means. Windows are
computed before date cropping so overlapping points do not change with the range.

Optional **20%-opacity min-max bands** show raw extrema from each exact rolling
window, on that series' axis. Boundaries are open; only fills close. One-point
windows have zero spread. Bands are observed ranges, not confidence intervals.
Raw mode disables bands while retaining their preference. Hover tooltips expose
raw values, means, extrema, counts and spans.
Focus uses Chart.js's built-in canvas tooltip and color boxes. Text wraps to the
canvas width; averaged mode uses compact spacing and one unit suffix for each
mean/min/max line. Raw values, SDK/day and each series' window count and span
remain visible. Profile and provenance stay in the card/page context rather than
a repeated tooltip footer.

Clicking or tapping a graph point opens a fixed detail panel without replacing
the native hover tooltip; selecting that same point again closes it, while
selecting another point updates it. The panel includes raw values, rolling-window evidence
when enabled, the SDK version/build day/commit timestamp/full hash, the VMR
commit timestamp/full hash when available, and the runtime-pack
version/commit timestamp/full hash. Focus results also show the recorded
runtime commit author and subject. Hashes link to their repository commits.
OS, architecture and CPU are shown per runtime; build time uses the build host.
Missing environments and timestamps are **Not recorded**, not inferred. Keyboard users
can focus a graph and press Enter or Space to toggle its latest visible point;
Escape or the close button dismisses the panel.

The grid uses two columns from 1280px and one below that; below 800px the settings
stack above the cards. This leaves room for the native tooltip while preserving
the four-card desktop layout.

## Data source and limits

Home, Focus and Delta request app-relative `data/views/`. Focus loads SDK12
history and .NET11 GA reference metrics for the selected app.
It validates schema/array lengths and rechecks the index around loading, with
one bounded retry. Required-resource, HTTP and malformed-data failures are
visible errors, not unavailable metrics.

Caches are scoped to the source and publication marker. Flavor/profile/range
changes reuse the loaded all-row publication; **Refresh data** reloads it.
Aborted selections cannot overwrite newer reports. Focus charts have a separate
lifetime from Home charts.

These are historical dimension-matched results, not certified same-environment
experiments. New runs retain OS, architecture and CPU per metric, including replica and
build hosts. Older cells lack this data. Published cells still omit exact
browser version, evaluated build settings,
methodology revision and reliable per-cell timestamps. The examined Havit runtime
jobs used different runners. Header timestamps are representative; index refresh
time is not measurement time. A stable marker does not prove atomic publication
or immutable per-cell provenance.

## Build and preview

Run from the repository root with a .NET SDK that supports CoreCLR WebAssembly
(.NET 11 GA or later) and Node 24+.
No benchmark stages, Docker or wasm-tools installation are needed.
On macOS with Homebrew, include `/opt/homebrew/bin` in `PATH`.

```bash
export PATH="/opt/homebrew/bin:$PATH"
npm run build:viewer
node --experimental-strip-types tests/helpers/serve-viewer.mjs
```

`build:viewer` publishes only `BenchViewer.csproj` to `artifacts/bench-viewer`
using CoreCLR and the `no-workload` preset. The Pages deployment copies this
viewer to the site root. Static sample apps deploy with CoreCLR starting
with .NET 12. Older sample app deployments and Uno Gallery still use Mono.
Telerik Blazor and DevExpress Blazor are never deployed because their output
contains commercially licensed binaries, so the dashboard hides their app links.
If the selected SDK has no Mono runtime pack and no custom pack is supplied,
the existing Uno Gallery snapshot stays in place.
The project restores locked viewer npm dependencies, compiles TypeScript before
static-asset discovery, and copies Bootstrap CSS/map/license. Generated assets
are ignored; the first publish includes fingerprinted modules and an import map.

The loopback helper prints its URL/PID and preserves `/macro-benchmarks/`, MIME
types and SPA fallback. Ctrl-C closes it and removes its temporary mount
symlinks, not published files. `PORT` selects a port (default: an available one);
`VIEWER_WWWROOT` overrides the published root.

### Direct links on GitHub Pages

GitHub Pages serves static files, not Blazor routes. On a direct visit to
`/macro-benchmarks/net12-focus` or `/macro-benchmarks/delta`, the published
`404.html` redirects to the **project root**, carrying the requested path, query
and fragment in a `redirect` parameter. Before Blazor starts, the viewer restores
that same-project URL with `history.replaceState`, without another request.
Recovery rejects malformed URLs, destinations outside the dashboard base path
or origin, and embedded credentials with a console warning.
Normal in-app navigation needs no redirect.

Publish and deploy the updated viewer assets together, including `404.html`,
`index.html` and the fingerprinted modules. The local helper's automatic SPA
fallback does not reproduce Pages' initial 404; browser tests explicitly
exercise that response and the subsequent route restoration.

### Choose the data source

Set `VIEWER_DATA_URL` when starting the helper:

| Value | Data served |
|---|---|
| Unset/empty | Local `wwwroot/data/views/` |
| `https://blazor-playground.github.io/macro-benchmarks/data/views/` | Deployed Pages results |
| `https://raw.githubusercontent.com/Blazor-Playground/macro-benchmarks/gh-pages/data/views/` | Current `gh-pages` branch |
| The preceding URL with a commit SHA instead of `gh-pages` | Immutable publication at that commit |

For example:

```bash
export PATH="/opt/homebrew/bin:$PATH"
VIEWER_DATA_URL=https://blazor-playground.github.io/macro-benchmarks/data/views/ \
  node --experimental-strip-types tests/helpers/serve-viewer.mjs
```

The remote-data proxy forwards only view JSON requests, without client
credentials, caching or fallback to local data. Its source is printed and returned
in `X-Viewer-Data-Source`. It also disables local preview asset caching to avoid
stale assemblies after republishing; benchmark-server caching is unchanged.
Changing sources needs a helper restart, not a rebuild or checkout.

For local/offline data, export the already-fetched publication into the output:

```bash
export PATH="/opt/homebrew/bin:$PATH"
set -o pipefail
git archive --format=tar origin/gh-pages -- data/views |
  tar -xf - -C artifacts/bench-viewer/wwwroot
```

Use an exact commit instead of `origin/gh-pages` to retain an immutable snapshot.
An empty/rebuilding publication remains empty; the helper never chooses an older
snapshot silently.

## Local runtime comparisons

For [local runtime measurements](local-runtime-measurements.md), publish the viewer
as above, then start the helper:

```bash
node --import ./bench/node_modules/tsx/dist/loader.mjs tests/helpers/serve-viewer.mjs
```

Open `VIEWER_LOCAL_URL` (`/net12-focus?local=true`). The helper uses the CLI's
`artifacts/local-runtime/current-result.json` pointer and verifies evidence on each
request. **Reload local data** loads changes; broken evidence is an error.
`dashboard.json` is an offline export, not a live data source.
Local links appear only for available datasets; published links stay unchanged.
Discovery errors are shown. Reload the page to discover newly created datasets.

The local view defaults to mobile startup and desktop for other metrics. Each
curve identifies its recorded mode: CoreCLR after, Mono before and CoreCLR before.
The headline compares after with Mono; the smaller line compares CoreCLR after
with CoreCLR before. Without Mono, the headline uses after vs before.
Recorded commits, dirty state, SDK/pack/TFM and setup warnings remain visible;
local experiments are not relabeled as official SDK history.

[History commands](local-runtime-measurements.md#add-daily-before-measurements)
add/drop source dates without remeasuring after. Dots are before snapshots;
the dashed after line is one fixed reference, labeled with its capture date,
source state and aggregation count. **Matched pair** requires a clean before at
the same base commit and mode.

Failed/pending/running dates are gaps. Failed dates show an error with expandable
build details. Compatible iterations retain history and update the after reference.

## Tests

```bash
export PATH="/opt/homebrew/bin:$PATH"
npm ci
npm ci --prefix src/bench-viewer
npm test
npm run test:e2e
```

- **Unit tests** recompile and import production TypeScript modules. They exercise
  per-app baseline selection (including all-null/one-sided no-workload rows),
  pairing, dates, windows, errors, cache/lifetime handling and chart configuration.
  Network/DOM adapters are stubbed where needed; proxy tests use real loopback HTTP.
- **Browser tests** use the source-built Blazor app, real Chart.js, controls and
  canvas operations. By default Playwright publishes the current checkout, audits
  its assets and serves that output on loopback port 5147. It does not reuse an
  old local preview. Recorded data and the clock are fixed; failure tests also
  inject HTTP or canvas errors. Canvas instrumentation forwards real drawing calls.
- **Fixtures** retain published values from
  `854d0c7ddedde9401b223b696f99a5d753c464ee`: two SDK12 buckets, focus metrics and
  one delta report. In this fixture, Semi Avalonia has native-relink rows for
  both runtimes; Uno Gallery has only Mono measurements.
  The expected-value helper is restricted to its frozen
  September 20 window and unique day/SDK pairs. Separate synthetic browser cases
  use literal expectations for date cropping/lookback and tied SDK variants.

An installed Chrome is used by default; `PLAYWRIGHT_CHANNEL` can select another
installed compatible browser. No test downloads live measurement data or runs
benchmarks. The suite does not validate benchmark-producer accuracy or certify
cross-runner comparability.

To deliberately test an existing source preview, set
`NET12_PREVIEW_URL=http://127.0.0.1:PORT`. That bypasses the automatic publish and
server startup, so it tests the application at that URL, not necessarily the
current checkout. Its view JSON is still fixture-served.
