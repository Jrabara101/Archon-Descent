import test from 'node:test';
import assert from 'node:assert/strict';
import { availableFloors, pickFloorType, rollRandomFloor, buildRouteOffer, FLOOR_RATE, FLOOR_RATE_B02 } from '../src/game/floors/index.js';

const R = [
    { id: 'a', minDepth: 2, weight: 1 },
    { id: 'b', minDepth: 3, weight: 3 },
    { id: 'c', minDepth: 6, weight: 1 },
];

test('rates match the spec', () => {
    assert.equal(FLOOR_RATE, 0.4);
    assert.equal(FLOOR_RATE_B02, 0.6);
});

test('availableFloors filters by min depth and the recent list', () => {
    assert.deepEqual(availableFloors(3, [], R).map(f => f.id), ['a', 'b']);
    assert.deepEqual(availableFloors(3, ['b'], R).map(f => f.id), ['a']);
    assert.deepEqual(availableFloors(6, [], R).map(f => f.id), ['a', 'b', 'c']);
});

test('pickFloorType is weighted and returns null when nothing qualifies', () => {
    assert.equal(pickFloorType(3, [], () => 0, R).id, 'a');
    assert.equal(pickFloorType(3, [], () => 0.99, R).id, 'b');
    assert.equal(pickFloorType(1, [], () => 0, R), null);
    assert.equal(pickFloorType(3, ['a', 'b'], () => 0, R), null);
});

test('rollRandomFloor: never on B01, 60% on B02, 40% after', () => {
    assert.equal(rollRandomFloor(1, [], () => 0, R), null);
    assert.equal(rollRandomFloor(2, [], () => 0.55, R).id, 'a');
    assert.equal(rollRandomFloor(4, [], () => 0.55, R), null);
    assert.equal(rollRandomFloor(4, [], () => 0.1, R).id, 'a');
});

test('blocked ids are never available, rolled or offered (The Hunt: once per biome)', () => {
    assert.deepEqual(availableFloors(3, [], R, ['b']).map(f => f.id), ['a']);
    assert.equal(pickFloorType(3, [], () => 0.99, R, ['b']).id, 'a');
    assert.equal(rollRandomFloor(4, [], () => 0.1, R, ['a', 'b']), null);
    const offer = buildRouteOffer(6, [], () => 0, R, ['a', 'b']);
    assert.ok(!offer.some(o => o.id === 'floor:a' || o.id === 'floor:b'), JSON.stringify(offer));
    assert.ok(offer.some(o => o.id === 'floor:c'));
});

test('a biome\'s favourite floors weigh double, in rolls and in offers', () => {
    // weights a1 b3 -> with a favoured: a2 b3 (total 5), so a roll of 0.35 lands on a instead of b
    assert.equal(pickFloorType(3, [], () => 0.35, R).id, 'b');
    assert.equal(pickFloorType(3, [], () => 0.35, R, [], ['a']).id, 'a');
    assert.equal(rollRandomFloor(4, [], () => 0.35, R, [], ['a']).id, 'a');
    assert.equal(buildRouteOffer(3, [], () => 0.35, R, [], ['a'])[0].id, 'floor:a');
});
