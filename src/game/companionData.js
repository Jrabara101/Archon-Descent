// ============================================================================
// --- COMPANION DATA (spec section 6) ---
// Companion roster, food, constants and pure rules (stats, loyalty, speed).
// No game state is touched here; behaviour lives elsewhere.
// ============================================================================

import { xpToNext } from './progression.js';
import { BIOME_COMPANIONS, BIOME_EXTRA_SKILLS, BIOME_FOODS, BIOME_MEMORY_BARKS, BIOME_SIGNATURE_ENERGY } from './companionRoster.js';

export const COMPANION_LEVEL_CAP = 50;
export const SKILL_UNLOCK_LEVEL = 3;
export const ULT_UNLOCK_LEVEL = 6;
export const GAUGE_MAX = 100;
export const SKILL2_UNLOCK_LEVEL = 10;
// Energy pays for skills: full when a companion joins, +ENERGY_REGEN a turn, +ENERGY_PER_HIT for a basic attack that hurts
export const ENERGY_MAX = 100;
export const ENERGY_REGEN = 5;
export const ENERGY_PER_HIT = 3;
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
    trail_ration: { id: 'trail_ration', name: 'Trail Ration', icon: '🍞', price: 10 },
    iron_ore: { id: 'iron_ore', name: 'Iron Ore', icon: '🪨', price: 15 },
    candle_wax: { id: 'candle_wax', name: 'Candle Wax', icon: '🕯️', price: 15 },
    moonfish: { id: 'moonfish', name: 'Moonfish', icon: '🐟', price: 15 },
    nectar: { id: 'nectar', name: 'Nectar', icon: '🍯', price: 15 },
    grave_beetles: { id: 'grave_beetles', name: 'Grave Beetles', icon: '🪲', price: 15 },
    gold_coins: { id: 'gold_coins', name: 'Gold Coins', icon: '🪙', price: 15 },
    rotten_log: { id: 'rotten_log', name: 'Rotten Log', icon: '🪵', price: 15 },
    ...BIOME_FOODS
};

export const COMPANION_DB = {
    wolf: {
        id: 'wolf', name: 'Spirit Wolf', evolvedName: 'Dire Wolf', icon: '🐺', evolvedIcon: '🐺', color: '#9aa5b1',
        role: 'Fast striker', personality: 'aggressive',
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
        role: 'Hoarding brawler', personality: 'steady',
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
    },
    golem: {
        id: 'golem', name: 'Bulwark Golem', evolvedName: 'Moss-Iron Golem', icon: '🗿', evolvedIcon: '🗿', color: '#8d9a7a',
        role: 'Tank', personality: 'guardian',
        base: { hp: 110, atk: 5, def: 10, spd: 70, crit: 3 },
        favouriteFood: 'iron_ore', unlockCost: 150,
        passive: { id: 'stoneskin', name: 'Stoneskin', desc: 'Blocks the first 1 hit on you each floor (2 hits at Tier IV).', value: 1, t4Value: 2 },
        skill: { id: 'intercept', name: 'Intercept', desc: 'Taunts aware foes within 3 tiles for 2 turns; nearby foes in melee turn on the Golem. Needs a foe next to you.', cooldown: 6 },
        ultimate: { id: 'titan_wall', name: 'Titan Wall', desc: 'You are immune for 3 turns while the Golem reflects 50% of the damage it takes.', t5Desc: 'The wall ends with a shockwave that stuns foes within 2 tiles of the Golem for 1 turn.' },
        barks: {
            boss: 'The golem plants its feet and grinds its jaw.',
            lowHp: 'Cracks spider across the golem.',
            legendary: 'The golem rumbles, faintly interested.',
            down: 'The golem crumbles into a heap of stone.',
            revived: 'Moss knits the golem back together.',
            fed: 'The golem crunches the ore with a deep rumble.'
        }
    },
    wisp: {
        id: 'wisp', name: 'Lantern Wisp', evolvedName: 'Bluefire Wisp', icon: '🏮', evolvedIcon: '🔵', color: '#f6c453',
        role: 'Scout', personality: 'skittish',
        base: { hp: 35, atk: 4, def: 1, spd: 130, crit: 5 },
        favouriteFood: 'candle_wax', unlockCost: 120,
        passive: { id: 'glimmer', name: 'Glimmer', desc: '+1 MP every 3 turns (every 2 turns at Tier IV).', value: 3, t4Value: 2 },
        skill: { id: 'flare', name: 'Flare', desc: 'Reveals the map and any secret walls within 6 tiles of the Wisp.', cooldown: 8 },
        ultimate: { id: 'soulbloom', name: 'Soulbloom', desc: 'Reveals the whole floor and restores 50% of your MP.', t5Desc: 'Also stuns foes in view for 1 turn.' },
        barks: {
            boss: 'The wisp flickers and shrinks behind you.',
            lowHp: 'The wisp gutters, its light thin.',
            legendary: 'The wisp flares bright around the find.',
            down: 'The wisp winks out.',
            revived: 'The wisp sparks back to life.',
            fed: 'The wisp drinks the wax and glows warm.'
        }
    },
    nyx: {
        id: 'nyx', name: 'Nyx', evolvedName: 'Twin-Tail Nyx', icon: '🐈‍⬛', evolvedIcon: '🐈‍⬛', color: '#7c5cc4',
        role: 'Trickster', personality: 'aggressive',
        base: { hp: 45, atk: 8, def: 2, spd: 150, crit: 18 },
        favouriteFood: 'moonfish', unlockCost: 200,
        passive: { id: 'pilfer', name: 'Pilfer', desc: '15% chance of an extra loot drop on a kill (25% at Tier IV).', value: 15, t4Value: 25 },
        skill: { id: 'shadow_swap', name: 'Shadow Swap', desc: 'When you are below 40% HP with 2+ foes on you, swaps places with you and the foes next to you attack her for 1 turn.', cooldown: 7 },
        ultimate: { id: 'nine_shadows', name: 'Nine Shadows', desc: 'Nine chaining critical strikes (80% power each) across foes in view.', t5Desc: 'Each kill refunds 10 bond gauge.' },
        barks: {
            boss: 'Nyx yawns, unimpressed, and flexes her claws.',
            lowHp: 'Nyx hisses, fur on end.',
            legendary: 'Nyx bats at the shiny thing, then sits on it.',
            down: 'Nyx melts into a puddle of shadow.',
            revived: 'Nyx stretches and lands on her feet. Of course.',
            fed: 'Nyx devours the fish and licks her whiskers.'
        }
    },
    moth: {
        id: 'moth', name: 'Seraph Moth', evolvedName: 'Haloed Moth', icon: '🦋', evolvedIcon: '🦋', color: '#e8d9a8',
        role: 'Healer', personality: 'skittish',
        base: { hp: 40, atk: 3, def: 2, spd: 110, crit: 5 },
        favouriteFood: 'nectar', unlockCost: 180,
        passive: { id: 'purify', name: 'Purify', desc: 'Removes 1 debuff from you every 5 turns (every 3 at Tier IV).', value: 5, t4Value: 3 },
        skill: { id: 'mending_dust', name: 'Mending Dust', desc: 'Heals you for 20% of your max HP when you are below 60% HP.', cooldown: 6 },
        ultimate: { id: 'sanctuary', name: 'Sanctuary', desc: 'A 3-tile zone for 5 turns: you heal 10% per turn and shrug off debuffs.', t5Desc: 'Inside the zone you cannot fall below 1 HP (lasts 5 turns).' },
        barks: {
            boss: 'The moth trembles and tucks behind your shoulder.',
            lowHp: 'The moth flutters weakly, wings torn.',
            legendary: 'The moth circles the find, dusting it gold.',
            down: 'The moth drifts down like a fallen petal.',
            revived: 'The moth unfurls, wings glowing.',
            fed: 'The moth sips the nectar and shimmers.'
        }
    },
    corvus: {
        id: 'corvus', name: 'Corvus', evolvedName: 'Bone-Feather Corvus', icon: '🐦‍⬛', evolvedIcon: '🐦‍⬛', color: '#5b6478',
        role: 'Debuffer', personality: 'steady',
        base: { hp: 40, atk: 6, def: 1, spd: 140, crit: 12 },
        favouriteFood: 'grave_beetles', unlockCost: 160,
        passive: { id: 'omen', name: 'Omen', desc: 'Its hits mark foes for 3 turns: they take +10% damage (+20% at Tier IV). Warns of elites when a floor begins.', value: 10, t4Value: 20 },
        skill: { id: 'peck', name: 'Peck', desc: 'Pecks the nearest foe and blinds it so its next 2 attacks miss.', cooldown: 4 },
        ultimate: { id: 'murder_of_crows', name: 'Murder of Crows', desc: 'Blinds every foe in view for 3 turns and makes them bleed for 4.', t5Desc: 'Half the time a blinded foe strikes a neighbouring enemy instead.' },
        barks: {
            boss: 'Corvus croaks a single, grim word.',
            lowHp: 'Corvus rasps, feathers scattered.',
            legendary: 'Corvus tilts his head at the glitter.',
            down: 'Corvus drops like a stone.',
            revived: 'Corvus shakes out his feathers and caws.',
            fed: 'Corvus gulps the beetles with a pleased croak.'
        }
    },
    chompers: {
        id: 'chompers', name: 'Chompers', evolvedName: 'Gilded Chompers', icon: '🧰', evolvedIcon: '💰', color: '#c8923a',
        role: 'Wildcard', personality: 'greedy',
        base: { hp: 80, atk: 7, def: 6, spd: 80, crit: 8 },
        favouriteFood: 'gold_coins', eatsAnything: true, unlockCost: 250,
        passive: { id: 'deep_pockets', name: 'Deep Pockets', desc: '+2 bag slots for the run if he starts it with you; 10% chance to spit out 5+depth gold when a foe dies within 3 tiles (+3 slots and 20% at Tier IV). Out of a fight he fetches gold within 4 tiles for you.', value: 2, t4Value: 3, spitChance: 10, t4SpitChance: 20 },
        skill: { id: 'devour', name: 'Devour', desc: 'Once per floor, with no foe in view: eats the weakest Common item in your bag (never equipped or arsenal gear) and keeps 25% of its bonus, at least +1.', cooldown: 20 },
        ultimate: { id: 'jackpot', name: 'Jackpot', desc: 'Swallows the strongest foe in view within 4 tiles (elites first) and spits out its loot. A boss loses 20% of its max HP instead.', t5Desc: 'The loot gets an extra roll: 10% chance of a Legendary.' },
        barks: {
            boss: 'Chompers snaps his lid shut and rattles.',
            lowHp: 'Chompers clacks weakly, a coin falling out.',
            legendary: 'Chompers drools. It is the best thing he has ever seen.',
            down: 'Chompers slams shut and goes still.',
            revived: 'Chompers pops open and spits a coin.',
            fed: 'Chompers swallows it whole and burps.'
        }
    },
    sporeling: {
        id: 'sporeling', name: 'Sporeling', evolvedName: 'Myconid', icon: '🍄', evolvedIcon: '🍄', color: '#b5655a',
        role: 'Swarm', personality: 'steady',
        base: { hp: 50, atk: 5, def: 3, spd: 90, crit: 5 },
        favouriteFood: 'rotten_log', unlockCost: 140,
        passive: { id: 'rot_cloud', name: 'Rot Cloud', desc: 'When knocked down, poisons foes within 1 tile for 3 turns (2 tiles at Tier IV).', value: 1, t4Value: 2 },
        skill: { id: 'bloom', name: 'Bloom', desc: 'With a foe within 2 tiles, splits off up to 3 Sporeling Minis (40% of its attack) for 10 turns. At most 6 sporeling allies at once.', cooldown: 12 },
        ultimate: { id: 'fungal_bloom', name: 'Fungal Bloom', desc: 'Poisons foes in view within 5 tiles for 4 turns and chills them for 2. For 6 turns, a poisoned foe that dies rises as an allied Mushroom (50% of its attack) for 10 turns.', t5Desc: 'Risen mushrooms last the whole floor.' },
        barks: {
            boss: 'The sporeling puffs a nervous cloud of spores.',
            lowHp: 'The sporeling wilts, cap drooping.',
            legendary: 'The sporeling pats the find with a soft cap.',
            down: 'The sporeling collapses in a puff of spores.',
            revived: 'The sporeling sprouts anew.',
            fed: 'The sporeling nibbles the log happily.'
        }
    },
    ...BIOME_COMPANIONS
};

// Energy each signature skill costs: never more than comes back during its cooldown, so it is never held back.
const SIGNATURE_ENERGY = { pounce: 25, cinder_breath: 25, intercept: 25, flare: 20, shadow_swap: 25, mending_dust: 30, peck: 15, devour: 20, bloom: 35, ...BIOME_SIGNATURE_ENERGY };
// Two more skills per companion, bought once with Souls: [id, name, desc, energy, cooldown, souls]
const EXTRA_SKILLS = {
    wolf: [
        ['rend', 'Rend', 'Bites an adjacent foe for 130% damage and makes it bleed for 4 turns.', 35, 5, 60],
        ['blood_scent', 'Blood Scent', 'Marks the nearest foe within 6 tiles: it takes 25% more damage from everyone for 4 turns.', 40, 8, 80]],
    drake: [
        ['tail_sweep', 'Tail Sweep', 'Hits every adjacent foe for 90% damage and pushes it back a tile.', 30, 5, 60],
        ['molten_scales', 'Molten Scales', 'For 4 turns it takes 40% less damage and burns whoever attacks it. Blows on marked tiles do not count.', 40, 9, 80]],
    golem: [
        ['ground_slam', 'Ground Slam', 'Hits every adjacent foe for full damage and stuns it for 1 turn.', 45, 8, 60],
        ['stone_ward', 'Stone Ward', 'Restores one used Stoneskin block.', 50, 12, 80]],
    wisp: [
        ['dazzle', 'Dazzle', 'Blinds every foe within 3 tiles: its next blow or shot within 4 turns misses. Marked attacks still land.', 40, 8, 60],
        ['kindle', 'Kindle', 'Restores 10% of your MP.', 50, 10, 80]],
    nyx: [
        ['shadow_strike', 'Shadow Strike', 'Appears beside a foe within 5 tiles and lands a sure critical at 120% power.', 35, 6, 60],
        ['cutpurse', 'Cutpurse', 'Strikes an adjacent foe for 80% damage and steals gold. Each foe can be robbed once.', 30, 6, 80]],
    moth: [
        ['cleansing_breeze', 'Cleansing Breeze', 'Lifts every debuff from you and the standing party.', 40, 8, 60],
        ['silk_ward', 'Silk Ward', 'You take 25% less damage for 3 turns, as long as the Moth stands.', 45, 9, 80]],
    corvus: [
        ['feather_volley', 'Feather Volley', 'Throws feathers at up to 3 foes within 4 tiles: 60% damage each, and they bleed for 2 turns.', 40, 6, 60],
        ['grave_chill', 'Grave Chill', 'Chills every foe within 3 tiles for 2 turns.', 40, 8, 80]],
    chompers: [
        ['chomp', 'Chomp', 'Bites an adjacent foe for 160% damage. If that kills it, he heals 25%.', 35, 5, 60],
        ['lid_lock', 'Lid Lock', 'For 2 turns, foes within 2 tiles go for him and he takes 50% less damage.', 45, 9, 80]],
    sporeling: [
        ['spore_puff', 'Spore Puff', 'Poisons every foe within 2 tiles for 3 turns.', 35, 7, 60],
        ['nutrient_spores', 'Nutrient Spores', 'Heals the most hurt member of the party, you included, by 15%.', 45, 9, 80]],
    ...BIOME_EXTRA_SKILLS
};
for (const c of Object.values(COMPANION_DB)) {
    c.skill.energy = SIGNATURE_ENERGY[c.skill.id];
    c.skills = [c.skill, ...EXTRA_SKILLS[c.id].map(([id, name, desc, energy, cooldown, souls]) => ({ id, name, desc, energy, cooldown, souls }))];
}

// One of this companion's own skills by id, or null.
export const companionSkill = (cid, sid) => (COMPANION_DB[cid] && COMPANION_DB[cid].skills.find(s => s.id === sid)) || null;

// The skills a companion owns and the two it brings, repaired from whatever a save holds. Slot 1 is never empty.
export function companionLoadout(cid, st) {
    const sig = COMPANION_DB[cid].skill.id;
    const bought = st && Array.isArray(st.ownedSkills) ? st.ownedSkills : [];
    const owned = COMPANION_DB[cid].skills.map(s => s.id).filter(id => id === sig || bought.includes(id));
    const [a, b] = st && Array.isArray(st.loadout) ? st.loadout : [];
    const first = owned.includes(a) ? a : (b === sig ? owned.find(id => id !== b) || sig : sig);
    return { owned, slots: [first, owned.includes(b) && b !== first ? b : null] };
}

// Party slots never exceed the number of companions that exist (or the 5-slot design cap).
export const MAX_PARTY_SLOTS = Math.min(5, Object.keys(COMPANION_DB).length, PARTY_SLOT_COSTS.length - 1);

// Start level for a companion joining a run already in progress (deep-start modes, legacy pet saves).
export const companionStartLevel = (playerLevel) => Math.min(COMPANION_LEVEL_CAP, Math.max(1, Math.round((playerLevel || 1) * 0.8)));

export const companionXpToNext = (level) => {
    if (level >= COMPANION_LEVEL_CAP) return Infinity;
    return level < 10 ? 30 * level : xpToNext(level);
};

export const BOND_THRESHOLDS = [0, 20, 60, 120, 200];

export const BOND_PERKS = [
    { hearts: 1, xp: 0, name: 'New Companion', desc: 'Joins runs at 60 affection.', startAffection: 60, gaugeMult: 1, reviveMult: 1, statMult: 1, memoryBark: false, canRename: false },
    { hearts: 2, xp: 20, name: 'Warm Welcome', desc: 'Starts runs with 70 affection.', startAffection: 70, gaugeMult: 1, reviveMult: 1, statMult: 1, memoryBark: false, canRename: false },
    { hearts: 3, xp: 60, name: 'Battle Memory', desc: '+10% Bond Gauge charge and deep-floor memory barks.', startAffection: 70, gaugeMult: 1.1, reviveMult: 1, statMult: 1, memoryBark: true, canRename: false },
    { hearts: 4, xp: 120, name: 'Stalwart Heart', desc: 'Starts runs Devoted (80 affection) and -15% revive cost.', startAffection: 80, gaugeMult: 1.1, reviveMult: 0.85, statMult: 1, memoryBark: true, canRename: false },
    { hearts: 5, xp: 200, name: 'Soulbound', desc: '+5% HP/ATK/DEF and custom companion nickname in the Menagerie.', startAffection: 80, gaugeMult: 1.1, reviveMult: 0.85, statMult: 1.05, memoryBark: true, canRename: true }
];

export const COMPANION_MEMORY_BARKS = {
    wolf: 'The wolf sniffs the cold stone — it remembers these stairs from runs before.',
    drake: 'The drake puffs a familiar ember, eyeing the dark like an old rival.',
    golem: 'Moss shifts on the golem\'s shoulder. Stone does not forget who kept it standing.',
    wisp: 'The wisp bobs closer, brightening the corridors you have walked together before.',
    nyx: 'Nyx flicks her tail at the shadows. "Not our first trip down here."',
    moth: 'The moth circles your helm once, steady as an old lantern in deep air.',
    corvus: 'Corvus tilts his head and croaks — he still remembers the guardians waiting below.',
    chompers: 'Chompers clacks its lid fondly, recalling every vault you cracked together.',
    sporeling: 'The sporeling releases a warm puff of spores; these stones feel like home now.',
    ...BIOME_MEMORY_BARKS
};

export function bondHearts(bondXp = 0) {
    let hearts = 1;
    for (let i = 0; i < BOND_THRESHOLDS.length; i++) if ((bondXp || 0) >= BOND_THRESHOLDS[i]) hearts = i + 1;
    return hearts;
}

export function bondPerkFor(hearts = 1) {
    const h = Math.max(1, Math.min(BOND_PERKS.length, Math.floor(hearts || 1)));
    return BOND_PERKS[h - 1];
}

export const reviveCost = (level, hearts = 1) => {
    const base = level <= 10 ? 40 + 20 * level : Math.min(400, 240 + 5 * (level - 10));
    const mult = bondPerkFor(hearts).reviveMult;
    return mult < 1 ? Math.max(1, Math.round(base * mult)) : base;
};
export const isEvolved = (tier) => tier >= 3;

export function companionStats(id, { level = 1, tier = 1, gearStats = {}, loyalty = 'content', bondHearts: hearts = 1 } = {}) {
    const b = COMPANION_DB[id].base;
    const g = gearStats || {};
    const lvl = Math.min(COMPANION_LEVEL_CAP, Math.max(1, Math.floor(level || 1)));
    const lo = Math.min(lvl - 1, 9);
    const hi = Math.max(0, lvl - 10);
    const tm = 1 + 0.08 * (tier - 1);
    const loy = loyalty === 'devoted' ? 1.10 : 1;
    const bond = bondPerkFor(hearts).statMult;
    const gScale = 1 + 0.025 * hi;
    return {
        maxHp: Math.round((b.hp * (1 + 0.10 * lo + 0.15 * hi) * tm + (g.hp || 0) * gScale) * loy * bond),
        atk: Math.round((b.atk * (1 + 0.08 * lo + 0.22 * hi) * tm + (g.atk || 0) * gScale) * loy * bond),
        def: Math.round(((b.def * (1 + 0.05 * lo + 0.14 * hi) + hi * 0.75) * tm + (g.def || 0) * gScale) * loy * bond),
        spd: Math.min(200, b.spd + hi + (g.spd || 0)),
        crit: Math.min(65, Math.round(b.crit + hi * 0.5 + (g.crit || 0))),
        pierce: Math.min(40, hi),
        blindResist: Math.min(60, Math.round(hi * 1.5))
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
