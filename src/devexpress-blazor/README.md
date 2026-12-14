# DevExpress Blazor offline demo catalog

The component libraries are **DevExpress.Blazor, DevExpress.Blazor.PivotTable,
DevExpress.Blazor.RichEdit and DevExpress.Images.Blazor 26.1.7 from nuget.org**, pinned in
[`versions.props`](../versions.props). DevExpress Blazor is a commercial library; this
repository contains no license key and never builds the components from source.

The pages, layouts, services, demo metadata and assets are adapted from the official
DevExpress Blazor demo catalog in
[DevExpress/demos-blazor](https://github.com/DevExpress/demos-blazor/tree/6eb8152/Blazor/BlazorDemo.Wasm)
(`Blazor/BlazorDemo.Wasm`, commit `6eb8152`), the source of `demos.devexpress.com/blazor`.
Upstream distributes them "as is" under the DevExpress EULA, reproduced in [LICENSE](LICENSE);
third-party notices are in [NOTICE.txt](NOTICE.txt).

## Licensing

Without a DevExpress license key, the build reports `DX1000`/`DX1001` warnings and the
components render an orange "For evaluation purposes only" banner at the top of the page.
It is rendered locally and makes no network requests. Benchmark results therefore include
the evaluation banner.

The published output contains the commercial DevExpress binaries, so the benchmark CLI never
deploys this app to GitHub Pages (`licenseRestricted` in `bench/src/enums.ts`), and the
dashboard does not link to it.

## Adaptations

- One standalone Blazor WebAssembly project instead of the upstream hosted demo
  (server, client and shared projects). Every demo data endpoint was exported once from the
  official server into static files under `wwwroot/data`, which the client data providers
  read through `HttpClient` from the app's own origin.
- Included: Grid, TreeList, Filter Builder, Pivot Table, Data Editors, Gauges, Charts, Map,
  Layout, Navigation, Ribbon, Dialogs and Windows, Buttons, File Management, HTML Editor,
  Rich Text Editor, Scheduler, Progress Indicators and Icon Library demos (252 routed pages).
- Map uses the Azure provider against an offline mock,
  [`wwwroot/lib/mock-azure-maps.js`](wwwroot/lib/mock-azure-maps.js). It defines
  `window.atlas` (so DevExtreme never downloads the Azure Maps SDK), draws synthetic city-block
  tiles, markers, popups and route lines, answers the geocode and route-directions REST calls
  in-page, and redirects DxMap's stylesheet link to `mock-azure-maps.css`. The upstream map
  API keys are replaced with placeholders.
- Removed: Reporting and PDF Viewer (both render through native SkiaSharp, which needs
  native relinking), every AI-powered demo (AI chat,
  Grid AI assistant and semantic search, HTML/Rich Text Editor AI, Smart Paste, Smart
  Autocomplete), and demos that require the DevExpress-hosted large database (large
  queryable, instant feedback, 1M-row and server-mode demos). Removed pages are also removed
  from the demo navigation metadata.
- All scripts, stylesheets, fonts and images are served from the app itself; nothing is
  loaded from a CDN. `wwwroot/lib/vendor` contains highlight.js 11.5.0 with its
  `cshtml-razor` grammar, clipboard.js 2.0.6, and the highlight.js 9.15.6 `default` and
  `androidstudio` theme stylesheets (highlight.js is BSD-3-Clause, clipboard.js MIT).
- Demo source tabs (`View Source`) read source files embedded into the assembly at build time.
- `ImplicitUsings` is enabled for the copied sources, and upstream analyzer noise
  (`BL0016`, `CS0618`, `CS8632`, `DX0006`, `DX0025`) is suppressed with `NoWarn`.

## Walkthrough

[`GalleryPages.cs`](Gallery/GalleryPages.cs) lists the first demo page of each of 61
components from the catalog metadata. Drawer, Grid Layout and Layout Breakpoint are left out
because their demos load a second app instance in an iframe. The home page exposes the list
as `data-benchmark-route` links in a "Component gallery" section.
[`devexpress-walkthrough.ts`](../../bench/src/lib/devexpress-walkthrough.ts) performs all
client-side navigations inside one browser evaluation.

Each page must finish its asynchronous parameter initialization and render, followed by two
animation frames. On pages that use a demo data source (Grid, Charts and others), the
acknowledgment also waits until the data source is prepared and the demo content has
rendered. Component-internal loading indicators, for example Pivot Table data
summarization or Rich Text Editor document loading, are not awaited. The initial gallery load
and final return to the gallery are not timed.

The app follows the SDK-selected target framework on .NET 10 and later.

```powershell
.\bench.ps1 --app devexpress-blazor --runtime mono,coreclr --preset no-workload --engine chrome
```

## Offline browser validation

From the repository root, publish with the SDK/runtime under test:

```powershell
dotnet publish src\devexpress-blazor\DevExpressBlazor.csproj -bl:artifacts\devexpress-publish.binlog -p:RuntimeFlavor=CoreCLR -p:BenchmarkPreset=NoWorkload -o artifacts\devexpress-validation
$env:DEVEXPRESS_WWWROOT = (Resolve-Path artifacts\devexpress-validation\wwwroot).Path
Push-Location bench
node --import tsx --test tests\devexpress-walkthrough.test.ts
Pop-Location
```

The opt-in test visits every gallery page, blocks and records external requests, and fails
on HTTP errors, browser exceptions, Blazor errors or missing routes. It also checks that the
Grid page acknowledges rendering only after its rows are present.
