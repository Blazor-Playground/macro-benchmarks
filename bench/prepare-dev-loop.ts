import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import type { BenchContext } from './src/context.js';
import { installedDebugSdk, publishedDebugSdk, selectDebugMonoSdk } from './src/lib/debug-sdk.js';
import { resolveGitHubToken } from './src/lib/http.js';
import { DEBUG_APPS, getDebugApp } from './src/lib/debug-apps.js';
import type { DebugMonoBaselineRuntime } from './src/lib/debug-results.js';
import { createMonoBaseline, publishedDebugHistory, selectMonoBaseline } from './src/lib/debug-baseline.js';
import { hashDebugSource } from './src/lib/debug-source.js';

const { values } = parseArgs({ options: {
    dotnet: { type: 'string' }, context: { type: 'string' },
    'install-script': { type: 'string' }, 'mono-sdk-dir': { type: 'string' },
    app: { type: 'string' },
} });
if (!values.dotnet || !values.context || !values['install-script'] || !values['mono-sdk-dir']) {
    throw new Error('Required: --dotnet <path> --context <json> --install-script <dotnet-install.sh> --mono-sdk-dir <owned-directory>');
}
const context: Partial<BenchContext> = JSON.parse(await readFile(values.context, 'utf8'));
const apps = values.app ? values.app.split(',') : DEBUG_APPS;
if (apps.some(app => !getDebugApp(app))
    || new Set(apps).size !== apps.length) throw new Error('Expected supported dev-loop applications');
const primary = await installedDebugSdk(values.dotnet, context.sdkInfo);
const token = await resolveGitHubToken();
const info = context.sdkInfo ?? await publishedDebugSdk(primary.sdk.version, primary.rid, fetch, token);
if (!info || info.runtimePackVersion !== primary.runtimeVersion) throw new Error('Installed SDK does not match the published SDK provenance');
const selection = await selectDebugMonoSdk(info, primary.rid, fetch, token);
context.sdkInfo = info;
context.debugDotnet = primary.dotnet;
delete context.debugMonoDotnet;
delete context.debugMonoSdkInfo;
delete context.debugMonoFallback;
delete context.debugMonoBaselines;
if (selection.fallback) {
    console.log(selection.fallback.reason);
    context.debugMonoSdkInfo = selection.sdk;
    context.debugMonoFallback = selection.fallback;
    const history = await publishedDebugHistory(apps);
    const baselines: Record<string, DebugMonoBaselineRuntime> = {};
    for (const app of apps) {
        const appDigest = await hashDebugSource(join(fileURLToPath(new URL('../', import.meta.url)), 'src', app));
        const sources = selectMonoBaseline(history.batches, app, appDigest, selection.sdk, primary.rid);
        if (sources.length < 10) {
            console.log(`${app}: ${sources.length}/10 compatible Mono ${selection.sdk.sdkVersion} runs; collecting this release's baseline`);
            continue;
        }
        if (!history.generation) throw new Error('Mono baseline sources have no publication generation');
        baselines[app] = createMonoBaseline(sources, history.generation);
        console.log(`${app}: reusing ${sources.length} Mono ${selection.sdk.sdkVersion} runs; no Mono trials`);
    }
    context.debugMonoBaselines = baselines;
    if (apps.some(app => !baselines[app])) {
        await promisify(execFile)('bash', [
            values['install-script'], '--version', selection.sdk.sdkVersion, '--architecture', primary.rid.split('-').at(-1)!,
            '--install-dir', values['mono-sdk-dir'],
        ], { maxBuffer: 8 * 1024 * 1024, timeout: 15 * 60_000 }).then(result => console.log(result.stdout));
        const mono = await installedDebugSdk(join(values['mono-sdk-dir'], 'dotnet'), selection.sdk);
        if (!mono.sdk.version.startsWith('11.') || mono.runtimeVersion !== selection.sdk.runtimePackVersion
            || mono.rid !== primary.rid) throw new Error('Mono fallback SDK/version/architecture does not match the selected release/11.0 SDK');
        context.debugMonoDotnet = mono.dotnet;
    }
} else {
    console.log(`Mono pack ${primary.runtimeVersion} is available; both runtimes keep SDK ${primary.sdk.version}`);
}
await writeFile(values.context, JSON.stringify(context, null, 2) + '\n');
