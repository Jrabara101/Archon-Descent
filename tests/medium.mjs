// Medium-priority fixes #17-#21. Run against the dev server on :5173.
// Usage: node tests/medium.mjs [url]   (default http://localhost:5173/, needs window.game)
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(url);
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

await page.evaluate(() => {
  window.__box = (cls) => {
    const g = window.game;
    g.startGame(cls);
    g.ui.closeAllModals(); g.transition = null;
    g.enemies = []; g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = []; g.allies = [];
    g.ambushTriggers = []; g.hordeTriggers = []; g.telegraphs = []; g.trapStates = {}; g.playerTraps = [];
    g.currents = {};
    g.stairs = { x: 1, y: 1 };
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = 0; g.fog[y][x] = 2; }
    g.player.x = 10; g.player.y = 10; g.player.visualX = 10; g.player.visualY = 10; g.player.path = []; g.player.keys = 0;
    g.map[10][10] = 1;
    return g;
  };
  window.__open = (x0, y0, x1, y1) => { const g = window.game; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.map[y][x] = 1; };
  window.__enemy = (x, y, hp = 500, name = 'Dummy') => ({ x, y, visualX: x, visualY: y, name, hp, maxHp: hp, atk: 5, def: 0, xpReward: 1, icon: 'x', color: '#fff', codexKey: 'skeleton', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: hp, ghostDelay: 0, dying: false, deathTimer: 0 });
  window.__withRandom = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = o; } };
  window.__save = () => JSON.parse(localStorage.getItem('archonDescent_autosave'));
});

const checks = [];
const check = async (name, fn, pass) => {
  let r; try { r = await page.evaluate(fn); } catch (e) { r = { threw: e.message.split('\n')[0] }; }
  let ok = false; try { ok = !r.threw && pass(r); } catch {}
  checks.push({ name, ok, r });
};

// ---- #20 Boss Rush intro count ----
await check('#20 Boss Rush intro matches bossRushOrder.length (4, not "three")', () => {
  const g = window.game;
  g.meta.stats = g.meta.stats || {};
  g.meta.stats.bossesDefeated = ['bone_colossus'];
  const logs = [];
  const origLog = g.logMessage.bind(g);
  g.logMessage = (t, c) => { logs.push(t); origLog(t, c); };
  try { g.startBossRush('warrior'); } finally { g.logMessage = origLog; }
  g.ui.closeAllModals(); g.transition = null;
  const intro = logs.find(l => /BOSS RUSH:/i.test(l)) || '';
  return { count: g.bossRushOrder.length, intro };
}, r => r.count === 4 && !/\bthree\b/i.test(r.intro) && (new RegExp(`\\b(${r.count}|four)\\b`, 'i')).test(r.intro));

// ---- #21 Lucky crit counter and Momentum charge survive autosave/resume ----
await check('#21 luckyCounter is saved and restored across resumeRun (4th hit crits)', () => {
  const g = window.__box('warrior'); window.__open(10, 10, 12, 10);
  g.relics = ['lucky_strikes'];
  g.luckyCounter = 0;
  const e = window.__enemy(11, 10, 10000); g.enemies = [e];
  // 3 non-crit strikes -> luckyCounter should be 3 and saved
  window.__withRandom(0.99, () => {
    g.combatRound(0); g.combatRound(0); g.combatRound(0);
  });
  g.saveAutosave();
  const saved = window.__save();
  const counterBeforeResume = g.luckyCounter;
  g.luckyCounter = 0;
  g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
  const counterAfterResume = g.luckyCounter;
  // 4th strike after resume with Math.random()=0.99 must force a crit
  const logs = [];
  const origLog = g.logMessage.bind(g);
  g.logMessage = (t, c) => { logs.push(t); origLog(t, c); };
  try { window.__withRandom(0.99, () => g.combatRound(0)); } finally { g.logMessage = origLog; }
  return { counterBeforeResume, savedLucky: saved.luckyCounter, counterAfterResume, critLogged: logs.some(l => /Critical hit/i.test(l)) };
}, r => r.counterBeforeResume === 3 && r.savedLucky === 3 && r.counterAfterResume === 3 && r.critLogged);

await check('#21 momentumReady is saved and restored across resumeRun (+50% strike after resume)', () => {
  const g = window.__box('warrior'); window.__open(10, 10, 12, 10);
  g.relics = ['momentum'];
  g.momentumReady = false;
  const weak = window.__enemy(11, 10, 1);
  const tank = window.__enemy(12, 10, 10000);
  g.enemies = [weak, tank];
  window.__withRandom(0.99, () => g.combatRound(0)); // kills weak -> momentumReady = true
  g.saveAutosave();
  const saved = window.__save();
  const readyBeforeResume = g.momentumReady;
  g.momentumReady = false;
  g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
  const readyAfterResume = g.momentumReady;
  const hpBefore = g.enemies[1].hp;
  const baseAtk = g.getPlayerAttack();
  window.__withRandom(0.99, () => g.combatRound(1));
  const dmgDealt = hpBefore - g.enemies[1].hp;
  return { readyBeforeResume, savedMomentum: saved.momentumReady, readyAfterResume, baseAtk, dmgDealt };
}, r => r.readyBeforeResume === true && r.savedMomentum === true && r.readyAfterResume === true && r.dmgDealt === Math.round(Math.ceil(r.baseAtk * 1.5) * (0.9 + 0.99 * 0.2))); // ±10% spread (v2.3 damage formula), Math.random pinned at 0.99

// ---- #17 Burn and poison death attribution ----
await check('#17 burn death credits burn source, not prior attacker', () => {
  const g = window.__box('warrior');
  g.lastAttacker = 'Goblin Scout';
  g.applyStatus(g.player, 'burn', 3, { source: 'Molten Behemoth' });
  g.player.hp = 1;
  g.waitTurn();
  const modalKiller = g.playerDeathAnim ? g.playerDeathAnim.payload.killer : (g.ui.topModal()?.props?.killer || null);
  const historyKiller = g.meta.runHistory && g.meta.runHistory[0] ? g.meta.runHistory[0].killer : null;
  g.ui.closeAllModals(); g.playerDeathAnim = null;
  return { dead: g.gameOverHandled, lastAttacker: g.lastAttacker, modalKiller, historyKiller };
}, r => r.dead && /Molten Behemoth/i.test(r.modalKiller || '') && /burn/i.test(r.modalKiller || '') && !/Goblin Scout/i.test(r.modalKiller || '') && r.historyKiller === r.modalKiller);

await check('#17 spreadBurn preserves/records source and credits it on player death', () => {
  const g = window.__box('warrior'); window.__open(10, 10, 12, 10);
  g.lastAttacker = 'Goblin Scout';
  const orc = window.__enemy(11, 10, 500, 'Lava Orc'); g.enemies = [orc];
  g.applyStatus(orc, 'burn', 3);
  g.spreadBurn(orc);
  const pBurn = g.player.statuses.find(s => s.type === 'burn');
  g.enemies = []; // remove orc so only burn kills player
  g.player.hp = 1;
  g.waitTurn();
  const modalKiller = g.playerDeathAnim ? g.playerDeathAnim.payload.killer : (g.ui.topModal()?.props?.killer || null);
  g.ui.closeAllModals(); g.playerDeathAnim = null;
  return { spreadSource: pBurn && pBurn.source, modalKiller };
}, r => /Lava Orc/i.test(r.spreadSource || '') && /Lava Orc/i.test(r.modalKiller || '') && !/Goblin Scout/i.test(r.modalKiller || ''));

await check('#17 poison death without explicit source credits poison, not prior attacker', () => {
  const g = window.__box('warrior');
  g.lastAttacker = 'Goblin Scout';
  g.applyStatus(g.player, 'poison', 3);
  g.player.hp = 1;
  g.waitTurn();
  const modalKiller = g.playerDeathAnim ? g.playerDeathAnim.payload.killer : (g.ui.topModal()?.props?.killer || null);
  g.ui.closeAllModals(); g.playerDeathAnim = null;
  return { dead: g.gameOverHandled, modalKiller };
}, r => r.dead && /poison/i.test(r.modalKiller || '') && !/Goblin Scout/i.test(r.modalKiller || ''));

await check('#17 enemy killed by burn grants XP and kill credit', () => {
  const g = window.__box('warrior'); window.__open(10, 10, 12, 10);
  const e = window.__enemy(12, 10, 1, 'Scorched Goblin'); e.xpReward = 42; g.enemies = [e];
  g.applyStatus(e, 'burn', 3, { source: 'Fireball' });
  const kills0 = g.runStats.kills, xp0 = g.player.xp;
  g.waitTurn();
  return { dying: e.dying, killsDelta: g.runStats.kills - kills0, xpDelta: g.player.xp - xp0 };
}, r => r.dying && r.killsDelta === 1 && r.xpDelta === 42);

// ---- #18 Allies block enemies; player swaps with allies ----
await check('#18 enemy does not step onto an ally in a corridor', () => {
  const g = window.__box('warrior'); window.__open(10, 10, 12, 10);
  const ally = { x: 11, y: 10, visualX: 11, visualY: 10, icon: '💀', color: '#a78bfa', name: 'Raised Skeleton', type: 'summon', turnsLeft: 20, atk: 5, hitFlash: 0, knockX: 0, knockY: 0 };
  const e = window.__enemy(12, 10, 500); g.allies = [ally]; g.enemies = [e];
  g.runEnemyAction(e);
  return { enemyAt: [e.x, e.y], allyAt: [ally.x, ally.y] };
}, r => !(r.enemyAt[0] === r.allyAt[0] && r.enemyAt[1] === r.allyAt[1]) && r.enemyAt[0] === 12);

await check('#18 enemy routes around an ally in open space instead of stacking', () => {
  const g = window.__box('warrior'); window.__open(9, 9, 13, 11);
  const ally = { x: 11, y: 10, visualX: 11, visualY: 10, icon: '💀', color: '#a78bfa', name: 'Raised Skeleton', type: 'summon', turnsLeft: 20, atk: 5, hitFlash: 0, knockX: 0, knockY: 0 };
  const e = window.__enemy(12, 10, 500); g.allies = [ally]; g.enemies = [e];
  g.runEnemyAction(e);
  return { enemyAt: [e.x, e.y], allyAt: [ally.x, ally.y] };
}, r => !(r.enemyAt[0] === 11 && r.enemyAt[1] === 10) && (r.enemyAt[0] !== 12 || r.enemyAt[1] !== 10));

await check('#18 ranged enemy does not kite onto an ally tile', () => {
  const g = window.__box('warrior'); window.__open(10, 10, 12, 10);
  const ally = { x: 12, y: 10, visualX: 12, visualY: 10, icon: '🐺', color: '#38bdf8', name: 'Spirit Wolf', type: 'pet', atk: 5, hitFlash: 0, knockX: 0, knockY: 0 };
  const e = window.__enemy(11, 10, 500); e.ai = 'ranged'; g.allies = [ally]; g.enemies = [e];
  g.runEnemyAction(e);
  return { enemyAt: [e.x, e.y], allyAt: [ally.x, ally.y] };
}, r => !(r.enemyAt[0] === 12 && r.enemyAt[1] === 10));

await check('#18 player swaps places with an adjacent ally instead of overlapping', () => {
  const g = window.__box('warrior'); window.__open(10, 10, 12, 10);
  const ally = { x: 11, y: 10, visualX: 11, visualY: 10, icon: '💀', color: '#a78bfa', name: 'Raised Skeleton', type: 'summon', turnsLeft: 20, atk: 5, hitFlash: 0, knockX: 0, knockY: 0 };
  g.allies = [ally];
  g.executeTurn(1, 0);
  return { playerAt: [g.player.x, g.player.y], allyAt: [ally.x, ally.y] };
}, r => r.playerAt[0] === 11 && r.playerAt[1] === 10 && r.allyAt[0] === 10 && r.allyAt[1] === 10);

await check('#18 ally following player never steps onto player tile', () => {
  const g = window.__box('warrior'); window.__open(10, 10, 13, 10);
  const ally = { x: 12, y: 10, visualX: 12, visualY: 10, icon: '🐺', color: '#38bdf8', name: 'Spirit Wolf', type: 'pet', atk: 5, hitFlash: 0, knockX: 0, knockY: 0 };
  g.allies = [ally];
  g.updateAllies(); g.updateAllies();
  return { playerAt: [g.player.x, g.player.y], allyAt: [ally.x, ally.y] };
}, r => r.allyAt[0] === 11 && r.allyAt[1] === 10);

// ---- #19 Enemies outside player view still act ----
await check('#19 boss arena helper acts when >8 tiles away and outside FOV', () => {
  const g = window.__box('warrior'); window.__open(5, 10, 25, 10);
  g.isBossArena = true;
  g.player.x = 5; g.player.y = 10; g.player.visualX = 5; g.player.visualY = 10;
  const helper = window.__enemy(20, 10, 50, 'Bound Wraith'); helper.boundToBoss = true; helper.aware = true;
  g.enemies = [helper];
  g.updateFOV();
  const fogBefore = g.fog[10][20];
  g.runEnemyAction(helper);
  return { fogBefore, helperXAfter: helper.x };
}, r => r.fogBefore !== 2 && r.helperXAfter === 19);

await check('#19 aware normal-floor enemy around a corner (out of FOV) still pursues player', () => {
  const g = window.__box('warrior');
  window.__open(10, 10, 13, 10);
  window.__open(13, 10, 13, 13);
  const e = window.__enemy(13, 13, 50); e.aware = true;
  g.enemies = [e];
  g.updateFOV();
  const fogBefore = g.fog[13][13];
  g.runEnemyAction(e);
  return { fogBefore, movedTo: [e.x, e.y] };
}, r => r.fogBefore !== 2 && r.movedTo[0] === 13 && r.movedTo[1] === 12);

await check('#19 ranged enemy out of sight does not shoot through a wall', () => {
  const g = window.__box('warrior');
  g.map[10][12] = 1; // wall at (11,10) separates player (10,10) and archer (12,10)
  const archer = window.__enemy(12, 10, 50, 'Skeleton Archer'); archer.ai = 'ranged'; archer.aware = true;
  g.enemies = [archer];
  g.updateFOV();
  g.particles = [];
  g.runEnemyAction(archer);
  return { fogArcher: g.fog[10][12], projectiles: g.particles.filter(p => p.type === 'projectile').length };
}, r => r.fogArcher !== 2 && r.projectiles === 0);

// ---- #16 Enemy diagonal movement + corner pinch + diagonal turn cost ----
await check('#16 enemy moves diagonally toward the player in open space', () => {
  const g = window.__box('warrior'); window.__open(8, 8, 16, 16);
  const e = window.__enemy(14, 14, 100); g.enemies = [e];
  g.runEnemyAction(e);
  return { movedTo: [e.x, e.y] };
}, r => r.movedTo[0] === 13 && r.movedTo[1] === 13);

await check('#16 enemy diagonal movement obeys #15 solid-corner pinch rule', async () => {
  const { AStar } = await import('/src/game/astar.js');
  const g = window.__box('warrior'); window.__open(9, 9, 13, 13);
  // Case A: locked door + wall pinch between enemy (11,11) and player (10,10); open detour around (11,12)->(9,12)->(9,10)
  g.map[10][11] = 6; g.map[11][10] = 0;
  const eA = window.__enemy(11, 11, 100); g.enemies = [eA];
  const hp0 = g.player.hp;
  g.runEnemyAction(eA);
  const caseA = { enemyAt: [eA.x, eA.y], playerHit: g.player.hp < hp0 };

  // Case B: two crates pinch (12,12) -> (11,11)
  const g2 = window.__box('warrior'); window.__open(9, 9, 13, 13);
  g2.map[12][11] = 4; g2.map[11][12] = 4;
  const pB = AStar.findPath(g2.map, g2.mapWidth, g2.mapHeight, { x: 12, y: 12 }, { x: 10, y: 10 }, [], null, 1500, {
    allowDiagonal: true,
    isCornerSolid: (x, y) => g2.isDiagonalCornerSolid ? g2.isDiagonalCornerSolid(x, y) : g2.blocksLine(x, y),
  });
  const squeezedCrates = pB.length > 0 && pB[0].x === 11 && pB[0].y === 11;

  // Case C: only one side blocked -> diagonal around single crate is allowed
  const g3 = window.__box('warrior'); window.__open(9, 9, 13, 13);
  g3.map[12][11] = 4;
  const eC = window.__enemy(12, 12, 100); g3.enemies = [eC];
  g3.runEnemyAction(eC);
  const caseC = [eC.x, eC.y];

  return { caseA, squeezedCrates, caseC };
}, r => !r.caseA.playerHit && !(r.caseA.enemyAt[0] === 10 && r.caseA.enemyAt[1] === 10) && !(r.caseA.enemyAt[0] === 11 && r.caseA.enemyAt[1] === 10) && !r.squeezedCrates && r.caseC[0] === 11 && r.caseC[1] === 11);

await check('#16 ranged enemy does not kite diagonally through a pinched corner', () => {
  const g = window.__box('warrior');
  g.map[10][10] = 1; g.map[11][11] = 1; g.map[12][12] = 1;
  g.map[11][12] = 4; g.map[12][11] = 4; // two crates pinch (11,11) -> (12,12)
  const archer = window.__enemy(11, 11, 100); archer.ai = 'ranged'; g.enemies = [archer];
  g.runEnemyAction(archer);
  return { archerAt: [archer.x, archer.y] };
}, r => r.archerAt[0] === 11 && r.archerAt[1] === 11);

await check('#16 player diagonal steps cost ~1.4x turns (5 diagonals give a cardinal enemy 7 steps)', () => {
  const g = window.__box('warrior');
  window.__open(8, 8, 22, 16);
  // Build a 1-tile-wide cardinal-only lane at y=18 from x=10 to x=22 connecting up at x=22 to y=15
  window.__open(10, 18, 22, 18);
  window.__open(22, 15, 22, 18);
  g.isBossArena = true; // keep enemy active regardless of FOV
  const runner = window.__enemy(10, 18, 500); g.enemies = [runner];
  for (let i = 0; i < 5; i++) g.executeTurn(1, 1);
  return { playerAt: [g.player.x, g.player.y], runnerX: runner.x, runnerMoved: runner.x - 10, playerDiagDebt: g.player.diagDebt };
}, r => r.playerAt[0] === 15 && r.playerAt[1] === 15 && r.runnerMoved === 7 && r.playerDiagDebt === 0);

await check('#16 diagonal chase parity: diagonal enemy keeps exact pace with diagonal player', () => {
  const g = window.__box('warrior'); window.__open(5, 5, 25, 25);
  g.player.x = 12; g.player.y = 12; g.player.visualX = 12; g.player.visualY = 12;
  const chaser = window.__enemy(9, 9, 500); g.enemies = [chaser];
  g.updateFOV();
  for (let i = 0; i < 5; i++) g.executeTurn(1, 1);
  return { playerAt: [g.player.x, g.player.y], chaserAt: [chaser.x, chaser.y], gap: [g.player.x - chaser.x, g.player.y - chaser.y] };
}, r => r.playerAt[0] === 17 && r.playerAt[1] === 17 && r.gap[0] === 3 && r.gap[1] === 3);

await check('#16 diagonal extra enemy turn does not double-tick enemy status DOTs', () => {
  const g = window.__box('warrior'); window.__open(8, 8, 16, 16);
  const e = window.__enemy(15, 10, 500); g.enemies = [e];
  g.applyStatus(e, 'burn', 3, { source: 'Fireball' });
  g.player.diagDebt = 8; // next diagonal step triggers the extra enemy turn
  g.executeTurn(1, 1);
  const burn = e.statuses.find(s => s.type === 'burn');
  return { burnTurnsLeft: burn ? burn.turns : 0, playerDiagDebt: g.player.diagDebt };
}, r => r.burnTurnsLeft === 2 && r.playerDiagDebt === 2);

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : '  ' + JSON.stringify(c.r)}`);
console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} passed`);
console.log('errors:', errors.slice(0, 10));
await browser.close();
if (checks.some(c => !c.ok) || errors.length > 0) process.exit(1);
