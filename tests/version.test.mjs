// v2.6.0 release: every version source agrees across web, lockfile, game data, Android Gradle, CHANGELOG, and APK workflow
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAME_VERSION, CHANGELOG_ENTRIES } from '../src/game/data.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('web, lockfile, game, Android and CHANGELOG versions are all 2.6.0 (versionCode 10)', () => {
    const pkg = JSON.parse(read('package.json'));
    const lock = JSON.parse(read('package-lock.json'));
    const gradle = read('android/app/build.gradle');
    const changelog = read('CHANGELOG.md');
    assert.equal(pkg.version, '2.6.0');
    assert.equal(lock.version, '2.6.0');
    assert.equal(lock.packages[''].version, '2.6.0');
    assert.equal(GAME_VERSION, '2.6.0');
    assert.match(gradle, /versionName "2\.6\.0"/);
    assert.match(gradle, /versionCode 10\b/);
    assert.match(changelog, /^## \[2\.6\.0\]/m);
});

test('Android release workflow stages both versioned debug APK and canonical archons-descent.apk with SHA-256 checksums', () => {
    const workflow = read('.github/workflows/android.yml');
    assert.match(workflow, /archons-descent-v\$\{PKG_VERSION\}-debug\.apk/);
    assert.match(workflow, /archons-descent\.apk/);
    assert.match(workflow, /sha256sum/);
});

test("What's new describes the v2.6.0 features (ten biomes, new guardians, Champions, nineteen companions and their skills), and still names the systems before it", () => {
    assert.ok(Array.isArray(CHANGELOG_ENTRIES) && CHANGELOG_ENTRIES.length >= 5 && CHANGELOG_ENTRIES.length <= 8);
    const text = CHANGELOG_ENTRIES.join(' ');
    for (const word of ['Ten biomes', 'B30', 'Flesh Pits', 'guardians', 'Champions', 'Nineteen companions', 'Energy', 'Stormwing', 'Upgrade all', 'Terrain', 'phone', 'Leader', 'Search', 'Health Hub', 'Ranger', 'Tier', 'Archon Hub', 'souls', 'Reduce motion', 'Class Arsenals', 'Arcane Anvil', 'Merchant Camp', 'Black Market', 'Bond Heart', 'Daily']) {
        assert.ok(text.includes(word), word);
    }
    assert.ok(!/Archon Crown app icon/.test(text), 'v2.2.x notes replaced');
});

test("What's new makes no claim the game breaks (Trials earn no souls; game-over keeps its pause)", () => {
    const text = CHANGELOG_ENTRIES.join(' ');
    assert.ok(!/Every run earns souls/.test(text));
    assert.ok(/Trials/.test(text), 'souls line names the Trials exception');
});
