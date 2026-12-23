// Sundered Span (spec floor 1): rock islands over an open chasm, joined by bridges.
// Anything pushed off an edge falls. Cracked bridges break after two crossings.
import { TILE } from '../terrain.js';

const WALKABLE_BLOCKERS = new Set([TILE.WALL, TILE.BREAKABLE, TILE.VAULT_DOOR, TILE.SECRET, TILE.CLASS_WALL, TILE.CHASM]);
const CROSSINGS = 2;

const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

function bfs(map, sx, sy, blocked, diagonal = false) {
    const dirs = diagonal
        ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
        : [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const seen = new Set([`${sx},${sy}`]);
    const q = [[sx, sy]];
    while (q.length) {
        const [x, y] = q.pop();
        for (const [dx, dy] of dirs) {
            const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
            if (seen.has(k) || !map[ny] || map[ny][nx] === undefined) continue;
            const t = map[ny][nx];
            if (WALKABLE_BLOCKERS.has(t) || blocked.has(t)) continue;
            seen.add(k); q.push([nx, ny]);
        }
    }
    return seen;
}

function placeIslands(g, count, minSize, maxSize, existing) {
    const out = [];
    for (let tries = 0; tries < 400 && out.length < count; tries++) {
        const w = rnd(minSize, maxSize), h = rnd(minSize, maxSize);
        const x = rnd(3, g.mapWidth - w - 4), y = rnd(3, g.mapHeight - h - 4);
        const clash = [...existing, ...out].some(r => x < r.x + r.w + 3 && x + w + 3 > r.x && y < r.y + r.h + 3 && y + h + 3 > r.y);
        if (clash) continue;
        out.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    }
    return out;
}

// L-shaped bridge from a's centre to b's centre. Returns the chasm tiles it turned into floor, in order.
function carveBridge(g, a, b, wide) {
    const carved = [];
    const cells = [];
    const horizFirst = Math.random() < 0.5;
    let x = a.cx, y = a.cy;
    const stepTo = (tx, ty) => {
        while (x !== tx || y !== ty) {
            if (x !== tx) x += Math.sign(tx - x); else y += Math.sign(ty - y);
            cells.push([x, y]);
        }
    };
    if (horizFirst) { stepTo(b.cx, a.cy); stepTo(b.cx, b.cy); } else { stepTo(a.cx, b.cy); stepTo(b.cx, b.cy); }
    for (const [cx, cy] of cells) {
        if (g.map[cy][cx] === TILE.CHASM) { g.map[cy][cx] = TILE.FLOOR; carved.push([cx, cy]); }
        if (wide) {
            const ox = horizFirst ? 0 : 1, oy = horizFirst ? 1 : 0;
            const wx = cx + ox, wy = cy + oy;
            if (g.map[wy] && g.map[wy][wx] === TILE.CHASM && wx > 1 && wy > 1 && wx < g.mapWidth - 2 && wy < g.mapHeight - 2) g.map[wy][wx] = TILE.FLOOR;
        }
    }
    return carved;
}

function inIsland(r, x, y) {
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

function randomIslandTile(g, r) {
    for (let i = 0; i < 20; i++) {
        const x = r.x + 1 + Math.floor(Math.random() * Math.max(1, r.w - 2));
        const y = r.y + 1 + Math.floor(Math.random() * Math.max(1, r.h - 2));
        if (g.map[y][x] === TILE.FLOOR && !(g.player.x === x && g.player.y === y) && !(g.stairs.x === x && g.stairs.y === y)
            && !g.enemies.some(e => e.x === x && e.y === y) && !g.chests.some(c => c.x === x && c.y === y)) return { x, y };
    }
    return null;
}

// One attempt; returns null when the layout fails validation (the caller retries).
function tryGenerate(g) {
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) {
        g.map[y][x] = (x >= 1 && y >= 1 && x < g.mapWidth - 1 && y < g.mapHeight - 1) ? TILE.CHASM : TILE.WALL;
    }
    const main = placeIslands(g, rnd(5, 8), 5, 9, []);
    if (main.length < 5) return null;
    const vault = placeIslands(g, 1, 4, 5, main)[0];
    if (!vault) return null;
    for (const r of [...main, vault]) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g.map[y][x] = TILE.FLOOR;

    // Spanning tree over the main islands (Prim, nearest first), then 1-2 extra loops.
    const dist = (a, b) => Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
    const inTree = [0], edges = [];
    while (inTree.length < main.length) {
        let best = null;
        for (const i of inTree) for (let j = 0; j < main.length; j++) {
            if (inTree.includes(j)) continue;
            const d = dist(main[i], main[j]);
            if (!best || d < best.d) best = { i, j, d };
        }
        inTree.push(best.j); edges.push([best.i, best.j]);
    }
    for (const [i, j] of edges) carveBridge(g, main[i], main[j], Math.random() < 0.3);
    const loopBridges = [];
    const loops = rnd(1, 2);
    for (let n = 0, tries = 0; n < loops && tries < 30; tries++) {
        const i = Math.floor(Math.random() * main.length), j = Math.floor(Math.random() * main.length);
        if (i === j || edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) continue;
        edges.push([i, j]); loopBridges.push(carveBridge(g, main[i], main[j], false)); n++;
    }

    // Hops from the start island; the stairs go on the farthest.
    const adj = main.map(() => []);
    for (const [i, j] of edges) { adj[i].push(j); adj[j].push(i); }
    const hops = main.map(() => Infinity); hops[0] = 0;
    const q = [0];
    while (q.length) { const i = q.shift(); for (const j of adj[i]) if (hops[j] === Infinity) { hops[j] = hops[i] + 1; q.push(j); } }
    let far = 1;
    for (let i = 1; i < main.length; i++) if (hops[i] > hops[far]) far = i;
    const start = main[0], goal = main[far];

    g.player.x = g.player.visualX = start.cx; g.player.y = g.player.visualY = start.cy;
    g.stairs = { x: goal.cx, y: goal.cy };
    g.map[goal.cy][goal.cx] = TILE.STAIRS;

    // The vault island hangs off its nearest main island by one cracked, 1-wide bridge.
    let near = main[0];
    for (const r of main) if (dist(r, vault) < dist(near, vault)) near = r;
    const vb = carveBridge(g, near, vault, false);
    const entry = vb.filter(([x, y]) => !inIsland(vault, x, y)).pop();
    if (!entry) return null;
    const cracks = {};
    g.map[entry[1]][entry[0]] = TILE.CRACKED; cracks[`${entry[0]},${entry[1]}`] = CROSSINGS;

    // The vault must be unreachable without crossing a cracked tile (diagonals included).
    const noCrack = new Set([TILE.CRACKED]);
    if (bfs(g.map, start.cx, start.cy, noCrack, true).has(`${vault.cx},${vault.cy}`)) return null;
    if (!bfs(g.map, start.cx, start.cy, noCrack).has(`${goal.cx},${goal.cy}`)) return null;

    // 1-2 more cracked tiles, only on loop bridges that are never the sole way to the stairs.
    for (const bridge of loopBridges) {
        if (!bridge.length) continue;
        const [x, y] = bridge[bridge.length >> 1];
        if (g.map[y][x] !== TILE.FLOOR) continue;
        g.map[y][x] = TILE.CRACKED;
        if (bfs(g.map, start.cx, start.cy, noCrack).has(`${goal.cx},${goal.cy}`)) cracks[`${x},${y}`] = CROSSINGS;
        else g.map[y][x] = TILE.FLOOR;
    }
    g.floorState = { cracks, breaking: [] };
    return { main, vault, start, goal };
}

export const span = {
    id: 'span',
    name: 'Sundered Span',
    icon: '🌉',
    rule: 'Bridges over a chasm. Anything pushed off an edge falls.',
    counter: 'Knock foes off the bridges. Cracked bridges break after two crossings.',
    minDepth: 2,
    weight: 12,
    blastPush: true,
    fallDamage: 0.2,

    generate(g) {
        let layout = null;
        for (let i = 0; i < 40 && !layout; i++) layout = tryGenerate(g);
        if (!layout) throw new Error('Sundered Span: no valid layout');
        const { main, vault, start } = layout;
        g.spawnChest(vault.cx, vault.cy);
        for (const r of main) {
            if (r === start) continue;
            const count = rnd(1, 3) + (g.level > 5 ? 1 : 0);
            for (let i = 0; i < count; i++) { const t = randomIslandTile(g, r); if (t) g.spawnEnemy(t.x, t.y); }
            if (Math.random() < 0.4) { const t = randomIslandTile(g, r); if (t) g.placeDestructible(t.x, t.y, Math.random() < 0.5 ? 'barrel' : 'crate'); }
            if (Math.random() < 0.25) { const t = randomIslandTile(g, r); if (t) g.spawnChest(t.x, t.y); }
        }
        const mid = main.filter(r => r !== start && !(g.stairs.x >= r.x && g.stairs.x < r.x + r.w && g.stairs.y >= r.y && g.stairs.y < r.y + r.h));
        if (mid.length) { const t = randomIslandTile(g, mid[Math.floor(Math.random() * mid.length)]); if (t) g.spawnShrine(t.x, t.y); }
    },

    onEnter(g, actor) {
        const k = `${actor.x},${actor.y}`;
        const cracks = g.floorState.cracks || {};
        if (g.map[actor.y][actor.x] !== TILE.CRACKED || !(cracks[k] > 0)) return;
        // Only the party's leader wears a crack; followers trailing behind would otherwise strand it.
        const leader = g.getActiveLeader ? g.getActiveLeader() : g.player;
        if (actor !== leader && (actor === g.player || (g.allies || []).includes(actor))) return;
        cracks[k]--;
        if (cracks[k] === 0) {
            (g.floorState.breaking = g.floorState.breaking || []).push({ key: k, name: actor === g.player ? 'you' : actor.name });
            if (g.fog[actor.y] && g.fog[actor.y][actor.x] === 2) g.logMessage('The cracked bridge groans...', 'log-system');
        }
    },

    onTurn(g) {
        const breaking = g.floorState.breaking || [];
        if (!breaking.length) return;
        const occupied = (x, y) => (g.player.x === x && g.player.y === y)
            || g.enemies.some(e => !e.dying && e.x === x && e.y === y)
            || (g.allies || []).some(a => a.x === x && a.y === y);
        g.floorState.breaking = breaking.filter(b => {
            const [x, y] = b.key.split(',').map(Number);
            if (occupied(x, y)) return true;
            g.map[y][x] = TILE.CHASM;
            delete g.floorState.cracks[b.key];
            if (g.fog[y] && g.fog[y][x] === 2) {
                g.logMessage(`The bridge crumbles behind ${b.name}!`, 'log-system');
                g.triggerCameraShake(6, 160);
            }
            return false;
        });
        if (g.drawMinimap) g.drawMinimap();
    },

    // Melee foes keep off edge tiles unless they are right next to their target.
    pathCost(g, actor, x, y) {
        if (actor === g.player || actor.type || actor.ai === 'ranged') return 0;
        const t = g.map[y][x];
        if (t === TILE.CHASM) return 0;
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g.map[y + dy] && g.map[y + dy][x + dx] === TILE.CHASM);
        if (!edge) return 0;
        const target = g.getActiveLeader ? g.getActiveLeader() : g.player;
        if (target && Math.max(Math.abs(target.x - x), Math.abs(target.y - y)) <= 1) return 0;
        return 2;
    },

    hud(g) {
        const n = Object.keys(g.floorState.cracks || {}).filter(k => { const [x, y] = k.split(',').map(Number); return g.map[y][x] === TILE.CRACKED; }).length;
        return `Cracked bridges: ${n}`;
    },
};
