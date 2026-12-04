import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CLASS_BASE_STATS, CLASS_GROWTH, MAX_LEVEL, xpToNext, levelStats,
    DEF_K, MITIGATION_CAP, mitigation, computeHit, HUB_PER_RANK, sumModifiers, derivePlayerStats,
} from '../src/game/progression.js';
import { ALL_CLASSES } from '../src/game/data.js';

test('every class has base stats and growth', () => {
    for (const cls of ALL_CLASSES) {
        assert.ok(CLASS_BASE_STATS[cls], `${cls} base`);
        assert.ok(CLASS_GROWTH[cls], `${cls} growth`);
    }
});

test('levelStats matches the spec tables', () => {
    assert.deepEqual(levelStats('warrior', 1), { maxHp: 150, maxMp: 100, atk: 18, def: 10 });
    assert.deepEqual(levelStats('ranger', 10), { maxHp: 172, maxMp: 185, atk: 148, def: 36 });
    assert.deepEqual(levelStats('rogue', 99), levelStats('rogue', 50));
    assert.deepEqual(levelStats('mage', 0), levelStats('mage', 1));
});

test('mitigation is ratio-based and capped', () => {
    assert.equal(DEF_K, 100);
    assert.equal(MITIGATION_CAP, 0.75);
    assert.equal(mitigation(0), 0);
    assert.equal(mitigation(100), 0.5);
    assert.equal(mitigation(10000), 0.75);
});

test('computeHit floors at 1 and applies variance once', () => {
    assert.equal(computeHit(100, 100, { variance: false }), 50);
    assert.equal(computeHit(1, 10000, { variance: false }), 1);
    assert.equal(computeHit(100, 0, { rng: () => 0 }), 90);
    assert.equal(computeHit(100, 0, { rng: () => 0.999999 }), 110);
    assert.equal(computeHit(100, 0, { mult: 2, variance: false }), 200);
});

test('xpToNext grows and stops at the cap', () => {
    assert.equal(MAX_LEVEL, 50);
    for (let l = 1; l < 49; l++) assert.ok(xpToNext(l + 1) > xpToNext(l), `level ${l}`);
    assert.equal(xpToNext(50), Infinity);
    assert.equal(xpToNext(60), Infinity);
});

test('derivePlayerStats layers flat then pct', () => {
    const s = derivePlayerStats({
        classType: 'mage', level: 1, hub: { vitality: 2, power: 1 }, gear: { atk: 6, def: 10 },
        modifiers: [{ id: 't', stat: 'maxHp', type: 'pct', value: 20 }], buffs: { atkPct: 25, defPct: 0 },
    });
    assert.equal(s.maxHp, 132);
    assert.equal(s.atk, 30);
    assert.equal(s.def, 10);
    assert.equal(s.maxMp, 100);
    assert.equal(HUB_PER_RANK.vitality.value, 15);
    assert.equal(HUB_PER_RANK.power.value, 3);
});

test('derivePlayerStats tolerates missing inputs and never goes below floors', () => {
    const s = derivePlayerStats({ classType: 'rogue', level: 1, modifiers: [{ id: 'c', stat: 'maxHp', type: 'pct', value: -500 }] });
    assert.equal(s.maxHp, 1);
    assert.equal(s.def, 0);
});

test('sumModifiers adds percents, never multiplies', () => {
    const mods = [
        { id: 'a', stat: 'maxHp', type: 'pct', value: 20 },
        { id: 'b', stat: 'maxHp', type: 'pct', value: 20 },
        { id: 'c', stat: 'atk', type: 'flat', value: 5 },
    ];
    assert.deepEqual(sumModifiers(mods, 'maxHp'), { flat: 0, pct: 40 });
    assert.deepEqual(sumModifiers(mods, 'atk'), { flat: 5, pct: 0 });
    assert.deepEqual(sumModifiers(undefined, 'atk'), { flat: 0, pct: 0 });
});

test('minions are weaker than normal enemies at the same depth', async () => {
    const { scaleMinion, scaleEnemy, GEAR_RARITY_MULT } = await import('../src/game/progression.js');
    const base = { hp: 10, atk: 5, def: 0, xp: 5 };
    assert.ok(scaleMinion(base, 18).hp < scaleEnemy(base, 18).hp);
    assert.ok(scaleMinion(base, 18).atk < scaleEnemy(base, 18).atk);
    assert.ok(GEAR_RARITY_MULT.common < GEAR_RARITY_MULT.rare && GEAR_RARITY_MULT.rare < GEAR_RARITY_MULT.epic && GEAR_RARITY_MULT.epic < GEAR_RARITY_MULT.legendary);
});

test('Iron Skin and Arcane Well ranks feed derived DEF and max MP (Phase 4)', () => {
    const base = derivePlayerStats({ classType: 'warrior', level: 5, hub: {} });
    const up = derivePlayerStats({ classType: 'warrior', level: 5, hub: { ironSkin: 2, arcaneWell: 3 } });
    assert.equal(up.def - base.def, 6);
    assert.equal(up.maxMp - base.maxMp, 30);
});
