import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_DB, FOOD_DB, companionStats, loyaltyState, companionActions, companionXpToNext, reviveCost, bondHearts, isEvolved } from '../src/game/companionData.js';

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
    assert.deepEqual(base, { maxHp: 60, atk: 8, def: 3, spd: 120, crit: 10 });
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
