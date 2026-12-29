// Leviathan (Drowned): dives out of reach and comes up under you. Watch for the ripples.
import { TILE } from '../terrain.js';
import { canEscape } from '../foes/shared.js';
import { cheb, key, moveTo, occupied, solidAt, square, steered } from './shared.js';

const WARN_TURNS = 2, STRIKE_MULT = 1.6, EXPOSED_TURNS = 3;

// Ripples around the target. Refused when anyone the player steers could not swim clear.
function dive(g, boss, target) {
    const tiles = square(target, 1).filter(t => !solidAt(g, t.x, t.y)), marks = tiles.map(t => ({ ...t, turnsLeft: WARN_TURNS }));
    if (!steered(g).every(a => canEscape(g, a, marks))) return false;
    for (const t of tiles) g.warn(t.x, t.y, { dmg: g.markPower(boss) * STRIKE_MULT, turns: WARN_TURNS, source: boss.name, kind: 'ripple' });
    Object.assign(boss.gs.move, { x: target.x, y: target.y, hit: false });
    boss.under = true;
    boss.heldHp = boss.hp; // nothing takes it below this until it surfaces (holdSubmerged)
    return true;
}

export const leviathan = {
    id: 'leviathan', biome: 'drowned', alt: true, name: 'Leviathan', icon: '🐋', color: '#38bdf8',
    every: [7, 5],
    hint: 'The Leviathan is under you. Get off the ripples, then strike when it surfaces!',

    start(g, boss, target) {
        boss.gs.move = { second: false };
        if (!dive(g, boss, target)) { boss.gs.move = null; return false; }
        g.logMessage(`${boss.name} sinks out of sight.`, 'log-combat-enemy');
        return true;
    },

    // Only those the player steers count: a companion that will not move must not spoil a good dodge
    beforeStrike(g, boss) {
        const due = new Set(g.telegraphs.filter(t => t.kind === 'ripple' && t.turnsLeft <= 1).map(t => key(t.x, t.y)));
        if (due.size) boss.gs.move.hit = steered(g).some(a => due.has(key(a.x, a.y)));
    },

    step(g, boss, target) {
        const m = boss.gs.move;
        if (g.telegraphs.some(t => t.kind === 'ripple')) return true;
        boss.under = false;
        const spot = square(m, 2).filter(t => !solidAt(g, t.x, t.y) && g.map[t.y][t.x] !== TILE.CHASM && !occupied(g, t.x, t.y, boss)).sort((a, b) => cheb(a, m) - cheb(b, m) || Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0];
        if (spot) { moveTo(g, boss, spot.x, spot.y); boss.visualX = spot.x; boss.visualY = spot.y; }
        g.triggerCameraShake(12, 240);
        g.logMessage(`${boss.name} bursts out of the water!`, 'log-combat-enemy');
        if (boss.phase >= 2 && !m.second) { m.second = true; if (dive(g, boss, target)) return true; }
        const missed = !m.hit;
        boss.gs.move = null;
        if (missed) g.exposeGuardian(boss, EXPOSED_TURNS, 'It comes up with nothing.');
        return true;
    },

    onBreak(g, boss) { boss.under = false; },
};
