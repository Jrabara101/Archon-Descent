// Stage 5A: companion skill data, loadouts, purchases and saved choices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_DB, ENERGY_REGEN, ENERGY_MAX, companionSkill, companionLoadout } from '../src/game/companionData.js';
import { metaMethods } from '../src/game/meta.js';
import { companionMethods } from '../src/game/companions.js';
import { sfx } from '../src/game/audio.js';

sfx.playHurt = () => {}; // no sound in Node

const all = Object.values(COMPANION_DB);

test('every companion has three skills, the signature first and free', () => {
    for (const c of all) {
        assert.equal(c.skills.length, 3, c.id);
        assert.equal(c.skills[0], c.skill);
        assert.deepEqual(c.skills.map(s => s.souls || 0), [0, 60, 80], c.id);
        for (const s of c.skills) assert.ok(s.name && s.desc && s.cooldown > 0 && s.energy > 0 && s.energy <= ENERGY_MAX, s.id);
    }
    assert.equal(new Set(all.flatMap(c => c.skills.map(s => s.id))).size, 27);
});

test('a signature skill is never held back by Energy', () => {
    for (const c of all) assert.ok(c.skill.energy <= c.skill.cooldown * ENERGY_REGEN, c.id);
});

test('a loadout is repaired: signature kept, unowned and doubled skills dropped, slot 1 never empty', () => {
    assert.deepEqual(companionLoadout('wolf', {}), { owned: ['pounce'], slots: ['pounce', null] });
    assert.deepEqual(companionLoadout('wolf', undefined), { owned: ['pounce'], slots: ['pounce', null] });
    assert.deepEqual(companionLoadout('wolf', { ownedSkills: ['rend'], loadout: ['rend', 'pounce'] }).slots, ['rend', 'pounce']);
    assert.deepEqual(companionLoadout('wolf', { ownedSkills: ['rend'], loadout: ['rend', 'rend'] }).slots, ['rend', null]);
    assert.deepEqual(companionLoadout('wolf', { ownedSkills: ['nope'], loadout: ['blood_scent', 'nope'] }), { owned: ['pounce'], slots: ['pounce', null] });
    assert.deepEqual(companionLoadout('wolf', { ownedSkills: ['rend'], loadout: [null, 'rend'] }).slots, ['pounce', 'rend']);
    assert.deepEqual(companionLoadout('wolf', { ownedSkills: 'x', loadout: 7 }).slots, ['pounce', null]);
    assert.equal(companionSkill('wolf', 'chomp'), null);
});

const game = (souls = 500) => Object.assign(Object.create({ ...metaMethods, ...companionMethods }), {
    meta: { souls, partySlots: 1, party: ['wolf'], stats: {}, companions: { wolf: { unlocked: true, tier: 2, bondXp: 250, nickname: 'Rex' } } },
    saveMeta() { this.saved = (this.saved || 0) + 1; }, _finishPurchase() { this.saveMeta(); return true; }, checkAchievements() {}
});
const slots = g => companionLoadout('wolf', g.companionState('wolf')).slots;

test('buying a skill spends Souls once and fills an empty second slot', () => {
    const g = game(100);
    assert.equal(g.buyCompanionSkill('wolf', 'rend'), true);
    assert.equal(g.meta.souls, 40); assert.deepEqual(slots(g), ['pounce', 'rend']);
    assert.equal(g.buyCompanionSkill('wolf', 'rend'), false, 'twice');
    assert.equal(g.buyCompanionSkill('wolf', 'blood_scent'), false, 'too dear');
    assert.equal(g.buyCompanionSkill('wolf', 'chomp'), false, "another companion's");
    assert.equal(g.buyCompanionSkill('drake', 'tail_sweep'), false, 'locked companion');
    assert.equal(g.meta.souls, 40);
});

test('skills can be swapped between slots; slot 1 cannot be emptied', () => {
    const g = game(); g.buyCompanionSkill('wolf', 'rend'); g.buyCompanionSkill('wolf', 'blood_scent');
    assert.deepEqual(slots(g), ['pounce', 'rend'], 'a third skill does not push one out');
    assert.equal(g.setCompanionSkill('wolf', 0, 'rend'), true); assert.deepEqual(slots(g), ['rend', 'pounce']);
    assert.equal(g.setCompanionSkill('wolf', 1, 'blood_scent'), true); assert.deepEqual(slots(g), ['rend', 'blood_scent']);
    assert.equal(g.setCompanionSkill('wolf', 0, null), false);
    assert.equal(g.setCompanionSkill('wolf', 1, null), true); assert.deepEqual(slots(g), ['rend', null]);
    assert.equal(g.setCompanionSkill('wolf', 1, 'chomp'), false);
});

test('tier upgrades, renames and the end of a run keep bought skills', () => {
    const g = game(); g.buyCompanionSkill('wolf', 'rend'); g.setCompanionSkill('wolf', 0, 'rend');
    g.upgradeCompanion('wolf'); assert.deepEqual(slots(g), ['rend', 'pounce']);
    g.renameCompanion('wolf', 'Fang'); assert.deepEqual(slots(g), ['rend', 'pounce']); assert.equal(g.companionState('wolf').nickname, 'Fang');
    g.renameCompanion('wolf', ''); assert.equal(g.companionState('wolf').nickname, '');
    Object.assign(g, { trialMode: false, level: 4, allies: [{ type: 'companion', cid: 'wolf', affection: 60 }] });
    g.endRunCompanions(); assert.deepEqual(slots(g), ['rend', 'pounce']); assert.ok(g.companionState('wolf').bondXp > 250);
});
