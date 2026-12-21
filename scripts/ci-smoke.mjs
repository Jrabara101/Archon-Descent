// Runs the curated headless-Chrome smoke suites against an isolated Vite dev server.
// Guarantees Vite and active test child teardown on completion, failure, or signal.
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VITE_BIN = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

export const SMOKE_SUITES = [
    'tests/critical.mjs',
    'tests/saves.mjs',
    'tests/companions.mjs',
    'tests/companionShops.mjs',
    'tests/anvilRework.mjs',
    'tests/merchantV2.mjs',
    'tests/merchantLayout.mjs',
    'tests/phase6Polish.mjs',
    'tests/menageriePage.mjs',
    'tests/month1Launch.mjs',
];

export function parseSmokeArgs(argv = []) {
    let port = 5177;
    const suites = [];
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--port' && argv[i + 1]) {
            const parsed = Number(argv[++i]);
            if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) port = parsed;
        } else if (!arg.startsWith('-')) {
            suites.push(arg);
        }
    }
    return { port, suites: suites.length ? suites : SMOKE_SUITES };
}

async function waitForServer(url, proc, timeoutMs = 30000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (proc.exitCode !== null) {
            throw new Error(`Vite exited early with code ${proc.exitCode}`);
        }
        try {
            const perTry = Math.min(2000, Math.max(250, deadline - Date.now()));
            const res = await fetch(url, { signal: AbortSignal.timeout(perTry) });
            if (res.ok) return;
        } catch {
            // keep polling until server is listening
        }
        await new Promise(r => setTimeout(r, 250));
    }
    throw new Error(`Timed out waiting for Vite dev server at ${url}`);
}

function stopChild(proc, immediate = false) {
    if (!proc || proc.exitCode !== null) return;
    try { proc.kill(immediate ? 'SIGKILL' : 'SIGTERM'); } catch {}
    if (!immediate) {
        setTimeout(() => {
            if (proc.exitCode === null) {
                try { proc.kill('SIGKILL'); } catch {}
            }
        }, 3000).unref();
    }
}

function runSuite(suitePath, url, onSpawn) {
    return new Promise((resolve, reject) => {
        const started = Date.now();
        const child = spawn(process.execPath, [path.join(ROOT, suitePath), url], {
            cwd: ROOT,
            stdio: 'inherit',
        });
        if (onSpawn) onSpawn(child);
        child.on('error', reject);
        child.on('close', (code, signal) => {
            if (onSpawn) onSpawn(null);
            resolve({
                suite: suitePath,
                ok: code === 0 && !signal,
                code: code ?? 1,
                signal: signal || null,
                ms: Date.now() - started,
            });
        });
    });
}

async function main() {
    const { port, suites } = parseSmokeArgs(process.argv.slice(2));
    const url = `http://127.0.0.1:${port}/`;

    console.log(`Starting Vite dev server at ${url} for ${suites.length} smoke suites...`);
    const vite = spawn(process.execPath, [VITE_BIN, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
    });

    const viteLogs = [];
    vite.stdout.on('data', d => viteLogs.push(String(d)));
    vite.stderr.on('data', d => viteLogs.push(String(d)));

    let activeSuite = null;
    const onSignal = (sig) => {
        stopChild(activeSuite, true);
        stopChild(vite, true);
        process.exit(sig === 'SIGTERM' ? 143 : 130);
    };
    process.once('SIGINT', onSignal);
    process.once('SIGTERM', onSignal);

    const results = [];
    try {
        try {
            await waitForServer(url, vite);
        } catch (err) {
            console.error(err.message);
            if (viteLogs.length) console.error(viteLogs.join(''));
            process.exitCode = 1;
            return;
        }

        for (const suite of suites) {
            console.log(`\n=== Running ${suite} ===`);
            const res = await runSuite(suite, url, child => { activeSuite = child; });
            results.push(res);
            const failInfo = res.signal ? `signal ${res.signal}` : `exit ${res.code}`;
            console.log(`--- ${suite}: ${res.ok ? 'PASS' : `FAIL (${failInfo})`} (${(res.ms / 1000).toFixed(1)}s) ---`);
        }

        const passed = results.filter(r => r.ok).length;
        console.log(`\nSmoke summary: ${passed}/${results.length} suites passed.`);
        if (passed !== results.length) {
            for (const r of results.filter(x => !x.ok)) {
                console.error(`  FAILED: ${r.suite} (${r.signal ? `signal ${r.signal}` : `exit ${r.code}`})`);
            }
            process.exitCode = 1;
        }
    } finally {
        process.off('SIGINT', onSignal);
        process.off('SIGTERM', onSignal);
        stopChild(activeSuite);
        stopChild(vite);
    }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
    main().catch(err => {
        console.error(err);
        process.exit(1);
    });
}
