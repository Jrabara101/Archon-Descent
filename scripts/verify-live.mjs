// Production bundle & live GitHub Pages URL verifier (pure DOM, zero window.game dependency).
// Modes:
//   node scripts/verify-live.mjs --dist [--mount /Archon-Descent/] [--expect-pkg-version]
//   node scripts/verify-live.mjs --url https://jrabara101.github.io/Archon-Descent/ [--retries 8 --delay-ms 10000 --expect-pkg-version]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from '../tests/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DIST = path.join(ROOT, 'dist');
const DEFAULT_MOUNT = '/Archon-Descent/';

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
};

export function normalizeBaseUrl(rawUrl) {
    const parsed = new URL(rawUrl);
    if (!parsed.pathname.endsWith('/')) {
        parsed.pathname += '/';
    }
    parsed.hash = '';
    return parsed.href;
}

export function normalizeMountPath(rawMount = DEFAULT_MOUNT) {
    let m = String(rawMount || DEFAULT_MOUNT).trim();
    if (!m.startsWith('/')) m = '/' + m;
    if (!m.endsWith('/')) m += '/';
    return m;
}

export function withCacheBust(rawUrl, token) {
    const parsed = new URL(rawUrl);
    if (token) parsed.searchParams.set('_cb', String(token));
    return parsed.href;
}

export function matchesVersionText(text, version) {
    const escaped = String(version).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\bv${escaped}(?![\\w.-])`).test(String(text || ''));
}

export function parseVerifyArgs(argv = []) {
    const out = {
        dist: false,
        url: '',
        mountPath: DEFAULT_MOUNT,
        retries: null,
        delayMs: 10000,
        expectVersion: null,
        expectPkgVersion: false,
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--dist') {
            out.dist = true;
        } else if (arg === '--url' && argv[i + 1]) {
            out.url = normalizeBaseUrl(argv[++i]);
        } else if (arg === '--mount' && argv[i + 1]) {
            out.mountPath = normalizeMountPath(argv[++i]);
        } else if (arg === '--retries' && argv[i + 1]) {
            const n = Number(argv[++i]);
            if (Number.isInteger(n) && n >= 1) out.retries = n;
        } else if (arg === '--delay-ms' && argv[i + 1]) {
            const n = Number(argv[++i]);
            if (Number.isFinite(n) && n >= 0) out.delayMs = n;
        } else if (arg === '--expect-version' && argv[i + 1]) {
            out.expectVersion = String(argv[++i]).trim();
        } else if (arg === '--expect-pkg-version') {
            out.expectPkgVersion = true;
        } else if (!arg.startsWith('-') && !out.url && /^https?:\/\//i.test(arg)) {
            out.url = normalizeBaseUrl(arg);
        }
    }
    if (out.retries === null) out.retries = out.dist ? 1 : 3;
    return out;
}

export function resolveSubpathFile(distDir, mountPath, requestPath) {
    const mount = normalizeMountPath(mountPath);
    const cleanReq = String(requestPath || '').split(/[?#]/)[0];
    let decoded;
    try {
        decoded = decodeURIComponent(cleanReq);
    } catch {
        return null;
    }
    if (decoded.includes('\0') || decoded.includes('\\')) return null;
    if (!decoded.startsWith(mount)) return null;

    let rel = decoded.slice(mount.length);
    if (!rel || rel.endsWith('/')) rel += 'index.html';
    if (rel.startsWith('/')) return null;

    const rootResolved = path.resolve(distDir);
    const candidate = path.resolve(rootResolved, rel);
    const prefix = rootResolved.endsWith(path.sep) ? rootResolved : rootResolved + path.sep;
    if (!candidate.startsWith(prefix)) return null;
    return candidate;
}

export function isSameOriginAsset(reqUrl, pageOrigin) {
    try {
        const parsed = new URL(reqUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
        return parsed.origin === pageOrigin;
    } catch {
        return false;
    }
}

export async function createDistServer(distDir = DEFAULT_DIST, mountPath = DEFAULT_MOUNT) {
    const mount = normalizeMountPath(mountPath);
    const bareMount = mount.length > 1 ? mount.slice(0, -1) : null;
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
        throw new Error(`Missing built bundle at ${path.join(distDir, 'index.html')} — run "npm run build" first.`);
    }

    const server = http.createServer((req, res) => {
        const pathname = String(req.url || '/').split(/[?#]/)[0];
        if (bareMount && pathname === bareMount) {
            res.writeHead(301, { Location: mount });
            res.end();
            return;
        }
        const filePath = resolveSubpathFile(distDir, mount, req.url || '/');
        if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not Found');
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        if (req.method === 'HEAD') {
            res.end();
            return;
        }
        const stream = fs.createReadStream(filePath);
        stream.on('error', () => {
            if (!res.headersSent) res.writeHead(500);
            res.end();
        });
        stream.pipe(res);
    });

    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address();
    const url = `http://127.0.0.1:${addr.port}${mount}`;
    const close = () => new Promise(resolve => {
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
        server.close(() => resolve());
    });
    return { server, url, close };
}

export async function verifyUrl({ url, expectVersion = null, timeoutMs = 25000, cacheBustToken = '' }) {
    const baseUrl = normalizeBaseUrl(url);
    const pageOrigin = new URL(baseUrl).origin;
    const checks = [];
    const errors = [];
    const record = (name, ok, detail = '') => {
        checks.push({ name, ok: !!ok, detail });
        if (!ok) errors.push(`${name}${detail ? `: ${detail}` : ''}`);
    };

    // 1. Direct HTTP probes for static sub-path files (with per-attempt CDN cache-busting when live)
    const favUrl = withCacheBust(new URL('favicon.png', baseUrl).href, cacheBustToken);
    const favRes = await fetch(favUrl, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
    record('favicon.png returns HTTP 200 at sub-path', favRes.status === 200, `status=${favRes.status} (${favUrl})`);

    const oryUrl = withCacheBust(new URL('.well-known/ory-verify.txt', baseUrl).href, cacheBustToken);
    const oryRes = await fetch(oryUrl, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
    const oryBody = oryRes.ok ? await oryRes.text() : '';
    record(
        '.well-known/ory-verify.txt returns HTTP 200',
        oryRes.status === 200 && oryBody.includes('ory-verify='),
        `status=${oryRes.status} (${oryUrl})`
    );

    const browser = await launchBrowser();
    const pageErrors = [];
    const consoleErrors = [];
    const assetFailures = [];

    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        page.on('pageerror', err => pageErrors.push(err.message));
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('requestfailed', req => {
            if (isSameOriginAsset(req.url(), pageOrigin)) {
                assetFailures.push(`requestfailed ${req.url()} (${req.failure()?.errorText || 'unknown'})`);
            }
        });
        page.on('response', res => {
            if (res.status() >= 400 && isSameOriginAsset(res.url(), pageOrigin)) {
                assetFailures.push(`HTTP ${res.status()} ${res.url()}`);
            }
        });

        // 2. Boot title screen (domcontentloaded avoids hangs if third-party Google Fonts stall)
        const entryUrl = withCacheBust(baseUrl, cacheBustToken);
        const navRes = await page.goto(entryUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
        record('Main page returns HTTP 200', navRes && navRes.status() === 200, `status=${navRes ? navRes.status() : 'none'}`);

        await page.waitForSelector('h1.wordmark', { timeout: timeoutMs });
        const bootInfo = await page.evaluate(() => ({
            route: document.documentElement.dataset.route || '',
            hasWindowGame: typeof window.game !== 'undefined',
            title: document.title,
        }));
        record('Title screen boots cleanly', bootInfo.route === 'title' && /Archon's Descent/i.test(bootInfo.title), JSON.stringify(bootInfo));
        record('Production bundle does not expose window.game', bootInfo.hasWindowGame === false, JSON.stringify(bootInfo));

        // Wait briefly for Title's passive useEffect "What's new" modal, then dismiss if shown
        const gotItBtn = page.locator('button', { hasText: 'Got it' });
        await gotItBtn.waitFor({ state: 'visible', timeout: 1500 }).catch(() => {});
        if (await gotItBtn.isVisible().catch(() => false)) {
            await gotItBtn.click();
            await gotItBtn.waitFor({ state: 'hidden', timeout: 5000 });
        }

        if (expectVersion) {
            const footText = await page.locator('.title-page__foot').innerText();
            record(
                `Deployed version matches v${expectVersion}`,
                matchesVersionText(footText, expectVersion),
                `footer="${footText.replace(/\s+/g, ' ').trim()}"`
            );
        }

        // 3. Hash routes: Hub & Codex (verifies hash routing + bundled data)
        await page.goto(`${entryUrl}#/hub`, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
        await page.waitForFunction(() => document.documentElement.dataset.route === 'hub', null, { timeout: 10000 });
        record('Archon Hub (#/hub) renders', true);

        await page.goto(`${entryUrl}#/codex/companions`, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
        await page.waitForFunction(() => document.documentElement.dataset.route === 'codex', null, { timeout: 10000 });
        await page.waitForFunction(() => /Spirit Wolf/i.test(document.querySelector('main')?.innerText || ''), null, { timeout: 10000 });
        record('Codex Companions (#/codex/companions) renders', true);

        // 4. Full user flow: Title -> Class Select (WebP art check) -> Loadout -> Play canvas + HUD
        await page.goto(`${entryUrl}#/`, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
        await page.waitForFunction(() => document.documentElement.dataset.route === 'title', null, { timeout: 10000 });
        if (await gotItBtn.isVisible().catch(() => false)) {
            await gotItBtn.click();
            await gotItBtn.waitFor({ state: 'hidden', timeout: 5000 });
        }
        await page.locator('button', { hasText: /Begin the descent|New descent/i }).first().click();
        await page.waitForFunction(() => document.documentElement.dataset.route === 'classes', null, { timeout: 10000 });

        await page.waitForFunction(() => {
            const imgs = [...document.querySelectorAll('img.slab__art')];
            return imgs.length >= 6 && imgs.every(img => img.complete && img.naturalWidth > 0);
        }, null, { timeout: 15000 });
        record('Class portraits (.webp) load cleanly under sub-path', true);

        await page.locator('.class-detail__go button.btn--primary').click();
        await page.locator('button[data-begin]').waitFor({ state: 'visible', timeout: 10000 });
        await page.locator('button[data-begin]').click();
        await page.waitForFunction(() => document.documentElement.dataset.route === 'play', null, { timeout: 10000 });

        // Dismiss pre-run How to Play modal only if it opened (avoid toggling Pause otherwise)
        const dialog = page.locator('[role="dialog"]');
        await dialog.waitFor({ state: 'visible', timeout: 1500 }).catch(() => {});
        if (await dialog.isVisible().catch(() => false)) {
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
        }

        await page.waitForSelector('.hud', { timeout: 10000 });
        const canvasInfo = await page.evaluate(() => {
            const c = document.querySelector('canvas.stage__canvas');
            const rect = c ? c.getBoundingClientRect() : null;
            return {
                found: !!c,
                width: c ? c.width : 0,
                height: c ? c.height : 0,
                rectW: rect ? Math.round(rect.width) : 0,
                rectH: rect ? Math.round(rect.height) : 0,
                hasHud: !!document.querySelector('.hud'),
            };
        });
        record(
            'Play screen mounts game canvas and HUD',
            canvasInfo.found && canvasInfo.width > 0 && canvasInfo.height > 0 && canvasInfo.rectW > 0 && canvasInfo.rectH > 0 && canvasInfo.hasHud,
            JSON.stringify(canvasInfo)
        );

        record('Zero same-origin asset/HTTP failures', assetFailures.length === 0, assetFailures.join(' | '));
        record('Zero page errors', pageErrors.length === 0, pageErrors.join(' | '));
        record('Zero console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
    } finally {
        await browser.close();
    }

    return { ok: errors.length === 0, checks, errors };
}

async function main() {
    const args = parseVerifyArgs(process.argv.slice(2));
    if (!args.dist && !args.url) {
        console.error('Usage: node scripts/verify-live.mjs (--dist | --url <url>) [--retries N] [--delay-ms MS] [--expect-version V | --expect-pkg-version]');
        process.exit(2);
    }

    let expectVersion = args.expectVersion;
    if (args.expectPkgVersion && !expectVersion) {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
        expectVersion = pkg.version;
    }

    let distServer = null;
    try {
        const targetUrl = args.dist
            ? (distServer = await createDistServer(DEFAULT_DIST, args.mountPath)).url
            : args.url;

        console.log(`Verifying ${args.dist ? 'local dist bundle' : 'live URL'}: ${targetUrl}${expectVersion ? ` (expect v${expectVersion})` : ''}`);

        let lastResult = null;
        for (let attempt = 1; attempt <= args.retries; attempt++) {
            const cacheBustToken = args.dist ? '' : `${Date.now()}-${attempt}`;
            try {
                lastResult = await verifyUrl({ url: targetUrl, expectVersion, cacheBustToken });
            } catch (err) {
                lastResult = { ok: false, checks: [], errors: [err.message || String(err)] };
            }

            if (lastResult.ok) {
                for (const c of lastResult.checks) console.log(`PASS  ${c.name}`);
                console.log(`\nALL PASS (${lastResult.checks.length}/${lastResult.checks.length} checks) on attempt ${attempt}/${args.retries}.`);
                return;
            }

            console.log(`Attempt ${attempt}/${args.retries} failed:`);
            for (const c of lastResult.checks) {
                console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok || !c.detail ? '' : ` :: ${c.detail}`}`);
            }
            if (!lastResult.checks.length) {
                for (const e of lastResult.errors) console.log(`FAIL  ${e}`);
            }
            if (attempt < args.retries) {
                console.log(`Waiting ${args.delayMs}ms before retry...`);
                await new Promise(r => setTimeout(r, args.delayMs));
            }
        }

        process.exitCode = 1;
    } finally {
        if (distServer) await distServer.close();
    }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
    main().catch(err => {
        console.error(err);
        process.exit(1);
    });
}
