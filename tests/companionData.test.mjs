import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_DB, FOOD_DB, MAX_PARTY_SLOTS, COMPANION_LEVEL_CAP, companionStartLevel, companionStats, loyaltyState, companionActions, companionXpToNext, reviveCost, bondHearts, isEvolved } from '../src/game/companionData.js';
import { xpToNext } from '../src/game/progression.js';

test('wolf and drake carry the spec stats', () => {
    assert.deepEqual(COMPANION_DB.wolf.base, { hp: 60, atk: 8, def: 3, spd: 120, crit: 10 });
    assert.deepEqual(COMPANION_DB.drake.base, { hp: 55, atk: 9, def: 2, spd: 100, crit: 8 });
    for (const c of Object.values(COMPANION_DB)) {
        assert.ok(FOOD_DB[c.favouriteFood], c.id);
        for (const k of ['boss', 'lowHp', 'legendary', 'down', 'revived', 'fed']) assert.ok(c.barks[k], `${c.id}.${k}`);
    }
});

test('stats scale with level, tier, gear and loyalty', () => {
    const base = companionStats('wolf', { level: 1, tier: 1, gearStats: {}, loyalty: 'content' });
    assert.deepEqual(base, { maxHp: 60, atk: 8, def: 3, spd: 120, crit: 10, pierce: 0, blindResist: 0 });
    const s = companionStats('wolf', { level: 5, tier: 3, gearStats: {}, loyalty: 'content' });
    assert.equal(s.maxHp, Math.round(60 * 1.4 * 1.16));
    assert.equal(s.maxHp, 97);
    const d = companionStats('wolf', { level: 5, tier: 3, gearStats: {}, loyalty: 'devoted' });
    assert.equal(d.maxHp, Math.round(60 * 1.4 * 1.16 * 1.1));
    const g = companionStats('wolf', { level: 5, tier: 3, gearStats: { atk: 4 }, loyalty: 'content' });
    assert.equal(g.atk, s.atk + 4);
});

test('loyalty thresholds', () => {
    assert.equal(loyaltyState(80), 'devoted');
    assert.equal(loyaltyState(79), 'content');
    assert.equal(loyaltyState(40), 'content');
    assert.equal(loyaltyState(39), 'sulking');
});

test('speed gives 0, 1 or 2 actions', () => {
    const sum = (spd, n) => { let t = 0; for (let i = 1; i <= n; i++) t += companionActions(spd, i); return t; };
    assert.equal(sum(150, 4), 6);
    assert.equal(sum(100, 10), 10);
    assert.equal(sum(70, 10), 7);
});

test('xp, revive and bond curves', () => {
    assert.equal(companionXpToNext(3), 90);
    assert.equal(reviveCost(5), 140);
    assert.equal(bondHearts(0), 1);
    assert.equal(bondHearts(120), 4);
    assert.equal(bondHearts(999), 5);
    assert.equal(isEvolved(2), false);
    assert.equal(isEvolved(3), true);
});

test('roster has all nineteen', () => {
    assert.equal(Object.keys(COMPANION_DB).length, 19);
    assert.equal(MAX_PARTY_SLOTS, 5);
});

test('spec base stats for the seven new companions', () => {
    const want = {
        golem: { hp: 110, atk: 5, def: 10, spd: 70, crit: 3 },
        wisp: { hp: 35, atk: 4, def: 1, spd: 130, crit: 5 },
        nyx: { hp: 45, atk: 8, def: 2, spd: 150, crit: 18 },
        moth: { hp: 40, atk: 3, def: 2, spd: 110, crit: 5 },
        corvus: { hp: 40, atk: 6, def: 1, spd: 140, crit: 12 },
        chompers: { hp: 80, atk: 7, def: 6, spd: 80, crit: 8 },
        sporeling: { hp: 50, atk: 5, def: 3, spd: 90, crit: 5 }
    };
    for (const [id, base] of Object.entries(want)) assert.deepEqual(COMPANION_DB[id].base, base, id);
});

test('every companion is complete', () => {
    const personalities = ['aggressive', 'guardian', 'skittish', 'greedy', 'steady'];
    for (const c of Object.values(COMPANION_DB)) {
        assert.ok(FOOD_DB[c.favouriteFood], c.id);
        assert.ok(c.skill.cooldown > 0, c.id);
        assert.ok(c.passive.t4Value !== undefined, c.id);
        for (const k of ['boss', 'lowHp', 'legendary', 'down', 'revived', 'fed']) assert.ok(c.barks[k], `${c.id}.${k}`);
        assert.ok(personalities.includes(c.personality), c.id);
    }
    for (const id of ['iron_ore', 'candle_wax', 'moonfish', 'nectar', 'grave_beetles', 'gold_coins', 'rotten_log']) assert.equal(FOOD_DB[id].price, 15, id);
});

test('chompers eats anything', () => {
    assert.equal(COMPANION_DB.chompers.eatsAnything, true);
    assert.equal(COMPANION_DB.chompers.favouriteFood, 'gold_coins');
});

test('Lv 50 cap, two-phase XP, start level and soft-capped revive cost', () => {
    assert.equal(COMPANION_LEVEL_CAP, 50);
    assert.equal(companionXpToNext(3), 90);
    assert.equal(companionXpToNext(9), 270);
    assert.equal(companionXpToNext(10), xpToNext(10));
    assert.equal(companionXpToNext(49), xpToNext(49));
    assert.equal(companionXpToNext(50), Infinity);

    assert.equal(companionStartLevel(1), 1);
    assert.equal(companionStartLevel(6), 5);
    assert.equal(companionStartLevel(10), 8);
    assert.equal(companionStartLevel(50), 40);
    assert.equal(companionStartLevel(80), 50);

    assert.equal(reviveCost(1), 60);
    assert.equal(reviveCost(5), 140);
    assert.equal(reviveCost(10), 240);
    assert.equal(reviveCost(20), 290);
    assert.equal(reviveCost(42), 400);
    assert.equal(reviveCost(50), 400);
});

test('two-phase companionStats preserves Lv 1-10 and ramps Lv 11-50 with gear scaling and caps', () => {
    assert.deepEqual(companionStats('wolf', { level: 10, tier: 1 }), {
        maxHp: 114, atk: 14, def: 4, spd: 120, crit: 10, pierce: 0, blindResist: 0
    });
    assert.deepEqual(companionStats('wolf', { level: 20, tier: 1 }), {
        maxHp: 204, atk: 31, def: 16, spd: 130, crit: 15, pierce: 10, blindResist: 15
    });
    assert.deepEqual(companionStats('wolf', { level: 50, tier: 1 }), {
        maxHp: 474, atk: 84, def: 51, spd: 160, crit: 30, pierce: 40, blindResist: 60
    });
    const golem50 = companionStats('golem', { level: 50, tier: 1 });
    assert.equal(golem50.maxHp, 869);
    assert.equal(golem50.def, 101);
    assert.equal(golem50.spd, 110);
    assert.equal(golem50.crit, 23);
    assert.equal(golem50.pierce, 40);
    assert.equal(golem50.blindResist, 60);

    const wisp50 = companionStats('wisp', { level: 50, tier: 1 });
    assert.equal(wisp50.def, 37);

    // Gear scaling: 1.0x at Lv 10 -> 2.0x at Lv 50
    const base10 = companionStats('wolf', { level: 10, tier: 1 });
    const gear10 = companionStats('wolf', { level: 10, tier: 1, gearStats: { atk: 10, hp: 40, def: 6 } });
    assert.equal(gear10.atk - base10.atk, 10);
    assert.equal(gear10.maxHp - base10.maxHp, 40);
    assert.equal(gear10.def - base10.def, 6);

    const base50 = companionStats('wolf', { level: 50, tier: 1 });
    const gear50 = companionStats('wolf', { level: 50, tier: 1, gearStats: { atk: 10, hp: 40, def: 6 } });
    assert.equal(gear50.atk - base50.atk, 20);
    assert.equal(gear50.maxHp - base50.maxHp, 80);
    assert.equal(gear50.def - base50.def, 12);

    // Clamping: level bounds and SPD/CRIT/pierce/blindResist ceilings
    assert.deepEqual(companionStats('wolf', { level: 99, tier: 1 }), base50);
    assert.deepEqual(companionStats('wolf', { level: 0, tier: 1 }), companionStats('wolf', { level: 1, tier: 1 }));
    const nyxCap = companionStats('nyx', { level: 50, tier: 1, gearStats: { spd: 30, crit: 40 } });
    assert.equal(nyxCap.spd, 200);
    assert.equal(nyxCap.crit, 65);
    assert.equal(nyxCap.pierce, 40);
    assert.equal(nyxCap.blindResist, 60);
});
