// Stage 0 terrain: hazards affect enemies and companions, biome natives resist, currents carry once.
// Usage: node tests/terrainHazards.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(() => {
    const g = window.game;
    // A blank, fully visible arena: every tile wall except the cells carved by the case.
    window.__arena = (cells, player) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 7; g.enemies = []; g.allies = []; g.relics = []; g.talents = [];
        g.chests = []; g.shrines = []; g.destructibles = []; g.itemsOnGround = []; g.secretWalls = [];
        g.trapStates = {}; g.currents = {}; g.zones = []; g.playerTraps = []; g.captives = [];
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = 0; g.fog[y][x] = 2; }
        for (const [x, y, t] of cells) g.map[y][x] = t;
        g.player.x = g.player.visualX = player.x; g.player.y = g.player.visualY = player.y;
        g.player.hp = g.player.maxHp = 100000; g.player.path = [];
        g.updateFOV = () => {};
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) g.fog[y][x] = 2;
    };
    window.__foe = (x, y, extra = {}) => {
        const e = { x, y, visualX: x, visualY: y, name: 'Goblin', hp: 500, maxHp: 500, atk: 1, def: 0, xpReward: 1,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 500, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0, ...extra };
        g.enemies.push(e); return e;
    };
    // Horizontal corridor y=10 from x0..x1 with optional special tiles.
    window.__corridor = (x0, x1, specials = {}) => {
        const cells = [];
        for (let x = x0; x <= x1; x++) cells.push([x, 10, specials[x] ?? 1]);
        return cells;
    };
    window.__withRandom = (v, fn) => { const r = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = r; } };
    window.__logText = () => (document.querySelector('.game-log, #log, [class*="log"]')?.innerText || '');
});

// 1. Enemy walks onto lava in a 1-wide corridor (the only way to the player).
const c1 = await page.evaluate(() => {
    const g = window.game;
    window.__arena(window.__corridor(4, 10, { 7: 7 }), { x: 10, y: 10 });
    const e = window.__foe(6, 10);
    window.__withRandom(0.5, () => g.processEnemyAI());
    return { x: e.x, hp: e.hp, lavaDrop: 500 - e.hp, hazard8: g.hazardDamage(8) };
});
check('enemy walks onto lava and is burned', c1.x === 7 && c1.hp < 500, JSON.stringify(c1));
const lavaDrop = c1.lavaDrop;

// 2. Enemy detours around lava in an open room.
const c2 = await page.evaluate(() => {
    const g = window.game;
    const cells = [];
    for (let y = 8; y <= 12; y++) for (let x = 4; x <= 12; x++) cells.push([x, y, 1]);
    cells.push([8, 10, 7]);
    window.__arena(cells, { x: 12, y: 10 });
    const e = window.__foe(4, 10);
    let touched = false;
    for (let i = 0; i < 6; i++) { window.__withRandom(0.5, () => g.processEnemyAI()); if (g.map[e.y][e.x] === 7) touched = true; }
    return { touched, hp: e.hp, at: [e.x, e.y] };
});
check('enemy detours around lava when it can', !c2.touched && c2.hp === 500, JSON.stringify(c2));

// 3. A lava kill is reaped with credit.
const c3 = await page.evaluate(() => {
    const g = window.game;
    window.__arena(window.__corridor(4, 10, { 7: 7 }), { x: 10, y: 10 });
    const e = window.__foe(6, 10, { hp: 1, maxHp: 1, ghostHp: 1, name: 'Lava Victim' });
    const logs = [];
    const orig = g.logMessage.bind(g);
    g.logMessage = (t, c) => { logs.push(t); return orig(t, c); };
    try { window.__withRandom(0.5, () => g.processEnemyAI()); } finally { g.logMessage = orig; }
    return { dying: e.dying, killedBy: e.killedBy, logs };
});
check('lava kill is reaped with credit', c3.dying === true && c3.killedBy === 'a lava pool' && c3.logs.some(l => /lava/i.test(l)) && c3.logs.some(l => /Vanquished Lava Victim/.test(l)), JSON.stringify(c3));

// 4. Lava Orcs and bosses ignore lava.
const c4 = await page.evaluate(() => {
    const g = window.game;
    window.__arena(window.__corridor(4, 10, { 7: 7 }), { x: 10, y: 10 });
    const orc = window.__foe(6, 10, { codexKey: 'lava_orc', name: 'Lava Orc' });
    window.__withRandom(0.5, () => g.processEnemyAI());
    const orcOut = { x: orc.x, hp: orc.hp };
    window.__arena(window.__corridor(4, 10, { 7: 7 }), { x: 10, y: 10 });
    const boss = window.__foe(6, 10, { isBoss: true, name: 'Test Boss' });
    g.enterTile && (boss.x = 7, g.enterTile(boss));
    return { orc: orcOut, boss: { x: boss.x, hp: boss.hp } };
});
check('lava orc walks on lava unharmed', c4.orc.x === 7 && c4.orc.hp === 500, JSON.stringify(c4.orc));
check('bosses ignore lava', c4.boss.hp === 500 && c4.boss.x === 7, JSON.stringify(c4.boss));

// 5. A companion following through a lava corridor takes damage.
const c5 = await page.evaluate(() => {
    const g = window.game;
    window.__arena(window.__corridor(4, 12, { 7: 7 }), { x: 9, y: 10 });
    const c = g.makeCompanion('wolf', 5);
    c.x = c.visualX = 6; c.y = c.visualY = 10;
    g.allies.push(c);
    const before = c.hp;
    window.__withRandom(0.5, () => g.companionTurn(c));
    return { x: c.x, before, hp: c.hp };
});
check('companion AI takes lava damage', c5.x === 7 && c5.hp < c5.before, JSON.stringify(c5));

// 6. A current carries an enemy onto lava, which burns it once.
const c6 = await page.evaluate(() => {
    const g = window.game;
    window.__arena(window.__corridor(4, 10, { 6: 15, 7: 7 }), { x: 10, y: 10 });
    g.currents['6,10'] = { dx: 1, dy: 0 };
    const e = window.__foe(5, 10);
    window.__withRandom(0.5, () => g.processEnemyAI());
    return { x: e.x, lost: 500 - e.hp, items: g.itemsOnGround.length };
});
check('current carries an enemy onto lava once', c6.x === 7 && c6.lost === lavaDrop, JSON.stringify({ ...c6, lavaDrop }));

// 7. Player behaviour unchanged: Frostwalker halves lava.
const c7 = await page.evaluate(() => {
    const g = window.game;
    window.__arena(window.__corridor(4, 10, { 7: 7 }), { x: 6, y: 10 });
    g.relics = ['frost_walker'];
    const before = g.player.hp;
    window.__withRandom(0.5, () => g.executeTurn(1, 0));
    return { x: g.player.x, lost: before - g.player.hp, expect: Math.ceil(g.hazardDamage(8) / 2) };
});
check('player with Frostwalker takes half lava damage', c7.x === 7 && c7.lost === c7.expect, JSON.stringify(c7));

// 8. Webs chill enemies; Void foes ignore webs.
const c8 = await page.evaluate(() => {
    const g = window.game;
    window.__arena(window.__corridor(4, 10, { 7: 8 }), { x: 10, y: 10 });
    const e = window.__foe(6, 10);
    window.__withRandom(0.5, () => g.processEnemyAI());
    const goblinChilled = e.x === 7 && g.hasStatus(e, 'chill');
    window.__arena(window.__corridor(4, 10, { 7: 8 }), { x: 10, y: 10 });
    const v = window.__foe(6, 10, { codexKey: 'void_spawn', name: 'Void Spawn' });
    window.__withRandom(0.5, () => g.processEnemyAI());
    return { goblinChilled, voidChilled: g.hasStatus(v, 'chill'), voidX: v.x };
});
check('webs chill enemies', c8.goblinChilled, JSON.stringify(c8));
check('void foes ignore webs', c8.voidX === 7 && !c8.voidChilled, JSON.stringify(c8));

// 9. Spikes warn one turn before rising: the warning steers enemies away and rises next tick.
const c9 = await page.evaluate(() => {
    const g = window.game;
    const room = () => { const cells = []; for (let y = 8; y <= 12; y++) for (let x = 4; x <= 12; x++) cells.push([x, y, 1]); cells.push([5, 10, 5]); return cells; };
    window.__arena(room(), { x: 12, y: 10 });
    g.trapStates['5,10'] = { active: false, timer: 1 };
    const e = window.__foe(4, 10);
    window.__withRandom(0.5, () => g.processEnemyAI());
    const avoidedWarn = !(e.x === 5 && e.y === 10);
    window.__withRandom(0.5, () => g.postTurnSystems());
    const roseNextTick = g.trapStates['5,10'].active === true;
    // Down spikes (3 turns left) are safe to cross and do not hurt.
    window.__arena(room(), { x: 12, y: 10 });
    g.trapStates['5,10'] = { active: false, timer: 3 };
    const d = window.__foe(5, 10);
    d.x = 5; g.enterTile(d);
    return { avoidedWarn, at: [e.x, e.y], roseNextTick, downHp: d.hp };
});
check('enemies avoid spikes that are about to rise', c9.avoidedWarn, JSON.stringify(c9));
check('warning spikes rise on the next tick', c9.roseNextTick, JSON.stringify(c9));
check('retracted spikes do not hurt', c9.downHp === 500, JSON.stringify(c9));

// 10. Review fixes.
const f = await page.evaluate(() => {
    const g = window.game;
    const out = {};
    // Variants remember their native type: a Forges melee spawn forced into the Iron Guardian roll.
    window.__arena(window.__corridor(4, 10), { x: 10, y: 10 });
    g.level = 6;
    const seq = [0.4, 0.05]; // past the share of the Forges' two newer enemies
     let i = 0;
    const r = Math.random; Math.random = () => (i < seq.length ? seq[i++] : 0.5);
    let spawned;
    const prevBiome = g.textures.currentBiome; g.textures.currentBiome = 'forges';
    try { spawned = g.spawnEnemy(5, 10); } finally { Math.random = r; g.textures.currentBiome = prevBiome; }
    const e = spawned || g.enemies[g.enemies.length - 1];
    out.variant = e ? { codexKey: e.codexKey, nativeKey: e.nativeKey } : null;
    // Downed companions are not affected by tiles.
    window.__arena(window.__corridor(4, 10, { 6: 8 }), { x: 10, y: 10 });
    const c = g.makeCompanion('wolf', 5); c.x = 6; c.y = 10; c.down = true; g.allies.push(c);
    g.enterTile(c);
    out.downChilled = g.hasStatus(c, 'chill');
    // A companion already chilled in webs does not re-log every step.
    window.__arena(window.__corridor(4, 10, { 6: 8, 7: 8 }), { x: 10, y: 10 });
    const w = g.makeCompanion('wolf', 5); w.x = 6; w.y = 10; g.allies.push(w);
    const logs = []; const orig = g.logMessage.bind(g); g.logMessage = (t, k) => { logs.push(t); return orig(t, k); };
    try { g.enterTile(w); w.x = 7; g.enterTile(w); } finally { g.logMessage = orig; }
    out.webLogs = logs.filter(l => /webs/.test(l)).length;
    // Plague Censer doubles hazards for the hero only, not for enemies.
    window.__arena(window.__corridor(4, 10, { 7: 7 }), { x: 10, y: 10 });
    const plainLava = g.hazardDamage(8);
    g.hasCursedItem = id => id === 'plague_censer';
    const foe = window.__foe(7, 10);
    try { g.enterTile(foe); } finally { delete g.hasCursedItem; }
    out.censer = { lost: 500 - foe.hp, plainLava };
    // Currents never drop an enemy onto a chasm.
    window.__arena(window.__corridor(4, 10, { 6: 15, 7: 11 }), { x: 10, y: 10 });
    g.currents['6,10'] = { dx: 1, dy: 0 };
    const rider = window.__foe(6, 10);
    g.enterTile(rider);
    out.riderX = rider.x;
    return out;
});
check('variants remember their native type', f.variant && f.variant.codexKey === 'iron_guardian' && f.variant.nativeKey === 'lava_orc', JSON.stringify(f.variant));
check('downed companions are not affected by tiles', f.downChilled === false, JSON.stringify(f));
check('a chilled companion is not re-told about webs every step', f.webLogs === 1, JSON.stringify(f));
check('Plague Censer does not double hazard damage to enemies', f.censer.lost === f.censer.plainLava, JSON.stringify(f.censer));
check('currents never drop an enemy onto a chasm', f.riderX === 6, JSON.stringify(f));

// 11. Swaps and catch-up warps apply the tile the ally lands on.
const s = await page.evaluate(() => {
    const g = window.game;
    window.__arena(window.__corridor(4, 10, { 6: 7 }), { x: 6, y: 10 });
    const c = g.makeCompanion('wolf', 5); c.x = c.visualX = 7; c.y = c.visualY = 10; g.allies.push(c);
    const before = c.hp;
    window.__withRandom(0.5, () => g.executeTurn(1, 0));
    const swapped = { at: c.x, lost: before - c.hp };
    window.__arena(window.__corridor(8, 12, { 9: 8, 11: 8 }), { x: 10, y: 10 });
    const w = g.makeCompanion('wolf', 5); w.x = w.visualX = 30; w.y = w.visualY = 30; g.allies.push(w);
    g.catchUpToLeader(w, g.player);
    return { swapped, warpTile: g.map[w.y][w.x], warpChilled: g.hasStatus(w, 'chill') };
});
check('an ally swapped onto lava is burned', s.swapped.at === 6 && s.swapped.lost > 0, JSON.stringify(s));
check('an ally warped onto a web is slowed', s.warpTile !== 8 || s.warpChilled, JSON.stringify(s));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
