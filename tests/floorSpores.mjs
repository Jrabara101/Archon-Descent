// Stage 1 Task 5: Spore Garden — Puffcaps, Thornvines, Bloodblooms, fire along plants.
// Usage: node tests/floorSpores.mjs [url]   (default http://localhost:5174/)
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
    window.__reach = (sx, sy, blockedTiles) => {
        const seen = new Set([sx + ',' + sy]); const q = [[sx, sy]];
        while (q.length) {
            const [x, y] = q.pop();
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
                if (seen.has(k) || !g.map[ny] || g.map[ny][nx] === undefined) continue;
                if (blockedTiles.includes(g.map[ny][nx])) continue;
                seen.add(k); q.push([nx, ny]);
            }
        }
        return seen;
    };
    window.__garden = (level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'spores'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
    };
    // Open 16x12 room, Spore Garden active, no generated plants.
    window.__room = () => {
        window.__garden();
        g.enemies = []; g.allies = []; g.itemsOnGround = []; g.destructibles = []; g.chests = []; g.shrines = []; g.zones = []; g.pendingIgnites = [];
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = (x >= 2 && x <= 17 && y >= 2 && y <= 13) ? 1 : 0; g.fog[y][x] = 2; }
        g.player.x = g.player.visualX = 17; g.player.y = g.player.visualY = 13;
        g.player.hp = g.player.maxHp = 100000; g.player.statuses = [];
        g.updateFOV = () => {};
    };
    window.__plant = (x, y, type) => { const hp = type === 'thornvine' ? 2 : 1; g.map[y][x] = 4; const d = { x, y, type, hp, flammable: true }; g.destructibles.push(d); return d; };
    window.__foe = (x, y, extra = {}) => {
        const e = { x, y, visualX: x, visualY: y, name: 'Goblin', hp: 500, maxHp: 500, atk: 1, def: 0, xpReward: 1,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: false, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 500, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0, ...extra };
        g.enemies.push(e); return e;
    };
});

// 1. Generation: 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    for (let i = 0; i < 50; i++) {
        window.__garden(i % 2 ? 3 : 7);
        const issue = [];
        if (g.floorType !== 'spores') issue.push('type ' + g.floorType);
        const count = t => g.destructibles.filter(d => d.type === t).length;
        if (count('puffcap') < 8 || count('puffcap') > 14) issue.push('puffcaps ' + count('puffcap'));
        if (count('thornvine') < 6) issue.push('thornvines ' + count('thornvine'));
        if (count('bloodbloom') !== 3) issue.push('bloodblooms ' + count('bloodbloom'));
        const walls = [0, 4, 6, 9, 10, 11];
        if (!window.__reach(g.player.x, g.player.y, walls).has(g.stairs.x + ',' + g.stairs.y)) issue.push('plants seal the stairs');
        if (g.destructibles.some(d => ['puffcap', 'thornvine', 'bloodbloom'].includes(d.type) && g.map[d.y][d.x] !== 4)) issue.push('plant not on tile 4');
        if (g.destructibles.some(d => d.type === 'puffcap' && Math.max(Math.abs(d.x - g.player.x), Math.abs(d.y - g.player.y)) <= 2)) issue.push('puffcap at the start');
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 gardens: plant counts, stairs reachable with every plant as a wall', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. Stepping beside a Puffcap bursts it into a 3x3 poison cloud
const puff = await page.evaluate(() => {
    const g = window.game; window.__room();
    window.__plant(8, 8, 'puffcap');
    const e = window.__foe(9, 9);
    const foe2 = window.__foe(7, 7);
    g.player.x = 7; g.player.y = 9;
    g.enterTile(g.player); // the hero steps next to it
    const burst = !g.destructibles.some(d => d.type === 'puffcap') && g.map[8][8] === 1;
    const cloudRef = g.zones.find(z => z.poisonCloud); const cloud = cloudRef && { ...cloudRef };
    g.postTurnSystems();
    const poisoned = x => x.statuses.some(s => s.type === 'poison');
    return { burst, cloud: cloud && { x: cloud.x, y: cloud.y, r: cloud.r, turns: cloud.turns }, e: poisoned(e), foe2: poisoned(foe2), hero: poisoned(g.player) };
});
check('stepping beside a Puffcap bursts it', puff.burst, JSON.stringify(puff));
check('the burst leaves a 3x3 cloud for 3 turns', puff.cloud && puff.cloud.x === 8 && puff.cloud.y === 8 && puff.cloud.r === 1 && puff.cloud.turns === 3, JSON.stringify(puff));
check('the cloud poisons foes and the hero inside it', puff.e && puff.foe2 && puff.hero, JSON.stringify(puff));

// 3. An enemy stepping beside a Puffcap bursts it too (luring works)
const lure = await page.evaluate(() => {
    const g = window.game; window.__room();
    window.__plant(8, 8, 'puffcap');
    const e = window.__foe(9, 8);
    g.enterTile(e);
    return !g.destructibles.some(d => d.type === 'puffcap');
});
check('an enemy stepping beside a Puffcap bursts it', lure);

// 4. Thornvine needs exactly two hits
const thorn = await page.evaluate(() => {
    const g = window.game; window.__room();
    window.__plant(16, 13, 'thornvine');
    g.player.x = 17; g.player.y = 13;
    g.processAction(16, 13); const after1 = g.map[13][16];
    g.processAction(16, 13); const after2 = g.map[13][16];
    return { after1, after2, gone: !g.destructibles.some(d => d.type === 'thornvine') };
});
check('a Thornvine survives the first hit', thorn.after1 === 4, JSON.stringify(thorn));
check('a Thornvine is cut by the second hit', thorn.after2 === 1 && thorn.gone, JSON.stringify(thorn));

// 5. Bloodbloom heals 20% and the chip counts down
const bloom = await page.evaluate(() => {
    const g = window.game; window.__room();
    window.__plant(16, 13, 'bloodbloom'); window.__plant(3, 3, 'bloodbloom');
    g.player.maxHp = 1000; g.player.hp = 100;
    const chip0 = g.currentFloor().hud(g);
    g.player.x = 17; g.player.y = 13;
    g.processAction(16, 13);
    return { hp: g.player.hp, chip0, chip1: g.currentFloor().hud(g) };
});
check('picking a Bloodbloom heals 20% max HP', bloom.hp === 300, JSON.stringify(bloom));
check('the chip counts Bloodblooms left', bloom.chip0 === 'Bloodblooms 2' && bloom.chip1 === 'Bloodblooms 1', JSON.stringify(bloom));

// 6. Fire burns a whole Thornvine clump over successive turns
const fire = await page.evaluate(() => {
    const g = window.game; window.__room();
    for (let x = 4; x <= 9; x++) window.__plant(x, 6, 'thornvine');
    g.igniteTile(4, 6, 'a test flame');
    const left = [];
    for (let t = 0; t < 8; t++) { g.postTurnSystems(); left.push(g.destructibles.filter(d => d.type === 'thornvine').length); }
    return { left, tiles: [4, 5, 6, 7, 8, 9].map(x => g.map[6][x]) };
});
check('fire spreads along a Thornvine clump and clears it', fire.left[fire.left.length - 1] === 0 && fire.tiles.every(t => t === 1), JSON.stringify(fire));
check('the clump burns one tile further each turn', fire.left[0] === 5 && fire.left[1] === 4 && fire.left[2] === 3, JSON.stringify(fire));

// 7. A barrel blast sets plants alight
const blast = await page.evaluate(() => {
    const g = window.game; window.__room();
    g.map[6][6] = 4; g.destructibles.push({ x: 6, y: 6, type: 'barrel' });
    window.__plant(7, 6, 'thornvine');
    g.explodeBarrel(6, 6);
    return { thorn: g.destructibles.some(d => d.type === 'thornvine'), fireZone: g.zones.some(z => z.wildfire && z.x === 7 && z.y === 6) };
});
check('a barrel blast burns an adjacent Thornvine', !blast.thorn && blast.fireZone, JSON.stringify(blast));

// 8. Enemies route around Puffcaps when another way exists
const route = await page.evaluate(() => {
    const g = window.game; window.__room();
    window.__plant(10, 8, 'puffcap');
    const e = window.__foe(4, 8);
    const cost = g.hazardPathCost(e);
    const angry = window.__foe(4, 9, { enraged: true });
    const costAngry = g.hazardPathCost(angry);
    return { near: cost(9, 8), far: cost(5, 5), angry: costAngry(9, 8), hero: g.hazardPathCost(g.player)(9, 8) };
});
check('foes pay extra to pass next to a Puffcap', route.near >= 3 && route.far === 0, JSON.stringify(route));
check('enraged foes and the hero ignore that cost', route.angry === 0 && route.hero === 0, JSON.stringify(route));

// 9. Tile inspect names the plants
const info = await page.evaluate(() => {
    const g = window.game; window.__room();
    window.__plant(5, 5, 'puffcap'); window.__plant(6, 5, 'thornvine'); window.__plant(7, 5, 'bloodbloom');
    return [g.tileInfoAt(5, 5), g.tileInfoAt(6, 5), g.tileInfoAt(7, 5)].map(i => i && i.name);
});
check('inspect names Puffcap, Thornvine and Bloodbloom', JSON.stringify(info) === JSON.stringify(['Puffcap', 'Thornvine', 'Bloodbloom']), JSON.stringify(info));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
