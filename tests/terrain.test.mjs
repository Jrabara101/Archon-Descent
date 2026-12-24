import test from 'node:test';
import assert from 'node:assert/strict';
import {
    TILE,
    TERRAIN_INFO,
    HAZARD_PATH_COST,
    FLAMMABLE_TILES,
    BLAST_BREAKS,
    resistsTile,
    spikePhase,
    OBJECT_INFO,
    codexTerrain,
    turnsUntilOn,
    isSpikeDangerous,
} from '../src/game/terrain.js';

test('spikePhase: missing or active is up, inactive with 1 turn left warns, else down', () => {
    assert.equal(spikePhase(undefined), 'up');
    assert.equal(spikePhase({ active: true, timer: 3 }), 'up');
    assert.equal(spikePhase({ active: false, timer: 1 }), 'warn');
    assert.equal(spikePhase({ active: false, timer: 2 }), 'down');
    assert.equal(isSpikeDangerous({ active: false, timer: 1 }), true);
    assert.equal(isSpikeDangerous({ active: false, timer: 3 }), false);
});

test('resistsTile: bosses resist all hazards; natives resist their biome hazard only', () => {
    assert.equal(resistsTile({ isBoss: true }, TILE.LAVA), true);
    assert.equal(resistsTile({ isBoss: true }, TILE.SPIKES), true);
    assert.equal(resistsTile({ codexKey: 'lava_orc' }, TILE.LAVA), true);
    assert.equal(resistsTile({ codexKey: 'lava_orc' }, TILE.WEB), false);
    assert.equal(resistsTile({ codexKey: 'void_spawn' }, TILE.WEB), true);
    assert.equal(resistsTile({ codexKey: 'siren' }, TILE.CURRENT), true);
    assert.equal(resistsTile({ codexKey: 'goblin_scout' }, TILE.SPIKES), false);
    assert.equal(resistsTile({}, TILE.LAVA), false);
});

test('tables: hazard costs, flammables, blast-breakables and info entries', () => {
    for (const [t, c] of [[5, 3], [7, 6], [8, 2], [TILE.ICE, 2]]) assert.equal(HAZARD_PATH_COST[t], c, `cost of ${t}`);
    assert.ok(FLAMMABLE_TILES.has(TILE.WEB));
    assert.ok(BLAST_BREAKS.has(TILE.BREAKABLE) && BLAST_BREAKS.has(TILE.SECRET));
    for (const t of [3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15]) assert.ok(TERRAIN_INFO[t]?.name && TERRAIN_INFO[t]?.desc, `info for ${t}`);
    for (const t of [0, 1, 9, 10]) assert.equal(TERRAIN_INFO[t], undefined, `no info for ${t}`);
});

test('every new tile and the crystal have a name and one sentence; the Codex lists them only with the switch on', () => {
    for (let t = TILE.ICE; t <= TILE.FLESH; t++) {
        assert.ok(TERRAIN_INFO[t]?.name, `name for ${t}`);
        assert.match(TERRAIN_INFO[t].desc, /^[^.]+\.( [^.]+\.)?$/, `short effect for ${t}`);
    }
    assert.ok(OBJECT_INFO.crystal.name && OBJECT_INFO.crystal.desc);
    const names = on => codexTerrain(on).map(([, i]) => i.name);
    assert.equal(names(true).length, names(false).length + 10);
    assert.ok(!names(false).includes('Slick ice') && !names(false).includes('Crystal'));
    assert.ok(names(true).includes('Slick ice') && names(true).includes('Crystal'));
});

test('turnsUntilOn counts down through the warning', () => {
    assert.deepEqual([0, 3, 4, 5].map(c => turnsUntilOn('beam', c)), [5, 2, 1, 0]);
    assert.deepEqual([4, 5, 6, 7].map(c => turnsUntilOn('charged', c)), [2, 1, 0, 6]);
});

test('resistsTile: variants keep their native biome resistance (Iron Guardian rolled from a Lava Orc)', () => {
    assert.equal(resistsTile({ codexKey: 'iron_guardian', nativeKey: 'lava_orc' }, TILE.LAVA), true);
    assert.equal(resistsTile({ codexKey: 'hex_weaver', nativeKey: 'drowned_husk' }, TILE.CURRENT), true);
    assert.equal(resistsTile({ codexKey: 'iron_guardian', nativeKey: 'goblin_scout' }, TILE.LAVA), false);
});

test('resistsTile: boss-arena minions ignore their arena hazards', () => {
    assert.equal(resistsTile({ codexKey: 'wraith', boundToBoss: true }, TILE.LAVA), true);
    assert.equal(resistsTile({ codexKey: 'wraith', boundToBoss: true }, TILE.WEB), true);
});
