// Low-priority fixes #22-#27. Run against the dev server on :5173.
// Usage: node tests/low.mjs [url]   (default http://localhost:5173/, needs window.game)
// Set CHORD=0 to skip #25 (chorded diagonal input is only in the uncommitted working tree).
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://localhost:5173/';
const CHORD = process.env.CHORD !== '0';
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
    g.currents = {}; g.particles = [];
    g.stairs = { x: 1, y: 1 };
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = 0; g.fog[y][x] = 2; }
    g.player.x = 10; g.player.y = 10; g.player.visualX = 10; g.player.visualY = 10; g.player.path = []; g.player.keys = 0;
    g.map[10][10] = 1;
    return g;
  };
  window.__open = (x0, y0, x1, y1) => { const g = window.game; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.map[y][x] = 1; };
  window.__enemy = (x, y, hp = 500, name = 'Dummy') => ({ x, y, visualX: x, visualY: y, name, hp, maxHp: hp, atk: 5, def: 0, xpReward: 1, icon: 'x', color: '#fff', codexKey: 'skeleton', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: hp, ghostDelay: 0, dying: false, deathTimer: 0 });
  window.__wait = ms => new Promise(r => setTimeout(r, ms));
});

const checks = [];
const check = async (name, fn, pass) => {
  let r; try { r = await page.evaluate(fn); } catch (e) { r = { threw: e.message.split('\n')[0] }; }
  let ok = false; try { ok = !r.threw && pass(r); } catch {}
  checks.push({ name, ok, r });
};

// ---- #25 Chord timer cleared on unbindInput (working tree only) ----
if (CHORD) {
  await check('#25 pending chord timer is cancelled by unbindInput', async () => {
    const g = window.__box('warrior'); window.__open(10, 10, 14, 10);
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
      const xRightAfter = g.player.x;
      g.unbindInput();
      await window.__wait(160);
      return { xRightAfter, xAfterUnbindWait: g.player.x };
    } finally {
      g.bindInput();
    }
  }, r => r.xRightAfter === 10 && r.xAfterUnbindWait === 10);
}

// ---- #27 Talent shuffle fairness + Drain Life dead-target guard ----
await check('#27 openTalentDraft shuffle is unbiased (Fisher-Yates)', () => {
  const g = window.__box('warrior');
  g.meta.loadoutPresets = {};
  g.talents = [];
  const counts = {};
  const trials = 2400;
  for (let i = 0; i < trials; i++) {
    g.player.pendingTalents = 1;
    g.ui.closeAllModals();
    g.openTalentDraft();
    const m = g.ui.topModal();
    if (m && m.props && m.props.choices) {
      for (const c of m.props.choices) counts[c.id] = (counts[c.id] || 0) + 1;
    }
  }
  g.ui.closeAllModals();
  const vals = Object.values(counts);
  const expected = trials * 3 / vals.length;
  const maxDevPct = Math.max(...vals.map(v => Math.abs(v - expected) / expected));
  return { poolSize: vals.length, expected, min: Math.min(...vals), max: Math.max(...vals), maxDevPct: Number(maxDevPct.toFixed(3)), counts };
}, r => r.poolSize >= 7 && r.maxDevPct < 0.14);

await check('#27 Drain Life does not heal if target died before bolt landed', async () => {
  const g = window.__box('necromancer'); window.__open(10, 10, 14, 10);
  g.player.maxHp = 100; g.player.hp = 30; g.player.mp = 100; g.player.skillCooldown2 = 0;
  const e = window.__enemy(14, 10, 50, 'Target'); g.enemies = [e];
  g.useSkill2();
  const hasBolt = g.particles.some(p => p.type === 'projectile');
  // Target dies while the bolt is in flight
  e.hp = 0; g.checkEnemyDeaths();
  for (let i = 0; i < 40 && g.particles.some(p => p.type === 'projectile'); i++) await window.__wait(50);
  return { hasBolt, hpAfter: g.player.hp };
}, r => r.hasBolt && r.hpAfter === 30);

await check('#27 Drain Life still damages and heals when target is alive on impact', async () => {
  const g = window.__box('necromancer'); window.__open(10, 10, 14, 10);
  g.player.maxHp = 100; g.player.hp = 30; g.player.mp = 100; g.player.skillCooldown2 = 0;
  const e = window.__enemy(14, 10, 500, 'Target'); g.enemies = [e];
  g.useSkill2();
  for (let i = 0; i < 40 && g.particles.some(p => p.type === 'projectile'); i++) await window.__wait(50);
  return { enemyHp: e.hp, playerHp: g.player.hp };
}, r => r.enemyHp < 500 && r.playerHp > 30);

// ---- #26 Endless mode wave-start notice ----
await check('#26 Endless wave 1 shows a "no exit, survive the waves" notice (and not repeated on wave 2)', () => {
  const g = window.game;
  const toasts = [], logs = [];
  const origToast = g.showLoreToast.bind(g);
  const origLog = g.logMessage.bind(g);
  g.showLoreToast = (t) => { toasts.push(t); origToast(t); };
  g.logMessage = (t, c) => { logs.push(t); origLog(t, c); };
  try {
    g.startEndless('warrior');
    g.ui.closeAllModals(); g.transition = null;
  } finally {
    g.showLoreToast = origToast; g.logMessage = origLog;
  }
  const wave1NoticeToast = toasts.find(t => /no exit/i.test(t) && /wave/i.test(t)) || null;
  const wave1NoticeLog = logs.find(l => /no exit/i.test(l) && /wave/i.test(l)) || null;
  // Wave 2 should not repeat the intro toast
  const toasts2 = [];
  g.showLoreToast = (t) => { toasts2.push(t); origToast(t); };
  try { g.spawnNextEndlessWave(); } finally { g.showLoreToast = origToast; }
  return { wave1NoticeToast, wave1NoticeLog, wave2NoticeToast: toasts2.find(t => /no exit/i.test(t)) || null };
}, r => !!r.wave1NoticeToast && !!r.wave1NoticeLog && !r.wave2NoticeToast);

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : '  ' + JSON.stringify(c.r)}`);
console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} passed`);
console.log('errors:', errors.slice(0, 10));
await browser.close();
if (checks.some(c => !c.ok) || errors.length > 0) process.exit(1);
