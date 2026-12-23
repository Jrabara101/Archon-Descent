// Stage 0 terrain reactions: fire spreads along webs, explosions break crates and secret walls.
// Usage: node tests/terrainReactions.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(() => {
    const g = window.game;
    // Open 16x12 room at x 2..17, y 2..13, fully visible; player parked far away at (17,13).
    window.__room = () => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 7; g.enemies = []; g.allies = []; g.relics = []; g.talents = [];
        g.chests = []; g.shrines = []; g.destructibles = []; g.itemsOnGround = []; g.secretWalls = [];
        g.trapStates = {}; g.currents = {}; g.zones = []; g.playerTraps = []; g.captives = []; g.pendingIgnites = [];
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = (x >= 2 && x <= 17 && y >= 2 && y <= 13) ? 1 : 0; g.fog[y][x] = 2; }
        g.player.x = g.player.visualX = 17; g.player.y = g.player.visualY = 13;
        g.player.hp = g.player.maxHp = 100000; g.player.statuses = [];
        g.updateFOV = () => {};
    };
    window.__foe = (x, y, extra = {}) => {
        const e = { x, y, visualX: x, visualY: y, name: 'Goblin', hp: 500, maxHp: 500, atk: 1, def: 0, xpReward: 1,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: false, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 500, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0, ...extra };
        g.enemies.push(e); return e;
    };
    window.__barrel = (x, y) => { g.map[y][x] = 4; g.destructibles.push({ x, y, type: 'barrel' }); };
});

// 1. An explosion ignites an adjacent web.
const r1 = await page.evaluate(() => {
    const g = window.game; window.__room();
    window.__barrel(5, 5); g.map[5][6] = 8;
    g.destructibles = g.destructibles.filter(d => !(d.x === 5 && d.y === 5)); g.map[5][5] = 1;
    g.explodeBarrel(5, 5);
    return { tile: g.map[5][6], wildfire: g.zones.some(z => z.wildfire && z.x === 6 && z.y === 5) };
});
check('explosion ignites an adjacent web', r1.tile === 1 && r1.wildfire, JSON.stringify(r1));

// 2. Fire spreads one ring per turn through a 6x6 web block and stops.
const r2 = await page.evaluate(() => {
    const g = window.game; window.__room();
    for (let y = 4; y < 10; y++) for (let x = 4; x < 10; x++) g.map[y][x] = 8;
    const lit = g.igniteTile(4, 4, 'test');
    const ringsLeft = [];
    let ticks = 0;
    const webs = () => { let n = 0; for (let y = 4; y < 10; y++) for (let x = 4; x < 10; x++) if (g.map[y][x] === 8) n++; return n; };
    ringsLeft.push(webs());
    while (ticks < 12 && (webs() > 0 || (g.pendingIgnites || []).length > 0)) { g.tickFieldEffects(); ticks++; ringsLeft.push(webs()); }
    return { lit, ticks, websLeft: webs(), pending: (g.pendingIgnites || []).length, ringsLeft };
});
check('fire spreads through the whole web block and stops', r2.lit === true && r2.websLeft === 0 && r2.pending === 0 && r2.ticks <= 12, JSON.stringify(r2));
check('fire spreads one ring per turn', r2.ringsLeft[0] === 35 && r2.ringsLeft[1] === 35 && r2.ringsLeft[2] === 32 && r2.ringsLeft[3] === 27, JSON.stringify(r2.ringsLeft));

// 3. Wildfire burns the player; skill-made burning floor does not.
const r3 = await page.evaluate(() => {
    const g = window.game; window.__room();
    g.player.x = 8; g.player.y = 8;
    g.zones.push({ x: 8, y: 8, r: 0, turns: 3, dmg: 0, burnFloor: true, source: 'Fire Skill' });
    g.tickFieldEffects();
    const skillBurn = g.hasStatus(g.player, 'burn');
    window.__room(); g.player.x = 8; g.player.y = 8;
    g.zones.push({ x: 8, y: 8, r: 0, turns: 3, dmg: 0, burnFloor: true, wildfire: true, source: 'wildfire' });
    g.tickFieldEffects();
    return { skillBurn, wildBurn: g.hasStatus(g.player, 'burn') };
});
check('wildfire burns the player', r3.wildBurn, JSON.stringify(r3));
check('skill-made burning floor still spares the player', !r3.skillBurn, JSON.stringify(r3));

// 4. Explosions break crates and open secret walls.
const r4 = await page.evaluate(() => {
    const g = window.game; window.__room();
    g.map[6][7] = 4; g.destructibles.push({ x: 7, y: 6, type: 'crate' });
    g.map[6][5] = 9; g.secretWalls.push({ x: 5, y: 6 });
    const itemsBefore = g.itemsOnGround.length;
    g.explodeBarrel(6, 6);
    return { crate: g.map[6][7], secret: g.map[6][5], crates: g.destructibles.length, secrets: g.secretWalls.length, drops: g.itemsOnGround.length - itemsBefore };
});
check('explosion breaks crates', r4.crate === 1 && r4.crates === 0, JSON.stringify(r4));
check('explosion opens secret walls with their loot', r4.secret === 1 && r4.secrets === 0 && r4.drops >= 1, JSON.stringify(r4));

// 5. Explosions hurt a companion in range.
const r5 = await page.evaluate(() => {
    const g = window.game; window.__room();
    const c = g.makeCompanion('wolf', 5); c.x = c.visualX = 7; c.y = c.visualY = 6; g.allies.push(c);
    const before = c.hp;
    const r = Math.random; Math.random = () => 0.99;
    try { g.explodeBarrel(6, 6); } finally { Math.random = r; }
    return { before, hp: c.hp };
});
check('explosion hurts a companion in range', r5.hp < r5.before, JSON.stringify(r5));

// 6. A burning enemy standing on a web sets it alight.
const r6 = await page.evaluate(() => {
    const g = window.game; window.__room();
    g.map[8][8] = 8;
    const e = window.__foe(8, 8);
    g.applyStatus(e, 'burn', 3);
    g.tickFieldEffects();
    return { tile: g.map[8][8], wildfire: g.zones.some(z => z.wildfire && z.x === 8 && z.y === 8) };
});
check('a burning enemy on a web ignites it', r6.tile === 1 && r6.wildfire, JSON.stringify(r6));

// 7. Queued fire never leaks to the next floor.
const r7 = await page.evaluate(() => {
    const g = window.game; window.__room();
    g.pendingIgnites = [{ x: 3, y: 3 }];
    g.level = 2; g.generateLevel();
    return { pending: (g.pendingIgnites || []).length };
});
check('queued fire is cleared on a new floor', r7.pending === 0, JSON.stringify(r7));

// 8. A fire skill's burning floor on a web lights it.
const r8 = await page.evaluate(() => {
    const g = window.game; window.__room();
    g.map[9][9] = 8;
    g.addBurningFloor(9, 9, 3, 'Fire Skill');
    return { tile: g.map[9][9], queued: (g.pendingIgnites || []).length };
});
check('a burning floor on a web lights it', r8.tile === 1 && r8.queued === 8, JSON.stringify(r8));

// 9. A blast's fire waits a turn before spreading past the web it lit.
const r9 = await page.evaluate(() => {
    const g = window.game; window.__room();
    g.map[5][6] = 8; g.map[5][7] = 8; g.map[5][8] = 8;
    g.explodeBarrel(5, 5);
    const lit = [g.map[5][6], g.map[5][7], g.map[5][8]];
    g.tickFieldEffects();
    const turn1 = [g.map[5][6], g.map[5][7], g.map[5][8]];
    g.tickFieldEffects();
    const turn2 = [g.map[5][6], g.map[5][7], g.map[5][8]];
    return { lit, turn1, turn2 };
});
check('fire waits a turn before spreading on from the web it lit', JSON.stringify(r9.lit) === '[1,8,8]' && JSON.stringify(r9.turn1) === '[1,8,8]' && JSON.stringify(r9.turn2) === '[1,1,8]', JSON.stringify(r9));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
