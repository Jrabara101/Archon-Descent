// Dev access codes: case-insensitive lookup, trimmed input, unknown codes give null.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCESS_CODES, resolveAccessCode } from '../src/game/accessCodes.js';

test('AllIn grants 9,999 souls', () => {
    const r = resolveAccessCode('AllIn');
    assert.ok(r);
    assert.equal(r.souls, 9999);
    assert.match(r.message, /9,999 souls/);
});

test('codes ignore case and surrounding spaces', () => {
    for (const s of ['allin', 'ALLIN', '  AllIn  ', 'aLlIn']) assert.equal(resolveAccessCode(s)?.souls, 9999, s);
});

test('unknown, empty and non-string codes give null', () => {
    for (const s of ['', '   ', 'All In', 'allinn', null, undefined, 42]) assert.equal(resolveAccessCode(s), null, String(s));
});

test('every code is a lowercase key with a soul reward or a toggle, and a message', () => {
    for (const [k, v] of Object.entries(ACCESS_CODES)) {
        assert.equal(k, k.toLowerCase());
        assert.ok(v.toggle ? typeof v.toggle === 'string' : Number.isInteger(v.souls) && v.souls > 0, k);
        assert.equal(typeof v.message, 'string');
    }
});
