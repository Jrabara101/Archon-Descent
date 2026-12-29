// Storm Herald: charges the floor in a pattern. Once the storm has struck, it is spent.
import { holdsStill, key, safeStepExists, solidAt, steered } from './shared.js';

const HALF = 5;               // the pattern covers 11x11 around the target
const WARN_TURNS = 2, SECOND_WARN = 1;
const STORM_MULT = 1.5;
const SPENT_EXPOSED = 2;

const band = (v, at) => Math.floor((v - at) / 2) & 1; // 2 wide; 0 is the band the target stands in
const PATTERNS = [
    (x, y, c) => band(y, c.y) === 0,
    (x, y, c) => band(x, c.x) === 0,
    (x, y, c) => band(x, c.x) === band(y, c.y),
];

function strike(g, boss, opposite, turns) {
    const { pattern, x: cx, y: cy } = boss.gs.move, tiles = [];
    for (let y = cy - HALF; y <= cy + HALF; y++) for (let x = cx - HALF; x <= cx + HALF; x++) {
        if (!solidAt(g, x, y) && PATTERNS[pattern](x, y, { x: cx, y: cy }) !== opposite) tiles.push({ x, y });
    }
    // Against a wall the nearest gap can be two steps off: then the tile under the hero (or leader) stays clear
    const danger = new Set(tiles.map(t => key(t.x, t.y)));
    const spared = new Set(steered(g).filter(a => !safeStepExists(g, a, danger)).map(a => key(a.x, a.y)));
    for (const t of tiles) {
        if (spared.has(key(t.x, t.y))) continue;
        g.warn(t.x, t.y, { dmg: g.markPower(boss) * STORM_MULT, turns, source: boss.name, kind: 'storm' });
    }
}

export const storm = {
    id: 'storm_herald', biome: 'storm', name: 'Storm Herald', icon: '🌩️', color: '#facc15',
    every: [10, 8],
    hint: 'The Storm Herald charges the floor. Find a tile without a mark, then strike!',

    start(g, boss, target) {
        boss.gs.move = { pattern: boss.gs.n % PATTERNS.length, x: target.x, y: target.y, second: false };
        g.logMessage(`${boss.name} calls the storm down.`, 'log-combat-enemy');
        strike(g, boss, false, WARN_TURNS);
        return true;
    },

    step(g, boss, target) {
        const move = boss.gs.move;
        if (g.telegraphs.some(t => t.kind === 'storm')) return holdsStill(g, boss, target); // still gathering
        g.triggerCameraShake(10, 200);
        if (boss.phase >= 2 && !move.second) {
            move.second = true;
            strike(g, boss, true, SECOND_WARN);
            return holdsStill(g, boss, target);
        }
        boss.gs.move = null;
        g.exposeGuardian(boss, SPENT_EXPOSED, 'The storm is spent.');
        return holdsStill(g, boss, target);
    },
};
