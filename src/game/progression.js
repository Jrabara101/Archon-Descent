// ============================================================================
// PROGRESSION - pure stat, XP, damage and scaling math (no engine imports)
// Spec: docs/superpowers/specs/2026-12-03-progression-skills-overhaul-design.md
// ============================================================================

export const MAX_LEVEL = 50;

// Level-1 stats before gear (spec 5.1)
export const CLASS_BASE_STATS = {
    warrior:     { hp: 150, mp: 100, atk: 18, def: 10 },
    mage:        { hp: 80,  mp: 100, atk: 15, def: 0 },
    rogue:       { hp: 100, mp: 50,  atk: 12, def: 0 },
    paladin:     { hp: 115, mp: 50,  atk: 9,  def: 4 },
    necromancer: { hp: 75,  mp: 110, atk: 13, def: 0 },
    ranger:      { hp: 100, mp: 50,  atk: 13, def: 0 },
};

// Gained on every level-up (spec 5.1)
export const CLASS_GROWTH = {
    warrior:     { hp: 10, mp: 10, atk: 5,  def: 8 },
    mage:        { hp: 8,  mp: 15, atk: 9,  def: 7 },
    rogue:       { hp: 5,  mp: 10, atk: 15, def: 7 },
    paladin:     { hp: 15, mp: 25, atk: 5,  def: 10 },
    necromancer: { hp: 12, mp: 15, atk: 12, def: 7 },
    ranger:      { hp: 8,  mp: 15, atk: 15, def: 4 },
};

// XP needed to go from `level` to `level + 1`. Constants fitted by tests/progression.balance.test.mjs.
export const XP_A = 50;
export const XP_P = 1.5;
export function xpToNext(level) {
    if (level >= MAX_LEVEL) return Infinity;
    return Math.round(XP_A * Math.max(1, level) ** XP_P);
}

const clampLevel = level => Math.min(MAX_LEVEL, Math.max(1, Math.floor(level || 1)));

export function levelStats(classType, level) {
    const base = CLASS_BASE_STATS[classType] || CLASS_BASE_STATS.warrior;
    const grow = CLASS_GROWTH[classType] || CLASS_GROWTH.warrior;
    const n = clampLevel(level) - 1;
    return {
        maxHp: base.hp + grow.hp * n,
        maxMp: base.mp + grow.mp * n,
        atk: base.atk + grow.atk * n,
        def: base.def + grow.def * n,
    };
}

// --- Damage (spec 5.2): ratio mitigation, used for both directions ---
export const DEF_K = 100;
export const MITIGATION_CAP = 0.75;
export function mitigation(def) {
    const d = Math.max(0, def || 0);
    return Math.min(MITIGATION_CAP, d / (d + DEF_K));
}

export function computeHit(atk, def, { mult = 1, rng = Math.random, variance = true } = {}) {
    let dmg = Math.max(0, atk || 0) * (1 - mitigation(def)) * mult;
    if (variance !== false) dmg *= 0.9 + rng() * 0.2;
    return Math.max(1, Math.round(dmg));
}

// --- Derived player stats (spec 5.1) ---
export const HUB_PER_RANK = {
    vitality: { stat: 'maxHp', value: 15 },
    power: { stat: 'atk', value: 3 },
    ironSkin: { stat: 'def', value: 3 },
    arcaneWell: { stat: 'maxMp', value: 10 },
};

export function sumModifiers(mods, stat) {
    const out = { flat: 0, pct: 0 };
    (mods || []).forEach(m => {
        if (!m || m.stat !== stat) return;
        if (m.type === 'pct') out.pct += m.value || 0;
        else out.flat += m.value || 0;
    });
    return out;
}

export function derivePlayerStats({ classType, level, hub = {}, gear = {}, modifiers = [], buffs = {} } = {}) {
    const lv = levelStats(classType, level);
    const flat = { maxHp: lv.maxHp, maxMp: lv.maxMp, atk: lv.atk, def: lv.def };
    Object.entries(HUB_PER_RANK).forEach(([key, u]) => { flat[u.stat] += (hub[key] || 0) * u.value; });
    flat.atk += gear.atk || 0;
    flat.def += gear.def || 0;
    const out = {};
    for (const stat of ['maxHp', 'maxMp', 'atk', 'def']) {
        const m = sumModifiers(modifiers, stat);
        let pct = m.pct;
        if (stat === 'atk') pct += buffs.atkPct || 0;
        if (stat === 'def') pct += buffs.defPct || 0;
        const v = Math.round((flat[stat] + m.flat) * (1 + pct / 100));
        out[stat] = Math.max(stat === 'def' ? 0 : 1, v);
    }
    return out;
}

// --- Depth scaling (spec 5.4). Constants fitted by tests/progression.balance.test.mjs ---

// The level a player is expected to have at a depth: 1 per floor to depth 20, then 1 per 2 floors.
// Enemies grow with this curve so their strength tracks the player's.
export function paceCurve(depth) {
    const d = Math.max(0, depth || 0);
    return d <= 20 ? d : 20 + (d - 20) / 2;
}

// Added to an enemy type's base stats per pace level
export const ENEMY_GROWTH = { hp: 26, atk: 4.2, def: 1.2, xp: 10 };
export const ELITE_MULT = { hp: 1.7, atk: 1.35, xp: 2.2 };
export const BOSS_MULT = { hp: 7, atk: 1.7, def: 1.3, xp: 8 };

export function scaleEnemy(base, depth) {
    const p = paceCurve(depth);
    return {
        hp: Math.round(base.hp + ENEMY_GROWTH.hp * p),
        atk: Math.round(base.atk + ENEMY_GROWTH.atk * p),
        def: Math.round(base.def + ENEMY_GROWTH.def * p),
        xp: Math.round(base.xp + ENEMY_GROWTH.xp * p),
    };
}

// Found-gear stat bonus; rarityMult is the item's existing rarity multiplier
export function gearStatBonus(depth, rarityMult = 1) {
    return Math.max(1, Math.round((2 + Math.max(0, depth || 0) * 1.5) * rarityMult));
}

// Hazards (traps, barrels, boss slams) keep the same share of a typical player's HP as at depth 1
export function hazardScale(depth) {
    return 1 + 0.09 * Math.max(0, paceCurve(depth) - 1);
}

// Measured from real floors by tests/measureFloors.mjs (2026-12-03)
export const FLOOR_MODEL = {
    enemiesPerFloor: 11,
    killShare: 0.85,
    avgBase(depth) {
        if (depth <= 5) return { hp: 26, atk: 7, def: 1, xp: 26 };
        if (depth <= 10) return { hp: 52, atk: 13, def: 3, xp: 47 };
        if (depth <= 15) return { hp: 57, atk: 14, def: 3, xp: 86 };
        return { hp: 72, atk: 16, def: 4, xp: 130 };
    },
    eliteChance: depth => Math.min(0.30, 0.06 + depth * 0.01),
};

// Simulated level on arrival at the end of `depth`. Merchant floors (depth % 4) have no enemies;
// guardian floors (depth % 5) award the guardian's XP.
export function paceLevelAtDepth(depth, { xpBonusPct = 0 } = {}) {
    let lvl = 1, xp = 0;
    for (let d = 1; d <= depth; d++) {
        const e = scaleEnemy(FLOOR_MODEL.avgBase(d), d);
        let gain = 0;
        if (d % 5 === 0) gain = e.xp * BOSS_MULT.xp;
        else if (d % 4 !== 0) gain = FLOOR_MODEL.enemiesPerFloor * FLOOR_MODEL.killShare * e.xp * (1 + FLOOR_MODEL.eliteChance(d) * (ELITE_MULT.xp - 1));
        xp += gain * (1 + xpBonusPct / 100);
        while (lvl < MAX_LEVEL && xp >= xpToNext(lvl)) { xp -= xpToNext(lvl); lvl++; }
    }
    return lvl;
}

// Found gear: rarity sets the size of the bonus (a typical mid-run find is ~1.5, as in the balance sim)
export const GEAR_RARITY_MULT = { common: 0.8, rare: 1.1, epic: 1.5, legendary: 2 };

// Summoned adds (Void Spawn, boss minions) scale with depth but stay weaker than a normal enemy
export const MINION_MULT = { hp: 0.4, atk: 0.7 };
export function scaleMinion(base, depth) {
    const s = scaleEnemy(base, depth);
    return { ...s, hp: Math.max(1, Math.round(s.hp * MINION_MULT.hp)), atk: Math.max(1, Math.round(s.atk * MINION_MULT.atk)) };
}
