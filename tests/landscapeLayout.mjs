// Playwright layout regression tests for mobile landscape (Welcome screen, Dungeon HUD, Class Select)
// plus desktop and portrait non-regression checks.
// Usage: node tests/landscapeLayout.mjs [url]   (default http://localhost:5173/)
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://localhost:5173/';
const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
});

const checks = [];
const errors = [];
const record = (name, pass, detail = '') => checks.push({ name, pass: !!pass, detail });

async function dismissWhatsNew(page) {
    const gotIt = page.getByRole('button', { name: 'Got it' });
    if (await gotIt.isVisible().catch(() => false)) {
        await gotIt.click();
        await page.waitForTimeout(150);
    }
}

async function dismissHowToPlay(page) {
    const begin = page.getByRole('button', { name: 'Begin descent' });
    if (await begin.isVisible().catch(() => false)) {
        await begin.click();
        await page.waitForTimeout(150);
    }
}

async function testLandscapeViewport(label, width, height) {
    const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`${label} pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${label} console: ${m.text()}`); });

    // Force touchControls='on' and seed a saved run by starting & returning to title so the worst-case
    // Welcome menu (with Continue + New descent + Daily challenge + 4-button row) is tested too.
    await page.goto(url);
    await page.waitForSelector('main.page.title-page', { timeout: 15000 });
    await dismissWhatsNew(page);

    // First check Welcome screen (fresh profile)
    const freshWelcome = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = sel => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
        };
        const overlaps = (a, b) => a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const wordmark = rect('.wordmark');
        const tag = rect('.title-page__tag');
        const menu = rect('.menu');
        const foot = rect('.title-page__foot');
        const buttons = [...document.querySelectorAll('.menu button, .title-page__foot button')].map(b => {
            const r = b.getBoundingClientRect();
            return { text: b.textContent.trim(), left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        });
        const smalls = [...document.querySelectorAll('.menu__row button')].map(b => b.getBoundingClientRect());
        const singleRowSmalls = smalls.length === 4 && smalls.every(r => Math.abs(r.top - smalls[0].top) < 8);
        const allInViewport = buttons.every(b => b.left >= 0 && b.top >= 0 && b.right <= vw + 1 && b.bottom <= vh + 1);
        const twoColumn = wordmark && menu && menu.left >= wordmark.right - 4 && menu.right > vw * 0.8;
        const noScroll = document.documentElement.scrollHeight <= vh + 1 && document.documentElement.scrollWidth <= vw + 1;
        const noColOverlap = !overlaps(wordmark, menu) && !overlaps(tag, menu) && !overlaps(foot, menu);
        return {
            pass: allInViewport && twoColumn && noScroll && noColOverlap && singleRowSmalls,
            detail: { vw, vh, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, allInViewport, twoColumn, noScroll, noColOverlap, singleRowSmalls, wordmark, menu, foot }
        };
    });
    record(`${label}: fresh Welcome fits full width & height in 2 columns`, freshWelcome.pass, freshWelcome.detail);

    // Navigate to Class Select and verify landscape responsiveness
    await page.getByRole('button', { name: /Begin the descent/i }).click();
    await page.waitForSelector('.class-page .slabs', { timeout: 10000 });
    await page.waitForTimeout(200);
    const classMetrics = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const slabs = document.querySelector('.slabs').getBoundingClientRect();
        const noHorizOverflow = document.documentElement.scrollWidth <= vw + 1;
        const compactSlabs = slabs.height <= vh * 0.55;
        return { pass: noHorizOverflow && compactSlabs, detail: { vw, vh, slabsHeight: Math.round(slabs.height), scrollW: document.documentElement.scrollWidth } };
    });
    record(`${label}: Class Select slabs fit comfortably in landscape`, classMetrics.pass, classMetrics.detail);

    // Start a run, dismiss How to Play, verify Dungeon HUD has zero overlaps
    await page.getByRole('button', { name: /Begin descent/i }).click();
    await page.locator('.loadout-step [data-begin]').click(); // Phase 3 loadout step
    await page.waitForSelector('.hud', { timeout: 10000 });
    await page.waitForTimeout(250);
    await dismissHowToPlay(page);
    await page.waitForTimeout(250);

    // Force touch controls on via localStorage/engine if needed (coarse pointer may not match headless Chromium without media emulation)
    const hasPad = await page.locator('.pad').isVisible().catch(() => false);
    if (!hasPad) {
        await page.evaluate(() => {
            if (window.game) {
                window.game.updateSettings({ touchControls: 'on' });
            } else {
                const s = JSON.parse(localStorage.getItem('archonDescent_settings') || '{}');
                s.touchControls = 'on';
                localStorage.setItem('archonDescent_settings', JSON.stringify(s));
            }
        });
        if (!await page.locator('.pad').isVisible().catch(() => false)) {
            // In production preview without window.game, go through Settings to enable touch controls
            await page.getByRole('button', { name: /Pause/i }).click();
            await page.getByRole('button', { name: /Save and quit to title/i }).click();
            await page.waitForSelector('.title-page', { timeout: 10000 });
            await page.getByRole('button', { name: /Settings/i }).click();
            await page.waitForSelector('#set-touch', { timeout: 10000 });
            await page.selectOption('#set-touch', 'on');
            await page.getByRole('button', { name: /Back/i }).click();
            await page.waitForSelector('.title-page', { timeout: 10000 });
            await page.getByRole('button', { name: /Continue/i }).click();
            await page.waitForSelector('.hud .pad', { timeout: 10000 });
        }
        await page.waitForTimeout(200);
    }

    // Check Dungeon HUD geometry (including with a status chip if engine available)
    const hudMetrics = await page.evaluate(() => {
        if (window.game && window.game.player) {
            window.game.player.hasteTurns = 5;
            window.game.player.keys = 1;
            window.game.emitHud();
        }
        return true;
    });
    await page.waitForTimeout(100);

    const hudCheck = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const rect = sel => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
        };
        const topWhere = rect('.topbar__where');
        const topActions = rect('.topbar__actions');
        const vitals = rect('.vitals');
        const pad = rect('.pad');
        const minimap = rect('.stage__minimap');
        const belt = rect('.belt');

        const padBtns = [...document.querySelectorAll('.pad__btn')].map(b => b.getBoundingClientRect());
        const beltBtns = [...document.querySelectorAll('.belt-slot')].map(b => b.getBoundingClientRect());
        const topBtns = [...document.querySelectorAll('.topbar .icon-btn')].map(b => b.getBoundingClientRect());

        const vitalsBelowTop = vitals && topWhere && vitals.top >= topWhere.bottom;
        const padBelowVitals = vitals && pad && pad.top >= vitals.bottom + 8;
        const minimapBelowTopActions = minimap && topActions && minimap.top >= topActions.bottom + 4;
        const beltBelowMinimap = belt && minimap && belt.top >= minimap.bottom + 8;
        const beltClearOfPad = belt && pad && belt.left >= pad.right + 16;
        const allInside = [vitals, pad, minimap, belt, topActions].every(r => r && r.left >= 0 && r.top >= 0 && r.right <= vw + 1 && r.bottom <= vh + 1);
        const touchSizesOk =
            padBtns.length === 9 && padBtns.every(r => r.width >= 44 && r.height >= 44) &&
            beltBtns.length === 7 && // passive, keys 1/4/6/5, two potions (Phase 3) beltBtns.every(r => r.width >= 44 && r.height >= 44) &&
            topBtns.length === 2 && topBtns.every(r => r.width >= 44 && r.height >= 44);

        return {
            pass: vitalsBelowTop && padBelowVitals && minimapBelowTopActions && beltBelowMinimap && beltClearOfPad && allInside && touchSizesOk,
            detail: {
                vw, vh,
                vitalsBelowTop, padBelowVitals, minimapBelowTopActions, beltBelowMinimap, beltClearOfPad, allInside, touchSizesOk,
                vitalsPadGap: pad && vitals ? pad.top - vitals.bottom : null,
                topMinimapGap: minimap && topActions ? minimap.top - topActions.bottom : null,
                minimapBeltGap: belt && minimap ? belt.top - minimap.bottom : null,
                topWhere, topActions, vitals, pad, minimap, belt
            }
        };
    });
    record(`${label}: Dungeon HUD has zero overlaps and >=44px touch targets`, hudCheck.pass, hudCheck.detail);

    // Return to Title (creating an autosave so Continue button is present!) and verify worst-case Welcome
    await page.getByRole('button', { name: /Pause/i }).click();
    await page.getByRole('button', { name: /Save and quit to title/i }).click();
    await page.waitForSelector('main.page.title-page', { timeout: 10000 });
    await page.waitForTimeout(200);

    const savedWelcome = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const continueBtn = [...document.querySelectorAll('.menu button')].find(b => /Continue/i.test(b.textContent));
        const buttons = [...document.querySelectorAll('.menu button, .title-page__foot button')].map(b => {
            const r = b.getBoundingClientRect();
            return { text: b.textContent.trim().slice(0, 24), left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) };
        });
        const allInViewport = buttons.every(b => b.left >= 0 && b.top >= 0 && b.right <= vw + 1 && b.bottom <= vh + 1);
        const noScroll = document.documentElement.scrollHeight <= vh + 1 && document.documentElement.scrollWidth <= vw + 1;
        return {
            pass: Boolean(continueBtn) && allInViewport && noScroll,
            detail: { hasContinue: Boolean(continueBtn), vw, vh, scrollH: document.documentElement.scrollHeight, allInViewport, noScroll, buttons }
        };
    });
    record(`${label}: Welcome with Continue button still fits completely inside viewport`, savedWelcome.pass, savedWelcome.detail);

    await context.close();
}

async function testDesktopNonRegression() {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`desktop pageerror: ${e.message}`));
    await page.goto(url);
    await page.waitForSelector('main.page.title-page', { timeout: 15000 });
    await dismissWhatsNew(page);

    const res = await page.evaluate(() => {
        const w = document.querySelector('.wordmark').getBoundingClientRect();
        const m = document.querySelector('.menu').getBoundingClientRect();
        const f = document.querySelector('.title-page__foot').getBoundingClientRect();
        return {
            pass: m.top >= w.bottom && f.bottom <= window.innerHeight + 1,
            detail: { wordmarkBottom: Math.round(w.bottom), menuTop: Math.round(m.top), footBottom: Math.round(f.bottom), vh: window.innerHeight }
        };
    });
    record('desktop-1280x800: Welcome keeps single-column stacked layout inside viewport', res.pass, res.detail);
    await context.close();
}

async function testPortraitNonRegression() {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`portrait pageerror: ${e.message}`));
    await page.goto(url);
    await page.waitForSelector('main.page.title-page', { timeout: 15000 });
    await dismissWhatsNew(page);

    await page.getByRole('button', { name: /Begin the descent/i }).click();
    await page.waitForSelector('.class-page', { timeout: 10000 });
    await page.getByRole('button', { name: /Begin descent/i }).click();
    await page.locator('.loadout-step [data-begin]').click(); // Phase 3 loadout step
    await page.waitForSelector('.hud', { timeout: 10000 });
    await dismissHowToPlay(page);
    await page.evaluate(() => { if (window.game) window.game.updateSettings({ touchControls: 'on' }); });
    await page.waitForTimeout(150);

    const res = await page.evaluate(() => {
        const vitals = document.querySelector('.vitals')?.getBoundingClientRect();
        const pad = document.querySelector('.pad')?.getBoundingClientRect();
        const pass = vitals && (!pad || pad.top >= vitals.bottom + 8);
        return { pass, detail: { vitalsBottom: vitals?.bottom, padTop: pad?.top } };
    });
    record('portrait-390x844: Dungeon HUD vitals and pad do not overlap', res.pass, res.detail);
    await context.close();
}

try {
    await testLandscapeViewport('landscape-800x360', 800, 360);
    await testLandscapeViewport('landscape-667x375', 667, 375);
    await testDesktopNonRegression();
    await testPortraitNonRegression();
} finally {
    await browser.close();
}

let failed = 0;
for (const c of checks) {
    console.log(`${c.pass ? 'PASS' : 'FAIL'} | ${c.name}`, c.pass ? '' : JSON.stringify(c.detail));
    if (!c.pass) failed++;
}
if (errors.length) {
    console.log('ERRORS:', errors);
    failed += errors.length;
}
console.log(`Summary: ${checks.length - failed}/${checks.length} passed, ${errors.length} runtime errors.`);
process.exit(failed ? 1 : 0);
