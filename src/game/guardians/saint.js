// The Fallen Saint: stands still and sweeps burning beams across the room, straight arms then diagonal.
import { holdsStill, lineOut } from './shared.js';

const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAGONAL = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const SETS = [3, 5];          // per sweep, by phase
const REACH = 40;             // to the wall
const BEAM_MULT = 1.2, BURN_TURNS = 2;

function warnSet(g, boss) {
    const move = boss.gs.move;
    for (const [dx, dy] of move.set % 2 ? DIAGONAL : STRAIGHT) {
        for (const t of lineOut(g, boss.x, boss.y, dx, dy, REACH).tiles) {
            g.warn(t.x, t.y, { dmg: g.markPower(boss) * BEAM_MULT, burn: BURN_TURNS, source: boss.name, kind: 'light' });
        }
    }
    move.set++;
    move.lit = true;
}

export const saint = {
    id: 'fallen_saint', biome: 'hallowed', name: 'The Fallen Saint', icon: '😇', color: '#fde68a',
    every: [10, 8],
    hint: 'The Fallen Saint\'s light turns. Step into the gaps!',

    start(g, boss) {
        boss.gs.move = { set: 0, lit: false, sets: SETS[boss.phase >= 2 ? 1 : 0] };
        g.logMessage(`${boss.name} raises its hands, and the light gathers.`, 'log-combat-enemy');
        warnSet(g, boss);
        return true;
    },

    step(g, boss, target) {
        const move = boss.gs.move;
        if (move.lit) { // the warned set has just burned
            move.lit = false;
            g.triggerCameraShake(5, 120);
            if (move.set >= move.sets) { boss.gs.move = null; return holdsStill(g, boss, target); }
            if (move.sets === SETS[0]) return holdsStill(g, boss, target); // phase 1 rests a turn between sets
        }
        warnSet(g, boss);
        return holdsStill(g, boss, target);
    },
};
