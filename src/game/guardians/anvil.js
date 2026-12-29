// Anvil King (Forges): floods every other lane with lava. The cool lanes are safe, and he is open while it flows.
import { TILE } from '../terrain.js';
import { canLay, holdsStill, key, safeStepExists, solidAt, steered } from './shared.js';

const HALF = 5;                 // the lanes cover 11x11 around the target
const WARN_TURNS = 2, STRIKE_MULT = 1.5, FLOW_TURNS = 3, EXPOSED_TURNS = 2;

// Lanes are two wide. Lane 0 holds the target, with its cool neighbour one step away.
function flood(g, boss, opposite) {
    const m = boss.gs.move, tiles = [];
    for (let y = m.y - HALF; y <= m.y + HALF; y++) for (let x = m.x - HALF; x <= m.x + HALF; x++) {
        const lane = Math.floor((m.rows ? y - m.y : x - m.x) / 2) & 1;
        if (!solidAt(g, x, y) && (lane === 1) === opposite) tiles.push({ x, y });
    }
    const danger = new Set(tiles.map(t => key(t.x, t.y)));
    const spared = new Set(steered(g).filter(a => !safeStepExists(g, a, danger)).map(a => key(a.x, a.y)));
    m.tiles = tiles.filter(t => !spared.has(key(t.x, t.y))).map(t => key(t.x, t.y));
    m.flowing = false;
    for (const k of m.tiles) { const [x, y] = k.split(',').map(Number); g.warn(x, y, { dmg: g.markPower(boss) * STRIKE_MULT, turns: WARN_TURNS, source: boss.name, kind: 'slag', burn: 2 }); }
}

function cool(g, boss) {
    for (const k of (boss.gs && boss.gs.lava) || []) { const [x, y] = k.split(',').map(Number); if (g.map[y][x] === TILE.LAVA) g.map[y][x] = TILE.FLOOR; }
    if (boss.gs) { boss.gs.lava = []; boss.gs.flow = 0; }
}

export const anvil = {
    id: 'anvil_king', biome: 'forges', alt: true, name: 'Anvil King', icon: '🔨', color: '#fb923c',
    every: [9, 7],
    hint: 'The Anvil King floods the lanes. Stand where the floor stays cool!',

    start(g, boss, target) {
        cool(g, boss);
        boss.gs.move = { x: target.x, y: target.y, rows: boss.gs.n % 2 === 0, second: false };
        flood(g, boss, false);
        g.logMessage(`${boss.name} raises his hammer over the crucible.`, 'log-combat-enemy');
        return true;
    },

    step(g, boss, target) {
        const m = boss.gs.move;
        if (!m.flowing) {
            if (g.telegraphs.some(t => t.kind === 'slag' && !t.owner)) return holdsStill(g, boss, target);
            boss.gs.lava = [];
            for (const k of m.tiles) { const [x, y] = k.split(',').map(Number); if (canLay(g, x, y)) { g.map[y][x] = TILE.LAVA; boss.gs.lava.push(k); } }
            boss.gs.flow = FLOW_TURNS;
            m.flowing = true;
            g.triggerCameraShake(10, 200);
            g.exposeGuardian(boss, EXPOSED_TURNS, 'The crucible is empty.');
            if (boss.phase < 2 || m.second) boss.gs.move = null;
            return holdsStill(g, boss, target);
        }
        if (boss.gs.flow > 0) return holdsStill(g, boss, target);
        m.second = true;
        flood(g, boss, true);
        g.logMessage(`${boss.name} turns to the other lanes!`, 'log-combat-enemy');
        return holdsStill(g, boss, target);
    },

    // The lava cools on its own clock, whatever happens to him.
    onTurn(g, boss) { if (boss.gs && boss.gs.flow > 0 && --boss.gs.flow === 0) cool(g, boss); },
    onDeath(g, boss) { cool(g, boss); },
};
