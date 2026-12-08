// E2E verification for Transparent Vitals HUD and Whole-Floor Dungeon Zoom.
// Usage: node tests/hudAndZoom.mjs [url]  (or via: node scripts/ci-smoke.mjs tests/hudAndZoom.mjs)
import { launchBrowser } from './browser.mjs';

const url = process.argv[2] || 'http://localhost:5173/';
const browser = await launchBrowser();
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${ok ? '' : ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
    if (!ok) failed++;
};

async function startRun(page, { companions = [], manualUlt = false, touch = 'off', reduceMotion = true, withBounty = false, withPack = false, withChips = false } = {}) {
    await page.goto(url);
    await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
    await page.evaluate(({ companions, manualUlt, touch, reduceMotion, withBounty, withPack, withChips }) => {
        const g = window.game;
        g.settings.showHowToPlay = false;
        g.settings.touchControls = touch;
        g.settings.manualCompanionUlt = manualUlt;
        g.settings.reduceMotion = reduceMotion;
        g.applySettings();
        for (const id of companions) {
            g.meta.companions[id] = { unlocked: true, tier: 1, bondXp: 0 };
        }
        g.meta.partySlots = Math.max(1, companions.length);
        g.meta.party = companions;
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        if (withBounty) g.activeBounty = { id: 'speed', kills: 0, turns: 0, failed: false };
        if (withPack) g.player.consumables = { bomb: 2, teleport_scroll: 1, revive_token: 1 };
        if (withChips) { g.player.hasteTurns = 5; g.player.keys = 1; }
        if (companions.length) {
            g.companions().forEach(c => { c.level = 6; c.gauge = 100; });
        }
        g.updateStatsUI();
    }, { companions, manualUlt, touch, reduceMotion, withBounty, withPack, withChips });
    await page.waitForSelector('.hud', { timeout: 10000 });
    await page.waitForTimeout(200);
}

try {
    // ---- 1. Desktop 1280x800: transparent vitals, click-through, zoom controls, wheel, keys, tap-to-walk ----
    const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await deskCtx.newPage();
    page.on('pageerror', e => errors.push('desktop pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('desktop console: ' + m.text()); });

    await startRun(page, { companions: ['wolf'], manualUlt: true, touch: 'off', reduceMotion: false, withBounty: true });

    const vitalsCheck = await page.evaluate(() => {
        const v = document.querySelector('.vitals');
        if (!v) return { ok: false, reason: 'missing .vitals' };
        const cs = getComputedStyle(v);
        const head = v.querySelector('.vitals__head');
        const hp = v.querySelector('.meter--hp');
        const mp = v.querySelector('.meter--mp');
        const xp = v.querySelector('.meter--xp');
        const ult = v.querySelector('.party__ult');
        const ultCs = ult ? getComputedStyle(ult) : null;
        const vr = v.getBoundingClientRect();
        const topWhere = document.querySelector('.topbar__where')?.getBoundingClientRect();
        const hitEl = document.elementFromPoint(vr.left + vr.width * 0.5, vr.top + 8);
        return {
            bg: cs.backgroundColor,
            borderTop: cs.borderTopWidth,
            borderLeft: cs.borderLeftWidth,
            backdrop: cs.backdropFilter,
            pointerEvents: cs.pointerEvents,
            hasHead: !!head,
            hasBars: !!(hp && mp && xp),
            ultPointer: ultCs ? ultCs.pointerEvents : null,
            hitClass: hitEl ? hitEl.className : null,
            belowTopWhere: !topWhere || vr.top >= topWhere.bottom - 0.5,
            vitalsHeight: Math.round(vr.height),
        };
    });
    check(
        'Desktop: .vitals is transparent, borderless, click-through, bars-only (no .vitals__head), below topbar, with clickable companion ult',
        vitalsCheck.bg === 'rgba(0, 0, 0, 0)' &&
            vitalsCheck.borderTop === '0px' &&
            vitalsCheck.borderLeft === '0px' &&
            (vitalsCheck.backdrop === 'none' || vitalsCheck.backdrop === '') &&
            vitalsCheck.pointerEvents === 'none' &&
            !vitalsCheck.hasHead &&
            vitalsCheck.hasBars &&
            vitalsCheck.belowTopWhere &&
            vitalsCheck.ultPointer === 'auto' &&
            String(vitalsCheck.hitClass).includes('stage__canvas'),
        vitalsCheck
    );

    // Clicking the companion ultimate inside click-through .vitals still fires it
    await page.evaluate(() => {
        window.__ultFired = 0;
        const g = window.game;
        const orig = g.fireCompanionUltimate.bind(g);
        g.fireCompanionUltimate = c => { const r = orig(c); if (r) window.__ultFired++; return r; };
    });
    await page.locator('.party__ult').click();
    await page.waitForTimeout(150);
    const ultAfter = await page.evaluate(() => window.__ultFired);
    check('Desktop: companion ultimate button inside click-through .vitals remains clickable', ultAfter === 1, { ultAfter });

    // Immediate zoom with default reduceMotion=false must snap camera immediately (no 0.15-lerp lag), even during hit-stop
    const defaultMotionSnap = await page.evaluate(() => {
        const g = window.game;
        g.settings.reduceMotion = false;
        g.applySettings();
        g.render(16);
        const minZ = g.getMinZoom();
        g.setZoom(minZ, { immediate: true });
        g.render(16);
        const centeredX = Math.abs(g.camX - (g.mapWidth - g.viewWidth) / 2) < 0.05;
        const centeredY = Math.abs(g.camY - (g.mapHeight - g.viewHeight) / 2) < 0.05;
        // Also verify snap works during hitStopTimer (render(0))
        g.hitStopTimer = 80;
        g.setZoom(1.6, { immediate: true });
        g.render(0);
        const expectedX = Math.max(0, Math.min(g.player.visualX - g.viewWidth / 2, g.mapWidth - g.viewWidth));
        const expectedY = Math.max(0, Math.min(g.player.visualY - g.viewHeight / 2, g.mapHeight - g.viewHeight));
        const hitStopSnapped = Math.abs(g.camX - expectedX) < 0.05 && Math.abs(g.camY - expectedY) < 0.05;
        g.hitStopTimer = 0;
        g.resetZoom({ immediate: true });
        g.render(16);
        return { centeredX, centeredY, hitStopSnapped, camX: g.camX, expectedX };
    });
    check('Desktop (reduceMotion=false): immediate zoom snaps camera on first frame and during hit-stop', defaultMotionSnap.centeredX && defaultMotionSnap.centeredY && defaultMotionSnap.hitStopSnapped, defaultMotionSnap);

    // Zoom controls existence & initial state
    const zoomInit = await page.evaluate(() => {
        const g = window.game;
        g.settings.reduceMotion = true;
        g.applySettings();
        const wrap = document.querySelector('.zoom-controls');
        const label = document.querySelector('.zoom-btn--reset')?.textContent?.trim();
        return {
            hasControls: !!wrap,
            zoom: g.zoom,
            targetZoom: g.targetZoom,
            label,
            hasApi: typeof g.setZoom === 'function' && typeof g.zoomBy === 'function' && typeof g.toggleFloorZoom === 'function' && typeof g.getMinZoom === 'function',
        };
    });
    check('Desktop: zoom controls mounted and engine starts at 100% (1.0)', zoomInit.hasControls && zoomInit.hasApi && zoomInit.zoom === 1 && zoomInit.label === '100%', zoomInit);

    // Zoom buttons: + increases, center toggle switches to full-floor fit & centers map
    await page.locator('.zoom-btn--in').click();
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const afterIn = await page.evaluate(() => ({
        zoom: window.game.zoom,
        label: document.querySelector('.zoom-btn--reset')?.textContent?.trim(),
        fxTransform: window.game.fxWorld ? window.game.fxWorld.getAttribute('transform') : '',
    }));
    check('Desktop: + zoom button increases zoom and scales SVG FX layer', afterIn.zoom > 1.05 && afterIn.fxTransform.includes(`scale(${afterIn.zoom})`), afterIn);

    await page.locator('.zoom-btn--reset').click();
    await page.waitForTimeout(100);
    const afterReset = await page.evaluate(() => window.game.zoom);
    await page.locator('.zoom-btn--reset').click();
    await page.waitForTimeout(100);
    const afterFit = await page.evaluate(() => {
        const g = window.game;
        g.render(16);
        const minZ = g.getMinZoom();
        const fitsWholeFloor = g.viewWidth >= g.mapWidth && g.viewHeight >= g.mapHeight;
        const centeredX = Math.abs(g.camX - (g.mapWidth - g.viewWidth) / 2) < 0.05;
        const centeredY = Math.abs(g.camY - (g.mapHeight - g.viewHeight) / 2) < 0.05;
        return { zoom: g.zoom, minZ, viewWidth: g.viewWidth, viewHeight: g.viewHeight, camX: g.camX, camY: g.camY, fitsWholeFloor, centeredX, centeredY };
    });
    check('Desktop: reset button snaps to 100% then toggles full-floor fit with centered dungeon', Math.abs(afterReset - 1) < 0.01 && Math.abs(afterFit.zoom - afterFit.minZ) < 0.01 && afterFit.fitsWholeFloor && afterFit.centeredX && afterFit.centeredY, { afterReset, afterFit });

    // Starting a new run resets zoom back to 1.0
    const crossRunReset = await page.evaluate(() => {
        const g = window.game;
        g.setZoom(1.8, { immediate: true });
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        const afterNewRun = { zoom: g.zoom, targetZoom: g.targetZoom };
        g.setZoom(0.5, { immediate: true });
        g.returnToTitle();
        const afterTitle = { zoom: g.zoom, targetZoom: g.targetZoom };
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        return { afterNewRun, afterTitle };
    });
    check('Desktop: starting a new run or returning to title resets zoom to 1.0', crossRunReset.afterNewRun.zoom === 1 && crossRunReset.afterNewRun.targetZoom === 1 && crossRunReset.afterTitle.zoom === 1 && crossRunReset.afterTitle.targetZoom === 1, crossRunReset);

    // Keyboard shortcuts (+ / - / 0) and wheel zoom
    await page.keyboard.press('0');
    await page.waitForTimeout(80);
    const key0 = await page.evaluate(() => window.game.zoom);
    await page.keyboard.press('=');
    await page.waitForTimeout(80);
    const keyPlus = await page.evaluate(() => window.game.zoom);
    await page.keyboard.press('-');
    await page.waitForTimeout(80);
    const keyMinus = await page.evaluate(() => window.game.zoom);
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(80);
    const afterWheelUp = await page.evaluate(() => window.game.zoom);
    check('Desktop: keyboard (=/-/0) and mouse wheel zoom the floor', Math.abs(key0 - 1) < 0.01 && keyPlus > 1.1 && Math.abs(keyMinus - 1) < 0.05 && afterWheelUp > 1.05, { key0, keyPlus, keyMinus, afterWheelUp });

    // Tap/click-to-walk accuracy while zoomed (WITHOUT manually nulling camX/camY, and with reduceMotion=false)
    const tapAccuracy = await page.evaluate(() => {
        const g = window.game;
        g.settings.reduceMotion = false;
        g.applySettings();
        g.enemies = [];
        g.allies = [];
        const results = [];
        for (const z of [1.5, 0.5]) {
            g.setZoom(z, { immediate: true });
            g.render(16);
            const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            let target = null;
            for (const [dx, dy] of dirs) {
                const tx = g.player.x + dx, ty = g.player.y + dy;
                if (g.map[ty] && g.map[ty][tx] === 1 && g.fog[ty][tx] > 0) { target = { x: tx, y: ty }; break; }
            }
            if (!target) { results.push({ z, ok: false, reason: 'no adjacent floor' }); continue; }
            const rect = g.canvas.getBoundingClientRect();
            const px = ((target.x + 0.5) - g.camX) * g.tileSize * g.zoom;
            const py = ((target.y + 0.5) - g.camY) * g.tileSize * g.zoom;
            const clientX = rect.left + px * (rect.width / g.canvas.width);
            const clientY = rect.top + py * (rect.height / g.canvas.height);
            g.canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX, clientY }));
            results.push({ z, ok: g.player.x === target.x && g.player.y === target.y, expected: target, actual: { x: g.player.x, y: g.player.y } });
        }
        return results;
    });
    check('Desktop (reduceMotion=false): clicking adjacent tile moves accurately at 1.5x and 0.5x zoom', tapAccuracy.every(r => r.ok), tapAccuracy);

    // Resize while at minZoom re-clamps zoom cleanly AND keeps lightCanvas in destination-out (no 95% black flash)
    const resizeClamp = await page.evaluate(() => {
        const g = window.game;
        g.setZoom(g.getMinZoom(), { immediate: true });
        return { beforeZoom: g.zoom, beforeMin: g.getMinZoom() };
    });
    await page.setViewportSize({ width: 1800, height: 1100 });
    await page.waitForTimeout(150);
    const afterResize = await page.evaluate(() => {
        const g = window.game;
        g.resizeCanvas(); // inspect composite state immediately after resize before next render()
        const minZ = g.getMinZoom();
        const lctx = g.lightCanvas.getContext('2d');
        return {
            zoom: g.zoom,
            targetZoom: g.targetZoom,
            minZ,
            withinBounds: g.zoom >= minZ - 1e-6 && g.targetZoom >= minZ - 1e-6,
            lightComposite: lctx.globalCompositeOperation,
        };
    });
    check('Desktop: window resize re-clamps zoom to updated minZoom and keeps lighting composite clean', afterResize.withinBounds && afterResize.minZ > resizeClamp.beforeMin && afterResize.lightComposite === 'destination-out', { resizeClamp, afterResize });

    // Screen-space particles render without error under non-1x zoom
    const screenFxOk = await page.evaluate(() => {
        const g = window.game;
        g.setZoom(0.5, { immediate: true });
        g.particles.push({ x: 0, y: 0, life: 1, decay: 0.05, color: '#fffbeb', type: 'screenflash', screenSpace: true });
        try { g.render(16); return 'ok'; } catch (e) { return String(e); }
    });
    check('Desktop: screen-space particles and lighting render cleanly while zoomed out', screenFxOk === 'ok', screenFxOk);

    await deskCtx.close();

    // ---- 2. Mobile Portrait 360x740: pinch-to-zoom, cross-element touch isolation, partial touchcancel, modal mid-pinch, bounty + 5 companions + pack strip ----
    const mobCtx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
    const mobPage = await mobCtx.newPage();
    mobPage.on('pageerror', e => errors.push('mobile portrait pageerror: ' + e.message));
    mobPage.on('console', m => { if (m.type() === 'error') errors.push('mobile portrait console: ' + m.text()); });

    await startRun(mobPage, { companions: ['wolf', 'drake', 'golem', 'wisp', 'nyx'], manualUlt: true, touch: 'on', reduceMotion: false, withBounty: true, withPack: true, withChips: true });

    const pinchAndTouchSafety = await mobPage.evaluate(() => {
        const g = window.game;
        g.enemies = [];
        g.allies = [];
        const canvas = g.canvas;
        const padBtn = document.querySelector('.pad__up') || document.body;
        const mkTouch = (id, target, x, y) => new Touch({ identifier: id, target, clientX: x, clientY: y, pageX: x, pageY: y });

        // (a) Two-finger pinch on canvas zooms without triggering tap-to-walk on sequential release
        const startPos = { x: g.player.x, y: g.player.y };
        g.setZoom(1, { immediate: true });
        g.render(16);
        const t1a = mkTouch(1, canvas, 140, 350);
        const t2a = mkTouch(2, canvas, 220, 350);
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t1a, t2a], targetTouches: [t1a, t2a], changedTouches: [t1a, t2a] }));
        const t1b = mkTouch(1, canvas, 100, 350);
        const t2b = mkTouch(2, canvas, 260, 350);
        canvas.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t1b, t2b], targetTouches: [t1b, t2b], changedTouches: [t1b, t2b] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [t1b], targetTouches: [t1b], changedTouches: [t2b] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t1b] }));
        canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 100, clientY: 350 }));
        const pinchZoomed = g.zoom >= 1.9 && g.player.x === startPos.x && g.player.y === startPos.y && g.player.path.length === 0;

        // (b) Partial touchcancel during pinch: cancelling 1 of 2 fingers still suppresses walk when remaining finger lifts
        g.setZoom(1, { immediate: true });
        g.render(16);
        const c1 = mkTouch(11, canvas, 140, 350);
        const c2 = mkTouch(12, canvas, 220, 350);
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [c1, c2], targetTouches: [c1, c2], changedTouches: [c1, c2] }));
        canvas.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true, touches: [c1], targetTouches: [c1], changedTouches: [c2] }));
        // Remaining finger lifts over an adjacent walkable tile
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        let adj = null;
        for (const [dx, dy] of dirs) {
            const tx = g.player.x + dx, ty = g.player.y + dy;
            if (g.map[ty] && g.map[ty][tx] === 1 && g.fog[ty][tx] > 0) { adj = { x: tx, y: ty }; break; }
        }
        const rect = canvas.getBoundingClientRect();
        const adjClientX = adj ? rect.left + (((adj.x + 0.5) - g.camX) * g.tileSize * g.zoom) * (rect.width / canvas.width) : 180;
        const adjClientY = adj ? rect.top + (((adj.y + 0.5) - g.camY) * g.tileSize * g.zoom) * (rect.height / canvas.height) : 350;
        const c1Lift = mkTouch(11, canvas, adjClientX, adjClientY);
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [c1Lift] }));
        const partialCancelSafe = g.player.x === startPos.x && g.player.y === startPos.y && g.player.path.length === 0;

        // (c) Modal opening mid-pinch stops further pinch zooming
        const m1 = mkTouch(21, canvas, 140, 350);
        const m2 = mkTouch(22, canvas, 220, 350);
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [m1, m2], targetTouches: [m1, m2], changedTouches: [m1, m2] }));
        g.togglePause(); // opens pause modal
        const zoomBeforeModalMove = g.zoom;
        const m1b = mkTouch(21, canvas, 80, 350);
        const m2b = mkTouch(22, canvas, 280, 350);
        canvas.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [m1b, m2b], targetTouches: [m1b, m2b], changedTouches: [m1b, m2b] }));
        const modalBlocksPinch = Math.abs(g.zoom - zoomBeforeModalMove) < 1e-6;
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [m1b, m2b] }));
        g.togglePause(); // close pause modal

        // (d) Cross-element touch (thumb on D-pad + tap on canvas) must NOT trigger pinch or swallow tap-to-walk
        g.player.x = startPos.x; g.player.y = startPos.y;
        g.player.visualX = startPos.x; g.player.visualY = startPos.y;
        g.player.path = [];
        g.render(16);
        const dpadTouch = mkTouch(31, padBtn, 40, 650);
        const canvasTap = mkTouch(32, canvas, adjClientX, adjClientY);
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [dpadTouch, canvasTap], targetTouches: [canvasTap], changedTouches: [canvasTap] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [dpadTouch], targetTouches: [], changedTouches: [canvasTap] }));
        const crossElementSafe = adj ? (g.player.x === adj.x && g.player.y === adj.y) : true;

        return { pinchZoomed, partialCancelSafe, modalBlocksPinch, crossElementSafe, player: { x: g.player.x, y: g.player.y }, adj };
    });
    check(
        'Mobile 360x740: pinch zoom safe on sequential release, partial touchcancel, modal mid-pinch, and cross-element D-pad touch',
        pinchAndTouchSafety.pinchZoomed && pinchAndTouchSafety.partialCancelSafe && pinchAndTouchSafety.modalBlocksPinch && pinchAndTouchSafety.crossElementSafe,
        pinchAndTouchSafety
    );

    const mobLayout = await mobPage.evaluate(() => {
        const vw = window.innerWidth, vh = window.innerHeight;
        const rect = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
        const hit = (a, b) => !!(a && b && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1);
        const vitals = rect('.vitals'), minimap = rect('.stage__minimap'), zoom = rect('.zoom-controls'), pad = rect('.pad'), belt = rect('.belt'), pack = rect('.pack-strip'), top = rect('.topbar__where'), topAct = rect('.topbar__actions');
        const zBtns = [...document.querySelectorAll('.zoom-btn')].map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
        return {
            vitals, minimap, zoom, pad, belt, pack, top, topAct, zBtns,
            zoomClear: !hit(zoom, vitals) && !hit(zoom, minimap) && !hit(zoom, pad) && !hit(zoom, belt) && !hit(zoom, pack),
            vitalsClear: !hit(vitals, top) && !hit(vitals, topAct) && !hit(vitals, minimap) && !hit(vitals, pad) && !hit(vitals, belt),
            zoomInView: zoom && zoom.l >= 0 && zoom.t >= 0 && zoom.r <= vw + 1 && zoom.b <= vh + 1,
            touchTargetsOk: zBtns.length === 3 && zBtns.every(b => b.w >= 44 && b.h >= 44),
        };
    });
    check('Mobile 360x740 (bounty + chips + pack + 5 companions): transparent vitals & >=44px zoom controls have zero overlaps', mobLayout.zoomClear && mobLayout.vitalsClear && mobLayout.zoomInView && mobLayout.touchTargetsOk, mobLayout);

    await mobCtx.close();

    // ---- 3. Short Landscape Phones (800x360 & 667x375) with 2 AND 5 companions + pack strip ----
    for (const [w, h, party] of [[800, 360, ['wolf', 'drake']], [800, 360, ['wolf', 'drake', 'golem', 'wisp', 'nyx']], [667, 375, ['wolf', 'drake', 'golem', 'wisp', 'nyx']]]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
        const p = await ctx.newPage();
        p.on('pageerror', e => errors.push(`landscape ${w}x${h} pageerror: ` + e.message));
        p.on('console', m => { if (m.type() === 'error') errors.push(`landscape ${w}x${h} console: ` + m.text()); });

        await startRun(p, { companions: party, manualUlt: true, touch: 'on', withBounty: true, withPack: true });

        const land = await p.evaluate(() => {
            const vw = window.innerWidth, vh = window.innerHeight;
            const rect = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
            const hit = (a, b) => !!(a && b && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1);
            const vitals = rect('.vitals'), minimap = rect('.stage__minimap'), zoom = rect('.zoom-controls'), pad = rect('.pad'), belt = rect('.belt'), pack = rect('.pack-strip'), top = rect('.topbar__where'), topAct = rect('.topbar__actions');
            const zBtns = [...document.querySelectorAll('.zoom-btn')].map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
            return {
                vitals, minimap, zoom, pad, belt, pack, top, topAct, zBtns,
                zoomClear: !hit(zoom, vitals) && !hit(zoom, minimap) && !hit(zoom, pad) && !hit(zoom, belt) && !hit(zoom, pack) && !hit(zoom, top) && !hit(zoom, topAct),
                vitalsClear: !hit(vitals, top) && !hit(vitals, topAct) && !hit(vitals, minimap) && !hit(vitals, pad) && !hit(vitals, belt),
                zoomInView: zoom && zoom.l >= 0 && zoom.t >= 0 && zoom.r <= vw + 1 && zoom.b <= vh + 1,
                touchTargetsOk: zBtns.length === 3 && zBtns.every(b => b.w >= 44 && b.h >= 44),
            };
        });
        check(`Landscape ${w}x${h} (${party.length} companions + bounty + pack): transparent vitals & >=44px zoom controls have zero overlaps`, land.zoomClear && land.vitalsClear && land.zoomInView && land.touchTargetsOk, land);
        await ctx.close();
    }

    check('Zero console/page errors across all viewports', errors.length === 0, errors);
} finally {
    await browser.close();
}

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
