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
    return { stock: g.getShopStock().map(i => i.id), legacy: g.allies.length };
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

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
