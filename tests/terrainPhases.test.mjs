import test from 'node:test';
import assert from 'node:assert/strict';
import { TILE, terrainPhase, FLAMMABLE_TILES, resistsTile } from '../src/game/terrain.js';

const table = kind => Array.from({ length: 16 }, (_, c) => terrainPhase(kind, c)[1]).join(''); // f = off, a = warn, n = on

test('beam: 3 dark, 2 warning, 3 lit', () => assert.equal(table('beam'), 'fffaannnfffaannn'));
test('charged: 4 dark, 2 warning, 1 live', () => assert.equal(table('charged'), 'ffffaanffffaanff'));

test('every "on" stretch follows exactly 2 warning turns', () => {
    for (const kind of ['beam', 'charged']) {
        for (let c = 1; c < 80; c++) {
            if (terrainPhase(kind, c) !== 'on' || terrainPhase(kind, c - 1) === 'on') continue;
            assert.deepEqual([c - 1, c - 2, c - 3].map(k => terrainPhase(kind, k)), ['warn', 'warn', 'off'], `${kind} at ${c}`);
        }
    }
});

test('a missing clock counts as a new floor', () => assert.equal(terrainPhase('beam', undefined), 'off'));

test('flesh burns; guardians ignore beams and charged tiles', () => {
    assert.ok(FLAMMABLE_TILES.has(TILE.FLESH));
    for (const t of [TILE.BEAM, TILE.CHARGED]) {
        assert.equal(resistsTile({ isBoss: true }, t), true);
        assert.equal(resistsTile({ codexKey: 'goblin_scout' }, t), false);
    }
});
