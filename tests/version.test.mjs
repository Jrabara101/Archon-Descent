// v2.4.0 release: every version source agrees across web, lockfile, game data, Android Gradle, and CHANGELOG
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_VERSION, CHANGELOG_ENTRIES } from '../src/game/data.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('web, lockfile, game, Android and CHANGELOG versions are all 2.4.0 (versionCode 7)', () => {
    const pkg = JSON.parse(read('package.json'));
    const lock = JSON.parse(read('package-lock.json'));
    const gradle = read('android/app/build.gradle');
    const changelog = read('CHANGELOG.md');
    assert.equal(pkg.version, '2.4.0');
    assert.equal(lock.version, '2.4.0');
    assert.equal(lock.packages[''].version, '2.4.0');
    assert.equal(GAME_VERSION, '2.4.0');
    assert.match(gradle, /versionName "2\.4\.0"/);
    assert.match(gradle, /versionCode 7\b/);
    assert.match(changelog, /^## \[2\.4\.0\]/m);
});

test("What's new describes the v2.4.0 features (Companions, Arsenals, Anvil, Merchant v2, Skills)", () => {
    assert.ok(Array.isArray(CHANGELOG_ENTRIES) && CHANGELOG_ENTRIES.length >= 5 && CHANGELOG_ENTRIES.length <= 8);
    const text = CHANGELOG_ENTRIES.join(' ');
    for (const word of ['Ranger', 'passive', 'Tier', 'Archon Hub', 'souls', 'Reduce motion', 'Companions', 'Class Arsenals', 'Arcane Anvil', 'Merchant Camp v2', 'Bond Heart']) {
        assert.ok(text.includes(word), word);
    }
    assert.ok(!/Archon Crown app icon/.test(text), 'v2.2.x notes replaced');
});

test("What's new makes no claim the game breaks (Trials earn no souls; game-over keeps its pause)", () => {
    const text = CHANGELOG_ENTRIES.join(' ');
    assert.ok(!/Every run earns souls/.test(text));
    assert.ok(/Trials/.test(text), 'souls line names the Trials exception');
});
