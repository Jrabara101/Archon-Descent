// Small helpers the enemy modules share. Plain functions over the engine `g`.
import { TILE } from '../terrain.js';
import { DIRS8, canLay, cheb, key, lineOut, moveTo, occupied, solidAt } from '../guardians/shared.js';

export { DIRS8, canLay, cheb, key, moveTo, occupied, solidAt };

const DEADLY = new Set([TILE.CHASM, TILE.LAVA]);

// Can the actor, one step (or none) a turn, be off every mark as it strikes? `marks` are { x, y, turnsLeft }.
export function canEscape(g, actor, marks) {
    const due = new Map();
    for (const m of marks) { if (!due.has(m.turnsLeft)) due.set(m.turnsLeft, new Set()); due.get(m.turnsLeft).add(key(m.x, m.y)); }
    let at = [[actor.x, actor.y]];
    for (let turn = 1; turn <= Math.max(0, ...due.keys()); turn++) {
        const next = new Map(), danger = due.get(turn) || new Set();
        for (const [cx, cy] of at) for (const [dx, dy] of [[0, 0], ...DIRS8]) {
            const x = cx + dx, y = cy + dy, k = key(x, y);
            if (next.has(k) || danger.has(k)) continue;
            if ((dx || dy) && (solidAt(g, x, y) || DEADLY.has(g.map[y][x]) || occupied(g, x, y, actor))) continue;
            if (dx && dy && solidAt(g, x, cy) && solidAt(g, cx, y)) continue;
            next.set(k, [x, y]);
        }
        at = [...next.values()];
        if (!at.length) return false;
    }
    return true;
}

// Open ground: changing it can never close off a corridor or a doorway.
export const roomy = (g, x, y) => DIRS8.filter(([dx, dy]) => !solidAt(g, x + dx, y + dy)).length >= 7;

// The straight run from `e` through `target`: up to `reach` tiles, or null when it is not in line or not in reach.
export function runThrough(g, e, target, reach) {
    const dx = target.x - e.x, dy = target.y - e.y;
    if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return null;
    const { tiles } = lineOut(g, e.x, e.y, Math.sign(dx), Math.sign(dy), reach);
    const pit = tiles.findIndex(t => g.map[t.y][t.x] === TILE.CHASM);
    const run = pit < 0 ? tiles : tiles.slice(0, pit);
    return run.some(t => t.x === target.x && t.y === target.y) ? run : null;
}

// The marked run as it stands now: a cart or crate may have come to rest on it since.
export function stillOpen(g, tiles) {
    const shut = tiles.findIndex(t => solidAt(g, t.x, t.y) || g.map[t.y][t.x] === TILE.CHASM);
    return shut < 0 ? tiles : tiles.slice(0, shut);
}

export function dashTo(g, e, tile) {
    if (!tile) return;
    g.spawnFootstepDust(e.x, e.y);
    moveTo(g, e, tile.x, tile.y);
    if (!e.dying && e.hp > 0) g.checkPlayerTrapTrigger(e);
}

// The living foes near `e` that a helper may help: not itself, its own kind, or a guardian.
export const friendsOf = (g, e, reach) => g.enemies.filter(o => o !== e && !o.dying && o.hp > 0 && !o.isBoss && !o.boundToBoss
    && o.codexKey !== e.codexKey && cheb(o, e) <= reach);
