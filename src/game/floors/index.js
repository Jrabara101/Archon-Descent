// Floor-type registry (spec: "Approaches" A). One module per floor type; generation picks from FLOORS.
// A module: { id, name, rule, counter, minDepth, weight, generate(g),
//   onTurn?(g), onEnter?(g, actor), pathCost?(g, actor, x, y) => number,
//   fovRadius?(g) => number, hud?(g) => string, onStairs?(g) => string | null }
// Live floor state lives in g.floorState (plain JSON) so save and resume are uniform.

export const FLOOR_RATE = 0.4;     // chance of a new floor type on other random floors
export const FLOOR_RATE_B02 = 0.6; // ...and on B02
export const RECENT_LIMIT = 3;     // no type repeats within the last three new floors

export const FLOORS = [];

export function floorById(id, registry = FLOORS) {
    return registry.find(f => f.id === id) || null;
}

export function availableFloors(depth, recent = [], registry = FLOORS) {
    return registry.filter(f => f.minDepth <= depth && !recent.includes(f.id));
}

export function weightedPick(list, rng) {
    const total = list.reduce((s, f) => s + (f.weight || 0), 0);
    if (!list.length || total <= 0) return null;
    let roll = rng() * total;
    for (const f of list) {
        roll -= f.weight || 0;
        if (roll < 0) return f;
    }
    return list[list.length - 1];
}

export function pickFloorType(depth, recent, rng, registry = FLOORS) {
    return weightedPick(availableFloors(depth, recent, registry), rng);
}

export function rollRandomFloor(depth, recent, rng, registry = FLOORS) {
    if (depth < 2) return null;
    if (rng() >= (depth === 2 ? FLOOR_RATE_B02 : FLOOR_RATE)) return null;
    return pickFloorType(depth, recent, rng, registry);
}
