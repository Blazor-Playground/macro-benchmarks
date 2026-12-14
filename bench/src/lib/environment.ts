import { readFileSync } from 'node:fs';
import { arch, cpus, platform } from 'node:os';
import type { MeasurementEnvironment } from '../context.js';

const ARM_IMPLEMENTERS: Readonly<Record<string, string>> = {
    '0x41': 'Arm',
    '0x42': 'Broadcom',
    '0x43': 'Cavium',
    '0x46': 'Fujitsu',
    '0x48': 'HiSilicon',
    '0x4e': 'NVIDIA',
    '0x50': 'APM',
    '0x51': 'Qualcomm',
    '0x53': 'Samsung',
    '0x56': 'Marvell',
    '0x61': 'Apple',
    '0x6d': 'Microsoft',
    '0xc0': 'Ampere',
};

const ARM_PARTS: Readonly<Record<string, string>> = {
    '0x41:0xd05': 'Arm Cortex-A55',
    '0x41:0xd07': 'Arm Cortex-A57',
    '0x41:0xd08': 'Arm Cortex-A72',
    '0x41:0xd09': 'Arm Cortex-A73',
    '0x41:0xd0a': 'Arm Cortex-A75',
    '0x41:0xd0b': 'Arm Cortex-A76',
    '0x41:0xd0c': 'Arm Neoverse-N1',
    '0x41:0xd40': 'Arm Neoverse-V1',
    '0x41:0xd41': 'Arm Cortex-A78',
    '0x41:0xd44': 'Arm Cortex-X1',
    '0x41:0xd46': 'Arm Cortex-A510',
    '0x41:0xd47': 'Arm Cortex-A710',
    '0x41:0xd48': 'Arm Cortex-X2',
    '0x41:0xd49': 'Arm Neoverse-N2',
    '0x41:0xd4a': 'Arm Neoverse-E1',
    '0x41:0xd4b': 'Arm Cortex-A78C',
    '0x41:0xd4f': 'Arm Neoverse-V2',
    '0x41:0xd84': 'Arm Neoverse-V3',
    '0x41:0xd8e': 'Arm Neoverse-N3',
    '0x6d:0xd49': 'Microsoft Azure Cobalt 100',
    '0xc0:0xac3': 'AmpereOne (Ampere-1)',
    '0xc0:0xac4': 'AmpereOne (Ampere-1a)',
};

function normalizeCpuLabel(raw: string | undefined): string | undefined {
    const cleaned = raw?.replace(/\s+/g, ' ').trim();
    if (!cleaned || /^unknown$/i.test(cleaned)) return undefined;
    return cleaned;
}

function parseHexField(raw: string | undefined, padDigits: number): string | undefined {
    if (!raw) return undefined;
    const trimmed = raw.trim();
    const num = trimmed.startsWith('0x') || trimmed.startsWith('0X')
        ? Number.parseInt(trimmed.slice(2), 16)
        : Number.parseInt(trimmed, 16);
    if (!Number.isFinite(num) || num < 0) return undefined;
    return `0x${num.toString(16).padStart(padDigits, '0')}`;
}

function parseIntField(raw: string | undefined, radix: 10 | 16): number | undefined {
    if (!raw) return undefined;
    const trimmed = raw.trim();
    const clean = radix === 16 && (trimmed.startsWith('0x') || trimmed.startsWith('0X'))
        ? trimmed.slice(2)
        : trimmed;
    if (!clean) return undefined;
    const num = Number.parseInt(clean, radix);
    return Number.isFinite(num) && num >= 0 ? num : undefined;
}

/**
 * Parses `/proc/cpuinfo` on Linux.
 * - On x86_64, extracts `model name` (e.g. `AMD EPYC 7763 64-Core Processor`).
 * - On aarch64 (where Linux `/proc/cpuinfo` omits `model name` and `os.cpus()` reports `unknown`),
 *   decodes `CPU implementer` + `CPU part` + `r<variant>p<revision>` MIDR fields.
 */
export function parseLinuxCpuInfo(cpuinfo: string): string | undefined {
    const blocks = cpuinfo.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
    const models: string[] = [];

    for (const block of blocks) {
        const fields = new Map<string, string>();
        for (const line of block.split('\n')) {
            const idx = line.indexOf(':');
            if (idx <= 0) continue;
            const key = line.slice(0, idx).trim().toLowerCase();
            const val = line.slice(idx + 1).trim();
            if (key && val && !fields.has(key)) fields.set(key, val);
        }

        const explicitModel = normalizeCpuLabel(fields.get('model name') ?? fields.get('cpu model'));
        if (explicitModel) {
            if (!models.includes(explicitModel)) models.push(explicitModel);
            continue;
        }

        const imp = parseHexField(fields.get('cpu implementer'), 2);
        const part = parseHexField(fields.get('cpu part'), 3);
        if (imp && part) {
            const variant = parseIntField(fields.get('cpu variant'), 16);
            const revision = parseIntField(fields.get('cpu revision'), 10);
            const stepping = variant !== undefined && revision !== undefined ? ` r${variant}p${revision}` : '';
            const idKey = `${imp}:${part}`;
            const knownName = ARM_PARTS[idKey] ?? (ARM_IMPLEMENTERS[imp] ? `${ARM_IMPLEMENTERS[imp]} ARM64` : 'ARM64');
            const label = `${knownName} (${idKey}${stepping})`;
            if (!models.includes(label)) models.push(label);
        }
    }

    return models.length > 0 ? models.join(' + ') : undefined;
}

export function detectCpuModel(
    cpuInfoText?: string | null,
    fallbackCpus: ReadonlyArray<{ model?: string }> = cpus(),
): string | undefined {
    if (typeof cpuInfoText === 'string' && cpuInfoText) {
        const parsed = parseLinuxCpuInfo(cpuInfoText);
        if (parsed) return parsed;
    }
    const fromOs: string[] = [];
    for (const core of fallbackCpus) {
        const label = normalizeCpuLabel(core.model);
        if (label && !fromOs.includes(label)) fromOs.push(label);
    }
    return fromOs.length > 0 ? fromOs.join(' + ') : undefined;
}

export function measurementEnvironment(): MeasurementEnvironment {
    const hostPlatform = platform();
    let os: string = hostPlatform;
    let cpuInfoText: string | null = null;
    if (hostPlatform === 'linux') {
        try {
            const release = readFileSync('/etc/os-release', 'utf8');
            os = release.match(/^PRETTY_NAME="?([^"\n]+)"?$/m)?.[1] || os;
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        try {
            cpuInfoText = readFileSync('/proc/cpuinfo', 'utf8');
        } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            if (code !== 'ENOENT' && code !== 'EACCES') throw error;
        }
    }
    const cpu = detectCpuModel(cpuInfoText);
    return { os, arch: arch(), ...(cpu ? { cpu } : {}) };
}
