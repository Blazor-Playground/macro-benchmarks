import { mkdir, readdir, rm } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { existsSync } from 'node:fs';
import { exec } from '../exec.js';
import { info } from '../log.js';

/** Workload pack carrying the browser app build targets (e.g. BrowserWasmApp.CoreCLR.targets) and tasks. */
export const WASM_WORKLOAD_SDK_PACK_ID = 'Microsoft.NET.Runtime.WebAssembly.Sdk';

/**
 * Find a .nupkg file in a directory by package ID prefix. Symbols packages are ignored.
 */
export async function findNupkg(dir: string, prefix: string): Promise<string | null> {
    if (!existsSync(dir)) return null;
    const files = await readdir(dir);
    const match = files.find(f => f.toLowerCase().startsWith(prefix.toLowerCase())
        && f.endsWith('.nupkg') && !f.endsWith('.symbols.nupkg'));
    return match ? join(dir, match) : null;
}

/**
 * Parse the version string from a .nupkg filename given the known package ID prefix.
 * e.g. "Microsoft.NETCore.App.Runtime.Mono.browser-wasm.11.0.0-dev.nupkg" → "11.0.0-dev"
 */
export function parseVersionFromNupkg(nupkgPath: string, prefix: string): string {
    const filename = basename(nupkgPath, '.nupkg');
    return filename.slice(prefix.length + 1); // +1 for the dot separator
}

export async function extractNupkg(nupkgPath: string, extractDir: string): Promise<void> {
    await mkdir(extractDir, { recursive: true });
    // nupkg files are zip archives
    info(`Extracting ${basename(nupkgPath)} to ${extractDir}`);
    try {
        await exec('tar', ['-xf', nupkgPath, '-C', extractDir], {
            label: 'extract nupkg',
            throwOnError: true,
        });
    } catch {
        // GNU tar can't read zip archives: use unzip on Linux or PowerShell on Windows
        if (process.platform === 'win32') {
            await exec('powershell', [
                '-Command',
                `Expand-Archive -Path '${nupkgPath}' -DestinationPath '${extractDir}' -Force`,
            ], { label: 'extract nupkg (PowerShell)' });
        } else {
            await exec('unzip', ['-o', nupkgPath, '-d', extractDir], {
                label: 'extract nupkg (unzip)',
            });
        }
    }
}

/**
 * Replace the content of every installed version of a workload pack in an SDK with a package built from
 * source, so the installed workload uses targets that match the source-built runtime pack.
 * Returns the overlaid pack versions.
 */
export async function overlayWorkloadPack(sdkDir: string, packId: string, nupkgPath: string): Promise<string[]> {
    const packRoot = join(sdkDir, 'packs', packId);
    const versions = existsSync(packRoot) ? await readdir(packRoot) : [];
    if (versions.length === 0) {
        throw new Error(`Workload pack ${packId} is not installed in ${sdkDir}; install the workload first.`);
    }
    for (const version of versions) {
        const versionDir = join(packRoot, version);
        await rm(versionDir, { recursive: true, force: true });
        await extractNupkg(nupkgPath, versionDir);
    }
    return versions;
}
