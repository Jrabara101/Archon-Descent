// Phase 3 Tasks 6-7: the 12 new actives (spec 5.7), Searching and Cursed (spec 5.12). Dev server :5173.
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
    g.settings.showHowToPlay = false;
    // Open lit 15x15 floor, no passive, the given active in slot 0 (key 1)
    window.__setup = (cls, active, tier = 1) => {
        g.meta.skills[active] = Math.max(1, g.meta.skills[active] || 0);
        g.meta.lastLoadout = { [cls]: { passive: null, actives: [active] } };
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.setStartingLevel(8);
        g.enemies = []; g.allies = []; g.talents = []; g.relics = []; g.momentumReady = false; g.telegraphs = [];
        g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = []; g.destructibles = []; g.activeMutators = [];
        g.playerTraps = []; g.smokeClouds = []; g.zones = [];
        g.loadout.passive = null; g.loadout.tiers[active] = tier; g.refreshSkillCooldowns();
        const p = g.player;
        p.x = Math.min(Math.max(p.x, 9), g.mapWidth - 10); p.y = Math.min(Math.max(p.y, 9), g.mapHeight - 10);
        p.visualX = p.x; p.visualY = p.y; p.path = []; p.mp = p.maxMp; p.hp = p.maxHp; p.statuses = [];
        p.skillCooldown = 0; p.skillCooldown2 = 0; p.skillCooldown3 = 0; p.ultimateCooldown = 0;
        for (let y = p.y - 7; y <= p.y + 7; y++) for (let x = p.x - 7; x <= p.x + 7; x++) { g.map[y][x] = 1; g.fog[y][x] = 2; }
        if (g.stairs) { g.stairs.x = -5; g.stairs.y = -5; }
        return p;
    };
    window.__dummy = (dx, dy, extra = {}) => {
        const p = g.player, x = p.x + dx, y = p.y + dy;
        const e = Object.assign({ x, y, visualX: x, visualY: y, name: 'Dummy', hp: 100000, maxHp: 100, atk: 1, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 100000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 }, extra);
        g.enemies.push(e); return e;
    };
    window.__mid = (fn) => { const o = Math.random; Math.random = () => 0.5; try { return fn(); } finally { Math.random = o; } };
    window.__lost = e => 100000 - e.hp;
    window.__hit = mult => Math.round(g.getPlayerAttack() * mult);
});

// ---------- Warrior ----------
let r = await run(() => {
    const g = window.game; window.__setup('warrior', 'whirlwind');
    const ring = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => window.__dummy(dx, dy, { atk: 0 }));
    const far = window.__dummy(2, 0, { atk: 0 });
    const want = window.__hit(1.2); window.__mid(() => g.useSkill());
    return { lost: ring.map(window.__lost), far: window.__lost(far), want, mp: g.player.maxMp - g.player.mp };
});
check('Whirlwind: ATK×1.2 to all 8 adjacent tiles, 15 MP', r.lost.every(v => v === r.want) && r.far === 0 && r.mp === 15, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('warrior', 'charge'); const start = { x: p.x, y: p.y };
    const e = window.__dummy(3, 0, { atk: 0, statuses: [{ type: 'stun', turns: 5 }] }); const want = window.__hit(1.5); // stunned: stays where it was pushed
    window.__mid(() => g.useSkill());
    return { at: [p.x - start.x, p.y - start.y], lost: window.__lost(e), want, pushed: e.x - start.x };
});
check('Charge: dash beside the enemy, ATK×1.5, push it back', r.at[0] === 2 && r.at[1] === 0 && r.lost === r.want && r.pushed === 4, JSON.stringify(r));

// ---------- Mage ----------
r = await run(() => {
    const g = window.game; window.__setup('mage', 'chain_lightning');
    const a = window.__dummy(2, 0, { atk: 0 }), b = window.__dummy(4, 0, { atk: 0 }), c = window.__dummy(5, 2, { atk: 0 }), d = window.__dummy(-6, -6, { atk: 0 });
    window.__mid(() => g.useSkill());
    return { lost: [a, b, c, d].map(window.__lost), want: [window.__hit(1.3), window.__hit(0.8), window.__hit(0.8), 0] };
});
check('Chain Lightning: ×1.3 then 2 jumps at ×0.8 within 3 tiles', JSON.stringify(r.lost) === JSON.stringify(r.want), JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('mage', 'blink'); const start = { x: p.x, y: p.y };
    window.__dummy(1, 0, { atk: 0 }); window.__mid(() => g.useSkill());
    return [p.x - start.x, p.y - start.y];
});
check('Blink: teleport 3 tiles directly away from the nearest enemy', JSON.stringify(r) === JSON.stringify([-3, 0]), JSON.stringify(r));

// ---------- Rogue ----------
r = await run(() => {
    const g = window.game; window.__setup('rogue', 'fan_of_knives');
    const a = window.__dummy(2, 2, { atk: 0 }), b = window.__dummy(-1, 0, { atk: 0 }), far = window.__dummy(3, 0, { atk: 0 });
    const want = window.__hit(0.8); window.__mid(() => g.useSkill());
    return { a: window.__lost(a), b: window.__lost(b), far: window.__lost(far), want, poisoned: g.hasStatus(a, 'poison') && g.hasStatus(b, 'poison') };
});
check('Fan of Knives: ×0.8 within 2 tiles plus poison', r.a >= r.want && r.b >= r.want && r.far === 0 && r.poisoned, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('rogue', 'smoke_bomb');
    const a = window.__dummy(1, 0, { atk: 0 }), b = window.__dummy(0, 3, { atk: 0 }), far = window.__dummy(5, 0, { atk: 0 });
    window.__mid(() => g.useSkill());
    const states = [a, b, far].map(e => ({ aware: e.aware, search: !!e.search }));
    const h = a.hp; window.__mid(() => g.combatRound(g.enemies.indexOf(a)));
    return { states, sneak: h - a.hp, want: window.__hit(3), clearedOnHit: !a.search && a.aware };
});
check('Smoke Bomb: enemies within 3 lose you and start searching', r.states[0].aware === false && r.states[0].search && r.states[1].search && r.states[2].aware === true && !r.states[2].search, JSON.stringify(r));
check('Smoke Bomb: the next hit is a sneak attack (×3) and ends the search', r.sneak === r.want && r.clearedOnHit, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('rogue', 'smoke_bomb');
    // A searcher whose remembered tile is walled in: it can never get there
    const e = window.__dummy(-6, -6, { atk: 0, aware: false });
    const tx = p.x - 6, ty = p.y + 6;
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) g.map[y][x] = 0;
    g.map[ty][tx] = 1;
    e.search = { x: tx, y: ty, wait: 2 };
    g.player.x += 6; g.player.y -= 6; g.player.visualX = g.player.x; g.player.visualY = g.player.y; // far away, out of detection
    const seen = [];
    for (let i = 0; i < 3; i++) { g.processEnemyAI(); seen.push(e.search ? e.search.wait : 0); }
    return { seen, aware: e.aware };
});
check('a searcher that cannot reach its tile gives up after 2 turns', r.seen[1] === 0 && r.seen[2] === 0 && r.aware === false, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
