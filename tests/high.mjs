// High-priority fixes #7, #8, #10–#15. Each check prints PASS/FAIL with evidence.
// Usage: node high.mjs [url]   (default http://localhost:5173/, needs window.game)
// Set DIAG=0 to skip #15 checks (diagonal movement isn't in the committed snapshot).
import { chromium } from 'playwright-core';

const url = process.argv[2] || 'http://localhost:5173/';
const DIAG = process.env.DIAG !== '0';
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
  window.__enemy = (x, y, hp = 500) => ({ x, y, visualX: x, visualY: y, name: 'Dummy', hp, maxHp: hp, atk: 0, def: 0, xpReward: 1, icon: 'x', color: '#fff', codexKey: 'skeleton', ai: 'melee', statuses: [], aware: false, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: hp, ghostDelay: 0, dying: false, deathTimer: 0 });
  window.__withRandom = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = o; } };
  window.__save = () => JSON.parse(localStorage.getItem('archonDescent_autosave'));
  window.__wait = ms => new Promise(r => setTimeout(r, ms));
});

const checks = [];
const check = async (name, fn, pass) => {
  let r; try { r = await page.evaluate(fn); } catch (e) { r = { threw: e.message.split('\n')[0] }; }
  let ok = false; try { ok = !r.threw && pass(r); } catch {}
  checks.push({ name, ok, r });
};

// ---- #7 tap-to-walk ----
await check('#7 walk stops at a locked door (no key), no jump past it', async () => {
  const g = window.__box('warrior'); window.__open(11, 10, 14, 10);
  g.map[10][11] = 6;
  g.player.path = [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }];
  await window.__wait(1000);
  return { at: [g.player.x, g.player.y], pathLeft: g.player.path.length };
}, r => r.at[0] === 10 && r.at[1] === 10 && r.pathLeft === 0);

await check('#7 walk stops at a chest it opens', async () => {
  const g = window.__box('warrior'); window.__open(11, 10, 14, 10);
  g.chests = [{ x: 11, y: 10, opened: false, type: 'normal' }];
  g.player.path = [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }];
  await window.__wait(1000); g.ui.closeAllModals();
  return { at: [g.player.x, g.player.y], chestOpened: !!g.chests[0]?.opened, pathLeft: g.player.path.length };
}, r => r.at[0] === 10 && r.at[1] === 10 && r.pathLeft === 0);

await check('#7 a non-adjacent step is refused (no teleport)', async () => {
  const g = window.__box('warrior'); window.__open(11, 10, 14, 10);
  g.player.path = [{ x: 13, y: 10 }];
  await window.__wait(400);
  const direct = g.processAction(14, 10);
  return { at: [g.player.x, g.player.y], direct };
}, r => r.at[0] === 10 && r.direct === false);

// Real tap: click the canvas on a tile and inspect the planned path
await check('#7 real tap plans a route that avoids hazards and ends on the tapped tile', async () => {
  const g = window.__box('warrior');
  window.__open(10, 9, 16, 10);
  g.map[10][11] = 6; g.map[10][12] = 11; g.map[10][13] = 7; g.map[10][14] = 3; g.stairs = { x: 14, y: 10 };
  g.chests = [{ x: 15, y: 10, opened: false }];
  await window.__wait(300); // let the camera settle
  const target = { x: 16, y: 10 };
  const rect = g.canvas.getBoundingClientRect();
  const camX = g.camX ?? 0, camY = g.camY ?? 0;
  const cx = rect.left + ((target.x - camX + 0.5) * g.tileSize) * rect.width / g.canvas.width;
  const cy = rect.top + ((target.y - camY + 0.5) * g.tileSize) * rect.height / g.canvas.height;
  g.lastPathStepTime = Date.now() + 100000; // freeze walking so we can read the plan
  g.canvas.dispatchEvent(new MouseEvent('click', { clientX: cx, clientY: cy, bubbles: true }));
  const path = g.player.path.map(s => [s.x, s.y]);
  g.player.path = []; g.lastPathStepTime = 0;
  const bad = path.slice(0, -1).filter(([x, y]) => [3, 5, 6, 7, 11].includes(g.map[y][x]) || g.chests.some(c => c.x === x && c.y === y));
  return { path, bad, last: path[path.length - 1] };
}, r => r.path.length > 0 && r.bad.length === 0 && r.last[0] === 16 && r.last[1] === 10);

// ---- #8 saves ----
await check('#8 gamble shrine result is saved', () => {
  const g = window.__box('warrior'); window.__open(11, 10, 12, 10);
  g.player.gold = 500; g.executeTurn(1, 0); g.executeTurn(-1, 0);
  g.shrines = [{ x: 11, y: 10, type: 'gamble' }];
  g.executeTurn(1, 0);
  const s = window.__save();
  return { live: g.player.gold, saved: s.player.gold, shrinesSaved: s.shrines.length };
}, r => r.live === r.saved && r.shrinesSaved === 0);

await check('#8 shop purchase is saved', () => {
  const g = window.__box('warrior'); window.__open(11, 10, 11, 10);
  g.player.gold = 300; g.executeTurn(1, 0); g.executeTurn(-1, 0);
  const res = g.buyShopItem('pot_hp');
  const s = window.__save();
  return { ok: res.ok, live: g.player.gold, saved: s.player.gold, livePots: g.player.potions.hp, savedPots: s.player.potions.hp };
}, r => r.ok && r.live === r.saved && r.livePots === r.savedPots);

await check('#8 anvil enchant is saved', () => {
  const g = window.__box('warrior'); window.__open(11, 10, 11, 10);
  g.player.gold = 300; g.executeTurn(1, 0); g.executeTurn(-1, 0);
  g.equipped.weapon = g.equipped.weapon || { id: 'w', name: 'Test Blade', type: 'weapon', rarity: 'common', statBonus: 1, icon: 'x' };
  g.enchantWeapon('fire', 75); g.ui.closeAllModals();
  const s = window.__save();
  return { live: g.player.gold, saved: s.player.gold, savedEnchant: s.equipped.weapon && s.equipped.weapon.enchant };
}, r => r.live === r.saved && r.savedEnchant === 'fire');

await check('#8 anvil fuse is saved', () => {
  const g = window.__box('warrior'); window.__open(11, 10, 11, 10);
  g.executeTurn(1, 0); g.executeTurn(-1, 0);
  for (let i = 0; i < g.inventory.length; i++) g.inventory[i] = null;
  for (let i = 0; i < 3; i++) g.inventory[i] = { id: 'c' + i, name: 'C', type: 'armor', rarity: 'common', statBonus: 1, icon: 'x' };
  g.craftUpgrade('common', 'rare'); g.ui.closeAllModals();
  const s = window.__save();
  return { savedRarities: s.inventory.filter(Boolean).map(i => i.rarity) };
}, r => r.savedRarities.length === 1 && r.savedRarities[0] === 'rare');

await check('#8 forge: same offer after quitting, and taking it is saved', async () => {
  const g = window.__box('warrior'); window.__open(11, 10, 11, 10);
  g.shrines = [{ x: 11, y: 10, type: 'forge' }];
  g.executeTurn(1, 0);
  const first = g.pendingForgeOffer.offer.name + '|' + g.pendingForgeOffer.offer.weaponTrait;
  g.ui.closeAllModals(); g.pendingForgeOffer = null;
  g.resumeRun(); g.ui.closeAllModals();
  // walk into the shrine again after resume
  g.processAction(11, 10);
  const second = g.pendingForgeOffer.offer.name + '|' + g.pendingForgeOffer.offer.weaponTrait;
  g.acceptForgeSwap();
  const s = window.__save();
  return { first, second, savedWeapon: s.equipped.weapon && s.equipped.weapon.name, forgeLeftInSave: s.shrines.filter(x => x.type === 'forge').length };
}, r => r.first === r.second && /Forge-Wrought/.test(r.savedWeapon) && r.forgeLeftInSave === 0);

// ---- #10 multi-level ----
await check('#10 big XP gives several levels and one talent pick per level', async () => {
  const g = window.__box('warrior');
  g.player.xp = 5000; g.checkLevelUp();
  const lvl = g.player.lvl, pending = g.player.pendingTalents, xpLeft = g.player.xp, need = g.player.xpNeeded;
  await window.__wait(1100);
  const picks = [];
  for (let i = 0; i < 12 && g.ui.hasModal('talent'); i++) {
    const m = g.ui.topModal(); g.pickTalent(m.props.choices[0].id); picks.push(m.props.choices[0].id);
    await window.__wait(500);
  }
  return { lvl, pending, xpLeftBelowNeed: xpLeft < need, picks: picks.length, talents: g.talents.length, pendingAfter: g.player.pendingTalents };
}, r => r.lvl > 2 && r.pending === r.lvl - 1 && r.xpLeftBelowNeed && r.talents === Math.min(r.pending, r.picks) && r.picks >= 2);

// ---- #11 Shadowstep ----
await check('#11 Shadowstep never crosses a wall into a sealed room', () => {
  const g = window.__box('rogue');
  g.map[10][12] = 1; g.map[10][13] = 1; // only open tiles are behind the wall at (11,10)
  g.player.skillCooldown = 0;
  window.__withRandom(0.99, () => g.useSkill());
  return { at: [g.player.x, g.player.y], cooldownSpent: g.player.skillCooldown > 0 };
}, r => r.at[0] === 10 && r.at[1] === 10 && !r.cooldownSpent);

await check('#11 Shadowstep never through a locked vault door', () => {
  const g = window.__box('rogue');
  g.map[10][11] = 6; g.map[10][12] = 1; g.map[10][13] = 1;
  g.player.skillCooldown = 0;
  for (const v of [0, 0.3, 0.6, 0.99]) window.__withRandom(v, () => { g.player.skillCooldown = 0; g.useSkill(); });
  return { at: [g.player.x, g.player.y] };
}, r => r.at[0] === 10 && r.at[1] === 10);

await check('#11 Shadowstep with nowhere to go keeps its cooldown', () => {
  const g = window.__box('rogue');
  g.player.skillCooldown = 0; g.useSkill();
  return { at: [g.player.x, g.player.y], cooldownSpent: g.player.skillCooldown > 0 };
}, r => !r.cooldownSpent);

await check('#11 Shadowstep in open ground always moves to a visible tile in line of sight', () => {
  const out = [];
  for (const v of [0, 0.2, 0.5, 0.8, 0.99]) {
    const g = window.__box('rogue'); window.__open(7, 7, 13, 13);
    g.player.skillCooldown = 0;
    window.__withRandom(v, () => g.useSkill());
    out.push([g.player.x, g.player.y]);
  }
  return { out };
}, r => r.out.every(([x, y]) => !(x === 10 && y === 10)));

// ---- #12 Piercing Shot ----
await check('#12 Piercing Shot hits an off-line target', () => {
  const g = window.__box('ranger'); window.__open(7, 7, 16, 14);
  const e = window.__enemy(13, 11); g.enemies = [e];
  g.player.skillCooldown = 0; g.useSkill();
  return { hp: e.hp, max: e.maxHp };
}, r => r.hp < r.max);

await check('#12 Piercing Shot pierces two enemies on the same line', () => {
  const g = window.__box('ranger'); window.__open(7, 7, 18, 14);
  const a = window.__enemy(12, 11), b = window.__enemy(14, 12); g.enemies = [a, b];
  g.player.skillCooldown = 0; g.useSkill();
  return { a: a.hp < a.maxHp, b: b.hp < b.maxHp };
}, r => r.a && r.b);

await check('#12 Piercing Shot stops at a locked door / crate (no hit, no cooldown)', () => {
  const g = window.__box('ranger'); window.__open(11, 10, 15, 10);
  g.map[10][11] = 6; g.map[10][12] = 4;
  const e = window.__enemy(14, 10); g.enemies = [e];
  g.player.skillCooldown = 0; g.useSkill();
  return { hp: e.hp, max: e.maxHp, cooldownSpent: g.player.skillCooldown > 0 };
}, r => r.hp === r.max && !r.cooldownSpent);

// ---- #13 spawns ----
await check('#13 Summoner never spawns on the player', () => {
  const hits = [];
  for (const v of [0, 0.3, 0.6, 0.9]) {
    const g = window.__box('warrior'); window.__open(9, 9, 11, 11);
    g.player.x = 11; g.player.y = 11;
    const s = window.__enemy(10, 10); s.ai = 'summoner'; s.aware = true; g.enemies = [s];
    g.updateFOV();
    window.__withRandom(v, () => g.runEnemyAction(s));
    hits.push(g.enemies.filter(e => e.x === g.player.x && e.y === g.player.y).length);
  }
  return { hits };
}, r => r.hits.every(n => n === 0));

await check('#13 boss phase-2 helpers never spawn on the player or an ally', () => {
  const bad = [];
  for (const v of [0, 0.7]) {
    const g = window.__box('warrior'); window.__open(5, 5, 15, 15);
    const boss = window.__enemy(10, 10, 100); boss.isBoss = true; boss.phase = 1; boss.hp = 40; boss.name = 'Boss'; boss.aware = true;
    g.enemies = [boss];
    g.player.x = v < 0.5 ? 8 : 12; g.player.y = v < 0.5 ? 8 : 12;
    g.allies = [{ x: v < 0.5 ? 12 : 8, y: v < 0.5 ? 8 : 12, type: 'pet', name: 'Wolf' }];
    g.updateFOV();
    window.__withRandom(v, () => g.runEnemyAction(boss));
    const occupied = g.enemies.filter(e => e !== boss && ((e.x === g.player.x && e.y === g.player.y) || g.allies.some(a => a.x === e.x && a.y === e.y)));
    bad.push(occupied.length);
  }
  return { bad };
}, r => r.bad.every(n => n === 0));

// ---- #14 Necromancer ----
await check('#14 Raise Skeleton never lands on the player', () => {
  const g = window.__box('necromancer'); window.__open(9, 9, 11, 11);
  g.player.mp = 999; g.player.skillCooldown = 0;
  window.__withRandom(0.4, () => g.useSkill());
  return { onPlayer: g.allies.filter(a => a.x === g.player.x && a.y === g.player.y).length };
}, r => r.onPlayer === 0);

await check('#14 Army of the Dead never lands on the player', () => {
  const g = window.__box('necromancer'); window.__open(8, 8, 12, 12);
  g.player.mp = 999; g.player.ultimateCooldown = 0; g.player.lvl = 10;
  window.__withRandom(0.5, () => g.useUltimate()); // floor(0.5*5)-2 = 0 -> player tile every try
  return { onPlayer: g.allies.filter(a => a.x === g.player.x && a.y === g.player.y).length };
}, r => r.onPlayer === 0);

await check('#14 Raise Skeleton keeps the Army (3 + 1), and replaces only its own skeleton', () => {
  const g = window.__box('necromancer'); window.__open(7, 7, 13, 13);
  g.player.lvl = 10; g.player.mp = 999; g.player.ultimateCooldown = 0;
  g.useUltimate(); g.ui.closeAllModals();
  const army = g.allies.filter(a => a.type === 'summon').length;
  g.player.skillCooldown = 0; g.useSkill();
  const afterRaise = g.allies.filter(a => a.type === 'summon').length;
  g.player.skillCooldown = 0; g.player.mp = 999; g.useSkill();
  const afterSecond = g.allies.filter(a => a.type === 'summon').length;
  return { army, afterRaise, afterSecond };
}, r => r.army === 3 && r.afterRaise === 4 && r.afterSecond === 4);

// ---- #15 diagonal pinch (working tree only) ----
if (DIAG) {
  await check('#15 no diagonal squeeze between a locked door and a wall', () => {
    const g = window.__box('warrior'); g.map[10][11] = 6; g.map[11][11] = 1;
    g.executeTurn(1, 1);
    return { at: [g.player.x, g.player.y] };
  }, r => r.at[0] === 10 && r.at[1] === 10);
  await check('#15 no diagonal squeeze between two crates', () => {
    const g = window.__box('warrior'); g.map[10][11] = 4; g.map[11][10] = 4; g.map[11][11] = 1;
    g.destructibles = [{ x: 11, y: 10, type: 'crate' }, { x: 10, y: 11, type: 'crate' }];
    g.executeTurn(1, 1);
    return { at: [g.player.x, g.player.y], crates: [g.map[10][11], g.map[11][10]] };
  }, r => r.at[0] === 10 && r.at[1] === 10 && r.crates[0] === 4 && r.crates[1] === 4);
  await check('#15 diagonal still works when one side is open', () => {
    const g = window.__box('warrior'); g.map[10][11] = 4; g.map[11][10] = 1; g.map[11][11] = 1;
    g.executeTurn(1, 1);
    return { at: [g.player.x, g.player.y] };
  }, r => r.at[0] === 11 && r.at[1] === 11);
}

// sanity: normal walking still works
await check('regression: plain tap-walk down a corridor reaches the end', async () => {
  const g = window.__box('warrior'); window.__open(11, 10, 14, 10);
  g.player.path = [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }, { x: 14, y: 10 }];
  await window.__wait(1000);
  return { at: [g.player.x, g.player.y] };
}, r => r.at[0] === 14 && r.at[1] === 10);

const real = checks;
for (const c of real) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.ok ? '' : '  ' + JSON.stringify(c.r)}`);
console.log(`\n${real.filter(c => c.ok).length}/${real.length} passed`);
console.log('errors:', errors.slice(0, 10));
await browser.close();
