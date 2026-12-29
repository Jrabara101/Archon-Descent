// ============================================================================
// --- COMPANION GEAR DATA (spec section 9) ---
// The first nine companions: 5 weapons + 5 armors each (90 items); the ten biome companions: 2 + 2 each (40). Tiers I-V. Pure data.
// Each tier's `effects` is cumulative: the effects active at that tier.
// ============================================================================

import { COMPANION_DB } from './companionData.js';

export const beastmasterPrice = (tier) => 60 + 30 * tier;

const oh = (status, chance, turns) => ({ kind: 'onHitStatus', status, chance, turns });
const skill = (o) => ({ kind: 'skillMod', ...o });
const ult = (o) => ({ kind: 'ultMod', ...o });
const grow = (v, tier) => Math.round(v * (1 + 0.25 * (tier - 1)));

// Hand-written ladders from the spec.
const FROSTFANG = [
    { stats: { atk: 4 }, effects: [oh('chill', 0.15, 2)], text: '+4 ATK. 15% chance to chill on hit.' },
    { stats: { atk: 5 }, effects: [oh('chill', 0.25, 2)], text: '+5 ATK. 25% chance to chill.' },
    { stats: { atk: 6 }, effects: [oh('chill', 0.25, 2), { kind: 'bonusVsStatus', status: 'chill', pct: 10 }], text: '+6 ATK. Chilled targets take +10% damage.' },
    { stats: { atk: 6 }, effects: [oh('chill', 0.25, 2), { kind: 'bonusVsStatus', status: 'chill', pct: 10 }, skill({ addStatus: { type: 'stun', turns: 1 } })], text: 'Pounce freezes the target for 1 turn.' },
    { stats: { atk: 6 }, effects: [oh('chill', 0.25, 2), { kind: 'bonusVsStatus', status: 'chill', pct: 10 }, skill({ addStatus: { type: 'stun', turns: 1 } }), ult({ addStatus: { type: 'chill', turns: 2 } })], text: 'Alpha Howl chills every foe it touches.' }
];
const HARNESS_BASE = [{ kind: 'guardPlayer', pct: 10 }];
const HARNESS = [
    { stats: { def: 3, hp: 20 }, effects: [], text: '+3 DEF, +20 HP.' },
    { stats: { def: 4, hp: 30 }, effects: [...HARNESS_BASE], text: '+4 DEF, +30 HP. Player takes 10% less damage while adjacent.' },
    { stats: { def: 5, hp: 30 }, effects: [...HARNESS_BASE, { kind: 'regen', hp: 2, nearPlayer: true }], text: '+5 DEF. Regenerate 2 HP/turn next to the player.' },
    { stats: { def: 5, hp: 30 }, effects: [...HARNESS_BASE, { kind: 'regen', hp: 2, nearPlayer: true }, skill({ dmgPct: 15 })], text: 'Pounce hits 15% harder.' },
    { stats: { def: 5, hp: 30 }, effects: [...HARNESS_BASE, { kind: 'regen', hp: 2, nearPlayer: true }, skill({ dmgPct: 15 }), ult({ healPlayerPct: 15 })], text: 'Alpha Howl also heals the player 15%.' }
];

// Generic ladder: I theme, II stronger, III second effect, IV skillMod, V ultMod.
// theme(lv) builds the theme effect at strength 1 or 2; stats rise 25% per tier.
// Names the companion's own skill/ultimate and the effect it gains (spec: gear text must say what changes).
function modText(name, e) {
    if (e.text) return `${name} ${e.text}.`;
    const bits = [];
    if (e.dmgPct) bits.push(`deals +${e.dmgPct}% damage`);
    if (e.healPlayerPct) bits.push(`heals the player ${e.healPlayerPct}%`);
    if (e.extraTurns) bits.push(`lasts ${e.extraTurns} turn${e.extraTurns > 1 ? 's' : ''} longer`);
    if (e.extraRadius) bits.push(`reaches +${e.extraRadius} tile${e.extraRadius > 1 ? 's' : ''} further`);
    if (e.addStatus) bits.push(`inflicts ${e.addStatus.type} for ${e.addStatus.turns} turn${e.addStatus.turns > 1 ? 's' : ''}`);
    return `${name} ${bits.join(' and ')}.`;
}

function ladder(companion, base, theme, second, skillEff, ultEff, label) {
    const def = COMPANION_DB[companion];
    const out = [];
    for (let t = 1; t <= 5; t++) {
        const stats = {};
        for (const k of Object.keys(base)) stats[k] = grow(base[k], t);
        const effects = [theme(t === 1 ? 1 : 2)];
        let text = t === 1 ? `${label}.` : t === 2 ? `${label}, stronger.` : '';
        if (t >= 3) effects.push(second);
        if (t === 3) text = `${label}, stronger. Adds a second effect.`;
        if (t >= 4) effects.push(skillEff);
        if (t === 4) text = modText(def.skill.name, skillEff);
        if (t >= 5) effects.push(ultEff);
        if (t === 5) text = modText(def.ultimate.name, ultEff);
        out.push({ stats, effects, text });
    }
    return out;
}

const mk = (companion, slot, name, icon, unlockCost, tiers) => {
    const id = name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return [id, { id, companion, slot, name, icon, unlockCost, tiers }];
};

const W = (companion, name, icon, cost, base, theme, second, sk, ul, label) =>
    mk(companion, 'weapon', name, icon, cost, ladder(companion, base, theme, second, sk, ul, label));
const A = (companion, name, icon, cost, base, theme, second, sk, ul, label) =>
    mk(companion, 'armor', name, icon, cost, ladder(companion, base, theme, second, sk, ul, label));

const stunSk = skill({ addStatus: { type: 'stun', turns: 1 } });
const burnSk = skill({ addStatus: { type: 'burn', turns: 2 } });

export const COMPANION_GEAR = Object.fromEntries([
    // --- Spirit Wolf weapons ---
    mk('wolf', 'weapon', 'Frostfang Bite', '❄️', 60, FROSTFANG),
    W('wolf', 'Bloodmoon Claws', '🌙', 65, { atk: 4 }, (l) => oh('bleed', l === 1 ? 0.2 : 0.3, 3), { kind: 'bonusVsStatus', status: 'bleed', pct: 15 }, skill({ addStatus: { type: 'bleed', turns: 3 } }), ult({ addStatus: { type: 'bleed', turns: 3 } }), 'Chance to bleed on hit'),
    W('wolf', 'Howling Fangs', '📣', 65, { atk: 3, crit: 3 }, (l) => oh('stun', l === 1 ? 0.1 : 0.18, 1), { kind: 'onHitStatus', status: 'cursed', chance: 0.1, turns: 2 }, stunSk, ult({ extraTurns: 1, addStatus: { type: 'stun', turns: 1 } }), 'Chance to terrify (stun) on hit'),
    W('wolf', 'Ghostpaw Talons', '👻', 70, { atk: 4 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.1 : 0.18 }), oh('chill', 0.15, 2), skill({ dmgPct: 15 }), ult({ extraTurns: 1 }), 'Phases through blows (dodge)'),
    W('wolf', "Alpha's Maw", '🐺', 80, { atk: 5 }, (l) => ({ kind: 'execute', belowPct: l === 1 ? 20 : 25 }), oh('bleed', 0.15, 2), skill({ dmgPct: 20 }), ult({ dmgPct: 20 }), 'Executes foes at low HP'),
    // --- Spirit Wolf armors ---
    mk('wolf', 'armor', 'Pack Leader Harness', '🦴', 45, HARNESS),
    A('wolf', 'Winterhide Coat', '🧥', 45, { def: 3, hp: 15 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.08 : 0.14 }), { kind: 'regen', hp: 1 }, skill({ addStatus: { type: 'chill', turns: 2 } }), ult({ addStatus: { type: 'chill', turns: 2 } }), 'Slippery cold hide (dodge)'),
    A('wolf', 'Spiritweave Vest', '🦺', 50, { def: 2, hp: 15 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.12 : 0.2 }), { kind: 'regen', hp: 1 }, skill({ dmgPct: 10 }), ult({ healPlayerPct: 10 }), 'Spirit threads (dodge)'),
    A('wolf', 'Ironbark Barding', '🌳', 55, { def: 4, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 15 : 25 }), { kind: 'guardPlayer', pct: 5 }, skill({ dmgPct: 10 }), ult({ healPlayerPct: 10 }), 'Reflects damage (thorns)'),
    A('wolf', 'Moonlit Mantle', '🌑', 60, { def: 2, hp: 20 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.1 : 0.16 }), { kind: 'regen', hp: 2 }, skill({ dmgPct: 15 }), ult({ extraTurns: 1 }), 'Shadow cloak (stealth as dodge)'),
    // --- Ember Drake weapons ---
    W('drake', 'Cinder Talons', '🔥', 60, { atk: 4 }, (l) => oh('burn', l === 1 ? 0.2 : 0.3, 3), { kind: 'bonusVsStatus', status: 'burn', pct: 10 }, burnSk, ult({ addStatus: { type: 'burn', turns: 3 } }), 'Chance to burn on hit'),
    W('drake', 'Magma Fang', '🌋', 65, { atk: 5 }, (l) => ({ kind: 'bonusVsStatus', status: 'burn', pct: l === 1 ? 15 : 25 }), oh('burn', 0.15, 2), skill({ dmgPct: 15 }), ult({ dmgPct: 20 }), 'Melts armor (bonus vs burning)'),
    W('drake', 'Ashstorm Wings', '🌪️', 65, { atk: 3, crit: 2 }, (l) => oh('stun', l === 1 ? 0.1 : 0.16, 1), oh('burn', 0.15, 2), stunSk, ult({ extraTurns: 1, addStatus: { type: 'stun', turns: 1 } }), 'Knockback gust (stun)'),
    W('drake', 'Phoenix Spur', '🦅', 75, { atk: 4 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 3 }), oh('burn', 0.15, 2), skill({ dmgPct: 15 }), ult({ healPlayerPct: 15 }), 'Rekindling flame (regen)'),
    W('drake', 'Inferno Crown', '👑', 80, { atk: 5 }, (l) => oh('burn', l === 1 ? 0.25 : 0.35, l === 1 ? 3 : 4), { kind: 'bonusVsStatus', status: 'burn', pct: 15 }, burnSk, ult({ dmgPct: 25, extraTurns: 1 }), 'Wider, hotter flames (long burn)'),
    // --- Ember Drake armors ---
    A('drake', 'Scaleplate of Embers', '🛡️', 50, { def: 4, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 15 : 25 }), oh('burn', 0.15, 2), burnSk, ult({ addStatus: { type: 'burn', turns: 3 } }), 'Burns attackers (thorns)'),
    A('drake', 'Obsidian Hide', '⬛', 50, { def: 5, hp: 15 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.1 : 0.16 }), { kind: 'guardPlayer', pct: 8 }, skill({ dmgPct: 10 }), ult({ healPlayerPct: 10 }), 'Glassy block (dodge)'),
    A('drake', 'Smoulder Cloak', '🧣', 45, { def: 2, hp: 25 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 3 }), { kind: 'thorns', pct: 10 }, burnSk, ult({ healPlayerPct: 10 }), 'Fire immunity (regen)'),
    A('drake', 'Hoardguard Mail', '💰', 55, { def: 4, hp: 20 }, (l) => ({ kind: 'goldOnHit', amount: l === 1 ? 2 : 4 }), { kind: 'thorns', pct: 10 }, skill({ dmgPct: 10 }), ult({ dmgPct: 15 }), 'Gold when struck'),
    A('drake', 'Wyrmheart Aegis', '❤️‍🔥', 60, { def: 3, hp: 30 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 4 }), { kind: 'guardPlayer', pct: 8 }, burnSk, ult({ healPlayerPct: 15 }), 'Heart of fire (regen)'),

    // --- Bulwark Golem weapons ---
    W('golem', 'Quake Fists', '🥊', 55, { atk: 3 }, (l) => oh('stun', l === 1 ? 0.12 : 0.2, 1), oh('chill', 0.15, 2), stunSk, ult({ addStatus: { type: 'stun', turns: 1 }, text: 'stuns nearby foes for 1 turn on cast' }), 'Heavy quake blows (stun)'),
    W('golem', 'Boulder Hurl', '🪨', 50, { atk: 4 }, (l) => oh('chill', l === 1 ? 0.18 : 0.28, 2), { kind: 'bonusVsStatus', status: 'chill', pct: 15 }, skill({ addStatus: { type: 'chill', turns: 2 } }), ult({ dmgPct: 20, text: 'reflects +20% more damage' }), 'Crushing stone impact (ranged as chill + bonus)'),
    W('golem', 'Spiked Knuckles', '⚙️', 60, { atk: 4, def: 1 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 15 : 25 }), oh('bleed', 0.15, 3), skill({ addStatus: { type: 'bleed', turns: 3 } }), ult({ dmgPct: 25, text: 'reflects +25% more damage' }), 'Spiked gauntlets (thorns on attack)'),
    W('golem', 'Magnetite Grip', '🧲', 65, { atk: 3, def: 2 }, (l) => oh('marked', l === 1 ? 0.2 : 0.3, 3), { kind: 'guardPlayer', pct: 6 }, skill({ extraTurns: 1 }), ult({ extraTurns: 1 }), 'Magnetic grip (pull as mark + guard)'),
    W('golem', 'Runehammer Arms', '🔨', 75, { atk: 5 }, (l) => oh('stun', l === 1 ? 0.15 : 0.22, 1), { kind: 'thorns', pct: 15 }, skill({ addStatus: { type: 'stun', turns: 1 }, extraTurns: 1 }), ult({ dmgPct: 25, extraTurns: 1, text: 'reflects +25% more damage and lasts 1 turn longer' }), 'Runic shockwave arms (stun + thorns)'),
    // --- Bulwark Golem armors ---
    A('golem', 'Granite Shell', '🪨', 40, { def: 5, hp: 25 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 8 : 14 }), { kind: 'thorns', pct: 10 }, skill({ extraTurns: 1 }), ult({ healPlayerPct: 10 }), 'Dense granite plating (DEF + guards player)'),
    A('golem', 'Mirror Plating', '🪞', 55, { def: 4, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 20 : 32 }), { kind: 'guardPlayer', pct: 6 }, skill({ addStatus: { type: 'blind', turns: 2 } }), ult({ dmgPct: 30, text: 'reflects +30% more damage' }), 'Polished reflect plating (thorns)'),
    A('golem', 'Moss Mantle', '🌿', 45, { def: 3, hp: 30 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 4 }), { kind: 'guardPlayer', pct: 6 }, skill({ extraTurns: 1 }), ult({ healPlayerPct: 15 }), 'Living moss mantle (regen)'),
    A('golem', 'Rune Core', '🔷', 60, { def: 4, hp: 25 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.1 : 0.16 }), { kind: 'regen', hp: 2 }, skill({ addStatus: { type: 'cursed', turns: 3 } }), ult({ extraTurns: 1 }), 'Warding rune core (spell resist as dodge)'),
    A('golem', 'Fortress Frame', '🏰', 70, { def: 6, hp: 30 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 10 : 16 }), { kind: 'thorns', pct: 15 }, skill({ extraRadius: 1, text: 'taunt radius +1 tile' }), ult({ extraTurns: 1, healPlayerPct: 10 }), 'Bastion frame (taunt radius +1 at Tier IV)'),

    // --- Lantern Wisp weapons ---
    W('wisp', 'Spark Mote', '⚡', 50, { atk: 3 }, (l) => oh('stun', l === 1 ? 0.12 : 0.2, 1), { kind: 'mpOnHit', mp: 1 }, skill({ addStatus: { type: 'stun', turns: 1 }, text: 'stuns aware foes in range for 1 turn' }), ult({ addStatus: { type: 'stun', turns: 1 }, text: 'stuns foes in view for 1 turn' }), 'Crackling spark (shock as stun)'),
    W('wisp', 'Sunbeam Lens', '🔆', 55, { atk: 3 }, (l) => oh('blind', l === 1 ? 0.2 : 0.32, 2), { kind: 'bonusVsStatus', status: 'blind', pct: 15 }, skill({ addStatus: { type: 'blind', turns: 3 }, text: 'blinds aware foes in range for 2 attacks' }), ult({ addStatus: { type: 'blind', turns: 3 }, text: 'blinds foes in view for 2 attacks' }), 'Focused light beam (blind on hit)'),
    W('wisp', 'Will-o-Fire', '🔥', 60, { atk: 4 }, (l) => oh('burn', l === 1 ? 0.22 : 0.34, 3), { kind: 'bonusVsStatus', status: 'burn', pct: 15 }, skill({ addStatus: { type: 'burn', turns: 3 }, text: 'burns aware foes in range for 3 turns' }), ult({ addStatus: { type: 'burn', turns: 3 }, text: 'burns foes in view for 3 turns' }), 'Trailing ember flame (burn on hit)'),
    W('wisp', 'Starshard', '✨', 65, { atk: 4, crit: 6 }, (l) => ({ kind: 'bonusVsStatus', status: 'marked', pct: l === 1 ? 15 : 25 }), oh('marked', 0.2, 3), skill({ dmgPct: 10, text: 'restores 10% of your max MP' }), ult({ dmgPct: 20, text: 'restores +10% more MP' }), 'Starlight prism (crit + bonus vs marked)'),
    W('wisp', 'Echo Flame', '🕯️', 75, { atk: 5, spd: 15 }, (l) => oh('burn', l === 1 ? 0.2 : 0.3, 2), { kind: 'mpOnHit', mp: 2 }, skill({ extraRadius: 2, text: 'reaches +2 tiles further' }), ult({ dmgPct: 30, text: 'restores +15% more MP' }), 'Echoing twin flame (faster strikes as SPD + burn)'),
    // --- Lantern Wisp armors ---
    A('wisp', 'Glass Shell', '🫧', 45, { def: 2, hp: 15 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 8 : 14 }), { kind: 'regen', hp: 1 }, skill({ dmgPct: 10, text: 'restores 10% of your max MP' }), ult({ healPlayerPct: 10 }), 'Arcane glass shell (mana shield as guard)'),
    A('wisp', 'Shimmer Veil', '🌫️', 50, { def: 2, hp: 15 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.14 : 0.24 }), { kind: 'regen', hp: 1 }, skill({ addStatus: { type: 'blind', turns: 2 }, text: 'blinds aware foes in range' }), ult({ healPlayerPct: 12 }), 'Flickering veil (dodge)'),
    A('wisp', 'Candle Ward', '🕯️', 45, { def: 2, hp: 20 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 3 }), { kind: 'guardPlayer', pct: 6 }, skill({ extraRadius: 2, text: 'reaches +2 tiles further' }), ult({ dmgPct: 20, text: 'restores +10% more MP' }), 'Bright candle ward (light as wider Flare reach at Tier IV)'),
    A('wisp', 'Prism Coat', '🌈', 60, { def: 3, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 18 : 28 }), { kind: 'dodge', chance: 0.1 }, skill({ addStatus: { type: 'cursed', turns: 3 }, text: 'curses aware foes in range' }), ult({ addStatus: { type: 'cursed', turns: 3 }, text: 'curses foes in view' }), 'Refracting prism coat (reflect magic as thorns)'),
    A('wisp', 'Beacon Halo', '😇', 65, { def: 3, hp: 20, crit: 5 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 10 : 15 }), { kind: 'regen', hp: 2 }, skill({ extraRadius: 2, text: 'reaches +2 tiles further' }), ult({ healPlayerPct: 15, dmgPct: 20, text: 'heals the player 15% and restores +10% more MP' }), 'Guiding halo (+5% crit + guards player)'),

    // --- Nyx weapons ---
    W('nyx', 'Shadow Claws', '🐾', 55, { atk: 4, crit: 8 }, (l) => ({ kind: 'execute', belowPct: l === 1 ? 15 : 22 }), oh('bleed', 0.18, 3), skill({ addStatus: { type: 'bleed', turns: 3 } }), ult({ dmgPct: 20 }), 'Razor shadow claws (high crit + execute)'),
    W('nyx', 'Venom Whiskers', '🐍', 55, { atk: 4 }, (l) => oh('poison', l === 1 ? 0.25 : 0.35, 3), { kind: 'bonusVsStatus', status: 'poison', pct: 15 }, skill({ addStatus: { type: 'poison', turns: 3 } }), ult({ addStatus: { type: 'poison', turns: 3 } }), 'Venom-tipped barbs (poison on hit)'),
    W('nyx', 'Silent Talons', '🗡️', 65, { atk: 5, crit: 6 }, (l) => ({ kind: 'bonusVsStatus', status: 'blind', pct: l === 1 ? 20 : 35 }), oh('blind', 0.15, 2), skill({ addStatus: { type: 'blind', turns: 2 } }), ult({ dmgPct: 25 }), 'Silent ambush talons (stealth strike as bonus vs blinded)'),
    W('nyx', 'Moonlit Fang', '🌕', 70, { atk: 5 }, (l) => ({ kind: 'lifesteal', pct: l === 1 ? 20 : 35 }), oh('bleed', 0.2, 3), skill({ extraTurns: 1 }), ult({ healPlayerPct: 15 }), 'Blood-drinking fang (lifesteal)'),
    W('nyx', 'Nine-Lives Bell', '🔔', 75, { atk: 4, crit: 10 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.1 : 0.18 }), { kind: 'lifesteal', pct: 15 }, skill({ extraTurns: 1 }), ult({ extraTurns: 2, text: 'gains +2 extra strikes' }), 'Lucky shadow bell (crit + extra Nine Shadows strikes)'),
    // --- Nyx armors ---
    A('nyx', 'Shade Silk', '🕸️', 45, { def: 2, hp: 15 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.15 : 0.25 }), { kind: 'regen', hp: 1 }, skill({ extraTurns: 1 }), ult({ extraTurns: 1, text: 'gains +1 extra strike' }), 'Elusive shade silk (dodge)'),
    A('nyx', 'Velvet Cloak', '🧥', 50, { def: 2, hp: 18 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.12 : 0.2 }), { kind: 'guardPlayer', pct: 6 }, skill({ addStatus: { type: 'blind', turns: 2 } }), ult({ dmgPct: 15 }), 'Hushed velvet cloak (stealth as dodge)'),
    A('nyx', "Thief's Harness", '🎒', 55, { def: 2, hp: 20 }, (l) => ({ kind: 'goldOnHit', amount: l === 1 ? 2 : 4 }), { kind: 'dodge', chance: 0.1 }, skill({ extraTurns: 1 }), ult({ dmgPct: 15 }), 'Pickpocket harness (+gold when struck; extra drops stay from Pilfer)'),
    A('nyx', 'Midnight Fur', '🌌', 55, { def: 3, hp: 20, crit: 4 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.12 : 0.2 }), { kind: 'regen', hp: 2 }, skill({ addStatus: { type: 'cursed', turns: 3 } }), ult({ dmgPct: 20 }), 'Dark-fur coat (night buff as dodge + crit)'),
    A('nyx', 'Twin-Tail Ward', '🐈‍⬛', 65, { def: 3, hp: 25 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.16 : 0.26 }), { kind: 'guardPlayer', pct: 8 }, skill({ extraTurns: 1 }), ult({ extraTurns: 1, healPlayerPct: 10, text: 'gains +1 extra strike and heals the player 10%' }), 'Split-shadow ward (block as high dodge + guard)'),

    // --- Seraph Moth weapons ---
    W('moth', 'Dust Stinger', '💨', 45, { atk: 3 }, (l) => oh('blind', l === 1 ? 0.2 : 0.32, 2), { kind: 'bonusVsStatus', status: 'blind', pct: 15 }, skill({ dmgPct: 5, text: 'heals +5% more max HP' }), ult({ addStatus: { type: 'blind', turns: 3 }, text: 'blinds nearby foes for 2 attacks' }), 'Blinding moth dust (blind on hit)'),
    W('moth', 'Sunpollen', '🌻', 55, { atk: 3 }, (l) => ({ kind: 'healPlayerOnHit', hp: l === 1 ? 4 : 7 }), oh('blind', 0.15, 2), skill({ dmgPct: 10, text: 'heals +10% more max HP' }), ult({ healPlayerPct: 15 }), 'Warm sunpollen (heals player on hit)'),
    W('moth', 'Glimmer Proboscis', '🦋', 60, { atk: 3 }, (l) => ({ kind: 'mpOnHit', mp: l === 1 ? 3 : 5 }), { kind: 'healPlayerOnHit', hp: 3 }, skill({ dmgPct: 8, text: 'heals +8% more max HP' }), ult({ extraTurns: 1 }), 'Arcane siphon (restores player MP on hit)'),
    W('moth', 'Radiant Barb', '✨', 65, { atk: 4, crit: 4 }, (l) => oh('marked', l === 1 ? 0.2 : 0.32, 3), { kind: 'healPlayerOnHit', hp: 4 }, skill({ dmgPct: 10, text: 'heals +10% more max HP' }), ult({ dmgPct: 30, text: 'heals +3% more per turn' }), 'Holy radiant barb (marks foes + heals player)'),
    W('moth', 'Nectar Lance', '🍯', 70, { atk: 4 }, (l) => ({ kind: 'healPlayerOnHit', hp: l === 1 ? 5 : 8 }), { kind: 'mpOnHit', mp: 3 }, skill({ dmgPct: 12, text: 'heals +12% more max HP' }), ult({ extraTurns: 1, healPlayerPct: 10 }), 'Sweet nectar lance (heals player; cleanse stays from Purify)'),
    // --- Seraph Moth armors ---
    A('moth', 'Halo Silk', '😇', 45, { def: 2, hp: 20 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 3 }), { kind: 'guardPlayer', pct: 6 }, skill({ dmgPct: 10, text: 'heals +10% more max HP' }), ult({ dmgPct: 30, text: 'heals +3% more per turn' }), 'Blessed silk (boosts Mending Dust and Sanctuary healing)'),
    A('moth', 'Cocoon Shell', '🥚', 50, { def: 4, hp: 25 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 10 : 16 }), { kind: 'regen', hp: 2 }, skill({ dmgPct: 8, text: 'heals +8% more max HP' }), ult({ healPlayerPct: 15 }), 'Hardened cocoon (shield as DEF + guard)'),
    A('moth', 'Dawnwing Veil', '🌅', 50, { def: 2, hp: 18 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.14 : 0.22 }), { kind: 'regen', hp: 2 }, skill({ dmgPct: 8, text: 'heals +8% more max HP' }), ult({ extraTurns: 1 }), 'Shimmering dawn wings (dodge)'),
    A('moth', 'Pollen Mantle', '🌼', 55, { def: 3, hp: 22 }, (l) => ({ kind: 'regen', hp: l === 1 ? 3 : 5 }), { kind: 'guardPlayer', pct: 8 }, skill({ dmgPct: 10, text: 'heals +10% more max HP' }), ult({ healPlayerPct: 15 }), 'Soothing pollen mantle (regen)'),
    A('moth', 'Sanctum Robe', '🕊️', 65, { def: 3, hp: 25 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 10 : 16 }), { kind: 'regen', hp: 3 }, skill({ dmgPct: 12, text: 'heals +12% more max HP' }), ult({ extraRadius: 1, text: 'radius +1 tile' }), 'Sacred vestment (Sanctuary radius +1 at Tier V)'),

    // --- Corvus weapons ---
    W('corvus', 'Grave Beak', '🦴', 50, { atk: 4 }, (l) => oh('bleed', l === 1 ? 0.24 : 0.36, 4), { kind: 'bonusVsStatus', status: 'bleed', pct: 15 }, skill({ addStatus: { type: 'bleed', turns: 4 } }), ult({ dmgPct: 35, text: 'adds bonus pecking strikes' }), 'Serrated beak (bleed on hit)'),
    W('corvus', 'Omen Talon', '🦅', 55, { atk: 4, crit: 4 }, (l) => oh('marked', l === 1 ? 0.25 : 0.4, 4), { kind: 'bonusVsStatus', status: 'marked', pct: 15 }, skill({ dmgPct: 20 }), ult({ addStatus: { type: 'marked', turns: 4 } }), 'Fateful talon (marks foes on hit)'),
    W('corvus', 'Eye-Plucker', '👁️', 60, { atk: 4, crit: 4 }, (l) => oh('blind', l === 1 ? 0.22 : 0.34, 2), { kind: 'bonusVsStatus', status: 'blind', pct: 20 }, skill({ extraTurns: 1 }), ult({ extraTurns: 1 }), 'Cruel beak tip (blind on hit)'),
    W('corvus', 'Hex Feather', '🪶', 65, { atk: 4 }, (l) => oh('cursed', l === 1 ? 0.22 : 0.34, 4), { kind: 'bonusVsStatus', status: 'cursed', pct: 15 }, skill({ addStatus: { type: 'cursed', turns: 3 } }), ult({ addStatus: { type: 'cursed', turns: 4 } }), 'Cursed quill (curses foes on hit)'),
    W('corvus', 'Carrion Hook', '🪝', 75, { atk: 5 }, (l) => ({ kind: 'lifesteal', pct: l === 1 ? 18 : 30 }), oh('bleed', 0.2, 3), skill({ dmgPct: 25 }), ult({ healPlayerPct: 15, dmgPct: 30, text: 'pecks foes and heals the player 15%' }), 'Reaping carrion hook (heal on kill as lifesteal)'),
    // --- Corvus armors ---
    A('corvus', 'Bone Mantle', '💀', 45, { def: 4, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 14 : 24 }), { kind: 'guardPlayer', pct: 6 }, skill({ dmgPct: 15 }), ult({ dmgPct: 30, text: 'adds bonus pecking strikes' }), 'Ossuary plate (DEF + thorns)'),
    A('corvus', 'Shadow Plume', '🪶', 50, { def: 2, hp: 15 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.14 : 0.24 }), { kind: 'regen', hp: 1 }, skill({ extraTurns: 1 }), ult({ extraTurns: 1 }), 'Dark feathers (dodge)'),
    A('corvus', 'Crypt Shroud', '⚰️', 50, { def: 3, hp: 20 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 8 : 14 }), { kind: 'thorns', pct: 12 }, skill({ addStatus: { type: 'cursed', turns: 3 } }), ult({ healPlayerPct: 12 }), 'Grave-ward shroud (undead resist as guard)'),
    A('corvus', "Raven's Cowl", '🐦‍⬛', 55, { def: 2, hp: 18, crit: 5 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.12 : 0.2 }), { kind: 'bonusVsStatus', status: 'marked', pct: 12 }, skill({ dmgPct: 20 }), ult({ extraTurns: 1 }), 'Keen-eyed cowl (vision as crit + dodge)'),
    A('corvus', 'Flockward', '🛡️', 65, { def: 3, hp: 22 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.16 : 0.26 }), { kind: 'guardPlayer', pct: 10 }, skill({ extraTurns: 1 }), ult({ extraTurns: 1, healPlayerPct: 10 }), 'Circling crows (absorb hit as high dodge + guard)'),

    // --- Chompers weapons ---
    W('chompers', 'Gold Teeth', '🦷', 55, { atk: 4 }, (l) => ({ kind: 'goldOnHit', amount: l === 1 ? 3 : 6 }), { kind: 'execute', belowPct: 15 }, skill({ dmgPct: 15, text: 'keeps +15% more stats' }), ult({ extraTurns: 1, text: 'reaches +1 tile further and +5% legendary chance' }), 'Gilded fangs (+gold on hit)'),
    W('chompers', 'Iron Jaw', '⛓️', 55, { atk: 5 }, (l) => oh('marked', l === 1 ? 0.22 : 0.34, 3), { kind: 'bonusVsStatus', status: 'marked', pct: 15 }, skill({ dmgPct: 15, text: 'keeps +15% more stats' }), ult({ dmgPct: 25, text: 'bites bosses for +25% more damage' }), 'Crushing iron jaw (armor break as mark)'),
    W('chompers', 'Hungry Tongue', '👅', 60, { atk: 4 }, (l) => oh('chill', l === 1 ? 0.2 : 0.32, 2), { kind: 'lifesteal', pct: 15 }, skill({ dmgPct: 15, text: 'keeps +15% more stats' }), ult({ extraTurns: 1, text: 'reaches +1 tile further and +5% legendary chance' }), 'Snaring tongue (pull as chill + lifesteal)'),
    W('chompers', 'Gemstone Fangs', '💎', 65, { atk: 5, crit: 8 }, (l) => ({ kind: 'goldOnHit', amount: l === 1 ? 3 : 5 }), { kind: 'execute', belowPct: 18 }, skill({ dmgPct: 15, text: 'keeps +15% more stats' }), ult({ dmgPct: 25, text: 'bites bosses for +25% more damage' }), 'Bejeweled fangs (high crit + gold on hit)'),
    W('chompers', 'Bottomless Bite', '🕳️', 80, { atk: 6 }, (l) => ({ kind: 'execute', belowPct: l === 1 ? 18 : 25 }), { kind: 'lifesteal', pct: 18 }, skill({ dmgPct: 20, text: 'gives +20% more stats' }), ult({ dmgPct: 30, extraTurns: 1, text: 'reaches +1 tile further and bites bosses +30% harder' }), 'Insatiable maw (Devour +20% stats at Tier IV)'),
    // --- Chompers armors ---
    A('chompers', 'Reinforced Lid', '🧰', 45, { def: 5, hp: 25 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 8 : 15 }), { kind: 'thorns', pct: 12 }, skill({ dmgPct: 10, text: 'keeps +10% more stats' }), ult({ healPlayerPct: 12 }), 'Iron-banded lid (block as DEF + guard)'),
    A('chompers', 'Velvet Lining', '🎀', 50, { def: 3, hp: 22 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 8 : 14 }), { kind: 'regen', hp: 2 }, skill({ dmgPct: 15, text: 'keeps +15% more stats' }), ult({ healPlayerPct: 15 }), 'Plush velvet lining (guards player; bag slots come from Deep Pockets)'),
    A('chompers', 'Gilded Hull', '🪙', 55, { def: 4, hp: 22 }, (l) => ({ kind: 'goldOnHit', amount: l === 1 ? 3 : 6 }), { kind: 'thorns', pct: 12 }, skill({ dmgPct: 10, text: 'keeps +10% more stats' }), ult({ extraTurns: 1, text: 'reaches +1 tile further and +5% legendary chance' }), 'Gold-plated hull (+gold when struck)'),
    A('chompers', 'False Bottom', '📦', 55, { def: 3, hp: 20 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.14 : 0.22 }), { kind: 'goldOnHit', amount: 3 }, skill({ dmgPct: 15, text: 'keeps +15% more stats' }), ult({ extraTurns: 1, text: 'reaches +1 tile further and +5% legendary chance' }), 'Hidden compartment (dodge)'),
    A('chompers', 'Treasure Vault', '🏦', 70, { def: 5, hp: 30 }, (l) => ({ kind: 'goldOnHit', amount: l === 1 ? 4 : 7 }), { kind: 'guardPlayer', pct: 10 }, skill({ dmgPct: 20, text: 'keeps +20% more stats' }), ult({ extraTurns: 2, text: 'reaches +2 tiles further and +10% legendary chance' }), 'Heavy vault chest (+gold when struck + Jackpot rarity boost)'),

    // --- Sporeling weapons ---
    W('sporeling', 'Spore Spit', '☠️', 50, { atk: 3 }, (l) => oh('poison', l === 1 ? 0.25 : 0.38, 3), { kind: 'bonusVsStatus', status: 'poison', pct: 15 }, skill({ dmgPct: 15, text: 'minis deal +15% damage' }), ult({ extraTurns: 2 }), 'Toxic spore glob (poison on hit)'),
    W('sporeling', 'Root Lash', '🌱', 55, { atk: 4 }, (l) => oh('chill', l === 1 ? 0.22 : 0.34, 2), { kind: 'bonusVsStatus', status: 'chill', pct: 15 }, skill({ extraTurns: 2, text: 'minis last 2 turns longer' }), ult({ addStatus: { type: 'chill', turns: 3 } }), 'Snaring roots (root as chill)'),
    W('sporeling', 'Mold Spike', '🍄', 60, { atk: 4 }, (l) => oh('marked', l === 1 ? 0.22 : 0.34, 3), oh('poison', 0.18, 3), skill({ dmgPct: 20, text: 'minis deal +20% damage' }), ult({ addStatus: { type: 'marked', turns: 4 } }), 'Corrosive mold spike (decay DEF as mark)'),
    W('sporeling', 'Puffball Burst', '💨', 65, { atk: 4 }, (l) => oh('blind', l === 1 ? 0.2 : 0.32, 2), oh('poison', 0.2, 3), skill({ extraTurns: 2, text: 'minis last 2 turns longer' }), ult({ addStatus: { type: 'blind', turns: 3 } }), 'Choking spore burst (confuse as blind)'),
    W('sporeling', 'Lifebloom Tendril', '🌺', 75, { atk: 4 }, (l) => ({ kind: 'healPlayerOnHit', hp: l === 1 ? 4 : 7 }), oh('poison', 0.2, 3), skill({ dmgPct: 20, text: 'minis deal +20% damage' }), ult({ healPlayerPct: 15 }), 'Symbiotic vine (heals player on hit)'),
    // --- Sporeling armors ---
    A('sporeling', 'Bark Cap', '🪵', 40, { def: 4, hp: 25 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 8 : 14 }), { kind: 'regen', hp: 2 }, skill({ dmgPct: 15, text: 'minis deal +15% damage' }), ult({ dmgPct: 20, text: 'raises +20% stronger mushrooms' }), 'Thick bark cap (DEF + guards player)'),
    A('sporeling', 'Mycelium Mesh', '🕸️', 55, { def: 4, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 15 : 25 }), { kind: 'guardPlayer', pct: 8 }, skill({ dmgPct: 25, text: 'hardens minis (+25% damage)' }), ult({ dmgPct: 25, text: 'raises +25% stronger mushrooms' }), 'Shared fungal weave (hardens Bloom minis at Tier IV)'),
    A('sporeling', 'Rot Shell', '🦠', 50, { def: 3, hp: 22 }, (l) => oh('poison', l === 1 ? 0.3 : 0.45, 3), { kind: 'thorns', pct: 12 }, skill({ extraTurns: 2, text: 'minis last 2 turns longer' }), ult({ extraTurns: 2 }), 'Toxic shell (poisons attackers)'),
    A('sporeling', 'Glowcap Veil', '✨', 50, { def: 2, hp: 20 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 4 }), { kind: 'dodge', chance: 0.1 }, skill({ extraTurns: 2, text: 'minis last 2 turns longer' }), ult({ healPlayerPct: 15 }), 'Bioluminescent veil (light + regen)'),
    A('sporeling', 'Ancient Stump', '🌳', 65, { def: 4, hp: 40 }, (l) => ({ kind: 'regen', hp: l === 1 ? 3 : 5 }), { kind: 'guardPlayer', pct: 10 }, skill({ dmgPct: 20, extraTurns: 2, text: 'minis deal +20% damage and last 2 turns longer' }), ult({ dmgPct: 25, healPlayerPct: 12, text: 'raises +25% stronger mushrooms and heals the player 12%' }), 'Gnarled heartwood (high HP + regen)'),

    // --- Stage 5B: the ten biome companions, two weapons and two armors each ---
    W('rattles', 'Notched Longsword', '🗡️', 55, { atk: 4 }, (l) => oh('bleed', l === 1 ? 0.2 : 0.32, 3), { kind: 'bonusVsStatus', status: 'stun', pct: 20 }, skill({ dmgPct: 20 }), ult({ dmgPct: 25, text: 'raises skeletons that hit 25% harder' }), 'Chance to bleed on hit'),
    W('rattles', 'Gravedigger Spade', '⛏️', 65, { atk: 5 }, (l) => ({ kind: 'execute', belowPct: l === 1 ? 15 : 22 }), oh('stun', 0.1, 1), skill({ addStatus: { type: 'stun', turns: 1 } }), ult({ extraTurns: 4, text: 'keeps its skeletons 4 turns longer' }), 'Finishes foes at low HP'),
    A('rattles', 'Rusted Hauberk', '🛡️', 45, { def: 4, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 14 : 24 }), { kind: 'guardPlayer', pct: 6 }, skill({ dmgPct: 15 }), ult({ healPlayerPct: 12 }), 'Jagged rings (thorns)'),
    A('rattles', 'Funeral Shroud', '🧣', 55, { def: 2, hp: 30 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 4 }), { kind: 'dodge', chance: 0.1 }, skill({ addStatus: { type: 'cursed', turns: 3 } }), ult({ addStatus: { type: 'cursed', turns: 3 }, text: 'curses foes within 4 tiles for 3 turns' }), 'Old linen that knits bone (regen)'),

    W('cogwick', 'Rivet Gun', '🔩', 55, { atk: 4 }, (l) => oh('marked', l === 1 ? 0.22 : 0.35, 3), { kind: 'bonusVsStatus', status: 'marked', pct: 15 }, skill({ dmgPct: 20, text: 'shots hit 20% harder' }), ult({ dmgPct: 20, text: 'shots hit 20% harder' }), 'Rivets mark foes'),
    W('cogwick', 'Boiler Hammer', '🔨', 65, { atk: 5 }, (l) => oh('burn', l === 1 ? 0.2 : 0.32, 3), { kind: 'execute', belowPct: 12 }, skill({ extraTurns: 2 }), ult({ extraTurns: 2 }), 'Scalding blows (burn)'),
    A('cogwick', 'Copper Casing', '🥉', 45, { def: 5, hp: 18 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 8 : 14 }), { kind: 'thorns', pct: 10 }, skill({ extraRadius: 1 }), ult({ extraRadius: 1 }), 'Thick plating (guards you)'),
    A('cogwick', 'Self-Winding Core', '⏱️', 60, { def: 3, hp: 22 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 4 }), { kind: 'dodge', chance: 0.1 }, skill({ extraTurns: 2 }), ult({ healPlayerPct: 12 }), 'Repairs itself (regen)'),

    W('owl', 'Rime Talons', '❄️', 55, { atk: 4 }, (l) => oh('chill', l === 1 ? 0.22 : 0.35, 2), { kind: 'bonusVsStatus', status: 'chill', pct: 15 }, skill({ dmgPct: 20 }), ult({ extraTurns: 1, text: 'chills for 1 turn longer' }), 'Chance to chill on hit'),
    W('owl', 'Moonlit Beak', '🌙', 65, { atk: 4, crit: 6 }, (l) => ({ kind: 'bonusVsStatus', status: 'chill', pct: l === 1 ? 18 : 30 }), oh('blind', 0.15, 2), skill({ addStatus: { type: 'blind', turns: 2 } }), ult({ addStatus: { type: 'marked', turns: 4 } }), 'Strikes chilled foes harder'),
    A('owl', 'Snowdown Mantle', '🧥', 45, { def: 2, hp: 20 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.13 : 0.22 }), { kind: 'regen', hp: 1 }, skill({ extraTurns: 1, text: 'chills for 1 turn longer' }), ult({ healPlayerPct: 12 }), 'Silent feathers (dodge)'),
    A('owl', 'Icebound Crest', '🧊', 55, { def: 4, hp: 18 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 15 : 26 }), { kind: 'guardPlayer', pct: 6 }, skill({ extraRadius: 1 }), ult({ dmgPct: 30, text: 'also deals 30% damage' }), 'Ice splinters (thorns)'),

    W('turtle', 'Coral Beak', '🦀', 50, { atk: 3, def: 1 }, (l) => ({ kind: 'healPlayerOnHit', hp: l === 1 ? 4 : 7 }), oh('chill', 0.15, 2), skill({ dmgPct: 20, text: 'shields for 20% more' }), ult({ dmgPct: 25 }), 'Each hit heals you'),
    W('turtle', 'Anchor Flail', '⚓', 65, { atk: 4, def: 2 }, (l) => oh('stun', l === 1 ? 0.12 : 0.2, 1), { kind: 'bonusVsStatus', status: 'chill', pct: 20 }, skill({ addStatus: { type: 'chill', turns: 3 }, text: 'chills foes beside you for 2 turns' }), ult({ addStatus: { type: 'stun', turns: 1 } }), 'Heavy swings (stun)'),
    A('turtle', 'Barnacle Plate', '🐚', 45, { def: 5, hp: 25 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 9 : 15 }), { kind: 'thorns', pct: 12 }, skill({ extraTurns: 2 }), ult({ extraTurns: 1, text: 'chills for 1 turn longer' }), 'A wall of shells (guards you)'),
    A('turtle', 'Tidepool Garden', '🌱', 60, { def: 3, hp: 35 }, (l) => ({ kind: 'regen', hp: l === 1 ? 3 : 5 }), { kind: 'guardPlayer', pct: 6 }, skill({ dmgPct: 15, text: 'shields for 15% more' }), ult({ healPlayerPct: 15 }), 'Living shell (regen)'),

    W('toad', 'Barbed Tongue', '👅', 55, { atk: 4 }, (l) => oh('bleed', l === 1 ? 0.22 : 0.34, 3), { kind: 'bonusVsStatus', status: 'poison', pct: 15 }, skill({ dmgPct: 20 }), ult({ dmgPct: 25 }), 'Barbs that bleed'),
    W('toad', 'Rotgut Gland', '🧪', 65, { atk: 4 }, (l) => ({ kind: 'bonusVsStatus', status: 'poison', pct: l === 1 ? 20 : 32 }), oh('cursed', 0.15, 3), skill({ addStatus: { type: 'poison', turns: 3 } }), ult({ addStatus: { type: 'poison', turns: 4 } }), 'Hits poisoned foes harder'),
    A('toad', 'Slick Hide', '💧', 45, { def: 3, hp: 22 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.12 : 0.2 }), { kind: 'regen', hp: 2 }, skill({ extraRadius: 1 }), ult({ extraRadius: 1 }), 'Blows slide off (dodge)'),
    A('toad', 'Mire King Crown', '👑', 60, { def: 4, hp: 30 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 15 : 25 }), { kind: 'guardPlayer', pct: 7 }, skill({ dmgPct: 15 }), ult({ extraTurns: 1, text: 'holds a foe 1 turn longer (not guardians)' }), 'Warty and proud (thorns)'),

    W('stag', 'Sunrise Antlers', '🌞', 60, { atk: 5 }, (l) => oh('burn', l === 1 ? 0.2 : 0.32, 3), { kind: 'bonusVsStatus', status: 'burn', pct: 15 }, skill({ dmgPct: 15 }), ult({ dmgPct: 25 }), 'Burning tines (burn)'),
    W('stag', 'Saint Bell', '🛎️', 70, { atk: 4, crit: 4 }, (l) => ({ kind: 'healPlayerOnHit', hp: l === 1 ? 4 : 7 }), oh('stun', 0.1, 1), skill({ addStatus: { type: 'stun', turns: 1 } }), ult({ healPlayerPct: 10 }), 'Each hit heals you'),
    A('stag', 'Gilded Barding', '🏇', 50, { def: 4, hp: 22 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 8 : 14 }), { kind: 'thorns', pct: 12 }, skill({ dmgPct: 15 }), ult({ addStatus: { type: 'blind', turns: 3 } }), 'Bright armour (guards you)'),
    A('stag', 'Meadow Garland', '🌸', 55, { def: 2, hp: 30 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 4 }), { kind: 'dodge', chance: 0.1 }, skill({ extraRadius: 1 }), ult({ healPlayerPct: 12 }), 'Flowers that never wilt (regen)'),

    W('quill', 'Prism Needles', '📌', 55, { atk: 4 }, (l) => oh('blind', l === 1 ? 0.18 : 0.3, 2), { kind: 'bonusVsStatus', status: 'blind', pct: 18 }, skill({ dmgPct: 20 }), ult({ dmgPct: 20 }), 'Dazzling needles (blind)'),
    W('quill', 'Splinter Ruff', '🎯', 60, { atk: 4, def: 1 }, (l) => oh('bleed', l === 1 ? 0.22 : 0.35, 3), { kind: 'execute', belowPct: 12 }, skill({ addStatus: { type: 'bleed', turns: 3 } }), ult({ extraTurns: 1 }), 'Splinters that bleed'),
    A('quill', 'Faceted Hide', '💠', 50, { def: 5, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 15 : 28 }), { kind: 'guardPlayer', pct: 6 }, skill({ extraRadius: 1 }), ult({ dmgPct: 20 }), 'More edges (thorns)'),
    A('quill', 'Rainbow Burrow', '🌈', 55, { def: 3, hp: 28 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 4 }), { kind: 'dodge', chance: 0.08 }, skill({ dmgPct: 15 }), ult({ healPlayerPct: 12 }), 'A warm place to hide (regen)'),

    W('stormwing', 'Thunder Talons', '⚡', 60, { atk: 4, crit: 4 }, (l) => oh('stun', l === 1 ? 0.1 : 0.17, 1), { kind: 'bonusVsStatus', status: 'stun', pct: 20 }, skill({ dmgPct: 15 }), ult({ dmgPct: 20 }), 'Shocking grip (stun)'),
    W('stormwing', 'Copper Spurs', '🔌', 70, { atk: 5 }, (l) => oh('marked', l === 1 ? 0.22 : 0.34, 3), { kind: 'mpOnHit', mp: 2 }, skill({ extraTurns: 1, text: 'jumps to 1 more foe' }), ult({ extraTurns: 1 }), 'Draws the lightning (marks foes)'),
    A('stormwing', 'Updraft Plumes', '🍃', 45, { def: 2, hp: 16 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.14 : 0.24 }), { kind: 'regen', hp: 1 }, skill({ dmgPct: 15 }), ult({ extraTurns: 1 }), 'Rides the wind (dodge)'),
    A('stormwing', 'Static Down', '🌩️', 55, { def: 3, hp: 20 }, (l) => ({ kind: 'thorns', pct: l === 1 ? 16 : 28 }), { kind: 'guardPlayer', pct: 6 }, skill({ addStatus: { type: 'marked', turns: 4 } }), ult({ healPlayerPct: 12 }), 'Shocks attackers (thorns)'),

    W('sanguine', 'Hollow Fangs', '🧛', 60, { atk: 4 }, (l) => ({ kind: 'lifesteal', pct: l === 1 ? 12 : 20 }), oh('bleed', 0.18, 3), skill({ dmgPct: 15 }), ult({ dmgPct: 20 }), 'Drinks deeper (lifesteal)'),
    W('sanguine', 'Scarlet Hooks', '🦂', 65, { atk: 5, crit: 4 }, (l) => oh('bleed', l === 1 ? 0.24 : 0.36, 3), { kind: 'bonusVsStatus', status: 'bleed', pct: 15 }, skill({ addStatus: { type: 'bleed', turns: 4 } }), ult({ addStatus: { type: 'bleed', turns: 3 } }), 'Chance to bleed on hit'),
    A('sanguine', 'Velvet Wings', '🦹', 50, { def: 2, hp: 18 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.13 : 0.22 }), { kind: 'regen', hp: 1 }, skill({ extraRadius: 1 }), ult({ healPlayerPct: 12 }), 'Gone in a flutter (dodge)'),
    A('sanguine', 'Beating Heart', '❤️', 65, { def: 3, hp: 34 }, (l) => ({ kind: 'regen', hp: l === 1 ? 3 : 5 }), { kind: 'thorns', pct: 12 }, skill({ dmgPct: 15 }), ult({ addStatus: { type: 'cursed', turns: 3 } }), 'It will not stop (regen)'),

    W('voidling', 'Starless Beak', '🌑', 60, { atk: 5 }, (l) => oh('cursed', l === 1 ? 0.2 : 0.32, 3), { kind: 'bonusVsStatus', status: 'cursed', pct: 15 }, skill({ dmgPct: 25 }), ult({ dmgPct: 20 }), 'Its touch curses'),
    W('voidling', 'Eight Regrets', '🕳️', 80, { atk: 5, crit: 6 }, (l) => ({ kind: 'execute', belowPct: l === 1 ? 15 : 22 }), { kind: 'mpOnHit', mp: 2 }, skill({ addStatus: { type: 'cursed', turns: 4 } }), ult({ addStatus: { type: 'marked', turns: 4 } }), 'Unmakes foes at low HP'),
    A('voidling', 'Folded Skin', '🎭', 55, { def: 3, hp: 20 }, (l) => ({ kind: 'dodge', chance: l === 1 ? 0.1 : 0.18 }), { kind: 'regen', hp: 2 }, skill({ extraRadius: 1 }), ult({ extraRadius: 1 }), 'Not quite there (dodge)'),
    A('voidling', 'Quiet Orbit', '🌌', 65, { def: 4, hp: 26 }, (l) => ({ kind: 'guardPlayer', pct: l === 1 ? 9 : 15 }), { kind: 'dodge', chance: 0.08 }, skill({ addStatus: { type: 'stun', turns: 2 } }), ult({ healPlayerPct: 15 }), 'Bends blows away from you (guards you)')
]);

export const gearFor = (companionId) => Object.values(COMPANION_GEAR).filter(i => i.companion === companionId);
export const gearTier = (item, tier) => item.tiers[tier - 1];
