// E2E verification for Party Role Swapping, Direct Companion Control, Follow vs. Search Mode,
// Dark-Dungeon Catch-Up & Lighting, Smart Incident Camera + Dialogue (Option 1), and Responsive Touch Layouts.
// Usage: node tests/partyControlE2E.mjs [url]  (or via: node scripts/ci-smoke.mjs tests/partyControlE2E.mjs)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchBrowser } from './browser.mjs';

const url = process.argv[2] || 'http://localhost:5173/';
const shotsDir = process.env.SHOTS_DIR || '';
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const browser = await launchBrowser();
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${ok ? '' : ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
    if (!ok) failed++;
};

async function startPartyRun(page, {
    cls = 'warrior',
    companions = ['wolf', 'drake', 'golem'],
    touch = 'off',
    manualUlt = true,
    withPack = false,
} = {}) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
    await page.evaluate(({ cls, companions, touch, manualUlt, withPack }) => {
        localStorage.removeItem('archonDescent_hudCollapsed');
        const g = window.game;
        g.settings.showHowToPlay = false;
        g.settings.touchControls = touch;
        g.settings.manualCompanionUlt = manualUlt;
        g.settings.reduceMotion = true;
        g.applySettings();
        for (const id of companions) {
            g.meta.companions[id] = { unlocked: true, tier: 1, bondXp: 0 };
        }
        g.meta.partySlots = Math.max(1, companions.length);
        g.meta.party = companions;
        g.startGame(cls);
        g.ui.closeAllModals();
        g.transition = null;
        g.companions().forEach(c => {
            c.level = 6;
            g.refreshCompanionStats(c);
            c.hp = c.maxHp;
            c.gauge = 100;
            c.skillCd = 0;
        });
        if (withPack) g.player.consumables = { bomb: 1, teleport_scroll: 1, revive_token: 1 };
        g.updateStatsUI();
    }, { cls, companions, touch, manualUlt, withPack });
    await page.waitForSelector('.hud', { timeout: 10000 });
    await page.waitForTimeout(200);
}

try {
    // =========================================================================
    // 1. Desktop 1280x800: Role Swapping, Companion Direct Control, Adaptive Belt,
    //    Dark-Dungeon Follow Catch-Up, Stealth Preservation, Search Mode + Incident Dialogue, Save/Resume
    // =========================================================================
    const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await deskCtx.newPage();
    page.on('pageerror', e => errors.push('desktop pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('desktop console: ' + m.text()); });

    await startPartyRun(page, { cls: 'warrior', companions: ['wolf', 'drake', 'golem'], touch: 'off', manualUlt: true, withPack: true });

    // Click [data-lead-cid="wolf"] -> Wolf becomes Leader, Focus camera dead-centers on Wolf, adaptive Belt mounts
    await page.locator('[data-lead-cid="wolf"]').click();
    await page.waitForTimeout(150);
    const wolfLead = await page.evaluate(() => {
        const g = window.game;
        const wolf = g.companions().find(c => c.cid === 'wolf');
        g.render(16);
        const errX = Math.abs(((wolf.visualX + 0.5) - g.camX) - g.viewWidth / 2);
        const errY = Math.abs(((wolf.visualY + 0.5) - g.camY) - g.viewHeight / 2);
        const belt = document.querySelector('.belt');
        return {
            activeLeaderId: g.activeLeaderId,
            cameraFocused: g.cameraFocused,
            errX, errY,
            beltLeader: belt?.getAttribute('data-belt-leader'),
            hasSkill1: !!belt?.querySelector('[data-slot="ability-1"]'),
            hasUlt5: !!belt?.querySelector('[data-slot="ability-ult"]'),
            hasHeroReturn: !!document.querySelector('[data-lead-hero="belt"]') && !!document.querySelector('[data-lead-hero="vitals"]'),
        };
    });
    check(
        'Desktop: clicking Spirit Wolf switches Leader, dead-centers Focus camera, and mounts Companion Skill Belt',
        wolfLead.activeLeaderId === 'wolf' && wolfLead.cameraFocused && wolfLead.errX < 0.05 && wolfLead.errY < 0.05 &&
            wolfLead.beltLeader === 'wolf' && wolfLead.hasSkill1 && wolfLead.hasUlt5 && wolfLead.hasHeroReturn,
        wolfLead
    );

    if (shotsDir) await page.screenshot({ path: join(shotsDir, 'party-companion-leader-1280.png') });

    // Direct Companion movement, manual Pounce (1), manual Alpha Howl (5), HP potion healing Wolf, Hero-only shrine refusal, knockdown auto-return
    const directPlay = await page.evaluate(() => {
        const g = window.game;
        const wolf = g.companions().find(c => c.cid === 'wolf');
        // Clear open 9x9 floor patch around Wolf for deterministic movement, skill, shrine, and tap-to-walk checks
        const ox = Math.max(4, Math.min(g.mapWidth - 8, wolf.x));
        const oy = Math.max(4, Math.min(g.mapHeight - 8, wolf.y));
        for (let y = oy - 3; y <= oy + 3; y++) {
            for (let x = ox - 3; x <= ox + 3; x++) {
                g.map[y][x] = 1;
                g.fog[y][x] = 2;
            }
        }
        g.enemies = [];
        g.shrines = [];
        g.chests = [];
        g.captives = [];
        wolf.x = ox; wolf.y = oy; wolf.visualX = ox; wolf.visualY = oy;
        g.player.x = ox - 2; g.player.y = oy; g.player.visualX = ox - 2; g.player.visualY = oy;
        g.companions().filter(c => c !== wolf).forEach((c, i) => {
            c.x = ox - 2; c.y = oy + i + 1; c.visualX = c.x; c.visualY = c.y;
        });

        // Move Wolf east via executeTurn
        g.executeTurn(1, 0);
        const movedEast = wolf.x === ox + 1 && wolf.y === oy;

        // Place target 2 tiles east of Wolf and fire Pounce (1) + Alpha Howl (5)
        const foe = {
            name: 'Goblin', x: wolf.x + 2, y: wolf.y, visualX: wolf.x + 2, visualY: wolf.y,
            hp: 90, maxHp: 90, atk: 4, def: 0, ai: 'melee', dying: false, aware: true, statuses: [],
        };
        g.enemies = [foe];
        const skillUsed = g.useActiveLeaderSkill();
        const foeDamagedBySkill = foe.hp < 90 && wolf.skillCd > 0;
        wolf.gauge = 100;
        const ultUsed = g.useActiveLeaderUltimate();
        const ultConsumedGauge = ultUsed && wolf.gauge === 0;

        // Drink HP potion as Wolf -> heals Wolf, NOT Hero
        wolf.hp = Math.max(10, wolf.maxHp - 40);
        const wolfHpBefore = wolf.hp;
        const heroHpBefore = g.player.hp = Math.max(10, g.player.maxHp - 30);
        g.player.potions.hp = 2;
        g.usePotion('hp');
        const potionHealedWolf = wolf.hp > wolfHpBefore && g.player.hp === heroHpBefore && g.player.potions.hp === 1;

        // Hero-only Blood Altar refuses Companion Leader cleanly
        g.shrines = [{ x: wolf.x, y: wolf.y + 1, type: 'blood', used: false }];
        const shrineRes = g.processCompanionAction(wolf, wolf.x, wolf.y + 1);
        const shrineRefused = shrineRes === false && g.shrines[0].used === false;

        // Knock down active Companion Leader -> auto-returns control to Hero with Focus locked
        g.damageCompanion(wolf, 9999, 'test');
        const returnedToHero = wolf.down === true && g.activeLeaderId === 'hero' && g.cameraFocused === true;

        // Revive Wolf for subsequent tests
        wolf.down = false; wolf.hp = wolf.maxHp; wolf.gauge = 50;
        g.updateStatsUI();
        return { movedEast, skillUsed, foeDamagedBySkill, ultUsed, ultConsumedGauge, potionHealedWolf, shrineRefused, returnedToHero };
    });
    check(
        'Desktop: Companion Leader moves, fires Pounce (1) & Alpha Howl (5), drinks HP potion, refuses Hero-only altar, and auto-returns to Hero on knockdown',
        directPlay.movedEast && directPlay.skillUsed && directPlay.foeDamagedBySkill && directPlay.ultUsed && directPlay.ultConsumedGauge &&
            directPlay.potionHealedWolf && directPlay.shrineRefused && directPlay.returnedToHero,
        directPlay
    );

    // Hotkey V cycles Leader and works even when Health Hub is collapsed!
    await page.locator('[data-vitals-toggle]').click();
    await page.waitForTimeout(100);
    await page.keyboard.press('v');
    await page.waitForTimeout(120);
    const collapsedCycle = await page.evaluate(() => ({
        collapsed: document.querySelector('.vitals')?.classList.contains('vitals--collapsed'),
        activeLeaderId: window.game.activeLeaderId,
        beltLeader: document.querySelector('.belt')?.getAttribute('data-belt-leader'),
        partyControlsVisible: !!document.querySelector('.party-controls'),
    }));
    await page.locator('[data-leader-cycle]').click();
    await page.waitForTimeout(100);
    const secondCycle = await page.evaluate(() => window.game.activeLeaderId);
    await page.locator('[data-vitals-toggle]').click(); // re-expand
    await page.waitForTimeout(100);
    check(
        'Desktop: collapsed Health Hub keeps V hotkey & .party-controls cycling Leader cleanly',
        collapsedCycle.collapsed && collapsedCycle.activeLeaderId === 'wolf' && collapsedCycle.beltLeader === 'wolf' &&
            collapsedCycle.partyControlsVisible && secondCycle === 'drake',
        { collapsedCycle, secondCycle }
    );

    // Follow Mode dark-dungeon catch-up (> 12 tiles) & Rogue Smoke Bomb stealth preservation
    const followDarkStealth = await page.evaluate(() => {
        const g = window.game;
        g.setLeader('hero', { immediate: true });
        g.setPartyMode('follow');
        g.darknessFloor = true;
        const wolf = g.companions().find(c => c.cid === 'wolf');
        // Open floor for testing
        const px = g.player.x, py = g.player.y;
        const farX = px > g.mapWidth / 2 ? 4 : g.mapWidth - 5;
        const farY = py > g.mapHeight / 2 ? 4 : g.mapHeight - 5;
        g.map[farY][farX] = 1;
        wolf.x = farX; wolf.y = farY; wolf.visualX = farX; wolf.visualY = farY;
        const distBefore = Math.max(Math.abs(wolf.x - px), Math.abs(wolf.y - py));
        g.waitTurn();
        const distAfter = Math.max(Math.abs(wolf.x - px), Math.abs(wolf.y - py));

        // Stealth check: Rogue in smoke with Wolf next to Hero must not wake searching enemy
        g.player.classType = 'rogue';
        g.smokeClouds = [{ x: px, y: py, turns: 3 }];
        const ex = px + 2 < g.mapWidth - 1 ? px + 2 : px - 2;
        g.map[py][ex] = 1; g.map[py][px + Math.sign(ex - px)] = 1;
        wolf.x = px + Math.sign(ex - px); wolf.y = py;
        const searcher = {
            name: 'Orc', x: ex, y: py, visualX: ex, visualY: py,
            hp: 40, maxHp: 40, atk: 5, def: 0, ai: 'melee', dying: false, aware: false,
            search: { x: px, y: py, wait: 3 }, statuses: [],
        };
        g.enemies = [searcher];
        g.updateFOV();
        g.updateEnemyAwareness(searcher);
        const stealthPreserved = searcher.aware === false && !!searcher.search;
        g.player.classType = 'warrior';
        g.smokeClouds = [];
        return { distBefore, distAfter, stealthPreserved };
    });
    check(
        'Desktop: Follow mode catches up >12-tile follower on dark floor and preserves Rogue Smoke Bomb stealth',
        followDarkStealth.distBefore > 12 && followDarkStealth.distAfter <= 3 && followDarkStealth.stealthPreserved,
        followDarkStealth
    );

    // Search Mode toggle (G / button) + Dark-Floor Smart Incident Camera Jump + PartyAlertBanner + activeMs pause + Option 1 anti-spam + Switch/Dismiss/Follow + Save/Resume
    await page.locator('[data-party-mode]').click();
    await page.waitForTimeout(120);
    const searchTrigger = await page.evaluate(() => {
        const g = window.game;
        g.darknessFloor = true;
        g.setLeader('hero', { immediate: true });
        const wolf = g.companions().find(c => c.cid === 'wolf');
        // Put Wolf in a dark distant room and carve a 7x7 chamber around Wolf
        const wx = g.player.x > g.mapWidth / 2 ? 8 : g.mapWidth - 9;
        const wy = g.player.y > g.mapHeight / 2 ? 8 : g.mapHeight - 9;
        for (let y = wy - 3; y <= wy + 3; y++) {
            for (let x = wx - 3; x <= wx + 3; x++) {
                g.map[y][x] = 1;
            }
        }
        wolf.x = wx; wolf.y = wy; wolf.visualX = wx; wolf.visualY = wy;
        wolf.hp = wolf.maxHp;
        g._alertMemory = {};
        g.partyAlertQueue = [];
        g.partyAlert = null;
        g.enemies = [{
            name: 'Crypt Stalker', x: wx + 1, y: wy, visualX: wx + 1, visualY: wy,
            hp: 50, maxHp: 50, atk: 12, def: 0, ai: 'melee', dying: false, aware: true, statuses: [],
        }];
        g.updateFOV();
        g.damageCompanion(wolf, 14, 'Crypt Stalker', g.enemies[0]);
        const surfaced = g.surfaceNextPartyAlert();
        g.render(16);
        return {
            partyMode: g.partyMode,
            alertOpen: !!surfaced && !!g.partyAlert,
            alertMember: g.partyAlert?.memberId,
            alertKind: g.partyAlert?.kind,
            camCenteredOnWolf: Math.abs((g.camX + g.viewWidth / 2) - (wx + 0.5)) < 0.2 && Math.abs((g.camY + g.viewHeight / 2) - (wy + 0.5)) < 0.2,
            wolfTileLit: g.fog[wy][wx] === 2,
            activeMsBefore: g.runStats.activeMs,
        };
    });
    await page.waitForTimeout(300);
    const alertUi = await page.evaluate(() => ({
        bannerVisible: !!document.querySelector('.party-alert'),
        role: document.querySelector('.party-alert')?.getAttribute('role'),
        activeMsAfter: window.game.runStats.activeMs,
        canActDuringAlert: window.game.canAct(),
    }));
    check(
        'Desktop: Search mode incident opens illuminated dark-floor camera jump & PartyAlertBanner while freezing activeMs and movement',
        searchTrigger.partyMode === 'search' && searchTrigger.alertOpen && searchTrigger.alertMember === 'wolf' &&
            searchTrigger.camCenteredOnWolf && searchTrigger.wolfTileLit &&
            alertUi.bannerVisible && alertUi.role === 'alertdialog' && !alertUi.canActDuringAlert &&
            alertUi.activeMsAfter === searchTrigger.activeMsBefore,
        { searchTrigger, alertUi }
    );

    if (shotsDir) await page.screenshot({ path: join(shotsDir, 'party-dark-alert-1280.png') });

    // Esc dismisses alert (does NOT open Pause), suppresses repeat non-critical hit, opens critical <=35% HP, Enter switches Leader!
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
    const afterEscAndCrit = await page.evaluate(() => {
        const g = window.game;
        const wolf = g.companions().find(c => c.cid === 'wolf');
        const pausedAfterEsc = g.paused;
        const alertCleared = g.partyAlert === null && g.cameraFocused === true;
        // Second non-critical hit in same fight -> suppressed!
        wolf.hp = Math.round(wolf.maxHp * 0.72);
        g.damageCompanion(wolf, 5, 'Crypt Stalker');
        const repeatAlert = g.surfaceNextPartyAlert();
        // Critical hit dropping <= 35% HP -> opens critical alert!
        wolf.hp = Math.round(wolf.maxHp * 0.30);
        g.damageCompanion(wolf, 5, 'Crypt Stalker');
        const critAlert = g.surfaceNextPartyAlert();
        return { pausedAfterEsc, alertCleared, repeatSuppressed: repeatAlert === null, critKind: critAlert?.kind };
    });
    await page.waitForTimeout(100);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
    const afterAccept = await page.evaluate(() => ({
        activeLeaderId: window.game.activeLeaderId,
        alertCleared: window.game.partyAlert === null,
        cameraFocused: window.game.cameraFocused,
        beltLeader: document.querySelector('.belt')?.getAttribute('data-belt-leader'),
    }));
    check(
        'Desktop: Esc dismisses alert without Pause, Option 1 suppresses repeat hit, escalates critical HP, and Enter switches Leader to Wolf',
        !afterEscAndCrit.pausedAfterEsc && afterEscAndCrit.alertCleared && afterEscAndCrit.repeatSuppressed && afterEscAndCrit.critKind === 'critical' &&
            afterAccept.activeLeaderId === 'wolf' && afterAccept.alertCleared && afterAccept.cameraFocused && afterAccept.beltLeader === 'wolf',
        { afterEscAndCrit, afterAccept }
    );

    // Save & resumeRun round-trip preserves activeLeaderId & partyMode
    const saveRoundTrip = await page.evaluate(() => {
        const g = window.game;
        g.setLeader('wolf', { immediate: true });
        g.setPartyMode('search');
        g.saveAutosave();
        g.activeLeaderId = 'hero';
        g.partyMode = 'follow';
        const resumed = g.resumeRun();
        g.ui.closeAllModals();
        g.transition = null;
        return { resumed, activeLeaderId: g.activeLeaderId, partyMode: g.partyMode };
    });
    check(
        'Desktop: saveAutosave & resumeRun preserve activeLeaderId and partyMode',
        saveRoundTrip.resumed && saveRoundTrip.activeLeaderId === 'wolf' && saveRoundTrip.partyMode === 'search',
        saveRoundTrip
    );

    // Follow button inside alert recalls party to follow mode
    await page.evaluate(() => {
        const g = window.game;
        g.setLeader('wolf', { immediate: true });
        g.setPartyMode('search');
        g._alertMemory = {};
        g.recordPartyIncident('hero', 'attacked', { reason: 'Warrior is under attack!', x: g.player.x, y: g.player.y });
        g.surfaceNextPartyAlert();
    });
    await page.waitForTimeout(120);
    await page.locator('[data-alert-follow]').click();
    await page.waitForTimeout(120);
    const afterAlertFollow = await page.evaluate(() => ({
        partyMode: window.game.partyMode,
        alertCleared: window.game.partyAlert === null,
        cameraFocused: window.game.cameraFocused,
    }));
    check(
        'Desktop: Follow button in PartyAlertBanner recalls party to follow mode and clears alert',
        afterAlertFollow.partyMode === 'follow' && afterAlertFollow.alertCleared && afterAlertFollow.cameraFocused,
        afterAlertFollow
    );

    // Review fix #1: clicking HUD [data-party-mode] & [data-camera-focus] while partyAlert is open matches G & Z cleanly
    await page.evaluate(() => {
        const g = window.game;
        g.setLeader('wolf', { immediate: true });
        g.setPartyMode('search');
        g._alertMemory = {};
        g.recordPartyIncident('hero', 'attacked', { reason: 'Warrior hit!', x: g.player.x, y: g.player.y });
        g.surfaceNextPartyAlert();
    });
    await page.waitForTimeout(100);
    await page.locator('[data-party-mode]').click();
    await page.waitForTimeout(100);
    const afterHudModeBtn = await page.evaluate(() => ({
        partyMode: window.game.partyMode,
        alertCleared: window.game.partyAlert === null,
        cameraFocused: window.game.cameraFocused,
    }));
    await page.evaluate(() => {
        const g = window.game;
        g.setPartyMode('search');
        g._alertMemory = {};
        g.recordPartyIncident('hero', 'attacked', { reason: 'Warrior hit again!', x: g.player.x, y: g.player.y });
        g.surfaceNextPartyAlert();
    });
    await page.waitForTimeout(100);
    await page.locator('[data-camera-focus]').click();
    await page.waitForTimeout(100);
    const afterHudFocusBtn = await page.evaluate(() => ({
        alertCleared: window.game.partyAlert === null,
        cameraFocused: window.game.cameraFocused,
        canAct: window.game.canAct(),
    }));
    check(
        'Desktop: clicking [data-party-mode] and [data-camera-focus] during partyAlert dismisses alert and restores camera cleanly',
        afterHudModeBtn.partyMode === 'follow' && afterHudModeBtn.alertCleared && afterHudModeBtn.cameraFocused &&
            afterHudFocusBtn.alertCleared && afterHudFocusBtn.cameraFocused && afterHudFocusBtn.canAct,
        { afterHudModeBtn, afterHudFocusBtn }
    );

    await deskCtx.close();

    // =========================================================================
    // 2. Mobile Portrait 360x740 & Short Landscape (800x360, 667x375):
    //    5 Companions, Companion Belt, .party-controls, and open .party-alert
    //    have >= 44x44px touch targets and ZERO overlap with all HUD chrome!
    // =========================================================================
    const checkResponsiveViewport = async (label, w, h, shotName = '', companions = ['wolf', 'drake', 'golem', 'wisp', 'nyx']) => {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w <= 820 });
        const p = await ctx.newPage();
        p.on('pageerror', e => errors.push(`${label} pageerror: ` + e.message));
        p.on('console', m => { if (m.type() === 'error') errors.push(`${label} console: ` + m.text()); });

        await startPartyRun(p, {
            cls: 'warrior',
            companions,
            touch: 'on',
            manualUlt: true,
            withPack: true,
        });

        // Verify PartyChip behavior on 360x740 with 5 companions: ready chip fires ult, non-ready chip swaps Leader, [data-leader-cycle] swaps Leader
        let chipResult = { ok: true };
        if (w === 360 && companions.length >= 3) {
            await p.evaluate(() => {
                const g = window.game;
                const drake = g.companions().find(c => c.cid === 'drake');
                drake.gauge = 40; // non-ready -> tapping swaps Leader!
                g.updateStatsUI();
            });
            await p.waitForTimeout(120);
            await p.locator('.party__chip[data-cid="drake"]').click();
            await p.waitForTimeout(120);
            const swappedViaChip = await p.evaluate(() => window.game.activeLeaderId === 'drake');

            // Ready wolf chip fires ultimate without swapping Leader away from Drake
            await p.evaluate(() => {
                window.__wolfUltFired = 0;
                const g = window.game;
                const orig = g.fireCompanionUltimate.bind(g);
                g.fireCompanionUltimate = c => { const r = orig(c); if (r && c && c.cid === 'wolf') window.__wolfUltFired++; return r; };
            });
            await p.locator('.party__chip[data-cid="wolf"]').click();
            await p.waitForTimeout(120);
            const readyChipFired = await p.evaluate(() => window.__wolfUltFired === 1 && window.game.activeLeaderId === 'drake');
            chipResult = { ok: swappedViaChip && readyChipFired, swappedViaChip, readyChipFired };
        } else {
            await p.locator('[data-leader-cycle]').click();
            await p.waitForTimeout(120);
        }

        // Open PartyAlertBanner in Search mode and measure EVERY HUD box!
        await p.evaluate(() => {
            const g = window.game;
            g.setPartyMode('search');
            const targetId = g.activeLeaderId === 'hero' ? 'wolf' : 'hero';
            g._alertMemory = {};
            g.recordPartyIncident(targetId, 'attacked', { reason: `${targetId === 'hero' ? 'Warrior' : 'Spirit Wolf'} is under attack (-18 HP)!`, x: g.player.x, y: g.player.y });
            g.surfaceNextPartyAlert();
            g.render(16);
        });
        await p.waitForTimeout(150);

        if (shotsDir && shotName) await p.screenshot({ path: join(shotsDir, shotName) });

        const metrics = await p.evaluate(() => {
            const vw = window.innerWidth, vh = window.innerHeight;
            const rect = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
            const hit = (a, b) => !!(a && b && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1);
            const vitals = rect('.vitals');
            const minimap = rect('.stage__minimap');
            const zoom = rect('.zoom-controls');
            const partyCtrl = rect('.party-controls');
            const pad = rect('.pad');
            const belt = rect('.belt');
            const pack = rect('.pack-strip');
            const alert = rect('.party-alert');
            const top = rect('.topbar__where');
            const topAct = rect('.topbar__actions');
            const pBtns = [...document.querySelectorAll('.party-ctrl-btn')].map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
            const aBtns = [...document.querySelectorAll('.party-alert__btn')].map(b => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
            const inView = b => !!b && b.l >= 0 && b.t >= 0 && b.r <= vw + 1 && b.b <= vh + 1;
            const centerPt = { l: vw / 2 - 14, t: vh / 2 - 14, r: vw / 2 + 14, b: vh / 2 + 14 };
            return {
                vw, vh, vitals, minimap, zoom, partyCtrl, pad, belt, pack, alert, pBtns, aBtns,
                partyCtrlOk: inView(partyCtrl) && pBtns.length === 2 && pBtns.every(b => b.w >= 44 && b.h >= 44) &&
                    !hit(partyCtrl, vitals) && !hit(partyCtrl, minimap) && !hit(partyCtrl, zoom) && !hit(partyCtrl, pad) && !hit(partyCtrl, belt) && !hit(partyCtrl, pack) && !hit(partyCtrl, top) && !hit(partyCtrl, topAct),
                alertOk: inView(alert) && aBtns.length === 3 && aBtns.every(b => b.w >= 44 && b.h >= 44) &&
                    !hit(alert, vitals) && !hit(alert, minimap) && !hit(alert, zoom) && !hit(alert, partyCtrl) && !hit(alert, pad) && !hit(alert, belt) && !hit(alert, pack) && !hit(alert, centerPt),
            };
        });
        check(
            `${label} (${w}x${h}, 5 companions + pack + Companion Belt + open PartyAlertBanner): >=44px touch targets & ZERO overlap with HUD or centered alerted character`,
            chipResult.ok && metrics.partyCtrlOk && metrics.alertOk,
            { chipResult, metrics }
        );
        await ctx.close();
    };

    await checkResponsiveViewport('Mobile Portrait', 360, 740, 'party-portrait-alert-360.png');
    await checkResponsiveViewport('Mobile Portrait 2-PartyRow', 360, 740, '', ['wolf', 'drake']);
    await checkResponsiveViewport('Wide Touch Tablet', 1024, 768);
    await checkResponsiveViewport('Short Landscape', 800, 360, 'party-landscape-alert-800.png');
    await checkResponsiveViewport('Compact Landscape', 667, 375);

    check('Zero console/page errors across all Party E2E viewports', errors.length === 0, errors);
} finally {
    await browser.close();
}

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
