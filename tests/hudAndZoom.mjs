// E2E verification for Collapsible Health Hub, Dead-Center Camera Focus/Unfocus, Free-Pan, and Dungeon Zoom.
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

async function startRun(page, {
    cls = 'warrior',
    companions = [],
    manualUlt = false,
    touch = 'off',
    reduceMotion = true,
    withBounty = false,
    withPack = false,
    withChips = false,
    clearCollapsed = true,
} = {}) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
    await page.evaluate(({ cls, companions, manualUlt, touch, reduceMotion, withBounty, withPack, withChips, clearCollapsed }) => {
        if (clearCollapsed) localStorage.removeItem('archonDescent_hudCollapsed');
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
        g.startGame(cls);
        g.ui.closeAllModals();
        g.transition = null;
        if (withBounty) g.activeBounty = { id: 'speed', kills: 0, turns: 0, failed: false };
        if (withPack) g.player.consumables = { bomb: 2, teleport_scroll: 1, revive_token: 1 };
        if (withChips) { g.player.hasteTurns = 5; g.player.keys = 1; }
        if (companions.length) {
            g.companions().forEach(c => { c.level = 6; c.gauge = 100; });
        }
        g.updateStatsUI();
    }, { cls, companions, manualUlt, touch, reduceMotion, withBounty, withPack, withChips, clearCollapsed });
    await page.waitForSelector('.hud', { timeout: 10000 });
    await page.waitForTimeout(200);
}

try {
    // ---- 1. Desktop 1280x800: collapsible Health Hub, dead-center Focus, Unfocus drag-pan, zoom controls, wheel, keys, tap-to-walk ----
    const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await deskCtx.newPage();
    page.on('pageerror', e => errors.push('desktop pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('desktop console: ' + m.text()); });

    await startRun(page, { companions: ['wolf', 'drake', 'golem', 'wisp', 'nyx'], manualUlt: true, touch: 'off', reduceMotion: false, withBounty: true, withChips: true });

    const vitalsCheck = await page.evaluate(() => {
        const v = document.querySelector('.vitals');
        if (!v) return { ok: false, reason: 'missing .vitals' };
        const cs = getComputedStyle(v);
        const toggle = v.querySelector('[data-vitals-toggle]');
        const toggleCs = toggle ? getComputedStyle(toggle) : null;
        const head = v.querySelector('.vitals__head');
        const hp = v.querySelector('.meter--hp');
        const mp = v.querySelector('.meter--mp');
        const xp = v.querySelector('.meter--xp');
        const ult = v.querySelector('.party__ult');
        const ultCs = ult ? getComputedStyle(ult) : null;
        const vr = v.getBoundingClientRect();
        const xpR = xp ? xp.getBoundingClientRect() : null;
        const topWhere = document.querySelector('.topbar__where')?.getBoundingClientRect();
        // Empty/XP area of .vitals remains click-through to canvas; toggle header is interactive
        const hitXp = xpR ? document.elementFromPoint(xpR.left + xpR.width * 0.5, xpR.top + xpR.height * 0.5) : null;
        const expandedLabelSize = hp ? parseFloat(getComputedStyle(hp.querySelector('.meter__label')).fontSize) : 0;
        // Review #1: <button data-vitals-toggle> must NOT wrap <div> or role="meter" (valid HTML5 + screen-reader HP/MP access)
        const invalidButtonNesting = !!(toggle && toggle.querySelector('div, [role="meter"]'));
        const exposedMeters = [...v.querySelectorAll('[role="meter"]')].map(m => ({ label: m.getAttribute('aria-label'), now: Number(m.getAttribute('aria-valuenow')) }));
        return {
            bg: cs.backgroundColor,
            borderTop: cs.borderTopWidth,
            borderLeft: cs.borderLeftWidth,
            backdrop: cs.backdropFilter,
            pointerEvents: cs.pointerEvents,
            togglePointer: toggleCs ? toggleCs.pointerEvents : null,
            expandedAttr: toggle ? toggle.getAttribute('aria-expanded') : null,
            hasHead: !!head,
            hasBars: !!(hp && mp && xp),
            partyRows: v.querySelectorAll('.party__row').length,
            ultPointer: ultCs ? ultCs.pointerEvents : null,
            hitXpClass: hitXp ? hitXp.className : null,
            belowTopWhere: !topWhere || vr.top >= topWhere.bottom - 0.5,
            vitalsHeight: Math.round(vr.height),
            expandedLabelSize,
            invalidButtonNesting,
            hasHpMpMeters: exposedMeters.some(m => m.label === 'HP' && m.now > 0) && exposedMeters.some(m => m.label === 'MP' && m.now >= 0),
        };
    });
    check(
        'Desktop: .vitals is transparent, borderless, valid HTML (no div/meter inside button), click-through below toggle, expanded with accessible HP/MP meters & companion ult',
        vitalsCheck.bg === 'rgba(0, 0, 0, 0)' &&
            vitalsCheck.borderTop === '0px' &&
            vitalsCheck.borderLeft === '0px' &&
            (vitalsCheck.backdrop === 'none' || vitalsCheck.backdrop === '') &&
            vitalsCheck.pointerEvents === 'none' &&
            vitalsCheck.togglePointer === 'auto' &&
            vitalsCheck.expandedAttr === 'true' &&
            !vitalsCheck.hasHead &&
            !vitalsCheck.invalidButtonNesting &&
            vitalsCheck.hasHpMpMeters &&
            vitalsCheck.hasBars &&
            vitalsCheck.partyRows === 5 &&
            vitalsCheck.belowTopWhere &&
            vitalsCheck.ultPointer === 'auto' &&
            String(vitalsCheck.hitXpClass).includes('stage__canvas'),
        vitalsCheck
    );

    // Clicking the companion ultimate inside click-through .vitals still fires it
    await page.evaluate(() => {
        window.__ultFired = 0;
        const g = window.game;
        const orig = g.fireCompanionUltimate.bind(g);
        g.fireCompanionUltimate = c => { const r = orig(c); if (r) window.__ultFired++; return r; };
    });
    await page.locator('.party__ult').first().click();
    await page.waitForTimeout(150);
    const ultAfter = await page.evaluate(() => window.__ultFired);
    check('Desktop: companion ultimate button inside click-through .vitals remains clickable', ultAfter === 1, { ultAfter });

    // Collapsible Health Hub: click to collapse -> minimal HP & MP only with small text; persists across reload; click again to expand
    await page.locator('[data-vitals-toggle]').click();
    await page.waitForTimeout(120);
    const collapsedState = await page.evaluate(() => {
        const v = document.querySelector('.vitals');
        const toggle = document.querySelector('[data-vitals-toggle]');
        const hp = v?.querySelector('.meter--hp');
        const mp = v?.querySelector('.meter--mp');
        const xp = v?.querySelector('.meter--xp');
        const chips = v?.querySelector('.vitals__chips');
        const party = v?.querySelector('.party');
        const vr = v?.getBoundingClientRect();
        const labelSize = hp ? parseFloat(getComputedStyle(hp.querySelector('.meter__label')).fontSize) : 0;
        return {
            hasCollapsedClass: v?.classList.contains('vitals--collapsed'),
            expandedAttr: toggle?.getAttribute('aria-expanded'),
            hasHpMp: !!(hp && mp),
            noXpChipsParty: !xp && !chips && !party,
            height: vr ? Math.round(vr.height) : 999,
            width: vr ? Math.round(vr.width) : 999,
            labelSize,
            stored: localStorage.getItem('archonDescent_hudCollapsed'),
        };
    });
    check(
        'Desktop: clicking Health Hub collapses to minimal HP & MP only with small text and persists in localStorage',
        collapsedState.hasCollapsedClass &&
            collapsedState.expandedAttr === 'false' &&
            collapsedState.hasHpMp &&
            collapsedState.noXpChipsParty &&
            collapsedState.height < 64 &&
            collapsedState.height < vitalsCheck.vitalsHeight * 0.25 &&
            collapsedState.labelSize < vitalsCheck.expandedLabelSize &&
            collapsedState.stored === '1',
        { collapsedState, expandedHeight: vitalsCheck.vitalsHeight, expandedLabelSize: vitalsCheck.expandedLabelSize }
    );

    // Reloading preserves collapsed Health Hub state
    await startRun(page, { companions: ['wolf'], manualUlt: true, touch: 'off', reduceMotion: false, withBounty: true, withChips: true, clearCollapsed: false });
    const persistedCollapsed = await page.evaluate(() => ({
        hasClass: document.querySelector('.vitals')?.classList.contains('vitals--collapsed'),
        expandedAttr: document.querySelector('[data-vitals-toggle]')?.getAttribute('aria-expanded'),
        noParty: !document.querySelector('.vitals .party'),
    }));
    check('Desktop: collapsed Health Hub state persists across reload', persistedCollapsed.hasClass && persistedCollapsed.expandedAttr === 'false' && persistedCollapsed.noParty, persistedCollapsed);

    // Clicking again expands Health Hub back to full view
    await page.locator('[data-vitals-toggle]').click();
    await page.waitForTimeout(120);
    const reExpanded = await page.evaluate(() => ({
        hasClass: document.querySelector('.vitals')?.classList.contains('vitals--collapsed'),
        expandedAttr: document.querySelector('[data-vitals-toggle]')?.getAttribute('aria-expanded'),
        hasXp: !!document.querySelector('.vitals .meter--xp'),
        hasChips: !!document.querySelector('.vitals .vitals__chips'),
        hasParty: !!document.querySelector('.vitals .party'),
        stored: localStorage.getItem('archonDescent_hudCollapsed'),
    }));
    check('Desktop: clicking collapsed Health Hub expands XP, chips and party back', !reExpanded.hasClass && reExpanded.expandedAttr === 'true' && reExpanded.hasXp && reExpanded.hasChips && reExpanded.hasParty && reExpanded.stored === '0', reExpanded);

    // Dead-center Focus in corner room (2, 2), smooth mid-zoom 67% crossing with ZERO teleport jump, and immediate hit-stop snap
    const focusCentering = await page.evaluate(() => {
        const g = window.game;
        g.settings.reduceMotion = false;
        g.applySettings();
        g.focusCamera({ immediate: true });
        g.player.x = 2; g.player.y = 2;
        g.player.visualX = 2; g.player.visualY = 2;
        g.setZoom(1.0, { immediate: true });
        g.render(16);
        const cornerErrX = Math.abs(((g.player.visualX + 0.5) - g.camX) - g.viewWidth / 2);
        const cornerErrY = Math.abs(((g.player.visualY + 0.5) - g.camY) - g.viewHeight / 2);
        const negativeCam = g.camX < 0 && g.camY < 0;

        // Sweep across viewWidth = 60 boundary (zoom ~0.67 on 1280px): hero stays dead-center at every step
        let maxZoomErr = 0;
        for (const z of [0.9, 0.72, 0.67, 0.65, 0.55, g.getMinZoom()]) {
            g.setZoom(z, { immediate: true });
            g.render(16);
            const ex = Math.abs(((g.player.visualX + 0.5) - g.camX) - g.viewWidth / 2);
            const ey = Math.abs(((g.player.visualY + 0.5) - g.camY) - g.viewHeight / 2);
            maxZoomErr = Math.max(maxZoomErr, ex, ey);
        }

        // Verify immediate zoom snap works during hitStopTimer (render(0))
        g.hitStopTimer = 80;
        g.setZoom(1.6, { immediate: true });
        g.render(0);
        const expectedX = g.player.visualX + 0.5 - g.viewWidth / 2;
        const expectedY = g.player.visualY + 0.5 - g.viewHeight / 2;
        const hitStopSnapped = Math.abs(g.camX - expectedX) < 0.05 && Math.abs(g.camY - expectedY) < 0.05;
        g.hitStopTimer = 0;
        g.resetZoom({ immediate: true });
        g.render(16);
        return { cornerErrX, cornerErrY, negativeCam, maxZoomErr, hitStopSnapped };
    });
    check(
        'Desktop (reduceMotion=false): Focused hero stays dead-center in corner (2,2), across 67% zoom boundary with zero jump, and during hit-stop',
        focusCentering.cornerErrX < 0.02 && focusCentering.cornerErrY < 0.02 && focusCentering.negativeCam && focusCentering.maxZoomErr < 0.02 && focusCentering.hitStopSnapped,
        focusCentering
    );

    // 4-button camera/zoom bar existence & initial state
    const zoomInit = await page.evaluate(() => {
        const g = window.game;
        g.settings.reduceMotion = true;
        g.applySettings();
        const wrap = document.querySelector('.zoom-controls');
        const focusBtn = document.querySelector('[data-camera-focus]');
        const stage = document.querySelector('.stage');
        const label = document.querySelector('.zoom-btn--reset')?.textContent?.trim();
        return {
            hasControls: !!wrap,
            btnCount: document.querySelectorAll('.zoom-controls .zoom-btn').length,
            zoom: g.zoom,
            cameraFocused: g.cameraFocused,
            focusPressed: focusBtn?.getAttribute('aria-pressed'),
            stageCamera: stage?.getAttribute('data-camera'),
            label,
            hasApi: typeof g.focusCamera === 'function' && typeof g.unfocusCamera === 'function' && typeof g.toggleCameraFocus === 'function' && typeof g.panCamera === 'function',
        };
    });
    check(
        'Desktop: 4-button camera/zoom bar mounted, starts Focused at 100%',
        zoomInit.hasControls && zoomInit.btnCount === 4 && zoomInit.hasApi && zoomInit.zoom === 1 && zoomInit.cameraFocused && zoomInit.focusPressed === 'true' && zoomInit.stageCamera === 'focused' && zoomInit.label === '100%',
        zoomInit
    );

    // Explicit Unfocus via button & Z hotkey, mouse drag-to-pan (no walk/shoot), short tap walks without re-locking, zoom anchors world center, interrupted drags clear cleanly
    await startRun(page, { cls: 'ranger', companions: [], touch: 'off', reduceMotion: true });
    await page.locator('[data-camera-focus]').click();
    await page.waitForTimeout(80);
    const afterUnfocusBtn = await page.evaluate(() => ({
        cameraFocused: window.game.cameraFocused,
        pressed: document.querySelector('[data-camera-focus]')?.getAttribute('aria-pressed'),
        stageAttr: document.querySelector('.stage')?.getAttribute('data-camera'),
        cursor: getComputedStyle(document.querySelector('.stage__canvas')).cursor,
    }));
    check(
        'Desktop: clicking Focus button unlocks Unfocused camera with grab cursor',
        afterUnfocusBtn.cameraFocused === false && afterUnfocusBtn.pressed === 'false' && afterUnfocusBtn.stageAttr === 'free' && afterUnfocusBtn.cursor === 'grab',
        afterUnfocusBtn
    );

    // Z hotkey toggles back to Focus and back to Unfocus
    await page.keyboard.press('z');
    await page.waitForTimeout(80);
    const afterZFocus = await page.evaluate(() => window.game.cameraFocused);
    await page.keyboard.press('z');
    await page.waitForTimeout(80);
    const afterZUnfocus = await page.evaluate(() => window.game.cameraFocused);
    check('Desktop: Z hotkey toggles camera Focus and Unfocus cleanly', afterZFocus === true && afterZUnfocus === false, { afterZFocus, afterZUnfocus });

    // Mouse drag >= 50px while Unfocused pans camera AND does NOT walk or Ranger-shoot an enemy in range
    const beforeDrag = await page.evaluate(() => {
        const g = window.game;
        g.render(16);
        // Place a visible enemy 2 tiles right (in Ranger range) to verify dragging over/near foes doesn't shoot
        let enemyTile = null;
        for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
            const tx = g.player.x + dx, ty = g.player.y + dy;
            if (g.map[ty] && g.map[ty][tx] === 1 && g.fog[ty][tx] > 0) { enemyTile = { x: tx, y: ty }; break; }
        }
        g.enemies = enemyTile ? [{ id: 'test-foe', name: 'Rat', x: enemyTile.x, y: enemyTile.y, visualX: enemyTile.x, visualY: enemyTile.y, hp: 50, maxHp: 50, dying: false }] : [];
        return { camX: g.camX, camY: g.camY, px: g.player.x, py: g.player.y, foeHp: g.enemies[0]?.hp ?? null };
    });
    await page.mouse.move(640, 400);
    await page.mouse.down();
    await page.mouse.move(544, 336, { steps: 6 }); // -96px X, -64px Y -> camX +3, camY +2
    await page.mouse.up();
    await page.waitForTimeout(100);
    const afterDrag = await page.evaluate(() => {
        const g = window.game;
        g.render(16);
        return { camX: g.camX, camY: g.camY, px: g.player.x, py: g.player.y, pathLen: g.player.path.length, foeHp: g.enemies[0]?.hp ?? null };
    });
    check(
        'Desktop: mouse drag while Unfocused pans smoothly without walking or firing Ranger bow',
        Math.abs((afterDrag.camX - beforeDrag.camX) - 3) < 0.25 &&
            Math.abs((afterDrag.camY - beforeDrag.camY) - 2) < 0.25 &&
            afterDrag.px === beforeDrag.px &&
            afterDrag.py === beforeDrag.py &&
            afterDrag.pathLen === 0 &&
            afterDrag.foeHp === beforeDrag.foeHp,
        { beforeDrag, afterDrag }
    );

    // Zooming while Unfocused keeps inspected world center anchored (does NOT jump back to hero)
    const zoomAnchor = await page.evaluate(() => {
        const g = window.game;
        g.render(16);
        const cx0 = g.camX + g.viewWidth / 2;
        const cy0 = g.camY + g.viewHeight / 2;
        g.setZoom(1.6, { immediate: true });
        g.render(16);
        const cx1 = g.camX + g.viewWidth / 2;
        const cy1 = g.camY + g.viewHeight / 2;
        g.setZoom(0.75, { immediate: true });
        g.render(16);
        const cx2 = g.camX + g.viewWidth / 2;
        const cy2 = g.camY + g.viewHeight / 2;
        g.setZoom(1.0, { immediate: true });
        g.render(16);
        return {
            stillUnfocused: g.cameraFocused === false,
            errIn: Math.hypot(cx1 - cx0, cy1 - cy0),
            errOut: Math.hypot(cx2 - cx0, cy2 - cy0),
        };
    });
    check('Desktop: zooming in and out while Unfocused preserves inspected world center', zoomAnchor.stillUnfocused && zoomAnchor.errIn < 0.05 && zoomAnchor.errOut < 0.05, zoomAnchor);

    // Independent interrupted-drag tests: outside-canvas mouseup, window blur, modal opening mid-drag — each verified separately
    const interruptedAndTap = await page.evaluate(() => {
        const g = window.game;
        g.enemies = [];
        g.allies = [];
        g.render(16);
        const canvas = g.canvas;
        const pickAdj = () => {
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const tx = g.player.x + dx, ty = g.player.y + dy;
                if (g.map[ty] && g.map[ty][tx] === 1 && g.fog[ty][tx] > 0) return { x: tx, y: ty };
            }
            return null;
        };
        const tapTile = (tile) => {
            g.render(16);
            const rect = canvas.getBoundingClientRect();
            const cx = rect.left + (((tile.x + 0.5) - g.camX) * g.tileSize * g.zoom) * (rect.width / canvas.width);
            const cy = rect.top + (((tile.y + 0.5) - g.camY) * g.tileSize * g.zoom) * (rect.height / canvas.height);
            canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: cx, clientY: cy }));
            window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0, clientX: cx + 2, clientY: cy }));
            canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: cx + 2, clientY: cy }));
            return g.player.x === tile.x && g.player.y === tile.y;
        };

        // (a) Drag ending outside canvas (document.body): subsequent mousemove must NOT pan, and immediate tap walks without re-locking Focus
        canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 600, clientY: 400 }));
        window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 540, clientY: 400 }));
        document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0, clientX: 540, clientY: 400 }));
        const camAfterOutUp = { x: g.camX, y: g.camY };
        window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 460, clientY: 400 }));
        const noGhostPanOut = Math.abs(g.camX - camAfterOutUp.x) < 1e-6 && Math.abs(g.camY - camAfterOutUp.y) < 1e-6;
        const adjA = pickAdj();
        const walkedA = adjA ? tapTile(adjA) : false;

        // (b) Drag interrupted by window blur: subsequent mousemove must NOT pan, and immediate tap walks
        canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 600, clientY: 400 }));
        window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 550, clientY: 400 }));
        window.dispatchEvent(new Event('blur'));
        const camAfterBlur = { x: g.camX, y: g.camY };
        window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 470, clientY: 400 }));
        const noGhostPanBlur = Math.abs(g.camX - camAfterBlur.x) < 1e-6 && Math.abs(g.camY - camAfterBlur.y) < 1e-6;
        const adjB = pickAdj();
        const walkedB = adjB ? tapTile(adjB) : false;

        // (c) Modal opening mid-mouse-drag stops panning, suppresses trailing click after close, and lets next clean tap walk
        canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 600, clientY: 400 }));
        window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 540, clientY: 400 }));
        g.togglePause();
        const camPaused = { x: g.camX, y: g.camY };
        window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 440, clientY: 400 }));
        const modalStoppedPan = Math.abs(g.camX - camPaused.x) < 1e-6 && Math.abs(g.camY - camPaused.y) < 1e-6;
        g.togglePause();
        const posBeforeLift = { x: g.player.x, y: g.player.y };
        const adjC = pickAdj();
        const rect = canvas.getBoundingClientRect();
        const cX = adjC ? rect.left + (((adjC.x + 0.5) - g.camX) * g.tileSize * g.zoom) * (rect.width / canvas.width) : 640;
        const cY = adjC ? rect.top + (((adjC.y + 0.5) - g.camY) * g.tileSize * g.zoom) * (rect.height / canvas.height) : 400;
        canvas.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0, clientX: cX, clientY: cY }));
        canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: cX, clientY: cY }));
        const cancelledDragNoWalk = g.player.x === posBeforeLift.x && g.player.y === posBeforeLift.y && g.player.path.length === 0;
        const walkedC = adjC ? tapTile(adjC) : false;

        return {
            noGhostPanOut, walkedA,
            noGhostPanBlur, walkedB,
            modalStoppedPan, cancelledDragNoWalk, walkedC,
            stayedUnfocused: g.cameraFocused === false,
        };
    });
    check(
        'Desktop: outside-canvas mouseup, window blur, and modal mid-drag each clear independently and short taps walk without re-locking Focus',
        interruptedAndTap.noGhostPanOut && interruptedAndTap.walkedA &&
            interruptedAndTap.noGhostPanBlur && interruptedAndTap.walkedB &&
            interruptedAndTap.modalStoppedPan && interruptedAndTap.cancelledDragNoWalk && interruptedAndTap.walkedC &&
            interruptedAndTap.stayedUnfocused,
        interruptedAndTap
    );

    // Teleport Scroll and generateLevel while Unfocused re-lock Focus onto hero immediately
    const teleportRefocus = await page.evaluate(() => {
        const g = window.game;
        g.unfocusCamera();
        g.panCamera(-256, -128);
        g.player.consumables.teleport_scroll = 1;
        const used = g.useConsumable('teleport_scroll');
        g.render(16);
        const afterScrollFocused = g.cameraFocused === true;
        const scrollErr = Math.hypot(((g.player.visualX + 0.5) - g.camX) - g.viewWidth / 2, ((g.player.visualY + 0.5) - g.camY) - g.viewHeight / 2);

        // Floor transition while Unfocused also re-locks Focus onto hero
        g.unfocusCamera();
        g.panCamera(256, 128);
        g.level++;
        g.generateLevel();
        g.ui.closeAllModals(); // a new floor type may open its first-visit intro card
        g.render(16);
        const afterFloorFocused = g.cameraFocused === true;
        const floorErr = Math.hypot(((g.player.visualX + 0.5) - g.camX) - g.viewWidth / 2, ((g.player.visualY + 0.5) - g.camY) - g.viewHeight / 2);
        return { used, afterScrollFocused, scrollErr, afterFloorFocused, floorErr };
    });
    check(
        'Desktop: Teleport Scroll and floor descent re-focus camera dead-center on hero',
        teleportRefocus.used && teleportRefocus.afterScrollFocused && teleportRefocus.scrollErr < 0.05 && teleportRefocus.afterFloorFocused && teleportRefocus.floorErr < 0.05,
        teleportRefocus
    );

    // Zoom buttons: + increases and scales SVG FX, % resets to 100% Focused then toggles full-floor fit (Unfocused & centered), then back to 100% Focused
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
    const afterReset = await page.evaluate(() => ({ zoom: window.game.zoom, focused: window.game.cameraFocused }));
    await page.locator('.zoom-btn--reset').click();
    await page.waitForTimeout(100);
    const afterFit = await page.evaluate(() => {
        const g = window.game;
        g.render(16);
        const minZ = g.getMinZoom();
        const fitsWholeFloor = g.viewWidth >= g.mapWidth && g.viewHeight >= g.mapHeight;
        const centeredX = Math.abs(g.camX - (g.mapWidth - g.viewWidth) / 2) < 0.05;
        const centeredY = Math.abs(g.camY - (g.mapHeight - g.viewHeight) / 2) < 0.05;
        return { zoom: g.zoom, minZ, focused: g.cameraFocused, fitsWholeFloor, centeredX, centeredY };
    });
    await page.locator('.zoom-btn--reset').click();
    await page.waitForTimeout(100);
    const afterFitBack = await page.evaluate(() => ({ zoom: window.game.zoom, focused: window.game.cameraFocused }));
    check(
        'Desktop: % toggle zooms out to centered Unfocused full-floor overview and returns to 100% Focused',
        Math.abs(afterReset.zoom - 1) < 0.01 && afterReset.focused &&
            Math.abs(afterFit.zoom - afterFit.minZ) < 0.01 && afterFit.focused === false && afterFit.fitsWholeFloor && afterFit.centeredX && afterFit.centeredY &&
            Math.abs(afterFitBack.zoom - 1) < 0.01 && afterFitBack.focused === true,
        { afterReset, afterFit, afterFitBack }
    );

    // Starting a new run or returning to title resets zoom to 1.0 and cameraFocused to true
    const crossRunReset = await page.evaluate(() => {
        const g = window.game;
        g.setZoom(1.8, { immediate: true });
        g.unfocusCamera();
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        const afterNewRun = { zoom: g.zoom, targetZoom: g.targetZoom, focused: g.cameraFocused };
        g.setZoom(0.5, { immediate: true });
        g.unfocusCamera();
        g.returnToTitle();
        const afterTitle = { zoom: g.zoom, targetZoom: g.targetZoom, focused: g.cameraFocused };
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        return { afterNewRun, afterTitle };
    });
    check(
        'Desktop: starting a new run or returning to title resets zoom to 1.0 and Focus to true',
        crossRunReset.afterNewRun.zoom === 1 && crossRunReset.afterNewRun.targetZoom === 1 && crossRunReset.afterNewRun.focused &&
            crossRunReset.afterTitle.zoom === 1 && crossRunReset.afterTitle.targetZoom === 1 && crossRunReset.afterTitle.focused,
        crossRunReset
    );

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

    // Tap/click-to-walk accuracy while zoomed (with reduceMotion=false)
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

    // 1920x1080 wide display (viewWidth === mapWidth at 100%): Focus stays dead-center AND Unfocused pan moves both axes; resize re-clamps zoom & keeps destination-out
    const resizeBefore = await page.evaluate(() => {
        const g = window.game;
        g.setZoom(g.getMinZoom(), { immediate: true });
        return { beforeZoom: g.zoom, beforeMin: g.getMinZoom() };
    });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(150);
    const wideChecks = await page.evaluate(() => {
        const g = window.game;
        g.resizeCanvas();
        const minZ = g.getMinZoom();
        const lightComposite = g.lightCanvas.getContext('2d').globalCompositeOperation;
        const withinBounds = g.zoom >= minZ - 1e-6 && g.targetZoom >= minZ - 1e-6;

        // Test 1080p Focused dead-center at corner (2, 2)
        g.setZoom(1.0, { immediate: true });
        g.focusCamera({ immediate: true });
        g.player.x = 2; g.player.y = 2;
        g.player.visualX = 2; g.player.visualY = 2;
        g.render(16);
        const errX = Math.abs(((g.player.visualX + 0.5) - g.camX) - g.viewWidth / 2);
        const errY = Math.abs(((g.player.visualY + 0.5) - g.camY) - g.viewHeight / 2);

        // Test 1080p Unfocused pan unlocks BOTH horizontal and vertical axes
        g.unfocusCamera();
        const pan0 = { x: g.camX, y: g.camY };
        g.panCamera(-128, -96);
        const dx = g.camX - pan0.x;
        const dy = g.camY - pan0.y;
        return { withinBounds, minZ, lightComposite, errX, errY, dx, dy };
    });
    check(
        'Desktop 1920x1080: resize re-clamps zoom & lighting, Focus dead-centers corner (2,2), and Unfocused pan unlocks both axes',
        wideChecks.withinBounds && wideChecks.minZ > resizeBefore.beforeMin && wideChecks.lightComposite === 'destination-out' && wideChecks.errX < 0.02 && wideChecks.errY < 0.02 && Math.abs(wideChecks.dx - 4) < 0.1 && Math.abs(wideChecks.dy - 3) < 0.1,
        { resizeBefore, wideChecks }
    );

    // Screen-space particles render without error under non-1x zoom
    const screenFxOk = await page.evaluate(() => {
        const g = window.game;
        g.setZoom(0.5, { immediate: true });
        g.particles.push({ x: 0, y: 0, life: 1, decay: 0.05, color: '#fffbeb', type: 'screenflash', screenSpace: true });
        try { g.render(16); return 'ok'; } catch (e) { return String(e); }
    });
    check('Desktop: screen-space particles and lighting render cleanly while zoomed out', screenFxOk === 'ok', screenFxOk);

    await deskCtx.close();

    // ---- 2. Mobile Portrait 360x740: pinch-to-zoom, 1-finger drag-pan + pinch upgrade, collapsible HUD & 4-button camera bar ----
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
        g.togglePause();
        const zoomBeforeModalMove = g.zoom;
        const m1b = mkTouch(21, canvas, 80, 350);
        const m2b = mkTouch(22, canvas, 280, 350);
        canvas.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [m1b, m2b], targetTouches: [m1b, m2b], changedTouches: [m1b, m2b] }));
        const modalBlocksPinch = Math.abs(g.zoom - zoomBeforeModalMove) < 1e-6;
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [m1b, m2b] }));
        g.togglePause();

        // (d) Unfocused 1-finger drag pans camera without walking, and adding a 2nd finger mid-drag upgrades to pinch without walking
        g.unfocusCamera();
        g.setZoom(1, { immediate: true });
        g.render(16);
        const camBeforeTouchPan = { x: g.camX, y: g.camY };
        const d1a = mkTouch(41, canvas, 200, 360);
        const d1b = mkTouch(41, canvas, 136, 328); // -64px X, -32px Y -> +2x, +1y tiles
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [d1a], targetTouches: [d1a], changedTouches: [d1a] }));
        canvas.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [d1b], targetTouches: [d1b], changedTouches: [d1b] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [d1b] }));
        const touchPanned = Math.abs((g.camX - camBeforeTouchPan.x) - 2) < 0.25 && Math.abs((g.camY - camBeforeTouchPan.y) - 1) < 0.25 && g.player.x === startPos.x && g.player.y === startPos.y && g.player.path.length === 0;

        // 2nd finger landing mid-drag upgrades cleanly to pinch
        const u1a = mkTouch(51, canvas, 160, 360);
        const u1b = mkTouch(51, canvas, 140, 360);
        const u2a = mkTouch(52, canvas, 220, 360);
        const u1c = mkTouch(51, canvas, 100, 360);
        const u2b = mkTouch(52, canvas, 260, 360);
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [u1a], targetTouches: [u1a], changedTouches: [u1a] }));
        canvas.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [u1b], targetTouches: [u1b], changedTouches: [u1b] }));
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [u1b, u2a], targetTouches: [u1b, u2a], changedTouches: [u2a] }));
        canvas.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [u1c, u2b], targetTouches: [u1c, u2b], changedTouches: [u1c, u2b] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [u1c], targetTouches: [u1c], changedTouches: [u2b] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [u1c] }));
        const dragToPinchOk = g.zoom >= 1.8 && g.player.x === startPos.x && g.player.y === startPos.y && g.player.path.length === 0;

        // (d2) Review #2: 1-finger drag cancelled mid-drag (Focus re-locked while finger down) must NOT walk on touchend
        g.unfocusCamera();
        g.setZoom(1, { immediate: true });
        g.render(16);
        const adjMidX = adj ? rect.left + (((adj.x + 0.5) - g.camX) * g.tileSize * g.zoom) * (rect.width / canvas.width) : 180;
        const adjMidY = adj ? rect.top + (((adj.y + 0.5) - g.camY) * g.tileSize * g.zoom) * (rect.height / canvas.height) : 350;
        const cm1 = mkTouch(61, canvas, 200, 360);
        const cm2 = mkTouch(61, canvas, 150, 360); // > 8px -> touchDrag.moved = true
        const cm3 = mkTouch(61, canvas, adjMidX, adjMidY); // move after cancel -> triggers cancel branch
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [cm1], targetTouches: [cm1], changedTouches: [cm1] }));
        canvas.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [cm2], targetTouches: [cm2], changedTouches: [cm2] }));
        g.focusCamera({ immediate: true });
        g.render(16);
        const adjAfterFocusX = adj ? rect.left + (((adj.x + 0.5) - g.camX) * g.tileSize * g.zoom) * (rect.width / canvas.width) : 180;
        const adjAfterFocusY = adj ? rect.top + (((adj.y + 0.5) - g.camY) * g.tileSize * g.zoom) * (rect.height / canvas.height) : 350;
        const cm4 = mkTouch(61, canvas, adjAfterFocusX, adjAfterFocusY);
        canvas.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [cm3], targetTouches: [cm3], changedTouches: [cm3] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [cm4] }));
        const cancelledTouchDragNoWalk = g.player.x === startPos.x && g.player.y === startPos.y && g.player.path.length === 0;

        // (e) Cross-element touch (thumb on D-pad + tap on canvas) must NOT trigger pinch or swallow tap-to-walk
        g.focusCamera({ immediate: true });
        g.setZoom(1, { immediate: true });
        g.player.x = startPos.x; g.player.y = startPos.y;
        g.player.visualX = startPos.x; g.player.visualY = startPos.y;
        g.player.path = [];
        g.render(16);
        const adjX2 = adj ? rect.left + (((adj.x + 0.5) - g.camX) * g.tileSize * g.zoom) * (rect.width / canvas.width) : 180;
        const adjY2 = adj ? rect.top + (((adj.y + 0.5) - g.camY) * g.tileSize * g.zoom) * (rect.height / canvas.height) : 350;
        const dpadTouch = mkTouch(31, padBtn, 40, 650);
        const canvasTap = mkTouch(32, canvas, adjX2, adjY2);
        canvas.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [dpadTouch, canvasTap], targetTouches: [canvasTap], changedTouches: [canvasTap] }));
        canvas.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [dpadTouch], targetTouches: [], changedTouches: [canvasTap] }));
        const crossElementSafe = adj ? (g.player.x === adj.x && g.player.y === adj.y) : true;

        return { pinchZoomed, partialCancelSafe, modalBlocksPinch, touchPanned, dragToPinchOk, cancelledTouchDragNoWalk, crossElementSafe, player: { x: g.player.x, y: g.player.y }, adj };
    });
    check(
        'Mobile 360x740: pinch zoom, 1-finger Unfocused drag-pan, mid-drag pinch upgrade, mid-drag cancel safety, partial touchcancel, modal mid-pinch, and D-pad isolation',
        pinchAndTouchSafety.pinchZoomed && pinchAndTouchSafety.partialCancelSafe && pinchAndTouchSafety.modalBlocksPinch && pinchAndTouchSafety.touchPanned && pinchAndTouchSafety.dragToPinchOk && pinchAndTouchSafety.cancelledTouchDragNoWalk && pinchAndTouchSafety.crossElementSafe,
        pinchAndTouchSafety
    );

    const measureTouchLayout = async (targetPage) => targetPage.evaluate(() => {
        const vw = window.innerWidth, vh = window.innerHeight;
        const rect = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
        const hit = (a, b) => !!(a && b && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1);
        const vitals = rect('.vitals'), toggle = rect('[data-vitals-toggle]'), minimap = rect('.stage__minimap'), zoom = rect('.zoom-controls'), partyCtrl = rect('.party-controls'), pad = rect('.pad'), belt = rect('.belt'), pack = rect('.pack-strip'), top = rect('.topbar__where'), topAct = rect('.topbar__actions');
        const hpLabel = document.querySelector('.vitals .meter--hp .meter__label');
        const hpLabelSize = hpLabel ? parseFloat(getComputedStyle(hpLabel).fontSize) : 0;
        const zBtns = [...document.querySelectorAll('.zoom-btn')].map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
        const pBtns = [...document.querySelectorAll('.party-ctrl-btn')].map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
        return {
            vitals, toggle, minimap, zoom, partyCtrl, pad, belt, pack, top, topAct, zBtns, pBtns, hpLabelSize,
            vitalsPadGap: pad && vitals ? pad.t - vitals.b : null,
            zoomClear: !hit(zoom, vitals) && !hit(zoom, minimap) && !hit(zoom, partyCtrl) && !hit(zoom, pad) && !hit(zoom, belt) && !hit(zoom, pack) && !hit(zoom, top) && !hit(zoom, topAct),
            partyCtrlClear: !partyCtrl || (!hit(partyCtrl, vitals) && !hit(partyCtrl, minimap) && !hit(partyCtrl, zoom) && !hit(partyCtrl, pad) && !hit(partyCtrl, belt) && !hit(partyCtrl, pack) && !hit(partyCtrl, top) && !hit(partyCtrl, topAct)),
            partyCtrlInView: !partyCtrl || (partyCtrl.l >= 0 && partyCtrl.t >= 0 && partyCtrl.r <= vw + 1 && partyCtrl.b <= vh + 1),
            partyTouchOk: pBtns.length === 0 || (pBtns.length === 2 && pBtns.every(b => b.w >= 44 && b.h >= 44)),
            vitalsClear: !hit(vitals, top) && !hit(vitals, topAct) && !hit(vitals, minimap) && !hit(vitals, pad) && !hit(vitals, belt),
            zoomInView: zoom && zoom.l >= 0 && zoom.t >= 0 && zoom.r <= vw + 1 && zoom.b <= vh + 1,
            touchTargetsOk: zBtns.length === 4 && zBtns.every(b => b.w >= 44 && b.h >= 44),
        };
    });

    const mobExpanded = await measureTouchLayout(mobPage);
    await mobPage.locator('[data-vitals-toggle]').click();
    await mobPage.waitForTimeout(120);
    const mobCollapsed = await measureTouchLayout(mobPage);
    check(
        'Mobile 360x740 (5 companions + bounty + chips + pack): expanded & collapsed vitals (>=44px touch toggle both states) and 4x >=44px camera/zoom + party controls have zero overlaps',
        mobExpanded.zoomClear && mobExpanded.partyCtrlClear && mobExpanded.partyCtrlInView && mobExpanded.partyTouchOk && mobExpanded.vitalsClear && mobExpanded.zoomInView && mobExpanded.touchTargetsOk &&
            mobExpanded.toggle && mobExpanded.toggle.h >= 44 &&
            mobCollapsed.zoomClear && mobCollapsed.partyCtrlClear && mobCollapsed.vitalsClear && mobCollapsed.toggle && mobCollapsed.toggle.h >= 44 &&
            mobCollapsed.vitals.h < mobExpanded.vitals.h && mobCollapsed.hpLabelSize < mobExpanded.hpLabelSize,
        { mobExpanded, mobCollapsed }
    );

    await mobCtx.close();

    // ---- 3. Short Landscape Phones (800x360 & 667x375) with 2 AND 5 companions + chips + bounty + pack ----
    for (const [w, h, party, withChips] of [
        [800, 360, ['wolf', 'drake'], true],
        [800, 360, ['wolf', 'drake', 'golem', 'wisp', 'nyx'], true],
        [667, 375, ['wolf', 'drake'], true],
        [667, 375, ['wolf', 'drake', 'golem', 'wisp', 'nyx'], true],
    ]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
        const p = await ctx.newPage();
        p.on('pageerror', e => errors.push(`landscape ${w}x${h} pageerror: ` + e.message));
        p.on('console', m => { if (m.type() === 'error') errors.push(`landscape ${w}x${h} console: ` + m.text()); });

        await startRun(p, { companions: party, manualUlt: true, touch: 'on', withBounty: true, withPack: true, withChips });

        const landExpanded = await measureTouchLayout(p);
        await p.locator('[data-vitals-toggle]').click();
        await p.waitForTimeout(120);
        const landCollapsed = await measureTouchLayout(p);
        check(
            `Landscape ${w}x${h} (${party.length} companions${withChips ? ' + chips' : ''} + bounty + pack): expanded (>=8px clear of pad) & collapsed (>=44px toggle, smaller label text) + 4x >=44px camera/zoom + party controls have zero overlaps`,
            landExpanded.zoomClear && landExpanded.partyCtrlClear && landExpanded.partyCtrlInView && landExpanded.partyTouchOk && landExpanded.vitalsClear && landExpanded.zoomInView && landExpanded.touchTargetsOk &&
                (landExpanded.vitalsPadGap === null || landExpanded.vitalsPadGap >= 8) &&
                landCollapsed.zoomClear && landCollapsed.partyCtrlClear && landCollapsed.vitalsClear && landCollapsed.toggle && landCollapsed.toggle.h >= 44 &&
                landCollapsed.vitals.h < landExpanded.vitals.h && landCollapsed.hpLabelSize < landExpanded.hpLabelSize,
            { landExpanded, landCollapsed }
        );
        await ctx.close();
    }

    check('Zero console/page errors across all viewports', errors.length === 0, errors);
} finally {
    await browser.close();
}

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
