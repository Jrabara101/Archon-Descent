// ============================================================================
// --- CLASS ARSENAL DATA (spec section 8) ---
// Warrior: 3 main-hand weapons + 2 shields, Tiers I-V. Pure data.
// statBonus is a plain number, like items made by generateProceduralItem.
// Each tier carries forward earlier enchant/skillMod/onKill/uniqueEffect.
// ============================================================================

export const armoryPrice = (tier) => 80 + 40 * tier;

const fire = { enchant: 'fire' };
const SLAM_BURN = { skill: 'shield_slam', addStatus: { type: 'burn', turns: 3 } };

function ladder(stats, extra3, extra4, extra5, texts) {
    return stats.map((statBonus, i) => {
        const t = { statBonus, text: texts[i] };
        if (i >= 2) Object.assign(t, extra3);
        if (i >= 3) Object.assign(t, extra4);
        if (i >= 4) Object.assign(t, extra5);
        return t;
    });
}

const mk = (slot, name, icon, unlockCost, tiers) => {
    const id = name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return [id, { id, cls: 'warrior', slot, name, icon, unlockCost, tiers }];
};

export const ARSENAL_DB = Object.fromEntries([
    mk('weapon', 'Cinderjaw Greataxe', '🪓', 120, ladder([12, 18, 18, 18, 18],
        fire, { skillMod: SLAM_BURN }, { onKill: { kind: 'explode', pct: 50 } },
        ['+12 ATK.', '+18 ATK.', 'Hits burn the target.', 'Shield Slam also ignites.', 'Kills explode in embers.'])),
    mk('weapon', 'Oathbreaker Sword', '🗡️', 110, ladder([10, 15, 15, 15, 15],
        { enchant: 'frost' }, { skillMod: { skill: 'shield_slam', addStatus: { type: 'chill', turns: 2 } } }, { onKill: { kind: 'explode', pct: 40 } },
        ['+10 ATK.', '+15 ATK.', 'Hits chill the target.', 'Shield Slam also chills.', 'Kills shatter in frost.'])),
    mk('weapon', 'Quake Maul', '🔨', 130, ladder([14, 21, 21, 21, 21],
        { enchant: 'poison' }, { skillMod: { skill: 'shield_slam', addStatus: { type: 'stun', turns: 1 } } }, { onKill: { kind: 'explode', pct: 60 } },
        ['+14 ATK.', '+21 ATK.', 'Hits poison the target.', 'Shield Slam also stuns.', 'Kills cause a shockwave.'])),
    mk('shield', 'Bastion Tower Shield', '🛡️', 100, ladder([8, 12, 12, 12, 12],
        { uniqueEffect: 'thorns' }, { skillMod: { skill: 'shield_slam', addStatus: { type: 'stun', turns: 1 } } }, { onKill: { kind: 'explode', pct: 30 } },
        ['+8 DEF.', '+12 DEF.', 'Reflects damage to attackers.', 'Shield Slam also stuns.', 'Kills burst outward.'])),
    mk('shield', 'Spiked Buckler', '🔰', 100, ladder([6, 9, 9, 9, 9],
        { uniqueEffect: 'thorns' }, { skillMod: { skill: 'shield_slam', addStatus: { type: 'poison', turns: 3 } } }, { onKill: { kind: 'explode', pct: 30 } },
        ['+6 DEF.', '+9 DEF.', 'Spikes reflect damage.', 'Shield Slam also poisons.', 'Kills burst outward.']))
]);

export const arsenalFor = (cls) => Object.values(ARSENAL_DB).filter(i => i.cls === cls);
