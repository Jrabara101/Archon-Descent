// Frostbound Vaults: speed and cold.
import { TILE } from '../terrain.js';
import { DIRS8, canLay, cheb, dashTo, occupied, roomy, runThrough } from './shared.js';
import { partyOf } from '../guardians/shared.js';

const REACH = 4, ICE_REACH = 7;

export const frost = [
    {
        id: 'ice_runner', biome: 'frostbound', weight: 40, every: 4,
        base: { name: 'Ice Runner', icon: '🐺', color: '#7dd3fc', ai: 'melee', hp: 54, atk: 14, def: 3, xp: 48 },
        turn(g, e, target, dist) {
            if (dist < 2 || e.fs.cd > 0) return false;
            const long = runThrough(g, e, target, ICE_REACH), run = long && long.some(t => g.map[t.y][t.x] === TILE.ICE) ? long : runThrough(g, e, target, REACH);
            if (!run) return false;
            return g.foeMark(e, run, { dmg: g.enemyAttackPower(e) * 1.3, dx: Math.sign(target.x - e.x), dy: Math.sign(target.y - e.y) });
        },
        // It runs until something stands in its way
        land(g, e, hit, tiles) {
            const stop = tiles.findIndex(t => occupied(g, t.x, t.y, e));
            dashTo(g, e, stop < 0 ? tiles[tiles.length - 1] : tiles[stop - 1]);
        },
    },
    {
        id: 'hail_slinger', biome: 'frostbound', weight: 35,
        base: { name: 'Hail Slinger', icon: '🌨️', color: '#bae6fd', ai: 'ranged', hp: 42, atk: 12, def: 2, xp: 44 },
        onShot(g, e, victim) { if (Math.random() < 0.35) g.applyStatus(victim, 'chill', 2); },
    },
    {
        id: 'shiver_wisp', biome: 'frostbound', weight: 25,
        base: { name: 'Shiver Wisp', icon: '❄️', color: '#e0f2fe', ai: 'melee', hp: 46, atk: 13, def: 2, xp: 48 },
        onDeath(g, e) {
            for (const a of partyOf(g)) if (cheb(a, e) <= 1) g.applyStatus(a, 'chill', 2);
            for (const [dx, dy] of [[0, 0], ...DIRS8]) {
                const x = e.x + dx, y = e.y + dy;
                if (canLay(g, x, y) && roomy(g, x, y)) g.map[y][x] = TILE.ICE;
            }
            g.spawnShards(e.x, e.y, '#bae6fd');
            g.logMessage(`${e.name} bursts into ice!`, 'log-combat-enemy');
        },
    },
];
