// Prism Tyrant: fires through its crystals. Every crystal broken is a shot it cannot take.
import { TILE } from '../terrain.js';
import { canLay, cheb, key, pillars, safeStepExists } from './shared.js';

const CRYSTALS = 6;
const SHOTS = [3, 5];         // per volley, by phase
const SHOT_MULT = 1.2;
const STRAIGHT_REACH = 14;
const REGROW_TURNS = 6, REGROW_COUNT = 3;

const usable = (g, boss, target) => g.crystals()
    .filter(c => g.hasClearLine(boss.x, boss.y, c.x, c.y) && g.hasClearLine(c.x, c.y, target.x, target.y))
    .sort((a, b) => cheb(boss, a) + cheb(a, target) - cheb(boss, b) - cheb(b, target));

// Every tile a shot crosses, without the crystal itself.
const viaTiles = (g, boss, c, target) => [...g.traceLine(boss.x, boss.y, c.x, c.y).slice(0, -1), ...g.traceLine(c.x, c.y, target.x, target.y)];

function straightTiles(g, boss, target) {
    const out = [];
    for (const t of g.traceLine(boss.x, boss.y, target.x, target.y, STRAIGHT_REACH)) {
        if (g.blocksLine(t.x, t.y)) break;
        out.push(t);
    }
    return out;
}

function markShots(g, boss) {
    for (const s of boss.gs.move.shots) for (const t of s.tiles) g.warn(t.x, t.y, { dmg: boss.atk * SHOT_MULT, source: boss.name, kind: 'shard' });
}

// Grow up to n crystals: on the pillar ring first, then anywhere free around the guardian.
function grow(g, boss, n) {
    const cx = Math.floor(g.mapWidth / 2), cy = Math.floor(g.mapHeight / 2), spots = [];
    for (let i = 0; i < 10; i++) spots.push({ x: Math.round(cx + Math.cos(i * Math.PI / 5) * 8.8), y: Math.round(cy + Math.sin(i * Math.PI / 5) * 8.8) });
    for (let i = 0; i < 16; i++) spots.push({ x: Math.round(boss.x + Math.cos(i * 2.4) * 5), y: Math.round(boss.y + Math.sin(i * 2.4) * 5) });
    for (const { x, y } of spots) {
        if (n <= 0) return;
        if (!canLay(g, x, y)) continue;
        g.map[y][x] = TILE.BREAKABLE;
        g.destructibles.push({ x, y, type: 'crystal', hp: 2 });
        n--;
    }
}

export const prism = {
    id: 'prism_tyrant', biome: 'prism', name: 'Prism Tyrant', icon: '💎', color: '#a5f3fc',
    every: [5, 4],
    hint: 'The Prism Tyrant aims through its crystals. Shatter them!',

    // Six of the ten pillars are crystals; the loose ones the biome scatters are cleared away.
    arena(g, cx, cy) {
        for (const c of g.crystals()) g.map[c.y][c.x] = TILE.FLOOR;
        g.destructibles = g.destructibles.filter(d => d.type !== 'crystal');
        const ring = pillars(g, cx, cy);
        for (let i = 0; i < CRYSTALS; i++) Object.assign(ring[Math.floor(i * ring.length / CRYSTALS)], { type: 'crystal', hp: 2 });
    },

    start(g, boss, target) {
        let shots = usable(g, boss, target).slice(0, SHOTS[boss.phase >= 2 ? 1 : 0]).map(c => ({ via: { x: c.x, y: c.y }, tiles: viaTiles(g, boss, c, target) }));
        const danger = () => new Set(shots.flatMap(s => s.tiles.map(t => key(t.x, t.y))));
        while (shots.length > 1 && !safeStepExists(g, g.player, danger())) shots.pop();
        if (!shots.length) {
            const tiles = straightTiles(g, boss, target);
            if (!tiles.length) return false;
            shots = [{ via: null, tiles }];
        }
        boss.gs.move = { shots };
        g.logMessage(`${boss.name} gathers light.`, 'log-combat-enemy');
        markShots(g, boss);
        return true;
    },

    // A crystal broken since the warning takes its shot with it.
    beforeStrike(g, boss) {
        const move = boss.gs.move;
        const standing = move.shots.filter(s => !s.via || g.crystals().some(c => c.x === s.via.x && c.y === s.via.y));
        if (standing.length === move.shots.length) return;
        move.shots = standing;
        g.clearWarnings();
        markShots(g, boss);
    },

    step(g, boss) {
        for (const s of boss.gs.move.shots) {
            const end = s.tiles[s.tiles.length - 1];
            if (end) g.flyShot(boss, end, s.via, '#a5f3fc', () => {});
        }
        boss.gs.move = null;
        return true;
    },

    // Without a crystal standing it is exposed, until they grow back.
    onTurn(g, boss) {
        const gs = boss.gs;
        if (!gs || g.crystals().length) { if (gs) gs.regrow = 0; return; }
        if (!gs.regrow) {
            gs.regrow = REGROW_TURNS;
            g.exposeGuardian(boss, 1, 'The last crystal is gone.');
        } else if (--gs.regrow <= 0) {
            grow(g, boss, REGROW_COUNT);
            if (g.crystals().length) { g.logMessage('New crystals push up through the floor.', 'log-combat-enemy'); return; }
        }
        boss.exposed = Math.max(boss.exposed || 0, 1);
    },

    onHalf(g, boss) { grow(g, boss, CRYSTALS - g.crystals().length); },
};
