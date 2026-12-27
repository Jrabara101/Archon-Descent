// Mother Mycelia: grows puffcaps and eats them to heal. Burst them first and she is left exposed.
import { TILE } from '../terrain.js';
import { canLay, cheb, holdsStill, partyOf, solidAt, DIRS8, key } from './shared.js';

const REACH = 3;              // how far from her a cap can sprout or be eaten
const NEAR_CAPS = 3, RING_CAPS = 3, RING_DISTANCE = 2, CAP_LIMIT = 6;
const FEED_TURN = 4;          // turns after the marks appear
const HEAL_PER_CAP = 0.04, EXPOSED_TURNS = 3;

const caps = g => g.destructibles.filter(d => d.type === 'puffcap');
const inReach = (g, boss) => caps(g).filter(d => cheb(d, boss) <= REACH);

function pick(list, n) {
    const pool = list.slice(), out = [];
    while (pool.length && out.length < n) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
}

function tilesAround(at, min, max) {
    const out = [];
    for (let dy = -max; dy <= max; dy++) for (let dx = -max; dx <= max; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= min) out.push({ x: at.x + dx, y: at.y + dy });
    }
    return out;
}

// Can the target still walk 4 tiles away with these spots closed?
function hasWayOut(g, target, closed) {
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

const pulse = (g, spots) => spots.forEach(s => g.warn(s.x, s.y, { kind: 'spore' }));

export const mycelia = {
    id: 'mother_mycelia', biome: 'fungal', name: 'Mother Mycelia', icon: '🍄', color: '#84cc16',
    every: [7, 5],
    hint: 'Mother Mycelia is about to feed. Burst her puffcaps!',

    start(g, boss, target) {
        const clear = t => canLay(g, t.x, t.y) && !partyOf(g).some(a => cheb(a, t) <= 1);
        const spots = pick(tilesAround(boss, 1, REACH).filter(clear), NEAR_CAPS);
        if (!spots.length) return false;
        if (boss.phase >= 2) {
            const ring = [];
            for (const t of pick(tilesAround(target, RING_DISTANCE, RING_DISTANCE).filter(clear), 16)) {
                if (ring.length === RING_CAPS) break;
                if (spots.some(s => s.x === t.x && s.y === t.y)) continue;
                if (hasWayOut(g, target, new Set([...spots, ...ring, t].map(s => key(s.x, s.y))))) ring.push(t);
            }
            spots.push(...ring);
        }
        pulse(g, spots);
        g.logMessage(`Something stirs under the soil around ${boss.name}.`, 'log-combat-enemy');
        boss.gs.move = { turn: 0, spots };
        return true;
    },

    // She stands still from the marks to the meal.
    step(g, boss, target) {
        const move = boss.gs.move;
        move.turn++;
        if (move.turn === 1) {
            for (const s of move.spots) {
                if (!canLay(g, s.x, s.y)) continue;
                g.map[s.y][s.x] = TILE.BREAKABLE;
                g.destructibles.push({ x: s.x, y: s.y, type: 'puffcap', hp: 1, flammable: true, brood: true });
            }
            const brood = caps(g).filter(d => d.brood);
            brood.slice(0, Math.max(0, brood.length - CAP_LIMIT)).forEach(d => remove(g, d)); // the oldest wilt
        }
        if (move.turn < FEED_TURN) { pulse(g, inReach(g, boss)); return holdsStill(g, boss, target); }
        boss.gs.move = null;
        const meal = inReach(g, boss);
        meal.forEach(d => remove(g, d));
        if (!meal.length) { g.exposeGuardian(boss, EXPOSED_TURNS, 'There is nothing left to eat.'); return true; }
        const got = g.guardianHeal(boss, boss.maxHp * HEAL_PER_CAP * meal.length);
        g.logMessage(`${boss.name} devours ${meal.length} puffcap${meal.length === 1 ? '' : 's'}${got ? ` and heals ${got}` : ''}.`, 'log-combat-enemy');
        return true;
    },
};

function remove(g, d) {
    g.destructibles.splice(g.destructibles.indexOf(d), 1);
    g.map[d.y][d.x] = TILE.FLOOR;
}
