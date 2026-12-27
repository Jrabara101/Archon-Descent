import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BIOMES, CLASSIC_ORDER, ALL_BIOMES, TIERS, tierOf, biomeOnPath, biomeChoices, seededPath, biomeForDepth, BIOME_INFO, BIOME_ORDER,
} from '../src/game/biomes.js';
import { resolveAccessCode } from '../src/game/accessCodes.js';
import { FLOORS } from '../src/game/floors/index.js';

test('a run with no path keeps the classic order at every depth', () => {
    for (let L = 1; L <= 40; L++) {
        const want = L <= 5 ? 'catacombs' : L <= 10 ? 'forges' : L <= 15 ? 'drowned' : 'void';
        assert.equal(biomeOnPath(null, L), want, `B${L}`);
        assert.equal(biomeForDepth(L), want, `B${L}`);
    }
    assert.deepEqual(CLASSIC_ORDER, ['catacombs', 'forges', 'drowned', 'void']);
    assert.deepEqual(BIOME_ORDER, CLASSIC_ORDER);
    assert.deepEqual(Object.keys(BIOME_INFO), CLASSIC_ORDER);
});

test('tiers change every five floors and stop at the sixth', () => {
    assert.deepEqual([1, 5, 6, 10, 11, 15, 16, 20, 21, 25, 26, 30, 31, 99].map(tierOf), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5]);
});

test('a path decides the biome of each tier; an unset tier falls back to its first biome', () => {
    const p = ['catacombs', 'frostbound', 'fungal', 'prism', 'flesh', 'void'];
    assert.deepEqual([1, 6, 11, 16, 21, 26, 31].map(L => biomeOnPath(p, L)), ['catacombs', 'frostbound', 'fungal', 'prism', 'flesh', 'void', 'void']);
    assert.equal(biomeOnPath(['catacombs'], 6), 'forges');
    assert.equal(biomeOnPath(['catacombs'], 21), 'storm');
});

test('ten biomes in tier order, each with full data', () => {
    assert.deepEqual(ALL_BIOMES, ['catacombs', 'forges', 'frostbound', 'drowned', 'fungal', 'hallowed', 'prism', 'storm', 'flesh', 'void']);
    const floorIds = FLOORS.map(f => f.id);
    for (const id of ALL_BIOMES) {
        const b = BIOMES[id];
        for (const k of ['name', 'hazard', 'hazardText', 'look', 'guardian', 'roster', 'guardianKin']) assert.ok(b[k], `${id}.${k}`);
        assert.ok(TIERS[b.tier].includes(id), id);
        assert.ok(CLASSIC_ORDER.includes(b.roster), id);
        assert.equal(b.guardianKin, id, 'every biome has its own guardian');
        assert.ok(b.favours.length && b.favours.every(f => floorIds.includes(f)), `${id} favours`);
        if (id !== 'void') assert.notEqual(b.guardianKin, 'void', `${id} must not borrow the story's last guardian`);
    }
});

test('a seeded path is stable, valid, and all ten biomes turn up', () => {
    const seen = new Set();
    for (let s = 1; s <= 200; s++) {
        const p = seededPath(s);
        assert.deepEqual(p, seededPath(s));
        assert.equal(p.length, 6);
        p.forEach((id, t) => { assert.ok(TIERS[t].includes(id)); seen.add(id); });
    }
    assert.equal(seen.size, 10);
});

test('the choice is offered only on a branching path with an open tier', () => {
    assert.deepEqual(biomeChoices(['catacombs'], 6), ['forges', 'frostbound']);
    assert.deepEqual(biomeChoices(['catacombs', 'forges'], 6), []);
    assert.deepEqual(biomeChoices(['catacombs', 'forges'], 11), ['drowned', 'fungal']);
    assert.deepEqual(biomeChoices(null, 6), []);
    assert.deepEqual(biomeChoices(['catacombs'], 3), []);
    assert.deepEqual(biomeChoices(['catacombs', 'forges', 'drowned', 'prism', 'storm'], 26), []);
});

test('the ten-biome access code is a toggle in any case', () => {
    for (const s of ['tenbiomes', 'TenBiomes', ' TENBIOMES ']) assert.equal(resolveAccessCode(s)?.toggle, 'devNewBiomes', s);
});
