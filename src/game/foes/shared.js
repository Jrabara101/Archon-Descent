// Small helpers the enemy modules share. Plain functions over the engine `g`.
import { TILE } from '../terrain.js';
import { DIRS8, canLay, cheb, key, lineOut, moveTo, occupied, solidAt } from '../guardians/shared.js';

export { DIRS8, canLay, cheb, key, moveTo, occupied, solidAt };

const DEADLY = new Set([TILE.CHASM, TILE.LAVA]);

// Can the actor leave `danger` within `steps` steps (or is it already clear of it)?
export function canEscape(g, actor, danger, steps = 1) {
    let ring = [[actor.x, actor.y]];
    const seen = new Set([key(actor.x, actor.y)]);
    if (!danger.has(key(actor.x, actor.y))) return true;
    for (let i = 0; i < steps; i++) {
        const next = [];
        for (const [cx, cy] of ring) for (const [dx, dy] of DIRS8) {
            const x = cx + dx, y = cy + dy, k = key(x, y);
            if (seen.has(k) || solidAt(g, x, y) || DEADLY.has(g.map[y][x]) || occupied(g, x, y, actor)) continue;
            if (dx && dy && solidAt(g, x, cy) && solidAt(g, cx, y)) continue;
            if (!danger.has(k)) return true;
            seen.add(k); next.push([x, y]);
        }
        ring = next;
    }
    return false;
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

export function dashTo(g, e, tile) {
    if (!tile) return;
    g.spawnFootstepDust(e.x, e.y);
    moveTo(g, e, tile.x, tile.y);
    if (!e.dying && e.hp > 0) g.checkPlayerTrapTrigger(e);
}

// The living foes near `e` that a helper may help: not itself, its own kind, or a guardian.
export const friendsOf = (g, e, reach) => g.enemies.filter(o => o !== e && !o.dying && o.hp > 0 && !o.isBoss && !o.boundToBoss
    && o.codexKey !== e.codexKey && cheb(o, e) <= reach);
