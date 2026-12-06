// Phase 1 Task 4: ratio damage formula in both directions + depth-scaled hazards. Dev server :5173.
import { chromium } from 'playwright-core';
import { hazardScale } from '../src/game/progression.js';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(() => {
    const g = window.game;
    window.__fresh = () => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 7; g.enemies = []; g.talents = []; g.relics = []; g.momentumReady = false;
        const p = g.player;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const [dx, dy] = dirs.find(([dx, dy]) => g.map[p.y + dy] && g.map[p.y + dy][p.x + dx] === 1);
        return { x: p.x + dx, y: p.y + dy };
    };
    window.__dummy = (at, extra = {}) => {
        const e = { x: at.x, y: at.y, visualX: at.x, visualY: at.y, name: 'Dummy', hp: 100000, maxHp: 100000, atk: 1, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 100000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0, ...extra };
        g.enemies.push(e); return e;
    };
});

const basicHit = (extra, atk = 100) => page.evaluate(([extra, atk]) => {
    const g = window.game; const at = window.__fresh(); const e = window.__dummy(at, extra);
    const rnd = Math.random; Math.random = () => 0.5;
    g.getPlayerAttack = () => atk;
    try { g.combatRound(g.enemies.indexOf(e)); } finally { Math.random = rnd; delete g.getPlayerAttack; }
    return { lost: 100000 - e.hp, ward: e.wardCharge };
}, [extra, atk]);

const h1 = await basicHit({ def: 100 });
check('DEF 100 halves a 100 ATK basic hit', h1.lost === 50, JSON.stringify(h1));
const h2 = await basicHit({ def: 100, affixes: ['armored'] });
check('armored affix stacks with mitigation (30)', h2.lost === 30, JSON.stringify(h2));
const h3 = await basicHit({ def: 100, wardCharge: 1 });
check('warded enemy takes 0 and loses its ward', h3.lost === 0 && h3.ward === 0, JSON.stringify(h3));
const h4 = await basicHit({ def: 0 }, 1);
check('minimum 1 damage', h4.lost >= 1, JSON.stringify(h4));

const enemyHit = await page.evaluate(() => {
    const g = window.game; const at = window.__fresh(); const e = window.__dummy(at, { atk: 300 });
    g.getPlayerDefense = () => 100; g.player.hp = g.player.maxHp = 100000;
    const rnd = Math.random; Math.random = () => 0.5;
    try { g.runEnemyAction(e); } finally { Math.random = rnd; delete g.getPlayerDefense; }
    return 100000 - g.player.hp;
});
check('enemy ATK 300 vs DEF 100 deals 150', enemyHit === 150, String(enemyHit));

const spike = await page.evaluate(() => {
    const g = window.game; window.__fresh(); g.level = 20; g.player.hp = g.player.maxHp = 100000;
    const before = g.player.hp; g.damagePlayer(g.hazardDamage ? g.hazardDamage(5) : 5); return before - g.player.hp;
});
check('hazards scale with depth (spike at d20)', spike === Math.round(5 * hazardScale(20)), `${spike} vs ${Math.round(5 * hazardScale(20))}`);

const spread = await page.evaluate(() => {
    const g = window.game; const at = window.__fresh(); const e = window.__dummy(at, { def: 0 });
    g.getPlayerAttack = () => 100; const out = [];
    for (let i = 0; i < 200; i++) { const b = e.hp; g.combatRound(g.enemies.indexOf(e)); out.push(b - e.hp); }
    delete g.getPlayerAttack; return out;
});
check('variance stays within ±10% (or ×2 crit) and varies', new Set(spread.filter(d => d <= 110)).size >= 5 && spread.every(d => (d >= 90 && d <= 110) || (d >= 180 && d <= 220)), JSON.stringify([...new Set(spread)].sort((a, b) => a - b)));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
