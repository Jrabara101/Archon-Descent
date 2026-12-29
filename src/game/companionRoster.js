// Stage 5B: ten more companions, one from each biome. Pure data, merged into COMPANION_DB by
// companionData.js; what the skills do lives in companionWilds.js.

export const BIOME_FOODS = {
    marrow_bone: { id: 'marrow_bone', name: 'Marrow Bone', icon: '🦴', price: 15 },
    machine_oil: { id: 'machine_oil', name: 'Machine Oil', icon: '🛢️', price: 15 },
    snow_hare: { id: 'snow_hare', name: 'Snow Hare', icon: '🐇', price: 15 },
    sea_kelp: { id: 'sea_kelp', name: 'Sea Kelp', icon: '🌿', price: 15 },
    marsh_flies: { id: 'marsh_flies', name: 'Marsh Flies', icon: '🦟', price: 15 },
    sun_clover: { id: 'sun_clover', name: 'Sun Clover', icon: '🍀', price: 15 },
    rock_salt: { id: 'rock_salt', name: 'Rock Salt', icon: '🧂', price: 15 },
    storm_shrimp: { id: 'storm_shrimp', name: 'Storm Shrimp', icon: '🦐', price: 15 },
    blood_orange: { id: 'blood_orange', name: 'Blood Orange', icon: '🍊', price: 15 },
    star_dust: { id: 'star_dust', name: 'Star Dust', icon: '✨', price: 15 }
};

export const BIOME_COMPANIONS = {
    rattles: {
        id: 'rattles', name: 'Rattles', evolvedName: 'Bone Knight', icon: '💀', evolvedIcon: '💀', color: '#d9d4c5', biome: 'catacombs',
        role: 'Undying fighter', personality: 'aggressive',
        base: { hp: 70, atk: 8, def: 4, spd: 95, crit: 8 },
        favouriteFood: 'marrow_bone', unlockCost: 160,
        passive: { id: 'rise_again', name: 'Rise Again', desc: 'Once per floor he gets back up when knocked down, with 40% HP (60% at Tier IV).', value: 40, t4Value: 60 },
        skill: { id: 'bone_throw', name: 'Bone Throw', desc: 'Throws a bone at a foe within 4 tiles for 110% damage.', cooldown: 4 },
        ultimate: { id: 'risen_guard', name: 'Risen Guard', desc: 'Two skeletons rise and fight for 12 turns (60% of his attack).', t5Desc: 'Three skeletons answer.' },
        barks: {
            boss: 'Rattles draws himself up and salutes.',
            lowHp: 'Rattles holds his jaw on with one hand.',
            legendary: 'Rattles whistles through his teeth.',
            down: 'Rattles falls to pieces.',
            revived: 'Rattles counts his ribs. Close enough.',
            fed: 'Rattles tucks the bone away as a spare.'
        }
    },
    cogwick: {
        id: 'cogwick', name: 'Cogwick', evolvedName: 'Master Cogwick', icon: '⚙️', evolvedIcon: '⚙️', color: '#c98b4a', biome: 'forges',
        role: 'Engineer', personality: 'steady',
        base: { hp: 55, atk: 6, def: 5, spd: 90, crit: 6 },
        favouriteFood: 'machine_oil', unlockCost: 220,
        passive: { id: 'long_springs', name: 'Long Springs', desc: 'Its machines last 3 turns longer (5 at Tier IV).', value: 3, t4Value: 5 },
        skill: { id: 'turret', name: 'Turret', desc: 'Builds a turret that shoots the nearest foe within 4 tiles for 50% damage, for 8 turns. Two at most.', cooldown: 10 },
        ultimate: { id: 'siege_engine', name: 'Siege Engine', desc: 'Builds a great engine for 8 turns: it hits a foe within 6 tiles for 120%, and foes beside it for half.', t5Desc: 'It fires twice a turn.' },
        barks: {
            boss: 'Cogwick whirs and measures the giant.',
            lowHp: 'Cogwick drops a spring and two screws.',
            legendary: 'Cogwick wants to take it apart. Just to see.',
            down: 'Cogwick winds down with a sad tick.',
            revived: 'Cogwick clicks, spins and hums again.',
            fed: 'Cogwick purrs, freshly oiled.'
        }
    },
    owl: {
        id: 'owl', name: 'Hoarfrost Owl', evolvedName: 'Blizzard Owl', icon: '🦉', evolvedIcon: '🦉', color: '#a5d8f0', biome: 'frostbound',
        role: 'Freezer', personality: 'steady',
        base: { hp: 45, atk: 6, def: 2, spd: 120, crit: 8 },
        favouriteFood: 'snow_hare', unlockCost: 180,
        passive: { id: 'rimeguard', name: 'Rimeguard', desc: 'Chilled foes hit 12% softer (20% at Tier IV).', value: 12, t4Value: 20 },
        skill: { id: 'ice_gust', name: 'Ice Gust', desc: 'A 3-tile cone of ice: 80% damage and chill for 3 turns.', cooldown: 5 },
        ultimate: { id: 'whiteout', name: 'Whiteout', desc: 'Every foe in view is stunned for 2 turns (guardians 1) and chilled for 4.', t5Desc: 'The storm also deals 100% damage.' },
        barks: {
            boss: 'The owl turns its head all the way round, then back.',
            lowHp: 'The owl shivers, feathers ruffled.',
            legendary: 'The owl blinks at the find. Twice.',
            down: 'The owl drops softly, like snow.',
            revived: 'The owl shakes off the frost.',
            fed: 'The owl swallows it in one go.'
        }
    },
    turtle: {
        id: 'turtle', name: 'Tidehome Turtle', evolvedName: 'Ancient Tidehome', icon: '🐢', evolvedIcon: '🐢', color: '#4fb0a5', biome: 'drowned',
        role: 'Shielder', personality: 'guardian',
        base: { hp: 100, atk: 4, def: 9, spd: 75, crit: 3 },
        favouriteFood: 'sea_kelp', unlockCost: 200,
        passive: { id: 'tide_shell', name: 'Tide Shell', desc: 'You start each floor with a shield worth 10% of your max HP (18% at Tier IV).', value: 10, t4Value: 18 },
        skill: { id: 'bubble', name: 'Bubble', desc: 'Puts a shield on you worth 12% of your max HP for 5 turns. The stronger shield stays.', cooldown: 7 },
        ultimate: { id: 'great_wave', name: 'Great Wave', desc: 'Foes in view within 5 tiles take 120% damage, are pushed back 2 tiles and chilled for 3 turns.', t5Desc: 'You also get a shield worth 20% of your max HP.' },
        barks: {
            boss: 'The turtle plants itself between you and the beast.',
            lowHp: 'The turtle pulls in its head.',
            legendary: 'The turtle nods slowly. It has seen better.',
            down: 'The turtle rolls onto its back.',
            revived: 'The turtle rights itself, unhurried.',
            fed: 'The turtle chews. And chews.'
        }
    },
    toad: {
        id: 'toad', name: 'Bog Toad', evolvedName: 'Mire King', icon: '🐸', evolvedIcon: '🐸', color: '#7fa650', biome: 'fungal',
        role: 'Puller', personality: 'aggressive',
        base: { hp: 75, atk: 7, def: 4, spd: 85, crit: 6 },
        favouriteFood: 'marsh_flies', unlockCost: 200,
        passive: { id: 'slow_venom', name: 'Slow Venom', desc: 'A quarter of its hits poison for 2 turns. All its poison lasts 1 turn longer (3 at Tier IV).', value: 1, t4Value: 3 },
        skill: { id: 'tongue_lash', name: 'Tongue Lash', desc: 'Pulls a foe within 4 tiles to its side and hits it for 100% damage.', cooldown: 5 },
        ultimate: { id: 'swallow_whole', name: 'Swallow Whole', desc: 'Clamps down on the strongest foe within 4 tiles for 3 turns (guardians 1): it cannot act and takes 100% damage a turn. Then it is spat away.', t5Desc: 'Each bite heals you for 5% of your max HP.' },
        barks: {
            boss: 'The toad wonders if that would fit.',
            lowHp: 'The toad wheezes and goes pale green.',
            legendary: 'The toad licks the treasure. It is yours now.',
            down: 'The toad flops over with a wet slap.',
            revived: 'The toad croaks and hops upright.',
            fed: 'The toad burps happily.'
        }
    },
    stag: {
        id: 'stag', name: 'Dawn Stag', evolvedName: 'Sunlit Monarch', icon: '🦌', evolvedIcon: '🦌', color: '#f1c86a', biome: 'hallowed',
        role: 'Charger', personality: 'aggressive',
        base: { hp: 70, atk: 9, def: 3, spd: 125, crit: 10 },
        favouriteFood: 'sun_clover', unlockCost: 240,
        passive: { id: 'gentle_dawn', name: 'Gentle Dawn', desc: "A foe's death heals you for 2% of your max HP (4% at Tier IV).", value: 2, t4Value: 4 },
        skill: { id: 'radiant_charge', name: 'Radiant Charge', desc: 'Runs up to 4 tiles straight through its foes: 120% damage to each.', cooldown: 6 },
        ultimate: { id: 'daybreak', name: 'Daybreak', desc: 'Foes in view take 100% damage and burn for 4 turns. You and the standing party heal 20%.', t5Desc: 'One fallen companion also gets up with 30% HP.' },
        barks: {
            boss: 'The stag lowers its antlers.',
            lowHp: 'The stag limps, its light fading.',
            legendary: 'The stag bows its head to the find.',
            down: 'The stag kneels and is still.',
            revived: 'The stag rises with the sun in its antlers.',
            fed: 'The stag grazes from your hand.'
        }
    },
    quill: {
        id: 'quill', name: 'Quillstone', evolvedName: 'Prism Quillstone', icon: '🦔', evolvedIcon: '🦔', color: '#b58ce0', biome: 'prism',
        role: 'Spiky defender', personality: 'guardian',
        base: { hp: 85, atk: 6, def: 7, spd: 80, crit: 6 },
        favouriteFood: 'rock_salt', unlockCost: 180,
        passive: { id: 'glass_spines', name: 'Glass Spines', desc: 'Returns 25% of the damage it takes from a foe (40% at Tier IV).', value: 25, t4Value: 40 },
        skill: { id: 'quill_burst', name: 'Quill Burst', desc: 'Quills hit every foe within 2 tiles for 80% damage.', cooldown: 6 },
        ultimate: { id: 'shard_storm', name: 'Shard Storm', desc: 'For 3 turns, foes within 4 tiles take 70% damage each turn.', t5Desc: 'The shards also make them bleed for 3 turns.' },
        barks: {
            boss: 'Quillstone rolls up, thinks again, and unrolls.',
            lowHp: 'A few quills tinkle to the floor.',
            legendary: 'Quillstone sees nine of it, one in each quill.',
            down: 'Quillstone curls up and goes dull.',
            revived: 'Quillstone catches the light again.',
            fed: 'Quillstone crunches the salt and sparkles.'
        }
    },
    stormwing: {
        id: 'stormwing', name: 'Stormwing', evolvedName: 'Tempest Stormwing', icon: '🦅', evolvedIcon: '🦅', color: '#7aa7ff', biome: 'storm',
        role: 'Chain striker', personality: 'aggressive',
        base: { hp: 50, atk: 7, def: 2, spd: 140, crit: 14 },
        favouriteFood: 'storm_shrimp', unlockCost: 260,
        passive: { id: 'arc_feathers', name: 'Arc Feathers', desc: 'Every 4th basic attack jumps to another foe within 3 tiles for 60% damage (every 3rd at Tier IV).', value: 4, t4Value: 3 },
        skill: { id: 'chain_bolt', name: 'Chain Bolt', desc: 'Lightning hits a foe within 5 tiles and jumps on, up to 3 foes: 70% damage each.', cooldown: 6 },
        ultimate: { id: 'thunderhead', name: 'Thunderhead', desc: 'For 5 turns, lightning strikes a foe in view for 120% damage each turn.', t5Desc: 'Two foes are struck each turn.' },
        barks: {
            boss: 'Stormwing screams, and the air hums.',
            lowHp: 'Stormwing trails sparks and feathers.',
            legendary: 'Stormwing circles the find, crackling.',
            down: 'Stormwing falls out of the air.',
            revived: 'Stormwing snaps its wings open with a crack.',
            fed: 'Stormwing snatches it mid-flight.'
        }
    },
    sanguine: {
        id: 'sanguine', name: 'Sanguine', evolvedName: 'Crimson Sanguine', icon: '🦇', evolvedIcon: '🦇', color: '#d0566c', biome: 'flesh',
        role: 'Life drinker', personality: 'aggressive',
        base: { hp: 50, atk: 8, def: 2, spd: 135, crit: 12 },
        favouriteFood: 'blood_orange', unlockCost: 240,
        passive: { id: 'shared_blood', name: 'Shared Blood', desc: 'Heals itself for 20% of the damage it deals (30% at Tier IV), and you for half of that.', value: 20, t4Value: 30 },
        skill: { id: 'drain', name: 'Drain', desc: 'Drinks from a foe within 3 tiles: 110% damage, and Shared Blood heals twice as much.', cooldown: 5 },
        ultimate: { id: 'crimson_feast', name: 'Crimson Feast', desc: 'Every foe in view takes 100% damage. You and Sanguine heal by a quarter of it, up to 30% of max HP.', t5Desc: 'They also bleed for 4 turns.' },
        barks: {
            boss: 'Sanguine licks its fangs. So much of it.',
            lowHp: 'Sanguine flutters low, wings torn.',
            legendary: 'Sanguine hangs from the find, admiring itself.',
            down: 'Sanguine folds up like a dropped glove.',
            revived: 'Sanguine flaps up, thirsty.',
            fed: 'Sanguine drains the fruit to a husk.'
        }
    },
    voidling: {
        id: 'voidling', name: 'Null', evolvedName: 'Null the Unseen', icon: '🐙', evolvedIcon: '🐙', color: '#9a7cf0', biome: 'void',
        role: 'Displacer', personality: 'steady',
        base: { hp: 55, atk: 7, def: 3, spd: 100, crit: 10 },
        favouriteFood: 'star_dust', unlockCost: 300,
        passive: { id: 'phase', name: 'Phase', desc: "20% of foes' attacks pass through it, and it blinks to your side (30% at Tier IV).", value: 20, t4Value: 30 },
        skill: { id: 'banish', name: 'Banish', desc: 'Sends a foe within 4 tiles 6 to 10 steps away and hits it for 60% damage. Takes one beside you first. Not guardians or rooted foes.', cooldown: 8 },
        ultimate: { id: 'event_horizon', name: 'Event Horizon', desc: 'Drags foes in view within 6 tiles together and crushes them for 120% damage, plus 20% for each foe caught.', t5Desc: 'The crushed foes are stunned for 1 turn.' },
        barks: {
            boss: 'Null is in three places at once. All of them are worried.',
            lowHp: 'Null flickers at the edges.',
            legendary: 'Null has already held it. Tomorrow.',
            down: 'Null folds into a small dark dot.',
            revived: 'Null was never gone.',
            fed: 'Null eats the light off your hand.'
        }
    }
};

export const BIOME_SIGNATURE_ENERGY = { bone_throw: 20, turret: 35, ice_gust: 25, bubble: 30, tongue_lash: 25, radiant_charge: 25, quill_burst: 30, chain_bolt: 30, drain: 25, banish: 25 };

// [id, name, desc, energy, cooldown, souls], as in companionData.js
export const BIOME_EXTRA_SKILLS = {
    rattles: [
        ['shield_bash', 'Shield Bash', 'Hits an adjacent foe for full damage and stuns it for 1 turn.', 35, 6, 60],
        ['second_wind', 'Second Wind', 'Heals himself for 30% of his max HP.', 45, 10, 80]],
    cogwick: [
        ['shrapnel_mine', 'Shrapnel Mine', "Lays a mine in a foe's path. The foe that steps on it and those beside it take 130% damage. Two at most.", 30, 7, 60],
        ['overclock', 'Overclock', 'Its machines shoot twice as often for 4 turns.', 40, 9, 80]],
    owl: [
        ['icicle', 'Icicle', 'Drops an icicle on a foe within 5 tiles for 120% damage, half as much again if it is chilled.', 35, 5, 60],
        ['frost_ring', 'Frost Ring', 'Foes beside you are pushed back a tile and chilled for 3 turns.', 40, 9, 80]],
    turtle: [
        ['undertow', 'Undertow', 'Drags foes within 3 tiles a tile closer to it and chills them for 2 turns.', 35, 6, 60],
        ['shell_up', 'Shell Up', 'Heals itself 15% and takes 60% less damage for 3 turns.', 40, 9, 80]],
    toad: [
        ['bile_spit', 'Bile Spit', 'Spits at a foe within 4 tiles: 80% damage and poison for 4 turns.', 35, 6, 60],
        ['belly_flop', 'Belly Flop', 'Leaps up to 3 tiles onto its foes: 90% damage to all around the landing.', 40, 7, 80]],
    stag: [
        ['blessing', 'Blessing', 'You and the whole party deal 20% more damage for 3 turns.', 40, 9, 60],
        ['judgement', 'Judgement', 'Strikes the strongest foe within 5 tiles for 150% damage, 200% if it is an elite or a guardian.', 45, 8, 80]],
    quill: [
        ['curl_up', 'Curl Up', 'For 3 turns it takes half damage and Glass Spines returns twice as much.', 35, 8, 60],
        ['refraction', 'Refraction', 'The next hit on you within 4 turns is blocked, and a shard hits the nearest foe for full damage.', 45, 12, 80]],
    stormwing: [
        ['static_charge', 'Static Charge', 'For 4 turns its basic attacks deal 30% more damage and always jump to a second foe.', 35, 7, 60],
        ['tailwind', 'Tailwind', 'For 4 turns you dodge a quarter of blows and shots.', 40, 10, 80]],
    sanguine: [
        ['blood_pact', 'Blood Pact', 'Gives up 20% of its max HP to heal you for 12% of yours.', 30, 8, 60],
        ['frenzy', 'Frenzy', 'For 4 turns it deals 40% more damage and takes 20% more.', 40, 9, 80]],
    voidling: [
        ['gravity_well', 'Gravity Well', 'Foes within 4 tiles take 50% damage and are drawn together, up to 2 tiles.', 40, 8, 60],
        ['echo', 'Echo', 'Repeats your last blow: hits the foe you last struck, within 6 tiles, for 150% damage.', 45, 9, 80]]
};

export const BIOME_MEMORY_BARKS = {
    rattles: 'Rattles taps the wall. He died near here once. Or twice.',
    cogwick: 'Cogwick\'s gears tick in time with your steps. It has learned them.',
    owl: 'The owl leaves a feather where you camped the last time.',
    turtle: 'The turtle hums an old tide. It always waits for you to catch up.',
    toad: 'The toad remembers these stairs. They were not tasty.',
    stag: 'The stag knows the way in the dark, and walks beside you anyway.',
    quill: 'In one of Quillstone\'s quills you see yourself, the first day you met.',
    stormwing: 'Stormwing calls once, and the echo comes back like an old friend.',
    sanguine: 'Sanguine lands on your shoulder without asking. It never bites there.',
    voidling: 'Null remembers every run you made. Also the ones you have not made yet.'
};
