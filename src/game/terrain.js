// Terrain rules shared by the player, companions and enemies (Stage 0, terrain groundwork).
// Pure data and rules up top; the game mixin (terrainMethods) below them.

export const TILE = {
    WALL: 0, FLOOR: 1, STAIRS: 3, BREAKABLE: 4, SPIKES: 5, VAULT_DOOR: 6, LAVA: 7, WEB: 8,
    SECRET: 9, CLASS_WALL: 10, CHASM: 11, SWITCH: 12, LADDER_DOWN: 13, LADDER_UP: 14, CURRENT: 15,
};

// What a tile is and does, for the inspect label and the Codex. Walls, plain floor, secret walls
// and class-locked walls have no entry: secret and class walls must pass for ordinary rock.
export const TERRAIN_INFO = {
    3: { name: 'Stairs', desc: 'Leads down to the next floor.' },
    4: { name: 'Crate or barrel', desc: 'Breakable. Barrels explode.' },
    5: { name: 'Spike trap', desc: 'Rises and falls on a timer. Hurts anyone standing on it when up.' },
    6: { name: 'Vault door', desc: 'Locked. Opens with a key or its floor switch.' },
    7: { name: 'Lava', desc: 'Burns anyone who crosses it.' },
    8: { name: 'Web', desc: 'Slows anyone caught in it. Burns away when fire touches it.' },
    11: { name: 'Chasm', desc: 'A drop to the next floor.' },
    12: { name: 'Floor switch', desc: 'Step on it to open the linked vault.' },
    13: { name: 'Ladder down', desc: 'Climbs down to a hidden chamber.' },
    14: { name: 'Ladder up', desc: 'Climbs back up to the main floor.' },
    15: { name: 'Water current', desc: 'Carries anyone along its arrows.' },
};

// Extra path cost, in tiles, for stepping onto a hazard. Currents cost nothing.
export const HAZARD_PATH_COST = { 5: 3, 7: 6, 8: 2 };

// Reaction tables later terrains plug into.
export const FLAMMABLE_TILES = new Set([TILE.WEB]);
export const BLAST_BREAKS = new Set([TILE.BREAKABLE, TILE.SECRET]);

// Biome natives shrug off their own hazard.
export const HAZARD_RESIST = {
    7: ['fire_elemental', 'lava_orc'],
    8: ['void_summoner', 'void_archon', 'void_spawn', 'hex_weaver'],
    15: ['drowned_husk', 'siren', 'tide_leech', 'abyssal_angler', 'brine_spawn'],
};

const HAZARD_TILES = new Set([TILE.SPIKES, TILE.LAVA, TILE.WEB, TILE.CURRENT]);

export function resistsTile(actor, tile) {
    if (!actor) return false;
    if (actor.isBoss && HAZARD_TILES.has(tile)) return true;
    const list = HAZARD_RESIST[tile];
    return !!(list && actor.codexKey && list.includes(actor.codexKey));
}

export function spikePhase(trap) {
    if (!trap || trap.active) return 'up';
    return trap.timer === 1 ? 'warn' : 'down';
}

export const isSpikeDangerous = trap => spikePhase(trap) !== 'down';

export const terrainMethods = {
    // A* tileCost for this actor: extra path cost for hazards it would actually suffer.
    hazardPathCost(actor) {
        const frostWalker = actor === this.player && Array.isArray(this.relics) && this.relics.includes('frost_walker');
        return (x, y) => {
            const tile = this.map[y] && this.map[y][x];
            const cost = HAZARD_PATH_COST[tile];
            if (!cost) return 0;
            if (resistsTile(actor, tile)) return 0;
            if (frostWalker && (tile === TILE.SPIKES || tile === TILE.WEB)) return 0;
            if (tile === TILE.SPIKES && !isSpikeDangerous(this.trapStates && this.trapStates[`${x},${y}`])) return 0;
            return cost;
        };
    },
};
