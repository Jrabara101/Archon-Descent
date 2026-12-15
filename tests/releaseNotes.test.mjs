// Release-notes extraction used by the Android release workflow (CHANGELOG section -> GitHub Release body).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractChangelogSection, parseNotesArgs } from '../scripts/release-notes.mjs';

const SAMPLE = [
    '# Changelog',
    '',
    '## [Unreleased]',
    '',
    '## [2.5.0] - 2026-12-15',
    '',
    'Intro line.',
    '',
    '### Added',
    '',
    '- **Party Command.** Swap the Leader.',
    '',
    '## [2.4.1] - 2026-12-10 (not released separately — shipped in 2.5.0)',
    '',
    '- Old entry.',
    '',
].join('\n');

test('extractChangelogSection returns only the requested version body, trimmed, without its heading', () => {
    const body = extractChangelogSection(SAMPLE, '2.5.0');
    assert.ok(body.startsWith('Intro line.'));
    assert.ok(body.includes('- **Party Command.** Swap the Leader.'));
    assert.ok(!body.includes('## [2.5.0]'));
    assert.ok(!body.includes('Old entry'));
});

test('extractChangelogSection accepts a v-prefixed tag and handles headings with suffix text', () => {
    assert.equal(extractChangelogSection(SAMPLE, 'v2.4.1'), '- Old entry.');
});

test('extractChangelogSection throws when the version has no section (so CI fails loudly)', () => {
    assert.throws(() => extractChangelogSection(SAMPLE, '9.9.9'), /9\.9\.9/);
});

test('extractChangelogSection handles CRLF changelogs (Windows checkouts)', () => {
    const body = extractChangelogSection(SAMPLE.replace(/\n/g, '\r\n'), '2.5.0');
    assert.ok(body.startsWith('Intro line.'));
    assert.ok(!body.includes('\r'));
});

test('parseNotesArgs reads --version and --file with sensible defaults', () => {
    assert.deepEqual(parseNotesArgs(['--version', 'v2.5.0']), { version: 'v2.5.0', file: 'CHANGELOG.md' });
    assert.deepEqual(parseNotesArgs(['--version', '1.0.0', '--file', 'X.md']), { version: '1.0.0', file: 'X.md' });
    assert.throws(() => parseNotesArgs([]), /--version/);
});

test('the real CHANGELOG has a non-empty section for the current package version', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
    assert.ok(extractChangelogSection(changelog, pkg.version).length > 50);
});
