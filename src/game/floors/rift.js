// Rift Isles (spec floor 6): sealed rooms with no corridors, joined by paired rift pads.
// One pair is unstable and moves its far end every 12 turns; a one-way pad leads to a relic isle.
import { TILE } from '../terrain.js';
import { AStar } from '../astar.js';

export const RIFT_SHAPES = ['diamond', 'circle', 'triangle', 'square', 'star', 'cross', 'hex', 'bar', 'ring', 'chevron', 'plus', 'moon'];
export const RIFT_COLORS = ['#38bdf8', '#f472b6', '#a3e635', '#facc15', '#c084fc', '#fb923c', '#2dd4bf', '#f87171', '#e2e8f0', '#818cf8', '#4ade80', '#fda4af'];
const RESHUFFLE_TURNS = 12;
const WARN_TURNS = 2;

const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const key = (x, y) => `${x},${y}`;
const parse = k => k.split(',').map(Number);

function placeRooms(g, count) {
    const rooms = [];
    for (let tries = 0; tries < 600 && rooms.length < count; tries++) {
        const w = rnd(7, 10), h = rnd(7, 10);
        const x = rnd(2, g.mapWidth - w - 3), y = rnd(2, g.mapHeight - h - 3);
        if (rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
        rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
    }
    return rooms;
}

function isFreeFor(g, x, y, pads) {
    if (!g.map[y] || g.map[y][x] !== TILE.FLOOR) return false;
    if ((g.player.x === x && g.player.y === y) || (g.stairs && g.stairs.x === x && g.stairs.y === y)) return false;
    if (g.enemies.some(e => !e.dying && e.x === x && e.y === y) || (g.allies || []).some(a => a.x === x && a.y === y)) return false;
    if (g.chests.some(c => c.x === x && c.y === y) || (g.shrines || []).some(s => s.x === x && s.y === y)) return false;
    // keep pads apart so stepping off one never lands on another
    for (const k of Object.keys(pads)) { const [px, py] = parse(k); if (Math.max(Math.abs(px - x), Math.abs(py - y)) <= 1) return false; }
    return true;
}

function freeTileIn(g, r, pads) {
    for (let i = 0; i < 80; i++) {
        const x = r.x + 1 + Math.floor(Math.random() * (r.w - 2)), y = r.y + 1 + Math.floor(Math.random() * (r.h - 2));
        if (isFreeFor(g, x, y, pads)) return { x, y };
    }
    return null;
}

function roomIndexAt(rooms, x, y) {
    return rooms.findIndex(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}

function tryGenerate(g) {
    for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) g.map[y][x] = TILE.WALL;
    const rooms = placeRooms(g, rnd(6, 9));
    if (rooms.length < 6) return null;
    let isleRoom = null;
    for (let tries = 0; tries < 300 && !isleRoom; tries++) {
        const w = 5, h = 5, x = rnd(2, g.mapWidth - w - 3), y = rnd(2, g.mapHeight - h - 3);
        if (rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
        isleRoom = { x, y, w, h, cx: x + 2, cy: y + 2, isle: true };
    }
    if (!isleRoom) return null;
    for (const r of [...rooms, isleRoom]) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g.map[y][x] = TILE.FLOOR;

    // Pair graph: a random spanning tree over the rooms, then 1-2 extra pairs (the first is unstable).
    const edges = [];
    for (let i = 1; i < rooms.length; i++) edges.push([Math.floor(Math.random() * i), i]);
    const treeCount = edges.length;
    const extra = rnd(1, 2);
    for (let n = 0, tries = 0; n < extra && tries < 40; tries++) {
        const a = Math.floor(Math.random() * rooms.length), b = Math.floor(Math.random() * rooms.length);
        if (a === b || edges.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) continue;
        edges.push([a, b]); n++;
    }
    if (edges.length === treeCount) return null;

    // Start in room 0; the stairs go in the room farthest by tree hops.
    const adj = rooms.map(() => []);
    edges.slice(0, treeCount).forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
    const hops = rooms.map(() => Infinity); hops[0] = 0;
    const q = [0];
    while (q.length) { const i = q.shift(); for (const j of adj[i]) if (hops[j] === Infinity) { hops[j] = hops[i] + 1; q.push(j); } }
    let far = 1;
    for (let i = 1; i < rooms.length; i++) if (hops[i] > hops[far]) far = i;
    g.player.x = g.player.visualX = rooms[0].cx; g.player.y = g.player.visualY = rooms[0].cy;
    g.stairs = { x: rooms[far].cx, y: rooms[far].cy };
    g.map[g.stairs.y][g.stairs.x] = TILE.STAIRS;

    const pads = {};
    let pair = 0;
    for (const [a, b] of edges) {
        const pa = freeTileIn(g, rooms[a], pads); if (!pa) return null;
        pads[key(pa.x, pa.y)] = { to: null, pair, shape: RIFT_SHAPES[pair], color: RIFT_COLORS[pair] };
        const pb = freeTileIn(g, rooms[b], pads); if (!pb) return null;
        pads[key(pb.x, pb.y)] = { to: key(pa.x, pa.y), pair, shape: RIFT_SHAPES[pair], color: RIFT_COLORS[pair] };
        pads[key(pa.x, pa.y)].to = key(pb.x, pb.y);
        pair++;
    }
    const unstable = treeCount; // the first extra pair

    // One-way pad to the relic isle, and the isle's own one-way pad home to the start room.
    const fromRoom = 1 + Math.floor(Math.random() * (rooms.length - 1));
    const out = freeTileIn(g, rooms[fromRoom], pads), land = freeTileIn(g, isleRoom, pads);
    if (!out || !land) return null;
    pads[key(out.x, out.y)] = { to: key(land.x, land.y), pair, shape: RIFT_SHAPES[pair], color: RIFT_COLORS[pair], oneWay: true, toIsle: true };
    pair++;
    const homePad = freeTileIn(g, isleRoom, { ...pads, [key(land.x, land.y)]: {} });
    const homeLand = freeTileIn(g, rooms[0], pads);
    if (!homePad || !homeLand) return null;
    pads[key(homePad.x, homePad.y)] = { to: key(homeLand.x, homeLand.y), pair, shape: RIFT_SHAPES[pair], color: RIFT_COLORS[pair], oneWay: true };
    pair++;
    for (const k of Object.keys(pads)) { const [x, y] = parse(k); g.map[y][x] = TILE.RIFT; }

    g.floorState = { rooms: [...rooms, isleRoom], pads, unstable, reshuffleIn: RESHUFFLE_TURNS, found: [], pairs: pair, isle: rooms.length };
    return { rooms, isleRoom, land };
}

// The room-to-room step toward a target room, through pads (one-way pads only in their direction).
function nextPadToward(g, fromRoom, toRoom) {
    const s = g.floorState;
    const links = Object.entries(s.pads).map(([k, p]) => ({ k, from: roomIndexAt(s.rooms, ...parse(k)), to: roomIndexAt(s.rooms, ...parse(p.to)) }));
    const prev = new Map([[fromRoom, null]]);
    const q = [fromRoom];
    while (q.length) {
        const r = q.shift();
        if (r === toRoom) break;
        for (const l of links) if (l.from === r && !prev.has(l.to)) { prev.set(l.to, { room: r, pad: l.k }); q.push(l.to); }
    }
    if (!prev.has(toRoom)) return null;
    let step = toRoom, pad = null;
    while (prev.get(step)) { pad = prev.get(step).pad; step = prev.get(step).room; }
    return pad;
}

export const rift = {
    id: 'rift',
    name: 'Rift Isles',
    icon: '🌀',
    rule: 'Sealed rooms joined only by rift pads. Step on a pad to arrive at its pair.',
    counter: 'Learn the links. One pair shifts its destination every 12 turns.',
    minDepth: 6,
    weight: 8,

    generate(g) {
        let layout = null;
        for (let i = 0; i < 40 && !layout; i++) layout = tryGenerate(g);
        if (!layout) throw new Error('Rift Isles: no valid layout');
        const { rooms } = layout;
        rooms.forEach((r, i) => {
            g.spawnTorchAt(r.x, r.y - 1);
            if (i === 0) return;
            const s = g.floorState;
            for (let k = rnd(1, 3) + (g.level > 7 ? 1 : 0); k > 0; k--) { const t = freeTileIn(g, r, s.pads); if (t) g.spawnEnemy(t.x, t.y); }
            if (Math.random() < 0.3) { const t = freeTileIn(g, r, s.pads); if (t) g.spawnChest(t.x, t.y); }
            if (Math.random() < 0.3) { const t = freeTileIn(g, r, s.pads); if (t) g.placeDestructible(t.x, t.y, Math.random() < 0.4 ? 'barrel' : 'crate'); }
        });
        const isle = layout.isleRoom;
        const relicAt = freeTileIn(g, isle, g.floorState.pads) || { x: isle.cx, y: isle.cy };
        g.dropRelicAt(relicAt.x, relicAt.y);
    },

    roomAt(g, x, y) {
        return roomIndexAt(g.floorState.rooms || [], x, y);
    },

    onEnter(g, actor) {
        const s = g.floorState;
        const from = key(actor.x, actor.y);
        const pad = s.pads && s.pads[from];
        if (!pad || g.map[actor.y][actor.x] !== TILE.RIFT) return;
        const [tx, ty] = parse(pad.to);
        const taken = (g.player.x === tx && g.player.y === ty) || g.enemies.some(e => !e.dying && e.x === tx && e.y === ty)
            || (g.allies || []).some(a => a !== actor && a.x === tx && a.y === ty);
        const seen = (x, y) => g.fog[y] && g.fog[y][x] === 2;
        if (taken) {
            if (actor === g.player) g.logMessage('The rift flickers: something blocks the other side.', 'log-system');
            return;
        }
        const wasSeen = seen(actor.x, actor.y);
        actor.x = tx; actor.y = ty;
        actor.visualX = tx; actor.visualY = ty;
        if (actor.path) actor.path = [];
        if (actor === g.player || actor.type === 'companion') {
            if (!s.found.includes(pad.pair)) s.found.push(pad.pair);
        }
        if (g.spawnShards) g.spawnShards(tx, ty, pad.color);
        if (actor === g.player) {
            g.logMessage(pad.oneWay ? 'The rift carries you somewhere far away...' : 'You step through the rift.', 'log-system');
            if (g.focusCamera) g.focusCamera({ immediate: true, silent: true });
        } else if (wasSeen || seen(tx, ty)) {
            g.logMessage(`${actor.name} steps through a rift.`, 'log-combat-enemy');
        }
    },

    onTurn(g) {
        const s = g.floorState;
        s.reshuffleIn = (s.reshuffleIn ?? RESHUFFLE_TURNS) - 1;
        if (s.reshuffleIn === WARN_TURNS) g.logMessage('An unstable rift flickers. It will shift soon.', 'log-system');
        if (s.reshuffleIn > 0) return;
        // Move the far end of the unstable pair to another room.
        const ends = Object.entries(s.pads).filter(([, p]) => p.pair === s.unstable);
        if (ends.length !== 2) { s.reshuffleIn = RESHUFFLE_TURNS; return; }
        const [[ka, pa], [kb]] = Math.random() < 0.5 ? ends : [ends[1], ends[0]];
        const [bx, by] = parse(kb);
        const occupied = (g.player.x === bx && g.player.y === by) || g.enemies.some(e => !e.dying && e.x === bx && e.y === by) || (g.allies || []).some(a => a.x === bx && a.y === by);
        if (occupied) { s.reshuffleIn = 1; return; }
        const roomA = roomIndexAt(s.rooms, ...parse(ka)), roomB = roomIndexAt(s.rooms, bx, by);
        const choices = s.rooms.map((r, i) => i).filter(i => i !== roomA && i !== roomB && i < s.isle);
        const others = { ...s.pads }; delete others[kb];
        let spot = null;
        for (let n = 0; n < 20 && !spot && choices.length; n++) spot = freeTileIn(g, s.rooms[choices[Math.floor(Math.random() * choices.length)]], others);
        s.reshuffleIn = RESHUFFLE_TURNS;
        if (!spot) return;
        const data = s.pads[kb];
        delete s.pads[kb];
        g.map[by][bx] = TILE.FLOOR;
        const nk = key(spot.x, spot.y);
        s.pads[nk] = { ...data };
        pa.to = nk;
        g.map[spot.y][spot.x] = TILE.RIFT;
        s.found = s.found.filter(p => p !== s.unstable);
        g.logMessage('The unstable rift shifts to a new destination.', 'log-system');
        if (g.drawMinimap) g.drawMinimap();
    },

    // Pads cost extra as stepping stones so nobody wanders onto one by accident.
    pathCost(g, actor, x, y) {
        return g.map[y][x] === TILE.RIFT ? 5 : 0;
    },

    // Foes chase through pads: melee foes walk to the right pad; ranged foes hold their room.
    enemyTurn(g, enemy, target) {
        if (!enemy.aware || enemy.isBoss) return false;
        const s = g.floorState;
        const er = roomIndexAt(s.rooms, enemy.x, enemy.y), tr = roomIndexAt(s.rooms, target.x, target.y);
        if (er < 0 || tr < 0 || er === tr) return false;
        if (enemy.ai === 'ranged') return true;
        const padKey = nextPadToward(g, er, tr);
        if (!padKey) return true;
        const [px, py] = parse(padKey);
        const blockers = g.enemies.filter(e => !e.dying && e !== enemy).concat(g.allies);
        const path = AStar.findPath(g.map, g.mapWidth, g.mapHeight, enemy, { x: px, y: py }, blockers, null, undefined,
            { allowDiagonal: true, isCornerSolid: (x, y) => g.isDiagonalCornerSolid(x, y) });
        const next = path[0];
        if (next && !(next.x === g.player.x && next.y === g.player.y)) {
            enemy.x = next.x; enemy.y = next.y;
            g.enterTile(enemy);
        }
        return true;
    },

    hud(g) {
        const s = g.floorState;
        if ((s.reshuffleIn ?? RESHUFFLE_TURNS) <= WARN_TURNS) return `Rift shifts in ${s.reshuffleIn}`;
        return `Links found ${s.found.length}/${s.pairs}`;
    },
};
