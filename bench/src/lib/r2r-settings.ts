import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { BuildManifestEntry } from '../context.js';
import { PROFILE_R2R_PRESETS, Preset } from '../enums.js';

export function r2rSettings(project: string, compositeValue: string): { pgo: boolean; auxiliary: boolean; composite: boolean } {
    const composite = compositeValue.trim().toLowerCase();
    if (composite !== '' && composite !== 'true' && composite !== 'false') {
        throw new Error(`Invalid evaluated PublishReadyToRunComposite value: ${compositeValue}`);
    }
    const auxiliary = /<_WasmAuxiliaryR2ROutputsFile>/.test(project)
        || (/<_PublishReadyToRunAuxiliaryModules\b/.test(project) && /OutputAuxiliaryR2RImage/.test(project))
        || (/<_WasmAuxiliaryR2RFileName\b/.test(project) && /--auxiliary-modules:\$\(_WasmAuxiliaryR2RFileName\)/.test(project));
    return {
        pgo: /<Target\s+Name="_WasmCoreClrConfigureReadyToRunPgo"/.test(project),
        auxiliary,
        composite: composite === 'true',
    };
}

export async function readyToRunMetadata(
    preset: Preset, packagesDir: string, repoRoot: string, composite: boolean, splitProfile?: string,
): Promise<NonNullable<BuildManifestEntry['readyToRun']>> {
    const compilation = preset === Preset.R2RSplit
        ? 'split-pgo'
        : preset === Preset.R2RPgo
            ? 'partial-pgo'
            : 'full';
    const metadata: NonNullable<BuildManifestEntry['readyToRun']> = {
        compilation,
        composite,
    };
    if (preset === Preset.R2RSplit && splitProfile) {
        metadata.profile = {
            file: basename(splitProfile),
            sha256: createHash('sha256').update(await readFile(splitProfile)).digest('hex'),
        };
    } else if (PROFILE_R2R_PRESETS.has(preset)) {
        const versions = await readFile(join(repoRoot, 'src', 'versions.props'), 'utf8');
        const version = versions.match(/<BrowserWasmMibcProfileVersion>([^<]+)<\/BrowserWasmMibcProfileVersion>/)?.[1];
        if (!version) throw new Error('BrowserWasmMibcProfileVersion is missing from src/versions.props');
        const file = 'DotNet_Blazor_Wasm.mibc';
        const profile = await readFile(join(packagesDir, 'optimization.browser-wasm.mibc.runtime', version, 'data', file));
        metadata.profile = {
            package: 'optimization.browser-wasm.MIBC.Runtime', version, file,
            sha256: createHash('sha256').update(profile).digest('hex'),
        };
    }
    return metadata;
}
