import { spawn, execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { platform } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { DEBUG_COMPILER_PIPE, sameDebugProcess, type DebugCompilerSample, type DebugProcessIdentity } from './debug-results.js';

const execFileAsync = promisify(execFile);
interface ProcessRow extends DebugProcessIdentity {
    ppid: number;
    pgid: number;
    state: string;
    executable: string;
    command: string;
}

async function processTable(): Promise<ProcessRow[]> {
    const name = platform() === 'darwin' ? 'ucomm' : 'comm';
    const { stdout } = await execFileAsync('ps', ['-axww', '-o', `pid=,ppid=,pgid=,lstart=,stat=,${name}=,command=`],
        { env: { ...process.env, LC_ALL: 'C' }, maxBuffer: 8 * 1024 * 1024 });
    return stdout.split('\n').flatMap(line => {
        const match = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\w+\s+\w+\s+\d+\s+\d+:\d+:\d+\s+\d{4})\s+(\S+)\s+(\S+)\s+(.*)$/);
        return match ? [{
            pid: Number(match[1]), ppid: Number(match[2]), pgid: Number(match[3]), birth: match[4],
            state: match[5], executable: match[6], command: match[7],
        }] : [];
    });
}

function launchedImage(row: ProcessRow): { image: string; args: string } {
    const image = row.executable.toLowerCase().replace(/\.exe$/, '');
    if (image !== 'dotnet') return { image, args: row.command };
    // ps flattens argv; recognize the SDK's dotnet [exec] <assembly> form, never a later CLI argument.
    const args = row.command.match(/^(?:["']?(?:[./][^"'\n]*?[/\\])?dotnet(?:\.exe)?["']?)\s+(?:exec\s+)?(.*)$/i)?.[1];
    const assembly = args?.match(/^(?:"([^"]+\.dll)"|'([^']+\.dll)'|((?:[./][^"'\n]*?|[^\s"']+?)\.dll))(?=\s|$)/i);
    if (!args || !assembly) return { image, args: '' };
    const path = assembly[1] ?? assembly[2] ?? assembly[3];
    if (assembly[3] && /\s--?\S/.test(path)) return { image, args: '' };
    return { image: path.split(/[/\\]/).at(-1)!.toLowerCase(), args: args.slice(assembly[0].length) };
}

function isCompiler(image: string): boolean {
    return image === 'vbcscompiler' || image === 'vbcscompiler.dll';
}

function reusableServer(row: ProcessRow): boolean {
    const { image, args } = launchedImage(row);
    return isCompiler(image) || ((image === 'msbuild' || image === 'msbuild.dll')
        && /\s[/-]nodemode:\d+(?=\s|$)/i.test(args) && !/\s[/-]nodereuse:false(?=\s|$)/i.test(args));
}

function addDescendants(rows: readonly ProcessRow[], pids: Set<number>): Set<number> {
    let added = true;
    while (added) {
        added = false;
        for (const row of rows) {
            if (pids.has(row.ppid) && !pids.has(row.pid)) { pids.add(row.pid); added = true; }
        }
    }
    return pids;
}

/** Snapshot only the compiler on this trial's unique Roslyn pipe. */
async function debugCompilerIdentity(pipe: string): Promise<DebugProcessIdentity | null> {
    if (!DEBUG_COMPILER_PIPE.test(pipe)) throw new Error('Invalid private Debug compiler pipe');
    const rows = (await processTable()).filter(row => {
        const { image, args } = launchedImage(row);
        return !row.state.startsWith('Z') && isCompiler(image) && args.split(/\s+/).includes(`-pipename:${pipe}`);
    });
    if (rows.length > 1) throw new Error(`Multiple compilers on private Debug pipe ${pipe}; ownership is ambiguous`);
    return rows.length ? { pid: rows[0].pid, birth: rows[0].birth } : null;
}

async function terminateOwnedProcesses<T extends DebugProcessIdentity>(alive: () => Promise<T[]>): Promise<T[]> {
    let survivors = await alive();
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
        if (!survivors.length) break;
        for (const row of survivors.reverse()) {
            try { process.kill(row.pid, signal); }
            catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error; }
        }
        const deadline = performance.now() + 5000;
        survivors = await alive();
        while (survivors.length && performance.now() < deadline) {
            await sleep(50);
            survivors = await alive();
        }
    }
    return survivors;
}

/** Called after all trial clients have stopped, never for a default or shared pipe. */
async function stopDebugCompiler(pipe: string): Promise<void> {
    let owned: DebugProcessIdentity | null = null;
    const [survivor] = await terminateOwnedProcesses(async () => {
        const current = await debugCompilerIdentity(pipe);
        if (!current) return [];
        owned ??= current;
        if (!sameDebugProcess(current, owned)) {
            throw new Error(`Private Debug compiler identity changed during shutdown: ${pipe} (PID ${owned.pid} -> ${current.pid})`);
        }
        return [current];
    });
    if (survivor) {
        throw new Error(`Private Debug compiler did not stop cleanly: ${pipe} (PID ${survivor.pid}, birth=${survivor.birth})`);
    }
}

async function sampleDebugCompiler(pipe: string, logDir: string): Promise<DebugCompilerSample> {
    const server = await debugCompilerIdentity(pipe);
    if (!server) return { server: null, completed: 0 };
    // A directory gives each Roslyn process its own log, avoiding interleaved writes.
    const log = await readFile(join(logDir, `server.${server.pid}.log`), 'utf8').catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return '';
    });
    return { server, completed: [...log.matchAll(/: Writing Completed response for /g)].length };
}

export async function prepareDebugCompiler(root: string) {
    const pipe = `mb-${randomBytes(12).toString('hex')}`;
    const logDir = join(root, 'compiler-logs');
    if (await debugCompilerIdentity(pipe)) throw new Error('Private Debug compiler pipe is already in use');
    await mkdir(logDir);
    return {
        pipe,
        env: {
            SharedCompilationId: pipe, RoslynCommandLineLogFile: logDir,
            MSBUILDUSESERVER: '0', MSBUILDDISABLENODEREUSE: '1',
        },
        sample: () => sampleDebugCompiler(pipe, logDir),
        close: () => stopDebugCompiler(pipe),
    };
}

export class DebugProcessError extends Error {
    constructor(message: string, readonly output: string) { super(message); }
}

/** Owns the invocation and its descendants, excluding reusable SDK server trees. */
export class DebugProcess {
    readonly started = performance.now();
    readonly child;
    private known = new Map<number, DebugProcessIdentity & { reusable: boolean }>();
    private groupClosed = false;
    private tracking?: Promise<ProcessRow[]>;
    private timer: ReturnType<typeof setInterval>;
    private monitorError: unknown;
    private spawnError: Error | null = null;
    output = '';
    exited = false;
    exitCode: number | null = null;
    ended = 0;

    constructor(readonly command: string, readonly args: string[], cwd: string, env: NodeJS.ProcessEnv) {
        this.child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
        const append = (chunk: Buffer) => {
            this.output = (this.output + chunk.toString()).slice(-16_384);
        };
        this.child.stdout.on('data', append);
        this.child.stderr.on('data', append);
        this.child.once('error', error => { this.spawnError = error; this.exited = true; });
        this.child.once('exit', code => { this.ended = performance.now(); this.exitCode = code; this.exited = true; });
        this.timer = setInterval(() => {
            if (!this.tracking) void this.track().catch(error => { this.monitorError = error; });
        }, 100);
    }

    private track(): Promise<ProcessRow[]> {
        return this.tracking ??= this.scan().finally(() => { this.tracking = undefined; });
    }

    private async scan(): Promise<ProcessRow[]> {
        const rows = await processTable();
        const group = this.child.pid;
        const leader = rows.find(row => row.pid === group);
        // A private process group survives adoption by init. Never reacquire a group once
        // it disappears, or when a different leader has reused its PID.
        if (!rows.some(row => row.pgid === group) || (leader
            && (leader.pgid !== group || leader.ppid !== process.pid
                || (this.known.has(leader.pid) && !sameDebugProcess(this.known.get(leader.pid), leader))))) {
            this.groupClosed = true;
        }
        const sameAsKnown = (row: ProcessRow) => sameDebugProcess(this.known.get(row.pid), row);
        const candidates = addDescendants(rows, new Set(rows.filter(row =>
            (!this.groupClosed && row.pgid === group) || sameAsKnown(row)).map(row => row.pid)));
        const protectedPids = addDescendants(rows, new Set(rows.filter(row =>
            (this.known.get(row.pid)?.reusable && sameAsKnown(row)) || reusableServer(row)).map(row => row.pid)));
        const tracked = rows.filter(row => candidates.has(row.pid));
        this.known = new Map(tracked.map(({ pid, birth }) => [pid, { pid, birth, reusable: protectedPids.has(pid) }]));
        return tracked.filter(row => !protectedPids.has(row.pid));
    }

    private monitoringFailure(): Error | undefined {
        if (this.monitorError) return new Error(`Cannot monitor owned dotnet processes: ${this.monitorError}`, { cause: this.monitorError });
    }

    check(): void {
        const monitoringFailure = this.monitoringFailure();
        if (monitoringFailure) throw monitoringFailure;
        if (this.spawnError) throw new DebugProcessError(this.spawnError.message, this.output);
        if (this.exited) throw new DebugProcessError(`dotnet exited (${this.exitCode}) before the expected event`, this.output);
    }

    async hosts(): Promise<DebugProcessIdentity[]> {
        await this.tracking;
        return (await this.track()).filter(row => !row.state.startsWith('Z')
            && /^(?:wasmapphost|blazor-devserver)(?:\.dll)?$/.test(launchedImage(row).image))
            .map(({ pid, birth }) => ({ pid, birth })).sort((a, b) => a.pid - b.pid);
    }

    async wait(timeout: number, signal: AbortSignal): Promise<string> {
        const deadline = performance.now() + timeout;
        while (!this.exited) {
            signal.throwIfAborted();
            if (performance.now() >= deadline) throw new Error(`Process timeout after ${timeout} ms`);
            await sleep(20);
        }
        signal.throwIfAborted();
        if (this.spawnError || this.exitCode !== 0) {
            throw new DebugProcessError(this.spawnError?.message ?? `dotnet exited (${this.exitCode})`, this.output);
        }
        return this.output;
    }

    /** Rejects if shutdown is unverified; returns any earlier polling failure separately. */
    async close(): Promise<Error | undefined> {
        clearInterval(this.timer);
        // Even if a poll failed, try a fresh ownership snapshot before giving up on cleanup.
        await this.tracking?.catch(error => { this.monitorError = error; });
        // Zombies have exited and cannot be killed; only their parent can reap them.
        const survivors = await terminateOwnedProcesses(async () => (await this.track()).filter(row => !row.state.startsWith('Z')));
        if (survivors.length) {
            throw new Error(`Owned dotnet processes did not terminate: ${survivors.map(row =>
                `pid=${row.pid} ppid=${row.ppid} state=${row.state} birth=${row.birth} command=${row.command}`).join('; ')}`);
        }
        return this.monitoringFailure();
    }
}
