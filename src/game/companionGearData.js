// ============================================================================
// --- COMPANION GEAR DATA (spec section 9) ---
// Wolf and Drake: 5 weapons + 5 armors each, Tiers I-V. Pure data.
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
    const bits = [];
    if (e.dmgPct) bits.push(`deals +${e.dmgPct}% damage`);
    if (e.healPlayerPct) bits.push(`heals the player ${e.healPlayerPct}%`);
    if (e.extraTurns) bits.push(`lasts ${e.extraTurns} turn longer`);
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
    A('drake', 'Wyrmheart Aegis', '❤️‍🔥', 60, { def: 3, hp: 30 }, (l) => ({ kind: 'regen', hp: l === 1 ? 2 : 4 }), { kind: 'guardPlayer', pct: 8 }, burnSk, ult({ healPlayerPct: 15 }), 'Heart of fire (regen)')
]);

export const gearFor = (companionId) => Object.values(COMPANION_GEAR).filter(i => i.companion === companionId);
export const gearTier = (item, tier) => item.tiers[tier - 1];
