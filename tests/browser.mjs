// Cross-platform Chrome launcher for Playwright E2E and CI smoke tests.
// Uses CHROME_PATH if set, else auto-detects installed Chrome/Chromium on Linux, Windows, or macOS.
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const CANDIDATES = {
    linux: [
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
    ],
    win32: [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    ],
    darwin: [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ],
};

export function resolveChromePath({ env = process.env, platform = process.platform, exists = fs.existsSync } = {}) {
    const override = env && typeof env.CHROME_PATH === 'string' ? env.CHROME_PATH.trim() : '';
    if (override) return override;

    const list = [...(CANDIDATES[platform] || [])];
    if (platform === 'win32' && env && env.LOCALAPPDATA) {
        const base = String(env.LOCALAPPDATA).replace(/\\/g, '/').replace(/\/+$/, '');
        list.push(`${base}/Google/Chrome/Application/chrome.exe`);
    }
    return list.find(candidate => {
        try { return !!exists(candidate); } catch { return false; }
    });
}

export function buildLaunchOptions({
    env = process.env,
    platform = process.platform,
    exists = fs.existsSync,
    headless = true,
    args = [],
} = {}) {
    const opts = { headless };
    const executablePath = resolveChromePath({ env, platform, exists });
    if (executablePath) opts.executablePath = executablePath;

    const isCi = !!(env && env.CI && env.CI !== '0' && env.CI !== 'false');
    const mergedArgs = [...args];
    if (isCi) {
        for (const flag of ['--no-sandbox', '--disable-dev-shm-usage']) {
            if (!mergedArgs.includes(flag)) mergedArgs.push(flag);
        }
    }
    if (mergedArgs.length > 0) opts.args = mergedArgs;
    return opts;
}

export function launchBrowser(opts = {}) {
    return chromium.launch(buildLaunchOptions(opts));
}
