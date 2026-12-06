// Companions Phase 2, Task 2: shared kit mechanics (personalities, blind / marked / taunted,
// Titan Wall immunity, Sanctuary zone, risen allies). Dev server :5173.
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
    // A clean open arena at the map centre, a chosen party, the player at the centre.
    window.__arena = (party) => {
        const unlocked = {};
        for (const id of party) unlocked[id] = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.companions = { ...g.meta.companions, ...unlocked };
        g.meta.partySlots = Math.max(1, party.length); g.meta.party = party;
        window.__start('warrior');
        g.level = 1; g.enemies = []; g.telegraphs = []; g.talents = []; g.relics = []; g.itemsOnGround = []; g.zones = [];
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
    // No dodges / blocks: every enemy blow that is attempted lands
    window.__noAvoid = () => { const o = g.tryAvoidAttack; g.tryAvoidAttack = () => false; return () => { g.tryAvoidAttack = o; }; };
});

// ---------- blind ----------
let r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena([]);
    const undo = window.__noAvoid();
    const logs = []; const ol = g.logMessage; g.logMessage = (m, c) => { logs.push(m); return ol.call(g, m, c); };
    try {
        const e = window.__foe(cx + 1, cy, { atk: 20 });
        g.applyStatus(e, 'blind', 6);
        const hp0 = g.player.hp;
        for (let i = 0; i < 5; i++) g.waitTurn();
        const blindHp = g.player.hp;
        for (let i = 0; i < 3; i++) g.waitTurn();
        const expired = !g.hasStatus(e, 'blind');
        return { hp0, blindHp, expired, after: g.player.hp, missLog: logs.filter(m => /swings blindly and misses/.test(m)).length };
    } finally { g.logMessage = ol; undo(); }
});
check('blind enemy misses 5 attacks (no damage)', r.blindHp === r.hp0 && r.missLog >= 5, JSON.stringify(r));
check('blind expires, enemy hits again', r.expired && r.after < r.blindHp, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['golem']);
    const golem = g.companions()[0]; window.__put(golem, cx + 1, cy + 1);
    golem.hp = golem.maxHp;
    const e = window.__foe(cx + 2, cy + 2, { atk: 20 }); // adjacent to the golem only
    g.applyStatus(e, 'blind', 99);
    const h0 = golem.hp;
    for (let i = 0; i < 3; i++) g.runEnemyAction(e);
    return { h0, h: golem.hp };
});
check('blind enemy also misses companions', r.h === r.h0, JSON.stringify(r));

// ---------- marked ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena([]);
    const e = window.__foe(cx + 3, cy, { hp: 100000, maxHp: 100000 });
    const rnd = Math.random; Math.random = () => 0.5;
    try {
        const plain = g.applyDamageToEnemy(e, 1000);
        g.applyStatus(e, 'marked', 5, { pct: 10 });
        const marked = g.applyDamageToEnemy(e, 1000);
        e.statuses = []; g.applyStatus(e, 'marked', 5, { pct: 25 });
        const marked25 = g.applyDamageToEnemy(e, 1000);
        e.statuses = []; g.applyStatus(e, 'marked', 5);
        const dflt = g.applyDamageToEnemy(e, 1000);
        return { plain, marked, marked25, dflt };
    } finally { Math.random = rnd; }
});
check('marked enemy takes >= 10% more', r.marked >= Math.floor(r.plain * 1.1), JSON.stringify(r));
check('marked uses the pct from opts (25) and defaults to 10', r.marked25 >= Math.floor(r.plain * 1.25) && r.dflt === r.marked, JSON.stringify(r));

// ---------- taunt ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['golem']);
    const undo = window.__noAvoid();
    try {
        const golem = g.companions()[0]; window.__put(golem, cx + 1, cy + 1);
        golem.maxHp = 100000; golem.hp = 100000; golem.level = 1;
        const e = window.__foe(cx + 1, cy, { atk: 10 }); // adjacent to player and golem
        g.applyStatus(e, 'taunted', 99, { by: 'golem' });
        let onGolem = 0, onPlayer = 0;
        const oh = g.enemyHitsCompanion; g.enemyHitsCompanion = function (en, c) { if (c === golem) onGolem++; return oh.call(this, en, c); };
        const php = g.player.hp;
        for (let i = 0; i < 10; i++) g.runEnemyAction(e);
        onPlayer = php - g.player.hp;
        g.enemyHitsCompanion = oh;
        g.knockDownCompanion(golem, 'test');
        const php2 = g.player.hp;
        for (let i = 0; i < 5; i++) g.runEnemyAction(e);
        // gone entirely
        g.allies = g.allies.filter(a => a !== golem);
        const php3 = g.player.hp;
        for (let i = 0; i < 3; i++) g.runEnemyAction(e);
        return { onGolem, onPlayer, downHit: php2 - g.player.hp, goneHit: php3 - g.player.hp, stillTaunted: g.hasStatus(e, 'taunted') };
    } finally { undo(); }
});
check('taunted enemy hits the golem 10 of 10 turns', r.onGolem === 10 && r.onPlayer === 0, JSON.stringify(r));
check('golem down: taunted enemy hits the player', r.downHit > 0, JSON.stringify(r));
check('golem gone: taunted enemy hits the player', r.goneHit > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['golem']);
    const undo = window.__noAvoid();
    try {
        const golem = g.companions()[0]; window.__put(golem, cx - 3, cy);
        const e = window.__foe(cx + 1, cy, { atk: 10 });
        g.applyStatus(e, 'taunted', 99, { by: 'golem' });
        const php = g.player.hp, gx = e.x, gy = e.y;
        g.runEnemyAction(e);
        return { hit: php - g.player.hp };
    } finally { undo(); }
});
check('golem out of reach: taunted enemy acts normally', r.hit > 0, JSON.stringify(r));

// ---------- Titan Wall ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena([]);
    const undo = window.__noAvoid();
    try {
        window.__foe(cx + 1, cy, { atk: 20 });
        g.player.titanWall = 3;
        const hp = [g.player.hp], imm = [];
        for (let i = 0; i < 4; i++) { imm.push(g.isPlayerImmune()); g.waitTurn(); hp.push(g.player.hp); }
        const direct0 = (() => { g.player.titanWall = 1; return g.damagePlayer(50); })();
        g.player.titanWall = 0;
        const direct1 = g.damagePlayer(50);
        g.player.titanWall = 5;
        window.__start('warrior');
        return { hp, imm, direct0, direct1, afterLaunch: g.player.titanWall };
    } finally { undo(); }
});
check('titan wall: 3 turns of 0 damage, then damage again', r.hp[1] === r.hp[0] && r.hp[2] === r.hp[0] && r.hp[3] === r.hp[0] && r.hp[4] < r.hp[3] && r.imm.join() === 'true,true,true,false', JSON.stringify(r));
check('titan wall: damagePlayer returns 0 while immune', r.direct0 === 0 && r.direct1 > 0, JSON.stringify(r));
check('titan wall is 0 after launchRun', r.afterLaunch === 0, JSON.stringify(r));

// ---------- Sanctuary ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena(['wolf']);
    const w = g.companions()[0]; window.__put(w, cx + 1, cy);
    w.hp = Math.floor(w.maxHp / 2); const whp = w.hp;
    Object.assign(g.player, { maxHp: 1000, hp: 500, statuses: [{ type: 'poison', turns: 9 }] });
    g.addSanctuary(cx + 1, cy + 1, 4, {});
    const z = g.zones.find(zz => zz.sanctuary);
    const shape = z && z.r === 3 && z.healPct === 10 && z.turns === 4 && z.floorOne === false;
    g.tickFieldEffects();
    const healed = g.player.hp, poisoned = g.hasStatus(g.player, 'poison');
    // floorOne
    g.zones = []; g.addSanctuary(cx, cy, 4, { floorOne: true });
    g.player.hp = 100;
    const dealt = g.damagePlayer(100000); const inside = g.player.hp;
    g.player.hp = 100; window.__put(g.player, cx + 4, cy);
    g.damagePlayer(100000); const outside = g.player.hp;
    g.player.hp = 500; window.__put(g.player, cx, cy);
    const saved = JSON.parse(JSON.stringify(g.serializeRun())).zones.some(zz => zz.sanctuary && zz.floorOne);
    return { shape, healed, poisoned, whp, wnow: w.hp, wmax: w.maxHp, dealt, inside, outside, saved };
});
check('sanctuary zone shape { r:3, healPct:10, floorOne:false }', r.shape, JSON.stringify(r));
check('sanctuary heals the player 10% per turn and cures poison', r.healed === 600 && !r.poisoned, JSON.stringify(r));
check('sanctuary heals standing companions inside 10%', r.wnow === Math.min(r.wmax, r.whp + Math.ceil(r.wmax * 0.1)), JSON.stringify(r));
check('sanctuary floorOne: a lethal hit leaves 1 HP inside', r.inside === 1 && r.dealt === 99, JSON.stringify(r));
check('outside the sanctuary the hit kills', r.outside === 0, JSON.stringify(r));
check('sanctuary zone saves', r.saved, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena([]);
    const e = window.__foe(cx + 1, cy, { statuses: [{ type: 'stun', turns: 99 }] });
    g.addSanctuary(cx, cy, 2, {});
    g.tickFieldEffects(); g.tickFieldEffects();
    return { ehp: e.hp, left: g.zones.filter(z => z.sanctuary).length };
});
check('sanctuary does not hurt enemies and expires', r.ehp === 1000 && r.left === 0, JSON.stringify(r));

// ---------- risen allies ----------
r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena([]);
    const a = g.addRisenAlly({ x: cx + 3, y: cy + 3, name: 'Risen Shade', icon: '👻', color: '#a78bfa', atk: 3, turnsLeft: 2, owner: 'nyx' });
    const blocked = g.addRisenAlly({ x: cx + 3, y: cy + 3, name: 'X', icon: 'x', color: '#fff', atk: 1, turnsLeft: 2, owner: 'nyx' });
    const wall = g.addRisenAlly({ x: cx, y: cy, name: 'X', icon: 'x', color: '#fff', atk: 1, turnsLeft: 2, owner: 'nyx' });
    const shape = !!a && a.type === 'summon' && a.owner === 'nyx' && a.turnsLeft === 2;
    const owned = g.ownedSummons('nyx').length;
    g.waitTurn();
    const after1 = g.allies.includes(a);
    g.waitTurn();
    const after2 = g.allies.includes(a);
    const fl = g.addRisenAlly({ x: cx - 3, y: cy - 3, name: 'Risen Cap', icon: '🍄', color: '#84cc16', atk: 2, floorLong: true, owner: 'sporeling' });
    for (let i = 0; i < 5; i++) g.waitTurn();
    const flAlive = g.allies.includes(fl);
    const saved = JSON.parse(JSON.stringify(g.serializeRun())).allies.find(x => x.owner === 'sporeling');
    g.level++; g.generateLevel();
    return { shape, blocked, wall, owned, after1, after2, flAlive, savedFl: saved && saved.floorLong === true, nextFloor: g.ownedSummons('sporeling').length, others: g.ownedSummons('nyx').length };
});
check('addRisenAlly returns a summon with owner; null on an occupied tile', r.shape && r.blocked === null && r.wall === null && r.owned === 1, JSON.stringify(r));
check('risen ally with turnsLeft 2 is gone after 2 turns', r.after1 && !r.after2, JSON.stringify(r));
check('floorLong ally lasts and saves as floorLong', r.flAlive && r.savedFl, JSON.stringify(r));
check('floorLong ally is cleared by the next floor', r.nextFloor === 0, JSON.stringify(r));

// ---------- personalities ----------
r = await run(async () => {
    const g = window.game;
    const { COMPANION_HUNT_RANGE } = await import('/src/game/companionData.js');
    window.__arena(['golem']);
    const out = {};
    for (const id of ['wolf', 'drake', 'golem', 'wisp', 'nyx', 'moth', 'corvus', 'chompers', 'sporeling']) {
        const c = g.makeCompanion(id, 1);
        out[id] = [g.personalityOf(c), g.huntRange(c), g.retreatAt(c)];
    }
    return { out, H: COMPANION_HUNT_RANGE };
});
check('personality table (hunt range, retreat)',
    r.out.golem.join() === `guardian,0,0.3` && r.out.wisp.join() === 'skittish,0,0.5' && r.out.moth.join() === 'skittish,0,0.5'
    && r.out.wolf.join() === `aggressive,${r.H},0.3` && r.out.drake.join() === `steady,${r.H},0.3` && r.out.chompers.join() === `greedy,${r.H},0.3`,
    JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    const res = {};
    for (const id of ['golem', 'wolf']) {
        const { cx, cy } = window.__arena([id]);
        const c = g.companions()[0]; window.__put(c, cx + 1, cy);
        window.__foe(cx - 1, cy + 2, { statuses: [{ type: 'stun', turns: 99 }] }); // 2 from the player, 2 from the companion
        g.updateFOV();
        g.companionAct(c);
        res[id] = { x: c.x - cx, y: c.y - cy };
    }
    return res;
});
check('guardian does not chase a foe 2 tiles from the player', r.golem.x === 1 && r.golem.y === 0, JSON.stringify(r));
check('aggressive wolf does chase it (contrast)', !(r.wolf.x === 1 && r.wolf.y === 0), JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    const res = {};
    for (const id of ['wisp', 'wolf']) {
        const { cx, cy } = window.__arena([id]);
        const c = g.companions()[0]; window.__put(c, cx + 1, cy);
        c.hp = Math.floor(c.maxHp * 0.45);
        const e = window.__foe(cx + 2, cy, { statuses: [{ type: 'stun', turns: 99 }] });
        g.companionAct(c);
        res[id] = { moved: !(c.x === cx + 1 && c.y === cy), adj: Math.max(Math.abs(c.x - e.x), Math.abs(c.y - e.y)) === 1, lost: 1000 - e.hp };
    }
    return res;
});
check('skittish companion at 45% HP steps away from an adjacent foe', r.wisp.moved && !r.wisp.adj, JSON.stringify(r));
check('a wolf at 45% HP stands and fights (contrast)', !r.wolf.moved && r.wolf.lost > 0, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
