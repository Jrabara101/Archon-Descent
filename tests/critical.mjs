// Regression test for critical bugs #1-#5. Run against the dev server on :5173.
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const boot = async () => {
  await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
  await page.evaluate(() => {
    window.__quiet = (g) => { g.ui.closeAllModals(); g.transition = null; };
    window.__reach = (g) => {
      const seen = new Set([g.player.x + ',' + g.player.y]); const q = [[g.player.x, g.player.y]];
      const shafts = g.shaftLinks || {};
      while (q.length) {
        const [x, y] = q.shift();
        if (x === g.stairs.x && y === g.stairs.y) return true;
        const n = [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]; const l = shafts[x + ',' + y]; if (l) n.push([l.x, l.y]);
        for (const [nx, ny] of n) {
          const t = g.map[ny] && g.map[ny][nx];
          if (t === undefined || t === 0 || t === 6 || t === 11) continue;
          const k = nx + ',' + ny; if (!seen.has(k)) { seen.add(k); q.push([nx, ny]); }
        }
      }
      return false;
    };
  });
};
await page.goto(process.argv[2] || 'http://localhost:5173/');
await boot();

const results = [];
const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail });

// #1 Gauntlet floors: stairs reachable
{
  const r = await page.evaluate(() => {
    const g = window.game; g.startGame('warrior'); window.__quiet(g);
    let ok = 0, bad = 0, horiz = 0, vert = 0; const orig = Math.random;
    for (let i = 0; i < 80; i++) {
      g.level = 6;
      let n = 0; Math.random = () => { n++; return n <= 3 ? 0.05 : orig(); };
      try { g.generateLevel(); } finally { Math.random = orig; }
      window.__quiet(g);
      if (!g.isGauntlet) continue;
      if (g.player.y === g.stairs.y) horiz++; else vert++;
      if (window.__reach(g)) ok++; else bad++;
    }
    return { ok, bad, horiz, vert };
  });
  check('#1 every Gauntlet floor has a reachable exit', r.ok > 0 && r.bad === 0, r);
}

// #2 Boss exit: opens once the guardian is dead, even with helpers alive; sealed while it lives
for (let i = 0; i < 4; i++) {
  const r = await page.evaluate(async (i) => {
    const g = window.game;
    if (i === 0) {
      g.meta.stats = g.meta.stats || {}; g.meta.stats.bossesDefeated = ['bone_colossus','molten_behemoth','tidemother','void_archon_prime'];
      g.startBossRush('warrior'); window.__quiet(g);
    }
    g.ascensionTier = 2; g.bossRushIndex = i; g.generateLevel(); window.__quiet(g);
    const boss = g.enemies.find(e => e.isBoss);
    g.player.maxHp = 1e9; g.player.hp = 1e9;
    g.player.x = boss.x; g.player.y = boss.y + 2; g.player.visualX = g.player.x; g.player.visualY = g.player.y;
    boss.hp = Math.floor(boss.maxHp * 0.2);
    for (let t = 0; t < 60; t++) { window.__quiet(g); g.player.hp = 1e9; g.waitTurn(); }
    const helpersBefore = g.enemies.filter(e => !e.isBoss && !e.dying).length;
    const logs = []; const origLog = g.logMessage.bind(g);
    g.logMessage = (t, c) => { logs.push(t); origLog(t, c); };
    // Sealed while the guardian lives
    const px = g.stairs.x, py = g.stairs.y + 1;
    g.player.x = px; g.player.y = py; g.map[py][px] = 1;
    g.executeTurn(0, -1);
    const sealedWhileAlive = !g.transition && g.player.y === py;
    const sealMsg = logs.filter(l => /sealed/i.test(l)).pop() || null;
    g.transition = null;
    // Kill the guardian
    boss.under = false; // a dived Leviathan cannot die
    boss.hp = 0; g.checkEnemyDeaths();
    // Wait for the death animation to finish and the corpse to leave the list (up to 8 s)
    for (let w = 0; w < 80 && g.enemies.some(e => e.isBoss); w++) await new Promise(r => setTimeout(r, 100));
    window.__quiet(g);
    const helpersAfter = g.enemies.filter(e => !e.isBoss && !e.dying).length;
    // Leave even if a stray (non-helper) enemy is still around
    g.enemies.push({ x: 1, y: 1, visualX: 1, visualY: 1, name: 'Stray', hp: 10, maxHp: 10, atk: 0, def: 0, xpReward: 1, icon: 'x', color: '#fff', codexKey: 'skeleton', ai: 'melee', statuses: [], aware: false, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 10, ghostDelay: 0, dying: false, deathTimer: 0 });
    g.player.x = px; g.player.y = py; g.player.hp = 1e9;
    g.executeTurn(0, -1);
    const couldLeave = !!g.transition;
    g.transition = null; g.logMessage = origLog;
    return { boss: boss.name, helpersBefore, helpersAfter, sealedWhileAlive, sealMsg, couldLeave };
  }, i);
  check(`#2 boss arena ${i} (${r.boss}): sealed while alive, open after, helpers gone`,
    r.sealedWhileAlive && r.couldLeave && r.helpersAfter === 0, r);
}

// #3 Talent pick survives closing the game during the level-up choice
{
  const before = await page.evaluate(async () => {
    const g = window.game;
    g.startGame('warrior'); window.__quiet(g); g.enemies = [];
    g.player.xp = g.player.xpNeeded; g.checkLevelUp();
    g.waitTurn();
    const s = JSON.parse(localStorage.getItem('archonDescent_autosave'));
    return { savedLvl: s.player.lvl, savedTalents: s.talents.length };
  });
  await page.reload(); await boot();
  const after = await page.evaluate(async () => {
    const g = window.game;
    g.resumeRun();
    await new Promise(r => setTimeout(r, 1500));
    const draftOpen = g.ui.hasModal('talent');
    const choice = draftOpen ? g.ui.getModalProps?.('talent') : null;
    // pick the first offered talent through the engine
    const { TALENT_DEFS } = await import('/src/game/data.js');
    const pickable = Object.keys(TALENT_DEFS).find(id => !g.talents.includes(id));
    if (draftOpen) g.pickTalent(pickable);
    g.waitTurn();
    await new Promise(r => setTimeout(r, 1200));
    return { draftOpen, talentsAfterPick: g.talents.length, draftReopened: g.ui.hasModal('talent') };
  });
  check('#3 unpicked talent choice reopens after resume', after.draftOpen && after.talentsAfterPick === 1 && !after.draftReopened, { before, after });
}

// #4 A stairs transition interrupted by quitting does not leak into the next run
{
  const r = await page.evaluate(async () => {
    const g = window.game;
    g.startGame('warrior'); window.__quiet(g); g.enemies = [];
    const x = g.player.x, y = g.player.y;
    g.stairs = { x: x + 1, y }; g.map[y][x + 1] = 3;
    g.executeTurn(1, 0);
    const started = !!g.transition;
    g.togglePause();
    const pauseDuringTransition = g.ui.hasModal('pause');
    // force the quit path even if pause was refused (e.g. the Android back button)
    g.returnToTitle();
    await new Promise(r => setTimeout(r, 300));
    g.startGame('mage');
    await new Promise(r => setTimeout(r, 1500));
    return { started, pauseDuringTransition, levelAfterNewRun: g.level };
  });
  check('#4 new run starts at depth 1; no pause mid-transition', r.started && r.levelAfterNewRun === 1 && !r.pauseDuringTransition, r);
}

// #5 Captive reward with a full bag lands on the ground
{
  const r = await page.evaluate(() => {
    const g = window.game;
    g.startGame('warrior'); window.__quiet(g); g.enemies = [];
    for (let i = 0; i < g.inventory.length; i++) g.inventory[i] = { id: 'f' + i, name: 'Filler', type: 'weapon', rarity: 'common', statBonus: 1, icon: 'x' };
    const x = g.player.x + 1, y = g.player.y; g.map[y][x] = 1;
    g.itemsOnGround = []; g.captives = [{ x, y, rescued: false }];
    const logs = []; const origLog = g.logMessage.bind(g); g.logMessage = (t, c) => { logs.push(t); origLog(t, c); };
    g.executeTurn(1, 0);
    g.logMessage = origLog; window.__quiet(g);
    const gear = g.itemsOnGround.filter(i => !i.isGold && !i.isRelic && i.rarity);
    return { rescued: g.captives[0].rescued, gearOnGround: gear.length, gearRarity: gear.map(i => i.rarity), msg: logs.find(l => /captive/i.test(l)) };
  });
  check('#5 full-bag captive reward is dropped, log is accurate', r.rescued && r.gearOnGround === 1 && !/relic/i.test(r.msg || ''), r);
}

for (const t of results) console.log(`${t.pass ? 'PASS' : 'FAIL'}  ${t.name}\n      ${JSON.stringify(t.detail)}`);
console.log(`\n${results.filter(t => t.pass).length}/${results.length} passed`);
console.log('errors:', errors.slice(0, 15));
await browser.close();
process.exit(results.every(t => t.pass) && errors.length === 0 ? 0 : 1);
