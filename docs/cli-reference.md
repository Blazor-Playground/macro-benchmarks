# CLI Reference

## Usage

```powershell
# Windows
.\bench.ps1 [options]

# Linux / macOS
./bench.sh [options]
```

The wrapper scripts check for Node.js ≥ 24, install `bench/` npm dependencies if needed, then invoke `tsx bench/src/main.ts` with the given arguments.

For local runtime source builds, use the separate
[bootstrap/iterate workflow](local-runtime-measurements.md), not the SDK pipeline
options below. `compare-local-runtime.mjs --help` lists its advanced options,
including check-only prerequisites and saved-results display.

### Local runtime history

Use the current local comparison; keep its after:

```bash
node bench/runtime-bench.mjs history add --from 2026-10-12 --to today --fetch
node bench/runtime-bench.mjs history drop --from 2026-10-17 --to 2026-10-19
```

Ranges are inclusive UTC. A lone `--from` selects one day; no dates adds days
since the latest complete before. Passed dates are kept. Drop changes active
history only, retaining raw files and caches. Both accept `--dry-run` and
`--output`; only non-dry `add --fetch` refreshes runtime `origin/main`.
See [history commands](local-runtime-measurements.md#add-daily-before-measurements).

## Options

### Pipeline control

| Flag | Default | Description |
|------|---------|-------------|
| `--stages <list>` | `resolve-sdk,download-sdk,build,measure,transform-views` | Comma-separated stage names to execute |
| `--context <path>` | | Load/save BenchContext from JSON file (cross-container handoff) |
| `--dry-run` | `false` | Minimal run: empty-browser + dev-loop + chrome + desktop only |
| `--verbose` | `false` | Verbose logging |
| `--help` | | Show help |

### SDK and runtime

| Flag | Default | Description |
|------|---------|-------------|
| `--sdk-channel <ch>` | `12.0` | SDK channel (e.g. 12.0 daily, 11.0 GA) |
| `--sdk-version <ver>` | | Exact SDK version (overrides channel) |
| `--runtime <rt>` | `mono` | Runtime flavor: `mono`, `coreclr` |
| `--runtime-pack <ver>` | | Specific runtime pack version |
| `--runtime-commit <sha>` | | Specific CoreCLR dotnet/runtime commit hash |
| `--runtime-pr <number>` | | CoreCLR dotnet/runtime PR; resolves its fork, branch, and head commit |
| `--runtime-prs <list>` | | Comma-separated runtime PRs/refs merged in order onto the base commit |
| `--runtime-repo <repo>` | `dotnet/runtime` | GitHub repository containing `--runtime-commit` |
| `--runtime-target <mode>` | `wasm` | `wasm`, `host` (host BCL only, e.g. Brotli), or `both`; uses an isolated `.exp-<id>` SDK install when mutating host/SDK files |
| `--host-runtime-libs <list>` | `System.IO.Compression.Brotli` | Host BCL library names built when `--runtime-target` is `host` or `both` |
| `--sdk-commit <ref>` | | Base `dotnet/sdk` commit/ref when building a `StaticWebAssets` SDK overlay |
| `--sdk-prs <list>` | | Comma-separated `dotnet/sdk` PRs/refs merged in order onto the SDK base |
| `--sdk-repo <repo>` | `dotnet/sdk` | GitHub repository containing `--sdk-commit` |
| `--aspnetcore-prs <list>` | | Comma-separated `dotnet/aspnetcore` PRs/refs merged in order |
| `--host-runtime-switches <k=v>` | | Comma-separated `Switch=true|false` entries injected into host SDK tool `runtimeconfig.json` |
| `--experimental` | `false` | Enable strict experiment mode; live-mutating stages throw if invoked |
| `--experiment-id <slug>` | | Immutable `[a-z0-9-]` slug for `bundle-experiment` / `publish-experiment` |

For source builds, these options select CoreCLR; Mono uses upstream
`dotnet/runtime` `release/11.0` with a .NET 11 GA SDK and framework.
`runtimeSources` records each ref, full commit and publishing SDK.
Older results without it keep their same-source `runtimeGitHash` meaning.

### Filters

Comma-separated lists that restrict which combinations get built and measured.

| Flag | Valid values |
|------|-------------|
| `--app <list>` | empty-browser, empty-blazor, blazing-pizza, havit-bootstrap, mud-blazor, micro-benchmarks, uno-gallery, igniteui-light, radzen-blazor, telerik-blazor, devexpress-blazor, blazor-perf, semi-avalonia, avalonia-bench |
| `--preset <list>` | dev-loop, default-publish, no-workload, native-relink, aot, r2r-pgo, r2r-split |
| `--engine <list>` | chrome, firefox, v8, node |
| `--profile <list>` | desktop, mobile |

### Measurement

| Flag | Default | Description |
|------|---------|-------------|
| `--retries <n>` | `0` | Max retries on measurement timeout |
| `--timeout <ms>` | `300000` | Per-measurement timeout in milliseconds |
| `--warm-runs <n>` | `5` | Number of warm/cold reload iterations |
| `--no-headless` | `false` | Launch browsers in headed mode (for debugging) |

### Live developer-loop measurement

These options apply to `measure-dev-loop`, not a separate build flavor.

| Flag | Default | Description |
|------|---------|-------------|
| `--debug-dotnet <path>` | Context SDK or `dotnet` on PATH | Installed SDK executable |
| `--debug-runs <n>` | `5` | Fixed trials per runtime/scenario; fewer than five are smoke-only |
| `--debug-scenarios <list>` | All | `first-run,incremental-run,rebuild,hot-reload,walkthrough` |
| `--debug-browser-channel <name>` | Bundled Chromium | Use `chrome` for installed Chrome |
| `--debug-views-dir <path>` | `artifacts/debug-views` | Local transformed-view destination |

### Docker

| Flag | Description |
|------|-------------|
| `--skip-docker-build` | Reuse existing Docker images |
| `--force-docker-build` | Rebuild images even if they exist |

### Scheduling

| Flag | Default | Description |
|------|---------|-------------|
| `--max-dispatches <n>` | `1` | Max workflow dispatches per schedule run |
| `--repo <owner/name>` | auto-detect | GitHub repository |
| `--branch <name>` | `main` | Branch for dispatch |

### Enumeration

| Flag | Default | Description |
|------|---------|-------------|
| `--major <n>` | `11` | .NET major version for daily enumeration |
| `--months <n>` | `3` | History months to scan |
| `--release-majors <list>` | `8,9,10,11` | Majors for release enumeration |
| `--force-enumerate` | `false` | Re-resolve all versions (ignore cache) |

### Consolidation

| Flag | Description |
|------|-------------|
| `--artifacts-dir <path>` | CI artifacts input directory for result aggregation |

## Examples

### Isolated CI experiments

`experiment-benchmark.yml` runs from `main` with `contents: read` only; it never
touches `tracking` or `gh-pages/data/views`. Defaults: latest `.NET 12` daily SDK
(`sdk_version` pins an exact version), `apps=havit-bootstrap,radzen-blazor`,
`presets=no-workload,aot`, `runtime_target=wasm`, `replicas=2` (`ubuntu-24.04-arm`,
Chrome `desktop,mobile`).

`split_r2r_profile` defaults to the stock Blazor MIBC. Set it to `havit-bootstrap`
with `r2r-split` to reuse the SHA-256-pinned Havit training profile from the
Dec 8 p1A experiment. Experimental CLI builds can also pass a local
`--split-r2r-profile <file.mibc>`. The build records the selected file and
SHA-256. Split R2R accepts WebAssembly packs that configure an explicit
auxiliary filename as well as packs that report the output after compilation.
CoreCLR `aot` and `r2r-pgo` remain unsplit even if the runtime pack defaults to split.

`runtime_prs`, `sdk_prs`, and `aspnetcore_prs` accept comma-separated `<pr>`,
`owner/repo#<pr>`, or `owner/repo@<ref>` specs and merge them in order onto the
selected SDK's base commit via `git merge --no-ff`.

`runtime_target` controls what is built from `dotnet/runtime`:
- `wasm` (default): `browser-wasm` runtime pack + `crossgen2` + `Microsoft.NET.Sdk.WebAssembly.Pack`
- `host`: Linux-x64 host `clr.corelib` + `host_runtime_libs` (default `System.IO.Compression.Brotli`), overlaid into an isolated `.exp-<id>` SDK copy
- `both`: both `wasm` and `host`

```bash
# Multi-PR stack across runtime + sdk with a host tool AppContext switch
gh workflow run experiment-benchmark.yml -R Blazor-Playground/macro-benchmarks \
  -f experiment_id="parallel-brotli-run1" \
  -f experiment_title="Parallel Brotli (runtime#138778 + sdk#57447)" \
  -f runtime_prs="dotnet/runtime#138778" \
  -f runtime_target="host" \
  -f sdk_prs="dotnet/sdk#57447,dotnet/sdk#57448" \
  -f host_runtime_switches="System.IO.Compression.Brotli.EnableParallelCompression=true"

# Split-R2R (eager .r2r.wasm + deferred .1.wasm sidecar) on a fork branch
# Pass presets="no-workload,aot,r2r-split,r2r-pgo" to include full/partial presets in the banner selector.
# Or use runtime_prs="138163,137713" instead of runtime_repo/runtime_ref to compose upstream PRs.
gh workflow run experiment-benchmark.yml -R Blazor-Playground/macro-benchmarks \
  -f experiment_id="wasm-p1-split-run1" \
  -f experiment_title="WASM P1 Split R2R" \
  -f runtime_repo="kotlarmilos/runtime" \
  -f runtime_ref="kotlarmilos-wasm-p1-perf-stack" \
  -f presets="no-workload,r2r-split"
```

Watch the run and optionally publish its bundle to `gh-pages/data/experiments/<id>.json`
(experiment IDs are immutable; publishing different bytes to an existing ID fails):

```bash
EXP_ID="wasm-p1-split-run1"
RUN_ID=$(gh run list -R Blazor-Playground/macro-benchmarks -w experiment-benchmark.yml -L 1 --json databaseId -q '.[0].databaseId')
gh run watch "$RUN_ID" -R Blazor-Playground/macro-benchmarks

rm -rf /tmp/exp && gh run download "$RUN_ID" -R Blazor-Playground/macro-benchmarks -n experiment-bundle -D /tmp/exp
SHA=$(awk '/experiment\.json$/{print $1}' /tmp/exp/SHA256SUMS)

gh workflow run publish-experiment.yml -R Blazor-Playground/macro-benchmarks \
  -f source_run_id="$RUN_ID" \
  -f experiment_id="$EXP_ID" \
  -f expected_sha256="$SHA"
```

View published results at `https://blazor-playground.github.io/macro-benchmarks/net12-focus?experiment=<EXP_ID>`,
or preview locally without publishing by placing `experiment.json` under
`artifacts/experiments/<EXP_ID>/experiment.json` and running `tests/helpers/serve-viewer.mjs`.

### Clean Debug

Use an installed SDK12, Node 24+, root and `bench/` dependencies, and Chromium or
Chrome. These stages restore app dependencies outside timing, without SDK/workload
installation, publishing or tracking/cache/Git updates.

```bash
export PATH="/opt/homebrew/bin:$PATH"
bench/node_modules/.bin/tsx bench/src/main.ts \
  --stages measure-dev-loop,transform-debug-views \
  --debug-dotnet /absolute/path/to/dotnet \
  --app empty-blazor --preset dev-loop --runtime mono,coreclr \
  --debug-runs 1 --debug-browser-channel chrome
```

One trial is correctness smoke; use `--debug-runs 5` for a full batch.
Defaults are `dev-loop`, Empty Blazor, Havit Bootstrap and Radzen Blazor,
Mono/CoreCLR, and desktop Chromium.
`--sdk-version` can enforce an exact installed version. Full local pairs remain
labeled shared-host/non-CI. Avoid overlapping benchmarks, builds or tests.

`--dry-run` and combinations with install, tracking, publish or legacy transform
stages are rejected. `--timeout` bounds waits. Cancellation retains trial evidence
and closes only owned processes.

Raw results are `artifacts/debug-results/debug-*.json`. To inspect failures,
transform the retained records separately:

```bash
export PATH="/opt/homebrew/bin:$PATH"
bench/node_modules/.bin/tsx bench/src/main.ts --stages transform-debug-views \
  --artifacts-dir artifacts/debug-results --debug-views-dir artifacts/debug-views
```

Publication is separate: `--stages publish-debug-views --artifacts-dir <raw-dir>`
requires a clean `gh-pages/` checkout tracking `origin/gh-pages` and changes only
`data/views/debug/`. Do not generate files in that checkout first.
`--dry-run` skips publication. Retries pull and recompute the batch union.

Regular **Benchmark** runs include dev-loop jobs for stock SDK12:
all supported dev-loop apps, five trials per measured runtime, sequentially on a
native `ubuntu-24.04-arm` ARM64 runner, and publication on `main`.
The full job allows up to 150 minutes for the gallery walkthrough and fresh
Mono trials while a compatible baseline is being collected.
PRs and custom runtime/ASP.NET selections skip this job;
dry runs collect one-trial smoke without publishing. Scheduling waits for its
collection and publication to finish. One aggregate job prepares both result
formats and publishes them in one commit/push. Evidence is retained on failure.
There is no separate Clean Debug workflow or build flavor.

If the matching Mono pack is missing, untimed setup selects the latest .NET11 GA
SDK/net11.0 for Mono. Mono collects ten compatible runs per release, then reuses
their filtered mean and skips SDK installation and trials. CoreCLR keeps its
selected SDK/TFM and is still measured. Reused Mono results record inputs and
exclusions and are labelled historical.
HTTP errors or missing GA inputs fail setup; no nightlies or older releases are used.

Local setup needs an installed primary SDK, an owned fallback directory and a
JSON context with `sdkInfo` from `resolve-sdk`, or `{}` for installed-SDK lookup:

```bash
bench/node_modules/.bin/tsx bench/prepare-dev-loop.ts \
  --context /owned/path/dev-loop-context.json \
  --dotnet /owned/path/sdk12/dotnet \
  --install-script /owned/path/dotnet-install.sh \
  --mono-sdk-dir /owned/path/mono11-sdk
bench/node_modules/.bin/tsx bench/src/main.ts \
  --stages measure-dev-loop,transform-debug-views \
  --context /owned/path/dev-loop-context.json \
  --preset dev-loop --runtime mono,coreclr --debug-runs 5
```

### Other pipeline examples

```powershell
# Full dry run — validates pipeline without building or measuring
.\bench.ps1 --dry-run

# Build and measure a single app with a specific preset
.\bench.ps1 --verbose --stages resolve-sdk,download-sdk,build,measure --app blazing-pizza --preset dev-loop

# Enumerate available SDK packs
.\bench.ps1 --stages enumerate-daily-packs,enumerate-release-packs

# Locally rebuild and measure native-component apps with the latest .NET 12 daily.
# Dry-run collects Mono/Chrome/desktop smoke results without publishing.
.\bench.ps1 --stages enumerate-daily-packs,resolve-sdk,download-sdk,build,measure --sdk-channel 12.0 --major 12 --app semi-avalonia,avalonia-bench,uno-gallery --preset native-relink --runtime mono --dry-run

# Measure against a specific SDK version
.\bench.ps1 --sdk-version 11.0.100-preview.3.26117.103 --stages resolve-sdk,download-sdk,build,measure

# Run with a specific runtime commit
.\bench.ps1 --runtime-commit abc123def456 --stages resolve-sdk,download-sdk,build,measure

# Build only (no measurement)
.\bench.ps1 --stages resolve-sdk,download-sdk,build

# Transform and deploy results
.\bench.ps1 --stages transform-views,update-views
```

Uno bootstrap 10.0.22 needs a .NET 12 lifecycle compatibility workaround:
the Uno project patches its generated bootstrap asset to register callbacks through
`withModuleConfig` before runtime creation. NuGet's shared package cache is not
modified. The workaround is version-gated; review/remove it when upgrading Uno's
bootstrap package.
