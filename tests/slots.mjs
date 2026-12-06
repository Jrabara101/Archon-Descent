// Phase 3 Task 3: skill registry, slot dispatcher, Skill 3 on key 6, cooldowns and tiers. Dev server :5173.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);

await run(() => {
    const g = window.game;
    // Start a run with the given loadout picks and tiers, at the given level, with a free tile beside the hero
    window.__setup = (cls, { level = 15, actives = null, tiers = {} } = {}) => {
        if (actives) {
            actives.forEach(id => { g.meta.skills[id] = Math.max(1, g.meta.skills[id] || 0); });
            g.meta.lastLoadout = { [cls]: { passive: null, actives } };
        } else g.meta.lastLoadout = {};
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        Object.assign(g.loadout.tiers, tiers);
        g.setStartingLevel(level); g.level = 7; g.enemies = []; g.allies = []; g.talents = []; g.relics = [];
        g.refreshSkillCooldowns();
        const p = g.player; p.skillCooldown = 0; p.skillCooldown2 = 0; p.skillCooldown3 = 0; p.ultimateCooldown = 0; p.mp = p.maxMp;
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
    window.__countTurns = (fn) => {
        const o = g.postTurnSystems.bind(g); let n = 0;
        g.postTurnSystems = (...a) => { n++; return o(...a); };
        try { fn(); } finally { g.postTurnSystems = o; }
        return n;
    };
    window.__key = (key) => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
});

// (a) Skill 3 is locked below level 7, open at 7 with an owned third active
let r = await run(() => {
    const g = window.game;
    window.__setup('warrior', { level: 6, actives: ['shield_slam', 'battle_cry', 'whirlwind'] });
    const lockedAt6 = g.isSlotLocked(2);
    const turns6 = window.__countTurns(() => window.__key('6'));
    window.__setup('warrior', { level: 7, actives: ['shield_slam', 'battle_cry', 'whirlwind'] });
    return { has: typeof g.useSkill3 === 'function', lockedAt6, turns6, lockedAt7: g.isSlotLocked(2), skill: g.getSlotSkill(2), unlock: g.getSlotUnlockLevel(2), ult: g.getSlotUnlockLevel('ult') };
});
check('Skill 3 locked at Lv 6, key 6 spends no turn', r.has && r.lockedAt6 === true && r.turns6 === 0, JSON.stringify(r));
check('Skill 3 opens at Lv 7 with Whirlwind', r.lockedAt7 === false && r.skill === 'whirlwind' && r.unlock === 7 && r.ult === 10, JSON.stringify(r));

// (b) with the starter kit Skill 3 is empty and key 6 does nothing
r = await run(() => {
    const g = window.game; window.__setup('warrior', { level: 8 });
    return { skill: g.getSlotSkill(2), turns: window.__countTurns(() => window.__key('6')) };
});
check('empty Skill 3 spends no turn', r.skill === null && r.turns === 0, JSON.stringify(r));

// (c) cooldown follows the skill; Tier III and Battle Rhythm each cut 1; survives resume
r = await run(() => {
    const g = window.game; window.__setup('warrior');
    const base = g.player.maxSkillCooldown;
    window.__setup('warrior', { tiers: { shield_slam: 3 } });
    g.grantRelic('battle_rhythm');
    const both = g.player.maxSkillCooldown;
    g.saveAutosave(); g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    return { base, both, resumed: g.player.maxSkillCooldown };
});
check('Shield Slam cooldown 5, Tier III + Battle Rhythm = 3, kept on resume', r.base === 5 && r.both === 3 && r.resumed === 3, JSON.stringify(r));

// Using a skill sets its slot cooldown to max, then the turn ticks it once (as before)
r = await run(() => {
    const g = window.game; const at = window.__setup('warrior'); window.__dummy(at);
    const turns = window.__countTurns(() => window.__mid(() => g.useSkill()));
    return { turns, cd: g.player.skillCooldown, max: g.player.maxSkillCooldown };
});
check('a fired skill spends one turn and leaves max-1 cooldown', r.turns === 1 && r.cd === r.max - 1, JSON.stringify(r));

// (d) Tier II raises power by 20%: Fireball = round(ATK × 2 × 1.2)
r = await run(() => new Promise(resolve => {
    const g = window.game; const at = window.__setup('mage', { tiers: { fireball: 2 } }); const e = window.__dummy(at);
    window.__mid(() => g.useSkill());
    const p = g.particles.find(q => q.type === 'projectile' && q.cb);
    window.__mid(() => { p.cb(); p.cb = null; });
    resolve({ lost: 100000 - e.hp, want: Math.round(g.getPlayerAttack() * 2 * 1.2) });
}));
check('Fireball Tier II = ATK × 2 × 1.2', r.lost === r.want, JSON.stringify(r));

// (e) not enough MP: refused, no MP spent, no turn
r = await run(() => {
    const g = window.game; const at = window.__setup('mage'); window.__dummy(at); g.player.mp = 10;
    const turns = window.__countTurns(() => g.useSkill());
    return { turns, mp: g.player.mp, cd: g.player.skillCooldown };
});
check('Fireball with 10 MP is refused', r.turns === 0 && r.mp === 10 && r.cd === 0, JSON.stringify(r));

// The ultimate stays locked below Lv 10 and fires at 10+
r = await run(() => {
    const g = window.game; window.__setup('warrior', { level: 9 });
    const t9 = window.__countTurns(() => g.useUltimate());
    window.__setup('warrior', { level: 10 });
    const t10 = window.__countTurns(() => g.useUltimate());
    return { t9, t10, cd: g.player.ultimateCooldown };
});
check('Ultimate locked at 9, fires at 10', r.t9 === 0 && r.t10 === 1 && r.cd === 19, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
