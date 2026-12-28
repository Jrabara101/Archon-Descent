import test from 'node:test';
import assert from 'node:assert/strict';
import { FOES, foeOf, foesFor, pickFoe } from '../src/game/foes/index.js';
import { ALL_BIOMES, CLASSIC_ORDER, BIOMES } from '../src/game/biomes.js';
import { FLOOR_MODEL } from '../src/game/progression.js';
import { BESTIARY_DB, bestiaryKeys } from '../src/game/data.js';
import { resistsTile, TILE } from '../src/game/terrain.js';

const NEW = ALL_BIOMES.filter(id => !CLASSIC_ORDER.includes(id));
const avg = (list, k) => list.reduce((s, m) => s + m.weight * m.base[k], 0) / list.reduce((s, m) => s + m.weight, 0);

test('three enemies for each new biome and two for the Forges', () => {
    assert.equal(FOES.length, 20);
    assert.equal(new Set(FOES.map(m => m.id)).size, 20);
    for (const id of NEW) {
        assert.equal(foesFor(id).length, 3, id);
        assert.equal(foesFor(id).reduce((s, m) => s + m.weight, 0), 100, id);
    }
    assert.equal(foesFor('forges').reduce((s, m) => s + m.weight, 0), 35);
    for (const id of ['catacombs', 'drowned', 'void']) assert.equal(foesFor(id).length, 0);
});

test('every enemy is complete and known by its key', () => {
    for (const m of FOES) {
        for (const k of ['name', 'icon', 'color', 'ai', 'hp', 'atk', 'xp']) assert.ok(m.base[k], `${m.id}.${k}`);
        assert.equal(foeOf({ codexKey: m.id }), m);
        assert.ok(BESTIARY_DB[m.id].newBiome && BESTIARY_DB[m.id].lore && BESTIARY_DB[m.id].name === m.base.name, m.id);
    }
    assert.equal(foeOf({ codexKey: 'iron_guardian', nativeKey: 'ice_runner' }), null);
    assert.equal(foeOf(null), null);
});

test('a new roster is as strong as its tier', () => {
    for (const id of NEW) {
        const want = FLOOR_MODEL.avgBase(Math.min(20, BIOMES[id].tier * 5 + 5));
        for (const k of ['hp', 'atk']) assert.ok(Math.abs(avg(foesFor(id), k) / want[k] - 1) <= 0.15, `${id} ${k} ${avg(foesFor(id), k)} vs ${want[k]}`);
    }
});

test('pickFoe follows the weights and leaves the Forges their own', () => {
    assert.equal(pickFoe('frostbound', 0).id, 'ice_runner');
    assert.equal(pickFoe('frostbound', 0.499).id, 'ice_runner');
    assert.equal(pickFoe('frostbound', 0.51).id, 'hail_slinger');
    assert.equal(pickFoe('frostbound', 0.999).id, 'shiver_wisp');
    assert.equal(pickFoe('forges', 0.1).id, 'cinder_imp');
    assert.equal(pickFoe('forges', 0.3).id, 'bellows_smith');
    assert.equal(pickFoe('forges', 0.36), null);
    assert.equal(pickFoe('catacombs', 0.1), null);
});

test('the Bestiary hides them until met or switched on; natives resist their ground', () => {
    const off = bestiaryKeys(false, {}), met = bestiaryKeys(false, { tendril: 1 });
    assert.ok(FOES.every(m => !off.includes(m.id)));
    assert.ok(met.includes('tendril'));
    for (const [key, tile] of [['ice_runner', TILE.ICE], ['shiver_wisp', TILE.ICE], ['rod_golem', TILE.CHARGED], ['spark_hound', TILE.CHARGED], ['cinder_imp', TILE.LAVA], ['bellows_smith', TILE.LAVA]]) assert.ok(resistsTile({ codexKey: key }, tile), key);
    assert.ok(!resistsTile({ codexKey: 'gorger' }, TILE.LAVA));
});
