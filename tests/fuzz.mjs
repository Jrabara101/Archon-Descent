// Random play on real generated floors for every class: moves, taps, skills. Reports page errors
// and any turn where the player ends up more than one tile from where they were (outside skills/stairs/currents).
import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' @ ' + (e.stack || '').split('\n')[1]));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(url);
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
const out = [];
for (const cls of ['warrior', 'mage', 'rogue', 'paladin', 'necromancer', 'ranger']) {
  const r = await page.evaluate(async (cls) => {
    const g = window.game; g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
    g.player.maxHp = 99999; g.player.hp = 99999; g.player.gold = 2000;
    let turns = 0, jumps = [], floors = new Set();
    for (let i = 0; i < 400; i++) {
      g.ui.closeAllModals(); g.paused = false;
      if (g.transition) { await new Promise(r => setTimeout(r, 50)); continue; }
      g.player.hp = 99999; g.player.mp = 999;
      floors.add(g.level);
      const bx = g.player.x, by = g.player.y, lvl = g.level;
      const roll = Math.random();
      if (roll < 0.15) { g.player.skillCooldown = 0; g.useSkill(); if (g.allies.filter(a => a.x === g.player.x && a.y === g.player.y).length > 0 && cls === 'necromancer') jumps.push(['after-skill', g.player.x, g.player.y, g.allies.filter(a => a.x === g.player.x && a.y === g.player.y).length]); continue; }
      if (roll < 0.2) { g.player.ultimateCooldown = 0; g.useUltimate && g.useUltimate(); continue; }
      const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
      const [dx, dy] = dirs[Math.floor(Math.random() * dirs.length)];
      const allyAtTarget = g.allies.some(a => a.x === bx + dx && a.y === by + dy);
      g.executeTurn(dx, dy); turns++;
      const moved = Math.max(Math.abs(g.player.x - bx), Math.abs(g.player.y - by));
      const onCurrent = g.currents && Object.keys(g.currents).length > 0;
      if (moved > 1 && g.level === lvl && !onCurrent && !g.transition) jumps.push([bx, by, g.player.x, g.player.y]);
      if (g.enemies.some(e => !e.dying && e.x === g.player.x && e.y === g.player.y)) jumps.push(['enemy-on-player', g.player.x, g.player.y]);
      if (g.allies.some(a => a.x === g.player.x && a.y === g.player.y && a.type === 'summon')) jumps.push([allyAtTarget ? 'walked-onto-ally' : 'summon-spawned-on-player', g.player.x, g.player.y]);
    }
    return { cls, turns, floors: [...floors], anomalies: jumps.slice(0, 5), lvl: g.player.lvl, talents: g.talents.length };
  }, cls);
  out.push(r);
}
console.log(JSON.stringify(out, null, 1));
console.log('errors:', errors.slice(0, 10));
await browser.close();
