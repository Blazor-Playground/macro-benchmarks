import type { BenchContext } from '../context.js';

export function assertLiveMutationAllowed(
    ctx: Pick<BenchContext, 'experimental' | 'experimentId'>,
    stage: string,
): void {
    if (ctx.experimental) {
        const suffix = ctx.experimentId ? ` (experiment '${ctx.experimentId}')` : '';
        throw new Error(
            `Refusing to run live-mutating stage '${stage}' in experimental mode${suffix}. ` +
            'Use bundle-experiment for artifact output or publish-experiment for explicit data/experiments/<id>.json publication.',
        );
    }
}
