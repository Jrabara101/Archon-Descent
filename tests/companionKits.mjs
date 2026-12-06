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
        const dealt = g.damageCompanion(c, 400, 'Dummy', foe);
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
check('golem titan wall reflects 50% of damage taken', r.dealt > 0 && r.back >= Math.floor(r.dealt * 0.5) && r.back < r.dealt, JSON.stringify(r));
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
check('wisp soulbloom: only Tier V stuns foes in view (1 turn = 2 ticks)', !r.stun1 && r.stun5 && r.stunTurns5 === 2 && r.after5 === 0, JSON.stringify(r));
check('wisp auto-ult: < 60% explored or < 30% MP only', r.autoFull === false && r.autoLowMp === true && r.autoUnexplored === true, JSON.stringify(r));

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
    g.player.hp = 100; c.skillCd = 0;
    g.player.hp = 100;
    const old = g.companionSkillMods; g.companionSkillMods = function (x) { return { ...old.call(this, x), dmgPct: 10 }; };
    g.useCompanionSkill(c); const hp2 = g.player.hp; g.companionSkillMods = old;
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

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
