// Every companion skill and ultimate has its own belt icon (no generic placeholder glyphs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPANION_DB } from '../src/game/companionData.js';
import { COMPANION_SKILL_ART, companionSkillArtFor } from '../src/game/companionSkillArt.js';

// Motion classes that src/styles/fx.css animates (.skill-motion-*)
const KNOWN_MOTIONS = new Set(['blink', 'cry', 'drain', 'drip', 'flame', 'frost', 'holy', 'judge', 'mark', 'mend',
    'meteor', 'quake', 'raise', 'shot', 'slam', 'snap', 'storm', 'tide']);

const ids = Object.values(COMPANION_DB).flatMap(c => [c.passive.id, ...(c.skills || []).map(s => s.id), c.ultimate.id]);

test('there are 19 companions with a passive, three skills and an ultimate each', () => {
    assert.equal(Object.keys(COMPANION_DB).length, 19);
    assert.equal(new Set(ids).size, 95);
});

for (const id of ids) {
    test(`${id} has its own SVG art in the shared skill style`, () => {
        const art = companionSkillArtFor(id);
        assert.ok(art, `no art for ${id}`);
        assert.equal(typeof art.svg, 'string');
        assert.match(art.svg, /class="fx-fill"/, `${id} art needs an accent-filled body`);
        assert.match(art.svg, /class="fx-stroke/, `${id} art needs the white outline stroke`);
        assert.ok(KNOWN_MOTIONS.has(art.motion), `${id} motion "${art.motion}" is not one fx.css animates`);
    });
}

test('no two companion skills share the same drawing', () => {
    const svgs = ids.map(id => COMPANION_SKILL_ART[id].svg.replace(/\s+/g, ' ').trim());
    assert.equal(new Set(svgs).size, svgs.length);
});

test('unknown ids return null, never a placeholder', () => {
    assert.equal(companionSkillArtFor('not_a_skill'), null);
});
