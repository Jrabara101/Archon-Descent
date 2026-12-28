// Small helpers the guardian modules share. Plain functions over the engine `g`.
import { TILE } from '../terrain.js';

export const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
export const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const key = (x, y) => `${x},${y}`;

const NOT_FOR_STANDING = new Set([TILE.WALL, TILE.STAIRS, TILE.BREAKABLE, TILE.VAULT_DOOR, TILE.SECRET, TILE.CLASS_WALL]);

// Walls, objects and the stairs: nothing slides, is pulled or walks through these in a guardian fight.
export function solidAt(g, x, y) {
    const t = g.map[y] && g.map[y][x];
    return t === undefined || NOT_FOR_STANDING.has(t);
}

export function occupied(g, x, y, except = null) {
    const at = a => a !== except && a.x === x && a.y === y;
    return at(g.player) || g.enemies.some(e => !e.dying && at(e)) || (g.allies || []).some(at)
        || g.chests.some(c => !c.opened && at(c)) || g.shrines.some(at);
}

// Tiles from (x, y) in one direction until something solid. `end` is what stopped it: 'object', 'wall' or null (ran out).
export function lineOut(g, x, y, dx, dy, max) {
    const tiles = [];
    for (let i = 1; i <= max; i++) {
        const nx = x + dx * i, ny = y + dy * i;
        const pinched = dx && dy && solidAt(g, nx, ny - dy) && solidAt(g, nx - dx, ny);
        if (solidAt(g, nx, ny) || pinched) return { tiles, end: !pinched && g.map[ny] && g.map[ny][nx] === TILE.BREAKABLE ? 'object' : 'wall', at: { x: nx, y: ny } };
        tiles.push({ x: nx, y: ny });
    }
    return { tiles, end: null, at: null };
}

// The standing party members (the hero, and companions on their feet).
export const partyOf = g => [g.player, ...(g.allies || []).filter(a => a.type === 'companion' && !a.down)].filter(a => a.hp > 0);

// A step's answer while a guardian prepares: it stays put, but still strikes a target right beside it.
export const holdsStill = (g, boss, target) => !(cheb(boss, target) <= 1 && g.hasClearLine(boss.x, boss.y, target.x, target.y));

// Can the actor reach a tile outside `danger` in one step (or by standing still)?
export function safeStepExists(g, actor, danger) {
    if (!danger.has(key(actor.x, actor.y))) return true;
    return DIRS8.some(([dx, dy]) => {
        const x = actor.x + dx, y = actor.y + dy;
        if (solidAt(g, x, y) || occupied(g, x, y, actor) || danger.has(key(x, y))) return false;
        return !(dx && dy && solidAt(g, x, actor.y) && solidAt(g, actor.x, y));
    });
}

// Can the target still walk 4 tiles away with these spots closed?
export function hasWayOut(g, target, closed) {
    const seen = new Set([key(target.x, target.y)]), queue = [target];
    while (queue.length) {
        const c = queue.shift();
        if (cheb(c, target) >= 4) return true;
        for (const [dx, dy] of DIRS8) {
            const x = c.x + dx, y = c.y + dy, k = key(x, y);
            if (seen.has(k) || closed.has(k) || solidAt(g, x, y)) continue;
            if (dx && dy && (solidAt(g, x, c.y) || closed.has(key(x, c.y))) && (solidAt(g, c.x, y) || closed.has(key(c.x, y)))) continue;
            seen.add(k); queue.push({ x, y });
        }
    }
    return false;
}

// Whoever the player steers: the hero, and a companion in the lead.
export function steered(g) {
    const lead = g.getActiveLeader && g.getActiveLeader();
    return lead && lead !== g.player ? [g.player, lead] : [g.player];
}
export const allCanStep = (g, danger) => steered(g).every(a => safeStepExists(g, a, danger));

// Ground a guardian may change mid-fight: plain floor, nobody on it, not the stairs or beside them.
export function canLay(g, x, y, except = null) {
    return !!g.map[y] && g.map[y][x] === TILE.FLOOR && !occupied(g, x, y, except) && !(g.stairs && cheb({ x, y }, g.stairs) <= 1);
}

// Lay `tile` and remember it on the guardian. Over the cap, the oldest turn back to floor.
export function layTiles(g, boss, tiles, tile, cap, except = null) {
    const laid = boss.gs.laid = (boss.gs.laid || []).filter(k => { const [x, y] = k.split(',').map(Number); return g.map[y][x] === tile; });
    let n = 0;
    for (const { x, y } of tiles) if (canLay(g, x, y, except)) { g.map[y][x] = tile; laid.push(key(x, y)); n++; }
    while (laid.length > cap) { const [x, y] = laid.shift().split(',').map(Number); g.map[y][x] = TILE.FLOOR; }
    return n;
}

// Put an actor on a free tile it was moved to; the tile applies once and starts no slide.
export function moveTo(g, actor, x, y) {
    actor.path = [];
    actor.x = x; actor.y = y;
    g.enterTile(actor);
}

// A guardian's own move ends on the hero's snare like any step would. True when one sprang.
export function snared(g, boss) {
    const before = g.playerTraps.length;
    g.checkPlayerTrapTrigger(boss);
    return g.playerTraps.length < before;
}

export const HEAL_CAP = 0.3; // share of max HP a guardian can heal over a whole fight
export const healRoom = boss => Math.max(0, Math.min(boss.maxHp - boss.hp, Math.floor(boss.maxHp * HEAL_CAP) - (boss.gs.healed || 0)));

// Drag an actor along the line to `by`, up to `max` tiles. It stops before anything solid, a chasm or someone else.
// Returns the tiles it passed over.
export function dragTo(g, by, actor, max) {
    const passed = [];
    let at = { x: actor.x, y: actor.y };
    for (const t of g.traceLine(actor.x, actor.y, by.x, by.y).slice(0, max)) {
        if (solidAt(g, t.x, t.y) || g.map[t.y][t.x] === TILE.CHASM || occupied(g, t.x, t.y, actor)) break;
        passed.push(at); at = t;
    }
    if (passed.length) moveTo(g, actor, at.x, at.y);
    return passed;
}

// A servant bound to the guardian: it fades when its master falls, and carries no loot of its own.
export function bind(g, x, y, look, stats) {
    g.enemies.push({
        x, y, visualX: x, visualY: y, ...look, hp: stats.hp, maxHp: stats.hp, ghostHp: stats.hp, atk: stats.atk, def: stats.def, xpReward: stats.xp,
        ai: 'melee', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostDelay: 0, dying: false, deathTimer: 0, boundToBoss: true,
    });
}
export const servants = g => g.enemies.filter(e => e.boundToBoss && !e.dying && e.hp > 0);

export const square = (at, r) => { const out = []; for (let y = at.y - r; y <= at.y + r; y++) for (let x = at.x - r; x <= at.x + r; x++) out.push({ x, y }); return out; };

// The arena's pillars (crates and barrels), in order around the ring.
export function pillars(g, cx, cy) {
    return g.destructibles.filter(d => d.type === 'crate' || d.type === 'barrel')
        .sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
}
