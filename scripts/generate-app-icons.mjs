// Generates every app icon / splash asset from resources/icon/archon-crown.svg (transparent master).
// Usage: node scripts/generate-app-icons.mjs
// Requires system Chrome (same as the Playwright test scripts).
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = fs.readFileSync(path.join(root, 'resources/icon/archon-crown.svg'));
const src = 'data:image/svg+xml;base64,' + svg.toString('base64');
const res = path.join(root, 'android/app/src/main/res');
const BG = 'radial-gradient(circle at 50% 45%, #1f1a0a 0%, #0d0c10 55%, #050507 100%)';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();

// w,h = output px; scale = icon size as a fraction of min(w,h); bg = CSS background or null (transparent)
async function render(out, w, h, scale, bg = null) {
    const size = Math.round(Math.min(w, h) * scale);
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<html><body style="margin:0;width:${w}px;height:${h}px;display:grid;place-items:center;background:${bg || 'transparent'}">
        <img src="${src}" style="width:${size}px;height:${size}px;display:block"></body></html>`);
    await page.waitForFunction(() => document.images[0].complete);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out, omitBackground: !bg });
    console.log('wrote', path.relative(root, out), `${w}x${h}`);
}

// Transparent masters
await render(path.join(root, 'resources/icon/archon-crown-1024.png'), 1024, 1024, 1);
await render(path.join(root, 'resources/icon/archon-crown-512.png'), 512, 512, 1);

// Android launcher icons
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(densities)) {
    const legacy = Math.round(48 * k), adaptive = Math.round(108 * k);
    await render(path.join(res, `mipmap-${d}/ic_launcher.png`), legacy, legacy, 0.96);
    await render(path.join(res, `mipmap-${d}/ic_launcher_round.png`), legacy, legacy, 0.96);
    // Adaptive foreground: keep the art inside the 66/108 safe zone so no launcher mask clips it.
    await render(path.join(res, `mipmap-${d}/ic_launcher_foreground.png`), adaptive, adaptive, 0.6);
}

// Splash screens (keep each existing file's dimensions)
for (const dir of fs.readdirSync(res).filter(d => d.startsWith('drawable'))) {
    const f = path.join(res, dir, 'splash.png');
    if (!fs.existsSync(f)) continue;
    const buf = fs.readFileSync(f);
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    await render(f, w, h, 0.42, BG);
}

// Web
await render(path.join(root, 'public/favicon.png'), 64, 64, 1);
await render(path.join(root, 'public/icon-512.png'), 512, 512, 1);
await render(path.join(root, 'public/apple-touch-icon.png'), 180, 180, 0.86, BG);

await browser.close();
