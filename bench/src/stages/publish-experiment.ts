import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { BenchContext } from '../context.js';
import { ensureBranchCheckout } from '../lib/branch-checkout.js';
import { validateExperimentBundle } from '../lib/experiment-bundle.js';
import { validateExperimentId } from '../lib/experiment-sources.js';
import { commitAndPushWithRetry } from '../lib/git-push.js';
import { banner, info } from '../log.js';

export async function stageExperimentForPages(options: {
    bundlePath: string;
    ghPagesDir: string;
    expectedExperimentId?: string;
    expectedSha256?: string;
}): Promise<{ experimentId: string; destPath: string; sha256: string; alreadyIdentical: boolean }> {
    const rawText = await readFile(options.bundlePath, 'utf8');
    const actualSha256 = createHash('sha256').update(rawText).digest('hex');

    if (options.expectedSha256) {
        const normalizedExpected = options.expectedSha256.trim().toLowerCase();
        if (actualSha256 !== normalizedExpected) {
            throw new Error(
                `Experiment bundle SHA-256 mismatch: expected ${normalizedExpected}, got ${actualSha256}`,
            );
        }
    }

    const expectedId = options.expectedExperimentId
        ? validateExperimentId(options.expectedExperimentId)
        : undefined;
    const bundle = validateExperimentBundle(JSON.parse(rawText), expectedId);
    const canonicalText = JSON.stringify(bundle, null, 2) + '\n';
    const canonicalSha256 = createHash('sha256').update(canonicalText).digest('hex');

    const experimentsDir = join(options.ghPagesDir, 'data', 'experiments');
    await mkdir(experimentsDir, { recursive: true });
    const destPath = join(experimentsDir, `${bundle.experimentId}.json`);

    if (existsSync(destPath)) {
        const existingText = await readFile(destPath, 'utf8');
        const existingSha256 = createHash('sha256').update(existingText).digest('hex');
        if (existingSha256 === canonicalSha256) {
            return {
                experimentId: bundle.experimentId,
                destPath,
                sha256: canonicalSha256,
                alreadyIdentical: true,
            };
        }
        throw new Error(
            `Refusing to overwrite existing published experiment '${bundle.experimentId}' at ${destPath} ` +
            `(existing SHA-256 ${existingSha256.slice(0, 12)} != new ${canonicalSha256.slice(0, 12)}). Choose a new experimentId.`,
        );
    }

    await writeFile(destPath, canonicalText, 'utf8');
    return {
        experimentId: bundle.experimentId,
        destPath,
        sha256: canonicalSha256,
        alreadyIdentical: false,
    };
}

export async function run(ctx: BenchContext): Promise<BenchContext> {
    banner('Publish Experiment Overlay');

    const expectedId = ctx.experimentId ? validateExperimentId(ctx.experimentId) : undefined;
    const bundlePath = ctx.experimentBundlePath
        ? resolve(ctx.experimentBundlePath)
        : expectedId
            ? resolve(ctx.artifactsDir, 'experiments', expectedId, 'experiment.json')
            : '';
    if (!bundlePath || !existsSync(bundlePath)) {
        throw new Error(
            `Experiment bundle JSON not found${bundlePath ? `: ${bundlePath}` : ''}. ` +
            'Pass --experiment-bundle <path/to/experiment.json> or --experiment-id <id>.',
        );
    }

    await ensureBranchCheckout(ctx.repoRoot, 'gh-pages', 'gh-pages', {
        verbose: ctx.verbose,
        sparsePaths: ['data/experiments'],
    });

    const ghPagesDir = join(ctx.repoRoot, 'gh-pages');
    if (ctx.dryRun) {
        const staged = await stageExperimentForPages({
            bundlePath,
            ghPagesDir,
            expectedExperimentId: expectedId,
            expectedSha256: ctx.expectedExperimentSha256 || undefined,
        });
        info(`[dry-run] Validated and staged ${staged.destPath} (SHA-256 ${staged.sha256}); skipping commit/push`);
        return ctx;
    }

    let publishedId = expectedId ?? '';
    const pushed = await commitAndPushWithRetry({
        dir: ghPagesDir,
        addPaths: ['data/experiments/'],
        commitMessage: `Publish experiment ${expectedId || 'bundle'}`,
        label: `Experiment ${expectedId || 'bundle'}`,
        dryRun: false,
        applyChanges: async () => {
            const staged = await stageExperimentForPages({
                bundlePath,
                ghPagesDir,
                expectedExperimentId: expectedId,
                expectedSha256: ctx.expectedExperimentSha256 || undefined,
            });
            publishedId = staged.experimentId;
        },
    });
    if (!pushed) {
        throw new Error(`Failed to push experiment '${publishedId}' to gh-pages after retries.`);
    }

    info(`Published experiment '${publishedId}' to data/experiments/${publishedId}.json`);
    return ctx;
}
