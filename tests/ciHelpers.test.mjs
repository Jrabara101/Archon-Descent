// CI/CD helper unit tests: cross-platform Chrome launcher + live URL verifier helpers + dist server HTTP checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveChromePath, buildLaunchOptions } from './browser.mjs';
import { parseSmokeArgs, SMOKE_SUITES } from '../scripts/ci-smoke.mjs';
import {
    normalizeBaseUrl,
    withCacheBust,
    matchesVersionText,
    parseVerifyArgs,
    resolveSubpathFile,
    isSameOriginAsset,
    createDistServer,
} from '../scripts/verify-live.mjs';

test('resolveChromePath honors explicit CHROME_PATH env override', () => {
    const p = resolveChromePath({
        env: { CHROME_PATH: '/custom/bin/chrome' },
        platform: 'linux',
        exists: () => false,
    });
    assert.equal(p, '/custom/bin/chrome');
});

test('resolveChromePath trims whitespace and ignores empty CHROME_PATH', () => {
    const p = resolveChromePath({
        env: { CHROME_PATH: '   ' },
        platform: 'linux',
        exists: candidate => candidate === '/usr/bin/google-chrome',
    });
    assert.equal(p, '/usr/bin/google-chrome');
});

test('resolveChromePath detects Linux Chrome and Chromium fallbacks', () => {
    assert.equal(
        resolveChromePath({ env: {}, platform: 'linux', exists: p => p === '/usr/bin/google-chrome' }),
        '/usr/bin/google-chrome'
    );
    assert.equal(
        resolveChromePath({ env: {}, platform: 'linux', exists: p => p === '/usr/bin/chromium' }),
        '/usr/bin/chromium'
    );
});

test('resolveChromePath detects Windows (including backslash LOCALAPPDATA) and macOS Chrome paths', () => {
    assert.equal(
        resolveChromePath({
            env: {},
            platform: 'win32',
            exists: p => p === 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        }),
        'C:/Program Files/Google/Chrome/Application/chrome.exe'
    );
    assert.equal(
        resolveChromePath({
            env: { LOCALAPPDATA: 'C:\\Users\\Test\\AppData\\Local\\' },
            platform: 'win32',
            exists: p => p === 'C:/Users/Test/AppData/Local/Google/Chrome/Application/chrome.exe',
        }),
        'C:/Users/Test/AppData/Local/Google/Chrome/Application/chrome.exe'
    );
    assert.equal(
        resolveChromePath({
            env: {},
            platform: 'darwin',
            exists: p => p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        }),
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    );
});

test('resolveChromePath returns undefined when no system Chrome is installed or exists throws', () => {
    assert.equal(
        resolveChromePath({ env: {}, platform: 'linux', exists: () => false }),
        undefined
    );
    assert.equal(
        resolveChromePath({ env: {}, platform: 'linux', exists: () => { throw new Error('EACCES'); } }),
        undefined
    );
});

test('buildLaunchOptions adds CI sandbox flags only under truthy CI, deduplicates flags, and preserves custom args', () => {
    const ciOpts = buildLaunchOptions({
        env: { CI: 'true' },
        platform: 'linux',
        exists: p => p === '/usr/bin/google-chrome',
        args: ['--no-sandbox', '--window-size=1280,800'],
    });
    assert.equal(ciOpts.headless, true);
    assert.equal(ciOpts.executablePath, '/usr/bin/google-chrome');
    assert.equal(ciOpts.args.filter(a => a === '--no-sandbox').length, 1);
    assert.ok(ciOpts.args.includes('--disable-dev-shm-usage'));
    assert.ok(ciOpts.args.includes('--window-size=1280,800'));

    for (const falsy of [{}, { CI: '0' }, { CI: 'false' }]) {
        const localOpts = buildLaunchOptions({ env: falsy, platform: 'win32', exists: () => false });
        assert.equal(localOpts.headless, true);
        assert.equal('executablePath' in localOpts, false);
        assert.equal('args' in localOpts, false);
    }
});

test('parseSmokeArgs uses defaults and supports --port and suite overrides', () => {
    const def = parseSmokeArgs([]);
    assert.equal(def.port, 5177);
    assert.deepEqual(def.suites, SMOKE_SUITES);

    const custom = parseSmokeArgs(['--port', '5190', 'tests/saves.mjs']);
    assert.equal(custom.port, 5190);
    assert.deepEqual(custom.suites, ['tests/saves.mjs']);
});

test('normalizeBaseUrl guarantees trailing slash so relative probes stay inside sub-path', () => {
    const withSlash = normalizeBaseUrl('https://jrabara101.github.io/Archon-Descent/');
    const withoutSlash = normalizeBaseUrl('https://jrabara101.github.io/Archon-Descent');
    assert.equal(withSlash, 'https://jrabara101.github.io/Archon-Descent/');
    assert.equal(withoutSlash, 'https://jrabara101.github.io/Archon-Descent/');
    assert.equal(
        new URL('favicon.png', withoutSlash).href,
        'https://jrabara101.github.io/Archon-Descent/favicon.png'
    );
    assert.equal(
        new URL('.well-known/ory-verify.txt', withoutSlash).href,
        'https://jrabara101.github.io/Archon-Descent/.well-known/ory-verify.txt'
    );
});

test('withCacheBust appends _cb query param without altering sub-path', () => {
    assert.equal(
        withCacheBust('https://jrabara101.github.io/Archon-Descent/', '123-1'),
        'https://jrabara101.github.io/Archon-Descent/?_cb=123-1'
    );
    assert.equal(
        withCacheBust('https://jrabara101.github.io/Archon-Descent/favicon.png', ''),
        'https://jrabara101.github.io/Archon-Descent/favicon.png'
    );
});

test('matchesVersionText enforces version token boundaries', () => {
    assert.equal(matchesVersionText("What's new in v2.3.0", '2.3.0'), true);
    assert.equal(matchesVersionText("What's new in v2.3.0-rc1", '2.3.0'), false);
    assert.equal(matchesVersionText("What's new in v2.3.0", '2.3'), false);
    assert.equal(matchesVersionText("What's new in v2.3.10", '2.3.1'), false);
});

test('parseVerifyArgs parses --dist, --url, retry options, and version flags', () => {
    const dist = parseVerifyArgs(['--dist', '--expect-pkg-version']);
    assert.equal(dist.dist, true);
    assert.equal(dist.mountPath, '/Archon-Descent/');
    assert.equal(dist.retries, 1);
    assert.equal(dist.expectPkgVersion, true);

    const live = parseVerifyArgs([
        '--url', 'https://jrabara101.github.io/Archon-Descent',
        '--retries', '8',
        '--delay-ms', '10000',
        '--expect-version', '2.3.0',
    ]);
    assert.equal(live.dist, false);
    assert.equal(live.url, 'https://jrabara101.github.io/Archon-Descent/');
    assert.equal(live.retries, 8);
    assert.equal(live.delayMs, 10000);
    assert.equal(live.expectVersion, '2.3.0');
});

test('resolveSubpathFile maps files inside mount and blocks escapes/traversal', () => {
    const distDir = path.resolve('/repo/dist');
    assert.equal(
        resolveSubpathFile(distDir, '/Archon-Descent/', '/Archon-Descent/'),
        path.join(distDir, 'index.html')
    );
    assert.equal(
        resolveSubpathFile(distDir, '/Archon-Descent/', '/Archon-Descent/art/class-warrior.webp'),
        path.join(distDir, 'art', 'class-warrior.webp')
    );
    assert.equal(
        resolveSubpathFile(distDir, '/Archon-Descent/', '/Archon-Descent/.well-known/ory-verify.txt?v=1'),
        path.join(distDir, '.well-known', 'ory-verify.txt')
    );
    // Outside mount or traversal attempts must be rejected
    assert.equal(resolveSubpathFile(distDir, '/Archon-Descent/', '/favicon.png'), null);
    assert.equal(resolveSubpathFile(distDir, '/Archon-Descent/', '/Archon-Descent/../package.json'), null);
    assert.equal(resolveSubpathFile(distDir, '/Archon-Descent/', '/Archon-Descent/%2e%2e/package.json'), null);
    assert.equal(resolveSubpathFile(distDir, '/Archon-Descent/', '/Archon-Descent/%c0%afbad'), null);
});

test('isSameOriginAsset checks same-origin assets and ignores third-party hosts like Google Fonts', () => {
    const origin = 'https://jrabara101.github.io';
    assert.equal(isSameOriginAsset('https://jrabara101.github.io/Archon-Descent/assets/index.js', origin), true);
    assert.equal(isSameOriginAsset('https://jrabara101.github.io/Archon-Descent/art/class-warrior.webp', origin), true);
    assert.equal(isSameOriginAsset('https://fonts.googleapis.com/css2?family=Chakra+Petch', origin), false);
    assert.equal(isSameOriginAsset('https://fonts.gstatic.com/s/pressstart2p.woff2', origin), false);
    assert.equal(isSameOriginAsset('data:image/png;base64,abc', origin), false);
});

test('createDistServer redirects bare mount, serves sub-path files including hidden .well-known, and returns 404 outside mount', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'archon-dist-test-'));
    try {
        fs.writeFileSync(path.join(tmp, 'index.html'), '<!doctype html><title>OK</title>');
        fs.mkdirSync(path.join(tmp, '.well-known'));
        fs.writeFileSync(path.join(tmp, '.well-known', 'ory-verify.txt'), 'ory-verify=test');

        const srv = await createDistServer(tmp, '/Archon-Descent/');
        try {
            const origin = new URL(srv.url).origin;

            const bare = await fetch(`${origin}/Archon-Descent`, { redirect: 'manual' });
            assert.equal(bare.status, 301);
            assert.equal(bare.headers.get('location'), '/Archon-Descent/');

            const idx = await fetch(srv.url);
            assert.equal(idx.status, 200);
            assert.match(await idx.text(), /<title>OK<\/title>/);

            const ory = await fetch(`${srv.url}.well-known/ory-verify.txt?_cb=42`);
            assert.equal(ory.status, 200);
            assert.equal(await ory.text(), 'ory-verify=test');

            const outside = await fetch(`${origin}/index.html`);
            assert.equal(outside.status, 404);

            const traversal = await fetch(`${srv.url}%2e%2e/package.json`);
            assert.equal(traversal.status, 404);
        } finally {
            await srv.close();
        }
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
});
