// Phase 1 Task 6: existing-skill fixes and flat-bonus → multiplier conversion. Dev server :5173.
import { chromium } from 'playwright-core';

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
    window.__setup = (cls) => {
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.loadout.passive = null; // raw skill numbers: no passive (Aura of Light would add its regen)
        g.setStartingLevel(15); g.level = 7; g.enemies = []; g.allies = []; g.talents = []; g.relics = []; g.momentumReady = false;
        const p = g.player; p.skillCooldown = 0; p.skillCooldown2 = 0; p.ultimateCooldown = 0; p.mp = p.maxMp;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        const [dx, dy] = dirs.find(([dx, dy]) => g.map[p.y + dy] && g.map[p.y + dy][p.x + dx] === 1);
        for (let y = p.y - 3; y <= p.y + 3; y++) for (let x = p.x - 3; x <= p.x + 3; x++) if (g.fog[y] && g.fog[y][x] !== undefined) g.fog[y][x] = 2;
        return { x: p.x + dx, y: p.y + dy };
    };
    window.__dummy = (at) => {
        const e = { x: at.x, y: at.y, visualX: at.x, visualY: at.y, name: 'Dummy', hp: 100000, maxHp: 100, atk: 1, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 100000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 };
        g.enemies.push(e); return e;
    };
    window.__mid = (fn) => { const o = Math.random; Math.random = () => 0.5; try { return fn(); } finally { Math.random = o; } };
});

// Holy Strike = ATK × 1.4 (was ATK + 6)
const holy = await page.evaluate(() => {
    const g = window.game; const e = window.__dummy(window.__setup('paladin'));
    window.__mid(() => g.useSkill());
    return { lost: 100000 - e.hp, want: Math.round(g.getPlayerAttack() * 1.4) };
});
check('Holy Strike = ATK × 1.4', holy.lost === holy.want, JSON.stringify(holy));

// Lay on Hands heals 30% of max HP
const lay = await page.evaluate(() => {
    const g = window.game; window.__setup('paladin'); const p = g.player; p.hp = 1;
    window.__mid(() => g.useSkill2());
    return { healed: p.hp - 1, want: Math.round(p.maxHp * 0.30) };
});
check('Lay on Hands heals 30% max HP', lay.healed === lay.want, JSON.stringify(lay));

// Battle Cry raises ATK by 25%
const cry = await page.evaluate(() => {
    const g = window.game; window.__setup('warrior'); const before = g.getPlayerAttack();
    g.useSkill2(); return { before, after: g.getPlayerAttack() };
});
check('Battle Cry +25% ATK', cry.after === Math.round(cry.before * 1.25), JSON.stringify(cry));

// Poison Blade = ATK × 1.3 (was ATK + 5)
const blade = await page.evaluate(() => {
    const g = window.game; const e = window.__dummy(window.__setup('rogue'));
    window.__mid(() => g.useSkill2());
    return { lost: 100000 - e.hp, want: Math.round(g.getPlayerAttack() * 1.3) };
});
check('Poison Blade = ATK × 1.3 (+5 poison tick)', blade.lost === blade.want || blade.lost === blade.want + 5, JSON.stringify(blade));

// Snare Trap stores ATK × 1.4 (was ATK + 8)
const snare = await page.evaluate(() => {
    const g = window.game; window.__setup('ranger'); g.playerTraps = [];
    g.useSkill2(); return { dmg: g.playerTraps[0] && g.playerTraps[0].dmg, want: Math.round(g.getPlayerAttack() * 1.4) };
});
check('Snare Trap = ATK × 1.4', snare.dmg === snare.want, JSON.stringify(snare));

// Raised skeleton ATK = 6 + 40% of the Necromancer's ATK
const skel = await page.evaluate(() => {
    const g = window.game; window.__setup('necromancer');
    g.useSkill(); // real Math.random: the spawn search needs an off-centre tile
    const s = g.allies.find(a => a.name === 'Raised Skeleton');
    return { atk: s && s.atk, want: Math.round(6 + 0.4 * g.getPlayerAttack()) };
});
check('Skeleton ATK = 6 + 40% ATK', skel.atk === skel.want, JSON.stringify(skel));

// Fireball = ATK × 2 (full ATK) — resolves when the projectile lands
const fire = await page.evaluate(async () => {
    const g = window.game; const at = window.__setup('mage'); const e = window.__dummy(at);
    const o = Math.random; Math.random = () => 0.5;
    try {
        g.useSkill();
        const pr = g.particles.find(p => p.type === 'projectile' && p.cb); if (pr) pr.cb();
    } finally { Math.random = o; }
    return { lost: 100000 - e.hp, want: Math.round(g.getPlayerAttack() * 2) };
});
check('Fireball = full ATK × 2', fire.lost === fire.want, JSON.stringify(fire));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
