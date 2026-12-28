// Phase 1 Task 5: enemies, guardians, minions and loot scale through progression.js. Dev server :5173.
import { chromium } from 'playwright-core';
import { scaleEnemy, BOSS_MULT, gearStatBonus, GEAR_RARITY_MULT, scaleMinion } from '../src/game/progression.js';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

// 1. Normal enemies at depth 17 equal scaleEnemy(type base, 17)
const floor = await page.evaluate(() => {
    const g = window.game; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; g.biomePath = null; // the classic road: old enemies
    const out = [];
    for (let i = 0; i < 6; i++) {
        g.level = 17; g.generateLevel(); g.ui.closeAllModals(); g.transition = null;
        g.enemies.filter(e => !e.isBoss && !e.elite && !e.boundToBoss && !e.watcher).forEach(e => out.push({ key: e.codexKey, hp: e.maxHp, atk: e.atk, def: e.def, xp: e.xpReward }));
    }
    return { out, bases: g.ENEMY_TYPE_BASES || null };
});
check('ENEMY_TYPE_BASES exposed', !!floor.bases, 'missing');
if (floor.bases) {
    const typed = floor.out.filter(e => floor.bases[e.key]);
    const bad = typed.filter(e => { const s = scaleEnemy(floor.bases[e.key], 17); return s.hp !== e.hp || s.atk !== e.atk || s.def !== e.def || s.xp !== e.xp; });
    check(`depth-17 enemies match scaleEnemy (${typed.length} checked)`, typed.length > 5 && bad.length === 0, JSON.stringify(bad.slice(0, 3)));
}

// 2. Guardian at depth 20 = scaleEnemy(biome base, 20) × BOSS_MULT (no ascension)
const boss = await page.evaluate(() => {
    const g = window.game; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.level = 20; g.ascensionTier = 0; g.generateLevel(); g.ui.closeAllModals(); g.transition = null;
    const b = g.enemies.find(e => e.isBoss);
    return b && { hp: b.maxHp, atk: b.atk, def: b.def, xp: b.xpReward, biome: g.textures.currentBiome, base: g.BOSS_BIOME_BASES && g.BOSS_BIOME_BASES[g.textures.currentBiome] };
});
check('guardian spawned at depth 20', !!boss, 'no boss');
if (boss && boss.base) {
    const s = scaleEnemy(boss.base, 20);
    const want = { hp: Math.round(s.hp * BOSS_MULT.hp), atk: Math.round(s.atk * BOSS_MULT.atk), def: Math.round(s.def * BOSS_MULT.def), xp: Math.round(s.xp * BOSS_MULT.xp) };
    check('guardian matches scaleEnemy × BOSS_MULT', boss.hp === want.hp && boss.atk === want.atk && boss.def === want.def && boss.xp === want.xp, JSON.stringify({ boss, want }));
} else check('BOSS_BIOME_BASES exposed', false, JSON.stringify(boss));

// 3. Loot: non-accessory gear uses gearStatBonus × rarity (±15% roll); accessories keep small bonuses
const loot = await page.evaluate(() => {
    const g = window.game; g.level = 20; const items = [];
    for (let i = 0; i < 300; i++) items.push(g.generateProceduralItem());
    return items.filter(it => !it.uniqueId).map(it => ({ type: it.type, rarity: it.rarity, bonus: it.statBonus }));
});
const outOfBand = loot.filter(it => {
    if (it.type === 'accessory') return it.bonus > 40;
    const mid = gearStatBonus(20, GEAR_RARITY_MULT[it.rarity]);
    return it.bonus < Math.floor(mid * 0.84) || it.bonus > Math.ceil(mid * 1.16);
});
check(`depth-20 loot inside rarity bands (${loot.length} items)`, loot.length > 50 && outOfBand.length === 0, JSON.stringify(outOfBand.slice(0, 5)));

// 4. Summoned Void Spawn uses scaleMinion
const spawn = await page.evaluate(() => {
    const g = window.game; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; g.level = 18; g.enemies = [];
    const p = g.player; const s = { x: p.x + 1, y: p.y };
    const summoner = { x: p.x + 2, y: p.y, visualX: p.x + 2, visualY: p.y, name: 'Void Summoner', hp: 500, maxHp: 500, atk: 1, def: 0, xpReward: 0, icon: '', color: '#fff', codexKey: 'void_summoner', ai: 'summoner', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 500, ghostDelay: 0, dying: false, deathTimer: 0, combatTurns: 0 };
    g.enemies.push(summoner);
    const rnd = Math.random; Math.random = () => 0.1;
    try { for (let i = 0; i < 5 && !g.enemies.some(e => e.codexKey === 'void_spawn'); i++) g.runEnemyAction(summoner); } finally { Math.random = rnd; }
    const v = g.enemies.find(e => e.codexKey === 'void_spawn');
    return v && { hp: v.maxHp, atk: v.atk };
});
const wantSpawn = scaleMinion({ hp: 10, atk: 5, def: 0, xp: 5 }, 18);
check('void spawn uses scaleMinion', spawn && spawn.hp === wantSpawn.hp && spawn.atk === wantSpawn.atk, JSON.stringify({ spawn, wantSpawn }));

// 5. Modes that start deep start the hero at the pace level for that depth
const modes = await page.evaluate(() => {
    const g = window.game; g.meta.stats = g.meta.stats || {}; g.meta.stats.bossRushUnlocked = true;
    g.isBossRushUnlocked = () => true;
    g.startBossRush('warrior'); g.ui.closeAllModals(); g.transition = null;
    const br = { lvl: g.player.lvl, hp: g.player.hp, maxHp: g.player.maxHp };
    g.startEndless('mage'); g.ui.closeAllModals(); g.transition = null;
    const en = { lvl: g.player.lvl };
    return { br, en };
});
const { paceLevelAtDepth } = await import('../src/game/progression.js');
check('boss rush starts at pace level for depth 10', modes.br.lvl === paceLevelAtDepth(10) && modes.br.hp === modes.br.maxHp, JSON.stringify(modes));
check('endless starts at pace level for depth 5', modes.en.lvl === paceLevelAtDepth(5), JSON.stringify(modes));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
