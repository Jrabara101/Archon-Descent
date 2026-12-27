// ============================================================================
// --- BIOMES AND THE BRANCHING PATH (spec "Branching biome paths") ---
// Pure data and path rules. A run's path is an array of biome ids, one per tier of five floors, or
// null for the classic fixed order (every run from before the update, and every run while the
// developer switch is off).
// ============================================================================
import { mulberry32 } from './data.js';

export const TIER_FLOORS = 5;
const PATH_SALT = 0x6b10e5;

// roster: whose enemies stand in until the biome gets its own (stage 4B). guardianKin: whose guardian holds the gate.
// favours: floor types that roll twice as often here.
export const BIOMES = {
    catacombs: { name: 'Catacombs', tier: 0, hazard: 'spikes', hazardText: 'Spike traps rise and fall underfoot.', look: 'Cold stone and old bones', guardian: 'Bone Colossus', roster: 'catacombs', guardianKin: 'catacombs', favours: ['labyrinth'] },
    forges: { name: 'Forges', tier: 1, hazard: 'lava', hazardText: 'Lava burns anyone who crosses it.', look: 'Black iron and molten light', guardian: 'Molten Behemoth', roster: 'forges', guardianKin: 'forges', favours: ['rails', 'collapse'] },
    frostbound: { name: 'Frostbound Vaults', tier: 1, hazard: 'ice', hazardText: 'Slick ice slides you until something stops you.', look: 'Pale ice and frozen halls', guardian: 'Rime Warden', roster: 'forges', guardianKin: 'frostbound', favours: ['span'] },
    drowned: { name: 'Drowned Depths', tier: 2, hazard: 'current', hazardText: 'Currents carry you along their arrows.', look: 'Green water and sunken stone', guardian: 'Tidemother', roster: 'drowned', guardianKin: 'drowned', favours: ['tide'] },
    fungal: { name: 'Fungal Hollows', tier: 2, hazard: 'puffcap', hazardText: 'Puffcaps burst into poison when you step beside them.', look: 'Glowing mushrooms and wet earth', guardian: 'Mother Mycelia', roster: 'drowned', guardianKin: 'fungal', favours: ['spores'] },
    hallowed: { name: 'Hallowed Ruin', tier: 3, hazard: 'beam', hazardText: 'Beams of light burn whoever stands in them.', look: 'A broken cathedral of pale stone', guardian: 'The Fallen Saint', roster: 'void', guardianKin: 'hallowed', favours: ['sanctum', 'keep'] },
    prism: { name: 'Prism Deep', tier: 3, hazard: 'crystal', hazardText: 'Crystals bounce arrows and fireballs around corners.', look: 'Violet caves full of crystal', guardian: 'Prism Tyrant', roster: 'void', guardianKin: 'prism', favours: ['rift'] },
    storm: { name: 'Storm Spire', tier: 4, hazard: 'charged', hazardText: 'Charged floor arcs with lightning every few turns.', look: 'Iron walls under a storm', guardian: 'Storm Herald', roster: 'void', guardianKin: 'storm', favours: ['collapse', 'rails'] },
    flesh: { name: 'Flesh Pits', tier: 4, hazard: 'flesh', hazardText: 'Pulsing flesh heals the enemies standing on it.', look: 'Living walls that breathe', guardian: 'The Maw', roster: 'drowned', guardianKin: 'flesh', favours: ['hunt'] },
    void: { name: 'Void', tier: 5, hazard: 'web', hazardText: 'Webs slow anyone caught in them.', look: 'Starless dark', guardian: 'Void Archon Prime', roster: 'void', guardianKin: 'void', favours: ['rift', 'hunt'] },
};

export const TIERS = [['catacombs'], ['forges', 'frostbound'], ['drowned', 'fungal'], ['hallowed', 'prism'], ['storm', 'flesh'], ['void']];
export const ALL_BIOMES = TIERS.flat();
export const CLASSIC_ORDER = ['catacombs', 'forges', 'drowned', 'void'];

// The classic world, as the guide and the Trials page show it.
export const BIOME_INFO = {
    catacombs: { name: 'Catacombs', depths: 'B01–B05', guardian: 'Bone Colossus' },
    forges: { name: 'Forges', depths: 'B06–B10', guardian: 'Molten Behemoth' },
    drowned: { name: 'Drowned Depths', depths: 'B11–B15', guardian: 'Tidemother' },
    void: { name: 'Void', depths: 'B16+', guardian: 'Void Archon Prime' }
};
export const BIOME_ORDER = CLASSIC_ORDER;

export function tierOf(level) {
    return Math.max(0, Math.min(TIERS.length - 1, Math.floor((level - 1) / TIER_FLOORS)));
}

export function biomeOnPath(path, level) {
    const tier = tierOf(level);
    if (!Array.isArray(path)) return CLASSIC_ORDER[Math.min(tier, CLASSIC_ORDER.length - 1)];
    return BIOMES[path[tier]] ? path[tier] : TIERS[tier][0];
}

export function biomeForDepth(level) {
    return biomeOnPath(null, level);
}

// The two biomes on offer for the tier this level belongs to, or [] when there is nothing to pick.
export function biomeChoices(path, level) {
    if (!Array.isArray(path)) return [];
    const tier = tierOf(level);
    return path[tier] || TIERS[tier].length < 2 ? [] : TIERS[tier].slice();
}

// The whole path from one seed (Daily Challenge, Boss Rush).
export function seededPath(seed) {
    const rng = mulberry32((seed ^ PATH_SALT) >>> 0);
    return TIERS.map(t => t[Math.floor(rng() * t.length)]);
}
