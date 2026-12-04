import test from 'node:test';
import assert from 'node:assert/strict';
import { SKILL_DB, TIER_COSTS, tierPower, tierCooldownCut, passiveScale, skillsForClass, starterKit, sanitizeLoadout, ownedTier } from '../src/game/skillData.js';
import { ALL_CLASSES } from '../src/game/data.js';

test('48 skills, 8 per class: 3 passives, 4 actives, 1 ultimate, one starter passive', () => {
    assert.equal(Object.keys(SKILL_DB).length, 48);
    for (const cls of ALL_CLASSES) {
        assert.equal(skillsForClass(cls, 'passive').length, 3, cls);
        assert.equal(skillsForClass(cls, 'active').length, 4, cls);
        assert.equal(skillsForClass(cls, 'ultimate').length, 1, cls);
        assert.equal(skillsForClass(cls, 'passive').filter(s => s.starter).length, 1, cls);
    }
    for (const [id, s] of Object.entries(SKILL_DB)) {
        assert.equal(s.id, id);
        assert.ok(s.name && s.desc && s.t5, id);
    }
});

test('new actives match the spec numbers', () => {
    const want = {
        whirlwind: [7, 15], charge: [6, 10], chain_lightning: [5, 25], blink: [6, 15],
        fan_of_knives: [6, 15], smoke_bomb: [9, 10], consecration: [8, 25], divine_shield: [12, 30],
        curse_of_weakness: [7, 15], bone_armor: [10, 20], disengage: [6, 10], multishot: [5, 15],
    };
    for (const [id, [cd, mp]] of Object.entries(want)) {
        assert.equal(SKILL_DB[id].cooldown, cd, id);
        assert.equal(SKILL_DB[id].mp, mp, id);
        assert.equal(SKILL_DB[id].price, 200, id);
    }
    assert.equal(SKILL_DB.bulwark.price, 150);
    assert.equal(SKILL_DB.fireball.cooldown, 3); assert.equal(SKILL_DB.fireball.mp, 20);
    assert.equal(SKILL_DB.battle_cry.cooldown, 10);
});

test('tier helpers', () => {
    assert.deepEqual(TIER_COSTS, [0, 0, 20, 35, 55, 90]);
    assert.deepEqual([1, 2, 3, 4, 5].map(tierPower), [1, 1.2, 1.2, 1.4, 1.4]);
    assert.deepEqual([1, 2, 3, 4, 5].map(tierCooldownCut), [0, 0, 1, 1, 1]);
    assert.deepEqual([1, 2, 3, 4, 5].map(passiveScale), [1, 1, 1.2, 1.2, 1.2]);
});

test('full class soul cost stays on the ~25-run target (~94 souls/depth-10 run)', () => {
    const tierSumPerSkill = TIER_COSTS.reduce((a, b) => a + b, 0);
    for (const cls of ALL_CLASSES) {
        const skills = skillsForClass(cls);
        const unlocks = skills.reduce((a, s) => a + s.price, 0);
        const total = unlocks + skills.length * tierSumPerSkill;
        assert.equal(total, 2300, cls);
        const runsAt94 = total / 94;
        assert.ok(runsAt94 >= 22 && runsAt94 <= 27, `${cls}: ${runsAt94.toFixed(1)} runs`);
    }
});

test('starter kit and loadout sanitizing', () => {
    assert.deepEqual(starterKit('ranger'), { passive: 'eagle_eye', actives: ['piercing_shot', 'snare_trap', null], ultimate: 'rain_of_arrows' });
    const owned = { unbreakable: 1, bulwark: 1, shield_slam: 1, battle_cry: 1, whirlwind: 1, titans_wrath: 1, fireball: 1 };
    const out = sanitizeLoadout('warrior', { passive: 'shield_slam', actives: ['charge', 'fireball', 'battle_cry', 'battle_cry'] }, owned);
    assert.deepEqual(out, { passive: 'unbreakable', actives: ['battle_cry', null, null], ultimate: 'titans_wrath' });
    assert.deepEqual(sanitizeLoadout('warrior', { passive: 'bulwark', actives: ['whirlwind', 'shield_slam'] }, owned),
        { passive: 'bulwark', actives: ['whirlwind', 'shield_slam', null], ultimate: 'titans_wrath' });
    assert.deepEqual(sanitizeLoadout('warrior', null, owned), { passive: 'unbreakable', actives: ['shield_slam', 'battle_cry', null], ultimate: 'titans_wrath' });
    assert.equal(ownedTier({ skills: { fireball: 3 } }, 'fireball'), 3);
    assert.equal(ownedTier({}, 'fireball'), 0);
});

test('nextTierText describes what the next tier changes (Phase 4 hub preview)', async () => {
    const { nextTierText } = await import('../src/game/skillData.js');
    assert.equal(nextTierText('whirlwind', 0), 'Unlock: ' + SKILL_DB.whirlwind.desc);
    assert.equal(nextTierText('whirlwind', 1), 'Tier II: +20% power');
    assert.equal(nextTierText('whirlwind', 2), 'Tier III: −1 cooldown');
    assert.equal(nextTierText('whirlwind', 3), 'Tier IV: +40% power in total');
    assert.equal(nextTierText('whirlwind', 4), 'Tier V: ' + SKILL_DB.whirlwind.t5);
    assert.equal(nextTierText('whirlwind', 5), null);
    assert.equal(nextTierText('bulwark', 2), 'Tier III: +20% to its numbers');
    assert.equal(nextTierText('eagle_eye', 2), 'Tier III: +10% crit');
});
