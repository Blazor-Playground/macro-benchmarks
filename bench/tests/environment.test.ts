import assert from 'node:assert/strict';
import test from 'node:test';
import { detectCpuModel, measurementEnvironment, parseLinuxCpuInfo } from '../src/lib/environment.js';

test('parseLinuxCpuInfo extracts x86_64 model names and normalizes whitespace', () => {
    const cpuinfo = [
        'processor\t: 0',
        'vendor_id\t: AuthenticAMD',
        'model name\t: AMD EPYC  7763   64-Core Processor',
        '',
        'processor\t: 1',
        'vendor_id\t: AuthenticAMD',
        'model name\t: AMD EPYC 7763 64-Core Processor',
    ].join('\n');
    assert.equal(parseLinuxCpuInfo(cpuinfo), 'AMD EPYC 7763 64-Core Processor');
});

test('parseLinuxCpuInfo decodes Linux aarch64 MIDR fields when model name is absent', () => {
    const neoverseN1 = [
        'processor\t: 0',
        'BogoMIPS\t: 50.00',
        'Features\t: fp asimd evtstrm aes pmull sha1 sha2 crc32 atomics',
        'CPU implementer\t: 0x41',
        'CPU architecture: 8',
        'CPU variant\t: 0x3',
        'CPU part\t: 0xd0c',
        'CPU revision\t: 1',
        '',
        'processor\t: 1',
        'CPU implementer\t: 0x41',
        'CPU variant\t: 0x3',
        'CPU part\t: 0xd0c',
        'CPU revision\t: 1',
    ].join('\n');
    assert.equal(parseLinuxCpuInfo(neoverseN1), 'Arm Neoverse-N1 (0x41:0xd0c r3p1)');

    const cobalt100 = [
        'processor\t: 0',
        'CPU implementer\t: 0x6d',
        'CPU architecture: 8',
        'CPU variant\t: 0x0',
        'CPU part\t: 0xd49',
        'CPU revision\t: 0',
    ].join('\n');
    assert.equal(parseLinuxCpuInfo(cobalt100), 'Microsoft Azure Cobalt 100 (0x6d:0xd49 r0p0)');

    const neoverseN2 = [
        'processor\t: 0',
        'CPU implementer\t: 0x41',
        'CPU variant\t: 0x0',
        'CPU part\t: 0xd49',
        'CPU revision\t: 0',
    ].join('\n');
    assert.equal(parseLinuxCpuInfo(neoverseN2), 'Arm Neoverse-N2 (0x41:0xd49 r0p0)');

    const bigLittle = [
        'processor\t: 0',
        'CPU implementer\t: 0x41',
        'CPU variant\t: 0x4',
        'CPU part\t: 0xd0b',
        'CPU revision\t: 0',
        '',
        'processor\t: 4',
        'CPU implementer\t: 0x41',
        'CPU variant\t: 0x2',
        'CPU part\t: 0xd05',
        'CPU revision\t: 0',
    ].join('\n');
    assert.equal(
        parseLinuxCpuInfo(bigLittle),
        'Arm Cortex-A76 (0x41:0xd0b r4p0) + Arm Cortex-A55 (0x41:0xd05 r2p0)',
    );

    const futureArm = [
        'processor\t: 0',
        'CPU implementer\t: 0x41',
        'CPU variant\t: 0x1',
        'CPU part\t: 0xdff',
        'CPU revision\t: 2',
    ].join('\n');
    assert.equal(parseLinuxCpuInfo(futureArm), 'Arm ARM64 (0x41:0xdff r1p2)');
});

test('detectCpuModel falls back to os.cpus() while ignoring unknown placeholders', () => {
    assert.equal(detectCpuModel('', [{ model: 'unknown' }, { model: '  ' }]), undefined);
    assert.equal(detectCpuModel(null, [{ model: 'Apple M2 Max' }, { model: 'Apple M2 Max' }]), 'Apple M2 Max');
    const host = measurementEnvironment();
    assert.ok(host.os);
    assert.ok(host.arch);
});
