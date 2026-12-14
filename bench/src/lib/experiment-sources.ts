import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { exec } from '../exec.js';
import {
    fetchGitHubCommitInfo,
    fetchJson,
    GITHUB_API,
    githubHeaders,
    resolveGitHubToken,
} from './http.js';

export const EXPERIMENT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,62}$/;
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const FULL_SHA_PATTERN = /^[0-9a-f]{40}$/i;

export type ExperimentSourceComponent = 'runtime' | 'sdk' | 'aspnetcore';

export interface ParsedOverlaySpec {
    kind: 'pr' | 'ref';
    repo: string;
    prNumber?: number;
    ref?: string;
}

export interface ResolvedSourcePatch {
    kind: 'pr' | 'ref';
    repo: string;
    ref: string;
    commit: string;
    prNumber?: number;
    title?: string;
    author?: string;
    committedAt?: string;
    url: string;
}

export interface ComposedSourceBase {
    repo: string;
    ref: string;
    commit: string;
    committedAt?: string;
    commitAuthor?: string;
    commitMessage?: string;
    url: string;
}

export interface ComposedSourcePlan {
    component: ExperimentSourceComponent;
    base: ComposedSourceBase;
    overlays: ResolvedSourcePatch[];
    mergedCommit?: string;
}

export interface ComposedSources {
    runtime?: ComposedSourcePlan;
    sdk?: ComposedSourcePlan;
    aspnetcore?: ComposedSourcePlan;
}

interface GitHubPullResponse {
    number: number;
    title: string;
    html_url?: string;
    user: { login: string } | null;
    head: {
        sha: string;
        ref: string;
        repo: { full_name: string } | null;
    };
}

export interface SourceLookupApi {
    resolveRef: (repo: string, ref: string) => Promise<{
        sha: string;
        commitDateTime: string;
        commitAuthor: string;
        commitMessage: string;
    }>;
    resolvePullRequest: (repo: string, prNumber: number) => Promise<{
        headRepo: string;
        headRef: string;
        headSha: string;
        title: string;
        author: string;
        url: string;
        committedAt?: string;
    }>;
}

export function validateExperimentId(id: string): string {
    const trimmed = id.trim();
    if (!EXPERIMENT_ID_PATTERN.test(trimmed)) {
        throw new Error(
            `Invalid experiment ID '${id}'. Expected 3-63 lowercase alphanumeric or hyphen characters starting with [a-z0-9].`,
        );
    }
    return trimmed;
}

export function validateGitHubRepo(repo: string, label = 'repository'): string {
    const trimmed = repo.trim();
    if (!REPO_PATTERN.test(trimmed)) {
        throw new Error(`Invalid GitHub ${label} '${repo}'. Expected 'owner/repo'.`);
    }
    return trimmed;
}

export function parseOverlaySpecs(raw: string, defaultUpstreamRepo: string): ParsedOverlaySpec[] {
    validateGitHubRepo(defaultUpstreamRepo, 'default repository');
    if (!raw.trim()) return [];

    const specs: ParsedOverlaySpec[] = [];
    for (const token of raw.split(',').map(part => part.trim()).filter(Boolean)) {
        const barePr = token.match(/^#?(\d+)$/);
        if (barePr) {
            const prNumber = Number(barePr[1]);
            if (!Number.isSafeInteger(prNumber) || prNumber < 1) {
                throw new Error(`Invalid PR number in '${token}'.`);
            }
            specs.push({ kind: 'pr', repo: defaultUpstreamRepo, prNumber });
            continue;
        }

        const qualifiedPr = token.match(/^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#(\d+)$/);
        if (qualifiedPr) {
            const prNumber = Number(qualifiedPr[2]);
            if (!Number.isSafeInteger(prNumber) || prNumber < 1) {
                throw new Error(`Invalid PR number in '${token}'.`);
            }
            specs.push({ kind: 'pr', repo: qualifiedPr[1], prNumber });
            continue;
        }

        const atIdx = token.indexOf('@');
        if (atIdx > 0 && atIdx < token.length - 1) {
            const repo = validateGitHubRepo(token.slice(0, atIdx), 'overlay repository');
            const ref = token.slice(atIdx + 1).trim();
            if (!ref || ref.includes('..') || /\s/.test(ref) || ref.startsWith('-')) {
                throw new Error(`Invalid git ref '${ref}' in '${token}'.`);
            }
            specs.push({ kind: 'ref', repo, ref });
            continue;
        }

        throw new Error(
            `Invalid source overlay '${token}'. Use '<pr>', 'owner/repo#<pr>', or 'owner/repo@<ref>'.`,
        );
    }

    return specs;
}

export function parseHostRuntimeSwitches(raw: string): Record<string, boolean> {
    if (!raw.trim()) return {};
    const switches: Record<string, boolean> = {};
    for (const entry of raw.split(',').map(part => part.trim()).filter(Boolean)) {
        const eq = entry.indexOf('=');
        if (eq <= 0 || eq === entry.length - 1) {
            throw new Error(`Invalid host runtime switch '${entry}'. Expected 'Switch.Name=true|false'.`);
        }
        const key = entry.slice(0, eq).trim();
        const val = entry.slice(eq + 1).trim().toLowerCase();
        if (!/^[A-Za-z0-9_.]+$/.test(key)) {
            throw new Error(`Invalid host runtime switch name '${key}'.`);
        }
        if (val !== 'true' && val !== 'false') {
            throw new Error(`Invalid host runtime switch value '${val}' for '${key}'. Expected 'true' or 'false'.`);
        }
        switches[key] = val === 'true';
    }
    return switches;
}

export function defaultSourceLookupApi(): SourceLookupApi {
    return {
        async resolveRef(repo: string, ref: string) {
            const token = await resolveGitHubToken();
            const info = await fetchGitHubCommitInfo(repo, ref, token);
            if (!info) {
                throw new Error(`Could not resolve ref '${ref}' from ${repo}`);
            }
            return info;
        },
        async resolvePullRequest(repo: string, prNumber: number) {
            const token = await resolveGitHubToken();
            const pr = await fetchJson<GitHubPullResponse>(
                `${GITHUB_API}/repos/${repo}/pulls/${prNumber}`,
                githubHeaders(token),
            );
            if (!pr) {
                throw new Error(`Could not fetch PR #${prNumber} from ${repo}`);
            }
            if (!pr.head.repo) {
                throw new Error(`PR ${repo}#${prNumber} head repository is unavailable`);
            }
            const commitMeta = await fetchGitHubCommitInfo(pr.head.repo.full_name, pr.head.sha, token);
            return {
                headRepo: pr.head.repo.full_name,
                headRef: pr.head.ref,
                headSha: pr.head.sha,
                title: pr.title,
                author: pr.user?.login ?? 'unknown',
                url: pr.html_url || `https://github.com/${repo}/pull/${prNumber}`,
                committedAt: commitMeta?.commitDateTime,
            };
        },
    };
}

export async function resolveComposedSource(options: {
    component: ExperimentSourceComponent;
    baseRepo: string;
    baseRef: string;
    overlaySpecs: ParsedOverlaySpec[];
    api?: SourceLookupApi;
}): Promise<ComposedSourcePlan> {
    const api = options.api ?? defaultSourceLookupApi();
    const baseRepo = validateGitHubRepo(options.baseRepo, `${options.component} base repository`);
    const baseRef = options.baseRef.trim();
    if (!baseRef || baseRef.startsWith('-') || /\s/.test(baseRef)) {
        throw new Error(`Invalid ${options.component} base ref '${options.baseRef}'.`);
    }

    const baseInfo = await api.resolveRef(baseRepo, baseRef);
    if (!FULL_SHA_PATTERN.test(baseInfo.sha)) {
        throw new Error(`Resolved ${options.component} base commit '${baseInfo.sha}' is not a 40-character SHA.`);
    }

    const overlays: ResolvedSourcePatch[] = [];
    for (const spec of options.overlaySpecs) {
        if (spec.kind === 'pr') {
            const pr = await api.resolvePullRequest(spec.repo, spec.prNumber!);
            if (!FULL_SHA_PATTERN.test(pr.headSha)) {
                throw new Error(`PR ${spec.repo}#${spec.prNumber} did not resolve to a 40-character SHA.`);
            }
            overlays.push({
                kind: 'pr',
                repo: pr.headRepo,
                ref: pr.headRef,
                commit: pr.headSha.toLowerCase(),
                prNumber: spec.prNumber,
                title: pr.title,
                author: pr.author,
                committedAt: pr.committedAt,
                url: pr.url,
            });
        } else {
            const refInfo = await api.resolveRef(spec.repo, spec.ref!);
            if (!FULL_SHA_PATTERN.test(refInfo.sha)) {
                throw new Error(`Overlay ${spec.repo}@${spec.ref} did not resolve to a 40-character SHA.`);
            }
            overlays.push({
                kind: 'ref',
                repo: spec.repo,
                ref: spec.ref!,
                commit: refInfo.sha.toLowerCase(),
                title: refInfo.commitMessage,
                author: refInfo.commitAuthor,
                committedAt: refInfo.commitDateTime,
                url: `https://github.com/${spec.repo}/commit/${refInfo.sha.toLowerCase()}`,
            });
        }
    }

    const baseCommit = baseInfo.sha.toLowerCase();
    return {
        component: options.component,
        base: {
            repo: baseRepo,
            ref: baseRef,
            commit: baseCommit,
            committedAt: baseInfo.commitDateTime,
            commitAuthor: baseInfo.commitAuthor,
            commitMessage: baseInfo.commitMessage,
            url: `https://github.com/${baseRepo}/commit/${baseCommit}`,
        },
        overlays,
        ...(overlays.length === 0 ? { mergedCommit: baseCommit } : {}),
    };
}

export type GitRunner = (args: string[], cwd?: string) => Promise<string>;

const defaultGitRunner: GitRunner = async (args, cwd) => {
    const result = await exec('git', args, { cwd, stdio: 'pipe', label: `git ${args[0]}` });
    return result.stdout.trim();
};

export function repoUrlFor(repo: string): string {
    if (repo.startsWith('http://') || repo.startsWith('https://') || repo.startsWith('file://') || isAbsolute(repo)) {
        return repo;
    }
    return `https://github.com/${validateGitHubRepo(repo)}.git`;
}

export async function checkoutAndComposeSource(
    plan: ComposedSourcePlan,
    cloneDir: string,
    runGit: GitRunner = defaultGitRunner,
): Promise<ComposedSourcePlan> {
    const baseUrl = repoUrlFor(plan.base.repo);
    if (!existsSync(join(cloneDir, '.git'))) {
        await mkdir(cloneDir, { recursive: true });
        await runGit(['clone', '--no-checkout', '--filter=blob:none', baseUrl, cloneDir]);
    } else {
        await runGit(['remote', 'set-url', 'origin', baseUrl], cloneDir);
    }

    await runGit(['fetch', '--no-tags', 'origin', plan.base.commit], cloneDir);
    await runGit(['checkout', '--force', '--detach', plan.base.commit], cloneDir);
    await runGit(['clean', '-fdx', '-e', '.dotnet'], cloneDir);

    for (let index = 0; index < plan.overlays.length; index++) {
        const overlay = plan.overlays[index];
        const overlayUrl = repoUrlFor(overlay.repo);
        await runGit(['fetch', '--no-tags', overlayUrl, overlay.commit], cloneDir);
        const label = overlay.kind === 'pr'
            ? `Merge PR #${overlay.prNumber} (${overlay.repo}@${overlay.commit.slice(0, 12)})`
            : `Merge ${overlay.repo}@${overlay.ref} (${overlay.commit.slice(0, 12)})`;
        try {
            await runGit([
                '-c', 'user.name=macro-benchmarks-experiment',
                '-c', 'user.email=experiment@macro-benchmarks.local',
                '-c', 'commit.gpgsign=false',
                'merge', '--no-ff', '-m', label, overlay.commit,
            ], cloneDir);
        } catch (error) {
            await runGit(['merge', '--abort'], cloneDir).catch(() => '');
            throw new Error(
                `Clean merge failed while applying ${plan.component} overlay ${index + 1}/${plan.overlays.length} (${label}): ${error instanceof Error ? error.message : error}`,
            );
        }
    }

    const mergedCommit = (await runGit(['rev-parse', 'HEAD'], cloneDir)).toLowerCase();
    return { ...plan, mergedCommit };
}

export async function applyHostRuntimeOverlay(
    sdkDir: string,
    bundledRuntimeVersion: string,
    hostRuntimeOverlayDir: string,
): Promise<string[]> {
    const sharedFxDir = join(sdkDir, 'shared', 'Microsoft.NETCore.App', bundledRuntimeVersion);
    if (!existsSync(sharedFxDir)) {
        throw new Error(`Host shared framework directory not found: ${sharedFxDir}`);
    }
    if (!existsSync(hostRuntimeOverlayDir)) {
        throw new Error(`Host runtime overlay directory not found: ${hostRuntimeOverlayDir}`);
    }
    const entries = await readdir(hostRuntimeOverlayDir, { withFileTypes: true });
    const copied: string[] = [];
    for (const entry of entries) {
        if (!entry.isFile() || entry.name === 'benchmark-source.json') continue;
        await cp(join(hostRuntimeOverlayDir, entry.name), join(sharedFxDir, entry.name), { force: true });
        copied.push(entry.name);
    }
    if (copied.length === 0) {
        throw new Error(`Host runtime overlay '${hostRuntimeOverlayDir}' contained no framework files.`);
    }
    return copied.sort();
}

export async function applySdkStaticWebAssetsOverlay(
    sdkDir: string,
    sdkVersion: string,
    sdkOverlayDir?: string,
    hostRuntimeSwitches: Record<string, boolean> = {},
): Promise<{ overlaidFiles: number; updatedRuntimeConfigs: string[] }> {
    const targetDir = join(sdkDir, 'sdk', sdkVersion, 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets');
    if (!existsSync(targetDir)) {
        throw new Error(`SDK StaticWebAssets directory not found: ${targetDir}`);
    }

    let overlaidFiles = 0;
    if (sdkOverlayDir) {
        const sourceRoot = existsSync(join(sdkOverlayDir, 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets'))
            ? join(sdkOverlayDir, 'Sdks', 'Microsoft.NET.Sdk.StaticWebAssets')
            : sdkOverlayDir;
        const entries = await readdir(sourceRoot, { recursive: true, withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isFile() || entry.name === 'benchmark-source.json' || entry.name === 'overlay-manifest.json') continue;
            const parentPath = entry.parentPath || entry.path;
            const fullPath = join(parentPath, entry.name);
            const rel = fullPath.slice(sourceRoot.length).replace(/^[/\\]+/, '');
            const dest = join(targetDir, rel);
            await mkdir(join(dest, '..'), { recursive: true });
            await cp(fullPath, dest, { force: true });
            overlaidFiles++;
        }
        if (overlaidFiles === 0) {
            throw new Error(`SDK StaticWebAssets overlay '${sdkOverlayDir}' contained no files.`);
        }
    }

    const updatedRuntimeConfigs: string[] = [];
    const switchKeys = Object.keys(hostRuntimeSwitches);
    if (switchKeys.length > 0) {
        const toolsDir = join(targetDir, 'tools');
        if (!existsSync(toolsDir)) {
            throw new Error(`StaticWebAssets tools directory not found: ${toolsDir}`);
        }
        const toolEntries = await readdir(toolsDir, { recursive: true, withFileTypes: true });
        for (const entry of toolEntries) {
            if (!entry.isFile() || !entry.name.endsWith('.runtimeconfig.json')) continue;
            const parentPath = entry.parentPath || entry.path;
            const rcPath = join(parentPath, entry.name);
            const parsed = JSON.parse(await readFile(rcPath, 'utf8')) as {
                runtimeOptions?: { configProperties?: Record<string, unknown>; [key: string]: unknown };
                [key: string]: unknown;
            };
            parsed.runtimeOptions ??= {};
            parsed.runtimeOptions.configProperties = {
                ...(parsed.runtimeOptions.configProperties ?? {}),
                ...hostRuntimeSwitches,
            };
            await writeFile(rcPath, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
            updatedRuntimeConfigs.push(rcPath);
        }
        if (updatedRuntimeConfigs.length === 0) {
            throw new Error(`No *.runtimeconfig.json found under ${toolsDir} to apply host runtime switches.`);
        }
    }

    return { overlaidFiles, updatedRuntimeConfigs };
}
