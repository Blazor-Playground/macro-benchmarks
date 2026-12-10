import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DebugProcess, prepareDebugCompiler } from '../src/lib/debug-process.js';

function controlledChild(cwd: string): DebugProcess {
    return new DebugProcess(process.execPath, ['-e',
        'const fs = require("node:fs"); const timer = setInterval(() => { if (fs.existsSync("exit")) clearInterval(timer); }, 20)'],
    cwd, process.env);
}

for (const outcome of ['zombie', 'delayed-exit', 'kill-zombie', 'survivor', 'reused-pid']) {
    test(`owned process cleanup handles ${outcome}`, { skip: process.platform === 'win32' }, async t => {
        const cwd = await mkdtemp(join(tmpdir(), 'debug-process-cleanup-'));
        const previousPath = process.env.PATH;
        let proc: DebugProcess | undefined;
        const signals: NodeJS.Signals[] = [];
        try {
            await writeFile(join(cwd, 'phase'), 'initial');
            await writeFile(join(cwd, 'count'), '0');
            await writeFile(join(cwd, 'ps'), `#!/bin/sh
cd '${cwd}' || exit 1
phase=$(cat phase)
if [ "$phase" = done ]; then exit 0; fi
pid=$(cat pid)
birth='Wed Oct 14 17:36:37 2026'
state=Sl
if [ "$phase" != initial ]; then
    case '${outcome}' in
        zombie) state=Z ;;
        reused-pid) birth='Wed Oct 14 17:36:38 2026' ;;
    esac
fi
if [ "$phase" = SIGKILL ]; then
    count=$(cat count)
    count=$((count + 1))
    echo "$count" > count
    case '${outcome}' in
        delayed-exit) if [ "$count" -ge 5 ]; then exit 0; fi ;;
        kill-zombie) state=Z ;;
    esac
fi
printf '%s %s %s %s %s %s %s\\n' "$pid" '${process.pid}' "$pid" "$birth" "$state" 'dotnet' 'dotnet blazor-devserver.dll'
`, { mode: 0o755 });
            process.env.PATH = `${cwd}:${previousPath ?? ''}`;
            proc = controlledChild(cwd);
            assert.ok(proc.child.pid);
            const pid = proc.child.pid;
            await writeFile(join(cwd, 'pid'), String(pid));
            assert.deepEqual((await proc.hosts()).map(host => host.pid), [pid]);
            t.mock.method(process, 'kill', (target: number, signal?: number | NodeJS.Signals) => {
                assert.equal(target, pid);
                assert.ok(signal === 'SIGTERM' || signal === 'SIGKILL');
                signals.push(signal);
                writeFileSync(join(cwd, 'phase'), signal);
                return true;
            });
            if (outcome === 'zombie' || outcome === 'reused-pid') {
                await writeFile(join(cwd, 'exit'), '');
                await proc.wait(10_000, new AbortController().signal);
                await writeFile(join(cwd, 'phase'), 'exited');
            }
            if (outcome === 'survivor') {
                await assert.rejects(() => proc!.close(), error => {
                    assert.ok(error instanceof Error);
                    assert.match(error.message, /Owned dotnet processes did not terminate/);
                    assert.ok(error.message.includes(`pid=${pid} ppid=${process.pid} state=Sl`));
                    assert.match(error.message, /command=dotnet blazor-devserver\.dll/);
                    return true;
                });
            } else {
                await proc.close();
            }
            assert.deepEqual(signals, outcome === 'zombie' || outcome === 'reused-pid'
                ? [] : ['SIGTERM', 'SIGKILL']);
        } finally {
            t.mock.restoreAll();
            try {
                if (proc) {
                    await writeFile(join(cwd, 'phase'), 'done');
                    await writeFile(join(cwd, 'exit'), '');
                    await proc.close();
                    await proc.wait(10_000, new AbortController().signal);
                }
            } finally {
                if (previousPath === undefined) delete process.env.PATH;
                else process.env.PATH = previousPath;
                await rm(cwd, { recursive: true, force: true, maxRetries: 10 });
            }
        }
    });
}

test('a failed poll invalidates monitoring but does not prevent verified shutdown', {
    skip: process.platform === 'win32',
}, async t => {
    const cwd = await mkdtemp(join(tmpdir(), 'debug-process-monitoring-'));
    const previousPath = process.env.PATH;
    let proc: DebugProcess | undefined;
    try {
        await writeFile(join(cwd, 'ps'), `#!/bin/sh
if [ -f '${join(cwd, 'recovered')}' ]; then exit 0; fi
echo 'fixture process table unavailable' >&2
exit 1
`, { mode: 0o755 });
        process.env.PATH = `${cwd}:${previousPath ?? ''}`;
        t.mock.timers.enable({ apis: ['setInterval'] });
        proc = controlledChild(cwd);
        t.mock.timers.tick(100);
        await assert.rejects(proc.hosts(), /fixture process table unavailable/);
        assert.throws(() => proc!.check(), /fixture process table unavailable/);
        await assert.rejects(proc.close(), /fixture process table unavailable/);
        await writeFile(join(cwd, 'exit'), '');
        await proc.wait(10_000, new AbortController().signal);
        await writeFile(join(cwd, 'recovered'), '');
        const monitoringFailure = await proc.close();
        assert.match(monitoringFailure?.message ?? '', /fixture process table unavailable/);
    } finally {
        if (previousPath === undefined) delete process.env.PATH;
        else process.env.PATH = previousPath;
        try {
            if (proc) await proc.close();
        } finally {
            await rm(cwd, { recursive: true, force: true, maxRetries: 10 });
        }
    }
});

test('command cleanup spares reusable SDK server trees, not real hosts with compiler-like arguments', {
    skip: process.platform === 'win32',
}, async t => {
    const cwd = await mkdtemp(join(tmpdir(), 'debug-server-ownership-'));
    const previousPath = process.env.PATH;
    let proc: DebugProcess | undefined;
    const signals: [number, NodeJS.Signals][] = [];
    try {
        await writeFile(join(cwd, 'table'), '');
        await writeFile(join(cwd, 'ps'), `#!/bin/sh\ncat '${join(cwd, 'table')}'`, { mode: 0o755 });
        process.env.PATH = `${cwd}:${previousPath ?? ''}`;
        const compiler = await prepareDebugCompiler(cwd);
        const { pipe } = compiler;
        proc = controlledChild(cwd);
        const pid = proc.child.pid!;
        const birth = 'Wed Oct 14 17:36:37 2026';
        const base = pid + 100_000;
        const rows = new Map<number, string>();
        const add = (child: number, parent: number, executable: string, command: string, group = pid) => {
            rows.set(child, `${child} ${parent} ${group} ${birth} S ${executable} ${command}`);
        };
        const save = () => writeFileSync(join(cwd, 'table'), [...rows.values()].join('\n') + '\n');
        add(pid, process.pid, 'node', 'node wrapper');
        add(base + 1, pid, 'VBCSCompiler', `/sdk path/Roslyn/bincore/VBCSCompiler -pipename:${pipe}`);
        add(base + 2, base + 1, 'dotnet', 'dotnet /sdk/worker.dll');
        add(base + 3, pid, 'dotnet', '"/sdk path/dotnet" exec "/sdk path/Roslyn/bincore/VBCSCompiler.dll" -pipename:default');
        add(base + 4, pid, 'VBCSCompiler.exe', 'VBCSCompiler.exe -pipename:another-owner');
        add(base + 5, pid, 'MSBuild', '/sdk/MSBuild /nologo /nodemode:8');
        add(base + 6, pid, 'dotnet', 'dotnet /sdk/MSBuild.dll /nologo /nodemode:1');
        add(base + 7, pid, 'dotnet', `dotnet /sdk/blazor-devserver.dll /sdk/VBCSCompiler.dll -pipename:${pipe}`);
        add(base + 8, base + 7, 'dotnet', 'dotnet /sdk/WasmAppHost.dll');
        add(base + 9, 1, 'VBCSCompiler', '/other-sdk/VBCSCompiler -pipename:unrelated', base + 9);
        add(base + 10, pid, 'dotnet', 'dotnet run /sdk/VBCSCompiler.dll /sdk/blazor-devserver.dll');
        add(base + 11, pid, 'MSBuild', '/sdk/MSBuild /nologo /nodemode:2 /nodereuse:False');
        save();
        const completion = '[timestamp] ID=server TID=5: Writing Completed response for App (net12.0)\n';
        await writeFile(join(compiler.env.RoslynCommandLineLogFile, `server.${base + 1}.log`), completion + 'ID=server TID=5: Writing Rejected response for Other\n');
        await writeFile(join(compiler.env.RoslynCommandLineLogFile, `server.${base + 9}.log`), completion);
        assert.deepEqual(await compiler.sample(), { server: { pid: base + 1, birth }, completed: 1 });
        assert.deepEqual((await proc.hosts()).map(host => host.pid), [base + 7, base + 8]);
        await writeFile(join(cwd, 'exit'), '');
        await proc.wait(10_000, new AbortController().signal);
        rows.delete(pid);
        add(base + 14, base + 3, 'dotnet', 'dotnet /sdk/shared-exec-child.dll', base + 3);
        save();
        await proc.hosts();
        rows.delete(base + 3);
        add(base + 14, 1, 'dotnet', 'dotnet /sdk/shared-exec-child.dll');
        add(base + 7, 1, 'dotnet', `dotnet /sdk/blazor-devserver.dll /sdk/VBCSCompiler.dll -pipename:${pipe}`);
        add(base + 12, 1, 'dotnet', 'dotnet /sdk/unseen-adopted-child.dll');
        save();
        t.mock.method(process, 'kill', (target: number, signal: NodeJS.Signals) => {
            signals.push([target, signal]);
            if (target === base + 1 && signal === 'SIGTERM') return true; // Suspended compiler.
            if (target === base + 13 && signal === 'SIGTERM') {
                rows.set(target, rows.get(target)!.replace(birth, 'Wed Oct 14 17:36:38 2026'));
            } else {
                assert.ok(rows.delete(target));
            }
            save();
            return true;
        });
        await proc.close();
        const clients = [base + 7, base + 8, base + 10, base + 11, base + 12];
        assert.deepEqual(signals.toSorted(([a], [b]) => a - b), clients.map(pid => [pid, 'SIGTERM']));
        add(base + 13, 1, 'VBCSCompiler', `/other-sdk/VBCSCompiler -pipename:${pipe}`, base + 13);
        save();
        await assert.rejects(() => compiler.close(), /ownership is ambiguous/);
        assert.equal(signals.length, clients.length);
        rows.delete(base + 13);
        save();
        await compiler.close();
        assert.deepEqual(signals.slice(clients.length), [[base + 1, 'SIGTERM'], [base + 1, 'SIGKILL']]);
        assert.ok(rows.has(base + 2));
        assert.ok(rows.has(base + 14));
        assert.ok(rows.has(base + 9));
        assert.deepEqual(await compiler.sample(), { server: null, completed: 0 });

        add(base + 13, 1, 'VBCSCompiler', `VBCSCompiler -pipename:${pipe}`, base + 13);
        save();
        await assert.rejects(() => compiler.close(), /identity changed during shutdown/);
        assert.deepEqual(signals.slice(clients.length + 2), [[base + 13, 'SIGTERM']]);
    } finally {
        t.mock.restoreAll();
        try {
            if (proc) {
                await writeFile(join(cwd, 'table'), '');
                await writeFile(join(cwd, 'exit'), '');
                await proc.close();
                await proc.wait(10_000, new AbortController().signal);
            }
        } finally {
            if (previousPath === undefined) delete process.env.PATH;
            else process.env.PATH = previousPath;
            await rm(cwd, { recursive: true, force: true, maxRetries: 10 });
        }
    }
});
