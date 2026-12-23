// Stage 2 Task 6: The Hunt — a horn, then a Hunter that tracks your scent. Seals weaken it; it drops a legendary.
// Usage: node tests/floorHunt.mjs [url]   (default http://localhost:5175/)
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
    window.__logs = () => { const logs = []; const orig = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return orig(m, c); }; return { logs, done: () => { g.logMessage = orig; } }; };
    window.__hunt = (level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'hunt'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    window.__put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
    window.__park = () => { for (const c of g.allies) window.__put(c, -50, -50); };
    window.__cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    window.__hunter = () => g.enemies.find(e => e.hunter && !e.dying);
    window.__steps = (from) => {
        const d = new Map([[from.x + ',' + from.y, 0]]), q = [[from.x, from.y]];
        for (let i = 0; i < q.length; i++) {
            const [x, y] = q[i];
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = x + dx, ny = y + dy, k = nx + ',' + ny, t = g.map[ny] && g.map[ny][nx];
                if (d.has(k) || t === undefined || t === 0 || t === 6 || t === 9 || t === 10) continue;
                if (t === 4 && !g.destructibles.some(o => o.x === nx && o.y === ny && o.type === 'hunter_seal')) continue;
                d.set(k, d.get(x + ',' + y) + 1); q.push([nx, ny]);
            }
        }
        return d;
    };
    // An L-shaped corridor lab: y 20 from x 10..30, then x 30 down to y 35. Everything else rock.
    window.__lab = () => {
        window.__hunt();
        for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) g.map[y][x] = 0;
        for (let x = 10; x <= 30; x++) g.map[20][x] = 1;
        for (let y = 20; y <= 35; y++) g.map[y][30] = 1;
        g.enemies = []; g.destructibles = []; g.chests = []; g.shrines = []; g.itemsOnGround = []; g.captives = []; g.telegraphs = [];
        g.stairs = { x: 30, y: 35 }; g.map[35][30] = 3;
        window.__park();
        g.floorState.entry = { x: 10, y: 20 };
    };
    window.__spawnAt = (x, y) => {
        const s = g.floorState; s.entry = { x, y }; s.hornIn = 1;
        g.currentFloor().onTurn(g);
        const h = window.__hunter(); window.__put(h, x, y); return h;
    };
});

// 1. Generation, 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    for (let i = 0; i < 50; i++) {
        window.__hunt([7, 9, 11, 13, 17][i % 5]);
        const s = g.floorState, issue = [];
        if (g.floorType !== 'hunt') issue.push('type ' + g.floorType);
        const seals = g.destructibles.filter(d => d.type === 'hunter_seal');
        if (seals.length !== 3) issue.push('seals ' + seals.length);
        const steps = window.__steps(g.player);
        const near = p => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => steps.get((p.x + dx) + ',' + (p.y + dy))).filter(v => v !== undefined);
        if (!seals.every(p => near(p).length && Math.min(...near(p)) + 1 >= 8)) issue.push('seal near start or unreachable');
        for (let a = 0; a < seals.length; a++) for (let b = a + 1; b < seals.length; b++) if (window.__cheb(seals[a], seals[b]) < 8) issue.push('seals bunched');
        if (s.hornIn !== 15 || s.spawned || s.slain || s.seals !== 0) issue.push('state');
        if (!g.reachableTileSet(g.player.x, g.player.y).has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs');
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 hunts: three spread seals, each 8+ steps away and reachable; horn at 15; stairs reachable', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. The horn and the arrival
const horn = await page.evaluate(() => {
    const g = window.game;
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    const L = window.__logs();
    g.pendingFloorType = 'hunt'; g.level = 7; g.generateLevel(); g.ui.closeAllModals();
    g.player.hp = g.player.maxHp = 100000; g.enemies = g.enemies.filter(e => false);
    const f = g.currentFloor(), s = g.floorState;
    const out = { arrival: L.logs.some(l => /A hunting horn sounds/.test(l)), chips: [f.hud(g)] };
    g.spawnEnemy(1, 1); const base = g.enemies.pop();
    for (let t = 0; t < 13; t++) g.postTurnSystems();
    out.chips.push(f.hud(g));
    out.second = L.logs.some(l => /The horn sounds again/.test(l));
    g.postTurnSystems(); g.postTurnSystems();
    L.done();
    const h = window.__hunter();
    out.hunter = h && { name: h.name, aware: h.aware, dist: window.__cheb(h, g.player), hp: h.maxHp, atk: h.atk, noDrop: h.noDrop };
    out.base = { hp: base.maxHp, atk: base.atk };
    out.entered = L.logs.some(l => /has entered the floor!/.test(l));
    out.chip = f.hud(g); out.pulse = !!(g.emitHud && (g.emitHud(), true)) && f.hudPulse(g);
    // stats against the same base foe: pin the dice for a plain spawn and a Hunter spawn
    const pin = fn => { const r = Math.random; Math.random = () => 0.5; try { return fn(); } finally { Math.random = r; } };
    const plain = pin(() => { g.spawnEnemy(1, 1); return g.enemies.pop(); });
    const h2 = pin(() => f.spawnHunter(g));
    out.ratio = { hp: h2.maxHp / plain.maxHp, atk: h2.atk / plain.atk };
    return out;
});
check('arriving sounds the horn, and the chip counts down from 15', horn.arrival && horn.chips[0] === 'Horn: 15' && horn.chips[1] === 'Horn: 2', JSON.stringify(horn.chips));
check('two turns out, the horn sounds again', horn.second, JSON.stringify(horn));
check('at 0 the Forge Ravager enters 8+ tiles away, aware, drop-free', horn.hunter && horn.hunter.name === 'Forge Ravager' && horn.hunter.aware && horn.hunter.dist >= 8 && horn.hunter.noDrop && horn.entered, JSON.stringify(horn.hunter));
check('the Hunter has 4x the hp and 1.6x the attack of the same foe', Math.abs(horn.ratio.hp - 4) < 0.05 && Math.abs(horn.ratio.atk - 1.6) < 0.1, JSON.stringify(horn.ratio));
check('the chip tracks it, pulsing', /^Hunter: \d+ tiles$/.test(horn.chip) && horn.pulse === true, JSON.stringify(horn));

// 3. Seals
const seals = await page.evaluate(() => {
    const g = window.game; const out = {}; const f = g.currentFloor;
    // control: no seal
    window.__hunt(); g.enemies = []; window.__park();
    const pin = fn => { const r = Math.random; Math.random = () => 0.5; try { fn(); } finally { Math.random = r; } }; // same base foe both times
    g.floorState.hornIn = 1; pin(() => g.currentFloor().onTurn(g));
    const plain = { ...window.__hunter() };
    // one seal before the spawn
    window.__hunt(); g.enemies = []; window.__park();
    const seal = g.destructibles.find(d => d.type === 'hunter_seal');
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: seal.x + dx, y: seal.y + dy })).find(p => g.map[p.y][p.x] === 1);
    window.__put(g.player, spot.x, spot.y);
    const L = window.__logs();
    g.processAction(seal.x, seal.y);
    L.done();
    out.before = { tile: g.map[seal.y][seal.x], seals: g.floorState.seals, log: L.logs.some(l => /The seal breaks\. The Hunter weakens\. \(1\/3\)/.test(l)) };
    // compare a sealed spawn with the plain one at the same level: stats scale before rounding, so allow 1 off
    const sOrig = g.floorState.seals; g.floorState.hornIn = 1; pin(() => g.currentFloor().onTurn(g));
    const h = window.__hunter();
    out.weak = { ratioHp: h.maxHp / plain.maxHp, ratioAtk: h.atk / plain.atk, sOrig };
    // a second seal after the spawn
    const seal2 = g.destructibles.find(d => d.type === 'hunter_seal');
    const spot2 = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: seal2.x + dx, y: seal2.y + dy })).find(p => g.map[p.y][p.x] === 1);
    window.__put(g.player, spot2.x, spot2.y);
    const hp0 = h.hp, max0 = h.maxHp, atk0 = h.atk;
    g.processAction(seal2.x, seal2.y);
    out.after = { hp: h.hp / hp0, max: h.maxHp / max0, atk: h.atk / atk0, seals: g.floorState.seals };
    return out;
});
check('touching a seal breaks it (tile opens) and says so with the count', seals.before.tile === 1 && seals.before.seals === 1 && seals.before.log, JSON.stringify(seals.before));
check('a seal broken before the spawn weakens the Hunter by a quarter', Math.abs(seals.weak.ratioHp - 0.75) < 0.05 && Math.abs(seals.weak.ratioAtk - 0.75) < 0.12, JSON.stringify(seals.weak));
check('a seal broken after the spawn cuts its hp, max hp and attack by a quarter', Math.abs(seals.after.hp - 0.75) < 0.05 && Math.abs(seals.after.max - 0.75) < 0.05 && Math.abs(seals.after.atk - 0.75) < 0.12 && seals.after.seals === 2, JSON.stringify(seals.after));

// 4. Scent, sight, crates and the lunge
const hunt = await page.evaluate(() => {
    const g = window.game; const out = {}; const f = g.currentFloor();
    // scent: the hero walked the corridor and turned the corner; the Hunter is far behind, out of sight
    window.__lab();
    const trail = [];
    for (let x = 10; x <= 30; x++) trail.push({ x, y: 20 });
    for (let y = 21; y <= 30; y++) trail.push({ x: 30, y });
    window.__put(g.player, 30, 30);
    g.floorState.scent = trail.slice(-30);
    const h = window.__spawnAt(12, 20);
    g.floorState.scent = trail.slice(); // the full trail, for this check only
    const idx = () => g.floorState.scent.findIndex(p => p.x === h.x && p.y === h.y);
    const seq = [idx()];
    for (let i = 0; i < 12; i++) { f.enemyTurn(g, h, g.player); seq.push(idx()); }
    out.scent = { seq, onTrail: seq.every(v => v >= 0), forward: seq.every((v, i) => i === 0 || v > seq[i - 1]) };
    // the trail is capped at 30
    g.floorState.scent = [];
    for (let i = 0; i < 40; i++) { window.__put(g.player, 10 + (i % 20), 20); f.onTurn(g); }
    out.cap = g.floorState.scent.length;
    // sight: within 8 with a clear line, it closes in
    window.__lab(); window.__put(g.player, 22, 20); g.floorState.scent = [];
    const h2 = window.__spawnAt(15, 20);
    const d0 = window.__cheb(h2, g.player);
    f.enemyTurn(g, h2, g.player);
    out.sight = { d0, d1: window.__cheb(h2, g.player) };
    // a crate in the way is smashed, using the turn
    window.__lab(); window.__put(g.player, 23, 20);
    g.floorState.scent = []; for (let x = 10; x <= 23; x++) g.floorState.scent.push({ x, y: 20 });
    g.map[20][18] = 4; g.destructibles.push({ x: 18, y: 20, type: 'crate' });
    const h3 = window.__spawnAt(17, 20);
    f.enemyTurn(g, h3, g.player);
    out.crate = { open: g.map[20][18] === 1, stayed: h3.x === 17 };
    // the lunge, at distance 2
    window.__lab(); window.__put(g.player, 22, 20); g.telegraphs = [];
    const h4 = window.__spawnAt(20, 20);
    const rnd = Math.random; Math.random = () => 0;
    const took = f.enemyTurn(g, h4, g.player);
    Math.random = rnd;
    const t = g.telegraphs.find(x => x.x === 22 && x.y === 20);
    out.lunge = { took, thin: t && t.thin, turnsLeft: t && t.turnsLeft, stayed: h4.x === 20 };
    return out;
});
check('out of sight, it follows the hero\'s tiles in order', hunt.scent.onTrail && hunt.scent.forward && hunt.scent.seq.length === 13, JSON.stringify(hunt.scent));
check('the scent trail keeps at most 30 tiles', hunt.cap === 30, String(hunt.cap));
check('in sight, it closes in', hunt.sight.d1 < hunt.sight.d0, JSON.stringify(hunt.sight));
check('a crate in its way is smashed, using its turn', hunt.crate.open && hunt.crate.stayed, JSON.stringify(hunt.crate));
check('at two tiles it may crouch to lunge: a thin 1-turn telegraph on the hero', hunt.lunge.took && hunt.lunge.thin && hunt.lunge.turnsLeft === 1 && hunt.lunge.stayed, JSON.stringify(hunt.lunge));

// 5. The trophy
const kill = await page.evaluate(() => {
    const g = window.game; const out = {}; const f = g.currentFloor;
    window.__hunt(); g.enemies = []; window.__park();
    g.floorState.hornIn = 1; g.currentFloor().onTurn(g);
    let h = window.__hunter();
    const before = g.inventory.slice(); // the bag is a fixed row of slots (null = empty)
    const L = window.__logs();
    h.hp = 0; g.checkEnemyDeaths();
    L.done();
    const got = g.inventory.find(i => i && !before.includes(i));
    out.noBestiary = !Object.keys(g.meta.bestiary || {}).includes('hunter'); // no Bestiary entry yet: must not count toward Cartographer of Horrors
    out.bag = { added: !!got, rarity: got && got.rarity, slain: g.floorState.slain, chip: g.currentFloor().hud(g), log: L.logs.some(l => /The Hunter falls\. Its trophy/.test(l)), pulse: g.currentFloor().hudPulse(g) };
    // a full bag: the trophy lands on the Hunter's tile
    window.__hunt(); g.enemies = []; window.__park();
    let guard = 0; while (g.addItemToInventory(g.generateProceduralItem()) && guard++ < 200) {}
    g.floorState.hornIn = 1; g.currentFloor().onTurn(g);
    h = window.__hunter();
    h.hp = 0; g.checkEnemyDeaths();
    out.ground = g.itemsOnGround.some(i => i.x === h.x && i.y === h.y && i.rarity === 'legendary');
    return out;
});
check('killing the Hunter puts a legendary in the bag and the chip says so', kill.bag.added && kill.bag.rarity === 'legendary' && kill.bag.slain && kill.bag.chip === 'Hunter slain' && kill.bag.log && !kill.bag.pulse, JSON.stringify(kill.bag));
check('with a full bag, the trophy drops where it fell', kill.ground, JSON.stringify(kill));
check('a Hunter kill is not recorded as an unknown Bestiary creature', kill.noBestiary, JSON.stringify(kill));

// 6. The stairs stay open; once per biome
const misc = await page.evaluate(() => {
    const g = window.game; const out = {};
    window.__hunt(7); g.enemies = []; window.__park();
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: g.stairs.x + dx, y: g.stairs.y + dy })).find(p => g.map[p.y][p.x] === 1);
    window.__put(g.player, spot.x, spot.y);
    let left = false;
    const ost = g.startLevelTransition.bind(g), oom = g.ui.openModal.bind(g.ui);
    g.startLevelTransition = () => { left = true; }; g.ui.openModal = (n, p) => { if (n === 'route') left = true; return oom(n, p); };
    g.processAction(g.stairs.x, g.stairs.y);
    g.startLevelTransition = ost; g.ui.openModal = oom; g.ui.closeAllModals();
    out.stairs = left;

    window.__hunt(7);
    out.blocked = [8, 9, 10].map(d => g.blockedFloors(d).includes('hunt'));
    out.b11 = g.blockedFloors(11).includes('hunt');
    let offered = false;
    for (let i = 0; i < 300; i++) if (g.buildRouteOffer(9).some(o => o.id === 'hunt')) offered = true;
    out.offered = offered;
    return out;
});
check('the stairs are open the whole time', misc.stairs, JSON.stringify(misc));
check('one Hunt per biome: none offered or rolled again in the Forges, back on in the Drowned', misc.blocked.every(Boolean) && !misc.b11 && !misc.offered, JSON.stringify(misc));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
