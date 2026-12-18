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
        const golem = g.companions()[0]; golem.stoneskin = 0; window.__put(golem, cx - 3, cy);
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

r = await run(() => {
    const g = window.game; const { cx, cy } = window.__arena([]);
    const ow = console.warn; const warns = []; console.warn = (m) => warns.push(String(m));
    try {
        const a = g.addRisenAlly({ x: cx + 2, y: cy + 2, name: 'Timerless', icon: 'x', color: '#fff', atk: 1, owner: 'nyx' });
        const t0 = a && a.turnsLeft;
        for (let i = 0; i < 10; i++) g.updateAllies();
        return { t0, gone: !g.allies.includes(a), warned: warns.some(w => /Timerless/.test(w)) };
    } finally { console.warn = ow; }
});
check('risen ally with no timer and no floorLong falls back to 10 turns (and warns) instead of living forever', r.t0 === 10 && r.gone && r.warned, JSON.stringify(r));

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


// ---------- Task 3: Batch A kits ----------
await run(() => {
    const g = window.game;
    window.__tier = (cid, tier) => { g.meta.companions[cid] = { ...g.meta.companions[cid], unlocked: true, tier }; };
    window.__one = (cid, { level = 6, tier = 1 } = {}) => {
        const o = window.__arena([cid]); window.__tier(cid, tier);
        const c = g.companions()[0]; c.level = level; g.refreshCompanionStats(c); c.hp = c.maxHp; c.skillCd = 0;
        g.updateFOV();
        return { ...o, c };
    };
});

r = await run(() => {
    const g = window.game; const out = {};
    for (const tier of [1, 4]) {
        const { c } = window.__one('golem', { tier });
        g.companionFloorStart();
        out['t' + tier] = c.stoneskin;
    }
    const { cx, cy, c } = window.__one('golem', { tier: 1 });
    g.companionFloorStart();
    g.player.hp = g.player.maxHp = 1000;
    const a = g.damagePlayer(40), b = g.damagePlayer(40);
    out.first = a; out.second = b; out.left = c.stoneskin;
    // immunity does not burn a charge
    g.companionFloorStart(); g.player.titanWall = 2; g.damagePlayer(40); out.afterImm = c.stoneskin; g.player.titanWall = 0;
    // a downed golem blocks nothing
    g.knockDownCompanion(c, 'test'); c.stoneskin = 1; out.down = g.damagePlayer(40);
    return out;
});
check('golem stoneskin: 1 block (2 at Tier IV), blocks the first hit then hits land', r.t1 === 1 && r.t4 === 2 && r.first === 0 && r.second > 0 && r.left === 0, JSON.stringify(r));
check('golem stoneskin: titan wall immunity does not burn a charge; downed golem blocks nothing', r.afterImm === 1 && r.down > 0, JSON.stringify(r));

// Ruling #7 (owed fix): Stoneskin must NOT be consumed by burn, poison, or bleed DoT ticks
r = await run(() => {
    const g = window.game; const { cx, cy, c } = window.__one('golem', { tier: 1 });
    g.companionFloorStart();
    g.player.hp = g.player.maxHp = 1000;
    g.player.statuses = [
        { type: 'burn', turns: 2, source: 'Lava Orc' },
        { type: 'poison', turns: 2, source: 'Trap' },
        { type: 'bleed', turns: 2 }
    ];
    g.processStatuses(g.player);
    const hpAfterDots = g.player.hp;
    const chargesAfterDots = c.stoneskin;
    // Direct hit afterwards is still blocked by Stoneskin
    const directHit = g.damagePlayer(40);
    const chargesAfterHit = c.stoneskin;
    // Ruling #1 full chain: Titan Wall > Stoneskin > Sanctuary floorOne
    g.companionFloorStart();
    g.zones = []; g.addSanctuary(cx, cy, 4, { floorOne: true });
    g.player.hp = 10; g.player.titanWall = 1;
    const dWall = g.damagePlayer(500); const sAfterWall = c.stoneskin;
    g.player.titanWall = 0;
    const dStone = g.damagePlayer(500); const sAfterStone = c.stoneskin;
    const dSanc = g.damagePlayer(500); const hpAfterSanc = g.player.hp;
    return { hpAfterDots, chargesAfterDots, directHit, chargesAfterHit, dWall, sAfterWall, dStone, sAfterStone, dSanc, hpAfterSanc };
});
check('golem stoneskin: burn/poison/bleed ticks do not consume a charge; direct hit afterwards still blocks',
    r.hpAfterDots < 1000 && r.chargesAfterDots === 1 && r.directHit === 0 && r.chargesAfterHit === 0, JSON.stringify(r));
check('damagePlayer order: Titan Wall -> Stoneskin -> Sanctuary floorOne',
    r.dWall === 0 && r.sAfterWall === 1 && r.dStone === 0 && r.sAfterStone === 0 && r.hpAfterSanc === 1, JSON.stringify(r));

// Final review Critical #1: Stoneskin initializes on Floor 1 right after startGame (no manual companionFloorStart)
r = await run(() => {
    const g = window.game;
    g.meta.companions = { ...g.meta.companions, golem: { unlocked: true, tier: 1, bondXp: 0 } };
    g.meta.partySlots = 1; g.meta.party = ['golem'];
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    const golem = g.companions()[0];
    const chargesOnFloor1 = golem && golem.stoneskin;
    const blocked = g.damagePlayer(40);
    return { chargesOnFloor1, blocked, after: golem && golem.stoneskin };
});
check('FIX golem stoneskin initializes on Floor 1 right after startGame',
    r.chargesOnFloor1 === 1 && r.blocked === 0 && r.after === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy, c } = window.__one('golem');
    window.__put(c, cx - 1, cy);
    const near = window.__foe(cx + 1, cy, { statuses: [{ type: 'stun', turns: 99 }] });          // adjacent to the player
    const mid = window.__foe(cx - 3, cy + 1, { statuses: [{ type: 'stun', turns: 99 }] });        // within 3 of the golem
    const far = window.__foe(cx + 6, cy, { statuses: [{ type: 'stun', turns: 99 }] });            // 7 from the golem
    const asleep = window.__foe(cx - 2, cy - 2, { aware: false, statuses: [{ type: 'stun', turns: 99 }] });
    const used = g.useCompanionSkill(c);
    const t = (e) => e.statuses.find(s => s.type === 'taunted');
    const res = { used, cd: c.skillCd, near: t(near) && t(near).by, nearTurns: t(near) && t(near).turns, mid: !!t(mid), far: !!t(far), asleep: !!t(asleep) };
    // no foe next to the player: not used
    near.hp = 0; near.dying = true; g.enemies = g.enemies.filter(e => e !== near); c.skillCd = 0;
    res.noAdj = g.useCompanionSkill(c);
    return res;
});
check('golem intercept taunts aware foes within 3 of the golem, 3 turns (2 enemy actions), sets cooldown', r.used && r.cd === 6 && r.near === 'golem' && r.nearTurns === 3 && r.mid && !r.far && !r.asleep, JSON.stringify(r));
check('golem intercept needs a foe adjacent to the player', r.noAdj === false, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy, c } = window.__one('golem', { level: 6, tier: 5 });
    const undo = window.__noAvoid();
    try {
        window.__put(c, cx - 1, cy);
        const foe = window.__foe(cx - 2, cy, { atk: 10 });       // next to the golem, 2 from the player
        const far = window.__foe(cx + 7, cy, { atk: 10 });       // far from the golem (stays > 2 even after walking 3 tiles)
        const flank = window.__foe(cx - 1, cy + 2, { atk: 10 });
        c.gauge = 1000;
        g.fireCompanionUltimate(c);
        const out = { wall: g.player.titanWall, reflect: c.reflect };
        // reflect: an enemy hitting the golem takes 50% of the damage the golem took
        const hp0 = foe.hp; c.maxHp = c.hp = 100000;
        // pin the ±10% hit variance to its midpoint so the reflected amount is exact
        const ro = Math.random; Math.random = () => 0.5;
        let dealt;
        try { dealt = g.damageCompanion(c, 400, 'Dummy', foe); } finally { Math.random = ro; }
        out.dealt = dealt; out.back = hp0 - foe.hp;
        const hpArr = [];
        out.imm = [];
        for (let i = 0; i < 3; i++) { out.imm.push(g.isPlayerImmune()); g.waitTurn(); }
        out.afterWall = g.player.titanWall; out.reflectAfter = c.reflect;
        const stunned = (e) => g.hasStatus(e, 'stun');
        out.foeStunned = stunned(foe); out.flankStunned = stunned(flank); out.farStunned = stunned(far);
        return out;
    } finally { undo(); }
});
check('golem titan wall: 3 turns immune, reflect 50% while up, cleared after', r.wall === 3 && r.reflect === 50 && r.imm.join() === 'true,true,true' && r.afterWall === 0 && !r.reflectAfter, JSON.stringify(r));
check('golem titan wall reflects 50% of damage taken', r.dealt > 0 && r.back === Math.floor(r.dealt * 0.5) /* variance pinned: exactly half */, JSON.stringify(r));
check('golem titan wall T5 shockwave stuns foes within 2 of the golem only', r.foeStunned && r.flankStunned && !r.farStunned, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy, c } = window.__one('golem', { level: 6, tier: 1 });
    const foe = window.__foe(cx - 2, cy, { atk: 1 }); window.__put(c, cx - 1, cy);
    c.gauge = 1000; g.fireCompanionUltimate(c);
    const noStun = (() => { for (let i = 0; i < 3; i++) g.waitTurn(); return !g.hasStatus(foe, 'stun'); })();
    // auto-fire predicate
    g.enemies = g.enemies.filter(e => e !== foe);
    const e2 = window.__foe(cx + 1, cy, { statuses: [{ type: 'stun', turns: 99 }] });
    c.gauge = 1000; g.player.hp = g.player.maxHp;
    const healthy = g.companionAutoUlt(c);
    g.player.hp = Math.floor(g.player.maxHp * 0.4);
    const hurt = g.companionAutoUlt(c);
    e2.x = cx + 5;
    const hurtFar = g.companionAutoUlt(c);
    return { noStun, healthy, hurt, hurtFar };
});
check('golem titan wall below T5: no shockwave', r.noStun, JSON.stringify(r));
check('golem auto-ult: only when player < 50% HP and a foe within 2 of the player', r.healthy === false && r.hurt === true && r.hurtFar === false, JSON.stringify(r));

// Final review Important #1: auto-cast Titan Wall during updateAllies blocks 3 full enemy phases (not 2)
r = await run(() => {
    const g = window.game; const { cx, cy, c } = window.__one('golem', { level: 6, tier: 1 });
    const undo = window.__noAvoid();
    try {
        g.settings.manualCompanionUlt = false;
        c.stoneskin = 0; c.gauge = 100;
        window.__put(c, cx - 2, cy);
        window.__foe(cx + 1, cy, { atk: 20 });
        g.player.maxHp = 1000; g.player.hp = 400; // < 50% triggers auto-ult in updateAllies
        g.waitTurn(); // enemy hits once (before wall), then updateAllies auto-casts Titan Wall
        const wallAfterCast = g.player.titanWall;
        const hp0 = g.player.hp;
        const dmg = [];
        for (let i = 0; i < 4; i++) {
            const before = g.player.hp;
            g.waitTurn();
            dmg.push(before - g.player.hp);
        }
        return { wallAfterCast, dmg };
    } finally { undo(); }
});
check('FIX auto-cast Titan Wall via updateAllies blocks 3 full enemy phases before taking damage on the 4th',
    r.wallAfterCast === 3 && r.dmg[0] === 0 && r.dmg[1] === 0 && r.dmg[2] === 0 && r.dmg[3] > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy, c } = window.__one('golem', { level: 6 });
    c.gauge = 1000; g.fireCompanionUltimate(c);
    g.waitTurn();
    g.saveAutosave();
    const before = g.player.titanWall;
    g.player.titanWall = 0; g.companions()[0].reflect = 0;
    const ok = g.resumeRun();
    const gm = g.companions().find(x => x.cid === 'golem');
    const out = { ok, before, after: g.player.titanWall, imm: g.isPlayerImmune(), reflect: gm && gm.reflect };
    g.waitTurn(); g.waitTurn();
    out.end = g.player.titanWall; out.reflectEnd = gm && gm.reflect;
    return out;
});
check('titan wall survives resume', r.ok && r.before === 2 && r.after === 2 && r.imm && r.reflect === 50 && r.end === 0 && !r.reflectEnd, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy, c } = window.__one('golem', { level: 6 });
    const undo = window.__noAvoid();
    try {
        const e = window.__foe(cx + 1, cy, { atk: 10 });
        g.applyStatus(e, 'taunted', 99, { by: 'golem' });
        g.knockDownCompanion(c, 'test');
        const hp0 = g.player.hp;
        g.waitTurn(); g.waitTurn();
        return { lost: hp0 - g.player.hp };
    } finally { undo(); }
});
check('taunt with golem down: the enemy hits the player', r.lost > 0, JSON.stringify(r));

// HUD status label
r = await run(() => {
    const g = window.game; window.__one('golem');
    g.player.titanWall = 2;
    let payload = null; const oh = g.ui.hud; g.ui.hud = (p) => { payload = p; };
    g.emitHud(); g.ui.hud = oh;
    const st = payload && payload.statuses.find(s => s.type === 'titan_wall');
    return { st };
});
check('HUD lists Titan Wall (N)', r.st && r.st.text === '(2)', JSON.stringify(r));

// ---------- wisp ----------
r = await run(() => {
    const g = window.game; const out = {};
    for (const tier of [1, 4]) {
        const { c } = window.__one('wisp', { tier });
        g.player.mp = 0; g.player.maxMp = 50;
        const seq = [];
        for (let i = 0; i < 6; i++) { g.companionTurn(c); seq.push(g.player.mp); }
        out['t' + tier] = seq;
    }
    const { c } = window.__one('wisp', { tier: 1 });
    g.player.maxMp = 50; g.player.mp = 50; for (let i = 0; i < 6; i++) g.companionTurn(c);
    out.cap = g.player.mp;
    g.player.mp = 0; g.knockDownCompanion(c, 'test'); for (let i = 0; i < 6; i++) g.companionTurn(c);
    out.down = g.player.mp;
    return out;
});
check('wisp glimmer: +1 MP every 3 turns (2 at Tier IV), capped, none when down',
    r.t1.join() === '0,0,1,1,1,2' && r.t4.join() === '0,1,1,2,2,3' && r.cap === 50 && r.down === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { cx, cy, c } = window.__one('wisp', { level: 3 });
    window.__put(c, cx, cy);
    const logs = []; const ol = g.logMessage; g.logMessage = (m, k) => { logs.push(m); return ol.call(g, m, k); };
    try {
        // an unexplored pocket and a secret wall within 6; another secret wall 9 away
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) g.fog[y][x] = 0;
        g.fog[cy][cx] = 2;
        g.map[cy][cx + 4] = 9; g.map[cy][cx + 7 + 2] = 9;
        g.secretWalls.push({ x: cx + 4, y: cy }, { x: cx + 9, y: cy });
        const used = g.useCompanionSkill(c);
        const res = {
            used, cd: c.skillCd, near: g.fog[cy + 6][cx - 6] > 0, edge: g.fog[cy][cx + 6] > 0, beyond: g.fog[cy][cx + 7] === 0,
            s1: g.secretWalls.find(w => w.x === cx + 4).revealed === true, s2: !g.secretWalls.find(w => w.x === cx + 9).revealed,
            log: logs.filter(m => /flare shows a hidden passage/.test(m)).length
        };
        // fully explored with nothing hidden: not used
        c.skillCd = 0; g.secretWalls.forEach(w => { w.revealed = true; });
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) g.fog[y][x] = 1;
        res.nothing = g.useCompanionSkill(c);
        res.saved = JSON.parse(JSON.stringify(g.serializeRun())).secretWalls.some(w => w.revealed);
        return res;
    } finally { g.logMessage = ol; }
});
check('wisp flare reveals secret: fog within 6, secret walls revealed, log, cooldown', r.used && r.cd === 8 && r.near && r.edge && r.beyond && r.s1 && r.s2 && r.log === 1, JSON.stringify(r));
check('wisp flare is not used when nothing is hidden; reveal saves', r.nothing === false && r.saved, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    for (const tier of [1, 5]) {
        const { cx, cy, c } = window.__one('wisp', { level: 6, tier });
        g.player.maxMp = 80; g.player.mp = 10;
        const foe = window.__foe(cx + 2, cy, { statuses: [] });
        g.updateFOV();
        let zeros = 0; for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) if (g.fog[y][x] === 0) zeros++;
        out['z' + tier] = zeros > 0;
        c.gauge = 1000; g.fireCompanionUltimate(c);
        let after = 0; for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) if (g.fog[y][x] === 0) after++;
        out['after' + tier] = after; out['mp' + tier] = g.player.mp;
        out['stun' + tier] = g.hasStatus(foe, 'stun'); out['stunTurns' + tier] = (foe.statuses.find(s => s.type === 'stun') || {}).turns;
    }
    const { cx, cy, c } = window.__one('wisp', { level: 6 });
    g.player.maxMp = 100; g.player.mp = 100;
    // explored >= 60% and MP healthy: no auto fire
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) if (g.fog[y][x] === 0) g.fog[y][x] = 1;
    out.autoFull = g.companionAutoUlt(c);
    g.player.mp = 20; out.autoLowMp = g.companionAutoUlt(c);
    g.player.mp = 100;
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) g.fog[y][x] = 0;
    out.autoUnexplored = g.companionAutoUlt(c);
    return out;
});
check('wisp soulbloom: whole floor explored, +50% max MP', r.z1 && r.after1 === 0 && r.mp1 === 50, JSON.stringify(r));
check('wisp soulbloom: only Tier V stuns foes in view for exactly 1 enemy turn', !r.stun1 && r.stun5 && r.stunTurns5 === 1 && r.after5 === 0, JSON.stringify(r));
check('wisp auto-ult: < 60% explored or < 30% MP only', r.autoFull === false && r.autoLowMp === true && r.autoUnexplored === true, JSON.stringify(r));

// Ruling #4: verify actual enemy turns affected (not just raw status counters)
r = await run(() => {
    const g = window.game; const out = {};
    const undo = window.__noAvoid();
    try {
        // Peck: 2 missed attacks, then hits on 3rd turn
        let o = window.__one('corvus', { level: 3 });
        window.__put(o.c, o.cx - 2, o.cy);
        let e = window.__foe(o.cx + 1, o.cy, { atk: 20 });
        g.updateFOV();
        g.useCompanionSkill(o.c);
        const peckDmg = [];
        for (let i = 0; i < 3; i++) { const h = g.player.hp; g.processEnemyAI(); peckDmg.push(h - g.player.hp); }
        out.peckDmg = peckDmg;

        // Titan Wall T5 shockwave: stuns for exactly 1 enemy turn, then enemy acts on 2nd
        o = window.__one('golem', { level: 6, tier: 5 });
        o.c.stoneskin = 0;
        window.__put(o.c, o.cx - 1, o.cy);
        e = window.__foe(o.cx + 1, o.cy, { atk: 20 });
        g.player.titanWall = 1; o.c.reflect = 50;
        g.tickTitanWall(); // triggers T5 shockwave
        const shockDmg = [];
        for (let i = 0; i < 2; i++) { const h = g.player.hp; g.processEnemyAI(); shockDmg.push(h - g.player.hp); }
        out.shockDmg = shockDmg;

        // Soulbloom T5: stuns for exactly 1 enemy turn, then enemy acts on 2nd
        o = window.__one('wisp', { level: 6, tier: 5 });
        window.__put(o.c, o.cx - 2, o.cy);
        e = window.__foe(o.cx + 1, o.cy, { atk: 20 });
        g.updateFOV(); o.c.gauge = 100; g.fireCompanionUltimate(o.c);
        const bloomDmg = [];
        for (let i = 0; i < 2; i++) { const h = g.player.hp; g.processEnemyAI(); bloomDmg.push(h - g.player.hp); }
        out.bloomDmg = bloomDmg;
    } finally { undo(); }
    return out;
});
check('ruling #4 actual enemy actions: Peck misses 2 then hits; T5 stuns skip 1 then act',
    r.peckDmg[0] === 0 && r.peckDmg[1] === 0 && r.peckDmg[2] > 0
    && r.shockDmg[0] === 0 && r.shockDmg[1] > 0
    && r.bloomDmg[0] === 0 && r.bloomDmg[1] > 0, JSON.stringify(r));

// ---------- moth ----------
r = await run(() => {
    const g = window.game; const out = {};
    for (const tier of [1, 4]) {
        const { c } = window.__one('moth', { tier });
        g.player.statuses = [{ type: 'poison', turns: 9 }, { type: 'burn', turns: 9 }, { type: 'haste', turns: 9 }, { type: 'bleed', turns: 9 }, { type: 'chill', turns: 9 }];
        const seq = [];
        for (let i = 0; i < 10; i++) { g.companionTurn(c); seq.push(g.player.statuses.map(s => s.type).join('/')); }
        out['t' + tier] = seq;
    }
    return out;
});
check('moth purify: oldest debuff every 5 turns (3 at Tier IV), buffs untouched',
    r.t1[3] === 'poison/burn/haste/bleed/chill' && r.t1[4] === 'burn/haste/bleed/chill' && r.t1[9] === 'haste/bleed/chill'
    && r.t4[1] === 'poison/burn/haste/bleed/chill' && r.t4[2] === 'burn/haste/bleed/chill' && r.t4[5] === 'haste/bleed/chill' && r.t4[8] === 'haste/chill', JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { c } = window.__one('moth', { level: 3 });
    g.player.maxHp = 200; g.player.hp = 190;
    const healthy = g.useCompanionSkill(c);
    g.player.hp = 100; c.skillCd = 0;
    const used = g.useCompanionSkill(c); const hp1 = g.player.hp;
    // real gear instead of a patched companionSkillMods: Halo Silk Tier IV adds +10% to Mending Dust
    g.player.hp = 100; c.skillCd = 0;
    c.gear.armor = { id: 'halo_silk', tier: 4 }; g.refreshCompanionStats(c);
    g.useCompanionSkill(c); const hp2 = g.player.hp; c.gear.armor = null; g.refreshCompanionStats(c);
    return { healthy, used, cd: c.skillCd, hp1, hp2 };
});
check('moth mending dust: below 60% HP only, heals 20% max HP (+skill-mod %)', r.healthy === false && r.used && r.cd === 6 && r.hp1 === 140 && r.hp2 === 160, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    for (const tier of [1, 5]) {
        const { cx, cy, c } = window.__one('moth', { level: 6, tier });
        g.zones = [];
        c.gauge = 1000; g.fireCompanionUltimate(c);
        const z = g.zones.find(x => x.sanctuary);
        out['z' + tier] = z && { x: z.x - cx, y: z.y - cy, turns: z.turns, floorOne: z.floorOne };
        g.player.maxHp = 1000; g.player.hp = 50;
        out['hit' + tier] = g.damagePlayer(100000); out['hp' + tier] = g.player.hp;
    }
    const { c } = window.__one('moth', { level: 6 });
    g.player.maxHp = 100; g.player.hp = 100; c.gauge = 1000;
    out.autoHealthy = g.companionAutoUlt(c);
    g.player.hp = 40; out.autoHurt = g.companionAutoUlt(c);
    return out;
});
check('moth sanctuary: 5 turns at the player, floorOne only at Tier V',
    r.z1 && r.z1.turns === 5 && !r.z1.floorOne && r.hp1 === 0 && r.z5 && r.z5.turns === 5 && r.z5.floorOne && r.hp5 === 1, JSON.stringify(r));
check('moth sanctuary auto-ult only below 50% HP', r.autoHealthy === false && r.autoHurt === true, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const { c } = window.__one('wolf', { level: 6 });
    const foe = window.__foe(g.player.x + 3, g.player.y, { statuses: [{ type: 'stun', turns: 99 }] });
    g.updateFOV();
    return { wolfAuto: g.companionAutoUlt(c), };
});
check('default auto-ult rule (wolf): an aware foe in view within 4', r.wolfAuto === true, JSON.stringify(r));

// ---------- batch B: nyx ----------
r = await run(() => {
    const g = window.game; const out = {};
    const ro = Math.random;
    const drops = (tier, rnd, boss = false) => {
        const { cx, cy } = window.__one('nyx', { tier });
        let n = 0; const od = g.dropLootAt; g.dropLootAt = () => { n++; };
        Math.random = () => rnd;
        try {
            const e = window.__foe(cx + 3, cy, { hp: 0, isBoss: boss, codexKey: boss ? 'goblin_scout' : 'goblin_scout' });
            g.checkEnemyDeaths();
        } finally { Math.random = ro; g.dropLootAt = od; }
        return n;
    };
    try {
        out.always = drops(1, 0); out.none = drops(1, 0.99); out.t1 = drops(1, 0.2); out.t4 = drops(4, 0.2);
        out.boss = drops(1, 0, true);
    } catch (x) { out.err = String(x); }
    Math.random = ro;
    return out;
});
check('nyx pilfer: 15% extra drop (25% at Tier IV)', !r.err && r.always === 2 && r.none === 0 && r.t1 === 1 && r.t4 === 2, JSON.stringify(r));
check('nyx pilfer skips bosses', !r.err && r.boss === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('nyx', { level: 3 });
    window.__put(c, cx - 3, cy);
    g.player.maxHp = 100; g.player.hp = 30;
    const f1 = window.__foe(cx + 1, cy), f2 = window.__foe(cx, cy + 1), far = window.__foe(cx + 5, cy + 5);
    out.used = g.useCompanionSkill(c);
    out.pl = [g.player.x - cx, g.player.y - cy]; out.nyx = [c.x - cx, c.y - cy];
    const t = (e) => (e.statuses.find(s => s.type === 'taunted') || {});
    out.t1 = t(f1); out.t2 = t(f2); out.far = !!t(far).by; out.cd = c.skillCd;
    // refused when healthy / only one foe
    g.player.hp = 90; c.skillCd = 0; out.healthy = g.useCompanionSkill(c);
    g.player.hp = 30; g.enemies = [f1, far]; out.oneFoe = g.useCompanionSkill(c);
    return out;
});
check('nyx shadow swap: trade tiles, adjacent foes taunted by nyx (1 action = 2), cd 7',
    r.used && r.pl[0] === -3 && r.pl[1] === 0 && r.nyx[0] === 0 && r.nyx[1] === 0 && r.t1.by === 'nyx' && r.t1.turns === 2 && r.t2.by === 'nyx' && !r.far && r.cd === 7, JSON.stringify(r));
check('nyx shadow swap: refused when healthy or with fewer than 2 foes', r.healthy === false && r.oneFoe === false, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('nyx', { level: 6 });
    const calls = []; const oa = g.companionAttack;
    g.companionAttack = function (cc, e, m, o) { calls.push({ m, crit: !!(o && o.forceCrit) }); return oa.call(this, cc, e, m, o); };
    // tank: all nine strikes land on it
    const tank = window.__foe(cx + 3, cy, { hp: 100000, maxHp: 100000 });
    g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
    out.tank = calls.length; out.crit = calls.every(k => k.crit); out.mult = calls[0] && calls[0].m; out.gauge = c.gauge;
    // two fragile foes: chain, then stop early
    calls.length = 0; g.enemies = [];
    const a = window.__foe(cx + 2, cy, { hp: 1, maxHp: 1 }), b = window.__foe(cx + 5, cy + 1, { hp: 1, maxHp: 1 });
    g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
    out.chain = calls.length; out.dead = a.hp <= 0 && b.hp <= 0; out.gauge2 = c.gauge;
    g.companionAttack = oa;
    return out;
});
check('nyx nine shadows: 9 guaranteed crits at 0.8x, gauge stays 0 below Tier V', r.tank === 9 && r.crit && Math.abs(r.mult - 0.8) < 1e-9 && r.gauge === 0, JSON.stringify(r));
check('nyx nine shadows chains and stops when no foe is left', r.chain === 2 && r.dead && r.gauge2 === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    const { cx, cy, c } = window.__one('nyx', { level: 6, tier: 5 });
    const a = window.__foe(cx + 2, cy, { hp: 1, maxHp: 1 }), b = window.__foe(cx + 3, cy + 1, { hp: 1, maxHp: 1 }), tank = window.__foe(cx + 3, cy - 1, { hp: 100000, maxHp: 100000 });
    g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
    return { gauge: c.gauge, dead: a.hp <= 0 && b.hp <= 0 };
});
check('nyx T5: each kill refunds 10 gauge after the reset (2 kills = 20)', r.dead && r.gauge === 20, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const ro = Math.random;
    const { c } = window.__one('nyx', { level: 6 });
    g.companionAutoUlt(c); out.none = g.companionAutoUlt(c);
    return out;
});
check('nyx auto-ult needs 2 foes in view', r.none === false, JSON.stringify(r));

// ---------- batch B: corvus ----------
r = await run(() => {
    const g = window.game; const out = {};
    for (const tier of [1, 4]) {
        const { cx, cy, c } = window.__one('corvus', { tier });
        const e = window.__foe(cx + 1, cy);
        g.companionAttack(c, e);
        const m = e.statuses.find(s => s.type === 'marked');
        out['t' + tier] = m && { pct: m.pct, turns: m.turns };
    }
    return out;
});
check('corvus marks on hit: +10% (+20% Tier IV) for 3 turns (4 ticks)', r.t1 && r.t1.pct === 10 && r.t1.turns === 4 && r.t4 && r.t4.pct === 20, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const toasts = []; const ot = g.showLoreToast; g.showLoreToast = (m) => { toasts.push(m); };
    try {
        const { cx, cy } = window.__one('corvus', {});
        toasts.length = 0; // discard any Floor 1 spawn toast from startGame before __arena cleared enemies
        g.companionFloorStart(); out.none = toasts.length;
        window.__foe(cx + 4, cy, { elite: true });
        g.companionFloorStart(); out.one = toasts.filter(t => /something strong waits on this floor/.test(t)).length;
        out.text = toasts[0];
        window.__one('wolf', {}); toasts.length = 0; window.__foe(g.player.x + 4, g.player.y, { elite: true });
        g.companionFloorStart(); out.wolf = toasts.length;
    } finally { g.showLoreToast = ot; }
    return out;
});
check('corvus omen toast: only with an elite, once per floor start, only for corvus', r.none === 0 && r.one === 1 && r.wolf === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('corvus', { level: 3 });
    window.__put(c, cx + 1, cy);
    const near = window.__foe(cx + 3, cy), far = window.__foe(cx + 6, cy + 1);
    g.updateFOV();
    out.used = g.useCompanionSkill(c);
    const b = near.statuses.find(s => s.type === 'blind');
    out.blind = b && b.turns; out.hit = near.hp < near.maxHp; out.farBlind = g.hasStatus(far, 'blind'); out.cd = c.skillCd;
    g.enemies = [far]; c.skillCd = 0; out.refused = g.useCompanionSkill(c);
    return out;
});
check('corvus peck: nearest aware foe within 3 blinded 2 attacks (3 ticks), hit, cd 4', r.used && r.blind === 3 && r.hit && !r.farBlind && r.cd === 4 && r.refused === false, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    for (const tier of [1, 5]) {
        const { cx, cy, c } = window.__one('corvus', { level: 6, tier });
        const a = window.__foe(cx + 2, cy), b = window.__foe(cx + 3, cy + 2);
        const hid = window.__foe(cx - 7, cy); // out of view (fog)
        g.fog[hid.y][hid.x] = 0;
        g.updateFOV(); g.fog[hid.y][hid.x] = 0;
        c.gauge = 100; g.fireCompanionUltimate(c);
        const st = (e, t) => e.statuses.find(s => s.type === t);
        out['t' + tier] = { blind: st(a, 'blind').turns, bleed: st(a, 'bleed').turns, frenzy: !!st(a, 'blind').blindFrenzy, both: !!st(b, 'blind'), hidden: g.hasStatus(hid, 'blind') };
    }
    // frenzy: a flagged blind foe hits its neighbour half the time instead of missing
    const ro = Math.random;
    const { cx, cy } = window.__one('corvus', { level: 6, tier: 5 });
    const x = window.__foe(cx + 3, cy - 3, { atk: 30 }), y = window.__foe(cx + 4, cy - 3);
    g.applyStatus(x, 'blind', 5, { blindFrenzy: true });
    Math.random = () => 0; out.hit1 = g.enemyBlindMiss(x); out.yHurt = y.hp < y.maxHp;
    y.hp = y.maxHp; Math.random = () => 0.9; out.hit2 = g.enemyBlindMiss(x); out.yClean = y.hp === y.maxHp;
    x.statuses = []; g.applyStatus(x, 'blind', 5); Math.random = () => 0; g.enemyBlindMiss(x); out.noFlag = y.hp === y.maxHp;
    Math.random = ro;
    // gear mult: extra pecks on every blinded foe
    const o = window.__one('corvus', { level: 6 }); const f = window.__foe(o.cx + 2, o.cy); const f2 = window.__foe(o.cx + 2, o.cy + 1);
    g.updateFOV(); const um = g.ultimateMods; g.ultimateMods = () => ({ mult: 2, extra: 1, heal: 0, statuses: [{ type: 'burn', turns: 3 }] });
    o.c.gauge = 100; g.fireCompanionUltimate(o.c); g.ultimateMods = um;
    out.mult = f.hp < f.maxHp; out.extra = f.statuses.find(s => s.type === 'blind').turns; out.status = g.hasStatus(f, 'burn'); out.mgauge = o.c.gauge;
    return out;
});
check('corvus murder: blind 3 turns (4 ticks) + bleed 4 on every foe in view, none hidden',
    r.t1.blind === 4 && r.t1.bleed === 4 && r.t1.both && !r.t1.hidden && !r.t1.frenzy, JSON.stringify(r));
check('corvus T5 frenzy: blinded foe hits a neighbour half the time, only with the flag',
    r.t5.frenzy && r.hit1 === true && r.yHurt && r.hit2 === true && r.yClean && r.noFlag, JSON.stringify(r));
check('corvus murder: gear ultimate mods apply (mult pecks, extra blind turns, statuses)', r.mult && r.extra === 5 && r.status && r.mgauge === 0, JSON.stringify(r));


r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('nyx', { level: 6 });
    const calls = []; const oa = g.companionAttack;
    g.companionAttack = function (cc, e, m, o) { calls.push(m); return oa.call(this, cc, e, m, o); };
    const tank = window.__foe(cx + 3, cy, { hp: 100000, maxHp: 100000 });
    g.updateFOV();
    const um = g.ultimateMods; g.ultimateMods = () => ({ mult: 1.5, extra: 2, heal: 0, statuses: [{ type: 'burn', turns: 3 }] });
    c.gauge = 100; g.fireCompanionUltimate(c);
    g.ultimateMods = um; g.companionAttack = oa;
    out.n = calls.length; out.m = calls[0]; out.burn = g.hasStatus(tank, 'burn');
    return out;
});
check('nyx nine shadows: gear mods apply (extra adds strikes, mult scales damage, statuses land)', r.n === 11 && Math.abs(r.m - 1.2) < 1e-9 && r.burn, JSON.stringify(r));

// ---------- batch B: chompers ----------
r = await run(() => {
    const g = window.game; const out = {};
    const KEY = 'archonDescent_autosave';
    window.__arena(['chompers']);
    out.start = g.inventory.length; out.bonus = g.bagBonus;
    g.level++; g.generateLevel(); g.transition = null;
    out.next = g.inventory.length;
    localStorage.setItem(KEY, JSON.stringify(g.serializeRun()));
    out.saved = JSON.parse(localStorage.getItem(KEY)).bagBonus;
    g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    out.resumed = g.inventory.length; out.resumedBonus = g.bagBonus;
    localStorage.removeItem(KEY);
    window.__arena(['wolf']); out.wolf = g.inventory.length; out.wolfBonus = g.bagBonus;
    window.__arena(['chompers']); window.__tier('chompers', 4); window.__start('warrior'); out.t4 = g.inventory.length;
    return out;
});
check('chompers bag +2 once: 14 at start, still 14 after a floor and a resume; [wolf] 12; Tier IV 15',
    r.start === 14 && r.bonus === 2 && r.next === 14 && r.saved === 2 && r.resumed === 14 && r.resumedBonus === 2 && r.wolf === 12 && r.wolfBonus === 0 && r.t4 === 15, JSON.stringify(r));

// Ruling #3: verify Bag screen DOM renders Chompers' extra slots
await run(() => { window.__arena(['chompers']); window.game.emitHud(); });
await page.click('button[aria-label*="Character and inventory"]');
await page.waitForSelector('.drawer .bag .slot');
const bagDom = await page.evaluate(() => ({
    slots: document.querySelectorAll('.drawer .bag .slot').length,
    label: [...document.querySelectorAll('.drawer__label')].find(el => el.textContent.startsWith('Bag'))?.textContent?.trim()
}));
await page.click('button[aria-label="Close character panel"]');
check('ruling #3 bag screen DOM renders 14 slots with Chompers', bagDom.slots === 14 && /\/14$/.test(bagDom.label || ''), JSON.stringify(bagDom));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('chompers', { level: 3 });
    const it = (id, rarity, type, statBonus, extra = {}) => ({ id, name: id, rarity, type, statBonus, icon: 'x', ...extra });
    g.equipped.armor = it('equippedCommon', 'common', 'armor', 1);
    g.inventory = Array(14).fill(null);
    g.inventory[0] = it('leg', 'legendary', 'weapon', 1);
    g.inventory[1] = it('rare', 'rare', 'weapon', 1);
    g.inventory[2] = it('ars', 'epic', 'weapon', 1, { arsenalId: 'x', arsenalTier: 1 });
    g.inventory[3] = g.equipped.armor;
    g.inventory[4] = it('worn', 'common', 'weapon', 8);
    g.inventory[5] = it('plain', 'common', 'weapon', 12);
    const atk0 = c.atk;
    const logs = []; const ol = g.logMessage; g.logMessage = (m, k) => { logs.push(m); return ol.call(g, m, k); };
    try {
        out.used = g.useCompanionSkill(c);
        out.left = g.inventory.filter(Boolean).map(i => i.id);
        out.devoured = c.devoured; out.gain = c.atk - atk0; out.cd = c.skillCd;
        g.refreshCompanionStats(c); out.kept = c.atk - atk0;
        out.log = logs.find(m => /devours/.test(m));
        c.skillCd = 0; out.second = g.useCompanionSkill(c); out.left2 = g.inventory.filter(Boolean).length;
        // next floor, but an aware foe is in view
        g.level++; c.skillCd = 0;
        const e = window.__foe(cx + 3, cy); g.updateFOV();
        out.inCombat = g.useCompanionSkill(c); out.left3 = g.inventory.filter(Boolean).length;
        // no foe: eats the 12-point common, +3 (ceil 25%); then nothing qualifies
        g.enemies = []; c.skillCd = 0; out.third = g.useCompanionSkill(c); out.devoured3 = c.devoured;
        g.level++; c.skillCd = 0; out.nothing = g.useCompanionSkill(c);
        out.safe = ['leg', 'rare', 'ars', 'equippedCommon'].every(id => g.inventory.some(i => i && i.id === id));
        // minimum +1 on the main stat (armor -> def)
        g.level++; c.skillCd = 0; g.inventory[6] = it('rag', 'common', 'shield', 0); const d0 = c.devoured.def;
        g.useCompanionSkill(c); out.minDef = c.devoured.def - d0;
    } finally { g.logMessage = ol; }
    return out;
});
check('chompers devour rules: only the plain common (lowest value) is eaten, +25% rounded up to ATK, cd 20',
    r.used && JSON.stringify(r.left) === JSON.stringify(['leg', 'rare', 'ars', 'equippedCommon', 'plain']) && r.devoured.atk === 2 && r.gain === 2 && r.kept === 2 && r.cd === 20 && /Chompers devours worn \(\+2/.test(r.log), JSON.stringify(r));
check('chompers devour: once per floor, never with an aware foe in view, false when nothing qualifies',
    r.second === false && r.left2 === 5 && r.inCombat === false && r.left3 === 5 && r.third === true && r.devoured3.atk === 5 && r.nothing === false && r.safe && r.minDef === 1, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const spits = (tier, rnd, dist, down = false) => {
        const { cx, cy, c } = window.__one('chompers', { tier });
        window.__put(c, cx + 1, cy);
        if (down) g.knockDownCompanion(c, 'test');
        const e = window.__foe(c.x + dist, c.y, { hp: 0 });
        const calls = []; const od = g.dropGoldAt; g.dropGoldAt = function (x, y, a) { calls.push({ x, y, a }); return od.call(this, x, y, a); };
        const ro = Math.random; Math.random = () => rnd;
        const logs = []; const ol = g.logMessage; g.logMessage = (m, k) => { logs.push(m); return ol.call(g, m, k); };
        try { g.checkEnemyDeaths(); } finally { Math.random = ro; g.dropGoldAt = od; g.logMessage = ol; }
        const spit = calls.filter(k => k.a === 5 + g.level);
        return { n: spit.length, at: spit[0] && spit[0].x === e.x && spit[0].y === e.y, log: logs.filter(m => m === 'Chompers spits out a coin!').length };
    };
    out.hit = spits(1, 0.05, 2); out.miss = spits(1, 0.15, 2); out.t4 = spits(4, 0.15, 3); out.far = spits(1, 0.05, 4); out.down = spits(1, 0.05, 1, true);
    return out;
});
check('chompers spit gold: 10% (20% Tier IV) on a kill within 3, 5+depth gold at the kill, logged',
    r.hit.n === 1 && r.hit.at && r.hit.log === 1 && r.miss.n === 0 && r.t4.n === 1 && r.far.n === 0 && r.down.n === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    let { cx, cy, c } = window.__one('chompers', { level: 6 });
    const loot = []; const od = g.dropLootAt; g.dropLootAt = function (x, y, rar) { loot.push({ x, y, rar }); return od.call(this, x, y, rar); };
    try {
        const normal = window.__foe(cx + 2, cy, { hp: 5000, maxHp: 5000 });
        const elite = window.__foe(cx + 3, cy, { elite: true, hp: 500, maxHp: 500 });
        const farElite = window.__foe(cx + 6, cy, { elite: true, hp: 500, maxHp: 500 });
        g.updateFOV(); c.gauge = 100; out.fired = g.fireCompanionUltimate(c);
        out.elite = elite.dying && elite.hp <= 0; out.by = elite.killedBy; out.normal = normal.hp; out.far = farElite.hp;
        out.loot = loot.filter(l => l.x === elite.x && l.y === elite.y).length;
        // no elite: the strongest normal foe
        g.enemies = []; loot.length = 0;
        const weak = window.__foe(cx + 2, cy, { hp: 50, maxHp: 50 }), strong = window.__foe(cx - 2, cy, { hp: 900, maxHp: 900 });
        g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
        out.strong = strong.dying; out.weak = weak.hp;
        // a boss loses 20% of its max HP and lives
        g.enemies = [];
        const boss = window.__foe(cx + 2, cy, { isBoss: true, hp: 1000, maxHp: 1000 }), minion = window.__foe(cx - 2, cy, { hp: 1000, maxHp: 1000 });
        g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
        out.boss = boss.hp; out.minion = minion.hp;
        // spec: "swallow an elite (or boss HP chunk)": an elite in reach is taken before the boss
        const jElite = window.__foe(cx - 2, cy + 1, { elite: true, hp: 1000, maxHp: 1000 });
        boss.hp = 1000; g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
        out.eliteFirst = (jElite.dying || jElite.hp <= 0) && boss.hp === 1000;
        g.enemies = g.enemies.filter(e => e !== jElite);
        // gear mods: mult scales the chunk, statuses land on the surviving boss
        const um = g.ultimateMods; g.ultimateMods = () => ({ mult: 1.5, extra: 0, heal: 0, statuses: [{ type: 'burn', turns: 3 }] });
        boss.hp = 1000; c.gauge = 100; g.fireCompanionUltimate(c); g.ultimateMods = um;
        out.bossMod = boss.hp; out.burn = g.hasStatus(boss, 'burn');
        // Tier V: an extra rarity roll (10% legendary)
        ({ cx, cy, c } = window.__one('chompers', { level: 6, tier: 5 }));
        const gens = []; const og = g.generateProceduralItem; g.generateProceduralItem = function (f) { gens.push(f || null); return og.call(this, f); };
        const ro = Math.random;
        try {
            loot.length = 0; window.__foe(cx + 2, cy, { elite: true }); g.updateFOV();
            Math.random = () => 0.05; c.gauge = 100; g.fireCompanionUltimate(c); Math.random = ro;
            out.t5 = loot[0] && loot[0].rar; out.t5gen = gens[0];
            loot.length = 0; gens.length = 0; g.enemies = []; window.__foe(cx + 2, cy, { elite: true }); g.updateFOV();
            Math.random = () => 0.5; c.gauge = 100; g.fireCompanionUltimate(c); Math.random = ro;
            out.t5miss = loot[0] && (loot[0].rar || null);
            ({ cx, cy, c } = window.__one('chompers', { level: 6, tier: 1 }));
            loot.length = 0; window.__foe(cx + 2, cy, { elite: true }); g.updateFOV();
            Math.random = () => 0.05; c.gauge = 100; g.fireCompanionUltimate(c); Math.random = ro;
            out.t1 = loot[0] && (loot[0].rar || null);
        } finally { Math.random = ro; g.generateProceduralItem = og; }
    } finally { g.dropLootAt = od; }
    return out;
});
check('chompers jackpot: swallows the elite within 4 (credited, loot at its tile), others untouched',
    r.fired && r.elite && r.by === 'Chompers' && r.normal === 5000 && r.far === 500 && r.loot === 2 && r.strong && r.weak === 50, JSON.stringify(r));
check('chompers jackpot: a boss loses 20% max HP (mods: 1.5x chunk + statuses)', r.boss === 800 && r.minion === 1000 && r.bossMod === 700 && r.burn, JSON.stringify(r));
check('chompers jackpot: an elite in reach is swallowed before a boss', r.eliteFirst, JSON.stringify(r));
check('chompers jackpot T5: extra rarity roll gives a legendary at 10%, none below Tier V', r.t5 === 'legendary' && r.t5gen === 'legendary' && r.t5miss === null && r.t1 === null, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('chompers', { level: 1 });
    window.__put(c, cx + 1, cy);
    g.itemsOnGround = []; g.dropGoldAt(cx + 4, cy + 1, 50);
    const pile = g.itemsOnGround[0]; const gold0 = g.player.gold;
    for (let i = 0; i < 6 && g.itemsOnGround.includes(pile); i++) g.companionAct(c);
    out.taken = !g.itemsOnGround.includes(pile); out.gold = g.player.gold - gold0; out.amount = pile.amount;
    // an aware foe in view: no chasing
    window.__put(c, cx + 1, cy);
    g.dropGoldAt(cx + 4, cy + 1, 50); const pile2 = g.itemsOnGround[g.itemsOnGround.length - 1];
    window.__foe(cx - 4, cy); g.updateFOV();
    for (let i = 0; i < 6; i++) g.companionAct(c);
    out.left = g.itemsOnGround.includes(pile2);
    // a pile beyond 4 tiles of Chompers is ignored
    g.enemies = []; window.__put(c, cx + 1, cy); g.itemsOnGround = [];
    g.dropGoldAt(cx + 7, cy, 50); const pile3 = g.itemsOnGround[0];
    for (let i = 0; i < 3; i++) g.companionAct(c);
    out.farLeft = g.itemsOnGround.includes(pile3);
    return out;
});
check('chompers greedy: walks onto a gold pile within 4 and collects it for the player; not with a foe in view, not beyond 4',
    r.taken && r.gold === r.amount && r.left && r.farLeft, JSON.stringify(r));

// ---------- batch B: sporeling ----------
r = await run(() => {
    const g = window.game; const out = {};
    for (const tier of [1, 4]) {
        const { cx, cy, c } = window.__one('sporeling', { tier });
        window.__put(c, cx + 2, cy);
        const n1 = window.__foe(c.x + 1, c.y), n2 = window.__foe(c.x, c.y + 2), n3 = window.__foe(c.x + 3, c.y);
        g.knockDownCompanion(c, 'test');
        const p = (e) => (e.statuses.find(s => s.type === 'poison') || {}).turns || 0;
        out['t' + tier] = [p(n1), p(n2), p(n3)];
    }
    return out;
});
check('sporeling rot cloud: knocked down, poisons foes within 1 (2 at Tier IV) for 3 turns',
    JSON.stringify(r.t1) === '[3,0,0]' && JSON.stringify(r.t4) === '[3,3,0]', JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('sporeling', { level: 3 });
    window.__put(c, cx + 2, cy);
    const far = window.__foe(c.x + 4, c.y); g.updateFOV();
    out.refused = g.useCompanionSkill(c);
    window.__foe(c.x + 2, c.y + 1); g.updateFOV();
    out.used = g.useCompanionSkill(c); out.cd = c.skillCd;
    const minis = g.ownedSummons('sporeling');
    out.n = minis.length;
    out.ok = minis.every(m => m.name === 'Sporeling Mini' && m.atk === Math.round(c.atk * 0.4) && m.turnsLeft === 10 && m.owner === 'sporeling' && m.risen && Math.max(Math.abs(m.x - c.x), Math.abs(m.y - c.y)) === 1);
    return out;
});
check('sporeling bloom: 3 minis (40% atk, 10 turns) next to it when a foe is within 2; refused otherwise; cd 12',
    r.refused === false && r.used && r.n === 3 && r.ok && r.cd === 12, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    let { cx, cy, c } = window.__one('sporeling', { level: 6 });
    const a = window.__foe(cx + 2, cy), b = window.__foe(cx + 3, cy + 1), far = window.__foe(cx - 7, cy);
    g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
    const st = (e, t) => (e.statuses.find(s => s.type === t) || {}).turns || 0;
    out.a = [st(a, 'poison'), st(a, 'chill')]; out.far = st(far, 'poison'); out.window = c.fungalTurns;
    a.hp = 0; g.checkEnemyDeaths();
    const m = g.ownedSummons('sporeling').find(s => s.name === 'Mushroom');
    out.rose = !!m && m.x === a.x && m.y === a.y && m.atk === Math.round(c.atk * 0.5) && m.turnsLeft === 10 && !m.floorLong;
    const clean = window.__foe(cx - 2, cy); clean.hp = 0; g.checkEnemyDeaths();
    out.cleanRose = g.ownedSummons('sporeling').some(s => s.x === clean.x && s.y === clean.y);
    // the window closes after 6 turns
    for (let i = 0; i < 6; i++) g.tickCompanionKit(c);
    out.closed = c.fungalTurns; b.hp = 0; g.checkEnemyDeaths();
    out.lateRose = g.ownedSummons('sporeling').some(s => s.x === b.x && s.y === b.y);
    // Tier V: floor-long mushrooms
    ({ cx, cy, c } = window.__one('sporeling', { level: 6, tier: 5 }));
    const t = window.__foe(cx + 2, cy); g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
    t.hp = 0; g.checkEnemyDeaths();
    const m5 = g.ownedSummons('sporeling')[0];
    out.t5 = !!m5 && m5.floorLong === true && m5.turnsLeft === undefined;
    // gear mods: extra lengthens poison and window, mult scales mushrooms, statuses land
    ({ cx, cy, c } = window.__one('sporeling', { level: 6 }));
    const u = window.__foe(cx + 2, cy); g.updateFOV();
    const um = g.ultimateMods; g.ultimateMods = () => ({ mult: 2, extra: 2, heal: 0, statuses: [{ type: 'burn', turns: 3 }] });
    c.gauge = 100; g.fireCompanionUltimate(c); g.ultimateMods = um;
    out.modPoison = st(u, 'poison'); out.modWindow = c.fungalTurns; out.modBurn = g.hasStatus(u, 'burn');
    u.hp = 0; g.checkEnemyDeaths();
    const mm = g.ownedSummons('sporeling')[0]; out.modAtk = mm && mm.atk; out.wantAtk = Math.round(c.atk * 0.5 * 2);
    return out;
});
check('sporeling fungal bloom: poison 4 + chill 2 (3 ticks) on foes within 5 in view, 6-turn rise window',
    JSON.stringify(r.a) === '[4,3]' && r.far === 0 && r.window === 6, JSON.stringify(r));
check('sporeling fungal rise: a poisoned foe rises as a Mushroom (50% atk, 10 turns); clean or late kills do not',
    r.rose && !r.cleanRose && r.closed === 0 && !r.lateRose, JSON.stringify(r));
check('sporeling fungal bloom T5 mushrooms are floor-long; gear mods apply (extra, mult, statuses)',
    r.t5 && r.modPoison === 6 && r.modWindow === 8 && r.modBurn && r.modAtk === r.wantAtk, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('sporeling', { level: 6 });
    window.__put(c, cx + 2, cy);
    for (let i = 0; i < 5; i++) g.addRisenAlly({ x: cx - 5 + i, y: cy - 5, name: 'Mushroom', icon: 'm', color: '#fff', atk: 1, turnsLeft: 10, owner: 'sporeling' });
    window.__foe(c.x + 2, c.y); g.updateFOV();
    out.used = g.useCompanionSkill(c); out.n = g.ownedSummons('sporeling').length;
    c.skillCd = 0; out.full = g.useCompanionSkill(c);
    // the rise is skipped silently at the cap
    c.gauge = 100; g.fireCompanionUltimate(c);
    const v = window.__foe(cx - 2, cy + 2); g.applyStatus(v, 'poison', 4); v.hp = 0; g.checkEnemyDeaths();
    out.afterRise = g.ownedSummons('sporeling').length;
    return out;
});
check('sporeling summon cap 6: with 5 alive a Bloom adds only 1; a full cap refuses Bloom and skips the rise',
    r.used && r.n === 6 && r.full === false && r.afterRise === 6, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const KEY = 'archonDescent_autosave';
    for (const tier of [1, 5]) {
        const { cx, cy } = window.__one('sporeling', { level: 6, tier });
        const opts = tier === 5 ? { floorLong: true } : { turnsLeft: 10 };
        g.addRisenAlly({ x: cx - 3, y: cy - 3, name: 'Mushroom', icon: 'm', color: '#fff', atk: 1, owner: 'sporeling', ...opts });
        if (tier === 5) {
            // Ruling #2: floorLong survives full save/resume roundtrip
            localStorage.setItem(KEY, JSON.stringify(g.serializeRun()));
            g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
            localStorage.removeItem(KEY);
            const resumed = g.ownedSummons('sporeling')[0];
            out.resumedFl = !!(resumed && resumed.floorLong === true && resumed.turnsLeft === undefined);
        }
        for (let i = 0; i < 12; i++) g.updateAllies();
        out['live' + tier] = g.ownedSummons('sporeling').length;
        // Also verify a timed mushroom still alive (turnsLeft > 0) clears on floor change
        if (tier === 1) {
            g.addRisenAlly({ x: cx - 3, y: cy - 3, name: 'Mushroom', icon: 'm', color: '#fff', atk: 1, owner: 'sporeling', turnsLeft: 8 });
            out.beforeNext1 = g.ownedSummons('sporeling').length;
        }
        g.level++; g.generateLevel(); g.transition = null;
        out['next' + tier] = g.ownedSummons('sporeling').length;
    }
    return out;
});
check('risen mushrooms: below T5 expire and clear on floor change; T5 floorLong survives resume + 12 turns, clears on next floor',
    r.live1 === 0 && r.beforeNext1 === 1 && r.next1 === 0 && r.resumedFl && r.live5 === 1 && r.next5 === 0, JSON.stringify(r));

// ---------- Necromancer leaves companion-owned allies alone ----------
r = await run(async () => {
    const g = window.game; const out = {};
    const { SKILL_ACTIONS } = await import('/src/game/skillActions.js');
    const { cx, cy } = window.__one('sporeling', { level: 6 });
    g.addRisenAlly({ x: cx - 3, y: cy - 3, name: 'Mushroom', icon: 'm', color: '#fff', atk: 1, turnsLeft: 10, owner: 'sporeling' });
    g.allies.push({ x: cx + 3, y: cy + 3, visualX: cx + 3, visualY: cy + 3, type: 'summon', name: 'Raised Skeleton', turnsLeft: 5, atk: 1, hitFlash: 0, knockX: 0, knockY: 0 });
    SKILL_ACTIONS.bone_armor.call(g, { power: 1, t5: false });
    out.shield = g.player.boneShield; out.want = Math.round(g.player.maxHp * 0.25);
    SKILL_ACTIONS.army_of_the_dead.call(g, { power: 1, t5: false });
    out.mush = g.ownedSummons('sporeling').length;
    out.oldSkel = g.allies.some(a => a.name === 'Raised Skeleton' && a.turnsLeft === 5);
    return out;
});
check('necromancer: Bone Armor ignores and Army of the Dead keeps companion-owned allies', r.shield === r.want && r.mush === 1 && !r.oldSkel, JSON.stringify(r));

r = await run(async () => {
    const { COMPANION_DB } = await import('/src/game/companionData.js');
    const p = COMPANION_DB.chompers.passive;
    return { spit: p.spitChance, t4: p.t4SpitChance };
});
check('chompers spit chance lives in data (10 / 20)', r.spit === 10 && r.t4 === 20, JSON.stringify(r));

// ---------- Task 6: new gear effects (lifesteal, healPlayerOnHit, mpOnHit, blind/marked onHit) + kit ult/skill mods ----------
r = await run(() => {
    const g = window.game; const out = {};
    // lifesteal (Moonlit Fang on Nyx)
    let { cx, cy, c } = window.__one('nyx', { level: 3 });
    c.gear.weapon = { id: 'moonlit_fang', tier: 1 }; g.refreshCompanionStats(c);
    c.hp = Math.max(1, Math.floor(c.maxHp / 2)); const nyxHp0 = c.hp;
    let e = window.__foe(cx + 1, cy, { hp: 1000, maxHp: 1000 });
    g.companionAttack(c, e);
    out.lifesteal = c.hp - nyxHp0;

    // healPlayerOnHit (Sunpollen on Moth)
    ({ cx, cy, c } = window.__one('moth', { level: 3 }));
    c.gear.weapon = { id: 'sunpollen', tier: 1 }; g.refreshCompanionStats(c);
    g.player.maxHp = 500; g.player.hp = 300;
    e = window.__foe(cx + 1, cy, { hp: 1000, maxHp: 1000 });
    g.companionAttack(c, e);
    out.healPlayer = g.player.hp - 300;

    // mpOnHit (Glimmer Proboscis on Moth)
    c.gear.weapon = { id: 'glimmer_proboscis', tier: 1 }; g.refreshCompanionStats(c);
    g.player.maxMp = 100; g.player.mp = 20;
    g.companionAttack(c, e);
    out.mpOnHit = g.player.mp - 20;

    // Soulbloom ultMod: mult boosts MP restore, extra adds stun/MP, statuses land on visible foes
    ({ cx, cy, c } = window.__one('wisp', { level: 6, tier: 1 }));
    g.player.maxMp = 100; g.player.mp = 0;
    e = window.__foe(cx + 2, cy, { hp: 1000, maxHp: 1000 });
    g.updateFOV();
    let um = g.ultimateMods;
    g.ultimateMods = () => ({ mult: 1.2, extra: 1, extraRadius: 0, heal: 0, statuses: [{ type: 'blind', turns: 3 }] });
    c.gauge = 100; g.fireCompanionUltimate(c); g.ultimateMods = um;
    out.soulbloomMp = g.player.mp;
    out.soulbloomBlind = g.hasStatus(e, 'blind');

    // Jackpot ultMod.extra: expands reach beyond 4 tiles (to 4 + extra)
    ({ cx, cy, c } = window.__one('chompers', { level: 6, tier: 1 }));
    window.__put(c, cx, cy);
    const far = window.__foe(cx + 5, cy, { elite: true, hp: 500, maxHp: 500 });
    g.updateFOV();
    um = g.ultimateMods;
    g.ultimateMods = () => ({ mult: 1, extra: 1, extraRadius: 0, heal: 0, statuses: [] });
    c.gauge = 100; g.fireCompanionUltimate(c); g.ultimateMods = um;
    out.jackpotExtraKilled = far.dying || far.hp <= 0;

    // Fortress Frame (extraRadius on Intercept) + Sanctum Robe (extraRadius on Sanctuary) + Bottomless Bite (Devour +20%)
    ({ cx, cy, c } = window.__one('golem', { level: 3 }));
    window.__put(c, cx - 1, cy);
    c.gear.armor = { id: 'fortress_frame', tier: 4 }; g.refreshCompanionStats(c);
    window.__foe(cx + 1, cy, { statuses: [{ type: 'stun', turns: 99 }] }); // triggers intercept
    const f4 = window.__foe(cx - 5, cy, { statuses: [{ type: 'stun', turns: 99 }] }); // dist 4 from golem
    g.useCompanionSkill(c);
    out.fortressRadius = g.hasStatus(f4, 'taunted');

    ({ cx, cy, c } = window.__one('moth', { level: 6 }));
    c.gear.armor = { id: 'sanctum_robe', tier: 5 }; g.refreshCompanionStats(c);
    g.zones = []; c.gauge = 100; g.fireCompanionUltimate(c);
    const sz = g.zones.find(z => z.sanctuary);
    out.sanctumRadius = sz && sz.r;

    ({ cx, cy, c } = window.__one('chompers', { level: 3 }));
    c.gear.weapon = { id: 'bottomless_bite', tier: 4 }; g.refreshCompanionStats(c);
    g.inventory = Array(14).fill(null);
    g.inventory[0] = { id: 'c20', name: 'Plain Blade', rarity: 'common', type: 'weapon', statBonus: 20, icon: 'x' };
    g.useCompanionSkill(c);
    out.bottomlessGain = c.devoured && c.devoured.atk; // ceil(20 * 0.25 * 1.2) = 6 (vs base 5)
    return out;
});
check('T6 new gear effects: lifesteal, healPlayerOnHit, mpOnHit', r.lifesteal > 0 && r.healPlayer > 0 && r.mpOnHit > 0, JSON.stringify(r));
check('T6 kit mods: Soulbloom ultMod, Jackpot extra reach, Fortress Frame +1r, Sanctum Robe +1r, Bottomless Bite Devour +20%',
    r.soulbloomMp > 50 && r.soulbloomBlind && r.jackpotExtraKilled && r.fortressRadius && r.sanctumRadius === 4 && r.bottomlessGain === 6, JSON.stringify(r));

// ---------- phase 2 handoff leftovers (2026-12-18) ----------
r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('nyx', { level: 6 });
    g.enemies = []; window.__foe(cx + 2, cy); g.updateFOV(); out.one = g.companionAutoUlt(c);
    window.__foe(cx + 3, cy + 1); g.updateFOV(); out.two = g.companionAutoUlt(c);
    return out;
});
check('nyx auto-ult: refuses with 1 foe in view, fires with 2', r.one === false && r.two === true, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    let { cx, cy, c } = window.__one('corvus', { level: 3 });
    window.__put(c, cx + 1, cy);
    const farther = window.__foe(cx + 4, cy), nearer = window.__foe(cx + 3, cy); // both within 3 of corvus
    g.updateFOV(); g.useCompanionSkill(c);
    out.peckNear = g.hasStatus(nearer, 'blind'); out.peckFar = g.hasStatus(farther, 'blind');
    // Nine Shadows chains to the foe nearest the previous target, not nearest Nyx
    ({ cx, cy, c } = window.__one('nyx', { level: 6 }));
    const order = []; const oa = g.companionAttack;
    g.companionAttack = function (cc, e, m, o) { order.push(e.name); return oa.call(this, cc, e, m, o); };
    try {
        window.__put(c, cx + 1, cy);
        window.__foe(cx + 2, cy, { name: 'A', hp: 1, maxHp: 1 });
        window.__foe(cx + 5, cy, { name: 'B', hp: 1, maxHp: 1 });  // 3 from A
        window.__foe(cx - 3, cy, { name: 'C', hp: 1, maxHp: 1 });  // 4 from Nyx at start, 8 from B
        g.updateFOV(); c.gauge = 100; g.fireCompanionUltimate(c);
    } finally { g.companionAttack = oa; }
    out.order = order.join('');
    return out;
});
check('corvus peck picks the nearest of two foes in range', r.peckNear && !r.peckFar, JSON.stringify(r));
check('nyx nine shadows chains nearest-to-previous (A, B, then C)', r.order === 'ABC', JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('sporeling', { level: 6 });
    c.gauge = 100; g.fireCompanionUltimate(c);
    // another source's poison, on its final tick, kills the foe: the status is gone at the death check
    const v = window.__foe(cx + 3, cy, { hp: 1, maxHp: 1, aware: false });
    g.applyStatus(v, 'poison', 1, { source: 'Plague Censer' });
    g.processStatuses(v); out.statusLeft = g.hasStatus(v, 'poison'); out.by = v.killedBy;
    const before = g.ownedSummons('sporeling').length;
    g.checkEnemyDeaths();
    out.rose = g.ownedSummons('sporeling').length - before;
    return out;
});
check('fungal bloom: a foe killed by the final tick of another source\'s poison still rises', !r.statusLeft && r.by === 'Plague Censer' && r.rose === 1, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy, c } = window.__one('chompers', { level: 1 });
    g.enemies = []; g.itemsOnGround = [];
    // a trail of piles leading away: only those within 4 of the player may be fetched
    window.__put(c, cx + 3, cy);
    g.dropGoldAt(cx + 4, cy, 10); g.dropGoldAt(cx + 6, cy, 10);
    const [nearPile, farPile] = g.itemsOnGround;
    for (let i = 0; i < 8; i++) g.companionAct(c);
    out.nearTaken = !g.itemsOnGround.includes(nearPile); out.farLeft = g.itemsOnGround.includes(farPile);
    out.dist = Math.max(Math.abs(c.x - g.player.x), Math.abs(c.y - g.player.y));
    return out;
});
check('chompers greedy: never chases a pile more than 4 tiles from the player', r.nearTaken && r.farLeft && r.dist <= 4, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const out = {};
    const { cx, cy } = window.__arena(['golem', 'sporeling']);
    const [golem, spore] = g.companions();
    g.player.titanWall = 3; golem.reflect = 50; golem.titanWall = 2; spore.fungalTurns = 4;
    g.addSanctuary(cx, cy, 5, {});
    g.addRisenAlly({ x: cx + 2, y: cy + 2, name: 'Mushroom', icon: 'm', color: '#fff', atk: 1, owner: 'sporeling', floorLong: true });
    g.launchRun(); g.ui.closeAllModals(); g.transition = null;
    const [g2, s2] = g.companions();
    out.wall = g.player.titanWall; out.reflect = g2 && g2.reflect; out.cWall = g2 && g2.titanWall; out.fungal = s2 && s2.fungalTurns;
    out.sanct = (g.zones || []).filter(z => z.sanctuary).length; out.risen = g.allies.filter(a => a.risen).length;
    return out;
});
check('launchRun clears titan wall, reflect, fungal window, sanctuaries and risen allies',
    r.wall === 0 && !r.reflect && !r.cWall && !r.fungal && r.sanct === 0 && r.risen === 0, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
