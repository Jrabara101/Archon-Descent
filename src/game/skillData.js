// ============================================================================
// --- SKILL DATA (spec 5.6–5.8) ---
// Numbers, prices and tier rules for every passive, active and ultimate.
// Behaviour lives in skillActions.js (one function per active/ultimate) and at
// passive hook points (passives.js). Approach C: data here, code there.
// ============================================================================

const S = (id, cls, kind, name, desc, t5, extra = {}) => ({ id, cls, kind, name, desc, t5, price: 0, ...extra });
const P = (id, cls, name, desc, t5, starter = false) => S(id, cls, 'passive', name, desc, t5, { starter, price: starter ? 0 : 150 });
const A = (id, cls, name, desc, t5, cooldown, mp, isNew = false) => S(id, cls, 'active', name, desc, t5, { cooldown, mp, starter: !isNew, price: isNew ? 200 : 0 });
const U = (id, cls, name, desc, t5, mp) => S(id, cls, 'ultimate', name, desc, t5, { cooldown: 20, mp, starter: true, price: 0 });

const LIST = [
    // --- Warrior ---
    P('unbreakable', 'warrior', 'Unbreakable', '+25% DEF below 30% HP.', 'Also +15% ATK.', true),
    P('bloodrage', 'warrior', 'Bloodrage', '+1% ATK per 2% HP missing.', 'Kills heal 5% max HP.'),
    P('bulwark', 'warrior', 'Bulwark', '15% chance to fully block a melee hit.', 'A block stuns the attacker 1 turn.'),
    A('shield_slam', 'warrior', 'Shield Slam', 'Strikes and stuns all orthogonally adjacent enemies for 2 turns.', 'Stun lasts 3 turns.', 5, 0),
    A('battle_cry', 'warrior', 'Battle Cry', 'Bolsters ATK and DEF by 25% for 8 turns.', 'Also heals 15% max HP.', 10, 0),
    A('whirlwind', 'warrior', 'Whirlwind', 'ATK×1.2 to all 8 adjacent tiles.', '1-turn stun.', 7, 15, true),
    A('charge', 'warrior', 'Charge', 'Dash up to 3 tiles in a straight line to the nearest enemy: ATK×1.5 and heavy knockback.', '2-turn stun.', 6, 10, true),
    U('titans_wrath', 'warrior', "Titan's Wrath", 'Crushes all foes within 2 tiles for 2× ATK, stuns for 2 turns, and triggers Battle Cry.', 'Radius 3.', 0),
    // --- Mage ---
    P('mana_shield', 'mage', 'Mana Shield', '25% of damage taken is paid from MP.', '40%.', true),
    P('elemental_attunement', 'mage', 'Elemental Attunement', 'Burn and chill last 2 turns longer.', 'Burn always spreads.'),
    P('arcane_flow', 'mage', 'Arcane Flow', 'A spell kill refunds 50% of its MP.', 'Also −1 to all cooldowns.'),
    A('fireball', 'mage', 'Fireball', 'Bolt at the nearest visible foe (up to 7 tiles) for 2× ATK and a 3-turn Burn.', 'Splashes the 8 tiles around the target.', 3, 20),
    A('frost_nova', 'mage', 'Frost Nova', 'Damages and chills all 8 surrounding tiles for 4 turns.', 'Freeze: enemies skip 1 turn.', 6, 15),
    A('chain_lightning', 'mage', 'Chain Lightning', 'ATK×1.3 to the nearest enemy, then jumps to 2 more within 3 tiles at ATK×0.8.', '4 jumps.', 5, 25, true),
    A('blink', 'mage', 'Blink', 'Teleport 3 tiles directly away from the nearest enemy.', 'Next spell costs 0 MP.', 6, 15, true),
    U('meteor_storm', 'mage', 'Meteor Storm', 'Blasts the nearest visible foe and everyone within 2 tiles for 2.5× ATK and a 4-turn Burn.', 'A second meteor hits the next-nearest enemy.', 35),
    // --- Rogue ---
    P('opportunist', 'rogue', 'Opportunist', '+20% damage to poisoned or stunned enemies.', '+35%.', true),
    P('evasion', 'rogue', 'Evasion', '15% chance to dodge any attack.', 'A dodge refunds 1 cooldown turn.'),
    P('cutpurse', 'rogue', 'Cutpurse', '+25% gold; kills have a 10% chance to drop a potion.', '20% potion chance.'),
    A('shadowstep', 'rogue', 'Shadowstep', 'Blinks up to 3 tiles to a clear visible floor tile and grabs loot there.', 'Next hit is a sneak attack.', 4, 0),
    A('poison_blade', 'rogue', 'Poison Blade', 'Strikes an adjacent foe for 1.3× ATK and inflicts 5 turns of Poison.', 'Poison spreads on death.', 7, 0),
    A('fan_of_knives', 'rogue', 'Fan of Knives', 'ATK×0.8 to all enemies within 2 tiles, plus 3 turns of poison.', 'Radius 3.', 6, 15, true),
    A('smoke_bomb', 'rogue', 'Smoke Bomb', 'Enemies within 3 tiles lose track of you and start searching; your next hits are sneak attacks.', 'Also a 1-turn stun.', 9, 10, true),
    U('death_mark', 'rogue', 'Death Mark', 'Teleports beside the lowest-HP visible foe (up to 10 tiles) for a 3.3× ATK strike.', 'Cooldown resets if it kills.', 0),
    // --- Paladin ---
    P('aura_of_light', 'paladin', 'Aura of Light', 'Regenerate 1% max HP per turn.', '2%.', true),
    P('retribution', 'paladin', 'Retribution', 'Heals deal 50% of the amount to an adjacent enemy.', 'All adjacent enemies.'),
    P('devotion', 'paladin', 'Devotion', 'Skill MP costs −25%.', '−40%.'),
    A('holy_strike', 'paladin', 'Holy Strike', 'Smites an adjacent foe for 1.4× ATK and heals you for 30% of the damage dealt.', 'Heals 50% of the damage.', 4, 0),
    A('lay_on_hands', 'paladin', 'Lay on Hands', 'Restores 30% of max HP and cleanses all status ailments.', '3 turns of damage immunity.', 9, 20),
    A('consecration', 'paladin', 'Consecration', 'A 3×3 holy zone for 5 turns; enemies inside take ATK×0.5 per turn.', '5×5.', 8, 25, true),
    A('divine_shield', 'paladin', 'Divine Shield', 'Immune to damage for 2 turns.', '3 turns.', 12, 30, true),
    U('divine_judgment', 'paladin', 'Divine Judgment', 'Heals 50% Max HP, lifts curses, and smites all adjacent foes for 1.8× ATK.', '5×5 area.', 30),
    // --- Necromancer ---
    P('soul_harvest', 'necromancer', 'Soul Harvest', 'Each kill restores 5 MP.', 'Also 3% HP.', true),
    P('bone_lord', 'necromancer', 'Bone Lord', 'Raise Skeleton keeps +1 skeleton.', '+2.'),
    P('corpse_blast', 'necromancer', 'Corpse Blast', "Kills explode for 30% of the victim's max HP onto adjacent enemies.", '50%.'),
    A('raise_skeleton', 'necromancer', 'Raise Skeleton', 'Summons a skeletal companion that fights beside you for 60 turns.', "Skeletons don't expire.", 6, 25),
    A('drain_life', 'necromancer', 'Drain Life', 'Ranged bolt (up to 7 tiles) dealing 1.5× ATK and healing you for 40% of damage dealt.', 'Heals 70%.', 4, 20),
    A('curse_of_weakness', 'necromancer', 'Curse of Weakness', 'Nearest enemy within 7 tiles deals −40% damage and takes +25% damage for 5 turns.', 'Also curses enemies within 2 tiles of it.', 7, 15, true),
    A('bone_armor', 'necromancer', 'Bone Armor', 'A shield absorbing 20% max HP, +5% per living skeleton.', 'Explodes when it breaks.', 10, 20, true),
    U('army_of_the_dead', 'necromancer', 'Army of the Dead', 'Raises up to 3 skeleton companions at once for 60 turns.', '5 skeletons.', 40),
    // --- Ranger ---
    P('eagle_eye', 'ranger', 'Eagle Eye', 'Basic shot range 5 instead of 4. Tier III+: +10% crit.', 'Range 6.', true),
    P('kiting', 'ranger', 'Kiting', 'After stepping away from an enemy, the next shot deals +30%.', '+50%.'),
    P('steady_aim', 'ranger', 'Steady Aim', "+20% crit chance if you didn't move last turn.", 'Crits pierce.'),
    A('piercing_shot', 'ranger', 'Piercing Shot', 'Fires across your sightline, piercing every enemy in a line for 1.3× ATK.', '2-turn stun on the first enemy hit.', 4, 0),
    A('snare_trap', 'ranger', 'Snare Trap', 'Plants a floor trap that deals 1.4× ATK and stuns the enemy that steps on it.', 'Places 2 traps.', 6, 0),
    A('disengage', 'ranger', 'Disengage', 'Leap 3 tiles away from the nearest enemy and chill it for 2 turns.', "Next shot is free (doesn't use the turn).", 6, 10, true),
    A('multishot', 'ranger', 'Multishot', 'Shoot the 3 nearest visible enemies in range for ATK×0.9 each.', '5 targets.', 5, 15, true),
    U('rain_of_arrows', 'ranger', 'Rain of Arrows', 'Rains arrows on every visible enemy in range for 1.4× ATK.', 'Chills everything hit.', 0),
];

export const SKILL_DB = Object.fromEntries(LIST.map(s => [s.id, s]));

// Souls to reach each tier (index = tier). Tier I is owning the skill.
export const TIER_COSTS = [0, 0, 40, 75, 125, 200];
export const MAX_TIER = 5;

export const tierPower = tier => (tier >= 4 ? 1.4 : tier >= 2 ? 1.2 : 1);
export const tierCooldownCut = tier => (tier >= 3 ? 1 : 0);
export const passiveScale = tier => (tier >= 3 ? 1.2 : 1);

export function skillsForClass(cls, kind) {
    return LIST.filter(s => s.cls === cls && (!kind || s.kind === kind));
}

// The free kit every class starts with: its two original actives, its ultimate, its starter passive
export function starterKit(cls) {
    const actives = skillsForClass(cls, 'active').filter(s => s.starter).map(s => s.id);
    return {
        passive: skillsForClass(cls, 'passive').find(s => s.starter).id,
        actives: [actives[0], actives[1], null],
        ultimate: skillsForClass(cls, 'ultimate')[0].id,
    };
}

// Hub preview (spec 5.9): what buying or upgrading this skill changes next. `tier` is the current tier.
const ROMAN_TIER = ['', 'I', 'II', 'III', 'IV', 'V'];
export function nextTierText(id, tier) {
    const s = SKILL_DB[id];
    if (!s || tier >= MAX_TIER) return null;
    const next = tier + 1;
    if (next === 1) return 'Unlock: ' + s.desc;
    if (next === 2) return 'Tier II: +20% power';
    if (next === 3) {
        if (id === 'eagle_eye') return 'Tier III: +10% crit';
        return s.kind === 'passive' ? 'Tier III: +20% to its numbers' : 'Tier III: −1 cooldown';
    }
    if (next === 4) return 'Tier IV: +40% power in total';
    return `Tier ${ROMAN_TIER[next]}: ${s.t5}`;
}

export function ownedTier(meta, id) {
    return (meta && meta.skills && meta.skills[id]) || 0;
}

// Keep only owned, same-class, right-kind, unique picks; fall back to the starter kit
export function sanitizeLoadout(cls, loadout, owned) {
    const kit = starterKit(cls);
    const has = id => !!(owned && owned[id] > 0);
    if (!loadout) {
        return { passive: kit.passive, actives: kit.actives.map(id => (id && has(id) ? id : null)), ultimate: kit.ultimate };
    }
    const ok = (id, kind) => !!id && SKILL_DB[id] && SKILL_DB[id].cls === cls && SKILL_DB[id].kind === kind && has(id);
    const passive = ok(loadout.passive, 'passive') ? loadout.passive : kit.passive;
    const actives = [];
    for (const id of loadout.actives || []) {
        if (actives.length >= 3) break;
        if (ok(id, 'active') && !actives.includes(id)) actives.push(id);
    }
    // A run never starts with no skills: an empty pick falls back to the free kit
    if (!actives.length) kit.actives.forEach(id => { if (id && has(id)) actives.push(id); });
    while (actives.length < 3) actives.push(null);
    return { passive, actives, ultimate: kit.ultimate };
}
