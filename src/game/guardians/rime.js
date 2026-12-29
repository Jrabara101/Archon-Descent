// Rime Warden: freezes the floor, then charges down the ice. A pillar in its way stops it cold.
import { TILE } from '../terrain.js';
import { DIRS8, holdsStill, key, lineOut, layTiles, moveTo, occupied, partyOf, allCanStep, snared, solidAt } from './shared.js';

const ICE_LENGTH = 12, ICE_CAP = 40;
const CHARGE_REACH = ICE_LENGTH;
const CHARGE_MULT = 1.5;
const PILLAR_STUN = 2, PILLAR_EXPOSED = 3, WALL_STUN = 1;

// The direction that points closest to the target.
function aim(boss, target) {
    const dx = target.x - boss.x, dy = target.y - boss.y;
    const score = ([x, y]) => (x * dx + y * dy) / Math.hypot(x, y);
    return DIRS8.reduce((best, d) => (score(d) > score(best) ? d : best));
}

// Mark the centre line. False when there is no room to charge, or the hero (or leader) could not step out of it.
function warnLine(g, boss) {
    const { dx, dy } = boss.gs.move;
    const { tiles } = lineOut(g, boss.x, boss.y, dx, dy, CHARGE_REACH);
    if (!tiles.length || !allCanStep(g, new Set(tiles.map(t => key(t.x, t.y))))) return false;
    for (const t of tiles) g.warn(t.x, t.y, { dmg: g.markPower(boss) * CHARGE_MULT, source: boss.name, kind: 'charge', dx, dy });
    return true;
}

// Knock an actor one tile to the side of the charge, if either side has room.
function shoveAside(g, actor, dx, dy) {
    for (const [sx, sy] of [[-dy, dx], [dy, -dx]]) {
        const x = actor.x + sx, y = actor.y + sy;
        if (solidAt(g, x, y) || g.map[y][x] === TILE.CHASM || occupied(g, x, y, actor)) continue;
        if (sx && sy && solidAt(g, x, actor.y) && solidAt(g, actor.x, y)) continue;
        moveTo(g, actor, x, y);
        return;
    }
}

// Slide to the end of the line. Returns what stopped it: 'object', 'wall', 'snare' or null (someone in the way).
function charge(g, boss) {
    const { dx, dy } = boss.gs.move;
    const { tiles, end, at } = lineOut(g, boss.x, boss.y, dx, dy, CHARGE_REACH);
    const onLine = new Set(tiles.map(t => key(t.x, t.y)));
    for (const a of partyOf(g)) if (onLine.has(key(a.x, a.y))) shoveAside(g, a, dx, dy);
    let ended = end;
    for (const t of tiles) {
        if (occupied(g, t.x, t.y, boss)) { ended = null; break; }
        boss.x = t.x; boss.y = t.y;
        if (snared(g, boss)) { ended = 'snare'; break; }
    }
    g.triggerCameraShake(12, 250);
    if (ended === 'object') g.breakDestructibleAt(at.x, at.y, boss);
    return ended;
}

export const rime = {
    id: 'rime_warden', biome: 'frostbound', name: 'Rime Warden', icon: '🧊', color: '#7dd3fc',
    every: [7, 5],
    hint: 'The Rime Warden lines up a charge. Get a pillar behind you!',

    start(g, boss, target) {
        const [dx, dy] = aim(boss, target);
        const { tiles } = lineOut(g, boss.x, boss.y, dx, dy, ICE_LENGTH);
        if (!tiles.length) return false;
        const sides = dx && dy ? [[0, 0], [dx, 0], [0, dy]] : [[0, 0], [-dy, dx], [dy, -dx]];
        layTiles(g, boss, tiles.flatMap(t => sides.map(([sx, sy]) => ({ x: t.x + sx, y: t.y + sy }))), TILE.ICE, ICE_CAP);
        g.logMessage(`${boss.name} freezes the floor.`, 'log-combat-enemy');
        boss.gs.move = { step: 'freeze', dx, dy };
        return true;
    },

    step(g, boss, target) {
        const move = boss.gs.move;
        if (move.step === 'freeze') {
            if (warnLine(g, boss)) move.step = 'charge';
            else { boss.gs.move = null; return true; }
            return holdsStill(g, boss, target);
        }
        const hit = charge(g, boss);
        if (hit === 'snare') { boss.gs.move = null; return true; }
        if (hit === 'object') {
            boss.gs.move = null;
            g.applyStatus(boss, 'stun', PILLAR_STUN);
            g.exposeGuardian(boss, PILLAR_EXPOSED, `${boss.name} smashes into the pillar.`);
            return true;
        }
        if (boss.phase >= 2 && !move.second) {
            const [dx, dy] = aim(boss, target);
            boss.gs.move = { step: 'charge', dx, dy, second: true };
            if (warnLine(g, boss)) { g.logMessage(`${boss.name} turns to charge again!`, 'log-combat-enemy'); return true; }
        }
        boss.gs.move = null;
        if (hit === 'wall') {
            g.applyStatus(boss, 'stun', WALL_STUN);
            g.logMessage(`${boss.name} slams into the wall.`, 'log-combat-player');
        }
        return true;
    },
};
