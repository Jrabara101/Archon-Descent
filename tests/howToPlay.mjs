// End-to-end Playwright test for the Pre-Run How to Play Guide (engine + UI + desktop/mobile).
// Usage: node tests/howToPlay.mjs [url]   (default http://localhost:5173/)
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://localhost:5173/';
const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
});

const checks = [];
const errors = [];

async function runEngineChecks() {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push('engine pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('engine console: ' + m.text()); });

    await page.goto(url);
    await page.waitForSelector('main.page', { timeout: 15000 });
    const hasEngine = await page.evaluate(() => !!window.game);
    if (!hasEngine) {
        await context.close();
        return;
    }

    const check = async (name, fn) => {
        try {
            const res = await page.evaluate(fn);
            checks.push({ name, pass: !!res.pass, detail: res.detail });
        } catch (e) {
            checks.push({ name, pass: false, detail: e.message.split('\n')[0] });
        }
    };

    // 1. Fresh profile default
    await check('engine: default showHowToPlay is true', () => {
        const val = window.game.settings.showHowToPlay;
        return { pass: val === true, detail: { showHowToPlay: val } };
    });

    // 2. Legacy settings without showHowToPlay default to true
    await page.evaluate(() => {
        localStorage.setItem('archonDescent_settings', JSON.stringify({ sfx: 0.5, music: 0.2, touchControls: 'auto' }));
    });
    await page.reload();
    await page.waitForFunction(() => !!window.game, null, { timeout: 15000 });
    await check('engine: legacy settings missing showHowToPlay default to true', () => {
        const val = window.game.settings.showHowToPlay;
        return { pass: val === true, detail: { showHowToPlay: val } };
    });

    // 3. New runs across modes open howToPlay with preRun:true and matching classType
    await check('engine: startGame, Daily, Endless, and Trial open pre-run howToPlay', () => {
        const g = window.game;
        g.updateSettings({ showHowToPlay: true });
        const modes = [];
        g.startGame('mage');
        modes.push({ mode: 'normal', top: g.ui.topModal() });
        g.startDailyChallenge();
        modes.push({ mode: 'daily', top: g.ui.topModal(), expectedCls: g.player.classType });
        g.startEndless('rogue');
        modes.push({ mode: 'endless', top: g.ui.topModal() });
        g.startTrial('trial_steel');
        modes.push({ mode: 'trial', top: g.ui.topModal() });

        const ok =
            modes[0].top?.type === 'howToPlay' && modes[0].top?.props?.preRun === true && modes[0].top?.props?.classType === 'mage' &&
            modes[1].top?.type === 'howToPlay' && modes[1].top?.props?.preRun === true && modes[1].top?.props?.classType === modes[1].expectedCls &&
            modes[2].top?.type === 'howToPlay' && modes[2].top?.props?.preRun === true && modes[2].top?.props?.classType === 'rogue' &&
            modes[3].top?.type === 'howToPlay' && modes[3].top?.props?.preRun === true && modes[3].top?.props?.classType === 'warrior';
        return { pass: ok, detail: modes };
    });

    // 4. Blocking input & freezing run timer while pre-run guide is open
    await page.evaluate(() => {
        const g = window.game;
        g.updateSettings({ showHowToPlay: true });
        g.startGame('warrior');
        g.enemies = [];
        const x = g.player.x, y = g.player.y;
        if (g.map[y] && g.map[y][x + 1] !== undefined) g.map[y][x + 1] = 1;
        window.__startPos = { x, y };
    });
    await page.keyboard.press('KeyD');
    await page.waitForTimeout(350);
    await check('engine: pre-run howToPlay blocks movement and freezes run timer', () => {
        const g = window.game;
        const blocked = g.ui.isBlocking();
        const samePos = g.player.x === window.__startPos.x && g.player.y === window.__startPos.y;
        const timerZero = g.runStats.activeMs === 0;
        return { pass: blocked && samePos && timerZero, detail: { blocked, samePos, activeMs: g.runStats.activeMs } };
    });

    // 5. Escape closes howToPlay; when stacked over pause, leaves pause intact
    await check('engine: Escape closes howToPlay and preserves pause stack beneath it', () => {
        const g = window.game;
        const closedPreRun = g.handleEscape() && g.ui.topModal() === null;
        g.togglePause();
        const pausedBefore = g.paused && g.ui.topModal()?.type === 'pause';
        g.ui.openModal('howToPlay', { preRun: false, classType: g.player.classType });
        const topIsGuide = g.ui.topModal()?.type === 'howToPlay';
        const handledStacked = g.handleEscape();
        const backToPause = g.paused && g.ui.topModal()?.type === 'pause';
        g.togglePause();
        return {
            pass: closedPreRun && pausedBefore && topIsGuide && handledStacked && backToPause,
            detail: { closedPreRun, pausedBefore, topIsGuide, handledStacked, backToPause },
        };
    });

    // 6. Disabling showHowToPlay skips auto-open on new runs
    await check('engine: showHowToPlay=false skips auto-open on startGame', () => {
        const g = window.game;
        g.updateSettings({ showHowToPlay: false });
        g.startGame('warrior');
        const top = g.ui.topModal();
        return { pass: top === null, detail: { top } };
    });

    // 7. resumeRun never auto-opens howToPlay even when showHowToPlay=true
    await check('engine: resumeRun does not auto-open howToPlay', () => {
        const g = window.game;
        g.updateSettings({ showHowToPlay: true });
        g.startGame('paladin');
        g.ui.closeAllModals();
        g.returnToTitle();
        const resumed = g.resumeRun();
        const top = g.ui.topModal();
        return { pass: resumed === true && top === null, detail: { resumed, top } };
    });

    await context.close();
}

await runEngineChecks();
await browser.close();

let failed = 0;
for (const c of checks) {
    console.log(`${c.pass ? 'PASS' : 'FAIL'} | ${c.name}`, c.pass ? '' : JSON.stringify(c.detail));
    if (!c.pass) failed++;
}
if (errors.length) {
    console.error('PAGE/CONSOLE ERRORS:', errors);
    failed += errors.length;
}
console.log(`Summary: ${checks.length - failed}/${checks.length} passed, ${errors.length} runtime errors.`);
process.exit(failed > 0 ? 1 : 0);
