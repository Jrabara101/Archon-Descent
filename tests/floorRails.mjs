// Stage 2 Task 5: Old Mine Rails — rails, rolling ore carts, junction levers, ore veins.
// Usage: node tests/floorRails.mjs [url]   (default http://localhost:5175/)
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
    window.__rails = (level = 6) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'rails'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    window.__put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
    window.__park = () => { for (const c of g.allies) window.__put(c, -50, -50); };
    // A clean test yard on a real Rails floor: open floor x 5..50, y 8..50, nothing on it.
    window.__lab = () => {
        window.__rails();
        for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) g.map[y][x] = (x >= 5 && x <= 50 && y >= 8 && y <= 50) ? 1 : 0;
        g.enemies = []; g.destructibles = []; g.chests = []; g.shrines = []; g.itemsOnGround = []; g.captives = [];
        g.stairs = { x: 50, y: 50 }; g.map[50][50] = 3;
        g.floorState.junctions = {};
        window.__put(g.player, 6, 9); window.__park();
        g.updateFOV();
    };
    window.__rail = (x0, y0, x1, y1) => {
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) g.map[y][x] = 18;
    };
    window.__cart = (x, y) => { const d = { x, y, type: 'cart', under: 18 }; g.destructibles.push(d); g.map[y][x] = 4; return d; };
    window.__barrel = (x, y, under = 1) => { const d = { x, y, type: 'barrel', under }; g.destructibles.push(d); g.map[y][x] = 4; return d; };
    window.__foe = (x, y, extra = {}) => {
        g.spawnEnemy(x, y); const e = g.enemies[g.enemies.length - 1];
        Object.assign(e, { x, y, visualX: x, visualY: y, hp: 5000, maxHp: 5000, aware: true, codexKey: 'goblin_scout', nativeKey: 'goblin_scout' }, extra);
        return e;
    };
    window.__isRail = (x, y) => g.map[y][x] === 18 || g.destructibles.some(d => d.x === x && d.y === y && d.under === 18);
    window.__junc = (x, y, exitDir) => {
        const exits = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => window.__isRail(x + dx, y + dy));
        g.floorState.junctions[x + ',' + y] = { exits, exit: exits.findIndex(([dx, dy]) => dx === exitDir[0] && dy === exitDir[1]) };
    };
    window.__cartAt = (x, y) => g.destructibles.find(d => d.type === 'cart' && d.x === x && d.y === y);
    window.__logs = () => { const logs = []; const orig = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return orig(m, c); }; return { logs, done: () => { g.logMessage = orig; } }; };
});

// 1. Generation, 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    const levels = [3, 6, 7, 9, 11];
    for (let i = 0; i < 50; i++) {
        window.__rails(levels[i % 5]);
        const s = g.floorState, issue = [];
        if (g.floorType !== 'rails') issue.push('type ' + g.floorType);
        const carts = g.destructibles.filter(d => d.type === 'cart'), levers = g.destructibles.filter(d => d.type === 'lever'), veins = g.destructibles.filter(d => d.type === 'ore_vein');
        const junctions = Object.keys(s.junctions || {});
        if (!s.lines || s.lines < 3 || s.lines > 5) issue.push('lines ' + s.lines);
        if (junctions.length < 1 || !junctions.every(k => levers.some(l => l.junction === k))) issue.push('junctions ' + junctions.length + ' levers ' + levers.length);
        if (carts.length < 3 || carts.length > 5 || !carts.every(c => c.under === 18 && g.map[c.y][c.x] === 4)) issue.push('carts ' + carts.length);
        if (veins.length < 3 || veins.length > 6) issue.push('veins ' + veins.length);
        const reach = g.reachableTileSet(g.player.x, g.player.y);
        const near = p => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach.has((p.x + dx) + ',' + (p.y + dy)));
        if (!veins.every(near)) issue.push('vein not beside open ground');
        if (!reach.has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs unreachable');
        if (!levers.every(near)) issue.push('lever unreachable');
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 mines: 3-5 rail lines, every junction has a lever, 3-5 carts on rail, 3-6 ore veins, stairs and levers reachable', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. Pushing a cart
const push = await page.evaluate(() => {
    const g = window.game; const out = {};
    window.__lab(); window.__rail(12, 23, 36, 23); g.map[23][37] = 0;
    window.__cart(20, 23); window.__put(g.player, 19, 23); g.updateFOV();
    g.processAction(20, 23);
    out.rolled = { atEnd: !!window.__cartAt(36, 23), oldTile: g.map[23][20], endTile: g.map[23][36] };

    window.__lab(); window.__rail(12, 23, 36, 23);
    const c = window.__cart(20, 23); window.__put(g.player, 20, 22); g.updateFOV();
    const L = window.__logs();
    g.processAction(20, 23);
    L.done();
    out.side = { stayed: c.x === 20 && c.y === 23, log: L.logs.some(l => /won't roll that way/.test(l)) };

    window.__lab(); window.__rail(12, 23, 36, 23);
    const c2 = window.__cart(20, 23); window.__put(g.player, 19, 23); window.__barrel(21, 24);
    g.breakDestructibleAt(21, 24);
    out.blast = { stayed: c2.x === 20 && c2.y === 23 && g.destructibles.includes(c2) && g.map[23][20] === 4 };
    return out;
});
check('a bumped cart rolls to the end of its line, leaving rail behind', push.rolled.atEnd && push.rolled.oldTile === 18 && push.rolled.endTile === 4, JSON.stringify(push));
check('a side bump does nothing', push.side.stayed && push.side.log, JSON.stringify(push));
check('a barrel blast beside a cart leaves it be', push.blast.stayed, JSON.stringify(push));

// 3. Hits: foes shoved aside and hurt; a foe with no room stops the cart; companions hurt; barrels explode
const hits = await page.evaluate(() => {
    const g = window.game; const out = {};
    const roll = (c, dx, dy) => g.currentFloor().rollCart(g, c, dx, dy);
    window.__lab(); window.__rail(12, 23, 36, 23);
    let c = window.__cart(20, 23); const e = window.__foe(25, 23);
    roll(c, 1, 0);
    out.shove = { lost: 5000 - e.hp, want: g.terrainHazardDamage(14), side: e.x === 25 && (e.y === 22 || e.y === 24), cart: c.x };

    window.__lab(); window.__rail(12, 23, 36, 23);
    c = window.__cart(20, 23); const e2 = window.__foe(25, 23); g.map[22][25] = 0; g.map[24][25] = 0;
    roll(c, 1, 0);
    out.block = { cart: c.x, foe: `${e2.x},${e2.y}`, lost: 5000 - e2.hp };

    window.__lab(); window.__rail(12, 23, 36, 23);
    c = window.__cart(20, 23); const ally = g.allies[0]; window.__put(ally, 28, 23); const hp0 = ally.hp;
    roll(c, 1, 0);
    out.ally = { lost: hp0 - ally.hp, moved: ally.y !== 23 };

    window.__lab(); window.__rail(12, 23, 36, 23);
    c = window.__cart(20, 23); window.__barrel(30, 23, 18);
    const L = window.__logs();
    const p = g.currentFloor().cartPath(g, c, 1, 0);
    roll(c, 1, 0);
    L.done();
    out.barrel = { stop: p.stop, cart: c.x, booms: L.logs.filter(l => /barrel explodes/.test(l)).length, railBack: g.map[23][30] };
    return out;
});
check('a foe in the path takes the cart\'s damage and is shoved aside; the cart rolls on', hits.shove.lost === hits.shove.want && hits.shove.side && hits.shove.cart === 36, JSON.stringify(hits.shove));
check('a foe with no room to dodge stops the cart in front of it', hits.block.cart === 24 && hits.block.foe === '25,23' && hits.block.lost > 0, JSON.stringify(hits.block));
check('a companion in the path is hurt and shoved', hits.ally.lost > 0 && hits.ally.moved, JSON.stringify(hits.ally));
check('a barrel on the rails explodes once; the cart stops before it; the rail stays', hits.barrel.stop === 'barrel' && hits.barrel.cart === 29 && hits.barrel.booms === 1 && hits.barrel.railBack === 18, JSON.stringify(hits.barrel));

// 4. Junctions, levers and the loop limit
const junc = await page.evaluate(() => {
    const g = window.game; const out = {}; const f = g.currentFloor();
    window.__lab(); window.__rail(12, 23, 36, 23); window.__rail(30, 17, 30, 29);
    window.__junc(30, 23, [0, 1]);
    let c = window.__cart(20, 23);
    out.turn = f.cartPath(g, c, 1, 0).path.slice(-1)[0];
    window.__junc(30, 23, [-1, 0]);
    out.straight = f.cartPath(g, c, 1, 0).path.slice(-1)[0];
    const lever = { x: 31, y: 22, type: 'lever', junction: '30,23' }; g.destructibles.push(lever); g.map[22][31] = 4;
    window.__put(g.player, 32, 22);
    const before = g.floorState.junctions['30,23'].exit;
    const L = window.__logs();
    g.processAction(31, 22);
    L.done();
    out.lever = { cycled: g.floorState.junctions['30,23'].exit === (before + 1) % g.floorState.junctions['30,23'].exits.length, log: L.logs.some(l => /The junction now sends carts/.test(l)) };

    window.__lab();
    window.__rail(10, 40, 20, 40); window.__rail(20, 40, 20, 48); window.__rail(10, 48, 20, 48); window.__rail(10, 40, 10, 48);
    window.__junc(20, 40, [0, 1]); window.__junc(20, 48, [-1, 0]); window.__junc(10, 48, [0, -1]); window.__junc(10, 40, [1, 0]);
    c = window.__cart(12, 40);
    const p = f.cartPath(g, c, 1, 0);
    out.loop = { stop: p.stop, len: p.path.length };
    f.rollCart(g, c, 1, 0);
    out.loop.rolled = c.x !== 12 || c.y !== 40;
    return out;
});
check('a junction sends a cart down its exit', junc.turn && junc.turn.x === 30 && junc.turn.y === 29, JSON.stringify(junc));
check('an exit pointing back lets the cart run straight through', junc.straight && junc.straight.x === 36 && junc.straight.y === 23, JSON.stringify(junc));
check('bumping a lever flips the junction and says where it now points', junc.lever.cycled && junc.lever.log, JSON.stringify(junc));
check('a cart on a rail loop stops after 60 tiles', junc.loop.stop === 'limit' && junc.loop.len === 60 && junc.loop.rolled, JSON.stringify(junc));

// 5. Foes shove carts with a 2-turn wind-up you can see; foes clear a winding cart's path
const foes = await page.evaluate(() => {
    const g = window.game; const out = {}; const f = g.currentFloor();
    window.__lab(); window.__rail(12, 23, 40, 23);
    const c = window.__cart(20, 23); window.__put(g.player, 33, 23);
    const e = window.__foe(19, 23); const e2 = window.__foe(26, 23);
    const rnd = Math.random; Math.random = () => 0.1;
    const took = f.enemyTurn(g, e, g.player);
    Math.random = rnd;
    out.windup = { took, windup: c.windup, dir: c.dir && c.dir.join(','), telegraph: f.telegraph(g).length };
    const onPath = () => f.telegraph(g).some(t => t.x === e2.x && t.y === e2.y);
    const was = onPath();
    out.dodge = { was, took: f.enemyTurn(g, e2, g.player), now: onPath() };
    g.enemies = g.enemies.filter(x => x !== e && x !== e2);
    const hp0 = g.player.hp;
    g.postTurnSystems();
    out.t1 = { x: c.x, windup: c.windup };
    g.postTurnSystems();
    out.t2 = { x: c.x, windup: c.windup, hurt: g.player.hp < hp0 };
    return out;
});
check('an aware foe beside a cart lined up on you starts a 2-turn wind-up, drawn as a path', foes.windup.took && foes.windup.windup === 2 && foes.windup.dir === '1,0' && foes.windup.telegraph > 0, JSON.stringify(foes));
check('a foe standing on a winding cart\'s path steps off it', foes.dodge.was && foes.dodge.took && !foes.dodge.now, JSON.stringify(foes));
check('the cart rolls two turns later and hits you', foes.t1.x === 20 && foes.t1.windup === 1 && foes.t2.x !== 20 && foes.t2.windup === undefined && foes.t2.hurt, JSON.stringify(foes));

// 6. Ore veins pay out after three hits
const ore = await page.evaluate(() => {
    const g = window.game; window.__lab();
    g.map[8][12] = 0; g.map[7][12] = 0;
    const v = { x: 12, y: 8, type: 'ore_vein', hp: 3 }; g.destructibles.push(v); g.map[8][12] = 4;
    window.__put(g.player, 12, 9);
    const hp = [];
    for (let i = 0; i < 3; i++) { g.processAction(12, 8); hp.push(v.hp); }
    return { hp, tile: g.map[8][12], gold: g.itemsOnGround.some(i => i.isGold && i.x === 12 && i.y === 8), gone: !g.destructibles.includes(v), chip: g.currentFloor().hud(g) };
});
check('an ore vein gives gold after three hits and opens up', ore.gold && ore.tile === 1 && ore.gone && ore.hp.join(',') === '2,1,0', JSON.stringify(ore));
check('the chip counts the carts', /^Carts \d+$/.test(ore.chip), ore.chip);

// 7. A cart wedged where nobody can pass is heaved off the rails; one you can walk around stays put
const wedge = await page.evaluate(() => {
    const g = window.game; const out = {};
    const corridor = (y1) => { // a one-wide corridor along y 23, rail 12..20, stairs beyond it
        window.__lab();
        for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) g.map[y][x] = (y >= 23 && y <= y1 && x >= 10 && x <= 30) ? 1 : 0;
        g.stairs = { x: 30, y: 23 }; g.map[23][30] = 3;
        window.__rail(12, 23, 20, 23);
        const c = window.__cart(18, 23); window.__put(g.player, 17, 23); g.updateFOV();
        g.processAction(18, 23); // rolls to the end of its rail, x 20
        window.__put(g.player, 19, 23);
        return c;
    };
    let c = corridor(23);
    const parked = c.x, L = window.__logs();
    g.processAction(20, 23);
    L.done();
    out.stuck = { parked, gone: !g.destructibles.includes(c), tile: g.map[23][20], log: L.logs.some(l => /off the rails/.test(l)), open: g.reachableTileSet(g.player.x, g.player.y).has('30,23') };
    c = corridor(25);
    g.processAction(20, 23);
    out.passable = { stays: g.destructibles.includes(c) && c.x === 20 };
    return out;
});
check('a wedged cart blocking the only way on is heaved off the rails', wedge.stuck.parked === 20 && wedge.stuck.gone && wedge.stuck.tile === 18 && wedge.stuck.log && wedge.stuck.open, JSON.stringify(wedge));
check('a wedged cart you can walk around stays put', wedge.passable.stays, JSON.stringify(wedge));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
