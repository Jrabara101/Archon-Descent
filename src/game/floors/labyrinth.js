// Lantern Labyrinth (spec floor 9): a dark maze, braziers to light, and the Watcher,
// which moves only while you cannot see it and freezes for good in brazier light.
import { TILE } from '../terrain.js';
import { AStar } from '../astar.js';
import { sfx } from '../audio.js';

const BRAZIER_LIGHT = 5;
const WARN_RANGE = 6;
const MIN_WATCHER_STEPS = 15;

const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BLOCKS = new Set([TILE.WALL, TILE.BREAKABLE]);

// Walking distance (4-way) from a tile; breakables (braziers, chests aside) block.
function stepMap(g, sx, sy) {
    const d = new Map([[`${sx},${sy}`, 0]]);
    const q = [[sx, sy]];
    for (let i = 0; i < q.length; i++) {
        const [x, y] = q[i];
        for (const [dx, dy] of DIRS) {
            const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
            if (d.has(k) || !g.map[ny] || g.map[ny][nx] === undefined || BLOCKS.has(g.map[ny][nx])) continue;
            d.set(k, d.get(`${x},${y}`) + 1);
            q.push([nx, ny]);
        }
    }
    return d;
}

function carveMaze(g) {
    const W = g.mapWidth, H = g.mapHeight;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g.map[y][x] = TILE.WALL;
    const cw = Math.floor((W - 2) / 2), ch = Math.floor((H - 2) / 2);
    const seen = new Set();
    const cell = (i, j) => [1 + i * 2, 1 + j * 2];
    const start = [Math.floor(Math.random() * cw), Math.floor(Math.random() * ch)];
    const stack = [start];
    seen.add(start.join(','));
    let [sx, sy] = cell(...start);
    g.map[sy][sx] = TILE.FLOOR;
    while (stack.length) {
        const [i, j] = stack[stack.length - 1];
        const next = DIRS.map(([di, dj]) => [i + di, j + dj]).filter(([a, b]) => a >= 0 && b >= 0 && a < cw && b < ch && !seen.has(`${a},${b}`));
        if (!next.length) { stack.pop(); continue; }
        const [a, b] = next[Math.floor(Math.random() * next.length)];
        const [x0, y0] = cell(i, j), [x1, y1] = cell(a, b);
        g.map[(y0 + y1) / 2][(x0 + x1) / 2] = TILE.FLOOR;
        g.map[y1][x1] = TILE.FLOOR;
        seen.add(`${a},${b}`);
        stack.push([a, b]);
    }
    // A few extra openings so the maze has loops (pure trees make every chase a dead end).
    for (let n = rnd(8, 14), tries = 0; n > 0 && tries < 400; tries++) {
        const x = rnd(2, W - 3), y = rnd(2, H - 3);
        if (g.map[y][x] !== TILE.WALL) continue;
        const horiz = g.map[y][x - 1] === TILE.FLOOR && g.map[y][x + 1] === TILE.FLOOR && g.map[y - 1][x] === TILE.WALL && g.map[y + 1][x] === TILE.WALL;
        const vert = g.map[y - 1][x] === TILE.FLOOR && g.map[y + 1][x] === TILE.FLOOR && g.map[y][x - 1] === TILE.WALL && g.map[y][x + 1] === TILE.WALL;
        if (horiz || vert) { g.map[y][x] = TILE.FLOOR; n--; }
    }
    // 3-5 small chambers.
    const chambers = [];
    for (let n = rnd(3, 5), tries = 0; chambers.length < n && tries < 200; tries++) {
        const w = 5, h = 5;
        const x = 1 + 2 * rnd(0, Math.floor((W - 8) / 2)), y = 1 + 2 * rnd(0, Math.floor((H - 8) / 2));
        if (chambers.some(c => x < c.x + c.w + 2 && x + w + 2 > c.x && y < c.y + c.h + 2 && y + h + 2 > c.y)) continue;
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g.map[yy][xx] = TILE.FLOOR;
        chambers.push({ x, y, w, h, cx: x + 2, cy: y + 2 });
    }
    return { start: cell(...start), chambers };
}

function deadEnds(g) {
    const out = [];
    for (let y = 1; y < g.mapHeight - 1; y++) for (let x = 1; x < g.mapWidth - 1; x++) {
        if (g.map[y][x] !== TILE.FLOOR) continue;
        if (DIRS.filter(([dx, dy]) => g.map[y + dy][x + dx] !== TILE.WALL).length === 1) out.push({ x, y });
    }
    return out;
}

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

function tryGenerate(g) {
    const { start, chambers } = carveMaze(g);
    g.player.x = g.player.visualX = start[0]; g.player.y = g.player.visualY = start[1];
    const steps = stepMap(g, start[0], start[1]);
    let far = null, farD = -1;
    for (const [k, d] of steps) if (d > farD) { farD = d; far = k; }
    const [fx, fy] = far.split(',').map(Number);
    g.stairs = { x: fx, y: fy };
    g.map[fy][fx] = TILE.STAIRS;

    const used = new Set([`${start[0]},${start[1]}`, far]);
    const ends = shuffle(deadEnds(g).filter(p => !used.has(`${p.x},${p.y}`) && cheb(p, g.player) > 3));
    // Two dead-end chests.
    for (const p of ends.splice(0, 2)) { g.spawnChest(p.x, p.y); used.add(`${p.x},${p.y}`); }
    // Braziers: chamber centres, then dead ends (a dead end never blocks a route).
    const spots = chambers.map(c => ({ x: c.cx, y: c.cy })).concat(ends);
    const target = rnd(6, 10);
    let placed = 0;
    for (const p of spots) {
        if (placed >= target) break;
        const k = `${p.x},${p.y}`;
        if (used.has(k) || g.map[p.y][p.x] !== TILE.FLOOR || cheb(p, g.player) <= 1) continue;
        g.map[p.y][p.x] = TILE.BREAKABLE;
        g.destructibles.push({ x: p.x, y: p.y, type: 'brazier', lit: false });
        used.add(k);
        placed++;
    }
    if (placed < 6) return false;
    const after = stepMap(g, start[0], start[1]);
    if (!after.has(far)) return false;
    if (g.destructibles.some(b => b.type === 'brazier' && !DIRS.some(([dx, dy]) => after.has(`${b.x + dx},${b.y + dy}`)))) return false;

    // The Watcher: 15+ steps away, on a corridor tile.
    const candidates = [...after].filter(([k, d]) => d >= MIN_WATCHER_STEPS && !used.has(k) && g.map[+k.split(',')[1]][+k.split(',')[0]] === TILE.FLOOR);
    if (!candidates.length) return false;
    const [wk] = candidates[Math.floor(Math.random() * candidates.length)];
    const [wx, wy] = wk.split(',').map(Number);
    g.spawnEnemy(wx, wy);
    const w = g.enemies[g.enemies.length - 1];
    if (!w || w.x !== wx || w.y !== wy) return false;
    Object.assign(w, {
        ai: 'watcher', name: 'The Watcher', watcher: true, icon: '👁️', color: '#e2e8f0',
        hp: Math.round(w.hp * 2.5), maxHp: Math.round(w.maxHp * 2.5), atk: Math.round(w.atk * 1.8), aware: true,
    });
    used.add(wk);

    // A few ordinary foes, kept sparse.
    const open = [...after].filter(([k, d]) => d > 8 && !used.has(k));
    for (let n = rnd(3, 5) + Math.floor(g.level / 4); n > 0 && open.length; n--) {
        const [k] = open.splice(Math.floor(Math.random() * open.length), 1)[0];
        const [x, y] = k.split(',').map(Number);
        g.spawnEnemy(x, y);
    }
    g.floorState = { beats: 0 };
    return true;
}

function frozen(g, w) {
    if (g.destructibles.some(b => b.type === 'brazier' && b.lit && cheb(b, w) <= BRAZIER_LIGHT)) return true;
    const seen = g.fog[w.y] && g.fog[w.y][w.x] === 2;
    const leader = g.getActiveLeader ? g.getActiveLeader() : g.player;
    return seen && cheb(w, leader) > 1; // beside you, being seen no longer stops it
}

export const labyrinth = {
    id: 'labyrinth',
    name: 'Lantern Labyrinth',
    icon: '🏮',
    rule: 'A dark maze. The Watcher moves only when you cannot see it.',
    counter: 'Light braziers: light freezes it, and keeps it frozen.',
    minDepth: 3,
    weight: 10,

    generate(g) {
        for (let i = 0; i < 30; i++) {
            if (i > 0) g.clearFloorContents();
            if (tryGenerate(g)) return;
        }
        throw new Error('Lantern Labyrinth: no valid layout');
    },

    fovRadius() { return 3; },

    // After the party's vision: lit braziers light their surroundings, and the eye warning updates.
    afterFOV(g) {
        for (const b of g.destructibles) if (b.type === 'brazier' && b.lit) g.castFovFrom(b.x, b.y, BRAZIER_LIGHT, 96);
        const w = g.enemies.find(e => e.watcher && !e.dying && e.hp > 0);
        const leader = g.getActiveLeader ? g.getActiveLeader() : g.player;
        g.watcherWarning = w && cheb(w, leader) <= WARN_RANGE && g.fog[w.y][w.x] !== 2 && !frozen(g, w)
            ? { x: w.x, y: w.y } : null;
    },

    onTurn(g) {
        if (!g.watcherWarning) return;
        g.floorState.beats = (g.floorState.beats || 0) + 1;
        if (sfx.playHeartbeat) sfx.playHeartbeat();
        if (g.floorState.beats === 1) g.logMessage('Your heart pounds. Something is close, in the dark.', 'log-combat-enemy');
    },

    enemyTurn(g, enemy, target) {
        if (!enemy.watcher) return false;
        if (frozen(g, enemy)) return true;
        if (cheb(enemy, target) <= 1) return false; // strike through the normal melee path
        const blockers = g.enemies.filter(e => !e.dying && e !== enemy).concat(g.allies);
        const path = AStar.findPath(g.map, g.mapWidth, g.mapHeight, enemy, target, blockers, null, undefined,
            { allowDiagonal: false });
        const next = path[0];
        if (next && !(next.x === target.x && next.y === target.y) && !(next.x === g.player.x && next.y === g.player.y)) {
            enemy.x = next.x; enemy.y = next.y;
            g.enterTile(enemy);
        }
        return true;
    },

    // Braziers are lit by a bump and never break.
    hitObject(g, d) {
        if (d.type !== 'brazier') return false;
        if (d.lit) { g.logMessage('The brazier already burns.', 'log-system'); return true; }
        d.lit = true;
        g.torches.push({ x: d.x, y: d.y, flickerPhase: Math.random() * Math.PI * 2, brazier: true });
        sfx.playMagic();
        const lit = g.destructibles.filter(b => b.type === 'brazier' && b.lit).length;
        g.logMessage(`You light a brazier. (${lit} lit)`, 'log-loot');
        g.updateFOV();
        if (g.drawMinimap) g.drawMinimap();
        return true;
    },

    hud(g) {
        const all = g.destructibles.filter(b => b.type === 'brazier');
        return `Braziers ${all.filter(b => b.lit).length}/${all.length}`;
    },
};
