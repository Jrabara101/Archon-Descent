import test from 'node:test';
import assert from 'node:assert/strict';
import {
    DAILY_EPOCH_UTC,
    dailyNumber,
    formatShareTime,
    formatDailyShare,
    copyShareText,
} from '../src/game/dailyShare.js';

test('DAILY_EPOCH_UTC and dailyNumber compute deterministic UTC edition numbers', () => {
    assert.equal(DAILY_EPOCH_UTC, Date.UTC(2026, 7, 13));
    assert.equal(dailyNumber('2026-08-13'), 1);
    assert.equal(dailyNumber('2026-08-14'), 2);
    assert.equal(dailyNumber('2026-12-10'), 120);
    assert.equal(dailyNumber('2026-01-01'), 1);
    assert.equal(dailyNumber('bad-date'), 1);
    assert.equal(dailyNumber(null), 1);
});

test('formatShareTime formats positive durations as M:SS and omits zero/invalid values', () => {
    assert.equal(formatShareTime(760000), '12:40');
    assert.equal(formatShareTime(45000), '0:45');
    assert.equal(formatShareTime(500), '0:00');
    assert.equal(formatShareTime(0), '');
    assert.equal(formatShareTime(-100), '');
    assert.equal(formatShareTime(null), '');
});

test('formatDailyShare renders exact 3-line Wordle-style summary for full runs', () => {
    const out = formatDailyShare({
        dateKey: '2026-12-10',
        classType: 'mage',
        lvl: 12,
        depth: 14,
        timeMs: 760000,
        killer: 'Lich',
        url: 'https://jrabara101.github.io/Archon-Descent/',
    });
    assert.equal(
        out,
        [
            "Archon's Descent Daily #120 (2026-12-10)",
            '⚔️ Mage Lv12 · B14 · 💀 Lich · 🕒 12:40',
            'https://jrabara101.github.io/Archon-Descent/',
        ].join('\n')
    );
});

test('formatDailyShare handles legacy dailyBest saves lacking lvl, killer, or time cleanly', () => {
    const out = formatDailyShare({
        dateKey: '2026-12-10',
        classType: 'rogue',
        depth: 7,
        timeMs: 0,
    });
    assert.equal(
        out,
        [
            "Archon's Descent Daily #120 (2026-12-10)",
            '⚔️ Rogue · B07',
            'https://jrabara101.github.io/Archon-Descent/',
        ].join('\n')
    );
    assert.ok(!/undefined|null|NaN/i.test(out));
});

test('copyShareText uses clipboard API first, falls back to execCommand, and returns false when unavailable', async () => {
    let copied = '';
    const okClip = await copyShareText('daily-result', {
        navigatorObj: { clipboard: { writeText: async t => { copied = t; } } },
        documentObj: null,
    });
    assert.equal(okClip, true);
    assert.equal(copied, 'daily-result');

    // Clipboard rejects -> fallback textarea + execCommand
    let execCalled = false;
    let removed = false;
    const fakeTextarea = { value: '', style: {}, setAttribute() {}, select() {}, remove() { removed = true; } };
    const fakeDoc = {
        createElement: () => fakeTextarea,
        body: { appendChild() {}, removeChild() { removed = true; } },
        execCommand: cmd => { execCalled = cmd === 'copy'; return true; },
    };
    const okFallback = await copyShareText('fallback-text', {
        navigatorObj: { clipboard: { writeText: async () => { throw new Error('denied'); } } },
        documentObj: fakeDoc,
    });
    assert.equal(okFallback, true);
    assert.equal(execCalled, true);
    assert.equal(fakeTextarea.value, 'fallback-text');
    assert.equal(removed, true);

    const noAvail = await copyShareText('none', { navigatorObj: {}, documentObj: null });
    assert.equal(noAvail, false);
});
