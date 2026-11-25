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
}, r => r.readyBeforeResume === true && r.savedMomentum === true && r.readyAfterResume === true && r.dmgDealt === Math.ceil(r.baseAtk * 1.5));

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : '  ' + JSON.stringify(c.r)}`);
console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} passed`);
console.log('errors:', errors.slice(0, 10));
await browser.close();
if (checks.some(c => !c.ok) || errors.length > 0) process.exit(1);
