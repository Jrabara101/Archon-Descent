// Floor-type registry (spec: "Approaches" A). One module per floor type; generation picks from FLOORS.
// A module: { id, name, rule, counter, minDepth, weight, generate(g),
//   onTurn?(g), onEnter?(g, actor), pathCost?(g, actor, x, y) => number,
//   fovRadius?(g) => number, hud?(g) => string, onStairs?(g) => string | null,
//   unawareTurn?(g, enemy) => boolean, onEnemyDeath?(g, enemy), stepCost?(g, actor, x, y) => 0 | 1,
//   hudPulse?(g) => boolean, oncePerBiome?: true, noBlackMarket?: true,
//   tileInfo?(g, x, y) => {name, desc} | null, renderOverlay?(g, ctx, ox, oy, T), minimapOverlay?(g, ctx, scale) }
// Live floor state lives in g.floorState (plain JSON) so save and resume are uniform.

import { span } from './span.js';
import { spores } from './spores.js';
import { sanctum } from './sanctum.js';
import { rift } from './rift.js';
import { labyrinth } from './labyrinth.js';
import { collapse } from './collapse.js';
import { tide } from './tide.js';
import { keep } from './keep.js';
import { rails } from './rails.js';
import { hunt } from './hunt.js';

export const FLOOR_RATE = 0.4;     // chance of a new floor type on other random floors
export const FLOOR_RATE_B02 = 0.6; // ...and on B02
export const RECENT_LIMIT = 3;     // no type repeats within the last three new floors

export const FLOORS = [span, spores, sanctum, rift, labyrinth, collapse, tide, keep, rails, hunt];

export function floorById(id, registry = FLOORS) {
    return registry.find(f => f.id === id) || null;
}

// blocked: ids ruled out here (The Hunt, at most once per biome)
export function availableFloors(depth, recent = [], registry = FLOORS, blocked = []) {
    return registry.filter(f => f.minDepth <= depth && !recent.includes(f.id) && !blocked.includes(f.id));
}

// favours: ids that weigh double here (the biome's favourite floors)
export function weightedPick(list, rng, favours = []) {
    const weightOf = f => (f.weight || 0) * (favours.includes(f.id) ? 2 : 1);
    const total = list.reduce((s, f) => s + weightOf(f), 0);
    if (!list.length || total <= 0) return null;
    let roll = rng() * total;
    for (const f of list) {
        roll -= weightOf(f);
        if (roll < 0) return f;
    }
    return list[list.length - 1];
}

export function pickFloorType(depth, recent, rng, registry = FLOORS, blocked = [], favours = []) {
    return weightedPick(availableFloors(depth, recent, registry, blocked), rng, favours);
}

export function rollRandomFloor(depth, recent, rng, registry = FLOORS, blocked = [], favours = []) {
    if (depth < 2) return null;
    if (rng() >= (depth === 2 ? FLOOR_RATE_B02 : FLOOR_RATE)) return null;
    return pickFloorType(depth, recent, rng, registry, blocked, favours);
}

// Standard paths offered beside floor types on route-choice floors.
export const STANDARD_ROUTES = [
    { id: 'vault', icon: '💰', name: 'Treasure vault', desc: 'More enemies, an extra chest.' },
    { id: 'shrine', icon: '⛩️', name: 'Shrine path', desc: 'Fewer enemies, an extra shrine.' },
    { id: 'gauntlet', icon: '💀', name: 'Elite gauntlet', desc: 'A guaranteed champion fight that drops a relic.', danger: true },
    { id: 'shortcut', icon: '🏃', name: 'Shortcut', desc: 'A small, quick floor.' },
];
const PRIMARY_STANDARD = ['vault', 'shrine', 'gauntlet'];

// Two floor types (weighted, no repeats) plus one standard path; missing floor slots become standard paths.
export function buildRouteOffer(depth, recent, rng, registry = FLOORS, blocked = [], favours = []) {
    const pool = availableFloors(depth, recent, registry, blocked);
    const floors = [];
    while (floors.length < 2 && pool.length) {
        const f = weightedPick(pool, rng, favours);
        floors.push(f); pool.splice(pool.indexOf(f), 1);
    }
    const offer = floors.map(f => ({ id: `floor:${f.id}`, kind: 'floor', icon: f.icon || '🗺️', name: f.name, desc: f.rule }));
    const primary = PRIMARY_STANDARD.map(id => STANDARD_ROUTES.find(r => r.id === id));
    const first = primary[Math.floor(rng() * primary.length)];
    const rest = STANDARD_ROUTES.filter(r => r !== first);
    const standards = [first];
    while (offer.length + standards.length < 3 && rest.length) standards.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
    return [...offer, ...standards.map(r => ({ ...r, kind: 'standard' }))];
}
