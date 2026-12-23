// Stage 1 final-review fixes: real movement fires floor rules (C1), route picks are kept (I1),
// bombs go through floor objects (I2), followers don't wear cracks (I3), the Watcher sees this
// turn's vision (I4), floor-driven enemy steps obey chill (I5).
// Usage: node tests/floorReviewFixes.mjs [url]   (default http://localhost:5174/)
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
    window.__floor = (id, level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = id; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
        g.enemies = g.enemies.filter(e => e.watcher);
    };
    window.__put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
    window.__walkable = (x, y) => g.map[y] && [1, 16].includes(g.map[y][x]);
    window.__parkCompanions = () => { for (const c of g.allies) { c.x = c.visualX = -50; c.y = c.visualY = -50; } };
});

// C1a: walking onto a rift pad teleports the hero
const pad = await page.evaluate(() => {
    const g = window.game; window.__floor('rift'); window.__parkCompanions();
    const s = g.floorState;
    for (const [k, p] of Object.entries(s.pads)) {
        if (p.oneWay || p.pair === s.unstable) continue;
        const [x, y] = k.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (g.map[y - dy][x - dx] !== 1) continue;
            window.__put(g.player, x - dx, y - dy);
            g.executeTurn(dx, dy);
            return { to: p.to, at: g.player.x + ',' + g.player.y, found: s.found.includes(p.pair) };
        }
    }
    return null;
});
check('C1: walking onto a rift pad sends the hero to its pair', pad && pad.at === pad.to && pad.found, JSON.stringify(pad));

// C1b: walking onto a cracked bridge counts a crossing
const crack = await page.evaluate(() => {
    const g = window.game; window.__floor('span'); window.__parkCompanions();
    for (const k of Object.keys(g.floorState.cracks)) {
        const [x, y] = k.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (!window.__walkable(x - dx, y - dy) || g.floorState.cracks[`${x - dx},${y - dy}`]) continue;
            window.__put(g.player, x - dx, y - dy);
            const before = g.floorState.cracks[k];
            g.executeTurn(dx, dy);
            return { before, after: g.floorState.cracks[k], at: [g.player.x, g.player.y], k };
        }
    }
    return null;
});
check('C1: walking onto a cracked bridge counts the crossing', crack && crack.after === crack.before - 1, JSON.stringify(crack));

// C1c: ending a step beside a puffcap bursts it
const puff = await page.evaluate(() => {
    const g = window.game; window.__floor('spores'); window.__parkCompanions();
    const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    for (const p of g.destructibles.filter(d => d.type === 'puffcap')) {
        for (let ty = p.y - 1; ty <= p.y + 1; ty++) for (let tx = p.x - 1; tx <= p.x + 1; tx++) {
            if (!g.map[ty] || g.map[ty][tx] !== 1) continue;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const sx = tx - dx, sy = ty - dy;
                if (!g.map[sy] || g.map[sy][sx] !== 1) continue;
                if (g.destructibles.some(d => d.type === 'puffcap' && cheb(d, { x: sx, y: sy }) <= 1)) continue;
                window.__put(g.player, sx, sy);
                g.executeTurn(dx, dy);
                return { moved: g.player.x === tx && g.player.y === ty, gone: !g.destructibles.includes(p) };
            }
        }
    }
    return null;
});
check('C1: ending a step beside a puffcap bursts it', puff && puff.moved && puff.gone, JSON.stringify(puff));

// C1d: a companion-led step onto a rift pad teleports the companion
const compPad = await page.evaluate(() => {
    const g = window.game; window.__floor('rift');
    const wolf = g.companions().find(c => c.cid === 'wolf');
    const s = g.floorState;
    for (const [k, p] of Object.entries(s.pads)) {
        if (p.oneWay || p.pair === s.unstable) continue;
        const [x, y] = k.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (g.map[y - dy][x - dx] !== 1) continue;
            window.__put(wolf, x - dx, y - dy);
            const spot = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([a, b]) => [x - dx + a, y - dy + b]).find(([a, b]) => g.map[b] && g.map[b][a] === 1 && !(a === x && b === y));
            if (!spot) continue;
            window.__put(g.player, spot[0], spot[1]);
            g.setLeader('wolf', { immediate: true, silent: true });
            g.executeTurn(dx, dy);
            const at = wolf.x + ',' + wolf.y;
            g.setLeader('hero', { immediate: true, silent: true });
            return { to: p.to, at };
        }
    }
    return null;
});
check('C1: a companion-led step onto a pad teleports the companion', compPad && compPad.at === compPad.to, JSON.stringify(compPad));

// I1: a standard route pick is not replaced by a floor-type roll
const route = await page.evaluate(() => {
    const g = window.game; let rolled = 0;
    for (let i = 0; i < 60; i++) {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 6; g.chooseRoute('vault'); g.level = 7; g.generateLevel(); g.ui.closeAllModals();
        if (g.floorType) rolled++;
    }
    return rolled;
});
check('I1: picking a standard route never rolls a floor type over it', route === 0, `${route}/60 rolled`);

// I2: a bomb breaks a ward pillar through the floor rules
const bomb = await page.evaluate(() => {
    const g = window.game; window.__floor('sanctum', 7); window.__parkCompanions();
    g.enemies = [];
    const p = g.destructibles.find(d => d.type === 'ward_pillar');
    p.hp = 1;
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => g.map[y][x] === 1);
    window.__put(g.player, spot[0], spot[1]);
    g.player.consumables.bomb = 1;
    const used = g.useConsumable('bomb');
    return { used, broken: g.floorState.broken, chip: g.currentFloor().hud(g), left: g.destructibles.filter(d => d.type === 'ward_pillar').length };
});
check('I2: a bomb breaking a ward pillar counts as a broken seal', bomb.broken === 1 && bomb.chip === 'Seals 1/4' && bomb.left === 3, JSON.stringify(bomb));

const bomb2 = await page.evaluate(() => {
    const g = window.game; window.__floor('labyrinth', 7); window.__parkCompanions();
    const b = g.destructibles.find(d => d.type === 'brazier');
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [b.x + dx, b.y + dy]).find(([x, y]) => g.map[y][x] === 1);
    window.__put(g.player, spot[0], spot[1]);
    g.player.consumables.bomb = 1;
    g.useConsumable('bomb');
    return { still: g.destructibles.includes(b), lit: b.lit };
});
check('I2: a bomb lights a brazier instead of deleting it', bomb2.still && bomb2.lit, JSON.stringify(bomb2));

// I3: a following companion does not wear a cracked bridge; the leader does
const follow = await page.evaluate(() => {
    const g = window.game; window.__floor('span');
    const wolf = g.companions().find(c => c.cid === 'wolf');
    const [k] = Object.keys(g.floorState.cracks);
    const [x, y] = k.split(',').map(Number);
    const before = g.floorState.cracks[k];
    window.__put(wolf, x, y); g.enterTile(wolf);
    const afterWolf = g.floorState.cracks[k];
    window.__put(wolf, -50, -50);
    window.__put(g.player, x, y); g.enterTile(g.player);
    return { before, afterWolf, afterHero: g.floorState.cracks[k] };
});
check('I3: a follower crossing does not use up a crack; the hero does', follow.afterWolf === follow.before && follow.afterHero === follow.before - 1, JSON.stringify(follow));

// I4: the Watcher's freeze uses this turn's vision, not last turn's
const fresh = await page.evaluate(() => {
    const g = window.game; window.__floor('labyrinth'); window.__parkCompanions();
    const w = g.enemies.find(e => e.watcher);
    for (const b of g.destructibles) if (b.type === 'brazier') b.lit = false;
    g.updateFOV();
    let spot = null;
    for (let y = g.player.y - 3; y <= g.player.y + 3 && !spot; y++) for (let x = g.player.x - 3; x <= g.player.x + 3; x++) {
        const d = Math.max(Math.abs(x - g.player.x), Math.abs(y - g.player.y));
        if (d >= 2 && g.map[y] && g.map[y][x] === 1 && g.fog[y][x] === 2) { spot = [x, y]; break; }
    }
    if (!spot) return null;
    window.__put(w, spot[0], spot[1]);
    // stale vision: as if the hero just rounded a corner and the fog still shows last turn
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) if (g.fog[y][x] === 2) g.fog[y][x] = 1;
    g.postTurnSystems();
    return { start: spot.join(','), now: w.x + ',' + w.y };
});
check('I4: a Watcher in plain view this turn does not move', fresh && fresh.start === fresh.now, JSON.stringify(fresh));

// I5: chill can make a floor-driven step fail (compare with the same Watcher unchilled)
const chill = await page.evaluate(() => {
    const g = window.game;
    const trial = chilled => {
        let stays = 0;
        for (let i = 0; i < 40; i++) {
            window.__floor('labyrinth'); window.__parkCompanions();
            const w = g.enemies.find(e => e.watcher);
            for (const b of g.destructibles) if (b.type === 'brazier') b.lit = false;
            w.statuses = []; w.diagDebt = 0;
            if (chilled) g.applyStatus(w, 'chill', 5);
            for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) if (g.fog[y][x] === 2) g.fog[y][x] = 1;
            const start = w.x + ',' + w.y;
            g.runEnemyAction(w);
            if (w.x + ',' + w.y === start) stays++;
        }
        return stays;
    };
    return { plain: trial(false), chilled: trial(true) };
});
check('I5: a chilled Watcher sometimes fails to step; an unchilled one always steps', chill.plain === 0 && chill.chilled >= 6, JSON.stringify(chill));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
