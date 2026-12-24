// Stage 2 Task 1: engine hooks for floors batch 2 — unaware turns, death hook, sleeping double damage,
// wading (extra turn), the shared party fall, once-per-biome floors, no Black Market, chip pulse, floorLog save.
// Usage: node tests/floorHooks.mjs [url]   (default http://localhost:5175/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5175/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(() => {
    const g = window.game;
    const H = window.__hook = { unaware: 0, deaths: 0, wade: null, pulse: false };
    const fixture = {
        id: 'hooktest', name: 'Hook Test', icon: '🧪', rule: 'Test floor.', counter: 'None.', minDepth: 2, weight: 0,
        oncePerBiome: true, noBlackMarket: true, fallDamage: 0.2,
        generate(gg) {
            for (let y = 20; y < 35; y++) for (let x = 20; x < 35; x++) gg.map[y][x] = 1;
            gg.player.x = gg.player.visualX = 27; gg.player.y = gg.player.visualY = 27;
            gg.stairs = { x: 33, y: 33 }; gg.map[33][33] = 3;
        },
        unawareTurn(gg, e) { if (e.hookCount) { H.unaware++; return true; } return false; },
        onEnemyDeath(gg, e) { H.deaths++; },
        stepCost(gg, actor, x, y) { return H.wade && H.wade.x === x && H.wade.y === y ? 1 : 0; },
        hudPulse() { return H.pulse; },
        hud() { return 'Hooks'; },
    };
    const reg = g.floorRegistry();
    if (!reg.some(f => f.id === 'hooktest')) reg.push(fixture);
    window.__hookFloor = (level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'hooktest'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
        g.enemies = []; g.allies = g.allies.filter(a => a.type !== 'pet');
    };
    window.__foe = (x, y, extra = {}) => { g.spawnEnemy(x, y); const e = g.enemies[g.enemies.length - 1]; Object.assign(e, { elite: false, affixes: [], wardCharge: 0 }, extra); return e; };
});

// 1. unawareTurn: once per turn for an unaware foe, never for an aware one
const ut = await page.evaluate(() => {
    const g = window.game, H = window.__hook; window.__hookFloor();
    window.__foe(22, 22, { aware: false, hookCount: true });
    window.__foe(32, 22, { aware: true, hookCount: true });
    H.unaware = 0;
    for (let i = 0; i < 3; i++) g.postTurnSystems();
    return H.unaware;
});
check('unawareTurn runs once per turn for each unaware foe only', ut === 3, String(ut));

// 2. onEnemyDeath fires once
const death = await page.evaluate(() => {
    const g = window.game, H = window.__hook; window.__hookFloor();
    const e = window.__foe(22, 22); H.deaths = 0;
    e.hp = 0; g.checkEnemyDeaths(); g.checkEnemyDeaths();
    return H.deaths;
});
check('onEnemyDeath fires once per kill', death === 1, String(death));

// 3. Sleeping foes take double damage from the first hit only
const sleep = await page.evaluate(() => {
    const g = window.game; window.__hookFloor();
    const a = window.__foe(22, 22, { def: 0, ai: 'melee', aware: false, asleep: true });
    const b = window.__foe(24, 22, { def: 0, ai: 'melee', aware: false }); // not tanks: a tank would shield its neighbour
    const r = [];
    for (let i = 0; i < 40; i++) { a.asleep = true; a.aware = false; r.push([g.applyDamageToEnemy(a, 100), g.applyDamageToEnemy(b, 100)]); }
    const first = r.map(x => x[0]), plain = r.map(x => x[1]);
    a.asleep = true; a.aware = false; g.applyDamageToEnemy(a, 100);
    const after = { asleep: a.asleep, aware: a.aware };
    const second = g.applyDamageToEnemy(a, 100);
    // a ward swallows the hit and keeps the foe asleep
    const w = window.__foe(26, 22, { def: 0, aware: false, asleep: true, wardCharge: 1 });
    const warded = g.applyDamageToEnemy(w, 100);
    return { minFirst: Math.min(...first), maxPlain: Math.max(...plain), after, second, warded, wAsleep: w.asleep };
});
check('a sleeping foe takes double damage', sleep.minFirst > sleep.maxPlain * 1.5, JSON.stringify(sleep));
check('the hit wakes it, and the next hit is normal', sleep.after.asleep === false && sleep.after.aware === true && sleep.second <= sleep.maxPlain, JSON.stringify(sleep));
check('a ward swallows the hit and the foe stays asleep', sleep.warded === 0 && sleep.wAsleep === true, JSON.stringify(sleep));

// 4. Wading: stepping onto a stepCost tile costs a catch-up enemy turn; enemies entering one lose an action
const wade = await page.evaluate(() => {
    const g = window.game, H = window.__hook; window.__hookFloor();
    window.__foe(22, 22, { aware: false, hookCount: true });
    H.wade = { x: g.player.x + 1, y: g.player.y };
    H.unaware = 0;
    const t0 = g.player.turnNo || 0;
    g.processAction(g.player.x + 1, g.player.y);
    const out = { turns: (g.player.turnNo || 0) - t0, unaware: H.unaware };
    H.unaware = 0; H.wade = { x: 30, y: 30 };
    g.processAction(g.player.x + 1, g.player.y); // plain step
    out.plain = H.unaware;
    const e = window.__foe(29, 30, { aware: true }); e.diagDebt = 0; e.x = 30; e.y = 30; g.enterTile(e);
    out.debt = e.diagDebt;
    H.wade = null;
    return out;
});
check('wading costs the hero an extra enemy turn', wade.turns === 1 && wade.unaware === 2 && wade.plain === 1, JSON.stringify(wade));
check('a foe entering flood loses its next action', wade.debt >= 10, JSON.stringify(wade));

// 5. dropPartyToNextFloor: one level, once; the fall costs 20% max HP
const drop = await page.evaluate(async () => {
    const g = window.game; window.__hookFloor(7);
    g.player.maxHp = 1000; g.player.hp = 1000;
    const lvl = g.level;
    const a = g.dropPartyToNextFloor('test fall');
    const hp = g.player.hp;
    const b = g.dropPartyToNextFloor('test fall');
    for (let i = 0; i < 100 && g.transition; i++) await new Promise(r => setTimeout(r, 50));
    g.ui.closeAllModals();
    return { a, b, hp, from: lvl, to: g.level, falling: !!g.chasmFalling };
});
check('the party fall happens once and goes down one floor', drop.a === true && drop.b === false && drop.to === drop.from + 1 && !drop.falling, JSON.stringify(drop));
check('the fall costs 20% max HP', drop.hp === 800, JSON.stringify(drop));

// 6. Once per biome; no Black Market; chip pulse; floorLog survives save
const misc = await page.evaluate(() => {
    const g = window.game, H = window.__hook; window.__hookFloor(7);
    const out = { log: JSON.stringify(g.floorLog), b8: g.blockedFloors(8), b11: g.blockedFloors(11) };
    let bm = false; for (let i = 0; i < 20; i++) bm = bm || g.maybeSpawnBlackMarket({ isCamp: true });
    out.bm = bm;
    const data = g.serializeRun();
    out.saved = JSON.stringify(data.floorLog);
    return out;
});
check('floorLog records the floor and its biome', /hooktest/.test(misc.log) && /forges/.test(misc.log), misc.log);
check('a once-per-biome floor is blocked for the rest of that biome only', misc.b8.includes('hooktest') && !misc.b11.includes('hooktest'), JSON.stringify(misc));
check('no Black Market on a noBlackMarket floor', misc.bm === false, JSON.stringify(misc));
check('floorLog is saved', misc.saved === misc.log, JSON.stringify(misc));

const pulse = await page.evaluate(async () => {
    const g = window.game, H = window.__hook; H.pulse = true; g.emitHud();
    await new Promise(r => setTimeout(r, 300));
    const el = document.querySelector('.topbar__floor');
    const on = !!(el && el.classList.contains('topbar__floor--pulse'));
    H.pulse = false; g.emitHud();
    await new Promise(r => setTimeout(r, 300));
    const el2 = document.querySelector('.topbar__floor');
    return { on, off: !!(el2 && !el2.classList.contains('topbar__floor--pulse')) };
});
check('the floor chip pulses while hudPulse is true', pulse.on && pulse.off, JSON.stringify(pulse));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
