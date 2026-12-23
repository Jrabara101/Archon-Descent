// Stage 1 Task 8: Lantern Labyrinth — a dark maze, braziers, and the Watcher.
// Usage: node tests/floorLabyrinth.mjs [url]   (default http://localhost:5174/)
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
    window.__lab = (level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'labyrinth'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    window.__steps = (sx, sy) => { // BFS maze steps, tile 4 blocks
        const d = new Map([[sx + ',' + sy, 0]]); const q = [[sx, sy]];
        while (q.length) {
            const [x, y] = q.shift();
            for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
                const k = nx + ',' + ny;
                if (d.has(k) || !g.map[ny] || [0, 4, 6, 9, 10, 11, undefined].includes(g.map[ny][nx])) continue;
                d.set(k, d.get(x + ',' + y) + 1); q.push([nx, ny]);
            }
        }
        return d;
    };
    window.__watcher = () => g.enemies.find(e => e.watcher);
    // Clear the floor to the hero and the Watcher, with no braziers lit.
    window.__isolate = () => { const w = window.__watcher(); g.enemies = [w]; g.allies = []; for (const b of g.destructibles) if (b.type === 'brazier') b.lit = false; return w; };
    window.__hideAll = () => { for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) if (g.fog[y][x] === 2) g.fog[y][x] = 1; };
});

// 1. Generation, 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    for (let i = 0; i < 50; i++) {
        window.__lab(i % 2 ? 3 : 7);
        const issue = [];
        if (g.floorType !== 'labyrinth') issue.push('type ' + g.floorType);
        const steps = window.__steps(g.player.x, g.player.y);
        if (!steps.has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs unreachable');
        const braziers = g.destructibles.filter(d => d.type === 'brazier');
        if (braziers.length < 6 || braziers.length > 10) issue.push('braziers ' + braziers.length);
        if (braziers.some(b => b.lit)) issue.push('a brazier starts lit');
        if (braziers.some(b => ![[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => steps.has((b.x+dx) + ',' + (b.y+dy))))) issue.push('unreachable brazier');
        const ws = g.enemies.filter(e => e.watcher);
        if (ws.length !== 1) issue.push('watchers ' + ws.length);
        else {
            const w = ws[0];
            if (w.name !== 'The Watcher' || w.ai !== 'watcher') issue.push('watcher shape');
            if ((steps.get(w.x + ',' + w.y) ?? 0) < 15) issue.push('watcher too close ' + steps.get(w.x + ',' + w.y));
        }
        if (g.chests.length < 2) issue.push('chests ' + g.chests.length);
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 labyrinths: stairs reachable, 6-10 unlit braziers, one Watcher 15+ steps away', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. Light radius 3 on this floor, whatever the gear
const fov = await page.evaluate(() => { const g = window.game; window.__lab(); g.player.baseFov = 9; return g.getFovRadius(); });
check('light radius is 3 on this floor', fov === 3, String(fov));

// 3. A seen Watcher (2+ tiles away) does not move
const seen = await page.evaluate(() => {
    const g = window.game; window.__lab(); const w = window.__isolate();
    const start = w.x + ',' + w.y;
    for (let i = 0; i < 5; i++) { g.fog[w.y][w.x] = 2; g.runEnemyAction(w); }
    return { start, now: w.x + ',' + w.y };
});
check('a seen Watcher does not move over 5 phases', seen.start === seen.now, JSON.stringify(seen));

// 4. A hidden Watcher steps closer each phase
const hidden = await page.evaluate(() => {
    const g = window.game; window.__lab(); const w = window.__isolate();
    const d = [];
    const steps = () => window.__steps(g.player.x, g.player.y).get(w.x + ',' + w.y);
    d.push(steps());
    for (let i = 0; i < 4; i++) { window.__hideAll(); g.runEnemyAction(w); d.push(steps()); }
    return d;
});
check('a hidden Watcher steps closer each phase', hidden.every((v, i) => i === 0 || v === hidden[i - 1] - 1), JSON.stringify(hidden));

// 5. Near a lit brazier it does not move, even unseen
const lit = await page.evaluate(() => {
    const g = window.game; window.__lab(); const w = window.__isolate();
    const b = g.destructibles.find(d => d.type === 'brazier');
    b.lit = true;
    // move the Watcher onto a walkable tile next to the brazier
    const spot = [[1,0],[-1,0],[0,1],[0,-1]].map(([dx, dy]) => [b.x + dx, b.y + dy]).find(([x, y]) => g.map[y][x] === 1);
    w.x = w.visualX = spot[0]; w.y = w.visualY = spot[1];
    const start = w.x + ',' + w.y;
    for (let i = 0; i < 4; i++) { window.__hideAll(); g.runEnemyAction(w); }
    return { start, now: w.x + ',' + w.y };
});
check('a Watcher near a lit brazier does not move', lit.start === lit.now, JSON.stringify(lit));

// 6. Bumping a brazier lights it (never breaks it); a lit brazier lights radius 5
const bump = await page.evaluate(() => {
    const g = window.game; window.__lab(); window.__isolate();
    const b = g.destructibles.find(d => d.type === 'brazier');
    const chip0 = g.currentFloor().hud(g);
    for (let i = 0; i < 3; i++) g.breakDestructibleAt(b.x, b.y);
    const still = g.destructibles.includes(b) && g.map[b.y][b.x] === 4;
    // the hero stands far away; a floor tile 4-5 tiles from the brazier is lit after updateFOV
    g.player.x = g.stairs.x; g.player.y = g.stairs.y;
    g.updateFOV();
    let litNear = 0, litFar = 0;
    for (let y = b.y - 7; y <= b.y + 7; y++) for (let x = b.x - 7; x <= b.x + 7; x++) {
        if (!g.map[y] || g.map[y][x] === undefined || g.fog[y][x] !== 2) continue;
        const d = Math.max(Math.abs(x - b.x), Math.abs(y - b.y));
        if (Math.max(Math.abs(x - g.player.x), Math.abs(y - g.player.y)) <= 3) continue;
        if (d >= 3 && d <= 5) litNear++;
        if (d >= 6) litFar++;
    }
    return { lit: b.lit, still, litNear, litFar, chip0, chip1: g.currentFloor().hud(g), total: g.destructibles.filter(d => d.type === 'brazier').length };
});
check('bumping a brazier lights it and never breaks it', bump.lit === true && bump.still, JSON.stringify(bump));
check('a lit brazier lights out to radius 5', bump.litNear > 0 && bump.litFar === 0, JSON.stringify(bump));
check('chip counts lit braziers', bump.chip0 === `Braziers 0/${bump.total}` && bump.chip1 === `Braziers 1/${bump.total}`, JSON.stringify(bump));

// 7. Warning within 6 tiles when hidden; none when seen or far
const warn = await page.evaluate(() => {
    const g = window.game; window.__lab(); const w = window.__isolate();
    const steps = window.__steps(g.player.x, g.player.y);
    // put the Watcher on a walkable tile 5 Chebyshev tiles away
    let spot = null;
    for (const k of steps.keys()) { const [x, y] = k.split(',').map(Number); if (Math.max(Math.abs(x - g.player.x), Math.abs(y - g.player.y)) === 5) { spot = [x, y]; break; } }
    w.x = w.visualX = spot[0]; w.y = w.visualY = spot[1];
    g.updateFOV();
    const visible = g.fog[w.y][w.x] === 2;
    const near = g.watcherWarning ? { ...g.watcherWarning } : null;
    // far away: no warning
    let far = null;
    for (const k of steps.keys()) { const [x, y] = k.split(',').map(Number); if (Math.max(Math.abs(x - g.player.x), Math.abs(y - g.player.y)) >= 10) { far = [x, y]; break; } }
    w.x = w.visualX = far[0]; w.y = w.visualY = far[1];
    g.updateFOV();
    return { visible, near, far: g.watcherWarning };
});
check('the eye warning shows within 6 tiles when the Watcher is hidden', warn.visible === false && !!warn.near, JSON.stringify(warn));
check('no eye warning when it is far away', !warn.far, JSON.stringify(warn));

// 8. Adjacent and not frozen, the Watcher strikes
const strike = await page.evaluate(() => {
    const g = window.game; window.__lab(); const w = window.__isolate();
    const spot = [[1,0],[-1,0],[0,1],[0,-1]].map(([dx, dy]) => [g.player.x + dx, g.player.y + dy]).find(([x, y]) => g.map[y][x] === 1);
    w.x = w.visualX = spot[0]; w.y = w.visualY = spot[1];
    g.player.def = 0; g.player.evasion = 0;
    const hp0 = g.player.hp;
    for (let i = 0; i < 4; i++) { g.fog[w.y][w.x] = 2; g.runEnemyAction(w); }
    return { hp0, hp1: g.player.hp };
});
check('an adjacent Watcher strikes', strike.hp1 < strike.hp0, JSON.stringify(strike));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
