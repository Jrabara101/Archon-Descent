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
  const showHtp = g.settings.showHowToPlay;
  let deferredBeforeClose = null;
  try {
    // With the pre-run How to Play open, the toast waits for that modal to close (f4e90e4)
    g.settings.showHowToPlay = true;
    g.startEndless('warrior');
    deferredBeforeClose = toasts.find(t => /no exit/i.test(t)) || null;
    g.closeHowToPlay();
    g.ui.closeAllModals(); g.transition = null;
  } finally {
    g.showLoreToast = origToast; g.logMessage = origLog; g.settings.showHowToPlay = showHtp;
  }
  const wave1NoticeToast = toasts.find(t => /no exit/i.test(t) && /wave/i.test(t)) || null;
  const wave1NoticeLog = logs.find(l => /no exit/i.test(l) && /wave/i.test(l)) || null;
  // Wave 2 should not repeat the intro toast
  const toasts2 = [];
  g.showLoreToast = (t) => { toasts2.push(t); origToast(t); };
  try { g.spawnNextEndlessWave(); } finally { g.showLoreToast = origToast; }
  return { deferredBeforeClose, wave1NoticeToast, wave1NoticeLog, wave2NoticeToast: toasts2.find(t => /no exit/i.test(t)) || null };
}, r => !r.deferredBeforeClose && !!r.wave1NoticeToast && !!r.wave1NoticeLog && !r.wave2NoticeToast);

// ---- #22 A* performance and correctness ----
await check('#22 A* unreachable target on 60x60 map finishes in <5 ms per call', async () => {
  const { AStar } = await import('/src/game/astar.js');
  const W = 60, H = 60;
  const map = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1) ? 0 : 1));
  // Split map with a vertical wall at x=45 so target side is a separate 13x58 room (unreachable, open around end)
  for (let y = 0; y < H; y++) map[y][45] = 0;
  // Warm up JIT once
  AStar.findPath(map, W, H, { x: 2, y: 2 }, { x: 52, y: 52 });
  const runs = 5;
  const t0 = performance.now();
  let pathLen = -1;
  for (let i = 0; i < runs; i++) {
    const p = AStar.findPath(map, W, H, { x: 2, y: 2 }, { x: 52, y: 52 });
    pathLen = p.length;
  }
  const avgMs = (performance.now() - t0) / runs;
  return { pathLen, avgMs: Number(avgMs.toFixed(2)) };
}, r => r.pathLen === 0 && r.avgMs < 5);

await check('#22 A* 8 enemies detouring on 60x60 map finishes in <8 ms total', async () => {
  const { AStar } = await import('/src/game/astar.js');
  const W = 60, H = 60;
  const map = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1) ? 0 : 1));
  // Tall U-barrier forcing long detours around (30, 5..55)
  for (let y = 5; y <= 55; y++) map[y][30] = 0;
  for (let x = 15; x <= 30; x++) { map[5][x] = 0; map[55][x] = 0; }
  const enemies = Array.from({ length: 8 }, (_, i) => ({ x: 20, y: 12 + i * 4 }));
  const target = { x: 42, y: 30 };
  // Warm up
  AStar.findPath(map, W, H, enemies[0], target, enemies);
  const t0 = performance.now();
  const lengths = enemies.map(e => AStar.findPath(map, W, H, e, target, enemies).length);
  const totalMs = performance.now() - t0;
  return { totalMs: Number(totalMs.toFixed(2)), allFound: lengths.every(l => l > 20), lengths };
}, r => r.allFound && r.totalMs < 8);

await check('#22 A* preserves shortest-path, avoidEnemies, and isBlocked semantics', async () => {
  const { AStar } = await import('/src/game/astar.js');
  const W = 12, H = 12;
  const map = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1) ? 0 : 1));
  // Wall at x=5, y=1..9 -> must go through (5, 10)
  for (let y = 1; y <= 9; y++) map[y][5] = 0;
  const p1 = AStar.findPath(map, W, H, { x: 2, y: 2 }, { x: 8, y: 2 });
  // Direct corridor with an enemy blocking (3,2) and a blocked tile at (4,2)
  const map2 = Array.from({ length: H }, () => Array(W).fill(1));
  const p2 = AStar.findPath(map2, W, H, { x: 2, y: 2 }, { x: 6, y: 2 }, [{ x: 3, y: 2 }], (x, y) => x === 4 && y === 2);
  const steppedForbidden = p2.some(s => (s.x === 3 && s.y === 2) || (s.x === 4 && s.y === 2));
  const pSame = AStar.findPath(map2, W, H, { x: 2, y: 2 }, { x: 2, y: 2 });
  const pEndBlocked = AStar.findPath(map2, W, H, { x: 2, y: 2 }, { x: 4, y: 2 }, [], (x, y) => x === 4 && y === 2);
  return {
    p1Len: p1.length, p1End: p1[p1.length - 1],
    p2Len: p2.length, steppedForbidden,
    pSameLen: pSame.length,
    pEndBlockedLast: pEndBlocked[pEndBlocked.length - 1],
  };
}, r => r.p1Len === 22 && r.p1End.x === 8 && r.p1End.y === 2 && r.p2Len > 4 && !r.steppedForbidden && r.pSameLen === 0 && r.pEndBlockedLast.x === 4 && r.pEndBlockedLast.y === 2);

// ---- #24 Frame-rate-independent animations and transitions ----
await check('#24 animations and transitions progress at the same speed at 60Hz and 144Hz', () => {
  const g = window.__box('warrior'); window.__open(1, 1, 40, 40);
  const origRaf = window.requestAnimationFrame;
  const origCancel = window.cancelAnimationFrame;
  const origNow = performance.now.bind(performance);
  cancelAnimationFrame(g._raf);
  const sim = (frames, dtMs) => {
    let t = 10000;
    performance.now = () => t;
    window.requestAnimationFrame = () => 0;
    g.lastFrameTime = t;
    g.player.x = 34; g.player.y = 10; g.player.visualX = 30; g.player.visualY = 10;
    g.player.hitFlash = 1.0; g.player.knockX = 5; g.player.knockY = 0;
    g.player.hp = 50; g.player.maxHp = 100; g.player.ghostHp = 100; g.player.ghostDelay = 200;
    g.camX = 0; g.camY = 0;
    g._snapCameraNextFrame = false; // the run start leaves a one-shot snap; it must not land in only one of the two passes
    g.cameraShake = { intensity: 10, duration: 200 };
    g.transition = { phase: 'out', progress: 0, cx: 400, cy: 300, onMidpoint: null };
    g.particles = [{ x: 100, y: 100, vx: 2, vy: 0, life: 1, decay: 0.04, color: '#fff', size: 2, type: 'text', text: '-5', scale: 1.8 }];
    for (let i = 0; i < frames; i++) {
      t += dtMs;
      g.gameLoop();
    }
    return {
      visualX: Number(g.player.visualX.toFixed(4)),
      camX: Number(g.camX.toFixed(4)),
      transPhase: g.transition ? g.transition.phase : 'done',
      transProg: g.transition ? Number(g.transition.progress.toFixed(4)) : 1,
      shakeDur: Number(g.cameraShake.duration.toFixed(1)),
      hitFlash: Number(g.player.hitFlash.toFixed(4)),
      knockX: Number(g.player.knockX.toFixed(4)),
      textLife: g.particles[0] ? Number(g.particles[0].life.toFixed(4)) : 0,
    };
  };
  let r60, r144;
  try {
    r60 = sim(10, 1000 / 60);    // 166.67 ms at 60 Hz
    r144 = sim(24, 1000 / 144);  // 166.67 ms at 144 Hz
  } finally {
    performance.now = origNow;
    window.requestAnimationFrame = origRaf;
    window.cancelAnimationFrame = origCancel;
    g.transition = null;
    g.lastFrameTime = 0;
    g._raf = requestAnimationFrame(() => g.gameLoop());
  }
  return { r60, r144 };
}, r =>
  Math.abs(r.r60.visualX - r.r144.visualX) < 0.05 &&
  Math.abs(r.r60.camX - r.r144.camX) < 0.15 &&
  r.r60.transPhase === r.r144.transPhase &&
  Math.abs(r.r60.transProg - r.r144.transProg) < 0.03 &&
  Math.abs(r.r60.shakeDur - r.r144.shakeDur) < 5 &&
  Math.abs(r.r60.hitFlash - r.r144.hitFlash) < 0.03 &&
  Math.abs(r.r60.knockX - r.r144.knockX) < 0.05 &&
  Math.abs(r.r60.textLife - r.r144.textLife) < 0.03
);

// ---- #23 Held movement key repeat rate is throttled ----
await check('#23 holding a movement key is rate-limited instead of firing at raw OS repeat speed', async () => {
  const g = window.__box('warrior'); window.__open(10, 10, 28, 10);
  // Initial press + allow chord window to flush if active
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', repeat: false, bubbles: true, cancelable: true }));
  await window.__wait(100);
  const xAfterFirst = g.player.x;
  // Fire 8 rapid repeat events spaced 12 ms apart (~96 ms total)
  for (let i = 0; i < 8; i++) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', repeat: true, bubbles: true, cancelable: true }));
    await window.__wait(12);
  }
  const stepsDuringBurst = g.player.x - xAfterFirst;
  // After waiting past the repeat interval, a held repeat should advance again
  await window.__wait(160);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', repeat: true, bubbles: true, cancelable: true }));
  const steppedAfterCooldown = g.player.x - (xAfterFirst + stepsDuringBurst);
  document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }));
  return { xAfterFirst, stepsDuringBurst, steppedAfterCooldown };
}, r => r.xAfterFirst === 11 && r.stepsDuringBurst <= 1 && r.steppedAfterCooldown === 1);

for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : '  ' + JSON.stringify(c.r)}`);
console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} passed`);
console.log('errors:', errors.slice(0, 10));
await browser.close();
if (checks.some(c => !c.ok) || errors.length > 0) process.exit(1);
