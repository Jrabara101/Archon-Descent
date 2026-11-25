import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

// Hand-built sandbox: everything wall, then the caller carves floor.
await page.evaluate(() => {
  window.__box = (cls) => {
    const g = window.game;
    g.startGame(cls);
    g.ui.closeAllModals(); g.transition = null;
    g.enemies = []; g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = []; g.allies = [];
    g.ambushTriggers = []; g.hordeTriggers = []; g.telegraphs = []; g.trapStates = {}; g.playerTraps = [];
    g.stairs = { x: 1, y: 1 };
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = 0; g.fog[y][x] = 2; }
    g.player.x = 10; g.player.y = 10; g.player.visualX = 10; g.player.visualY = 10; g.player.path = [];
    g.map[10][10] = 1;
    return g;
  };
  window.__enemy = (x, y, hp = 500) => ({ x, y, visualX: x, visualY: y, name: 'Dummy', hp, maxHp: hp, atk: 0, def: 0, xpReward: 1, icon: 'x', color: '#fff', codexKey: 'skeleton', ai: 'melee', statuses: [], aware: false, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: hp, ghostDelay: 0, dying: false, deathTimer: 0 });
  window.__withRandom = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = o; } };
});

const R = {};

// P3-1: level up, autosave, then close & resume: is the talent pick lost?
R.P1_talentLostOnResume = await page.evaluate(async () => {
  const g = window.__box('warrior');
  for (let x = 11; x <= 14; x++) g.map[10][x] = 1;
  g.player.xp = g.player.xpNeeded; g.checkLevelUp();
  g.executeTurn(1, 0); // a turn -> autosave written with lvl 2
  const saved = JSON.parse(localStorage.getItem('archonDescent_autosave'));
  // simulate closing the tab before the draft is answered
  g.ui.closeAllModals();
  g.resumeRun();
  await new Promise(r => setTimeout(r, 1500));
  return { savedLvl: saved.player.lvl, savedTalents: saved.talents.length, draftOpenAfterResume: g.ui.hasModal('talent'), talentsAfterResume: g.talents.length };
});

// P3-2: level-up draft timer leaks into a brand-new run
R.P2_staleDraftNewRun = await page.evaluate(async () => {
  const g = window.__box('warrior');
  g.player.xp = g.player.xpNeeded; g.checkLevelUp();
  g.returnToTitle();
  g.startGame('mage'); g.ui.closeAllModals(); g.transition = null;
  await new Promise(r => setTimeout(r, 1200));
  return { newRunLvl: g.player.lvl, newRunClass: g.player.classType, talentDraftOpen: g.ui.hasModal('talent') };
});

// P3-3: Necromancer Raise Skeleton on the player's own tile (dx=dy=0)
R.P3_skeletonOnPlayer = await page.evaluate(() => {
  const g = window.__box('necromancer');
  g.player.mp = 999; g.player.skillCooldown = 0;
  window.__withRandom(0.4, () => g.useSkill()); // floor(0.4*3)-1 = 0
  return { allyOnPlayerTile: g.allies.filter(a => a.x === g.player.x && a.y === g.player.y).map(a => a.name) };
});

// P3-4: Raise Skeleton wipes an active Army of the Dead
R.P4_raiseWipesArmy = await page.evaluate(() => {
  const g = window.__box('necromancer');
  for (let y = 7; y <= 13; y++) for (let x = 7; x <= 13; x++) g.map[y][x] = 1;
  g.player.lvl = 10; g.player.mp = 999; g.player.ultimateCooldown = 0;
  g.useUltimate();
  const after = g.allies.filter(a => a.type === 'summon').length;
  g.ui.closeAllModals(); g.player.skillCooldown = 0;
  g.useSkill();
  return { skeletonsAfterUlt: after, skeletonsAfterRaise: g.allies.filter(a => a.type === 'summon').length };
});

// P3-5: Rogue Shadowstep through a wall into a sealed room (e.g. a locked vault)
R.P5_shadowstepThroughWall = await page.evaluate(() => {
  const g = window.__box('rogue');
  g.map[10][12] = 1; g.map[10][13] = 1; // sealed pocket, wall at (11,10)
  g.player.skillCooldown = 0;
  window.__withRandom(0.99, () => g.useSkill());
  return { playerAt: [g.player.x, g.player.y], wallBetween: g.map[10][11] === 0 };
});

// P3-6: Rogue Shadowstep picks its own tile -> wasted cooldown, no movement
R.P6_shadowstepNoMove = await page.evaluate(() => {
  const g = window.__box('rogue');
  g.player.skillCooldown = 0;
  g.useSkill();
  return { playerAt: [g.player.x, g.player.y], cooldownSpent: g.player.skillCooldown > 0 };
});

// P3-7: Ranger Piercing Shot misses an off-diagonal target but spends the cooldown
R.P7_rangerMissesOffAxis = await page.evaluate(() => {
  const g = window.__box('ranger');
  for (let y = 7; y <= 14; y++) for (let x = 7; x <= 16; x++) g.map[y][x] = 1;
  const e = window.__enemy(13, 11); g.enemies = [e];
  g.player.skillCooldown = 0;
  g.useSkill();
  return { enemyHp: e.hp, enemyMax: e.maxHp, cooldownSpent: g.player.skillCooldown > 0 };
});

// P3-8: Ranger Piercing Shot passes through a locked door and a crate
R.P8_rangerThroughDoor = await page.evaluate(() => {
  const g = window.__box('ranger');
  for (let x = 11; x <= 15; x++) g.map[10][x] = 1;
  g.map[10][11] = 6; g.map[10][12] = 4; // locked door, then destructible crate
  const e = window.__enemy(14, 10); g.enemies = [e];
  g.player.skillCooldown = 0;
  g.useSkill();
  return { enemyHp: e.hp, enemyMax: e.maxHp };
});

// P3-9: shop purchases are not autosaved (buy, then quit by closing the tab)
R.P9_shopNotSaved = await page.evaluate(() => {
  const g = window.__box('warrior');
  g.map[10][11] = 1; g.player.gold = 300;
  g.executeTurn(1, 0); g.executeTurn(-1, 0);
  const before = JSON.parse(localStorage.getItem('archonDescent_autosave')).player.gold;
  const res = g.buyShopItem('pot_hp');
  const savedAfter = JSON.parse(localStorage.getItem('archonDescent_autosave')).player.gold;
  return { buyOk: res.ok, liveGold: g.player.gold, savedBefore: before, savedAfter };
});

console.log(JSON.stringify(R, null, 2));
console.log('errors:', errors.slice(0, 15));
await browser.close();
