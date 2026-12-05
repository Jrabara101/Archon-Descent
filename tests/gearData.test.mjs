import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_GEAR, gearFor, gearTier, beastmasterPrice } from '../src/game/companionGearData.js';
import { ARSENAL_DB, arsenalFor, armoryPrice } from '../src/game/arsenalData.js';

const KINDS = ['onHitStatus', 'bonusVsStatus', 'execute', 'thorns', 'dodge', 'regen', 'guardPlayer', 'goldOnHit', 'skillMod', 'ultMod'];

test('each companion has 5 weapons and 5 armors with 5 tiers', () => {
    for (const id of ['wolf', 'drake']) {
        const items = gearFor(id);
        assert.equal(items.filter(i => i.slot === 'weapon').length, 5);
        assert.equal(items.filter(i => i.slot === 'armor').length, 5);
        for (const it of items) {
            assert.equal(it.tiers.length, 5);
            for (const t of it.tiers) assert.ok(t.text && typeof t.text === 'string');
            assert.ok(it.unlockCost >= 40 && it.unlockCost <= 80);
        }
    }
});

test('effects use only known kinds', () => {
    for (const it of Object.values(COMPANION_GEAR))
        for (const t of it.tiers) for (const e of t.effects) assert.ok(KINDS.includes(e.kind), `${it.id}: ${e.kind}`);
});

test('tier IV has a skillMod and tier V an ultMod', () => {
    for (const it of Object.values(COMPANION_GEAR)) {
        assert.ok(gearTier(it, 4).effects.some(e => e.kind === 'skillMod'), it.id);
        assert.ok(gearTier(it, 5).effects.some(e => e.kind === 'ultMod'), it.id);
    }
});

test('Frostfang Bite matches the spec ladder', () => {
    const f = COMPANION_GEAR.frostfang_bite;
    assert.equal(f.companion, 'wolf');
    assert.equal(gearTier(f, 1).stats.atk, 4);
    assert.equal(gearTier(f, 1).effects.find(e => e.kind === 'onHitStatus').chance, 0.15);
    assert.equal(gearTier(f, 4).effects.find(e => e.kind === 'skillMod').addStatus.type, 'stun');
    assert.equal(gearTier(COMPANION_GEAR.pack_leader_harness, 4).effects.find(e => e.kind === 'skillMod').dmgPct, 15);
});

test('warrior arsenal has 3 weapons and 2 shields', () => {
    const items = arsenalFor('warrior');
    assert.equal(items.filter(i => i.slot === 'weapon').length, 3);
    assert.equal(items.filter(i => i.slot === 'shield').length, 2);
    const c = ARSENAL_DB.cinderjaw_greataxe;
    assert.equal(c.tiers[2].enchant, 'fire');
    assert.equal(c.tiers[4].onKill.kind, 'explode');
    assert.equal(c.tiers[3].skillMod.skill, 'shield_slam');
    for (const it of items) { assert.equal(it.tiers.length, 5); assert.ok(it.unlockCost >= 100 && it.unlockCost <= 150); }
});

test('prices', () => {
    assert.equal(beastmasterPrice(3), 150);
    assert.equal(armoryPrice(2), 160);
});
