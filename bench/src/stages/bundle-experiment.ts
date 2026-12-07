import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { BenchContext } from '../context.js';
import { buildExperimentBundleFromResults } from '../lib/experiment-bundle.js';
import { validateExperimentId } from '../lib/experiment-sources.js';
import { execCapture } from '../exec.js';
import { banner, info } from '../log.js';

export async function run(ctx: BenchContext): Promise<BenchContext> {
    banner('Bundle Experiment');

    if (!ctx.experimental) {
        throw new Error('bundle-experiment stage requires --experimental.');
    }
    const experimentId = validateExperimentId(ctx.experimentId || '');
    const resultsDir = ctx.artifactsInputDir || ctx.resultsDir || join(ctx.artifactsDir, 'results');
    if (!existsSync(resultsDir)) {
        throw new Error(`Experiment results directory does not exist: ${resultsDir}`);
    }

    const harnessSha = process.env['GITHUB_SHA']
        || await execCapture('git', ['-C', ctx.repoRoot, 'rev-parse', 'HEAD'], { throwOnError: false })
        || undefined;

    const expectedBuildCells = ctx.buildManifest?.map(entry => ({
        app: entry.app,
        runtime: entry.runtime,
        preset: entry.preset,
    }));

    const { bundle, rawFiles } = await buildExperimentBundleFromResults({
        ctx,
        resultsDir,
        expectedBuildCells,
        harnessSha: harnessSha && /^[0-9a-f]{40}$/i.test(harnessSha) ? harnessSha.toLowerCase() : undefined,
    });

    const experimentsRoot = resolve(ctx.artifactsDir, 'experiments');
    const bundleDir = ctx.experimentBundleDir
        ? resolve(ctx.experimentBundleDir)
        : join(experimentsRoot, experimentId);
    await mkdir(bundleDir, { recursive: true });
    await mkdir(experimentsRoot, { recursive: true });

    const serialized = JSON.stringify(bundle, null, 2) + '\n';
    const bundleSha256 = createHash('sha256').update(serialized).digest('hex');

    const bundleJsonPath = join(bundleDir, 'experiment.json');
    await writeFile(bundleJsonPath, serialized, 'utf8');

    const checksumLines = [
        `${bundleSha256}  experiment.json`,
        ...rawFiles.map(file => {
            const rel = relative(resultsDir, file.path).split(sep).join('/');
            return `${file.sha256}  results/${rel}`;
        }),
    ];
    await writeFile(join(bundleDir, 'SHA256SUMS'), checksumLines.join('\n') + '\n', 'utf8');

    info(`Wrote experiment bundle '${experimentId}' (${bundle.cells.length} cells)`);
    info(`  Bundle JSON: ${bundleJsonPath}`);
    info(`  experiment.json SHA-256: ${bundleSha256}`);

    return {
        ...ctx,
        experimentBundleDir: bundleDir,
    };
}
