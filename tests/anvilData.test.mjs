import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_WEAPON_UPGRADE,
    UPGRADE_ATK_STEP,
    upgradeCost,
    weaponDisplayName,
    ENCHANTS,
    ENCHANT_MAP,
    UNDEAD_KEYS,
    REACTIONS,
    findReaction,
    skillSwapCost
} from '../src/game/anvilData.js';

test('weapon upgrade constants, rising gold costs and display name suffix', () => {
    assert.equal(MAX_WEAPON_UPGRADE, 5);
    assert.equal(UPGRADE_ATK_STEP, 3);
    const costs = [0, 1, 2, 3, 4].map(upgradeCost);
    assert.deepEqual(costs, [50, 90, 140, 200, 275]);
    for (let i = 1; i < costs.length; i++) assert.ok(costs[i] > costs[i - 1]);
    assert.equal(upgradeCost(5), null);
    assert.equal(upgradeCost(9), null);

    assert.equal(weaponDisplayName('Iron Blade', 0), 'Iron Blade');
    assert.equal(weaponDisplayName('Iron Blade', 2), 'Iron Blade +2');
    assert.equal(weaponDisplayName('Iron Blade +2', 3), 'Iron Blade +3');
    assert.equal(weaponDisplayName('Iron Blade +5', 0), 'Iron Blade');
});

test('all 8 enchants match spec section 10 with unique ids and valid costs', () => {
    assert.equal(ENCHANTS.length, 8);
    const ids = ENCHANTS.map(e => e.id);
    assert.deepEqual(ids, ['fire', 'frost', 'poison', 'storm', 'bloodletter', 'radiant', 'void', 'gale']);
    const names = ENCHANTS.map(e => e.name);
    assert.deepEqual(names, ['Ember', 'Rime', 'Venom', 'Storm', 'Bloodletter', 'Radiant', 'Void', 'Gale']);
    for (const e of ENCHANTS) {
        assert.equal(ENCHANT_MAP[e.id], e);
        assert.ok(e.cost >= 75 && e.icon && e.effect);
    }
    assert.equal(ENCHANT_MAP.fire.cost, 75);
    assert.equal(ENCHANT_MAP.frost.cost, 75);
    assert.equal(ENCHANT_MAP.poison.cost, 75);
    assert.ok(UNDEAD_KEYS.has('skeleton_archer') && UNDEAD_KEYS.has('bone_colossus') && UNDEAD_KEYS.has('bound_wraith') && UNDEAD_KEYS.has('drowned_husk'));
});

test('all 4 element reactions resolve order-independently and ignore non-pairs', () => {
    assert.equal(Object.keys(REACTIONS).length, 4);

    assert.equal(findReaction(['burn'], 'chill')?.id, 'shatter');
    assert.equal(findReaction(['chill'], 'burn')?.id, 'shatter');

    assert.equal(findReaction(['shock'], 'chill')?.id, 'superconduct');
    assert.equal(findReaction(['chill'], 'shock')?.id, 'superconduct');

    assert.equal(findReaction(['poison'], 'burn')?.id, 'toxic_flare');
    assert.equal(findReaction(['burn'], 'poison')?.id, 'toxic_flare');

    assert.equal(findReaction(['bleed'], 'cursed')?.id, 'hemorrhage');
    assert.equal(findReaction(['cursed'], 'bleed')?.id, 'hemorrhage');

    assert.equal(findReaction(['burn'], 'burn'), null);
    assert.equal(findReaction(['stun'], 'chill'), null);
    assert.equal(findReaction([], 'burn'), null);
});

test('skillSwapCost rises per swap in a run', () => {
    assert.equal(skillSwapCost(0), 60);
    assert.equal(skillSwapCost(1), 100);
    assert.equal(skillSwapCost(2), 140);
    assert.equal(skillSwapCost(3), 180);
    assert.equal(skillSwapCost(-1), 60);
});
