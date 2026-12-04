// Phase 5 Task 1: motion foundation — Reduce Motion in combat, timelines, cancel on run end (spec 5.11). Dev server :5173.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);

await run(() => {
    const g = window.game;
    g.settings.showHowToPlay = false;
    window.__start = (cls = 'warrior') => {
        g.meta.lastLoadout = { [cls]: { passive: null, actives: cls === 'warrior' ? ['whirlwind'] : [] } };
        g.meta.skills.whirlwind = Math.max(1, g.meta.skills.whirlwind || 0);
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.enemies = []; g.allies = [];
        const p = g.player; p.mp = p.maxMp; p.skillCooldown = 0;
        for (let y = p.y - 3; y <= p.y + 3; y++) for (let x = p.x - 3; x <= p.x + 3; x++) { g.map[y][x] = 1; g.fog[y][x] = 2; }
        return p;
    };
    window.__dummy = (dx, dy, hp = 100000) => {
        const p = g.player, x = p.x + dx, y = p.y + dy;
        const e = { x, y, visualX: x, visualY: y, name: 'Dummy', hp, maxHp: hp, atk: 0, def: 0, xpReward: 0, icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [{ type: 'stun', turns: 9 }], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: hp, ghostDelay: 0, dying: false, deathTimer: 0 };
        g.enemies.push(e); return e;
    };
});

// (a) Reduce Motion: no shake, no hit-stop
let r = await run(() => {
    const g = window.game; g.settings.reduceMotion = true;
    window.__start(); window.__dummy(1, 0); window.__dummy(0, 1, 1);
    g.cameraShake.intensity = 0; g.hitStopTimer = 0;
    g.useSkill();
    if (g.hitStop) g.hitStop(90);
    g.triggerCameraShake(20, 200);
    const out = { shake: g.cameraShake.intensity, stop: g.hitStopTimer, calm: g.calmMotion ? g.calmMotion() : null };
    g.settings.reduceMotion = false;
    return out;
});
check('Reduce Motion: no camera shake or hit-stop from skills and kills', r.calm === true && r.shake === 0 && r.stop === 0, JSON.stringify(r));

// (b) hit-stop clamps to 50-110
r = await run(() => { const g = window.game; if (!g.hitStop) return null; g.hitStop(500); const hi = g.hitStopTimer; g.hitStop(10); return { hi, lo: g.hitStopTimer }; });
check('hit-stop clamps to 50-110 ms', !!r && r.hi === 110 && r.lo === 50, JSON.stringify(r));

// (c) particle counts halve when calm
r = await run(() => { const g = window.game; if (!g.particleCount) return null; const n = g.particleCount(8); g.settings.reduceMotion = true; const c = g.particleCount(8); g.settings.reduceMotion = false; return { n, c }; });
check('particle counts halve under Reduce Motion', !!r && r.n === 8 && r.c === 4, JSON.stringify(r));

// (d) timeline length
r = await run(() => { const g = window.game; return g.playTimeline ? g.playTimeline([{ at: 0, run: () => {} }, { at: 400, run: () => {} }]) : null; });
check('playTimeline returns its length', r === 400, String(r));

// (e) cancelVisuals stops pending steps and clears the layer
r = await run(async () => {
    const g = window.game; if (!g.playTimeline || !g.cancelVisuals) return null;
    window.__ran = false;
    g.playTimeline([{ at: 300, run: () => { window.__ran = true; } }]);
    g.addWorldFX('<circle r="5"/>', 5000);
    g.cancelVisuals();
    await new Promise(res => setTimeout(res, 400));
    return { ran: window.__ran, nodes: g.fxWorld.childNodes.length };
});
check('cancelVisuals: pending steps never run, no orphan nodes', !!r && r.ran === false && r.nodes === 0, JSON.stringify(r));

// (f) a new run cancels the old run's visuals
r = await run(async () => {
    const g = window.game; if (!g.playTimeline) return null;
    window.__ran2 = false;
    g.playTimeline([{ at: 300, run: () => { window.__ran2 = true; } }]);
    window.__start();
    await new Promise(res => setTimeout(res, 400));
    return { ran: window.__ran2 };
});
check('starting a run cancels the previous run\'s visuals', !!r && r.ran === false, JSON.stringify(r));

// (g) fxDash fades instead of sliding under Reduce Motion
r = await run(() => {
    const g = window.game; if (!g.fxDash) return null;
    window.__start(); g.cancelVisuals();
    g.settings.reduceMotion = true; g.fxDash({ x: 1, y: 1 }, { x: 4, y: 1 }, '#fff', 300);
    const calm = { fade: g.fxWorld.querySelectorAll('.fx-fade-dash').length, after: g.fxWorld.querySelectorAll('.fx-afterimage').length };
    g.settings.reduceMotion = false; g.cancelVisuals(); g.fxDash({ x: 1, y: 1 }, { x: 4, y: 1 }, '#fff', 300);
    const full = { after: g.fxWorld.querySelectorAll('.fx-afterimage').length };
    return { calm, full };
});
check('fxDash: fade under Reduce Motion, afterimages otherwise', !!r && r.calm.fade > 0 && r.calm.after === 0 && r.full.after >= 3, JSON.stringify(r));

// a timeline step that throws doesn't break the game
r = await run(async () => {
    const g = window.game; if (!g.playTimeline) return null;
    g.playTimeline([{ at: 0, run: () => { throw new Error('boom'); } }, { at: 20, run: () => { window.__after = true; } }]);
    await new Promise(res => setTimeout(res, 80));
    return { after: window.__after === true };
});
check('a throwing timeline step is contained', !!r && r.after, JSON.stringify(r));

// ---------- Final review fixes ----------
// I1: Reduce Motion: blink/dash/leap skills move the hero sprite instantly (no slide)
r = await run(async () => {
    const g = window.game, out = {};
    const { SKILL_DB } = await import('/src/game/skillData.js');
    for (const id of ['blink', 'charge', 'disengage', 'shadowstep', 'death_mark']) {
        const cls = SKILL_DB[id].cls, ult = SKILL_DB[id].kind === 'ultimate';
        g.meta.skills[id] = 1; g.meta.lastLoadout = { [cls]: { passive: null, actives: ult ? [] : [id] } };
        window.__start(cls); g.settings.reduceMotion = true; g.setStartingLevel(12);
        if (!ult) { g.loadout.actives[0] = id; g.loadout.tiers[id] = 1; }
        g.refreshSkillCooldowns();
        const p = g.player; p.mp = p.maxMp; p.skillCooldown = 0; p.ultimateCooldown = 0;
        window.__dummy(id === 'charge' ? 3 : id === 'disengage' ? 1 : 2, 0, id === 'death_mark' ? 1 : 100000);
        const fx = p.x, fy = p.y;
        ult ? g.useUltimate() : g.useSkill();
        out[id] = { moved: p.x !== fx || p.y !== fy, snapped: p.visualX === p.x && p.visualY === p.y };
    }
    g.settings.reduceMotion = false;
    return out;
});
check('Reduce Motion: Blink, Charge, Disengage, Shadowstep and Death Mark move the hero without a slide', Object.values(r).every(v => v.moved && v.snapped), JSON.stringify(r));

// I2: squash and ❗ timings survive a reload (wall clock, not the page clock)
r = await run(async () => {
    const g = window.game;
    window.__start(); g.player.squashUntil = undefined;
    const real = performance.now.bind(performance);
    performance.now = () => real() + 3600000; // an hour into the session
    try { g.heroSquash(100); const e = window.__dummy(1, 0); e.aware = false; g.triggerHitFlash(e); g.saveAutosave(); }
    finally { performance.now = real; } // a fresh page load: the page clock restarts
    g.resumeRun();
    await new Promise(res => setTimeout(res, 250)); // longer than the 100 ms squash
    const now = g.fxNow ? g.fxNow() : performance.now();
    return { squash: g.player.squashUntil > now, alert: g.enemies.some(e => e.alertUntil > now + 2000) };
});
check('after Continue, the hero is not stuck squashed and enemies are not stuck alert', !r.squash && !r.alert, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
