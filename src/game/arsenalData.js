// ============================================================================
// --- CLASS ARSENAL DATA (spec section 8) ---
// All 6 classes: 3 main-hand weapons + 2 off-hand shields each (30 items), Tiers I-V.
// statBonus is a plain number, like items made by generateProceduralItem.
// Each tier carries forward earlier enchant/skillMod/onKill/uniqueEffect.
// ============================================================================

export const armoryPrice = (tier) => 80 + 40 * tier;

// Deep-floor scaling for Armory purchases: keeps base stats exact through B04 and
// scales smoothly on deeper floors so Hub Arsenal gear stays competitive into the Void.
export function arsenalStatAtDepth(baseStat, depth = 1, slot = 'weapon') {
    const extraDepth = Math.max(0, Math.floor((depth || 1) - 4));
    const perFloor = slot === 'shield' ? 1.0 : 1.4;
    return Math.round(baseStat) + Math.floor(extraDepth * perFloor);
}

const fire = { enchant: 'fire' };
const frost = { enchant: 'frost' };
const poison = { enchant: 'poison' };
const thorns = { uniqueEffect: 'thorns' };
const lifesteal = { uniqueEffect: 'lifesteal' };
const soulHeal = { uniqueEffect: 'soul_heal' };
const manaOnKill = { uniqueEffect: 'mana_on_kill' };
const critBonus = { uniqueEffect: 'crit_bonus' };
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

const mk = (cls, slot, name, icon, unlockCost, tiers) => {
    const id = name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return [id, { id, cls, slot, name, icon, unlockCost, tiers }];
};

export const ARSENAL_DB = Object.fromEntries([
    // --- Warrior ---
    mk('warrior', 'weapon', 'Cinderjaw Greataxe', '🪓', 120, ladder([12, 18, 18, 18, 18],
        fire, { skillMod: SLAM_BURN }, { onKill: { kind: 'explode', pct: 50 } },
        ['+12 ATK.', '+18 ATK.', 'Hits burn the target.', 'Shield Slam also ignites.', 'Kills explode in embers.'])),
    mk('warrior', 'weapon', 'Oathbreaker Sword', '🗡️', 110, ladder([10, 15, 15, 15, 15],
        frost, { skillMod: { skill: 'shield_slam', addStatus: { type: 'chill', turns: 2 } } }, { onKill: { kind: 'explode', pct: 40 } },
        ['+10 ATK.', '+15 ATK.', 'Hits chill the target.', 'Shield Slam also chills.', 'Kills shatter in frost.'])),
    mk('warrior', 'weapon', 'Quake Maul', '🔨', 130, ladder([14, 21, 21, 21, 21],
        poison, { skillMod: { skill: 'shield_slam', addStatus: { type: 'stun', turns: 1 } } }, { onKill: { kind: 'explode', pct: 60 } },
        ['+14 ATK.', '+21 ATK.', 'Hits poison the target.', 'Shield Slam also stuns.', 'Kills cause a shockwave.'])),
    mk('warrior', 'shield', 'Bastion Tower Shield', '🛡️', 100, ladder([8, 12, 12, 12, 12],
        thorns, { skillMod: { skill: 'shield_slam', addStatus: { type: 'stun', turns: 1 } } }, { onKill: { kind: 'explode', pct: 30 } },
        ['+8 DEF.', '+12 DEF.', 'Reflects damage to attackers.', 'Shield Slam also stuns.', 'Kills burst outward.'])),
    mk('warrior', 'shield', 'Spiked Buckler', '🔰', 100, ladder([6, 9, 9, 9, 9],
        thorns, { skillMod: { skill: 'shield_slam', addStatus: { type: 'poison', turns: 3 } } }, { onKill: { kind: 'explode', pct: 30 } },
        ['+6 DEF.', '+9 DEF.', 'Spikes reflect damage.', 'Shield Slam also poisons.', 'Kills burst outward.'])),

    // --- Paladin ---
    mk('paladin', 'weapon', 'Dawnhammer', '🔨', 120, ladder([11, 17, 17, 17, 17],
        fire, { skillMod: { skill: 'holy_strike', addStatus: { type: 'burn', turns: 3 } } }, { onKill: { kind: 'healHp', pct: 8 } },
        ['+11 ATK.', '+17 ATK.', 'Hits burn the target.', 'Holy Strike also ignites.', 'Kills restore 8% max HP.'])),
    mk('paladin', 'weapon', 'Vow Blade', '⚔️', 115, ladder([10, 15, 15, 15, 15],
        lifesteal, { skillMod: { skill: 'holy_strike', bonusPowerPct: 25 } }, { onKill: { kind: 'explode', pct: 45 } },
        ['+10 ATK.', '+15 ATK.', 'Attacks siphon 15% damage as HP.', 'Holy Strike deals +25% damage.', 'Kills burst in golden light.'])),
    mk('paladin', 'weapon', 'Censer Flail', '⛓️', 125, ladder([12, 18, 18, 18, 18],
        frost, { skillMod: { skill: 'consecration', bonusHealPct: 10 } }, { onKill: { kind: 'healMp', amount: 8 } },
        ['+12 ATK.', '+18 ATK.', 'Hits chill the target.', 'Consecration also heals 10% max HP.', 'Kills restore 8 MP.'])),
    mk('paladin', 'shield', 'Sunward Aegis', '🛡️', 110, ladder([9, 14, 14, 14, 14],
        thorns, { skillMod: { skill: 'divine_shield', bonusHealPct: 15 } }, { onKill: { kind: 'explode', pct: 35 } },
        ['+9 DEF.', '+14 DEF.', 'Reflects damage to attackers.', 'Divine Shield also heals 15% max HP.', 'Kills flare with radiant thorns.'])),
    mk('paladin', 'shield', 'Reliquary Shield', '✝️', 105, ladder([7, 11, 11, 11, 11],
        soulHeal, { skillMod: { skill: 'lay_on_hands', bonusMp: 15 } }, { onKill: { kind: 'cdRefund', turns: 1 } },
        ['+7 DEF.', '+11 DEF.', 'Kills restore 5% max HP.', 'Lay on Hands also restores 15 MP.', 'Kills cut skill cooldowns by 1.'])),

    // --- Mage ---
    mk('mage', 'weapon', 'Ashwood Staff', '🪄', 115, ladder([10, 16, 16, 16, 16],
        fire, { skillMod: { skill: 'fireball', bonusPowerPct: 25 } }, { onKill: { kind: 'explode', pct: 50 } },
        ['+10 ATK.', '+16 ATK.', 'Hits burn the target.', 'Fireball deals +25% damage.', 'Kills explode in cinders.'])),
    mk('mage', 'weapon', 'Frostspire Rod', '❄️', 120, ladder([11, 17, 17, 17, 17],
        frost, { skillMod: { skill: 'frost_nova', addStatus: { type: 'stun', turns: 1 } } }, { onKill: { kind: 'healMp', amount: 10 } },
        ['+11 ATK.', '+17 ATK.', 'Hits chill the target.', 'Frost Nova also stuns 1 turn.', 'Kills restore 10 MP.'])),
    mk('mage', 'weapon', 'Stormglass Wand', '⚡', 125, ladder([12, 18, 18, 18, 18],
        critBonus, { skillMod: { skill: 'chain_lightning', addStatus: { type: 'stun', turns: 1 } } }, { onKill: { kind: 'cdRefund', turns: 1 } },
        ['+12 ATK.', '+18 ATK.', '+10% crit chance.', 'Chain Lightning also stuns 1 turn.', 'Kills cut skill cooldowns by 1.'])),
    mk('mage', 'shield', 'Tome of Embers', '📕', 105, ladder([6, 10, 10, 10, 10],
        manaOnKill, { skillMod: { skill: 'fireball', bonusMp: 10 } }, { onKill: { kind: 'explode', pct: 40 } },
        ['+6 DEF.', '+10 DEF.', 'Kills restore 6 MP.', 'Fireball refunds 10 MP.', 'Kills burst in flame.'])),
    mk('mage', 'shield', 'Orb of Stillness', '🔮', 110, ladder([8, 12, 12, 12, 12],
        manaOnKill, { skillMod: { skill: 'blink', bonusMp: 12 } }, { onKill: { kind: 'healHp', pct: 6 } },
        ['+8 DEF.', '+12 DEF.', 'Kills restore 6 MP.', 'Blink restores 12 MP.', 'Kills restore 6% max HP.'])),

    // --- Rogue ---
    mk('rogue', 'weapon', 'Twinfang Daggers', '🗡️', 120, ladder([11, 17, 17, 17, 17],
        poison, { skillMod: { skill: 'poison_blade', bonusPowerPct: 30 } }, { onKill: { kind: 'cdRefund', turns: 1 } },
        ['+11 ATK.', '+17 ATK.', 'Hits poison the target.', 'Poison Blade deals +30% damage.', 'Kills cut skill cooldowns by 1.'])),
    mk('rogue', 'weapon', 'Nightneedle', '🪡', 125, ladder([12, 18, 18, 18, 18],
        critBonus, { skillMod: { skill: 'fan_of_knives', addStatus: { type: 'bleed', turns: 3 } } }, { onKill: { kind: 'cdRefund', turns: 1 } },
        ['+12 ATK.', '+18 ATK.', '+10% crit chance.', 'Fan of Knives also inflicts bleed.', 'Kills cut skill cooldowns by 1.'])),
    mk('rogue', 'weapon', 'Gutter Kris', '🔪', 110, ladder([10, 15, 15, 15, 15],
        lifesteal, { skillMod: { skill: 'poison_blade', addStatus: { type: 'stun', turns: 1 } } }, { onKill: { kind: 'explode', pct: 45 } },
        ['+10 ATK.', '+15 ATK.', 'Attacks siphon 15% damage as HP.', 'Poison Blade also stuns 1 turn.', 'Kills burst in venom.'])),
    mk('rogue', 'shield', 'Parrying Dirk', '⚔️', 100, ladder([7, 11, 11, 11, 11],
        thorns, { skillMod: { skill: 'shadowstep', bonusHealPct: 10 } }, { onKill: { kind: 'cdRefund', turns: 1 } },
        ['+7 DEF.', '+11 DEF.', 'Reflects damage to attackers.', 'Shadowstep also heals 10% max HP.', 'Kills cut skill cooldowns by 1.'])),
    mk('rogue', 'shield', 'Smoke Charm', '💨', 105, ladder([6, 10, 10, 10, 10],
        critBonus, { skillMod: { skill: 'smoke_bomb', bonusHealPct: 10 } }, { onKill: { kind: 'healHp', pct: 7 } },
        ['+6 DEF.', '+10 DEF.', '+10% crit chance.', 'Smoke Bomb also heals 10% max HP.', 'Kills restore 7% max HP.'])),

    // --- Necromancer ---
    mk('necromancer', 'weapon', 'Gravecaller Scythe', '⚰️', 125, ladder([12, 18, 18, 18, 18],
        lifesteal, { skillMod: { skill: 'drain_life', addStatus: { type: 'cursed', turns: 3 } } }, { onKill: { kind: 'explode', pct: 50 } },
        ['+12 ATK.', '+18 ATK.', 'Attacks siphon 15% damage as HP.', 'Drain Life also curses the target.', 'Kills detonate in dark fire.'])),
    mk('necromancer', 'weapon', 'Bone Sceptre', '🦴', 115, ladder([10, 16, 16, 16, 16],
        poison, { skillMod: { skill: 'raise_skeleton', bonusPowerPct: 25 } }, { onKill: { kind: 'healHp', pct: 8 } },
        ['+10 ATK.', '+16 ATK.', 'Hits poison the target.', 'Raise Skeleton summons +25% stronger skeletons.', 'Kills restore 8% max HP.'])),
    mk('necromancer', 'weapon', 'Wailing Staff', '👻', 120, ladder([11, 17, 17, 17, 17],
        frost, { skillMod: { skill: 'curse_of_weakness', addStatus: { type: 'chill', turns: 3 } } }, { onKill: { kind: 'healMp', amount: 10 } },
        ['+11 ATK.', '+17 ATK.', 'Hits chill the target.', 'Curse of Weakness also chills.', 'Kills restore 10 MP.'])),
    mk('necromancer', 'shield', 'Black Phylactery', '⚱️', 110, ladder([7, 11, 11, 11, 11],
        soulHeal, { skillMod: { skill: 'bone_armor', bonusPowerPct: 25 } }, { onKill: { kind: 'healHp', pct: 8 } },
        ['+7 DEF.', '+11 DEF.', 'Kills restore 5% max HP.', 'Bone Armor shield is +25% stronger.', 'Kills restore 8% max HP.'])),
    mk('necromancer', 'shield', 'Lantern of Souls', '🏮', 105, ladder([6, 10, 10, 10, 10],
        manaOnKill, { skillMod: { skill: 'drain_life', bonusMp: 10 } }, { onKill: { kind: 'cdRefund', turns: 1 } },
        ['+6 DEF.', '+10 DEF.', 'Kills restore 6 MP.', 'Drain Life also restores 10 MP.', 'Kills cut skill cooldowns by 1.'])),

    // --- Ranger ---
    mk('ranger', 'weapon', 'Thornbow', '🏹', 120, ladder([11, 17, 17, 17, 17],
        poison, { skillMod: { skill: 'piercing_shot', addStatus: { type: 'poison', turns: 4 } } }, { onKill: { kind: 'explode', pct: 45 } },
        ['+11 ATK.', '+17 ATK.', 'Shots poison the target.', 'Piercing Shot also poisons.', 'Kills burst in thorns.'])),
    mk('ranger', 'weapon', 'Galecaller Longbow', '🌪️', 125, ladder([12, 18, 18, 18, 18],
        frost, { skillMod: { skill: 'multishot', bonusPowerPct: 25 } }, { onKill: { kind: 'cdRefund', turns: 1 } },
        ['+12 ATK.', '+18 ATK.', 'Shots chill the target.', 'Multishot deals +25% damage.', 'Kills cut skill cooldowns by 1.'])),
    mk('ranger', 'weapon', "Hunter's Crossbow", '🎯', 130, ladder([13, 20, 20, 20, 20],
        critBonus, { skillMod: { skill: 'piercing_shot', bonusPowerPct: 30 } }, { onKill: { kind: 'explode', pct: 50 } },
        ['+13 ATK.', '+20 ATK.', '+10% crit chance.', 'Piercing Shot deals +30% damage.', 'Kills shatter outward.'])),
    mk('ranger', 'shield', 'Endless Quiver', '🏹', 105, ladder([6, 10, 10, 10, 10],
        critBonus, { skillMod: { skill: 'multishot', bonusMp: 8 } }, { onKill: { kind: 'cdRefund', turns: 1 } },
        ['+6 DEF.', '+10 DEF.', '+10% crit chance.', 'Multishot refunds 8 MP.', 'Kills cut skill cooldowns by 1.'])),
    mk('ranger', 'shield', "Falconer's Glove", '🧤', 105, ladder([7, 11, 11, 11, 11],
        critBonus, { skillMod: { skill: 'disengage', bonusHealPct: 10 } }, { onKill: { kind: 'healHp', pct: 6 } },
        ['+7 DEF.', '+11 DEF.', '+10% crit chance.', 'Disengage also heals 10% max HP.', 'Kills restore 6% max HP.']))
]);

export const arsenalFor = (cls) => Object.values(ARSENAL_DB).filter(i => i.cls === cls);
