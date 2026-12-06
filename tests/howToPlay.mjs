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

const record = (name, pass, detail = '') => checks.push({ name, pass: !!pass, detail });

async function dismissWhatsNew(page) {
    const gotIt = page.getByRole('button', { name: 'Got it' });
    if (await gotIt.isVisible().catch(() => false)) {
        await gotIt.click();
        await page.waitForTimeout(150);
    }
}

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
            record(name, res.pass, res.detail);
        } catch (e) {
            record(name, false, e.message.split('\n')[0]);
        }
    };

    await check('engine: default showHowToPlay is true', () => {
        const val = window.game.settings.showHowToPlay;
        return { pass: val === true, detail: { showHowToPlay: val } };
    });

    await page.evaluate(() => {
        localStorage.setItem('archonDescent_settings', JSON.stringify({ sfx: 0.5, music: 0.2, touchControls: 'auto' }));
    });
    await page.reload();
    await page.waitForFunction(() => !!window.game, null, { timeout: 15000 });
    await check('engine: legacy settings missing showHowToPlay default to true', () => {
        const val = window.game.settings.showHowToPlay;
        return { pass: val === true, detail: { showHowToPlay: val } };
    });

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

    await check('engine: Escape closes howToPlay and preserves pause stack beneath it; P/togglePause is ignored while buried', () => {
        const g = window.game;
        const closedPreRun = g.handleEscape() && g.ui.topModal() === null;
        g.togglePause();
        const pausedBefore = g.paused && g.ui.topModal()?.type === 'pause';
        g.ui.openModal('howToPlay', { preRun: false, classType: g.player.classType });
        const topIsGuide = g.ui.topModal()?.type === 'howToPlay';
        g.togglePause(); // P / Gamepad Start while howToPlay sits over pause must not strip pause underneath
        const stillPausedWithGuide = g.paused && g.ui.hasModal('pause') && g.ui.topModal()?.type === 'howToPlay';
        const handledStacked = g.handleEscape();
        const backToPause = g.paused && g.ui.topModal()?.type === 'pause';
        g.togglePause();
        return {
            pass: closedPreRun && pausedBefore && topIsGuide && stillPausedWithGuide && handledStacked && backToPause,
            detail: { closedPreRun, pausedBefore, topIsGuide, stillPausedWithGuide, handledStacked, backToPause },
        };
    });

    // Endless Wave-1 toast must wait until pre-run howToPlay closes
    await page.evaluate(() => {
        const g = window.game;
        g.updateSettings({ showHowToPlay: true });
        g.startEndless('warrior');
    });
    await page.waitForTimeout(150);
    const endlessToastsOpen = await page.locator('.toast').filter({ hasText: /Endless Arena/i }).count();
    await page.evaluate(() => window.game.closeHowToPlay());
    await page.waitForTimeout(150);
    const endlessToastsAfter = await page.locator('.toast').filter({ hasText: /Endless Arena/i }).count();
    record(
        'engine: Endless Wave-1 toast is deferred until pre-run howToPlay closes',
        endlessToastsOpen === 0 && endlessToastsAfter >= 1,
        { endlessToastsOpen, endlessToastsAfter },
    );

    await check('engine: showHowToPlay=false skips auto-open on startGame', () => {
        const g = window.game;
        g.updateSettings({ showHowToPlay: false });
        g.startGame('warrior');
        const top = g.ui.topModal();
        return { pass: top === null, detail: { top } };
    });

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

async function runDesktopUIChecks() {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push('desktop pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('desktop console: ' + m.text()); });

    await page.goto(url);
    await page.waitForSelector('main.page', { timeout: 15000 });
    await dismissWhatsNew(page);

    try {
        // 1. Pre-run UI flow (Desktop): Title -> Class Select (pick Mage) -> Begin descent
        await page.getByRole('button', { name: /Begin the descent/i }).click();
        await page.getByRole('radio', { name: /Mage/i }).click();
        await page.getByRole('button', { name: /Begin descent/i }).click();
        await page.locator('.loadout-step [data-begin]').click(); // Phase 3 loadout step

        const dialog = page.locator('.guide-modal');
        await dialog.waitFor({ state: 'visible', timeout: 5000 });
        await page.waitForTimeout(250);

        const toastsWhileOpen = await page.locator('.toast').count();
        const pcPressed = await dialog.getByRole('button', { name: /PC \/ Web/i }).getAttribute('aria-pressed');
        const hasFireball = await dialog.getByText('Fireball').isVisible();
        const checkbox = dialog.getByRole('checkbox', { name: /Never show this again/i });
        const unchecked = !(await checkbox.isChecked());
        const beginBtn = dialog.getByRole('button', { name: /Begin descent/i });
        const beginVisible = await beginBtn.isVisible();
        record(
            'ui-desktop: pre-run modal opens without overlapping story toast, defaults PC/Web, spotlights Mage skills',
            toastsWhileOpen === 0 && pcPressed === 'true' && hasFireball && unchecked && beginVisible,
            { toastsWhileOpen, pcPressed, hasFireball, unchecked, beginVisible },
        );

        // 2. Switch PC <-> Android, switch class pills, verify Paladin/Necromancer SVG styles, inspect all 4 tabs
        await dialog.getByRole('button', { name: /Android \/ Touch/i }).click();
        const hasDpad = await dialog.getByText(/8-Way Pad/i).isVisible();
        await dialog.getByRole('button', { name: 'Paladin' }).click();
        const paladinSvg = await page.evaluate(() => {
            const halo = document.querySelector('.guide-modal .fx-halo');
            if (!halo) return null;
            const cs = getComputedStyle(halo);
            return { fill: cs.fill, stroke: cs.stroke };
        });
        await dialog.getByRole('button', { name: 'Necromancer' }).click();
        const necroSvg = await page.evaluate(() => {
            const eye = document.querySelector('.guide-modal .fx-eye');
            const siphon = document.querySelector('.guide-modal .fx-siphon');
            if (!eye || !siphon) return null;
            const ecs = getComputedStyle(eye);
            const scs = getComputedStyle(siphon);
            return { eyeFill: ecs.fill, siphonFill: scs.fill, siphonStroke: scs.stroke };
        });
        const svgStylesOk =
            paladinSvg && paladinSvg.fill === 'none' && paladinSvg.stroke !== 'none' &&
            necroSvg && necroSvg.eyeFill === 'rgb(248, 113, 113)' && necroSvg.siphonFill === 'none' && necroSvg.siphonStroke === 'rgb(255, 255, 255)';
        record(
            'ui-desktop: Paladin halo and Necromancer eye/siphon SVG icons paint properly outside HUD belt',
            svgStylesOk,
            { paladinSvg, necroSvg },
        );

        await dialog.getByRole('button', { name: 'Ranger' }).click();
        const hasPiercing = await dialog.getByText('Piercing Shot').isVisible();
        const hasRain = await dialog.getByText('Rain of Arrows').isVisible();
        const kitText = await dialog.evaluate(el => el.textContent);
        const rangerPassive = await page.evaluate(async () => { const m = await import('/src/game/skillData.js'); return m.SKILL_DB[m.starterKit('ranger').passive].name; });
        record('ui-desktop: skills page shows the basic attack, the starter passive and the Archon Hub note (spec 5.13)',
            kitText.includes('Longbow — range 4, full ATK; 70% when adjacent') && kitText.includes(rangerPassive) && kitText.includes('bought with souls in the Archon Hub'),
            { rangerPassive });

        await dialog.getByRole('tab', { name: 'Enemies' }).click();
        const hasSneak = await dialog.getByText(/Sneak Attacks/i).isVisible();
        await dialog.getByRole('tab', { name: 'Inventory' }).click();
        const hasCleave = await dialog.getByText(/Cleave/i).isVisible();
        await dialog.getByRole('tab', { name: 'How to Win' }).click();
        const hasPrime = await dialog.getByText(/Void Archon Prime/i).first().isVisible();
        record(
            'ui-desktop: Android switcher, class skill switcher, and all 4 tabs render expected content',
            hasDpad && hasPiercing && hasRain && hasSneak && hasCleave && hasPrime,
            { hasDpad, hasPiercing, hasRain, hasSneak, hasCleave, hasPrime },
        );

        // 3. Review Focus #1: Tick "Never show this again" and dismiss via Escape -> persists across reload
        await checkbox.check();
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        const closedAfterEsc = !(await dialog.isVisible().catch(() => false));
        const storyToastAfterClose = await page.locator('.toast').count();
        const savedAfterEsc = await page.evaluate(() => JSON.parse(localStorage.getItem('archonDescent_settings') || '{}').showHowToPlay);

        await page.reload();
        await page.waitForSelector('main.page', { timeout: 15000 });
        await dismissWhatsNew(page);
        await page.getByRole('button', { name: /New descent|Begin the descent/i }).click();
        await page.getByRole('button', { name: /Begin descent/i }).click();
        await page.locator('.loadout-step [data-begin]').click(); // Phase 3 loadout step
        await page.waitForTimeout(300);
        const skippedOnNewRun = !(await dialog.isVisible().catch(() => false));
        record(
            'ui-desktop: checkbox + Escape persists showHowToPlay=false, fires deferred story toast, and skips next run',
            closedAfterEsc && storyToastAfterClose >= 1 && savedAfterEsc === false && skippedOnNewRun,
            { closedAfterEsc, storyToastAfterClose, savedAfterEsc, skippedOnNewRun },
        );

        // 4. Review Focus #2: Pause -> How to play -> Escape returns to Pause (still paused)
        await page.keyboard.press('Escape');
        await page.getByRole('heading', { name: 'Paused' }).waitFor({ state: 'visible', timeout: 4000 });
        await page.getByRole('button', { name: /How to play/i }).click();
        await dialog.waitFor({ state: 'visible', timeout: 4000 });
        const closeLabelInPause = await dialog.getByRole('button', { name: 'Close' }).isVisible();
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        const guideGone = !(await dialog.isVisible().catch(() => false));
        const pauseStillOpen = await page.getByRole('heading', { name: 'Paused' }).isVisible();
        record(
            'ui-desktop: Pause -> How to play -> Escape pops back to Paused menu',
            closeLabelInPause && guideGone && pauseStillOpen,
            { closeLabelInPause, guideGone, pauseStillOpen },
        );

        // Return to title, verify Title footer How to play + Settings toggle re-enables pre-run
        await page.getByRole('button', { name: /Save and quit to title|Quit to title/i }).click();
        await page.waitForSelector('.title-page', { timeout: 5000 });
        await page.getByRole('button', { name: /How to play/i }).click();
        await dialog.waitFor({ state: 'visible', timeout: 4000 });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(200);
        const titleGuideClosed = !(await dialog.isVisible().catch(() => false));
        record('ui-desktop: Title footer How to play opens and closes on Escape', titleGuideClosed, { titleGuideClosed });

        await page.getByRole('button', { name: /Settings/i }).click();
        const guideSwitch = page.locator('#set-guide');
        await guideSwitch.waitFor({ state: 'visible', timeout: 4000 });
        const wasOff = !(await guideSwitch.isChecked());
        await guideSwitch.click();
        const isNowOn = await guideSwitch.isChecked();
        await page.getByRole('button', { name: /Back/i }).click();
        await page.getByRole('button', { name: /New descent|Begin the descent/i }).click();
        await page.getByRole('button', { name: /Begin descent/i }).click();
        await page.locator('.loadout-step [data-begin]').click(); // Phase 3 loadout step
        await dialog.waitFor({ state: 'visible', timeout: 4000 });
        const reEnabledOpens = await dialog.isVisible();
        record(
            'ui-desktop: Settings Pre-run guide switch reflects false and re-enables pre-run modal',
            wasOff && isNowOn && reEnabledOpens,
            { wasOff, isNowOn, reEnabledOpens },
        );
    } catch (e) {
        record('ui-desktop: suite aborted early', false, e.message.split('\n')[0]);
    } finally {
        await context.close();
    }
}

async function runMobileViewportChecks(label, viewport) {
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`${label} pageerror: ` + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${label} console: ` + m.text()); });

    await page.goto(url);
    await page.waitForSelector('main.page', { timeout: 15000 });
    await dismissWhatsNew(page);

    try {
        await page.getByRole('button', { name: /Begin the descent/i }).click();
        await page.getByRole('button', { name: /Begin descent/i }).click();
        await page.locator('.loadout-step [data-begin]').click(); // Phase 3 loadout step
        const dialog = page.locator('.guide-modal');
        await dialog.waitFor({ state: 'visible', timeout: 5000 });
        await page.waitForTimeout(280); // let 220ms modal-in transform animation settle

        const androidPressed = await dialog.getByRole('button', { name: /Android \/ Touch/i }).getAttribute('aria-pressed');
        const layout = await page.evaluate(() => {
            const modal = document.querySelector('.guide-modal');
            const body = modal?.querySelector('.modal__body');
            const checkLabel = modal?.querySelector('.guide__check');
            const primaryBtn = modal?.querySelector('.modal__actions .btn--primary');
            const tab = modal?.querySelector('.tab');
            const tabs = [...(modal?.querySelectorAll('.guide__tabs .tab') || [])];
            const platBtn = modal?.querySelector('.guide__plat-btn');
            const clsBtn = modal?.querySelector('.guide__cls-btn');
            const mRect = modal?.getBoundingClientRect();
            const cRect = checkLabel?.getBoundingClientRect();
            const bRect = primaryBtn?.getBoundingClientRect();
            const tRect = tab?.getBoundingClientRect();
            const pRect = platBtn?.getBoundingClientRect();
            const clRect = clsBtn?.getBoundingClientRect();
            const allTabsVisible = tabs.length === 4 && mRect && tabs.every(el => {
                const r = el.getBoundingClientRect();
                return r.left >= mRect.left - 1 && r.right <= mRect.right + 1;
            });
            return {
                vw: window.innerWidth,
                vh: window.innerHeight,
                noHorizOverflow: modal ? modal.scrollWidth <= modal.clientWidth + 2 : false,
                modalFitsH: mRect ? mRect.bottom <= window.innerHeight + 1 && mRect.top >= -1 : false,
                checkVisible: cRect ? cRect.bottom <= window.innerHeight + 1 && cRect.height >= 44 : false,
                btnVisible: bRect ? bRect.bottom <= window.innerHeight + 1 && bRect.height >= 44 : false,
                tabTouchTarget: tRect ? tRect.height >= 44 : false,
                platTouchTarget: pRect ? pRect.height >= 44 : false,
                clsTouchTarget: clRect ? clRect.height >= 44 : false,
                allTabsVisible,
                heights: { check: cRect?.height, btn: bRect?.height, tab: tRect?.height, plat: pRect?.height, cls: clRect?.height },
                bodyHasScrollContainer: body ? getComputedStyle(body).overflowY === 'auto' : false,
            };
        });
        record(
            `ui-${label}: auto-selects Android/Touch, all 4 tabs visible, pinned footer & >=44px touch targets`,
            androidPressed === 'true' && layout.noHorizOverflow && layout.modalFitsH && layout.checkVisible && layout.btnVisible && layout.tabTouchTarget && layout.platTouchTarget && layout.clsTouchTarget && layout.allTabsVisible && layout.bodyHasScrollContainer,
            { androidPressed, layout },
        );
    } catch (e) {
        record(`ui-${label}: mobile check failed`, false, e.message.split('\n')[0]);
    } finally {
        await context.close();
    }
}

await runEngineChecks();
await runDesktopUIChecks();
await runMobileViewportChecks('android-portrait', { width: 390, height: 844 });
await runMobileViewportChecks('android-landscape', { width: 667, height: 375 });
await runMobileViewportChecks('android-wide-landscape', { width: 844, height: 390 });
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
