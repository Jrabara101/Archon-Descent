import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

const sleep = ms => page.waitForTimeout(ms);

// Fresh run on depth 1 with a hand-built 5x1 corridor in walls, no enemies, no modals.
const setup = async () => {
  await page.evaluate(() => {
    const g = window.game;
    g.startGame('warrior');
    g.ui.closeAllModals();
    g.transition = null;
    g.enemies = []; g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = [];
    g.ambushTriggers = []; g.hordeTriggers = []; g.telegraphs = []; g.trapStates = {};
    g.stairs = { x: 1, y: 1 };
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = 0; g.fog[y][x] = 2; }
    for (let x = 10; x <= 16; x++) g.map[10][x] = 1;
    g.map[11][11] = 1; // a pocket for diagonal tests
    g.player.x = 10; g.player.y = 10; g.player.visualX = 10; g.player.visualY = 10;
    g.player.path = []; g.player.keys = 0;
  });
  await sleep(300);
};

const results = {};

// T1: walking a tapped path past a locked door with no key
await setup();
results.T1_lockedDoorPath = await page.evaluate(async () => {
  const g = window.game;
  g.map[10][11] = 6; // locked door, player has 0 keys
  g.player.path = [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }]; // what AStar returns (it treats 6 as passable)
  await new Promise(r => setTimeout(r, 1200));
  return { playerAt: [g.player.x, g.player.y], doorTile: g.map[10][11], keys: g.player.keys };
});

// T1b: path blocked by a chest
await setup();
results.T1b_chestPath = await page.evaluate(async () => {
  const g = window.game;
  g.chests = [{ x: 11, y: 10, opened: false, type: 'normal' }];
  g.player.path = [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }];
  await new Promise(r => setTimeout(r, 1200));
  g.ui.closeAllModals();
  return { playerAt: [g.player.x, g.player.y] };
});

// T2: summoner spawns its minion on the player's tile
await setup();
results.T2_summonOnPlayer = await page.evaluate(() => {
  const g = window.game;
  g.map[11][11] = 1; g.map[9][9] = 1;
  g.player.x = 11; g.player.y = 11;
  const s = { x: 10, y: 10, visualX: 10, visualY: 10, name: 'Test Summoner', hp: 50, maxHp: 50, atk: 1, def: 0, xpReward: 1, icon: 'x', color: '#fff', codexKey: 'cultist', ai: 'summoner', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 50, ghostDelay: 0, dying: false, deathTimer: 0 };
  g.enemies = [s];
  const orig = Math.random; Math.random = () => 0;
  try { g.runEnemyAction(s); } finally { Math.random = orig; }
  return { onPlayerTile: g.enemies.filter(e => e.x === g.player.x && e.y === g.player.y).map(e => e.name) };
});

// T3: return to title while a stairs transition is in flight, then start a new run
await setup();
results.T3_staleTransition = await page.evaluate(async () => {
  const g = window.game;
  g.stairs = { x: 11, y: 10 };
  g.executeTurn(1, 0); // step on stairs (depth 1 -> 2 is not a route-choice floor)
  const startedTransition = !!g.transition;
  g.togglePause();
  g.returnToTitle();
  await new Promise(r => setTimeout(r, 300));
  g.startGame('mage');
  await new Promise(r => setTimeout(r, 1500));
  return { startedTransition, levelAfterNewRun: g.level, depthLabel: g.depthLabel };
});

// T4: rescuing a captive with a full bag
await setup();
results.T4_captiveFullBag = await page.evaluate(() => {
  const g = window.game;
  for (let i = 0; i < g.inventory.length; i++) g.inventory[i] = { id: 'f' + i, name: 'Filler', type: 'weapon', rarity: 'common', statBonus: 1, icon: 'x' };
  g.captives = [{ x: 11, y: 10, rescued: false }];
  const groundBefore = g.itemsOnGround.filter(i => !i.isGold).length;
  g.executeTurn(1, 0);
  g.ui.closeAllModals();
  const groundAfter = g.itemsOnGround.filter(i => !i.isGold).length;
  return { bagFull: g.inventory.every(Boolean), nonGoldGroundItemsAdded: groundAfter - groundBefore, rescued: g.captives[0].rescued };
});

// T5: does a gamble shrine roll get autosaved?
await setup();
results.T5_gambleAutosave = await page.evaluate(() => {
  const g = window.game;
  g.player.gold = 500;
  g.executeTurn(1, 0); g.executeTurn(-1, 0); // take turns so an autosave exists
  g.shrines = [{ x: 11, y: 10, type: 'gamble' }];
  const savedBefore = JSON.parse(localStorage.getItem('archonDescent_autosave')).player.gold;
  g.executeTurn(1, 0);
  const live = g.player.gold;
  const savedAfter = JSON.parse(localStorage.getItem('archonDescent_autosave')).player.gold;
  const shrineInSave = JSON.parse(localStorage.getItem('archonDescent_autosave')).shrines.length;
  return { savedBefore, liveAfterRoll: live, savedAfterRoll: savedAfter, shrineStillInSave: shrineInSave };
});

// T6: diagonal step through two pinched non-wall blockers (destructible crates)
await setup();
results.T6_diagonalSqueeze = await page.evaluate(() => {
  const g = window.game;
  // player (10,10); target (11,11); orthogonal neighbours (11,10) and (10,11)
  g.map[10][11] = 6; g.map[11][10] = 0; g.map[11][11] = 1; // locked door + wall pinch
  g.executeTurn(1, 1);
  return { playerAt: [g.player.x, g.player.y] };
});

console.log(JSON.stringify(results, null, 2));
console.log('errors:', errors);
await browser.close();
