import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, readdir, stat, access } from 'node:fs/promises';
import { join, extname, resolve, normalize } from 'node:path';
import type { SdkInfo } from '../context.js';
import type { MetricKey } from '../enums.js';
import { computeTreeDigest, PUBLISH_TREE_DIGEST_OPTIONS } from './tree-digest.js';

// ── Types ────────────────────────────────────────────────────────────────────

export interface StaticServer {
    port: number;
    /** Number of HTTP requests served since last reset. */
    readonly requestCount: number;
    /** Returns the current request count and resets the counter to 0. */
    resetRequestCount: () => number;
    close: () => Promise<void>;
}

export interface FileSizes {
    diskSizeNative: number;
    diskSizeAssemblies: number;
}

// ── MIME Types ───────────────────────────────────────────────────────────────

const MIME_TYPES: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.wasm': 'application/wasm',
    '.dat': 'application/octet-stream',
    '.dll': 'application/octet-stream',
    '.pdb': 'application/octet-stream',
    '.blat': 'application/octet-stream',
    '.bin': 'application/octet-stream',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.svg': 'image/svg+xml',
};

// ── Static HTTP Server ───────────────────────────────────────────────────────

/**
 * Start a static HTTP server with COOP/COEP headers required for
 * SharedArrayBuffer support (needed by .NET threading).
 *
 * Includes path traversal protection.
 */
export function startStaticServer(webRoot: string, port = 0, basePath = '/'): Promise<StaticServer> {
    const root = resolve(webRoot);
    const etag = '"' + Date.now().toString(36) + '"';
    let requestCount = 0;

    return new Promise((resolveP, reject) => {
        const server: Server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
            requestCount++;
            let filePath: string | undefined;
            try {
                let urlPath = new URL(req.url || '/', `http://localhost`).pathname;
                if (!urlPath.startsWith(basePath)) {
                    res.writeHead(404);
                    res.end('Not Found');
                    return;
                }
                urlPath = '/' + urlPath.slice(basePath.length);
                if (urlPath === '/') urlPath = '/index.html';

                // Path traversal protection
                filePath = normalize(join(root, urlPath));
                if (!filePath.startsWith(root)) {
                    res.writeHead(403);
                    res.end('Forbidden');
                    return;
                }

                const ext = extname(filePath).toLowerCase();
                const mime = MIME_TYPES[ext] ?? 'application/octet-stream';

                // Negotiate pre-compressed variants (.br / .gz on disk)
                const accept = req.headers['accept-encoding'] || '';
                let servePath = filePath;
                let encoding: string | undefined;
                if (accept.includes('br')) {
                    try { await access(filePath + '.br'); servePath = filePath + '.br'; encoding = 'br'; }
                    catch { /* no .br variant */ }
                }
                if (!encoding && accept.includes('gzip')) {
                    try { await access(filePath + '.gz'); servePath = filePath + '.gz'; encoding = 'gzip'; }
                    catch { /* no .gz variant */ }
                }

                const content = await readFile(servePath);

                // ETag-based caching: return 304 if content unchanged
                const ifNoneMatch = req.headers['if-none-match'];
                if (ifNoneMatch === etag) {
                    res.writeHead(304, {
                        'ETag': etag,
                        'Cache-Control': 'max-age=600',
                        'Cross-Origin-Opener-Policy': 'same-origin',
                        'Cross-Origin-Embedder-Policy': 'require-corp',
                    });
                    res.end();
                    return;
                }

                const headers: Record<string, string | number> = {
                    'Content-Type': mime,
                    'Content-Length': content.length,
                    'ETag': etag,
                    'Cache-Control': 'max-age=600',
                    'Cross-Origin-Opener-Policy': 'same-origin',
                    'Cross-Origin-Embedder-Policy': 'require-corp',
                    'Timing-Allow-Origin': '*',
                };
                if (encoding) headers['Content-Encoding'] = encoding;

                res.writeHead(200, headers);
                res.end(content);
            } catch (e: unknown) {
                const code = (e as NodeJS.ErrnoException).code;
                if (code === 'ENOENT' || code === 'EISDIR') {
                    // SPA fallback: serve index.html for extensionless paths
                    // (standard Blazor WASM / SPA hosting behaviour)
                    if (filePath != null && !extname(filePath)) {
                        try {
                            const fallback = join(root, 'index.html');
                            const content = await readFile(fallback);
                            res.writeHead(200, {
                                'Content-Type': 'text/html',
                                'Content-Length': content.length,
                                'Cross-Origin-Opener-Policy': 'same-origin',
                                'Cross-Origin-Embedder-Policy': 'require-corp',
                                'Timing-Allow-Origin': '*',
                            });
                            res.end(content);
                            return;
                        } catch { /* index.html not found, fall through to 404 */ }
                    }
                    res.writeHead(404);
                    res.end('Not Found');
                } else {
                    res.writeHead(500);
                    res.end('Internal Server Error');
                }
            }
        });

        server.listen(port, '127.0.0.1', () => {
            const addr = server.address();
            const assignedPort = typeof addr === 'object' && addr ? addr.port : port;
            resolveP({
                port: assignedPort,
                get requestCount() { return requestCount; },
                resetRequestCount: () => { const v = requestCount; requestCount = 0; return v; },
                close: () => new Promise<void>((r) => server.close(() => r())),
            });
        });

        server.on('error', reject);
    });
}

// ── File Size Measurement ────────────────────────────────────────────────────

/**
 * Walk the web root directory and compute disk sizes:
 * - total: all files
 * - wasm: *.wasm files in _framework/
 * - dlls: *.dll files in _framework/
 */
export async function measureFileSizes(webRoot: string, compressed: boolean | 'auto'): Promise<FileSizes> {
    let diskSizeNative = 0;
    let diskSizeAssemblies = 0;

    const entries = await readdir(webRoot, { recursive: true, withFileTypes: true });
    const useCompressed = compressed === 'auto'
        ? entries.some(entry => entry.isFile() && (entry.parentPath || entry.path).includes('_framework')
            && (entry.name.endsWith('.wasm.br') || entry.name.endsWith('.dll.br')))
        : compressed;
    for (const entry of entries) {
        if (!entry.isFile()) continue;
        const parentPath = entry.parentPath || entry.path;
        const fullPath = join(parentPath, entry.name);
        const s = await stat(fullPath);

        // Check if file is inside _framework/ subdirectory
        const relativePath = fullPath.slice(webRoot.length);
        const inFramework = relativePath.includes('_framework');

        if (inFramework) {
            if (useCompressed) {
                if (entry.name.startsWith('dotnet.native') && entry.name.endsWith('.wasm.br')) {
                    diskSizeNative += s.size;
                } else if (entry.name.endsWith('.dll.br') || entry.name.endsWith('.wasm.br')) {
                    diskSizeAssemblies += s.size;
                }
            } else {
                if (entry.name.startsWith('dotnet.native') && entry.name.endsWith('.wasm')) {
                    diskSizeNative += s.size;
                } else if (entry.name.endsWith('.dll') || entry.name.endsWith('.wasm')) {
                    diskSizeAssemblies += s.size;
                }
            }
        }
    }

    return { diskSizeNative: diskSizeNative, diskSizeAssemblies: diskSizeAssemblies };
}

// ── Integrity Verification ───────────────────────────────────────────────────

/**
 * Verify that the publish directory matches the expected integrity from the
 * build manifest. Returns true if valid, false if mismatch.
 */
export async function verifyIntegrity(
    publishDir: string,
    expected: { fileCount: number; totalBytes: number; treeSha256?: string },
): Promise<{ valid: boolean; actual: { fileCount: number; totalBytes: number; treeSha256?: string } }> {
    if (expected.treeSha256) {
        const actual = await computeTreeDigest(publishDir, undefined, PUBLISH_TREE_DIGEST_OPTIONS);
        return {
            valid: actual.fileCount === expected.fileCount
                && actual.totalBytes === expected.totalBytes
                && actual.treeSha256 === expected.treeSha256,
            actual,
        };
    }
    let fileCount = 0;
    let totalBytes = 0;
    const entries = await readdir(publishDir, { recursive: true, withFileTypes: true });
    for (const entry of entries) {
        if (!entry.isFile()) continue;
        const parentPath = entry.parentPath || entry.path;
        const fullPath = join(parentPath, entry.name);
        const s = await stat(fullPath);
        fileCount++;
        totalBytes += s.size;
    }
    return {
        valid: fileCount === expected.fileCount && totalBytes === expected.totalBytes,
        actual: { fileCount, totalBytes },
    };
}

// ── Result JSON Builder ──────────────────────────────────────────────────────

/**
 * Build the result JSON object.
 * - Strips null/undefined metrics
 * - Rounds all numeric values to integers
 * - Includes sample counts when provided
 */
export function buildResultJson(
    meta: Record<string, unknown>,
    metrics: Partial<Record<MetricKey, number | null>>,
    sampleCounts?: Partial<Record<MetricKey, number>>,
    rawSamples?: Partial<Record<MetricKey, number[]>>,
): { meta: Record<string, unknown>; metrics: Record<string, number>; samples?: Record<string, number>; rawSamples?: Record<string, number[]> } {
    const cleanMetrics: Record<string, number> = {};
    for (const [key, value] of Object.entries(metrics)) {
        if (value != null && Number.isFinite(value)) {
            cleanMetrics[key] = Math.round(value);
        }
    }
    const result: { meta: Record<string, unknown>; metrics: Record<string, number>; samples?: Record<string, number>; rawSamples?: Record<string, number[]> } = { meta, metrics: cleanMetrics };
    if (sampleCounts) {
        const cleanSamples: Record<string, number> = {};
        for (const [key, value] of Object.entries(sampleCounts)) {
            if (value != null && value > 0) {
                cleanSamples[key] = value;
            }
        }
        if (Object.keys(cleanSamples).length > 0) {
            result.samples = cleanSamples;
        }
    }
    if (rawSamples) {
        const cleanRaw: Record<string, number[]> = {};
        for (const [key, arr] of Object.entries(rawSamples)) {
            const finite = arr?.filter(v => v != null && Number.isFinite(v)) ?? [];
            if (finite.length > 0) cleanRaw[key] = finite;
        }
        if (Object.keys(cleanRaw).length > 0) {
            result.rawSamples = cleanRaw;
        }
    }
    return result;
}

// ── Compile Time Reader ──────────────────────────────────────────────────────

/**
 * Read compile-time.json from a publish directory.
 */
export async function readCompileTime(publishDir: string): Promise<number | null> {
    try {
        const raw = await readFile(join(publishDir, 'compile-time.json'), 'utf-8');
        const data = JSON.parse(raw);
        return typeof data.compileTimeMs === 'number' ? data.compileTimeMs : null;
    } catch {
        return null;
    }
}

// ── Result Filename Builder ──────────────────────────────────────────────────

/**
 * Build the result filename following the convention:
 * {runtimeCommitDateTime}_{hash7}_{runtime}_{preset}_{profile}_{engine}_{app}.json
 */
export function buildResultFilename(
    sdkInfo: SdkInfo,
    runtime: string,
    preset: string,
    profile: string,
    engine: string,
    app: string,
    replica = '',
): string {
    const dateTime = sdkInfo.runtimeCommitDateTime.replace(/:/g, '-');
    const hash7 = sdkInfo.runtimeGitHash.slice(0, 7);
    const suffix = replica ? `_r${replica}` : '';
    return `${dateTime}_${hash7}_${runtime}_${preset}_${profile}_${engine}_${app}${suffix}.json`;
}

// ── CLI Entry File Finder ────────────────────────────────────────────────────

/**
 * Find the main entry script (may be fingerprinted) in a publish wwwroot directory.
 * Looks for main*.mjs or main*.js.
 */
export async function findEntryFile(webRoot: string): Promise<string> {
    const files = await readdir(webRoot);
    const entry = files.find(f =>
        (f.startsWith('main') && (f.endsWith('.mjs') || f.endsWith('.js'))),
    );
    if (!entry) {
        throw new Error(`Entry file (main*.mjs or main*.js) not found in ${webRoot}. Files: ${files.join(', ')}`);
    }
    return entry;
}

// ── Eager vs deferred downloads ──────────────────────────────────────────────

export interface FinishedDownload {
    url: string;
    size: number;
}

/** File name of a request URL, used to match boot-config resource names to network requests. */
export function resourceFileName(url: string): string {
    try {
        return decodeURIComponent(new URL(url, 'http://localhost/').pathname.split('/').pop() ?? '');
    } catch {
        return url;
    }
}

function collectDeferredGroup(value: unknown, out: Set<string>): void {
    if (!value) return;
    if (Array.isArray(value)) {
        for (const item of value) {
            if (typeof item === 'string' && item) {
                out.add(resourceFileName(item));
            } else if (item && typeof item === 'object') {
                const candidate = (item as { resolvedUrl?: unknown; name?: unknown }).resolvedUrl
                    ?? (item as { name?: unknown }).name;
                if (typeof candidate === 'string' && candidate) {
                    out.add(resourceFileName(candidate));
                }
            }
        }
        return;
    }
    if (typeof value === 'object') {
        for (const key of Object.keys(value as Record<string, unknown>)) {
            if (key) out.add(resourceFileName(key));
        }
    }
}

/**
 * Extracts deferred/background R2R resource filenames from `getConfig().resources`,
 * supporting both top-level `r2rAuxiliary`/`r2rAssembly` collections and
 * `resources.extensions["r2rAuxiliary:<owner>"]` / `resources.extensions["r2rAssembly:<owner>"]` maps.
 */
export function deferredResourceNames(resources: unknown): Set<string> {
    const out = new Set<string>();
    if (!resources || typeof resources !== 'object') return out;
    const record = resources as Record<string, unknown>;
    collectDeferredGroup(record['r2rAuxiliary'], out);
    collectDeferredGroup(record['r2rAssembly'], out);
    const extensions = record['extensions'];
    if (extensions && typeof extensions === 'object' && !Array.isArray(extensions)) {
        for (const [extKey, group] of Object.entries(extensions as Record<string, unknown>)) {
            if (extKey === 'r2rAuxiliary' || extKey.startsWith('r2rAuxiliary:')
                || extKey === 'r2rAssembly' || extKey.startsWith('r2rAssembly:')) {
                collectDeferredGroup(group, out);
            }
        }
    }
    out.delete('');
    return out;
}

/** Encoded bytes of finished downloads, excluding resources the runtime loads in the background. */
export function eagerDownloadSize(downloads: readonly FinishedDownload[], deferredNames: ReadonlySet<string>): number {
    return downloads.reduce((sum, d) => deferredNames.has(resourceFileName(d.url)) ? sum : sum + d.size, 0);
}

/**
 * True when no deferred resource is still transferring. With requireAll, each deferred resource
 * must also have finished (a cold load always fetches them; a warm load may serve them from cache storage).
 */
export function deferredDownloadsSettled(
    pendingUrls: Iterable<string>,
    downloads: readonly FinishedDownload[],
    deferredNames: ReadonlySet<string>,
    requireAll: boolean,
): boolean {
    for (const url of pendingUrls) {
        if (deferredNames.has(resourceFileName(url))) return false;
    }
    if (!requireAll) return true;
    const finished = new Set(downloads.map(d => resourceFileName(d.url)));
    return [...deferredNames].every(name => finished.has(name));
}
