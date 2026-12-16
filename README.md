# .NET Browser WASM Benchmark Suite

Daily performance tracking for .NET WebAssembly in browsers. Automatically builds sample apps against the latest nightly .NET SDK, measures load time, download size, and memory across engines and build configurations, then publishes the results to a [live dashboard](https://blazor-playground.github.io/macro-benchmarks/).

## Apps benchmarked

| App | Description |
|-----|-------------|
| **empty-browser** | Minimal .NET WASM console app — baseline for startup and size |
| **empty-blazor** | Bare Blazor WebAssembly app — framework overhead baseline |
| **blazing-pizza** | Real-world Blazor PWA with routing, local storage |
| **micro-benchmarks** | JS↔C# interop, JSON parsing, and exception-handling ops/sec |
| **havit-bootstrap** | Havit Blazor Bootstrap component library |
| **mud-blazor** | MUD Blazor Material Design component library |
| **igniteui-light** | Infragistics FOSS component library |
| **radzen-blazor** | Offline Radzen component gallery using the NuGet library, with a full-page navigation walkthrough (.NET 9+) |
| **telerik-blazor** | Offline Telerik UI for Blazor Healthcare and Financial Dashboard samples using the commercial NuGet library, with a full-page navigation walkthrough (.NET 10+; built without a license key and never deployed) |
| **devexpress-blazor** | Offline DevExpress Blazor demo catalog (core components, Pivot Table and Rich Text Editor) using the commercial NuGet library, with a 60-component navigation walkthrough (.NET 10+; built without a license key and never deployed) |
| **avalonia-bench** | Minimal Avalonia app — startup plus virtualization, templates, styling, text, Skia drawing, rendering (FPS) and dispatcher scenarios |

## Pipeline stages

The benchmarking CLI (`bench.ps1` / `bench.sh`) orchestrates these stages:

1. **enumerate-daily-packs / enumerate-release-packs** — Query NuGet feeds for available SDK versions
2. **resolve-sdk** — Pick an SDK (latest, by version, or by commit) and fetch runtime/SDK commit SHAs
3. **download-sdk** — Install the .NET SDK via dotnet-install scripts
4. **build** — `dotnet publish` each (app × preset × runtime) combination
5. **measure** — Launch browsers (Chrome/Firefox via Playwright) or CLI engines (V8/Node), collect metrics
6. **transform-views** — Aggregate result JSON into weekly/release views for the dashboard
7. **update-views** — Commit views to the gh-pages branch

Default: `resolve-sdk,download-sdk,build,measure,transform-views`

## Build presets

| Preset | Config | Native | Description |
|--------|--------|:------:|-------------|
| dev-loop | Debug | SDK default | Clean Debug; sets only Configuration=Debug |
| default-publish | SDK default | SDK default | Clean publish with SDK/app defaults and no lane feature overrides |
| no-workload | Release | — | Baseline release; trimmed, no native build or ReadyToRun |
| native-relink | Release | ✓ | Native WASM via Emscripten, no AOT |
| aot | Release | Mono | Full Mono AOT or full CoreCLR R2R (SDK-default composite mode) |
| r2r-pgo | Release | App-dependent | CoreCLR profile-guided partial R2R |
| r2r-split | Release | App-dependent | Opt-in CoreCLR split R2R (`--auxiliary-modules` + MIBC; eager + `.1.wasm` sidecar) |

## Metrics collected

- **Compile time** — wall-clock `dotnet publish` duration
- **Disk size** — native `.wasm` and managed `.dll` sizes
- **Download size** — compressed bytes over the wire (Chrome CDP)
- **Time to first render** — cold and warm navigation to the first paint opportunity after initial app content is ready; shown above the separate managed-initialization timings
- **Memory peak** — max JS heap observed during load
- **Walkthrough timing** — interactive navigation scenarios (pizza, havit, mud, Radzen and other galleries)
- **Microbenchmark ops/sec** — JS interop, JSON parse, exception handling

**NET12 dev-loop** (`/net12-debug`) measures clean-Debug run-to-render,
hot reload, incremental rebuild and optional walkthroughs using the existing
`dev-loop` preset. See [metric definitions](docs/metrics.md#clean-debug-developer-loop)
and [local commands](docs/cli-reference.md#clean-debug).

## Running locally

Prerequisites: Node.js ≥ 24, .NET SDK (downloaded automatically).

```powershell
# Windows
.\bench.ps1 --verbose --stages enumerate-daily-packs,enumerate-release-packs,resolve-sdk,download-sdk,build,measure --preset dev-loop --app blazing-pizza --dry-run

.\bench.ps1 --sdk-version 12.0.100-alpha.1.26460.113 --runtime-pr 132419 --runtime coreclr --stages enumerate-daily-packs,resolve-sdk,download-sdk,build-runtime,build,measure --app semi-avalonia --preset aot --engine chrome --dry-run
```

```bash
# Linux / macOS
./bench.sh --verbose --stages resolve-sdk,download-sdk,build,measure --preset dev-loop --app blazing-pizza --dry-run
```

Use `--help` for all options.

To measure Havit against local runtime changes, run
`node bench/bootstrap.mjs <path-to-local-runtime-build>`, then
`node bench/iterate.mjs` after edits. Composite R2R is the default; clean controls
are cached without switching your checkout.
See [Local runtime measurements](docs/local-runtime-measurements.md).

Add or remove source-day history for the currently selected local experiment:

```bash
node bench/runtime-bench.mjs history add --from 2026-10-12 --to today --fetch
node bench/runtime-bench.mjs history drop --from 2026-10-20 --dry-run
```

Add keeps passed dates and after; drop keeps raw files and caches.

## CI/CD

- **benchmark.yml** — Daily + manual: resolve → build → measure → deploy results ([recent runs](https://github.com/blazor-playground/macro-benchmarks/actions/workflows/benchmark.yml))
- **experiment-benchmark.yml** — Manual (`main`, read-only): builds and measures single/stacked PRs or fork refs across `runtime`, `sdk`, and `aspnetcore` without mutating `tracking` or live views ([commands](docs/cli-reference.md#isolated-ci-experiments))
- **publish-experiment.yml** — Manual (`main`): publishes a verified run's `experiment.json` to `gh-pages/data/experiments/<id>.json` for `/net12-focus?experiment=<id>`
- **docker-build.yml** — Weekly: builds `browser-bench-build` and `browser-bench-measure` container images
- **schedule.yml** — Dispatches benchmarks for SDK channels

## Repository layout

```
bench/           TypeScript CLI — pipeline orchestration and measurement
src/             .NET sample apps and MSBuild configuration
docker/          Container images for CI (Ubuntu 24.04, Node 24, Playwright, V8)
artifacts/       Local build outputs, results, and downloaded SDKs
tracking/        Cache branch for SDK enumeration state
gh-pages/        Dashboard (Blazor WASM) + published app snapshots + result views
```

See [docs/](docs/) for detailed documentation.