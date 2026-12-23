// The Collapse (spec floor 2): a chain of rooms along one axis. From turn 6 the floor crumbles
// from the entrance toward the stairs, one line at a time; cracking lines show ahead of the front.
import { TILE } from '../terrain.js';
import { AStar } from '../astar.js';

export const START_TURN = 6;   // the first line falls on this turn
export const FRONT_EVERY = 2;  // turns per collapsed line
export const BAND = 2;         // lines shown cracking ahead of the front
const FLEE_RANGE = 3;          // foes this close to the front run ahead of it
const FLYING = ['fire_elemental', 'void_archon'];

const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const axisOf = (s, p) => (s.axis === 'x' ? p.x : p.y);
const crossOf = (s, p) => (s.axis === 'x' ? p.y : p.x);
const toXY = (s, a, b) => (s.axis === 'x' ? { x: a, y: b } : { x: b, y: a });
const isFlying = e => FLYING.includes(e.codexKey) || FLYING.includes(e.nativeKey);

// The lines (axis coordinates) shown cracking: the next BAND lines, from 2 turns before they start to fall.
export function crackingLines(s) {
    if (!s || s.turn < START_TURN - BAND * FRONT_EVERY) return [];
    const out = [];
    for (let i = 0; i < BAND; i++) if (s.front + i < s.stopAt) out.push(s.front + i);
    return out;
}

function tryGenerate(g) {
    const s = { axis: Math.random() < 0.5 ? 'x' : 'y', turn: 0 };
    const set = (a, b, t) => { const p = toXY(s, a, b); g.map[p.y][p.x] = t; };
    const carve = (a0, a1, b0, b1) => { for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) set(a, b, TILE.FLOOR); };

    const rooms = [];
    for (let cursor = 2; rooms.length < 8;) {
        const len = rnd(5, 8), wid = rnd(7, 11);
        if (cursor + len - 1 > 57) break;
        const mid = 30 + rnd(-4, 4), b0 = mid - (wid >> 1);
        rooms.push({ a0: cursor, a1: cursor + len - 1, b0, b1: b0 + wid - 1, ca: cursor + (len >> 1), cb: mid });
        cursor += len + rnd(2, 3);
    }
    if (rooms.length < 5) return null;
    rooms.forEach(r => carve(r.a0, r.a1, r.b0, r.b1));
    // 2-wide corridors through the shared cross range of each pair of rooms
    for (let i = 1; i < rooms.length; i++) {
        const p = rooms[i - 1], r = rooms[i];
        const lo = Math.max(p.b0 + 1, r.b0 + 1), hi = Math.min(p.b1 - 1, r.b1 - 1);
        if (hi < lo) return null;
        const b = lo + Math.floor(Math.random() * (hi - lo + 1));
        carve(p.a1 + 1, r.a0 - 1, b, Math.min(b + 1, hi));
    }
    // Side pockets with a chest: 50% per middle room, at least two in all
    const middle = rooms.slice(1, -1);
    const pick = middle.filter(() => Math.random() < 0.5);
    for (const r of middle) if (pick.length < 2 && !pick.includes(r)) pick.push(r);
    const chests = [];
    for (const r of pick) {
        const side = Math.random() < 0.5 ? -1 : 1, reach = rnd(3, 5);
        const edge = side < 0 ? r.b0 - 1 : r.b1 + 1;
        const pc = edge + side * (reach + 1); // pocket centre on the cross axis
        if (pc - 1 < 2 || pc + 1 > 57) continue;
        for (let k = 0; k < reach; k++) set(r.ca, edge + side * k, TILE.FLOOR);
        carve(r.ca - 1, r.ca + 1, pc - 1, pc + 1);
        chests.push(toXY(s, r.ca, pc));
    }
    if (chests.length < 2) return null;

    const first = rooms[0], last = rooms[rooms.length - 1];
    const start = toXY(s, first.ca, first.cb), stairs = toXY(s, last.ca, last.cb);
    g.player.x = g.player.visualX = start.x; g.player.y = g.player.visualY = start.y;
    g.stairs = stairs; g.map[stairs.y][stairs.x] = TILE.STAIRS;
    for (const c of chests) g.spawnChest(c.x, c.y);
    rooms.forEach((r, i) => {
        const t = toXY(s, r.a0, r.b0 - 1); g.spawnTorchAt(t.x, t.y);
        if (i === 0 || i === rooms.length - 1) return;
        for (let n = rnd(1, 3) + (g.level > 6 ? 1 : 0); n > 0; n--) {
            const p = toXY(s, rnd(r.a0 + 1, r.a1 - 1), rnd(r.b0 + 1, r.b1 - 1));
            if (g.map[p.y][p.x] === TILE.FLOOR && !g.enemies.some(e => e.x === p.x && e.y === p.y)) g.spawnEnemy(p.x, p.y);
        }
    });
    Object.assign(s, { front: first.a0, stopAt: last.a0, roomCount: rooms.length });
    g.floorState = s;
    return true;
}

// One line gives way: floor becomes chasm, what lay on it is lost, and whoever stood on it falls.
function collapseLine(g, line) {
    const s = g.floorState;
    const onLine = p => p && axisOf(s, p) === line;
    for (let b = 0; b < g.mapHeight; b++) {
        const { x, y } = toXY(s, line, b);
        const t = g.map[y] && g.map[y][x];
        if (t === undefined || t === TILE.WALL || t === TILE.CHASM || t === TILE.STAIRS) continue;
        if (t === TILE.BREAKABLE) { const i = g.destructibles.findIndex(d => d.x === x && d.y === y); if (i >= 0) g.destructibles.splice(i, 1); }
        g.map[y][x] = TILE.CHASM;
    }
    const gone = p => onLine(p) && g.map[p.y] && g.map[p.y][p.x] === TILE.CHASM;
    g.chests = g.chests.filter(c => !gone(c));
    g.shrines = g.shrines.filter(c => !gone(c));
    g.itemsOnGround = g.itemsOnGround.filter(c => !gone(c));
    g.captives = (g.captives || []).filter(c => !gone(c));

    for (const e of g.enemies) {
        if (e.dying || e.hp <= 0 || !gone(e) || isFlying(e)) continue;
        g.fallIntoChasm(e, e.x, e.y, 'the collapse');
    }
    const leader = (g.getActiveLeader && g.getActiveLeader()) || g.player;
    if (gone(g.player) || gone(leader)) {
        g.dropPartyToNextFloor('The floor gives way beneath you!');
        return;
    }
    for (const a of g.allies || []) if (gone(a) && !a.down) g.fallIntoChasm(a, a.x, a.y, 'the collapse');
    g.triggerCameraShake(4, 140);
    if (!s.warned) { s.warned = true; g.logMessage('The floor behind you crumbles into the dark!', 'log-combat-enemy'); }
}

export const collapse = {
    id: 'collapse',
    name: 'The Collapse',
    icon: '🪨',
    rule: 'The floor crumbles behind you, from the entrance toward the stairs.',
    counter: 'Keep moving. Side pockets hold loot, if you dare the detour.',
    minDepth: 3,
    weight: 8,
    fallDamage: 0.2,
    noBlackMarket: true,
    crackingLines,

    generate(g) {
        for (let i = 0; i < 40; i++) {
            if (i > 0) g.clearFloorContents();
            if (tryGenerate(g)) return;
        }
        throw new Error('The Collapse: no valid layout');
    },

    onTurn(g) {
        const s = g.floorState;
        s.turn = (s.turn || 0) + 1;
        if (s.turn < START_TURN || (s.turn - START_TURN) % FRONT_EVERY !== 0 || s.front >= s.stopAt) return;
        const line = s.front;
        s.front++;
        collapseLine(g, line);
        if (g.drawMinimap) g.drawMinimap();
    },

    // Foes close to the front run ahead of it; flying foes do not care.
    enemyTurn(g, enemy) {
        const s = g.floorState;
        if (s.turn < START_TURN - 2 || isFlying(enemy) || enemy.isBoss) return false;
        const a = axisOf(s, enemy);
        if (a - s.front > FLEE_RANGE || a >= s.stopAt) return false;
        let goal = null;
        for (let d = 6; d >= 1 && !goal; d--) {
            let best = null;
            for (let b = 1; b < 59; b++) {
                const p = toXY(s, a + d, b);
                if (!g.map[p.y] || g.map[p.y][p.x] !== TILE.FLOOR) continue;
                if (!best || Math.abs(b - crossOf(s, enemy)) < Math.abs(crossOf(s, best) - crossOf(s, enemy))) best = p;
            }
            goal = best;
        }
        if (!goal) return false;
        const blockers = g.enemies.filter(e => !e.dying && e !== enemy).concat(g.allies);
        const path = AStar.findPath(g.map, g.mapWidth, g.mapHeight, enemy, goal, blockers, (x, y) => g.map[y][x] === TILE.VAULT_DOOR, undefined,
            { allowDiagonal: true, isCornerSolid: (x, y) => g.isDiagonalCornerSolid(x, y), tileCost: g.hazardPathCost(enemy) });
        if (path[0]) g.floorEnemyStep(enemy, path[0]);
        return true;
    },

    tileInfo(g, x, y) {
        const s = g.floorState, t = g.map[y][x];
        if (t === TILE.WALL || t === TILE.CHASM || !crackingLines(s).includes(axisOf(s, { x, y }))) return null;
        return { name: 'Crumbling floor', desc: 'Cracking. It falls into the chasm soon.' };
    },

    hud(g) {
        const s = g.floorState;
        if (s.turn < START_TURN) return `Collapse in ${START_TURN - s.turn}`;
        const leader = (g.getActiveLeader && g.getActiveLeader()) || g.player;
        const n = axisOf(s, leader) - s.front;
        return n <= 0 ? 'Front: under you!' : `Front: ${n} tile${n === 1 ? '' : 's'} behind`;
    },

    // Cracks and an amber edge on the tiles about to fall (the pulse stands still with Reduce Motion).
    renderOverlay(g, ctx, ox, oy, T) {
        const s = g.floorState, lines = crackingLines(s);
        if (!lines.length) return;
        const still = g.settings && g.settings.reduceMotion;
        const pulse = still ? 0.8 : 0.55 + 0.35 * Math.abs(Math.sin(Date.now() * 0.006));
        for (const line of lines) {
            for (let b = 0; b < g.mapHeight; b++) {
                const { x, y } = toXY(s, line, b);
                const t = g.map[y] && g.map[y][x];
                if (t === undefined || t === TILE.WALL || t === TILE.CHASM || !g.fog[y][x]) continue;
                const px = x * T + ox, py = y * T + oy;
                ctx.globalAlpha = line === s.front ? pulse : pulse * 0.6;
                ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2;
                ctx.strokeRect(px + 1, py + 1, T - 2, T - 2);
                ctx.strokeStyle = 'rgba(15, 10, 8, 0.9)'; ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(px + T * 0.1, py + T * 0.5); ctx.lineTo(px + T * 0.4, py + T * 0.35); ctx.lineTo(px + T * 0.6, py + T * 0.62); ctx.lineTo(px + T * 0.9, py + T * 0.45);
                ctx.moveTo(px + T * 0.4, py + T * 0.35); ctx.lineTo(px + T * 0.48, py + T * 0.08);
                ctx.stroke();
            }
        }
        ctx.globalAlpha = 1;
    },

    minimapOverlay(g, ctx, scale) {
        const s = g.floorState;
        ctx.fillStyle = '#f59e0b';
        for (const line of crackingLines(s)) {
            for (let b = 0; b < g.mapHeight; b += 2) {
                const { x, y } = toXY(s, line, b);
                if (!g.fog[y] || !g.fog[y][x] || g.map[y][x] === TILE.WALL) continue;
                ctx.fillRect(x * scale, y * scale, Math.max(1, scale - 1), Math.max(1, scale - 1));
            }
        }
    },
};
