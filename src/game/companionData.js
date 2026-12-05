// ============================================================================
// --- COMPANION DATA (spec section 6) ---
// Companion roster, food, constants and pure rules (stats, loyalty, speed).
// No game state is touched here; behaviour lives elsewhere.
// ============================================================================

export const COMPANION_LEVEL_CAP = 10;
export const SKILL_UNLOCK_LEVEL = 3;
export const ULT_UNLOCK_LEVEL = 6;
export const GAUGE_MAX = 100;
export const PARTY_SLOT_COSTS = [0, 0, 150, 300, 500, 800];
export const AFFECTION_START = 60;
export const AFFECTION_DECAY = 5;
export const FOOD_AFFECTION = 15;
export const FAVOURITE_AFFECTION = 30;
// Companions take this share of an enemy's raw damage (before DEF): they cannot keep pace with depth scaling.
export const COMPANION_DAMAGE_TAKEN = 0.5;
// A companion only leaves the player's side to hunt an aware foe within this many tiles (Chebyshev) of the player.
export const COMPANION_HUNT_RANGE = 2;

export const FOOD_DB = {
    venison: { id: 'venison', name: 'Venison', icon: '🥩', price: 15 },
    charred_boar: { id: 'charred_boar', name: 'Charred Boar', icon: '🍖', price: 15 },
    trail_ration: { id: 'trail_ration', name: 'Trail Ration', icon: '🍞', price: 10 }
};

export const COMPANION_DB = {
    wolf: {
        id: 'wolf', name: 'Spirit Wolf', evolvedName: 'Dire Wolf', icon: '🐺', evolvedIcon: '🐺', color: '#9aa5b1',
        role: 'Fast striker',
        base: { hp: 60, atk: 8, def: 3, spd: 120, crit: 10 },
        favouriteFood: 'venison', unlockCost: 0,
        passive: { id: 'pack_instinct', name: 'Pack Instinct', desc: '+15% damage to your target (+25% at Tier IV).', value: 15, t4Value: 25 },
        skill: { id: 'pounce', name: 'Pounce', desc: 'Leaps up to 3 tiles and stuns for 1 turn.', cooldown: 6 },
        ultimate: { id: 'alpha_howl', name: 'Alpha Howl', desc: 'Summons 3 spectral wolves for 8 turns; enemies in view are stunned 1 turn.', t5Desc: 'The howl carries further and lasts longer.' },
        barks: {
            boss: "The wolf's hackles rise.",
            lowHp: 'The wolf whimpers and limps.',
            legendary: 'The wolf sniffs the glittering find.',
            down: 'The wolf collapses with a last growl.',
            revived: 'The wolf staggers up, eyes bright.',
            fed: 'The wolf gulps it down and wags.'
        }
    },
    drake: {
        id: 'drake', name: 'Ember Hatchling', evolvedName: 'Drake', icon: '🦎', evolvedIcon: '🐉', color: '#e8743b',
        role: 'Hoarding brawler',
        base: { hp: 55, atk: 9, def: 2, spd: 100, crit: 8 },
        favouriteFood: 'charred_boar', unlockCost: 120,
        passive: { id: 'hoard', name: 'Hoard', desc: '+10% gold from everything you find (+20% at Tier IV).', value: 10, t4Value: 20 },
        skill: { id: 'cinder_breath', name: 'Cinder Breath', desc: 'Breathes a 3-tile cone that burns foes.', cooldown: 5 },
        ultimate: { id: 'wyrmfire', name: 'Wyrmfire', desc: 'Burns every enemy within 4 tiles; Wyrm form for 3 turns.', t5Desc: 'The flames burn hotter and linger.' },
        barks: {
            boss: 'The hatchling puffs smoke and bares its teeth.',
            lowHp: 'The hatchling hisses, scales dimming.',
            legendary: 'The hatchling clutches the treasure close.',
            down: 'The hatchling curls up, embers fading.',
            revived: 'The hatchling coughs a spark and rises.',
            fed: 'The hatchling snaps up the meat, belching smoke.'
        }
    }
};

// Party slots never exceed the number of companions that exist (or the 5-slot design cap).
export const MAX_PARTY_SLOTS = Math.min(5, Object.keys(COMPANION_DB).length, PARTY_SLOT_COSTS.length - 1);

// Start level for a companion joining a run already in progress (deep-start modes, legacy pet saves).
export const companionStartLevel = (playerLevel) => Math.min(COMPANION_LEVEL_CAP, Math.max(1, Math.floor((playerLevel || 1) / 2)));

export const companionXpToNext = (level) => 30 * level;
export const reviveCost = (level) => 40 + 20 * level;
export const isEvolved = (tier) => tier >= 3;

export function companionStats(id, { level = 1, tier = 1, gearStats = {}, loyalty = 'content' } = {}) {
    const b = COMPANION_DB[id].base;
    const g = gearStats || {};
    const lv = level - 1;
    const tm = 1 + 0.08 * (tier - 1);
    const loy = loyalty === 'devoted' ? 1.10 : 1;
    const scale = (base, perLevel, add) => Math.round((base * (1 + perLevel * lv) * tm + (add || 0)) * loy);
    return {
        maxHp: scale(b.hp, 0.10, g.hp),
        atk: scale(b.atk, 0.08, g.atk),
        def: scale(b.def, 0.05, g.def),
        spd: b.spd + (g.spd || 0),
        crit: b.crit + (g.crit || 0)
    };
}

export function loyaltyState(affection) {
    if (affection >= 80) return 'devoted';
    if (affection >= 40) return 'content';
    return 'sulking';
}

export function companionActions(spd, turnNo) {
    return Math.floor(turnNo * spd / 100) - Math.floor((turnNo - 1) * spd / 100);
}

const BOND_THRESHOLDS = [0, 20, 60, 120, 200];
export function bondHearts(bondXp) {
    let hearts = 1;
    for (let i = 0; i < BOND_THRESHOLDS.length; i++) if (bondXp >= BOND_THRESHOLDS[i]) hearts = i + 1;
    return hearts;
}
