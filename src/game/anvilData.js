// ============================================================================
// --- ARCANE ANVIL DATA (spec section 10) ---
// Weapon upgrades (+1..+5), 8 enchants (weapon + companion collar),
// 4 element reactions, and rising mid-run skill swap costs. Pure data.
// ============================================================================

export const MAX_WEAPON_UPGRADE = 5;
export const UPGRADE_ATK_STEP = 3;
const UPGRADE_COSTS = [50, 90, 140, 200, 275];

export function upgradeCost(currentLevel) {
    const lv = Math.max(0, Math.floor(currentLevel || 0));
    return lv < MAX_WEAPON_UPGRADE ? UPGRADE_COSTS[lv] : null;
}

export function weaponDisplayName(name, level) {
    const base = String(name || 'Weapon').replace(/\s+\+\d+$/, '');
    const lv = Math.max(0, Math.min(MAX_WEAPON_UPGRADE, Math.floor(level || 0)));
    return lv > 0 ? `${base} +${lv}` : base;
}

export const ENCHANTS = [
    { id: 'fire', name: 'Ember', icon: '🔥', status: 'burn', cost: 75, effect: 'Burn on hit' },
    { id: 'frost', name: 'Rime', icon: '❄️', status: 'chill', cost: 75, effect: 'Chill (slow) on hit' },
    { id: 'poison', name: 'Venom', icon: '☠️', status: 'poison', cost: 75, effect: 'Poison on hit' },
    { id: 'storm', name: 'Storm', icon: '⚡', status: 'shock', cost: 90, effect: 'Lightning arcs to nearby foes (+1 per upgrade)' },
    { id: 'bloodletter', name: 'Bloodletter', icon: '🩸', status: 'bleed', cost: 90, effect: 'Bleed on hit; worse when target moves' },
    { id: 'radiant', name: 'Radiant', icon: '✨', status: null, cost: 90, effect: 'Small heal to player (double vs undead)' },
    { id: 'void', name: 'Void', icon: '🌑', status: 'cursed', cost: 90, effect: 'Curse: target takes extra damage' },
    { id: 'gale', name: 'Gale', icon: '💨', status: 'stun', cost: 90, effect: 'Knockback 1; wall slam stuns' }
];

export const ENCHANT_MAP = Object.fromEntries(ENCHANTS.map(e => [e.id, e]));

export const UNDEAD_KEYS = new Set(['skeleton_archer', 'bound_wraith', 'bone_colossus', 'drowned_husk', 'captain_osric', 'bone_bishop']);

export const REACTIONS = {
    shatter: { id: 'shatter', name: 'SHATTER!', pair: ['burn', 'chill'], color: '#7dd3fc', clears: 'chill' },
    superconduct: { id: 'superconduct', name: 'SUPERCONDUCT!', pair: ['shock', 'chill'], color: '#a5f3fc', clears: 'shock' },
    toxic_flare: { id: 'toxic_flare', name: 'TOXIC FLARE!', pair: ['poison', 'burn'], color: '#a3e635', clears: 'poison' },
    hemorrhage: { id: 'hemorrhage', name: 'HEMORRHAGE!', pair: ['bleed', 'cursed'], color: '#fb7185', clears: 'cursed' }
};

export function findReaction(existingStatuses, incomingType) {
    if (!incomingType || !Array.isArray(existingStatuses) || existingStatuses.length === 0) return null;
    for (const r of Object.values(REACTIONS)) {
        const [a, b] = r.pair;
        if (incomingType === a && existingStatuses.includes(b)) return r;
        if (incomingType === b && existingStatuses.includes(a)) return r;
    }
    return null;
}

export function skillSwapCost(swapCount) {
    return 60 + 40 * Math.max(0, Math.floor(swapCount || 0));
}
