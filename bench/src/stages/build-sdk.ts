import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { BenchContext } from '../context.js';
import { exec } from '../exec.js';
import { checkoutAndComposeSource, type ComposedSourcePlan } from '../lib/experiment-sources.js';
import { computeTreeDigest } from '../lib/tree-digest.js';
import { banner, info } from '../log.js';

const OVERLAY_DIR_NAME = 'sdk-overlay';
const OVERLAY_MANIFEST = 'overlay-manifest.json';

interface SdkOverlayManifest {
    schemaVersion: 1;
    component: 'sdk-staticwebassets';
    baseCommit: string;
    mergedCommit: string;
    overlays: Array<{ kind: string; repo: string; ref: string; commit: string; prNumber?: number }>;
    treeSha256: string;
}

function getSdkCloneDir(artifactsDir: string): string {
    return join(artifactsDir, 'sdk-src');
}

function getSdkOverlayDir(artifactsDir: string): string {
    return join(artifactsDir, OVERLAY_DIR_NAME);
}

export async function validateSdkOverlayManifest(
    overlayDir: string,
    expectedPlan: ComposedSourcePlan,
): Promise<SdkOverlayManifest> {
    const manifestPath = join(overlayDir, OVERLAY_MANIFEST);
    if (!existsSync(manifestPath)) {
        throw new Error(`Missing SDK overlay manifest at ${manifestPath}`);
    }
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as SdkOverlayManifest;
    if (manifest.schemaVersion !== 1 || manifest.component !== 'sdk-staticwebassets') {
        throw new Error(`Invalid SDK overlay manifest in ${overlayDir}`);
    }
    if (manifest.baseCommit !== expectedPlan.base.commit) {
        throw new Error(
            `SDK overlay base commit '${manifest.baseCommit}' does not match expected '${expectedPlan.base.commit}'`,
        );
    }
    if (expectedPlan.mergedCommit && manifest.mergedCommit !== expectedPlan.mergedCommit) {
        throw new Error(
            `SDK overlay merged commit '${manifest.mergedCommit}' does not match expected '${expectedPlan.mergedCommit}'`,
        );
    }
    const expectedKeys = expectedPlan.overlays.map(o => `${o.repo}@${o.commit}`);
    const actualKeys = (manifest.overlays ?? []).map(o => `${o.repo}@${o.commit}`);
    if (JSON.stringify(expectedKeys) !== JSON.stringify(actualKeys)) {
        throw new Error('SDK overlay patch list does not match expected composed SDK plan.');
    }

    const payloadDir = join(overlayDir, 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets');
    const digest = await computeTreeDigest(payloadDir);
    if (digest.treeSha256 !== manifest.treeSha256) {
        throw new Error(
            `SDK overlay tree digest mismatch: expected ${manifest.treeSha256}, got ${digest.treeSha256}`,
        );
    }
    return manifest;
}

async function buildStaticWebAssetsOverlay(
    cloneDir: string,
    outputDir: string,
    platform: 'windows' | 'linux' | 'darwin',
): Promise<void> {
    const isWin = platform === 'windows';
    const tasksProj = join(cloneDir, 'src', 'StaticWebAssetsSdk', 'Tasks', 'Microsoft.NET.Sdk.StaticWebAssets.Tasks.csproj');
    const toolProj = join(cloneDir, 'src', 'StaticWebAssetsSdk', 'Tool', 'Microsoft.NET.Sdk.StaticWebAssets.Tool.csproj');

    banner('Build SDK StaticWebAssets (Tasks + Tool)');
    if (isWin) {
        const script = join(cloneDir, 'build.cmd');
        await exec('cmd', ['/c', script, '-projects', tasksProj, '-restore', '-build', '-c', 'Release'], {
            cwd: cloneDir,
            label: 'sdk build StaticWebAssets.Tasks',
        });
    } else {
        await exec('bash', ['-c', `chmod +x "${join(cloneDir, 'build.sh')}" "${join(cloneDir, 'eng', 'common', 'build.sh')}" 2>/dev/null || true`]);
        await exec('bash', [join(cloneDir, 'build.sh'), '-projects', tasksProj, '-restore', '-build', '-c', 'Release'], {
            cwd: cloneDir,
            label: 'sdk build StaticWebAssets.Tasks',
        });
    }
    const repoDotnet = join(cloneDir, '.dotnet', isWin ? 'dotnet.exe' : 'dotnet');
    await exec(repoDotnet, ['publish', toolProj, '-c', 'Release'], {
        cwd: cloneDir,
        label: 'sdk publish StaticWebAssets.Tool',
    });

    const builtSdkLayout = join(cloneDir, 'artifacts', 'bin', 'Release', 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets');
    const toolBinRoot = join(cloneDir, 'artifacts', 'bin', 'Microsoft.NET.Sdk.StaticWebAssets.Tool', 'Release');
    if (!existsSync(builtSdkLayout) || !existsSync(toolBinRoot)) {
        throw new Error(`Expected StaticWebAssets build outputs not found under ${cloneDir}/artifacts/bin`);
    }

    const tfmDirs = (await readdir(toolBinRoot, { withFileTypes: true })).filter(d => d.isDirectory());
    const tfmEntry = tfmDirs.find(d => existsSync(join(toolBinRoot, d.name, 'publish', 'Microsoft.NET.Sdk.StaticWebAssets.Tool.dll')));
    if (!tfmEntry) {
        throw new Error(`Published Microsoft.NET.Sdk.StaticWebAssets.Tool.dll not found under ${toolBinRoot}`);
    }

    await rm(outputDir, { recursive: true, force: true });
    const destSdkRoot = join(outputDir, 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets');
    await mkdir(destSdkRoot, { recursive: true });
    await cp(builtSdkLayout, destSdkRoot, { recursive: true });

    const destToolsTfm = join(destSdkRoot, 'tools', tfmEntry.name);
    await mkdir(destToolsTfm, { recursive: true });
    await cp(join(toolBinRoot, tfmEntry.name, 'publish'), destToolsTfm, { recursive: true });
}

export async function run(ctx: BenchContext): Promise<BenchContext> {
    banner('Build SDK Overlay');

    if (!ctx.sdkBuildRequired) {
        info('SDK source build not required — skipping');
        return ctx;
    }

    const plan = ctx.composedSources?.sdk;
    if (!plan) {
        throw new Error('build-sdk stage requires ctx.composedSources.sdk (run resolve-sdk first)');
    }

    const overlayDir = getSdkOverlayDir(ctx.artifactsDir);
    if (existsSync(join(overlayDir, OVERLAY_MANIFEST))) {
        info(`Found pre-built SDK overlay at ${overlayDir} — verifying provenance & digest`);
        const verified = await validateSdkOverlayManifest(overlayDir, plan);
        return {
            ...ctx,
            sdkOverlayDir: overlayDir,
            composedSources: {
                ...ctx.composedSources,
                sdk: { ...plan, mergedCommit: verified.mergedCommit },
            },
        };
    }

    const cloneDir = getSdkCloneDir(ctx.artifactsDir);
    await exec('git', ['config', '--global', '--add', 'safe.directory', cloneDir], { throwOnError: false });
    const checkedOut = await checkoutAndComposeSource(plan, cloneDir);
    info(`Composed SDK tree at ${checkedOut.mergedCommit}`);

    await buildStaticWebAssetsOverlay(cloneDir, overlayDir, ctx.platform);
    const payloadDir = join(overlayDir, 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets');
    const digest = await computeTreeDigest(payloadDir);

    const manifest: SdkOverlayManifest = {
        schemaVersion: 1,
        component: 'sdk-staticwebassets',
        baseCommit: checkedOut.base.commit,
        mergedCommit: checkedOut.mergedCommit!,
        overlays: checkedOut.overlays.map(o => ({
            kind: o.kind,
            repo: o.repo,
            ref: o.ref,
            commit: o.commit,
            ...(o.prNumber !== undefined ? { prNumber: o.prNumber } : {}),
        })),
        treeSha256: digest.treeSha256,
    };
    await writeFile(join(overlayDir, OVERLAY_MANIFEST), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    info(`Staged SDK StaticWebAssets overlay (${digest.fileCount} files, SHA-256 ${digest.treeSha256.slice(0, 12)})`);

    return {
        ...ctx,
        sdkOverlayDir: overlayDir,
        composedSources: {
            ...ctx.composedSources,
            sdk: checkedOut,
        },
    };
}
