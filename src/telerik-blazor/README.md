# Telerik UI for Blazor offline samples

The component library is **Telerik.UI.for.Blazor 16.1.0 from nuget.org**, pinned in
[`versions.props`](../versions.props). Telerik UI for Blazor is a commercial library;
this repository contains no license key and never builds the components from source.

The application pages, layouts, models, services and assets are adapted from two
sample applications in [telerik/blazor-ui](https://github.com/telerik/blazor-ui/tree/master/sample-applications)
(commit `25eca7a`), under the included [MIT license](LICENSE):

- [Blazor Healthcare](https://github.com/telerik/blazor-ui/tree/master/sample-applications/blazor-healthcare-app)
  in [`Healthcare/`](Healthcare) — Grid, Scheduler, Chart, ArcGauge, Editor, Chat, Form,
  Window, Popover, Popup, AutoComplete, MultiSelect, DropDownList, ListView and more.
- [Blazor Financial Dashboard](https://github.com/telerik/blazor-ui/tree/master/sample-applications/blazor-financial-dashboard)
  in [`Finance/`](Finance) — Drawer, AppBar, Grid, Chart, StockChart, ArcGauge, TabStrip,
  PanelBar, AIPrompt, Form, MaskedTextBox, Notification, ProgressBar and more.

The official Telerik component catalog (`demos.telerik.com/blazor-ui`) is not open source,
so these two complete sample applications provide the broadest openly licensed coverage.

## Licensing

Without a Telerik license key, the build reports `TKL0xx`/`TKL1xx` warnings and the
components render a trial banner and watermark. Both are rendered locally and make no
network requests. Benchmark results therefore include the unlicensed trial overlay.

The published output contains the commercial Telerik binaries, so the benchmark CLI never
deploys this app to GitHub Pages (`licenseRestricted` in `bench/src/enums.ts`), and the
dashboard does not link to it.

## Adaptations

- One standalone Blazor WebAssembly app instead of two interactive-server Blazor Web Apps.
  Healthcare routes are under `/healthcare` and Financial Dashboard routes under `/finance`;
  internal links and navigation calls were rewritten accordingly. The original namespaces
  are kept through `@namespace` in each `Components/_Imports.razor`.
- Each application keeps its own layout. Its global stylesheet (`wwwroot/css/healthcare.css`
  or `wwwroot/css/finance.css`) is loaded through `<HeadContent>` only while one of its
  pages is shown, because the two global stylesheets conflict.
- Google Fonts are served locally: Poppins and Roboto (latin subset) under the
  SIL Open Font License ([Poppins](wwwroot/fonts/OFL-poppins.txt),
  [Roboto](wwwroot/fonts/OFL-roboto.txt)).
- Healthcare photos are downscaled to 384 px from multi-megabyte originals; unused images
  are omitted.
- Server-only parts are removed: the error and not-found pages, the reconnect modal, the
  cookie-based currency switcher with its culture controller, and the resource-based
  Telerik localizer (components use their built-in English messages).
- Simulated network latency (`Task.Delay`) in Financial Dashboard page loads is removed,
  and its generated data uses seeded random sources so every run renders the same values.
  Chat typing delays and resize debouncing still run only after user interaction.
- The Healthcare main layout now disposes its navigation subscription, and the Financial
  Dashboard resize observer uses `pagehide` instead of the blocked `unload` event.

## Walkthrough

[`GalleryPages.cs`](Gallery/GalleryPages.cs) is the explicit inventory of all 24 routed
pages. The gallery home page exposes it as `data-benchmark-route` links.
[`telerik-walkthrough.ts`](../../bench/src/lib/telerik-walkthrough.ts) performs all
client-side navigations inside one browser evaluation. Each page must finish its
asynchronous component parameter initialization and render, followed by two animation
frames. The initial gallery load and final return to the gallery are not timed.

The app follows the SDK-selected target framework on .NET 10 and later.

```powershell
.\bench.ps1 --app telerik-blazor --runtime mono,coreclr --preset no-workload --engine chrome
```

## Offline browser validation

From the repository root, publish with the SDK/runtime under test:

```powershell
dotnet publish src\telerik-blazor\TelerikBlazor.csproj -bl:artifacts\telerik-publish.binlog -p:RuntimeFlavor=CoreCLR -p:BenchmarkPreset=NoWorkload -o artifacts\telerik-validation
$env:TELERIK_WWWROOT = (Resolve-Path artifacts\telerik-validation\wwwroot).Path
Push-Location bench
node --import tsx --test tests\telerik-walkthrough.test.ts
Pop-Location
```

The opt-in test visits every page, blocks and records external requests, and fails on
HTTP errors, browser exceptions, Blazor errors or missing routes. It also checks Grid data
in both applications and that only the active application's stylesheet is loaded.
