import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';

export const STAGED_BROWSER_ASSETS = ['runtime-ready.mjs', 'startup-metrics.mjs'];
export const SHARED_SOURCE_FILES = [
    'Directory.Build.props', 'Directory.Build.targets', 'versions.props', 'presets.props', 'runtimes.props',
    ...STAGED_BROWSER_ASSETS,
];

export function isStagedBrowserAsset(directory: string, name: string): boolean {
    return STAGED_BROWSER_ASSETS.includes(name) && basename(directory) === 'wwwroot';
}

export async function hashDebugSource(root: string): Promise<string> {
    const hash = createHash('sha256');
    async function walk(dir: string, prefix: string): Promise<void> {
        for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
            if (['bin', 'obj', 'node_modules', 'artifacts', '.git'].includes(entry.name)) continue;
            if (isStagedBrowserAsset(dir, entry.name)) continue;
            if (entry.isSymbolicLink()) throw new Error(`Source snapshot cannot contain symlinks: ${join(dir, entry.name)}`);
            const path = join(dir, entry.name);
            if (entry.isDirectory()) await walk(path, `${prefix}${entry.name}/`);
            else if (entry.isFile()) { hash.update(`${prefix}${entry.name}\0`); hash.update(await readFile(path)); }
        }
    }
    await walk(root, '');
    return hash.digest('hex');
}
