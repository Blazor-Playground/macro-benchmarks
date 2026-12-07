import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

export interface TreeDigest {
    fileCount: number;
    totalBytes: number;
    treeSha256: string;
}

export async function computeTreeDigest(rootDir: string, ignoreNames?: ReadonlySet<string>): Promise<TreeDigest> {
    const entries = await readdir(rootDir, { recursive: true, withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
        if (!entry.isFile() || ignoreNames?.has(entry.name)) continue;
        const parentPath = entry.parentPath || entry.path;
        files.push(join(parentPath, entry.name));
    }

    const normalized = files
        .map(fullPath => ({
            fullPath,
            relPath: relative(rootDir, fullPath).split(sep).join('/'),
        }))
        .sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0));

    const treeHash = createHash('sha256');
    let totalBytes = 0;

    for (const { fullPath, relPath } of normalized) {
        const [info, content] = await Promise.all([stat(fullPath), readFile(fullPath)]);
        const execBit = (info.mode & 0o111) !== 0 ? 'x' : '-';
        const fileSha = createHash('sha256').update(content).digest('hex');
        totalBytes += info.size;
        treeHash.update(`${execBit} ${info.size} ${fileSha} ${relPath}\n`, 'utf8');
    }

    return {
        fileCount: normalized.length,
        totalBytes,
        treeSha256: treeHash.digest('hex'),
    };
}
