// Bone Bishop (Catacombs): lays bone piles near you and raises what still stands. Smash them first.
import { TILE } from '../terrain.js';
import { scaleMinion } from '../progression.js';
import { bind, canLay, cheb, hasWayOut, holdsStill, key, occupied, servants, square } from './shared.js';

const PILES = [2, 3], RAISE_TURN = [4, 5];  // by phase
const SERVANTS = 4, EXPOSED_TURNS = 3;
const BONES = { hp: 22, atk: 7, def: 1, xp: 15 };

const piles = g => g.destructibles.filter(d => d.type === 'bones');

function clear(g) {
    for (const d of piles(g)) { g.destructibles.splice(g.destructibles.indexOf(d), 1); g.map[d.y][d.x] = TILE.FLOOR; }
}

function pulse(g, boss) {
    g.clearWarnings();
    const { turn, last } = boss.gs.move;
    for (const d of piles(g)) g.warn(d.x, d.y, { kind: 'bones', turns: last - turn });
}

export const bishop = {
    id: 'bone_bishop', biome: 'catacombs', alt: true, name: 'Bone Bishop', icon: '☠️', color: '#e7e5e4',
    every: [7, 5],
    hint: 'The Bone Bishop is about to raise the dead. Smash the bone piles!',

    // The piles lie two steps from the target and beside each other, so one step reaches them all.
    start(g, boss, target) {
        clear(g);
        const ph = boss.phase >= 2 ? 1 : 0, want = Math.min(PILES[ph], SERVANTS - servants(g).length), spots = [];
        if (want < 1) return false;
        const open = square(target, 2).filter(t => cheb(t, target) === 2 && canLay(g, t.x, t.y)).sort((a, b) => cheb(a, boss) - cheb(b, boss));
        for (const first of open) {
            spots.length = 0;
            for (const t of [first, ...open]) {
                if (spots.length === want) break;
                if (spots.some(s => cheb(s, t) > 2 || (s.x === t.x && s.y === t.y))) continue;
                if (hasWayOut(g, target, new Set([...spots, t].map(s => key(s.x, s.y))))) spots.push(t);
            }
            if (spots.length === want) break;
        }
        if (!spots.length) return false;
        for (const { x, y } of spots) { g.map[y][x] = TILE.BREAKABLE; g.destructibles.push({ x, y, type: 'bones', hp: 1 }); }
        boss.gs.move = { turn: 0, last: RAISE_TURN[ph] };
        pulse(g, boss);
        g.logMessage(`${boss.name} calls to the bones around you.`, 'log-combat-enemy');
        return true;
    },

    step(g, boss, target) {
        const move = boss.gs.move, left = piles(g);
        move.turn++;
        if (!left.length) {
            boss.gs.move = null;
            g.clearWarnings();
            g.exposeGuardian(boss, EXPOSED_TURNS, 'Nothing is left to raise.');
            return true;
        }
        if (move.turn < move.last) { pulse(g, boss); return holdsStill(g, boss, target); }
        boss.gs.move = null;
        g.clearWarnings();
        clear(g);
        for (const d of left) if (!occupied(g, d.x, d.y)) bind(g, d.x, d.y, { name: 'Risen Bones', icon: '💀', color: '#d6d3d1', codexKey: 'bound_wraith' }, scaleMinion(BONES, g.level));
        g.logMessage(`${left.length === 1 ? 'A pile of bones stands' : 'The bones stand'} up!`, 'log-combat-enemy');
        return true;
    },

    onBreak(g) { clear(g); },
    onDeath(g) { clear(g); },
};
