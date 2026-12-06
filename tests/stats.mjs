// Phase 1 Task 3: derived player stats. Run against the dev server on :5173.
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
import { levelStats } from '../src/game/progression.js';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const start = (cls, hub = {}) => page.evaluate(([cls, hub]) => {
    const g = window.game;
    g.meta.vitality = hub.vitality || 0; g.meta.power = hub.power || 0;
    g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
    return { derived: g.getDerivedStats ? g.getDerivedStats() : null, atk: g.getPlayerAttack(), def: g.getPlayerDefense(),
             maxHp: g.player.maxHp, maxMp: g.player.maxMp, hp: g.player.hp, shield: g.equipped.shield && g.equipped.shield.name,
             gearAtk: g.equipped.weapon ? g.equipped.weapon.statBonus : 0,
             gearDef: (g.equipped.armor ? g.equipped.armor.statBonus : 0) + (g.equipped.shield ? g.equipped.shield.statBonus : 0) };
}, [cls, hub]);

// 1. Level-1 stats per class match the spec tables plus starting gear
for (const cls of ['warrior', 'mage', 'rogue', 'paladin', 'necromancer', 'ranger']) {
    const r = await start(cls);
    const s = levelStats(cls, 1);
    check(`${cls} L1 derived stats`, r.derived && r.maxHp === s.maxHp && r.maxMp === s.maxMp && r.hp === s.maxHp &&
        r.atk === s.atk + r.gearAtk && r.def === s.def + r.gearDef, JSON.stringify({ r, s }));
}
const mage = await start('mage');
check('mage starts with Magical Shield, DEF 10', mage.shield === 'Magical Shield' && mage.def === 10, JSON.stringify(mage));

// 2. Hub ranks: Titan +15 HP/rank, Strength +3 ATK/rank
const hub = await start('warrior', { vitality: 2, power: 1 });
check('hub ranks rescaled', hub.maxHp === 180 && hub.atk === 25, JSON.stringify(hub));
await start('warrior');

// 3. Level cap 50 from one huge XP gain
const cap = await page.evaluate(() => {
    const g = window.game; g.player.xp = 1e9; g.checkLevelUp(); g.ui.closeAllModals();
    return { lvl: g.player.lvl, pending: g.player.pendingTalents, xp: g.player.xp, need: g.player.xpNeeded };
});
check('level stops at 50', cap.lvl === 50 && cap.pending === 49, JSON.stringify(cap));
check('XP bar full and finite at cap', Number.isFinite(cap.need) && cap.xp === cap.need, JSON.stringify(cap));
const capStats = await page.evaluate(() => window.game.getDerivedStats());
check('level 50 stats', capStats.maxHp === levelStats('warrior', 50).maxHp, JSON.stringify(capStats));

// 4. Vitality talent = +20% max HP
await start('warrior');
const vit = await page.evaluate(() => { const g = window.game; g.applyTalent({ id: 'vitality', name: 'Titan Vitality' }); return { maxHp: g.player.maxHp, hp: g.player.hp }; });
check('vitality talent +20%', vit.maxHp === 180 && vit.hp === 180, JSON.stringify(vit));

// 5. Curse shrine twice: -40% max HP, HP clamped and positive
await start('warrior');
const curse = await page.evaluate(() => {
    const g = window.game; const p = g.player;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const out = [];
    for (let i = 0; i < 2; i++) {
        const [dx, dy] = dirs.find(([dx, dy]) => g.map[p.y + dy] && g.map[p.y + dy][p.x + dx] === 1 && !g.enemies.some(e => e.x === p.x + dx && e.y === p.y + dy));
        g.enemies = []; g.shrines.push({ x: p.x + dx, y: p.y + dy, type: 'curse' });
        g.executeTurn(dx, dy); g.ui.closeAllModals();
        out.push({ maxHp: p.maxHp, hp: p.hp });
    }
    return out;
});
check('curse shrine twice -40% and clamped', curse[1].maxHp === 90 && curse[1].hp > 0 && curse[1].hp <= 90, JSON.stringify(curse));

// 6. Mage shield unequip / re-equip
await start('mage');
const sh = await page.evaluate(() => {
    const g = window.game; g.unequipItem('shield'); const off = g.getPlayerDefense();
    const idx = g.inventory.findIndex(i => i && i.name === 'Magical Shield'); g.equipItem(idx);
    return { off, on: g.getPlayerDefense() };
});
check('mage shield off/on', sh.off === 0 && sh.on === 10, JSON.stringify(sh));

// 7. No direct stat mutation left in the engine
const grep = p => { try { return execSync(`git grep -n -E "${p}" -- src`, { encoding: 'utf8' }); } catch { return ''; } };
check('no player.baseAtk/baseDef', grep('player\\.(baseAtk|baseDef)') === '', grep('player\\.(baseAtk|baseDef)'));
check('no player.maxHp += / -=', grep('player\\.maxHp\\s*[-+]=') === '', grep('player\\.maxHp\\s*[-+]='));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
