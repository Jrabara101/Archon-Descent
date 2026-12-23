// Stage 2 Task 2: The Collapse — the floor crumbles from the entrance toward the stairs.
// Usage: node tests/floorCollapse.mjs [url]   (default http://localhost:5175/)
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
    window.__collapse = (level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'collapse'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    window.__a = p => (g.floorState.axis === 'x' ? p.x : p.y);
    window.__put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
    window.__park = () => { for (const c of g.allies) window.__put(c, -50, -50); };
    // a walkable tile on a given line (axis coordinate), or null
    window.__onLine = (line, skip = []) => {
        for (let b = 1; b < 59; b++) {
            const [x, y] = g.floorState.axis === 'x' ? [line, b] : [b, line];
            if (g.map[y] && g.map[y][x] === 1 && !skip.some(p => p.x === x && p.y === y)
                && !(g.stairs.x === x && g.stairs.y === y)) return { x, y };
        }
        return null;
    };
    // the hero parked safely in the stairs room
    window.__parkHero = () => { const t = window.__onLine(g.floorState.stopAt + 1) || window.__onLine(g.floorState.stopAt); window.__put(g.player, t.x, t.y); };
    window.__chasms = () => g.map.flat().filter(t => t === 11).length;
});

// 1. Generation, 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    for (let i = 0; i < 50; i++) {
        window.__collapse(i % 2 ? 3 : 7);
        const s = g.floorState, issue = [];
        if (g.floorType !== 'collapse') issue.push('type ' + g.floorType);
        if (!['x', 'y'].includes(s.axis)) issue.push('axis ' + s.axis);
        if (!(s.roomCount >= 5 && s.roomCount <= 8)) issue.push('rooms ' + s.roomCount);
        if (g.chests.length < 2) issue.push('chests ' + g.chests.length);
        if (!g.reachableTileSet(g.player.x, g.player.y).has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs unreachable');
        if (!(window.__a(g.stairs) >= s.stopAt)) issue.push('stairs before stopAt');
        if (!(window.__a(g.player) < s.stopAt && s.front <= window.__a(g.player) - 2)) issue.push('hero ' + window.__a(g.player) + ' front ' + s.front);
        if (s.turn !== 0 || window.__chasms() !== 0) issue.push('state');
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 collapses: a chain of 5-8 rooms, pockets with chests, stairs reachable, hero ahead of the front', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. Timing, telegraph and chip
const timing = await page.evaluate(() => {
    const g = window.game; window.__collapse(); g.enemies = []; window.__park(); window.__parkHero();
    const f = g.currentFloor(), s = g.floorState;
    const out = { noBM: f.noBlackMarket === true && f.fallDamage === 0.2, chips: [f.hud(g)], early: [], cracks: [] };
    const front0 = s.front;
    for (let t = 1; t <= 10; t++) {
        g.postTurnSystems();
        out.chips.push(f.hud(g));
        out.cracks.push(f.crackingLines(s).join('/'));
        out.early.push(window.__chasms());
    }
    out.front0 = front0; out.front = s.front;
    out.line0 = (() => { for (let b = 0; b < 60; b++) { const [x, y] = s.axis === 'x' ? [front0, b] : [b, front0]; if (g.map[y][x] === 1) return 'floor left'; } return 'ok'; })();
    const crack = window.__onLine(s.front);
    if (crack) g.fog[crack.y][crack.x] = 2;
    out.info = crack ? g.tileInfoAt(crack.x, crack.y) : null;
    out.hero = window.__a(g.player);
    return out;
});
check('the chip counts down to the collapse', timing.chips.slice(0, 6).join('|') === 'Collapse in 6|Collapse in 5|Collapse in 4|Collapse in 3|Collapse in 2|Collapse in 1', JSON.stringify(timing.chips));
check('nothing collapses before turn 6', timing.early.slice(0, 5).every(n => n === 0) && timing.early[5] > 0, JSON.stringify(timing.early));
check('the front advances one line every 2 turns from turn 6', timing.front === timing.front0 + 3 && timing.line0 === 'ok', JSON.stringify(timing));
check('cracking lines show at least 2 turns ahead', timing.cracks[1] !== '' && timing.cracks[1].startsWith(String(timing.front0)), JSON.stringify(timing.cracks));
check('then the chip shows the distance to the front', timing.chips[10] === `Front: ${timing.hero - timing.front} tiles behind`, JSON.stringify(timing.chips));
check('a crumbling tile reads as such', timing.info && timing.info.name === 'Crumbling floor', JSON.stringify(timing.info));
check('no Black Market stall on The Collapse', timing.noBM, JSON.stringify(timing));

// 3. Falls: foes die, a following companion is hauled up, the hero (leader or follower) drops one floor
const falls = await page.evaluate(async () => {
    const g = window.game; const out = {};
    window.__collapse(); g.enemies = []; window.__parkHero();
    const s = g.floorState; s.turn = 5;
    const t = window.__onLine(s.front);
    g.spawnEnemy(t.x, t.y); const e = g.enemies[g.enemies.length - 1]; e.codexKey = e.nativeKey = 'goblin_scout';
    const wolf = g.companions().find(c => c.cid === 'wolf');
    const t2 = window.__onLine(s.front, [t]);
    window.__put(wolf, t2.x, t2.y);
    g.postTurnSystems();
    out.enemy = { killedBy: e.killedBy, noDrop: e.noDrop, dying: e.dying || e.hp <= 0 };
    out.wolf = { cheb: Math.max(Math.abs(wolf.x - g.player.x), Math.abs(wolf.y - g.player.y)), tile: g.map[wolf.y][wolf.x], level: g.level };

    // the hero as leader
    window.__collapse(); g.enemies = []; window.__park();
    g.player.maxHp = 1000; g.player.hp = 1000;
    const lvl = g.level; g.floorState.turn = 5;
    const h = window.__onLine(g.floorState.front); window.__put(g.player, h.x, h.y);
    g.postTurnSystems();
    for (let i = 0; i < 100 && g.transition; i++) await new Promise(r => setTimeout(r, 50));
    g.ui.closeAllModals();
    out.lead = { from: lvl, to: g.level, hp: g.player.hp };

    // the hero following while the wolf leads
    window.__collapse(); g.enemies = [];
    const w2 = g.companions().find(c => c.cid === 'wolf');
    const lvl2 = g.level; g.floorState.turn = 5;
    const h2 = window.__onLine(g.floorState.front); window.__put(g.player, h2.x, h2.y);
    const wt = window.__onLine(g.floorState.stopAt + 1); window.__put(w2, wt.x, wt.y);
    g.setLeader('wolf', { immediate: true, silent: true });
    g.postTurnSystems();
    for (let i = 0; i < 100 && g.transition; i++) await new Promise(r => setTimeout(r, 50));
    g.ui.closeAllModals();
    out.follow = { from: lvl2, to: g.level };
    return out;
});
check('a foe on a collapsing line falls: killed by the fall, no drop', falls.enemy.killedBy === 'a fall' && falls.enemy.noDrop === true && falls.enemy.dying, JSON.stringify(falls.enemy));
check('a following companion is pulled up beside the leader', falls.wolf.cheb <= 1 && falls.wolf.tile !== 11, JSON.stringify(falls.wolf));
check('the hero as leader drops one floor and loses 20% max HP', falls.lead.to === falls.lead.from + 1 && falls.lead.hp === 800, JSON.stringify(falls.lead));
check('the hero following a companion leader drops the party one floor', falls.follow.to === falls.follow.from + 1, JSON.stringify(falls.follow));

// 4. Foes near the front flee forward; flying foes neither flee nor fall
const flee = await page.evaluate(() => {
    const g = window.game; window.__collapse(); g.enemies = []; window.__park(); window.__parkHero();
    const s = g.floorState;
    // a line in the middle of the map with open floor a few lines on
    let line = null;
    for (let a = s.front + 8; a < s.stopAt - 8; a++) if (window.__onLine(a) && window.__onLine(a + 1) && window.__onLine(a + 2)) { line = a; break; }
    const t = window.__onLine(line);
    g.spawnEnemy(t.x, t.y); const e = g.enemies[g.enemies.length - 1];
    Object.assign(e, { aware: true, ai: 'melee', codexKey: 'goblin_scout', nativeKey: 'goblin_scout', diagDebt: 0, statuses: [] });
    s.front = line - 2; s.turn = 4;
    const before = window.__a(e);
    g.postTurnSystems();
    const fled = window.__a(e) - before;
    // a flying foe parked on the next line to collapse stays put and survives
    window.__collapse(); g.enemies = []; window.__park(); window.__parkHero();
    const s2 = g.floorState; s2.turn = 5;
    const ft = window.__onLine(s2.front);
    g.spawnEnemy(ft.x, ft.y); const fly = g.enemies[g.enemies.length - 1];
    Object.assign(fly, { aware: true, codexKey: 'fire_elemental', nativeKey: 'fire_elemental', statuses: [] });
    const fb = window.__a(fly);
    g.postTurnSystems();
    return { fled, flyAlive: fly.hp > 0 && !fly.killedBy, flyMoved: window.__a(fly) - fb };
});
check('a foe within 3 lines of the front flees forward', flee.fled > 0, JSON.stringify(flee));
check('a flying foe does not fall', flee.flyAlive, JSON.stringify(flee));

// 5. The stairs room never collapses
const stop = await page.evaluate(() => {
    const g = window.game; window.__collapse(); g.enemies = []; window.__park(); window.__parkHero();
    const f = g.currentFloor(), s = g.floorState;
    for (let i = 0; i < 400; i++) f.onTurn(g);
    let past = 0;
    for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) if (g.map[y][x] === 11 && window.__a({ x, y }) >= s.stopAt) past++;
    return { front: s.front, stopAt: s.stopAt, stairs: g.map[g.stairs.y][g.stairs.x], past, level: g.level, falling: !!g.chasmFalling };
});
check('the front stops at the stairs room, and the stairs stay', stop.front === stop.stopAt && stop.stairs === 3 && stop.past === 0 && !stop.falling, JSON.stringify(stop));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
