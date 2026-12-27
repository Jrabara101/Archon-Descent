import test from 'node:test';
import assert from 'node:assert/strict';
import { GUARDIANS, guardianFor, guardianOf } from '../src/game/guardians/index.js';
import { BIOMES, CLASSIC_ORDER, ALL_BIOMES } from '../src/game/biomes.js';

const NEW = ALL_BIOMES.filter(id => !CLASSIC_ORDER.includes(id));

test('each new biome has its own guardian; the old four have no module', () => {
    assert.deepEqual(GUARDIANS.map(m => m.biome).sort(), NEW.slice().sort());
    for (const id of CLASSIC_ORDER) assert.equal(guardianFor(id), null);
    for (const id of NEW) {
        assert.equal(guardianFor(id).name, BIOMES[id].guardian);
        assert.equal(BIOMES[id].guardianKin, id);
    }
});

test('guardian modules are complete, and faster in their second phase', () => {
    assert.equal(new Set(GUARDIANS.map(m => m.id)).size, 6);
    for (const m of GUARDIANS) {
        for (const k of ['id', 'name', 'icon', 'color', 'hint']) assert.ok(m[k], `${m.id}.${k}`);
        assert.ok(m.every[1] < m.every[0], m.id);
        assert.equal(typeof m.start, 'function');
        assert.equal(typeof m.step, 'function');
        assert.equal(guardianOf({ codexKey: m.id }), m);
    }
    assert.equal(guardianOf({ codexKey: 'bone_colossus' }), null);
    assert.equal(guardianOf(null), null);
});
