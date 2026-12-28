import test from 'node:test';
import assert from 'node:assert/strict';
import { GUARDIANS, altGuardianFor, guardianFor, guardianOf, pickGuardian } from '../src/game/guardians/index.js';
import { BIOMES, CLASSIC_ORDER, ALL_BIOMES } from '../src/game/biomes.js';

const NEW = ALL_BIOMES.filter(id => !CLASSIC_ORDER.includes(id));

test('each new biome has its own guardian; the old four have an alternate', () => {
    assert.deepEqual(GUARDIANS.filter(m => !m.alt).map(m => m.biome).sort(), NEW.slice().sort());
    assert.deepEqual(GUARDIANS.filter(m => m.alt).map(m => m.biome).sort(), CLASSIC_ORDER.slice().sort());
    for (const id of CLASSIC_ORDER) {
        assert.equal(guardianFor(id), null);
        assert.equal(pickGuardian(id, 0.49), altGuardianFor(id));
        assert.equal(pickGuardian(id, 0.5), null);
    }
    for (const id of NEW) {
        assert.equal(guardianFor(id).name, BIOMES[id].guardian);
        assert.equal(BIOMES[id].guardianKin, id);
    }
});

test('guardian modules are complete, and faster in their second phase', () => {
    assert.equal(new Set(GUARDIANS.map(m => m.id)).size, 10);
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

const { BESTIARY_DB, BOSS_ACT_LORE, bestiaryKeys, bestiaryComplete } = await import('../src/game/data.js');

test('each new guardian has a Bestiary entry and story lines', () => {
    for (const m of GUARDIANS) {
        const e = BESTIARY_DB[m.id];
        assert.ok(e && e.newBiome, m.id);
        assert.equal(e.name, m.name);
        assert.equal(e.icon, m.icon);
        assert.equal(e.lore.match(/[.!?](\s|$)/g).length, 2, `${m.id}: two sentences`);
        assert.match(BOSS_ACT_LORE[m.id].pre, /^📖 /);
        if (m.biome !== 'void') assert.match(BOSS_ACT_LORE[m.id].post, /^📖 /); // the Void's closes with the epilogue
    }
});

test('new Bestiary entries stay hidden while the biomes are, unless already met', () => {
    const old = Object.keys(BESTIARY_DB).filter(k => !BESTIARY_DB[k].newBiome);
    assert.deepEqual(bestiaryKeys(false, {}), old);
    assert.equal(bestiaryKeys(true, {}).length, old.length + 10 + 20 + 10); // ten guardians, twenty enemies, ten champions
    assert.deepEqual(bestiaryKeys(false, { the_maw: 1 }), [...old, 'the_maw'].sort((a, b) => Object.keys(BESTIARY_DB).indexOf(a) - Object.keys(BESTIARY_DB).indexOf(b)));
    const met = keys => Object.fromEntries(keys.map(k => [k, 1]));
    assert.equal(bestiaryComplete(false, met(old)), true);
    assert.equal(bestiaryComplete(false, met(old.slice(1))), false);
    assert.equal(bestiaryComplete(false, met([...old.slice(1), 'the_maw'])), false, 'a new creature never stands in for an old one');
    assert.equal(bestiaryComplete(true, met(old)), false);
    assert.equal(bestiaryComplete(true, met(Object.keys(BESTIARY_DB))), true);
    assert.equal(bestiaryComplete(false, undefined), false);
});
