// Companions Phase 1, Task 9: HUD rows, gauge button, downed state, canvas bars. Dev server :5173.
import { chromium } from 'playwright-core';

const SHOTS = process.env.SHOTS || 'C:/Users/Admin/AppData/Local/Temp/claude/s/422592276439/scratchpad';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);
const settle = () => page.waitForTimeout(250);

await run(() => {
    const g = window.game;
    g.settings.showHowToPlay = false;
    g.meta.party = ['wolf']; g.meta.partySlots = 1;
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.allies.push({ type: 'pet', name: 'Skeleton', icon: '💀', color: '#aaa', x: g.player.x, y: g.player.y, visualX: g.player.x, visualY: g.player.y, turnsLeft: 5 });
    g.updateStatsUI();
});
await settle();

// Row content
let r = await run(() => {
    const g = window.game; const c = g.companions()[0];
    const hud = document.querySelector('.hud');
    return { text: hud ? hud.innerText : '', hp: c.maxHp, rows: document.querySelectorAll('.hud .party__row').length, hudAlly: JSON.stringify(g.hudAllyDebug ? g.hudAllyDebug() : null) };
});
check('HUD shows wolf HP text', /Wolf/.test(r.text) && new RegExp(`${r.hp}\\s*/\\s*${r.hp}`).test(r.text), r.text.slice(0, 300));
check('HUD shows Lv and loyalty word', /Lv 1/.test(r.text) && /Content/.test(r.text), r.text.slice(0, 300));
check('only companions get party rows', r.rows === 1, String(r.rows));

// Loyalty words
r = await run(() => { const g = window.game; const c = g.companions()[0]; c.affection = 90; g.updateStatsUI(); return 0; });
await settle();
check('Devoted shown', /Devoted/.test(await page.locator('.hud').innerText()));
await run(() => { const g = window.game; g.companions()[0].affection = 10; g.updateStatsUI(); });
await settle();
check('Sulking shown', /Sulking/.test(await page.locator('.hud').innerText()));
await run(() => { const g = window.game; g.companions()[0].affection = 60; g.updateStatsUI(); });

// Gauge: not full -> no button
await run(() => { const g = window.game; const c = g.companions()[0]; c.level = 6; c.gauge = 40; g.settings.manualCompanionUlt = true; g.updateStatsUI(); });
await settle();
check('no ultimate button while gauge not full', await page.locator('.party__ult').count() === 0);
// Auto mode with full gauge: no button
await run(() => { const g = window.game; g.settings.manualCompanionUlt = false; g.companions()[0].gauge = 100; g.updateStatsUI(); });
await settle();
check('no ultimate button in auto mode', await page.locator('.party__ult').count() === 0);
check('full gauge glows (class)', await page.locator('.party__gauge--full').count() === 1);
// Manual + full: button
await run(() => { const g = window.game; g.settings.manualCompanionUlt = true; g.updateStatsUI(); });
await settle();
check('ultimate button present', await page.locator('.party__ult').count() === 1);
check('button label', /Ultimate ready \(C\)/.test(await page.locator('.party__ult').innerText()));
await page.screenshot({ path: SHOTS + '/companion-hud-1280.png' });
const box = await page.locator('.party__ult').boundingBox();
check('button >= 44px tall', box && box.height >= 44, JSON.stringify(box));
await run(() => { window.__fired = 0; const g = window.game; const o = g.fireCompanionUltimate.bind(g); g.fireCompanionUltimate = (c) => { const v = o(c); if (v) window.__fired++; return v; }; });
// need an enemy in range for effects; just click
await page.locator('.party__ult').click();
await settle();
r = await run(() => ({ fired: window.__fired, gauge: window.game.companions()[0].gauge }));
check('clicking fires the ultimate', r.fired === 1 && r.gauge === 0, JSON.stringify(r));
check('button gone after firing', await page.locator('.party__ult').count() === 0);

// Downed
await run(() => { const g = window.game; const c = g.companions()[0]; g.damageCompanion(c, 9999, 'test'); g.updateStatsUI(); });
await settle();
check('downed shows Knocked down', /Knocked down/.test(await page.locator('.hud').innerText()));
await page.screenshot({ path: SHOTS + '/companion-hud-down-1280.png' });

// Gauge button hidden when down even if full
await run(() => { const g = window.game; g.companions()[0].gauge = 100; g.updateStatsUI(); });
await settle();
check('no ultimate button while knocked down', await page.locator('.party__ult').count() === 0);

// Canvas render does not throw with downed + evolved + wyrm
r = await run(() => {
    const g = window.game; const c = g.companions()[0];
    try { g.render(); c.down = true; g.render(); c.down = false; c.hp = c.maxHp; g.companionState(c.cid).tier = 3; g.render(); c.wyrmTurns = 2; g.render(); return 'ok'; } catch (e) { return String(e); }
});
check('render handles downed/evolved', r === 'ok', r);

// Bleed glyph in source and killer alias
r = await run(async () => {
    const g = window.game;
    const e = g.enemies[0];
    if (e) { g.applyStatus(e, 'bleed', 3, {}); try { g.render(); } catch (x) { return String(x); } }
    g.lastAttacker = 'bleed';
    return 'ok';
});
check('render with bleeding enemy ok', r === 'ok', r);

// Mobile 360x740
await page.setViewportSize({ width: 360, height: 740 });
await run(() => { const g = window.game; const c = g.companions()[0]; c.down = false; c.hp = c.maxHp; c.gauge = 100; g.settings.touchControls = 'on'; g.updateStatsUI(); });
await settle();
const mob = await run(() => {
    const rect = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    return { ult: rect('.party__ult'), pad: rect('.pad'), belt: rect('.belt'), minimap: rect('.stage__minimap'), vit: rect('.vitals') };
});
const hit = (a, b) => a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
check('ult button exists on mobile', !!mob.ult, JSON.stringify(mob));
check('ult button >= 44px on mobile', mob.ult && (mob.ult.b - mob.ult.t) >= 44, JSON.stringify(mob.ult));
check('ult button clear of pad/belt/minimap', !hit(mob.ult, mob.pad) && !hit(mob.ult, mob.belt) && !hit(mob.ult, mob.minimap), JSON.stringify(mob));
await page.screenshot({ path: SHOTS + '/companion-hud-360.png' });

// ---- Fix round: party of 2 at 360x740, label (C) only on the row C fires ----
await run(() => {
    const g = window.game;
    g.meta.companions = { ...g.meta.companions, drake: { unlocked: true, tier: 1, bondXp: 0 } };
    g.meta.party = ['wolf', 'drake']; g.meta.partySlots = 2; g.settings.manualCompanionUlt = true; g.settings.touchControls = 'on';
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.companions().forEach(c => { c.level = 6; c.gauge = 100; });
    g.updateStatsUI();
});
await settle();
let labels = await page.locator('.party__ult').allInnerTexts();
check('two ready rows: exactly one says (C)', labels.length === 2 && labels.filter(t => /\(C\)/.test(t)).length === 1, JSON.stringify(labels));
check('the (C) row is the one C fires', await run(() => {
    const g = window.game; const first = g.companions().find(c => c.gauge >= 100);
    const rows = [...document.querySelectorAll('.party__row')];
    const row = rows.find(r => /\(C\)/.test(r.innerText));
    return !!row && row.innerText.includes(first.name);
}));
await run(() => { const g = window.game; g.companions()[0].gauge = 0; g.updateStatsUI(); });
await settle();
labels = await page.locator('.party__ult').allInnerTexts();
check('only second ready: it carries (C)', labels.length === 1 && /\(C\)/.test(labels[0]), JSON.stringify(labels));
await run(() => { const g = window.game; g.companions()[0].gauge = 100; g.updateStatsUI(); });
await settle();
const geo = await run(() => {
    const g = window.game; const v = document.querySelector('.vitals').getBoundingClientRect();
    const cv = document.querySelector('.stage__canvas').getBoundingClientRect();
    const ts = g.tileSize, cam = g.getCamera ? null : null;
    return { bottom: v.bottom, right: v.right, vh: window.innerHeight, canvas: [cv.width, cv.height], px: g.player.visualX, py: g.player.visualY };
});
check('vitals bottom above 45% of viewport (party of 2)', geo.bottom < geo.vh * 0.45, JSON.stringify(geo));
const ultBoxes = await page.locator('.party__ult').evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
check('compact pills still >= 44px', ultBoxes.length === 2 && ultBoxes.every(h => h >= 44), JSON.stringify(ultBoxes));
await page.screenshot({ path: SHOTS + '/companion-hud-360-party2.png' });
await run(() => { const g = window.game; g.meta.party = ['wolf']; g.meta.partySlots = 1; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; g.companions().forEach(c => { c.level = 6; c.gauge = 100; }); g.updateStatsUI(); });
await settle();
await page.screenshot({ path: SHOTS + '/companion-hud-360-party1.png' });

// ---- Final fix: a sulking companion is visible on narrow screens ----
await run(() => { const g = window.game; g.companions()[0].affection = 10; g.updateStatsUI(); });
await settle();
const sulk = await run(() => {
    const m = document.querySelector('.party__row--sulking .party__sulk');
    return { marker: !!m, label: m && m.getAttribute('aria-label'), shown: !!m && getComputedStyle(m).display !== 'none' && m.getBoundingClientRect().width > 0,
        border: getComputedStyle(document.querySelector('.party__row--sulking') || document.body).borderLeftColor };
});
check('sulking row shows a visible Sulking marker at 360px', sulk.marker && sulk.label === 'Sulking' && sulk.shown, JSON.stringify(sulk));
check('sulking row has a muted-red left border', sulk.border === 'rgb(180, 84, 84)', JSON.stringify(sulk));
await page.setViewportSize({ width: 1280, height: 800 });
await settle();
const wide = await run(() => { const m = document.querySelector('.party__sulk'); return { hidden: !m || getComputedStyle(m).display === 'none', word: /Sulking/.test((document.querySelector('.party__loyalty') || {}).textContent || '') }; });
check('wide screen: loyalty word shown, marker hidden', wide.hidden && wide.word, JSON.stringify(wide));

// ---- Phase 2 Task 7: 5 companions, desktop rows vs phone chips <= 34% viewport, risen/mini render ----
await page.setViewportSize({ width: 1280, height: 800 });
await run(() => {
    const g = window.game;
    const five = ['wolf', 'drake', 'golem', 'wisp', 'nyx'];
    for (const id of five) g.meta.companions[id] = { unlocked: true, tier: 1, bondXp: 0 };
    g.meta.partySlots = 5; g.meta.party = five;
    g.settings.manualCompanionUlt = true; g.settings.touchControls = 'off';
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.companions().forEach((c, i) => { c.level = 6; c.gauge = 100; if (i === 2) c.affection = 10; });
    g.updateStatsUI();
});
await settle();
const desk5 = await run(() => {
    const rows = [...document.querySelectorAll('.party__row')];
    const hasAll = rows.every(el => el.querySelector('.party__name') && el.querySelector('.meter') && el.querySelector('.party__gauge'));
    const ults = [...document.querySelectorAll('.party__ult')].map(el => el.innerText.trim());
    const cCount = ults.filter(t => /\(C\)/.test(t)).length;
    const cRow = rows.find(el => /\(C\)/.test(el.innerText));
    const first = window.game.companions().find(c => c.gauge >= 100);
    const sulkRow = document.querySelector('.party__row--sulking');
    return { count: rows.length, hasAll, cCount, cMatch: !!(cRow && first && cRow.innerText.includes(first.name)), sulk: !!(sulkRow && /Sulking/.test(sulkRow.innerText)) };
});
check('T7 desktop 1280x800: 5 rows with HP, gauge, name; (C) only on C target; sulking shown',
    desk5.count === 5 && desk5.hasAll && desk5.cCount === 1 && desk5.cMatch && desk5.sulk, JSON.stringify(desk5));

// Phone 360x740 with 5 companions, all full gauge + manual ultimates on
await page.setViewportSize({ width: 360, height: 740 });
await run(() => { const g = window.game; g.settings.touchControls = 'on'; g.updateStatsUI(); });
await settle();
const phone5 = await run(() => {
    const partyEl = document.querySelector('.party');
    const vitEl = document.querySelector('.vitals');
    const chips = [...document.querySelectorAll('.party__chip')];
    const pr = partyEl ? partyEl.getBoundingClientRect() : null;
    const vr = vitEl ? vitEl.getBoundingClientRect() : null;
    const rect = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const vBox = rect('.vitals'), mBox = rect('.stage__minimap'), pBox = rect('.pad'), bBox = rect('.belt');
    const overlap = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
    const sulkMarker = document.querySelector('.party__chip--sulking .party__sulk');
    const cBadges = [...document.querySelectorAll('.party__chip-key')].map(el => el.textContent.trim());
    const minTap = chips.every(c => { const b = c.getBoundingClientRect(); return b.width >= 44 && b.height >= 44; });
    const barsOk = chips.every(c => c.querySelector('.party__chip-hp') && c.querySelector('.party__chip-gauge'));
    return {
        isChips: !!(partyEl && partyEl.classList.contains('party--chips')),
        count: chips.length,
        partyPct: pr ? pr.height / window.innerHeight : 1,
        vitalsPct: vr ? vr.height / window.innerHeight : 1,
        clearOfChrome: !overlap(vBox, mBox) && !overlap(vBox, pBox) && !overlap(vBox, bBox),
        sulkShown: !!(sulkMarker && getComputedStyle(sulkMarker).display !== 'none' && sulkMarker.getBoundingClientRect().width > 0),
        cBadges,
        minTap,
        barsOk
    };
});
check('T7 phone 360x740: 5 companion chips with HP + gauge bars, >=44px tap targets, party panel <= 34% viewport, clear of minimap/pad/belt',
    phone5.isChips && phone5.count === 5 && phone5.barsOk && phone5.minTap && phone5.partyPct <= 0.34 && phone5.vitalsPct <= 0.34 && phone5.clearOfChrome, JSON.stringify(phone5));
check('T7 phone 360x740: sulking chip shows marker and only 1 chip carries (C)',
    phone5.sulkShown && phone5.cBadges.length === 1 && /\(C\)|C/.test(phone5.cBadges[0]), JSON.stringify(phone5));

// Tapping a ready chip in manual mode fires its ultimate
await run(() => {
    window.__chipFired = null;
    const g = window.game;
    const orig = g.fireCompanionUltimate.bind(g);
    g.fireCompanionUltimate = (c) => { const ok = orig(c); if (ok) window.__chipFired = c && c.cid; return ok; };
});
await page.locator('.party__chip[data-cid="golem"]').click();
await settle();
const chipClick = await run(() => ({ fired: window.__chipFired, gauge: (window.game.companions().find(c => c.cid === 'golem') || {}).gauge }));
check('T7 tapping a ready companion chip in manual mode fires its ultimate', chipClick.fired === 'golem' && chipClick.gauge === 0, JSON.stringify(chipClick));

// Final review Important #2: mobile landscape (800x360 and 667x375) with 5 companions uses chips clear of D-pad/belt/minimap
for (const [w, h] of [[800, 360], [667, 375]]) {
    await page.setViewportSize({ width: w, height: h });
    await run(() => {
        const g = window.game;
        g.companions().forEach(c => { c.level = 6; c.gauge = 100; });
        g.settings.touchControls = 'on'; g.settings.manualCompanionUlt = true;
        g.updateStatsUI();
    });
    await settle();
    const land = await run(() => {
        const partyEl = document.querySelector('.party');
        const chips = [...document.querySelectorAll('.party__chip')];
        const rect = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
        const vBox = rect('.vitals'), mBox = rect('.stage__minimap'), pBox = rect('.pad'), bBox = rect('.belt');
        const overlap = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
        const tops = [...new Set(chips.map(c => Math.round(c.getBoundingClientRect().top)))];
        return {
            isChips: !!(partyEl && partyEl.classList.contains('party--chips')),
            count: chips.length,
            singleRow: tops.length === 1,
            clearOfChrome: !overlap(vBox, mBox) && !overlap(vBox, pBox) && !overlap(vBox, bBox),
            vBox, pBox
        };
    });
    check(`FIX landscape ${w}x${h}: 5 companions render as single-row chips clear of pad/belt/minimap`,
        land.isChips && land.count === 5 && land.singleRow && land.clearOfChrome, JSON.stringify(land));
}

// Lv 50 HUD layout check on desktop (1280x800) and phone (360x740)
await page.setViewportSize({ width: 1280, height: 800 });
await run(() => {
    const g = window.game;
    g.companions().forEach(c => { c.level = 50; g.refreshCompanionStats(c); c.hp = c.maxHp; });
    g.updateStatsUI();
});
await settle();
const lv50Desktop = await run(() => ({
    lv50Rows: [...document.querySelectorAll('.party__lvl')].filter(el => el.textContent.trim() === 'Lv 50').length,
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth
}));
check('Lv 50 renders cleanly in all 5 desktop party rows without overflow', lv50Desktop.lv50Rows === 5 && lv50Desktop.sw <= lv50Desktop.cw, JSON.stringify(lv50Desktop));

await page.setViewportSize({ width: 360, height: 740 });
await run(() => {
    const g = window.game;
    g.player.titanWall = 0; g.player.statuses = [];
    g.settings.touchControls = 'on'; g.updateStatsUI();
});
await settle();
const lv50Phone = await run(() => {
    const vitals = document.querySelector('.vitals');
    const chips = [...document.querySelectorAll('.party__chip')];
    return {
        chips: chips.length,
        labelsHaveLv50: chips.every(el => /Lv 50/.test(el.getAttribute('aria-label') || '')),
        vitalsShare: vitals ? vitals.getBoundingClientRect().height / 740 : 1,
        sw: document.documentElement.scrollWidth
    };
});
check('Lv 50 renders cleanly on 360x740 phone chips within 34% vitals budget and no overflow', lv50Phone.chips === 5 && lv50Phone.labelsHaveLv50 && lv50Phone.vitalsShare <= 0.34 && lv50Phone.sw <= 360, JSON.stringify(lv50Phone));

// Canvas render handles risen allies and Sporeling Minis cleanly
const renderRisen = await run(() => {
    const g = window.game;
    const { x, y } = g.player;
    g.allies.push(
        { x: x + 1, y, visualX: x + 1, visualY: y, type: 'summon', risen: true, owner: 'sporeling', name: 'Sporeling Mini', icon: '🍄', color: '#b5655a', atk: 3, turnsLeft: 10, hitFlash: 0, knockX: 0, knockY: 0 },
        { x: x - 1, y, visualX: x - 1, visualY: y, type: 'summon', risen: true, owner: 'sporeling', name: 'Mushroom', icon: '🍄', color: '#a3b18a', atk: 4, floorLong: true, hitFlash: 0, knockX: 0, knockY: 0 }
    );
    try { g.render(); return 'ok'; } catch (e) { return String(e); }
});
check('T7 render handles risen allies and Sporeling Minis', renderRisen === 'ok', renderRisen);

check('no page errors', errors.length === 0, errors.join('; '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
