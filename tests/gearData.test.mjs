import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_DB } from '../src/game/companionData.js';
import { COMPANION_GEAR, gearFor, gearTier, beastmasterPrice } from '../src/game/companionGearData.js';
import { ARSENAL_DB, arsenalFor, armoryPrice } from '../src/game/arsenalData.js';
import { SKILL_DB } from '../src/game/skillData.js';

const KINDS = [
    'onHitStatus', 'bonusVsStatus', 'execute', 'thorns', 'dodge', 'regen',
    'guardPlayer', 'goldOnHit', 'skillMod', 'ultMod',
    'lifesteal', 'healPlayerOnHit', 'mpOnHit'
];

const SPEC_GEAR_NAMES = {
    wolf: {
        weapon: ['Frostfang Bite', 'Bloodmoon Claws', 'Howling Fangs', 'Ghostpaw Talons', "Alpha's Maw"],
        armor: ['Pack Leader Harness', 'Winterhide Coat', 'Spiritweave Vest', 'Ironbark Barding', 'Moonlit Mantle']
    },
    drake: {
        weapon: ['Cinder Talons', 'Magma Fang', 'Ashstorm Wings', 'Phoenix Spur', 'Inferno Crown'],
        armor: ['Scaleplate of Embers', 'Obsidian Hide', 'Smoulder Cloak', 'Hoardguard Mail', 'Wyrmheart Aegis']
    },
    golem: {
        weapon: ['Quake Fists', 'Boulder Hurl', 'Spiked Knuckles', 'Magnetite Grip', 'Runehammer Arms'],
        armor: ['Granite Shell', 'Mirror Plating', 'Moss Mantle', 'Rune Core', 'Fortress Frame']
    },
    wisp: {
        weapon: ['Spark Mote', 'Sunbeam Lens', 'Will-o-Fire', 'Starshard', 'Echo Flame'],
        armor: ['Glass Shell', 'Shimmer Veil', 'Candle Ward', 'Prism Coat', 'Beacon Halo']
    },
    nyx: {
        weapon: ['Shadow Claws', 'Venom Whiskers', 'Silent Talons', 'Moonlit Fang', 'Nine-Lives Bell'],
        armor: ['Shade Silk', 'Velvet Cloak', "Thief's Harness", 'Midnight Fur', 'Twin-Tail Ward']
    },
    moth: {
        weapon: ['Dust Stinger', 'Sunpollen', 'Glimmer Proboscis', 'Radiant Barb', 'Nectar Lance'],
        armor: ['Halo Silk', 'Cocoon Shell', 'Dawnwing Veil', 'Pollen Mantle', 'Sanctum Robe']
    },
    corvus: {
        weapon: ['Grave Beak', 'Omen Talon', 'Eye-Plucker', 'Hex Feather', 'Carrion Hook'],
        armor: ['Bone Mantle', 'Shadow Plume', 'Crypt Shroud', "Raven's Cowl", 'Flockward']
    },
    chompers: {
        weapon: ['Gold Teeth', 'Iron Jaw', 'Hungry Tongue', 'Gemstone Fangs', 'Bottomless Bite'],
        armor: ['Reinforced Lid', 'Velvet Lining', 'Gilded Hull', 'False Bottom', 'Treasure Vault']
    },
    sporeling: {
        weapon: ['Spore Spit', 'Root Lash', 'Mold Spike', 'Puffball Burst', 'Lifebloom Tendril'],
        armor: ['Bark Cap', 'Mycelium Mesh', 'Rot Shell', 'Glowcap Veil', 'Ancient Stump']
    }
};

test('the first nine have 5 weapons and 5 armors, the biome ten 2 and 2 (130 items, unique ids)', () => {
    const allIds = Object.keys(COMPANION_DB);
    assert.equal(allIds.length, 19);
    const allItems = Object.values(COMPANION_GEAR);
    assert.equal(allItems.length, 130);
    assert.equal(new Set(allItems.map(i => i.id)).size, 130);
    for (const id of allIds) {
        const items = gearFor(id), each = SPEC_GEAR_NAMES[id] ? 5 : 2;
        assert.equal(items.filter(i => i.slot === 'weapon').length, each, `${id} weapons`);
        assert.equal(items.filter(i => i.slot === 'armor').length, each, `${id} armors`);
        for (const it of items) {
            assert.equal(it.tiers.length, 5, it.id);
            for (const t of it.tiers) assert.ok(t.text && typeof t.text === 'string', it.id);
            if (it.slot === 'weapon') assert.ok(it.unlockCost >= 45 && it.unlockCost <= 80, `${it.id} cost ${it.unlockCost}`);
            else assert.ok(it.unlockCost >= 40 && it.unlockCost <= 70, `${it.id} cost ${it.unlockCost}`);
        }
    }
});

test('names match spec section 9 for all 9 companions', () => {
    for (const [cid, expected] of Object.entries(SPEC_GEAR_NAMES)) {
        const items = gearFor(cid);
        assert.deepEqual(items.filter(i => i.slot === 'weapon').map(i => i.name), expected.weapon, `${cid} weapon names`);
        assert.deepEqual(items.filter(i => i.slot === 'armor').map(i => i.name), expected.armor, `${cid} armor names`);
    }
});

test('ladders are valid: stats rise monotonically, Tier IV names skill and Tier V names ultimate', () => {
    for (const it of Object.values(COMPANION_GEAR)) {
        const def = COMPANION_DB[it.companion];
        assert.ok(def, it.id);
        const keys = Object.keys(it.tiers[0].stats);
        assert.ok(keys.length > 0, `${it.id} has stats`);
        for (const k of keys) {
            let prev = -Infinity;
            for (let t = 0; t < 5; t++) {
                const v = it.tiers[t].stats[k] ?? prev;
                assert.ok(v >= prev, `${it.id} tier ${t + 1} ${k}: ${v} < ${prev}`);
                prev = v;
            }
        }
        assert.ok(gearTier(it, 4).text.includes(def.skill.name), `${it.id} T4 text missing ${def.skill.name}: ${gearTier(it, 4).text}`);
        assert.ok(gearTier(it, 5).text.includes(def.ultimate.name), `${it.id} T5 text missing ${def.ultimate.name}: ${gearTier(it, 5).text}`);
    }
});

test('effects use only known kinds and allowed onHitStatus types', () => {
    const allowedStatuses = new Set(['burn', 'poison', 'bleed', 'chill', 'stun', 'cursed', 'blind', 'marked']);
    for (const it of Object.values(COMPANION_GEAR)) {
        for (const t of it.tiers) {
            for (const e of t.effects) {
                assert.ok(KINDS.includes(e.kind), `${it.id}: ${e.kind}`);
                if (e.kind === 'onHitStatus') assert.ok(allowedStatuses.has(e.status), `${it.id}: ${e.status}`);
            }
        }
    }
});

test('tier IV has a skillMod and tier V an ultMod', () => {
    for (const it of Object.values(COMPANION_GEAR)) {
        assert.ok(gearTier(it, 4).effects.some(e => e.kind === 'skillMod'), it.id);
        assert.ok(gearTier(it, 5).effects.some(e => e.kind === 'ultMod'), it.id);
    }
});

test('new effect kinds are used by Moonlit Fang, Sunpollen, Lifebloom Tendril, and Glimmer Proboscis', () => {
    assert.ok(gearTier(COMPANION_GEAR.moonlit_fang, 1).effects.some(e => e.kind === 'lifesteal'));
    assert.ok(gearTier(COMPANION_GEAR.sunpollen, 1).effects.some(e => e.kind === 'healPlayerOnHit'));
    assert.ok(gearTier(COMPANION_GEAR.lifebloom_tendril, 1).effects.some(e => e.kind === 'healPlayerOnHit'));
    assert.ok(gearTier(COMPANION_GEAR.glimmer_proboscis, 1).effects.some(e => e.kind === 'mpOnHit'));
});

test('Frostfang Bite matches the spec ladder', () => {
    const f = COMPANION_GEAR.frostfang_bite;
    assert.equal(f.companion, 'wolf');
    assert.equal(gearTier(f, 1).stats.atk, 4);
    assert.equal(gearTier(f, 1).effects.find(e => e.kind === 'onHitStatus').chance, 0.15);
    assert.equal(gearTier(f, 4).effects.find(e => e.kind === 'skillMod').addStatus.type, 'stun');
    assert.equal(gearTier(COMPANION_GEAR.pack_leader_harness, 4).effects.find(e => e.kind === 'skillMod').dmgPct, 15);
});

test('all six classes have 5 arsenal items (30 total) matching spec section 8 with valid ladders and class skills', () => {
    const specNames = {
        warrior: ['Cinderjaw Greataxe', 'Oathbreaker Sword', 'Quake Maul', 'Bastion Tower Shield', 'Spiked Buckler'],
        paladin: ['Dawnhammer', 'Vow Blade', 'Censer Flail', 'Sunward Aegis', 'Reliquary Shield'],
        mage: ['Ashwood Staff', 'Frostspire Rod', 'Stormglass Wand', 'Tome of Embers', 'Orb of Stillness'],
        rogue: ['Twinfang Daggers', 'Nightneedle', 'Gutter Kris', 'Parrying Dirk', 'Smoke Charm'],
        necromancer: ['Gravecaller Scythe', 'Bone Sceptre', 'Wailing Staff', 'Black Phylactery', 'Lantern of Souls'],
        ranger: ['Thornbow', 'Galecaller Longbow', "Hunter's Crossbow", 'Endless Quiver', "Falconer's Glove"]
    };
    const validEnchants = new Set(['fire', 'frost', 'poison']);
    const validUniques = new Set(['thorns', 'lifesteal', 'soul_heal', 'mana_on_kill', 'crit_bonus']);
    const validOnKill = new Set(['explode', 'healHp', 'healMp', 'cdRefund']);

    assert.equal(Object.keys(ARSENAL_DB).length, 30);
    for (const [cls, wantNames] of Object.entries(specNames)) {
        const items = arsenalFor(cls);
        assert.equal(items.length, 5, `${cls} count`);
        assert.equal(items.filter(i => i.slot === 'weapon').length, 3, `${cls} weapons`);
        assert.equal(items.filter(i => i.slot === 'shield').length, 2, `${cls} shields`);
        assert.deepEqual(items.map(i => i.name), wantNames, `${cls} names`);
        for (const it of items) {
            assert.equal(it.tiers.length, 5, it.id);
            assert.ok(it.unlockCost >= 100 && it.unlockCost <= 150, `${it.id} cost`);
            for (let i = 1; i < 5; i++) assert.ok(it.tiers[i].statBonus >= it.tiers[i - 1].statBonus, `${it.id} monotonic`);
            assert.ok(it.tiers[1].statBonus > it.tiers[0].statBonus, `${it.id} T2 > T1`);
            const t3 = it.tiers[2];
            assert.ok(
                (t3.enchant && validEnchants.has(t3.enchant)) || (t3.uniqueEffect && validUniques.has(t3.uniqueEffect)),
                `${it.id} T3 enchant/unique`
            );
            const t4 = it.tiers[3];
            assert.ok(t4.skillMod && SKILL_DB[t4.skillMod.skill], `${it.id} T4 skill exists`);
            assert.equal(SKILL_DB[t4.skillMod.skill].cls, cls, `${it.id} T4 skill matches class`);
            assert.ok(
                t4.skillMod.addStatus || t4.skillMod.bonusPowerPct || t4.skillMod.bonusHealPct || t4.skillMod.bonusMp,
                `${it.id} T4 skillMod has effect`
            );
            const t5 = it.tiers[4];
            assert.ok(t5.onKill && validOnKill.has(t5.onKill.kind), `${it.id} T5 onKill`);
        }
    }
    const c = ARSENAL_DB.cinderjaw_greataxe;
    assert.equal(c.tiers[2].enchant, 'fire');
    assert.equal(c.tiers[4].onKill.kind, 'explode');
    assert.equal(c.tiers[3].skillMod.skill, 'shield_slam');
});

test('prices', () => {
    assert.equal(beastmasterPrice(3), 150);
    assert.equal(armoryPrice(2), 160);
});
