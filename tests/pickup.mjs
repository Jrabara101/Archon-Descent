// Regression test for #6: stepping onto a tile collects everything on it.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game);

const setup = () => page.evaluate(() => {
  const g = window.game;
  g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
  g.enemies = []; g.chests = []; g.shrines = []; g.captives = []; g.allies = []; g.itemsOnGround = [];
  g.ambushTriggers = []; g.hordeTriggers = []; g.trapStates = {};
  for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = 0; g.fog[y][x] = 2; }
  g.stairs = { x: 1, y: 1 };
  g.map[10][10] = 1; g.map[10][11] = 1; g.map[10][12] = 1;
  g.player.x = 10; g.player.y = 10; g.player.visualX = 10; g.player.visualY = 10; g.player.path = []; g.player.keys = 0;
  window.__logs = []; const o = g.logMessage.bind(g); g.logMessage = (t, c) => { window.__logs.push(t); o(t, c); };
});

const results = [];
const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail });

// A guardian-style pile: gold + gear + relic + key + lore on one tile
await setup();
const a = await page.evaluate(() => {
  const g = window.game;
  g.dropGoldAt(11, 10, 100);
  g.dropLootAt(11, 10);
  g.dropRelicAt(11, 10);
  g.itemsOnGround.push({ x: 11, y: 10, isKey: true, name: 'Vault Key', icon: '🗝️' });
  g.itemsOnGround.push({ x: 11, y: 10, isLore: true, loreIdx: 0, icon: '📜', name: 'Lore Scrap' });
  const before = g.itemsOnGround.filter(i => i.x === 11 && i.y === 10).length;
  const gold0 = g.player.gold, relics0 = g.relics.length, bag0 = g.inventory.filter(Boolean).length;
  g.executeTurn(1, 0); g.ui.closeAllModals();
  return { before, left: g.itemsOnGround.filter(i => i.x === 11 && i.y === 10).length,
    gold: g.player.gold - gold0, relics: g.relics.length - relics0, bag: g.inventory.filter(Boolean).length - bag0, keys: g.player.keys };
});
check('every item on the tile is collected in one step', a.before === 5 && a.left === 0 && a.gold === 100 && a.relics === 1 && a.bag === 1 && a.keys === 1, a);

// Full bag: gold/relic still collected, gear stays and the player is told
await setup();
const b = await page.evaluate(() => {
  const g = window.game;
  for (let i = 0; i < g.inventory.length; i++) g.inventory[i] = { id: 'f' + i, name: 'Filler', type: 'weapon', rarity: 'common', statBonus: 1, icon: 'x' };
  g.dropLootAt(11, 10); g.dropLootAt(11, 10);
  g.dropGoldAt(11, 10, 50);
  g.executeTurn(1, 0); g.ui.closeAllModals();
  const left = g.itemsOnGround.filter(i => i.x === 11 && i.y === 10);
  return { leftGear: left.filter(i => !i.isGold).length, leftGold: left.filter(i => i.isGold).length, msg: window.__logs.find(l => /bag is full/i.test(l)) || null };
});
check('full bag: gold taken, gear left with a message', b.leftGear === 2 && b.leftGold === 0 && !!b.msg, b);

for (const t of results) console.log(`${t.pass ? 'PASS' : 'FAIL'}  ${t.name}\n      ${JSON.stringify(t.detail)}`);
console.log(`\n${results.filter(t => t.pass).length}/${results.length} passed`);
console.log('errors:', errors);
await browser.close();
