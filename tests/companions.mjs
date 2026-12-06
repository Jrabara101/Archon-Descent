// Companions Phase 1. Task 4: party joins runs, persists across floors and saves. Dev server :5173.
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
    window.__start = (cls = 'warrior') => { g.startGame(cls); g.ui.closeAllModals(); g.transition = null; return g.player; };
    window.__adj = (c) => Math.max(Math.abs(c.x - g.player.x), Math.abs(c.y - g.player.y)) === 1;
});

// ---------- Task 4: party in runs ----------
let r = await run(() => {
    const g = window.game;
    g.meta.companions = { ...g.meta.companions, drake: { unlocked: true, tier: 1, bondXp: 0 } };
    g.meta.partySlots = 2; g.meta.party = ['wolf', 'drake', 'wolf', 'bogus'];
    window.__start('warrior');
    const cs = g.companions();
    return { n: cs.length, adj: cs.every(window.__adj), wolfHp: (cs.find(c => c.cid === 'wolf') || {}).maxHp, pets: g.allies.filter(a => a.type === 'pet').length };
});
check('party of 2 spawns (sanitized)', r.n === 2, JSON.stringify(r));
check('companions adjacent to player', r.adj);
check('wolf maxHp 60', r.wolfHp === 60, JSON.stringify(r));

r = await run(async () => {
    const g = window.game;
    const { TRIALS_DB } = await import('/src/game/data.js');
    g.startTrial(TRIALS_DB[0].id); g.ui.closeAllModals(); g.transition = null;
    const n = g.companions().length;
    return n;
});
check('trial has no companions', r === 0, String(r));

r = await run(() => {
    const g = window.game;
    window.__start('warrior');
    const before = g.companions().map(c => c.affection);
    g.level++; g.generateLevel();
    const cs = g.companions();
    return { n: cs.length, adj: cs.every(window.__adj), before, after: cs.map(c => c.affection) };
});
check('floor change keeps companions adjacent', r.n === 2 && r.adj, JSON.stringify(r));
check('affection decays by 5', r.after.every((a, i) => a === r.before[i] - 5), JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    const w = g.companions().find(c => c.cid === 'wolf');
    Object.assign(w, { hp: 30, level: 4, affection: 70, gauge: 40, down: false });
    g.saveAutosave();
    const ok = g.resumeRun();
    const w2 = g.companions().find(c => c.cid === 'wolf');
    return { ok, n: g.companions().length, hp: w2.hp, level: w2.level, aff: w2.affection, gauge: w2.gauge, down: w2.down };
});
check('save/resume roundtrip', r.ok && r.n === 2 && r.hp === 30 && r.level === 4 && r.aff === 70 && r.gauge === 40 && r.down === false, JSON.stringify(r));

// Legacy pet save
r = await run(() => {
    const g = window.game;
    g.meta.party = [];
    window.__start('warrior');
    g.allies = [{ type: 'pet', name: 'Spirit Wolf', icon: '🐺', x: g.player.x + 1, y: g.player.y, atk: 6 }];
    g.saveAutosave();
    const ok = g.resumeRun();
    return { ok, comps: g.companions().map(c => c.cid), pets: g.allies.filter(a => a.type === 'pet').length };
});
check('legacy pet migrates to one wolf', r.ok && r.comps.length === 1 && r.comps[0] === 'wolf' && r.pets === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    const s = g.getShopStock();
    return { stock: [...s.supplies, ...s.foods, ...s.gear, ...s.arsenal, ...s.revives].map(i => i.id), legacy: g.allies.length };
});
check('merchant has no pet stock', !r.stock.includes('pet'), JSON.stringify(r));

// ---------- Task 5: companion combat ----------
// A clean open arena at the map centre, a chosen party, the player at the centre.
await run(() => {
    const g = window.game;
    window.__arena = (party) => {
        g.meta.companions = { ...g.meta.companions, drake: { unlocked: true, tier: 1, bondXp: 0 } };
        g.meta.partySlots = 2; g.meta.party = party;
        window.__start('warrior');
        g.level = 1; g.enemies = []; g.telegraphs = []; g.talents = []; g.relics = []; g.itemsOnGround = [];
        const cx = Math.floor(g.mapWidth / 2), cy = Math.floor(g.mapHeight / 2);
        const near = (o) => Math.abs(o.x - cx) <= 7 && Math.abs(o.y - cy) <= 7;
        for (let y = cy - 7; y <= cy + 7; y++) for (let x = cx - 7; x <= cx + 7; x++) g.map[y][x] = 1;
        g.chests = g.chests.filter(o => !near(o)); g.shrines = g.shrines.filter(o => !near(o));
        g.destructibles = g.destructibles.filter(o => !near(o));
        for (const k of Object.keys(g.trapStates)) { const [x, y] = k.split(',').map(Number); if (near({ x, y })) delete g.trapStates[k]; }
        Object.assign(g.player, { x: cx, y: cy, visualX: cx, visualY: cy, hp: 100000, maxHp: 100000, statuses: [] });
        g.placeCompanionsNearPlayer(g.companions());
        g.updateFOV();
        return { cx, cy };
    };
    window.__put = (o, x, y) => { o.x = x; o.y = y; o.visualX = x; o.visualY = y; };
    window.__foe = (x, y, extra = {}) => {
        const e = { x, y, visualX: x, visualY: y, name: 'Dummy', hp: 1000, maxHp: 1000, atk: 1, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 1000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0, ...extra };
        g.enemies.push(e); return e;
    };
});

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    const e = window.__foe(cx + 2, cy + 1, { statuses: [{ type: 'stun', turns: 99 }] }); // diagonal to the wolf
    g.waitTurn();
    return { lost: 1000 - e.hp };
});
check('T5 wolf attacks an adjacent (diagonal) enemy in one turn', r.lost > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    const e = window.__foe(cx + 2, cy + 1, { atk: 20 });
    const php = g.player.hp, whp = w.hp;
    g.waitTurn();
    return { php, after: g.player.hp, whp, wafter: w.hp, ex: e.x, ey: e.y };
});
check('T5 enemy adjacent only to the wolf hits the wolf, not the player', r.wafter < r.whp && r.after === r.php, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    w.hp = 1; w.gauge = 40; w.statuses = [{ type: 'burn', turns: 3 }];
    g.damageCompanion(w, 50, 'Dummy');
    const knocked = { down: w.down, hp: w.hp, gauge: w.gauge, st: w.statuses.length };
    const e = window.__foe(cx + 2, cy + 1, { statuses: [{ type: 'stun', turns: 99 }] });
    for (let i = 0; i < 3; i++) g.waitTurn();
    return { ...knocked, lost: 1000 - e.hp, stillDown: w.down };
});
check('T5 wolf at 1 HP hit is knocked down (hp 0, gauge 0, statuses cleared)', r.down === true && r.hp === 0 && r.gauge === 0 && r.st === 0, JSON.stringify(r));
check('T5 a downed wolf never attacks', r.lost === 0 && r.stillDown, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf', 'drake']);
    g.companions().forEach(c => g.damageCompanion(c, 100000, 'Dummy'));
    window.__foe(cx + 1, cy + 1, { atk: 30 });
    const php = g.player.hp;
    for (let i = 0; i < 5; i++) g.waitTurn();
    return { down: g.companions().map(c => c.down), lost: php - g.player.hp };
});
check('T5 both companions down: enemy still hurts the player over 5 turns', r.down.every(Boolean) && r.lost > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__arena(['wolf']);
    const w = g.companions()[0]; const hp0 = w.maxHp;
    g.grantCompanionXp(30);
    return { level: w.level, hp0, maxHp: w.maxHp };
});
check('T5 grantCompanionXp(30) levels a level-1 wolf to 2 and raises maxHp', r.level === 2 && r.maxHp > r.hp0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    w.level = 3; g.refreshCompanionStats(w); w.skillCd = 0;
    const e = window.__foe(cx + 4, cy);
    g.player.turnNo = 1;
    g.companionTurn(w);
    return { stun: g.hasStatus(e, 'stun'), cd: w.skillCd, lost: 1000 - e.hp, adj: Math.max(Math.abs(w.x - e.x), Math.abs(w.y - e.y)) };
});
check('T5 level-3 wolf Pounces an enemy 3 tiles away (stun, cd 6)', r.stun && r.cd === 6 && r.lost > 0 && r.adj === 1, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['drake']);
    const d = g.companions()[0]; window.__put(d, cx + 1, cy);
    d.level = 3; g.refreshCompanionStats(d); d.skillCd = 0;
    const a = window.__foe(cx + 3, cy), b = window.__foe(cx + 3, cy + 1), off = window.__foe(cx + 1, cy - 3);
    g.player.turnNo = 1;
    g.companionTurn(d);
    return { a: g.hasStatus(a, 'burn'), b: g.hasStatus(b, 'burn'), off: g.hasStatus(off, 'burn'), cd: d.skillCd };
});
check('T5 Cinder Breath burns the cone only (cd 5)', r.a && r.b && !r.off && r.cd === 5, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__arena(['drake']);
    const hr = g.hubRank; g.hubRank = () => 0;
    try {
        g.dropGoldAt(1, 1, 100);
        const up = g.itemsOnGround[g.itemsOnGround.length - 1].amount;
        g.companions()[0].down = true;
        g.dropGoldAt(1, 1, 100);
        const downed = g.itemsOnGround[g.itemsOnGround.length - 1].amount;
        return { up, downed };
    } finally { g.hubRank = hr; }
});
check('T5 Hoard: drake in party turns 100 gold into 110 (100 while down)', r.up === 110 && r.downed === 100, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    w.gear.weapon = { id: 'frostfang_bite', tier: 1 }; g.refreshCompanionStats(w);
    const e = window.__foe(cx + 2, cy);
    const rnd = Math.random; Math.random = () => 0;
    try { g.companionAttack(w, e); } finally { Math.random = rnd; }
    return { chill: g.hasStatus(e, 'chill'), lost: 1000 - e.hp };
});
check('T5 Frostfang Bite I with rng 0 chills on hit', r.chill && r.lost > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    const e = window.__foe(cx + 3, cy);
    g.lastPlayerTarget = null;
    const rnd = Math.random; Math.random = () => 0.5;
    try {
        const plain = g.companionAttack(w, e);
        g.lastPlayerTarget = e;
        const pack = g.companionAttack(w, e);
        return { plain, pack };
    } finally { Math.random = rnd; }
});
check('T5 Pack Instinct: +15% vs the player\'s last target', r.pack === Math.max(1, Math.round(r.plain * 1.15)) || Math.abs(r.pack - r.plain * 1.15) <= 1, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__arena(['wolf']);
    const w = g.companions()[0];
    w.gear.armor = { id: 'pack_leader_harness', tier: 2 }; g.refreshCompanionStats(w);
    const rnd = Math.random; Math.random = () => 0.5;
    try {
        g.player.hp = g.player.maxHp; g.damagePlayer(100); const guarded = g.player.maxHp - g.player.hp;
        w.down = true;
        g.player.hp = g.player.maxHp; g.damagePlayer(100); const open = g.player.maxHp - g.player.hp;
        return { guarded, open };
    } finally { Math.random = rnd; }
});
check('T5 guardPlayer (Harness II) cuts player damage 10% while adjacent', r.guarded < r.open, JSON.stringify(r));

// ---------- Task 6: bond gauge, ultimates, barks ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; w.level = 6; g.refreshCompanionStats(w); w.gauge = 100; window.__put(w, cx + 1, cy);
    const e1 = window.__foe(cx + 3, cy, { statuses: [] }), e2 = window.__foe(cx + 3, cy + 1, { statuses: [] });
    g.waitTurn();
    const wolves = g.allies.filter(a => a.name === 'Spectral Wolf');
    return { n: wolves.length, stun: [e1, e2].every(e => e.statuses.some(s => s.type === 'stun')), gauge: w.gauge, turns: wolves[0] && wolves[0].turnsLeft };
});
check('T6 full gauge auto-fires Alpha Howl: 3 wolves, stun, gauge 0', r.n === 3 && r.stun && r.gauge < 20, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; w.level = 6; g.refreshCompanionStats(w); w.gauge = 100; window.__put(w, cx + 1, cy);
    g.settings.manualCompanionUlt = true;
    window.__foe(cx + 3, cy, { statuses: [] }); window.__foe(cx + 3, cy + 1, { statuses: [] });
    g.waitTurn();
    const before = g.allies.filter(a => a.name === 'Spectral Wolf').length;
    w.gauge = 100;
    const ok = g.fireCompanionUltimate();
    const after = g.allies.filter(a => a.name === 'Spectral Wolf').length;
    g.settings.manualCompanionUlt = false;
    return { before, ok, after, gauge: w.gauge };
});
check('T6 manual mode holds fire until fireCompanionUltimate()', r.before === 0 && r.ok && r.after === 3 && r.gauge === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__arena(['wolf']);
    const w = g.companions()[0]; w.level = 5; g.refreshCompanionStats(w);
    g.addGauge(w, 10);
    const low = w.gauge;
    w.level = 6; w.affection = 100; g.addGauge(w, 10); const dev = w.gauge;
    w.down = true; g.addGauge(w, 10); const down = w.gauge;
    w.down = false; w.gauge = 95; g.addGauge(w, 10);
    return { low, dev, down, cap: w.gauge };
});
check('T6 gauge: none below level 6 or while down, x1.25 devoted, clamped', r.low === 0 && r.dev === 13 && r.down === 13 && r.cap === 100, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf', 'drake']);
    const [w, d] = g.companions(); w.level = 6; d.level = 6; w.gauge = 0; d.gauge = 0;
    const e = window.__foe(cx + 3, cy); w.lastTarget = e;
    g.addGaugeFromPlayerHit(e);
    return { w: w.gauge, d: d.gauge };
});
check('T6 player hit gives +8 to all and +10 to the companion on that target', r.w === 18 && r.d === 8, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['drake']);
    const d = g.companions()[0]; d.level = 6; g.refreshCompanionStats(d); d.gauge = 100; window.__put(d, cx + 1, cy);
    g.settings.manualCompanionUlt = true;
    const e = window.__foe(cx + 3, cy, { statuses: [], hp: 100000, maxHp: 100000 });
    const ok = g.fireCompanionUltimate(d);
    return { ok, burn: e.statuses.some(s => s.type === 'burn'), lost: 100000 - e.hp, wyrm: d.wyrmTurns };
});
check('T6 Wyrmfire burns and damages foes and sets wyrmTurns 3', r.ok && r.burn && r.lost > 0 && r.wyrm === 3, JSON.stringify(r));

const setT5 = (g, tier) => { g.meta.companions = { ...g.meta.companions, wolf: { unlocked: true, tier, bondXp: 0 }, drake: { unlocked: true, tier, bondXp: 0 } }; };
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; w.level = 6; w.gauge = 100; window.__put(w, cx + 1, cy);
    w.gear.weapon = { id: 'frostfang_bite', tier: 5 }; g.refreshCompanionStats(w);
    g.settings.manualCompanionUlt = true;
    const e1 = window.__foe(cx + 3, cy, { statuses: [] });
    const ok = g.fireCompanionUltimate(w);
    g.settings.manualCompanionUlt = false;
    return { ok, chill: e1.statuses.some(s => s.type === 'chill') };
});
check('T6 Frostfang V ultMod chills Alpha Howl targets', r.ok && r.chill, JSON.stringify(r));
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; w.level = 6; w.gauge = 100; window.__put(w, cx + 1, cy);
    w.gear.armor = { id: 'pack_leader_harness', tier: 5 }; g.refreshCompanionStats(w);
    g.settings.manualCompanionUlt = true;
    g.player.maxHp = 1000; g.player.hp = 500;
    window.__foe(cx + 3, cy, { statuses: [] });
    g.fireCompanionUltimate(w);
    g.settings.manualCompanionUlt = false;
    return { hp: g.player.hp };
});
check('T6 Harness V ultMod heals the player 15% of maxHp', r.hp === 650, JSON.stringify(r));
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; w.level = 6; w.gauge = 100; window.__put(w, cx + 1, cy);
    w.gear.weapon = { id: 'howling_fangs', tier: 5 }; g.refreshCompanionStats(w);
    const mods = g.companionEffects(w, null, 'ultMod').length;
    g.settings.manualCompanionUlt = true;
    window.__foe(cx + 3, cy, { statuses: [] });
    g.fireCompanionUltimate(w);
    g.settings.manualCompanionUlt = false;
    const wolf = g.allies.find(a => a.name === 'Spectral Wolf');
    return { mods, turns: wolf && wolf.turnsLeft };
});
check('T6 Howling Fangs V ultMod extends wolves by 1 turn (9)', r.mods === 1 && r.turns === 9, JSON.stringify(r));
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    g.meta.companions = { ...g.meta.companions, wolf: { unlocked: true, tier: 5, bondXp: 0 } };
    const w = g.companions()[0]; w.level = 6; w.gauge = 100; g.refreshCompanionStats(w); window.__put(w, cx + 1, cy);
    g.settings.manualCompanionUlt = true;
    const e = window.__foe(cx + 3, cy, { statuses: [] });
    g.fireCompanionUltimate(w);
    g.settings.manualCompanionUlt = false;
    const wolves = g.allies.filter(a => a.name === 'Spectral Wolf');
    const before = wolves.map(a => a.turnsLeft);
    g.spectralKill(wolves[0]);
    return { n: wolves.length, before, after: wolves.map(a => a.turnsLeft) };
});
check('T6 Tier V Howl: 5 wolves; a spectral kill adds 1 turn to all', r.n === 5 && r.after.every((t, i) => t === r.before[i] + 1), JSON.stringify(r));
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; w.level = 6; w.gauge = 100; window.__put(w, cx + 1, cy);
    g.settings.manualCompanionUlt = true; g.settings.reduceMotion = true;
    window.__foe(cx + 3, cy, { statuses: [] });
    g.cameraShake.intensity = 0; g.cameraShake.duration = 0;
    const ok = g.fireCompanionUltimate(w);
    const calmShake = g.cameraShake.intensity;
    g.settings.reduceMotion = false; w.gauge = 100;
    g.fireCompanionUltimate(w);
    const normalShake = g.cameraShake.intensity;
    g.settings.manualCompanionUlt = false;
    return { ok, calmShake, normalShake };
});
check('T6 Reduce Motion: ultimate fires with no camera shake', r.ok && r.calmShake === 0 && r.normalShake > 0, JSON.stringify(r));
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['drake']);
    g.meta.companions = { ...g.meta.companions, drake: { unlocked: true, tier: 5, bondXp: 0 } };
    const d = g.companions()[0]; d.level = 6; d.gauge = 100; g.refreshCompanionStats(d); window.__put(d, cx + 1, cy);
    g.settings.manualCompanionUlt = true;
    const e = window.__foe(cx + 3, cy, { statuses: [], hp: 100000, maxHp: 100000 });
    g.fireCompanionUltimate(d);
    g.settings.manualCompanionUlt = false;
    const tileBefore = g.map[e.y][e.x];
    const fl = g.zones.filter(z => z.burnFloor);
    const made = fl.length === 1 && fl[0].turns === 5 && fl[0].x === e.x && fl[0].y === e.y;
    // enemy steps off then stands on it: wipe its statuses, then tick
    e.statuses = []; e.hp = 100000;
    g.tickFieldEffects();
    const burned = e.statuses.some(s => s.type === 'burn');
    // player standing on the floor takes nothing from it
    window.__put(g.player, e.x, e.y); const php = g.player.hp; e.x = cx - 5; e.y = cy;
    g.tickFieldEffects();
    const pOk = g.player.hp === php;
    const saved = JSON.parse(JSON.stringify(g.serializeRun())).zones.some(z => z.burnFloor);
    for (let k = 0; k < 6; k++) g.tickFieldEffects();
    return { made, tileBefore, tileAfter: g.map[e.y][e.x], burned, pOk, saved, gone: g.zones.filter(z => z.burnFloor).length === 0 };
});
check('T6 Tier V Wyrmfire: timed burning floor burns enemies, spares player, saves, expires', r.made && r.burned && r.pOk && r.saved && r.gone, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__arena(['wolf']);
    const w = g.companions()[0]; w.barked = {};
    const toasts = []; const orig = g.showLoreToast; g.showLoreToast = (t) => toasts.push(t);
    g.companionBark(w, 'boss'); g.companionBark(w, 'boss'); g.companionBark(w, 'lowHp');
    g.showLoreToast = orig;
    return { n: toasts.length, first: toasts[0] };
});
check('T6 barks fire once per event per floor', r.n === 2 && /Wolf/.test(r.first) && /hackles/.test(r.first), JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    const sleeper = window.__foe(cx + 3, cy, { aware: false, statuses: [] });
    w.level = 6; w.skillCd = 0; g.refreshCompanionStats(w);
    g.useCompanionSkill(w);
    return { aware: sleeper.aware, hp: sleeper.hp };
});
check('T6 skills never target unaware enemies', r.aware === false && r.hp === 1000, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__arena(['wolf']);
    const w = g.companions()[0]; w.affection = 60; g.level = 6;
    g.meta.companions.wolf.bondXp = 0;
    g.endRunCompanions(); g.endRunCompanions();
    return { xp: g.meta.companions.wolf.bondXp };
});
check('T6 endRunCompanions adds floor(aff/10)+floor(depth/2)=9 bondXp once', r.xp === 9, JSON.stringify(r));

// ---------- Final review fixes ----------
r = await run(() => {
    const g = window.game; window.__arena(['wolf', 'drake']);
    const [w, d] = g.companions();
    w.hp = 5; g.damageCompanion(d, 100000, 'Dummy');
    g.companionFloorStart();
    return { whp: w.hp, wmax: w.maxHp, ddown: d.down, dhp: d.hp };
});
check('FIX floor start heals standing companions to full; downed stay down', r.whp === r.wmax && r.ddown === true && r.dhp === 0, JSON.stringify(r));

r = await run(async () => {
    const g = window.game; window.__arena(['wolf']);
    const { computeHit } = await import('/src/game/progression.js');
    const { COMPANION_DAMAGE_TAKEN } = await import('/src/game/companionData.js');
    const w = g.companions()[0]; w.hp = w.maxHp = 100000;
    const rnd = Math.random; Math.random = () => 0.5;
    const dmg = g.damageCompanion(w, 200, 'Dummy');
    Math.random = rnd;
    return { dmg, half: computeHit(200 * COMPANION_DAMAGE_TAKEN, w.def, { variance: false }), full: computeHit(200, w.def, { variance: false }), k: COMPANION_DAMAGE_TAKEN };
});
check('FIX companions take COMPANION_DAMAGE_TAKEN (0.5) of raw damage before DEF', r.k === 0.5 && r.dmg === r.half && r.dmg < r.full, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx - 1, cy);
    window.__foe(cx + 4, cy, { statuses: [{ type: 'stun', turns: 99 }] }); // 4 from player, 5 from wolf
    g.waitTurn(); g.waitTurn();
    const start = { x: cx - 1, y: cy };
    const far = { x: w.x, y: w.y, dist: Math.max(Math.abs(w.x - g.player.x), Math.abs(w.y - g.player.y)) };
    g.enemies = []; window.__put(w, cx, cy - 1);
    const e = window.__foe(cx + 2, cy + 1, { statuses: [{ type: 'stun', turns: 99 }] }); // 2 from player, 2 from wolf
    g.waitTurn(); g.waitTurn(); g.waitTurn();
    return { start, far, near: Math.max(Math.abs(w.x - e.x), Math.abs(w.y - e.y)), lost: 1000 - e.hp };
});
check('FIX companion ignores an aware foe more than 2 tiles from the player', r.far.dist <= 1 && r.far.x === r.start.x && r.far.y === r.start.y, JSON.stringify(r));
check('FIX companion hunts an aware foe within 2 tiles of the player', r.near === 1 && r.lost > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    const e = window.__foe(cx + 2, cy, { aware: false, statuses: [] });
    for (let i = 0; i < 3; i++) g.companionTurn(w); // the wolf's own turns only (the player's presence may wake it otherwise)
    const sleeping = { aware: e.aware, hp: e.hp };
    e.aware = true; g.companionTurn(w);
    return { ...sleeping, awakeLost: 1000 - e.hp };
});
check('FIX an unaware enemy next to the wolf stays unaware and unhurt', r.aware === false && r.hp === 1000 && r.awakeLost > 0, JSON.stringify(r));

r = await run(async () => {
    const g = window.game;
    const { companionStartLevel } = await import('/src/game/companionData.js');
    const unlocked = g.isBossRushUnlocked; g.isBossRushUnlocked = () => true;
    g.meta.partySlots = 2; g.meta.party = ['wolf', 'drake'];
    g.startBossRush('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.isBossRushUnlocked = unlocked;
    const br = { plvl: g.player.lvl, levels: g.companions().map(c => c.level), want: companionStartLevel(g.player.lvl) };
    g.startEndless('warrior'); g.ui.closeAllModals(); g.transition = null;
    const en = { plvl: g.player.lvl, levels: g.companions().map(c => c.level), want: companionStartLevel(g.player.lvl) };
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    return { br, en, normal: g.companions().map(c => c.level) };
});
check('FIX Boss Rush companions start at min(50, max(1, round(lvl*0.8)))', r.br.levels.length === 2 && r.br.want > 1 && r.br.levels.every(l => l === r.br.want), JSON.stringify(r));
check('FIX Endless companions start at the same rule', r.en.levels.length === 2 && r.en.levels.every(l => l === r.en.want), JSON.stringify(r));
check('FIX normal runs still start companions at level 1', r.normal.every(l => l === 1), JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    const e = window.__foe(cx + 2, cy, { statuses: [{ type: 'stun', turns: 99 }] });
    g.companionAttack(w, e);
    const data = JSON.parse(JSON.stringify(g.serializeRun()));
    const saved = data.allies.find(a => a.type === 'companion');
    w.level = 6; w.gauge = 0; g.addGaugeFromPlayerHit(e);
    return { inSave: 'lastTarget' in saved, live: w.lastTarget === e, gauge: w.gauge };
});
check('FIX lastTarget is not written to the autosave; +10 same-target bonus still works', !r.inSave && r.live && r.gauge === 18, JSON.stringify(r));

r = await run(async () => { const { COMPANION_DB } = await import('/src/game/companionData.js'); return COMPANION_DB.wolf.name; });
check('FIX wolf is named Spirit Wolf', r === 'Spirit Wolf', r);

// ---------- Lv 50 scaling, armor pierce, blind resist, save hydration, Endless recovery ----------
r = await run(() => {
    const g = window.game;
    g.meta.companions = { ...g.meta.companions, wolf: { unlocked: true, tier: 1, bondXp: 0 } };
    window.__arena(['wolf']);
    const w = g.companions()[0];
    g.grantCompanionXp(1_000_000);
    return { level: w.level, xp: w.xp, pierce: w.pierce, blindResist: w.blindResist, spd: w.spd, crit: w.crit, maxHp: w.maxHp, atk: w.atk, def: w.def };
});
check('Lv 50 huge XP burst caps cleanly at 50 with full derived stats', r.level === 50 && r.xp === 0 && r.pierce === 40 && r.blindResist === 60 && r.spd === 160 && r.crit === 30 && r.maxHp === 474 && r.atk === 84 && r.def === 51, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    w.atk = 80; w.crit = 0;
    const e1 = window.__foe(cx + 2, cy, { def: 100, statuses: [] });
    const e2 = window.__foe(cx + 2, cy + 1, { def: 100, statuses: [] });
    const rnd = Math.random; Math.random = () => 0.5;
    try {
        w.pierce = 0; const plain = g.companionAttack(w, e1);
        w.pierce = 40; const pierced = g.companionAttack(w, e2);
        return { plain, pierced };
    } finally { Math.random = rnd; }
});
check('Armor pierce increases companion damage against high-DEF foes', r.pierced > r.plain && r.plain > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    w.level = 50; g.refreshCompanionStats(w);
    const e = window.__foe(cx + 2, cy, { statuses: [] });
    const rnd = Math.random;
    try {
        Math.random = () => 0.2;
        g.applyStatus(w, 'blind', 3);
        const resistedOnApply = !g.hasStatus(w, 'blind');
        Math.random = () => 0.9;
        g.applyStatus(w, 'blind', 3);
        const landedOnHighRoll = g.hasStatus(w, 'blind');
        const missedWhileBlind = g.companionAttack(w, e);
        Math.random = () => 0.2;
        const struckThroughBlind = g.companionAttack(w, e);
        return { resistedOnApply, landedOnHighRoll, missedWhileBlind, struckThroughBlind, blindResist: w.blindResist };
    } finally { Math.random = rnd; }
});
check('Blind resist blocks blind on apply and lets companion strike through blind', r.blindResist === 60 && r.resistedOnApply && r.landedOnHighRoll && r.missedWhileBlind === 0 && r.struckThroughBlind > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__arena(['wolf', 'drake']);
    const [w, d] = g.companions();
    w.level = 25; g.refreshCompanionStats(w); w.hp = Math.floor(w.maxHp / 2);
    const halfHp = w.hp;
    d.level = 25; g.refreshCompanionStats(d); d.down = true; d.hp = 0;
    g.saveAutosave();
    const saved = JSON.parse(localStorage.getItem('archonDescent_autosave'));
    for (const a of saved.allies) { delete a.pierce; delete a.blindResist; }
    localStorage.setItem('archonDescent_autosave', JSON.stringify(saved));
    g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    const rw = g.companions().find(c => c.cid === 'wolf');
    const rd = g.companions().find(c => c.cid === 'drake');
    return {
        halfHp,
        w: { hp: rw.hp, maxHp: rw.maxHp, pierce: rw.pierce, blindResist: rw.blindResist, down: rw.down },
        d: { hp: rd.hp, pierce: rd.pierce, blindResist: rd.blindResist, down: rd.down }
    };
});
check('Legacy autosave hydrates pierce and blindResist without reviving downed allies or altering HP', r.w.pierce === 15 && r.w.blindResist === 23 && Math.abs(r.w.hp - r.halfHp) <= 1 && !r.w.down && r.d.pierce === 15 && r.d.blindResist === 23 && r.d.down && r.d.hp === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    g.meta.companions = { ...g.meta.companions, golem: { unlocked: true, tier: 1, bondXp: 0 }, wolf: { unlocked: true, tier: 1, bondXp: 0 } };
    g.meta.partySlots = 2; g.meta.party = ['golem', 'wolf'];
    g.startEndless('warrior'); g.ui.closeAllModals(); g.transition = null;
    const golem = g.companions().find(c => c.cid === 'golem');
    const wolf = g.companions().find(c => c.cid === 'wolf');
    golem.hp = Math.floor(golem.maxHp / 2);
    const startHp = golem.hp;
    golem.stoneskin = 0; golem.affection = 60;
    wolf.down = true; wolf.hp = 0; wolf.statuses = [{ type: 'poison', turns: 3 }];
    g.endlessWave = 1; g.startEndlessBreather();
    const w1 = { golemHp: golem.hp, expectedHp: Math.min(golem.maxHp, startHp + Math.ceil(golem.maxHp * 0.25)), stoneskin: golem.stoneskin, aff: golem.affection, wolfDown: wolf.down };
    g.endlessWave = 2; g.startEndlessBreather();
    const w2 = { wolfDown: wolf.down };
    g.endlessWave = 3; g.startEndlessBreather();
    const w3 = { wolfDown: wolf.down, wolfHp: wolf.hp, expectedRevive: Math.max(1, Math.ceil(wolf.maxHp * 0.5)), statuses: wolf.statuses.length, dist: Math.max(Math.abs(wolf.x - g.player.x), Math.abs(wolf.y - g.player.y)) };
    return { w1, w2, w3 };
});
check('Endless breather heals standing 25% + refreshes Stoneskin without affection decay; revives downed on wave 3', r.w1.golemHp === r.w1.expectedHp && r.w1.stoneskin >= 1 && r.w1.aff === 60 && r.w1.wolfDown && r.w2.wolfDown && !r.w3.wolfDown && r.w3.wolfHp === r.w3.expectedRevive && r.w3.statuses === 0 && r.w3.dist <= 3, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
