import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CLASSES, CLASS_INFO } from '../src/game/data.js';
import {
    detectDefaultGuidePlatform,
    GUIDE_TABS,
    GUIDE_CONTROLS,
    CLASS_SKILL_GUIDES,
    GUIDE_POTIONS,
    GUIDE_ENEMIES,
    GUIDE_INVENTORY,
    GUIDE_WIN,
    guideWin,
} from '../src/game/guideData.js';

test('detectDefaultGuidePlatform prioritizes native Android and touch settings', () => {
    assert.equal(detectDefaultGuidePlatform({ isNative: true, touchControls: 'off', coarsePointer: false }), 'android');
    assert.equal(detectDefaultGuidePlatform({ isNative: false, touchControls: 'on', coarsePointer: false }), 'android');
    assert.equal(detectDefaultGuidePlatform({ isNative: false, touchControls: 'auto', coarsePointer: true }), 'android');
    assert.equal(detectDefaultGuidePlatform({ isNative: false, touchControls: 'off', coarsePointer: true }), 'pc');
    assert.equal(detectDefaultGuidePlatform({ isNative: false, touchControls: 'auto', coarsePointer: false }), 'pc');
    assert.equal(detectDefaultGuidePlatform(), 'pc');
});

test('GUIDE_TABS exposes the 4 required sections in order', () => {
    assert.deepEqual(GUIDE_TABS.map(t => t.id), ['controls', 'enemies', 'inventory', 'win']);
});

test('CLASS_SKILL_GUIDES covers all 6 classes and matches CLASS_INFO ability names and hotkeys', () => {
    for (const cls of ALL_CLASSES) {
        const skills = CLASS_SKILL_GUIDES[cls];
        assert.ok(Array.isArray(skills) && skills.length === 3, `${cls} should have 3 skills`);
        assert.deepEqual(skills.map(s => s.slotIndex), [0, 1, 2]);
        assert.deepEqual(skills.map(s => s.hotkey), ['1', '4', '5']);
        assert.deepEqual(skills.map(s => s.name), CLASS_INFO[cls].abilities);
        assert.equal(skills[2].unlockLevel, 10);
        skills.forEach(s => {
            assert.equal(typeof s.mpCost, 'number');
            assert.ok(s.cooldown > 0);
            assert.ok(s.desc.length > 10);
        });
    }
});

test('controls, potions, enemies, inventory, and win sections are populated', () => {
    assert.ok(GUIDE_CONTROLS.pc.length >= 6);
    assert.ok(GUIDE_CONTROLS.android.length >= 5);
    assert.ok(GUIDE_CONTROLS.gamepad.length >= 4);
    assert.equal(GUIDE_POTIONS.length, 2);
    assert.ok(GUIDE_ENEMIES.length >= 3);
    assert.ok(GUIDE_INVENTORY.length >= 3);
    assert.equal(GUIDE_WIN.biomes.length, 4);
    assert.ok(GUIDE_WIN.loops.length >= 2);
});

test('the guide shows 4 biomes with the switch off and all 10 by tier with it on', () => {
    assert.equal(guideWin(false), GUIDE_WIN);
    const on = guideWin(true);
    assert.equal(on.biomes.length, 10);
    assert.deepEqual(on.biomes.map(b => b.step), [1, 2, 2, 3, 3, 4, 4, 5, 5, 6]);
    assert.deepEqual([on.biomes[0].depths, on.biomes[2].depths, on.biomes[9].depths], ['B01–B05', 'B06–B10', 'B26+']);
    assert.ok(on.biomes.every(b => b.name && b.guardian));
    assert.ok(!/4 biomes|B20/.test(on.summary + on.loops.map(l => l.points.join(' ')).join(' ')), 'no old depths left over');
    assert.ok(/4 biomes/.test(GUIDE_WIN.summary));
});

test('Android controls do not claim Android Back pauses or closes panels', () => {
    const androidText = GUIDE_CONTROLS.android
        .map(row => `${row.action} ${row.keys.join(' ')} ${row.note || ''}`)
        .join(' ');
    assert.doesNotMatch(androidText, /Android Back/i);
});

test('skill guide text matches the v2.3 multiplier and %-heal numbers', () => {
    const all = Object.values(CLASS_SKILL_GUIDES).flat();
    const lay = all.find(s => s.name === 'Lay on Hands');
    assert.match(lay.desc, /30% of max HP/);
    for (const s of all) assert.doesNotMatch(s.desc, /ATK\s*\+\s*\d/, `${s.name} still uses a flat ATK bonus`);
    assert.doesNotMatch(all.find(s => s.name === 'Battle Cry').desc, /\+4/);
    assert.doesNotMatch(all.find(s => s.name === 'Fireball').desc, /base ATK/);
});

test('Ranger shooting is documented (spec 5.13)', async () => {
    const guide = await import('../src/game/guideData.js');
    const { CLASS_INFO } = await import('../src/game/data.js');
    const row = (list, action) => list.find(r => r.action === action);
    assert.deepEqual(row(guide.GUIDE_CONTROLS.pc, 'Shoot (Ranger)').keys, ['Click Enemy', 'F']);
    assert.deepEqual(row(guide.GUIDE_CONTROLS.android, 'Shoot (Ranger)').keys, ['Tap Enemy']);
    assert.deepEqual(row(guide.GUIDE_CONTROLS.gamepad, 'Shoot nearest (Ranger)').keys, ['LB']);
    assert.match(row(guide.GUIDE_CONTROLS.pc, 'Click to walk or act').note, /Ranger/);
    assert.ok(guide.GUIDE_ENEMIES[0].points[0].endsWith('Rangers shoot from up to 4 tiles away instead.'));
    assert.equal(guide.CLASS_BASIC_ATTACKS.ranger, 'Longbow — range 4, full ATK; 70% when adjacent');
    assert.ok(guide.CLASS_BASIC_ATTACKS.default);
    assert.equal(CLASS_INFO.ranger.blurb, 'Shoots from 4 tiles away. Sees furthest in the dark and pins whole corridors with a single arrow.');
});

test('skill key rows list the third active slot (Phase 3)', () => {
    const pc = GUIDE_CONTROLS.pc.find(r => r.action === 'Class skills');
    assert.deepEqual(pc.keys, ['1', '4', '6', '5']);
    assert.match(pc.note, /Key 6 unlocks at Lv 7/);
    assert.match(pc.note, /key 5 is your Lv 10 Ultimate/);
    const android = GUIDE_CONTROLS.android.find(r => r.action === 'Class skills');
    assert.match(android.note, /slots 1, 4, 6 and Ultimate 5/);
    const pad = GUIDE_CONTROLS.gamepad.find(r => r.action.startsWith('Skills'));
    assert.equal(pad.action, 'Skills (1 / 4 / 6 / Ult)');
    assert.deepEqual(pad.keys, ['A', 'Y', 'LT', 'RB']);
});

// ---------- Phase 5 Task 5: guide text (spec 5.13) ----------
import * as guide from '../src/game/guideData.js';
import { SKILL_DB, starterKit } from '../src/game/skillData.js';

test('basic attack lines: Ranger longbow, everyone else melee', () => {
    assert.equal(guide.CLASS_BASIC_ATTACKS.ranger, 'Longbow — range 4, full ATK; 70% when adjacent');
    assert.equal(guide.CLASS_BASIC_ATTACKS.default, 'Melee — bump an adjacent enemy for full ATK');
});

test('each class guide names its starter passive from the starting kit', () => {
    for (const cls of ALL_CLASSES) {
        const id = starterKit(cls).passive;
        assert.deepEqual(guide.CLASS_STARTER_PASSIVE && guide.CLASS_STARTER_PASSIVE[cls], { id, name: SKILL_DB[id].name, desc: SKILL_DB[id].desc }, cls);
    }
});

test('the skills page notes that more skills are bought in the Archon Hub', () => {
    assert.equal(guide.GUIDE_HUB_NOTE, 'More skills and passives — and their tiers — are bought with souls in the Archon Hub.');
});

test('Companions guide covers nine companions, five party slots, personalities, Lv 50 scaling, and Endless recovery', () => {
    const card = GUIDE_INVENTORY.find(c => c.title === 'Companions');
    assert.ok(card, 'Companions guide card exists');
    const text = card.points.join(' ');
    assert.match(text, /nine companions/i);
    assert.match(text, /five party slots/i);
    assert.match(text, /guardians/i);
    assert.match(text, /skittish/i);
    assert.match(text, /level 50|Lv 50/i);
    assert.match(text, /endless/i);
    assert.match(text, /six classes|all six classes/i);
});

test('Arcane Anvil guide covers +1..+5 upgrades, 8 enchants/collars, element reactions, and Skill Swap', () => {
    const card = GUIDE_INVENTORY.find(c => /Arcane Anvil/i.test(c.title));
    assert.ok(card, 'Arcane Anvil guide card exists');
    const text = card.points.join(' ');
    assert.match(text, /\+1.*\+5/);
    assert.match(text, /collar/i);
    assert.match(text, /Shatter/);
    assert.match(text, /Superconduct/);
    assert.match(text, /Toxic Flare/);
    assert.match(text, /Hemorrhage/);
    assert.match(text, /Skill Swap/i);
});

test('Guide documents Merchant Camp v2 consumable keys and the Black Market', () => {
    const pc = GUIDE_CONTROLS.pc.find(c => /supplies/i.test(c.action));
    assert.ok(pc, 'PC controls list a carried-supplies row');
    assert.deepEqual(pc.keys, ['B', 'T', 'R']);
    assert.ok(GUIDE_CONTROLS.android.some(c => /supplies/i.test(c.action)), 'touch controls list the supplies strip');
    const card = GUIDE_INVENTORY.find(c => /Merchant/.test(c.title));
    const text = card.points.join(' ');
    for (const word of ['Reroll', 'Bomb', 'Teleport Scroll', 'Revive Token', 'Elixir of Luck', 'Collar', 'Black Market']) {
        assert.ok(text.includes(word), `merchant card mentions ${word}`);
    }
});

test('Phase 6 guide documents manual companion ult controls, Bond Hearts (1-5♥) and Hub Menagerie/Arsenal', () => {
    const pcUlt = GUIDE_CONTROLS.pc.find(c => /companion ultimate/i.test(c.action));
    assert.ok(pcUlt && pcUlt.keys.includes('C') && pcUlt.keys.includes('7'));
    assert.ok(GUIDE_CONTROLS.android.some(c => /companion ultimate/i.test(c.action)));
    const comp = GUIDE_INVENTORY.find(c => c.title === 'Companions');
    const compText = comp.points.join(' ');
    assert.match(compText, /Bond Hearts/i);
    assert.match(compText, /Soulbound/i);
    assert.match(compText, /nickname/i);
    const hubText = GUIDE_WIN.loops.map(l => l.points.join(' ')).join(' ');
    assert.match(hubText, /Menagerie/i);
    assert.match(hubText, /Class Arsenals/i);
});
