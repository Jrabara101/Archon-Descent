# Month 1 Launch Foundations (`v2.4.1`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver Month 1 of the 12-Month Business Plan (`v2.4.1`, `versionCode 8`): deferred Hub/bounty/resume polish, centralized site & tip-jar config with dismissible Support UI and fair-play pitch, zero-script cookieless GoatCounter analytics with Settings opt-out, Wordle-style Daily Challenge share codes, a portfolio-ready `README.md` with fresh `v2.4.1` screenshots, and `archons-descent.apk` publishing in `.github/workflows/android.yml`.

**Architecture:** Place pure, side-effect-isolated logic into three small ES modules (`src/game/siteConfig.js`, `src/game/analytics.js`, `src/game/dailyShare.js`) matching the codebase's pure-module pattern (`cameraZoom.js`, `guideData.js`), then wire thin UI updates into `Title.jsx`, `Modals.jsx`, `Modes.jsx`, `Settings.jsx`, `Hub.jsx`, `App.jsx`, `meta.js`, and `run.js`. Every behavioral rule is unit-tested in Node (`node:test`) and verified end-to-end in headless Chrome (`tests/month1Launch.mjs`) plus `npm run cap:sync` and `npm run verify:dist`.

**Tech Stack:** React 18, Vite 6, plain ES module engine (`src/game/`), Capacitor Android 8.5, Node `node:test`, Playwright (`playwright-core`), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-10-month1-launch-foundations-design.md`

## Global Constraints

- Fair-play tagline verbatim: `"Free. Fair. No energy. No ads. Works offline."`
- Canonical live URL: `https://jrabara101.github.io/Archon-Descent/`; direct APK URL: `https://github.com/Jrabara101/Archon-Descent/releases/latest/download/archons-descent.apk`; repo URL: `https://github.com/Jrabara101/Archon-Descent`.
- Zero external `<script>` tags, zero cookies, zero local analytics IDs, zero network requests or console errors when unconfigured, opted out, offline, on localhost/loopback, or inside Capacitor native Android.
- Unconfigured support URLs (`kofi`, `itch`, `githubSponsors`) stay blank by default and keep all Support prompts completely hidden in production (with a dev-only `window.__SITE_CONFIG_OVERRIDE__` hook gated behind `import.meta.env.DEV` for Playwright verification).
- Keep `.title-page__foot` displaying `What's new in v2.4.1` (`verify-live.mjs` checks this exact container) and preserve the 4-child short-landscape CSS grid in `.title-page__inner` (`src/styles/pages.css:97-128`).
- Version parity across all 5 sources (`tests/version.test.mjs`): `package.json`, `package-lock.json` (root + `packages['']`), `src/game/data.js` (`GAME_VERSION`), `android/app/build.gradle` (`versionName "2.4.1"`, `versionCode 8`), and `CHANGELOG.md` (`## [2.4.1]`), keeping `CHANGELOG_ENTRIES.length` between 5 and 8 with all existing keyword assertions intact.
- Existing `archonDescent_meta`, `archonDescent_settings`, and `archonDescent_autosave` saves load cleanly with zero data loss.
- Do NOT auto-push to `origin/main` or create git tags without explicit owner approval.

## Review Focus

1. **Unsafe/malformed URLs or GoatCounter slugs in `siteConfig.js` / `VITE_*` overrides** (e.g. `javascript:alert(1)`, relative paths, or invalid slug chars): must be rejected cleanly so no unsafe `href` or malformed beacon URL is ever emitted. *(Pinned in Task 2 tests.)*
2. **Legacy pre-v2.4.1 `meta.dailyBest` saves (`{ date, depth, ms }` missing `cls`, `lvl`, `killer`) and `timeMs = 0`**: `formatDailyShare()` and `Modes.jsx` must produce clean share text with no `undefined` segments and fall back to today's daily class. *(Pinned in Task 3 & Task 5 tests.)*
3. **Continuing a damaged v3 autosave after purchasing Hub stat upgrades (`vitality`, `arcaneWell`, `power`, `ironSkin`)**: `resumeRun()` must refresh derived stats without giving free healing (current `hp`/`mp` stay at saved values, clamped to `[0, max]`). *(Pinned in Task 1 & Task 5 tests.)*
4. **Analytics total silence offline, on `localhost`/`127.0.0.1`, in Capacitor native WebView, when unconfigured, or when opted out (`settings.analytics === false`)**: zero fetch calls and zero console/page errors even if `fetch` rejects. *(Pinned in Task 2 & Task 5 tests.)*
5. **Short-landscape (`800×360`, `667×375`) and portrait (`360×740`) Title/Death/Modes layouts with Fair-Play pitch, Support prompt, and Copy Daily Result active**: zero grid overflow, zero horizontal scroll, `.title-page__foot` version visible, and `>= 44×44px` touch targets on modal/action controls. *(Pinned in Task 4 & Task 5 tests.)*

---

### Task 1: Deferred Minors Polish Batch (Bounty XP Log, Hub Tier/Banners, Hub `Home`/`End` Nav, `resumeRun` Stat Sync)

**Files:**
- Modify: `src/game/meta.js:167-186, 334-337`
- Modify: `src/game/run.js:603-615`
- Modify: `src/pages/Hub.jsx:87-97, 143`
- Test: `tests/month1Minors.test.mjs` (create)

**Interfaces:**
- Consumes: `HUB_UPGRADES` (`src/game/data.js`), `grantXp(amount) -> number` (`src/game/meta.js:197-201`), `refreshPlayerStats()` (`src/game/items.js:1087-1100`).
- Produces:
  - `resolveBounty()` logs the actual Scholar-scaled XP returned by `grantXp(xp)`.
  - `getHubTier() -> { totalRank: number, tier: 0|1|2|3 }` using `Math.min(3, Math.floor(totalRank / 18))`.
  - `Hub.jsx` renders `Math.min(6, Math.floor(totalRank / 10))` banners and handles `Home` / `End` keys in `SkillShop.onTabKey`.
  - `resumeRun()` calls `this.refreshPlayerStats()` when `!migratedStats` right after `this.loadout` is restored.

- [ ] **Step 1: Write the failing unit test `tests/month1Minors.test.mjs`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { metaMethods } from '../src/game/meta.js';
import { runMethods } from '../src/game/run.js';

test('resolveBounty logs actual Scholar-scaled XP returned by grantXp', () => {
    const logs = [];
    const ctx = {
        level: 4,
        meta: { scholar: 6, stats: {} }, // +30% XP
        player: { x: 1, y: 1, xp: 0 },
        activeBounty: { id: 'no_potion', failed: false },
        hubRank: metaMethods.hubRank,
        grantXp: metaMethods.grantXp,
        dropGoldAt() {},
        bumpStat() {},
        checkLevelUp() {},
        logMessage(msg) { logs.push(msg); },
    };
    metaMethods.resolveBounty.call(ctx);
    // base xp = 15 + 4*3 = 27; with Scholar rank 6 (+30%) -> Math.round(27 * 1.3) = 35
    assert.equal(ctx.player.xp, 35);
    assert.match(logs[0], /\+35 XP\./);
});

test('getHubTier scales across 66 total Hub upgrade ranks (divisor 18)', () => {
    const at = total => {
        const meta = { vitality: Math.min(10, total), power: Math.min(10, Math.max(0, total - 10)),
            fortune: Math.min(10, Math.max(0, total - 20)), ironSkin: Math.min(10, Math.max(0, total - 30)),
            arcaneWell: Math.min(10, Math.max(0, total - 40)), scholar: Math.min(10, Math.max(0, total - 50)),
            awakening: Math.min(3, Math.max(0, total - 60)), provisioner: Math.min(3, Math.max(0, total - 63)) };
        return metaMethods.getHubTier.call({ meta });
    };
    assert.deepEqual(at(0), { totalRank: 0, tier: 0 });
    assert.deepEqual(at(17), { totalRank: 17, tier: 0 });
    assert.deepEqual(at(18), { totalRank: 18, tier: 1 });
    assert.deepEqual(at(36), { totalRank: 36, tier: 2 });
    assert.deepEqual(at(54), { totalRank: 54, tier: 3 });
    assert.deepEqual(at(66), { totalRank: 66, tier: 3 });
});

test('resumeRun calls refreshPlayerStats on v3 saves without healing damaged HP/MP', () => {
    let refreshed = 0;
    const saved = {
        v: 3, level: 2, biome: 'catacombs',
        map: [[1]], fog: [[2]], tileVariants: [[0]],
        player: { x: 0, y: 0, hp: 40, maxHp: 150, mp: 10, maxMp: 100, lvl: 2, classType: 'warrior', statuses: [], modifiers: [] },
        inventory: Array(12).fill(null), equipped: { weapon: null, armor: null, shield: null, accessory: null },
        loadout: { passive: 'battle_hardened', actives: ['shield_slam', 'battle_cry', 'whirlwind'], ultimate: 'titans_wrath', tiers: {} },
    };
    globalThis.localStorage = { getItem: () => JSON.stringify(saved), removeItem() {} };
    globalThis.requestAnimationFrame = () => 0;
    const ctx = {
        ui: { clearLog() {}, navigate() {} },
        textures: { currentBiome: 'catacombs', setBiome() {} },
        tileSize: 32,
        migrateLegacyPet() {},
        companions: () => [],
        refreshPlayerStats() {
            refreshed++;
            this.player.maxHp = 180; // simulates newly bought vitality rank
            this.player.hp = Math.min(this.player.maxHp, this.player.hp);
        },
        refreshSkillCooldowns() {},
        updateFOV() {}, emitHud() {}, drawMinimap() {}, logMessage() {},
    };
    const ok = runMethods.resumeRun.call(ctx);
    assert.equal(ok, true);
    assert.equal(refreshed, 1);
    assert.equal(ctx.player.maxHp, 180);
    assert.equal(ctx.player.hp, 40, 'must not free-heal damaged HP on Continue');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/month1Minors.test.mjs`  
Expected: FAIL on all 3 tests (bounty logs `+27 XP`, `getHubTier` hits tier 2 at 17, `resumeRun` has `refreshed === 0`).

- [ ] **Step 3: Implement the 4 minor fixes**

- In `src/game/meta.js:178-180`: store `const gainedXp = this.grantXp(xp);` and log `+${gainedXp} XP.` in `resolveBounty()`.
- In `src/game/meta.js:334-337`: update `getHubTier()` to return `{ totalRank, tier: Math.min(3, Math.floor(totalRank / 18)) }`.
- In `src/game/run.js:604-612`: immediately after `this.loadout = ...`, call `if (!migratedStats && this.refreshPlayerStats) this.refreshPlayerStats();`.
- In `src/pages/Hub.jsx:88-96`: extend `onTabKey(e)` to map `e.key === 'Home'` → `ALL_CLASSES[0]` and `e.key === 'End'` → `ALL_CLASSES[ALL_CLASSES.length - 1]` (calling `e.preventDefault()`, `setCls(next)`, `setPreviewId(null)`, and focusing `tabs.current[next]`).
- In `src/pages/Hub.jsx:143`: change banner count from `Math.floor(totalRank / 4)` to `Math.min(6, Math.floor(totalRank / 10))`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/month1Minors.test.mjs; npm test`  
Expected: PASS (0 failures, syntax check passes).

- [ ] **Step 5: Commit**

```powershell
git add src/game/meta.js src/game/run.js src/pages/Hub.jsx tests/month1Minors.test.mjs
git commit -m "fix(hub,run): log Scholar bounty XP, scale Hub tier/banners, add Home/End tabs, refresh stats on Continue"
```

---

### Task 2: Centralized Site Config (`siteConfig.js`) & Cookieless Analytics (`analytics.js`)

**Files:**
- Create: `src/game/siteConfig.js`
- Create: `src/game/analytics.js`
- Modify: `src/game/meta.js:128-135` (`analytics: true` default in `loadSettings`)
- Modify: `src/App.jsx:1-15, 65-73` (`trackPageView` on route change)
- Modify: `src/game/run.js:1-10, 126-142, 247-268, 297-319, 352-415` (`trackRunStart`, `trackRunEnd`, `trackDepthReached`)
- Test: `tests/siteConfig.test.mjs` (create)
- Test: `tests/analytics.test.mjs` (create)

**Interfaces:**
- Consumes: `settings.analytics` (`src/game/meta.js`).
- Produces (`src/game/siteConfig.js`):
  - `FAIR_PLAY_PITCH = 'Free. Fair. No energy. No ads. Works offline.'`
  - `SITE_CONFIG = { playUrl, apkUrl, repoUrl, support: { kofi, itch, githubSponsors }, community: { discord }, goatcounterSite }`
  - `normalizeHttpUrl(raw) -> string` (allows only `http:` / `https:`; rejects `javascript:`, relative paths, whitespace/empty → `''`)
  - `getEffectiveSiteConfig(baseCfg = SITE_CONFIG) -> object` (merges `window.__SITE_CONFIG_OVERRIDE__` ONLY when `import.meta.env?.DEV` is truthy)
  - `getSupportLinks(cfg = getEffectiveSiteConfig()) -> Array<{ id: string, label: string, desc: string, url: string }>`
  - `hasSupportLinks(cfg = getEffectiveSiteConfig()) -> boolean`
  - `getCommunityLinks(cfg = getEffectiveSiteConfig()) -> Array<{ id: string, label: string, url: string }>`
- Produces (`src/game/analytics.js`):
  - `depthBucket(depth, mode) -> string` (`B01-05`..`B21+` or `W01-05`..`W21+` for `endless`)
  - `isLocalHost(hostname) -> boolean`
  - `isValidGoatCounterSite(site) -> boolean` (`/^[a-z0-9][a-z0-9-]{0,62}$/i`)
  - `shouldSendAnalytics({ site, enabled, hostname, protocol, online, isNative }) -> boolean`
  - `buildGoatCounterUrl(site, { path, title, isEvent }) -> string`
  - `sendAnalyticsPing(payload, { settings, cfg, env, fetchImpl } = {}) -> boolean`
  - `trackPageView(routeName, settings, opts)`
  - `trackRunStart({ mode, classType }, settings, opts)`
  - `trackRunEnd({ mode, classType, outcome }, settings, opts)`
  - `trackDepthReached({ mode, depth }, settings, opts)`

- [ ] **Step 1: Write failing unit tests `tests/siteConfig.test.mjs` and `tests/analytics.test.mjs`**

`tests/siteConfig.test.mjs` asserts:
- `FAIR_PLAY_PITCH === 'Free. Fair. No energy. No ads. Works offline.'`.
- Default `SITE_CONFIG` has valid `playUrl`, `apkUrl` ending in `/releases/latest/download/archons-descent.apk`, `repoUrl`, blank `support` links (`hasSupportLinks(SITE_CONFIG) === false`), blank `community.discord`, and blank `goatcounterSite`.
- `normalizeHttpUrl` accepts `https://ko-fi.com/archon` (trimmed), rejects `''`, `'ko-fi.com'`, `'javascript:alert(1)'`, `'data:text/html,hi'`, `'ftp://x'`.
- `getSupportLinks` returns ordered `{ id, label, desc, url }` entries only for valid configured support URLs (`kofi`, `itch`, `githubSponsors`) and ignores invalid ones.
- `getCommunityLinks` returns `Discord` when valid `community.discord` is supplied and `[]` otherwise.

`tests/analytics.test.mjs` asserts:
- `depthBucket(1, 'normal') === 'B01-05'`, `depthBucket(5, 'normal') === 'B01-05'`, `depthBucket(6, 'normal') === 'B06-10'`, `depthBucket(14, 'daily') === 'B11-15'`, `depthBucket(20, 'normal') === 'B16-20'`, `depthBucket(25, 'normal') === 'B21+'`, `depthBucket(7, 'endless') === 'W06-10'`, `depthBucket(0, 'normal') === 'B01-05'`.
- `shouldSendAnalytics` returns `true` ONLY when `site: 'archons-descent'`, `enabled: true`, `hostname: 'jrabara101.github.io'`, `protocol: 'https:'`, `online: true`, `isNative: false`.
- `shouldSendAnalytics` returns `false` for each failure case individually: blank `site`, invalid slug (`'../evil'`, `'foo/bar'`, `'https://x'`), `enabled: false`, `hostname: 'localhost'`, `'127.0.0.1'`, `'::1'`, `''`, `protocol: 'file:'`, `online: false`, `isNative: true`.
- `buildGoatCounterUrl('archons-descent', { path: '/title', title: 'title', isEvent: false })` produces `https://archons-descent.goatcounter.com/count?p=%2Ftitle&t=title` (no `&e=true`).
- `buildGoatCounterUrl('archons-descent', { path: 'event/run-start/normal/warrior', title: 'Run start: normal (warrior)', isEvent: true })` includes `&e=true`.
- `sendAnalyticsPing` invokes injected `fetchImpl` with `{ method: 'GET', mode: 'no-cors', keepalive: true, credentials: 'omit' }`, swallows rejected promises silently, and makes 0 calls when opted out or on localhost.
- `trackPageView`, `trackRunStart`, `trackRunEnd`, and `trackDepthReached` construct the expected event paths (`/<route>`, `event/run-start/<mode>/<class>`, `event/run-end/<mode>/<class>/<outcome>`, `event/depth/<mode>/<bucket>`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/siteConfig.test.mjs tests/analytics.test.mjs`  
Expected: FAIL with module not found for `../src/game/siteConfig.js` and `../src/game/analytics.js`.

- [ ] **Step 3: Implement `src/game/siteConfig.js`, `src/game/analytics.js`, and wire hooks**

- Implement `src/game/siteConfig.js` (reading optional `import.meta?.env?.VITE_KOFI_URL`, `VITE_ITCH_URL`, `VITE_SPONSORS_URL`, `VITE_DISCORD_URL`, `VITE_GOATCOUNTER_SITE` safely when `import.meta.env` exists so Node tests run cleanly without Vite).
- Implement `src/game/analytics.js` with pure helpers and zero-throw `sendAnalyticsPing` + 4 event functions.
- In `src/game/meta.js:129`: add `analytics: true` to `loadSettings()` defaults.
- In `src/App.jsx`: track route views inside the `[route]` effect using a `lastTrackedRoute` ref so each distinct `route.name` calls `trackPageView(route.name, getEngine()?.settings)` once per route visit.
- In `src/game/run.js`:
  - Helper `currentRunMode()` returning `'trial' | 'endless' | 'bossrush' | 'daily' | 'normal'`.
  - In `launchRun()`: call `trackRunStart({ mode: this.currentRunMode(), classType: this.player.classType }, this.settings)`.
  - In `handleGameOver()`: call `trackRunEnd({ mode, classType: this.player.classType, outcome: 'death' }, this.settings)` and `trackDepthReached({ mode, depth: scoreDepth }, this.settings)`.
  - In `finishBossRush()`: call `trackRunEnd({ mode: 'bossrush', classType: this.player.classType, outcome: 'victory' }, this.settings)` and `trackDepthReached({ mode: 'bossrush', depth: this.bossRushOrder.length }, this.settings)`.
  - In `finishTrial()`: call `trackRunEnd({ mode: 'trial', classType: this.player.classType, outcome: 'victory' }, this.settings)` and `trackDepthReached({ mode: 'trial', depth: this.level }, this.settings)`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/siteConfig.test.mjs tests/analytics.test.mjs; npm test`  
Expected: PASS (0 failures, syntax check passes).

- [ ] **Step 5: Commit**

```powershell
git add src/game/siteConfig.js src/game/analytics.js src/game/meta.js src/App.jsx src/game/run.js tests/siteConfig.test.mjs tests/analytics.test.mjs
git commit -m "feat(analytics,config): add siteConfig and cookieless GoatCounter event beacon"
```

---

### Task 3: Wordle-Style Daily Challenge Share Code (`dailyShare.js`, `run.js`, `Modals.jsx`, `Modes.jsx`)

**Files:**
- Create: `src/game/dailyShare.js`
- Modify: `src/game/run.js:384-392, 417-423`
- Modify: `src/components/Modals.jsx:1-10, 427-458`
- Modify: `src/pages/Modes.jsx:1-28`
- Test: `tests/dailyShare.test.mjs` (create)

**Interfaces:**
- Consumes: `CLASS_INFO` (`src/game/data.js`), `SITE_CONFIG` (`src/game/siteConfig.js`).
- Produces (`src/game/dailyShare.js`):
  - `DAILY_EPOCH_UTC = Date.UTC(2026, 7, 13)` (`2026-08-13`)
  - `dailyNumber(dateKey) -> number` (UTC day diff from epoch + 1, minimum `1`, safe fallback `1` on malformed date)
  - `formatShareTime(ms) -> string` (`M:SS`, or `''` when `!Number.isFinite(ms) || ms <= 0`)
  - `formatDailyShare({ dateKey, classType, lvl, depth, timeMs, killer, url = SITE_CONFIG.playUrl }) -> string`
  - `copyShareText(text, { navigatorObj, documentObj } = {}) -> Promise<boolean>`
- Produces (`src/game/run.js`):
  - `meta.dailyBest`: `{ date, depth, ms, cls, lvl, killer }` (keeps strict `>` for `isNew`; backfills missing `cls`/`lvl`/`killer` on equal depth for legacy saves).
  - `Death` modal `daily` prop: `{ isNew, depth, run: { dateKey, classType, lvl, depth, timeMs, killer } }`.

- [ ] **Step 1: Write failing unit test `tests/dailyShare.test.mjs`**

Tests assert:
- `dailyNumber('2026-08-13') === 1`, `dailyNumber('2026-08-14') === 2`, `dailyNumber('2026-12-10') === 120`, `dailyNumber('2026-01-01') === 1`, `dailyNumber('bad') === 1`.
- `formatShareTime(760000) === '12:40'`, `formatShareTime(45000) === '0:45'`, `formatShareTime(0) === ''`, `formatShareTime(null) === ''`.
- `formatDailyShare({ dateKey: '2026-12-10', classType: 'mage', lvl: 12, depth: 14, timeMs: 760000, killer: 'Lich', url: 'https://jrabara101.github.io/Archon-Descent/' })` equals exact 3-line string:
  ```text
  Archon's Descent Daily #120 (2026-12-10)
  ⚔️ Mage Lv12 · B14 · 💀 Lich · 🕒 12:40
  https://jrabara101.github.io/Archon-Descent/
  ```
- Legacy `dailyBest` input `{ dateKey: '2026-12-10', classType: 'rogue', depth: 7, timeMs: 0 }` omits `Lv`, `💀`, and `🕒` cleanly with zero `undefined` tokens (`⚔️ Rogue · B07`).
- `copyShareText('hello', { navigatorObj: { clipboard: { writeText: async () => {} } } })` resolves `true`; falls back cleanly to `documentObj.execCommand('copy')` when clipboard API throws or is absent; returns `false` when neither is available.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/dailyShare.test.mjs`  
Expected: FAIL with module not found for `../src/game/dailyShare.js`.

- [ ] **Step 3: Implement `src/game/dailyShare.js` and wire into `run.js`, `Modals.jsx`, `Modes.jsx`**

- Implement `src/game/dailyShare.js` per the Interfaces block.
- In `src/game/run.js:385-391`:
  - Save `{ date: this.dailyKey, depth: this.level, ms: runMs, cls: this.player.classType, lvl: this.player.lvl, killer }` on `this.meta.dailyBest` when `isNew`, or backfill `{ cls, lvl, killer }` if `prev && this.level === prev.depth && !prev.killer`.
  - Set `daily = { isNew, depth: isNew ? this.level : prev.depth, run: { dateKey: this.dailyKey, classType: this.player.classType, lvl: this.player.lvl, depth: this.level, timeMs: runMs, killer } }`.
- In `src/components/Modals.jsx` (`Death`):
  - Add local `copied` state (clears after 2 s on unmount-safe timer).
  - When `daily && daily.run`, render `<button className="btn" data-copy-daily onClick={onCopyDaily}>` alongside `Save build card` showing `Share2` / `Check` icon and `Copied!` vs `Copy daily result` (toast `'Daily result copied to clipboard.'` or `'Could not access clipboard.'` on failure).
- In `src/pages/Modes.jsx`:
  - In `.mode-card--daily`, wrap the action buttons in a `.mode-card__actions` row: always show `Play {daily.key}`, and when `daily.best` exists, render `<button className="btn" data-copy-daily-best onClick={...}>` (`Copy today's best` / `Copied!`) using `formatDailyShare({ dateKey: daily.key, classType: daily.best.cls || daily.cls, lvl: daily.best.lvl, depth: daily.best.depth, timeMs: daily.best.ms, killer: daily.best.killer })`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/dailyShare.test.mjs; npm test`  
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add src/game/dailyShare.js src/game/run.js src/components/Modals.jsx src/pages/Modes.jsx tests/dailyShare.test.mjs
git commit -m "feat(daily): add Wordle-style Daily Challenge share code and copy buttons"
```

---

### Task 4: Fair-Play Pitch, Dismissible "Support the Archon" UI, Settings About & Privacy, and `index.html`

**Files:**
- Create: `src/components/SupportPrompt.jsx` (shared dismissible pill/bar + `SupportModal` for Title and Death)
- Modify: `src/pages/Title.jsx:1-131`
- Modify: `src/components/Modals.jsx:427-458`
- Modify: `src/pages/Settings.jsx:1-108`
- Modify: `src/styles/pages.css:50-130, 206-225, 350-370`
- Modify: `src/styles/components.css:39-85`
- Modify: `index.html:7`

**Interfaces:**
- Consumes: `FAIR_PLAY_PITCH`, `SITE_CONFIG`, `getEffectiveSiteConfig`, `getSupportLinks`, `hasSupportLinks`, `getCommunityLinks` (`src/game/siteConfig.js`), `GAME_VERSION` (`src/game/data.js`), `Modal` (`src/components/ui.jsx`), `settings.analytics` (`src/game/meta.js`).
- Produces (`src/components/SupportPrompt.jsx`):
  - `SUPPORT_DISMISSED_KEY = 'archonDescent_supportDismissed'`
  - `isSupportDismissed() -> boolean`
  - `dismissSupportPrompt() -> void`
  - Default export `SupportPrompt({ variant = 'title', onDismissed })`: renders `null` when `!hasSupportLinks()` or dismissed; when 1 link is configured renders an `<a>` (`target="_blank" rel="noopener noreferrer"`) + dismiss `×` button (`aria-label="Dismiss support prompt"`); when 2+ links are configured renders a button that opens `SupportModal` (with Escape handling and external platform links) + dismiss `×` button.

- [ ] **Step 1: Create `src/components/SupportPrompt.jsx`**

Implement `SUPPORT_DISMISSED_KEY`, `isSupportDismissed`, `dismissSupportPrompt`, `SupportModal`, and `SupportPrompt` per the Interfaces block (`data-support-prompt`, `data-support-dismiss`, `data-support-modal` attributes for reliable test selectors; `>= 44×44px` tap area on mobile/modals).

- [ ] **Step 2: Wire Fair-Play pitch & `SupportPrompt` into `Title.jsx` and `Modals.jsx`**

- In `src/pages/Title.jsx`:
  - Inside `<p className="title-page__tag">` (keeping the exact 4 direct grid children in `.title-page__inner` for short-landscape CSS!), append `<span className="title-page__pitch">{FAIR_PLAY_PITCH}</span>`.
  - Inside `.title-page__foot`, include `<SupportPrompt variant="title" />` alongside the existing footer links (preserving `What's new in v{GAME_VERSION}` intact).
- In `src/components/Modals.jsx` (`Death`):
  - Render `<SupportPrompt variant="death" />` at the bottom of the modal body (below `daily` / `bestDiff`, never altering primary action buttons).

- [ ] **Step 3: Add Settings → About & Privacy panel (`src/pages/Settings.jsx`) & update `index.html`**

- In `src/pages/Settings.jsx`: when `!inRun`, add an `<section className="panel" data-about-panel>` titled `About & privacy`:
  - Version & fair-play pitch (`Archon's Descent v${GAME_VERSION} — ${FAIR_PLAY_PITCH}`)
  - Concise privacy statement (zero cookies, zero profiles, anonymous GoatCounter counts for page visits / runs / depth brackets only on web, never sent offline or in the Android app)
  - `<Toggle id="set-analytics" label="Anonymous usage stats" hint="Counts page visits, runs and depth reached with zero cookies. Off automatically offline and in the Android app." checked={settings.analytics !== false} onChange={v => set({ analytics: v })} />`
  - Links row showing configured support links (`getSupportLinks()`), community links (`getCommunityLinks()`), and GitHub source link (`SITE_CONFIG.repoUrl`), all with `target="_blank" rel="noopener noreferrer"`.
- In `index.html:7`: update `<meta name="description">` to `"Archon's Descent: a dark retro roguelike across the Catacombs, Forges, Drowned Depths and Void. Free. Fair. No energy. No ads. Works offline."`.

- [ ] **Step 4: Style additions in `src/styles/pages.css` and `src/styles/components.css`**

- `.title-page__pitch` (block display inside `.title-page__tag`, subtle `--cyan` / muted accent, tight line-height in landscape).
- `.mode-card__actions` (flex wrap row with gap so `Play` + `Copy today's best` align cleanly without overflow).
- `.support-prompt`, `.support-prompt--death`, `.support-prompt__dismiss`, `.support-modal__links`, `.about-links` matching existing `tokens.css` colors, focus outlines, and `>= 44px` touch target sizing where appropriate.

- [ ] **Step 5: Run unit tests & build check**

Run: `npm test; npm run build`  
Expected: PASS (0 errors, clean Vite production bundle).

- [ ] **Step 6: Commit**

```powershell
git add src/components/SupportPrompt.jsx src/pages/Title.jsx src/components/Modals.jsx src/pages/Settings.jsx src/styles/pages.css src/styles/components.css index.html
git commit -m "feat(ui): add fair-play pitch, dismissible Support prompt, and Settings About & privacy"
```

---

### Task 5: End-to-End Playwright Verification Suite (`tests/month1Launch.mjs`)

**Files:**
- Create: `tests/month1Launch.mjs`
- Modify: `scripts/ci-smoke.mjs:10-20` (add `'tests/month1Launch.mjs'` to `SMOKE_SUITES`)

**Interfaces:**
- Consumes: `launchBrowser` (`tests/browser.mjs`), `window.game`, `window.__SITE_CONFIG_OVERRIDE__` (dev-only).
- Produces: standalone runnable Playwright suite `node tests/month1Launch.mjs [url]` passing with exit code 0.

- [ ] **Step 1: Write Playwright E2E test `tests/month1Launch.mjs`**

Verify against live Vite dev server (0 console errors, 0 page errors, 0 GoatCounter network requests on localhost):
1. **Default production-like config:** Title shows `Free. Fair. No energy. No ads. Works offline.`, `.title-page__foot` contains `What's new in v`, and `[data-support-prompt]` is **absent** (0 elements).
2. **Support prompt (dev override with 1 link & 2 links + dismissal):**
   - Inject `window.__SITE_CONFIG_OVERRIDE__ = { support: { kofi: 'https://ko-fi.com/example', itch: 'https://example.itch.io/archon' } }`, reload Title → `[data-support-prompt]` appears; clicking opens `[data-support-modal]` listing Ko-fi and itch.io (`target="_blank"`, `rel` includes `noopener`); Escape closes modal; clicking `[data-support-dismiss]` hides prompt and persists across reload (`localStorage['archonDescent_supportDismissed'] === '1'`).
   - Clear dismissal, set single link (`{ support: { kofi: 'https://ko-fi.com/example', itch: '' } }`), reload Title → `[data-support-prompt]` renders direct `<a>` link to Ko-fi.
3. **Settings About & Privacy:** Navigate `#/settings` → `[data-about-panel]` displays fair-play pitch and `#set-analytics` toggle defaults checked; toggling off persists `settings.analytics === false` in `archonDescent_settings` across reload.
4. **Daily Challenge share (Death modal + Modes card + legacy `dailyBest`):**
   - Start Daily Challenge, advance/die on Floor 3 to a killer → Death modal shows `[data-copy-daily]`; intercept clipboard text and assert format matches `Archon's Descent Daily #\d+ \(\d{4}-\d{2}-\d{2}\)` + class/level/B03/killer + `https://jrabara101.github.io/Archon-Descent/`, and button flips to `Copied!`.
   - Navigate `#/modes` → `[data-copy-daily-best]` appears and copies matching text.
   - Inject legacy `dailyBest: { date: today, depth: 5, ms: 0 }` (no `cls`/`lvl`/`killer`), reload `#/modes`, click `[data-copy-daily-best]` → copied text contains `B05` and zero `undefined`.
5. **Deferred minors in live engine/DOM:**
   - Start run with Scholar rank 6, resolve a bounty → combat log includes Scholar-scaled `+XP`.
   - Save a damaged v3 run, upgrade Hub `vitality`, click **Continue** → `player.maxHp` increases while `player.hp` stays at the saved damaged value (no free heal).
   - Visit `#/hub`: focus Warrior tab, press `End` → Ranger tab selected & focused; press `Home` → Warrior tab selected & focused; verify Hub tier/banners reflect new divisors (rank 17 → `hub-tier-0`, rank 18 → `hub-tier-1`).
6. **Responsive layouts (`1280×800`, `360×740`, `800×360`):**
   - With Support prompt active on Title, assert zero horizontal overflow (`scrollWidth <= innerWidth`), `.menu` and `.title-page__foot` stay within viewport on `800×360` landscape, and modal/copy buttons meet `>= 44px` height on mobile.

- [ ] **Step 2: Register `tests/month1Launch.mjs` in `scripts/ci-smoke.mjs` and run it**

Run: `node scripts/ci-smoke.mjs tests/month1Launch.mjs`  
Expected: PASS (0 failures, 0 console/page errors).

- [ ] **Step 3: Commit**

```powershell
git add tests/month1Launch.mjs scripts/ci-smoke.mjs
git commit -m "test(month1): add Playwright E2E suite for Month 1 launch features"
```

---

### Task 6: Version Bump (`v2.4.1`, `versionCode 8`), Fresh Screenshots, Portfolio `README.md`, Android APK Workflow & Full Verification

**Files:**
- Create: `README.md`
- Create: `docs/screenshots/title.png`, `docs/screenshots/combat-hud.png`, `docs/screenshots/floor-zoom.png`, `docs/screenshots/archon-hub.png`
- Modify: `.github/workflows/android.yml:65-78`
- Modify: `package.json:3` (`"version": "2.4.1"`)
- Modify: `package-lock.json:3, 9` (`"version": "2.4.1"`)
- Modify: `src/game/data.js:5-15` (`GAME_VERSION = '2.4.1'`, updated `CHANGELOG_ENTRIES`)
- Modify: `android/app/build.gradle:10-11` (`versionCode 8`, `versionName "2.4.1"`)
- Modify: `CHANGELOG.md:5-10` (add `## [2.4.1] - 2026-12-10` covering HUD/floor zoom `9f967b6` + Month 1 launch foundations)
- Modify: `tests/version.test.mjs:1-36` (update assertions to `2.4.1` / `versionCode 8` and add `.github/workflows/android.yml` check for `archons-descent.apk`)
- Sync: `dist/` & `android/app/src/main/assets/public/` via `npm run cap:sync`

**Interfaces:**
- Consumes: `SITE_CONFIG` URLs.
- Produces: 4 visually verified `v2.4.1` PNG screenshots in `docs/screenshots/`, complete portfolio `README.md`, dual-asset Android release workflow (`archons-descent.apk` + `archons-descent-v<ver>-debug.apk` + `.sha256` files), synced `v2.4.1` (`versionCode 8`) release artifacts.

- [ ] **Step 1: Update `tests/version.test.mjs` first (TDD RED)**

Update version assertions to `2.4.1` and `versionCode 8`, and add a test asserting `.github/workflows/android.yml` stages both `archons-descent-v${PKG_VERSION}-debug.apk` and `archons-descent.apk` (with `.sha256` checksums).

- [ ] **Step 2: Run `node --test tests/version.test.mjs` to verify RED**

Run: `node --test tests/version.test.mjs`  
Expected: FAIL (still at `2.4.0`, `versionCode 7`, `android.yml` missing `archons-descent.apk`).

- [ ] **Step 3: Update `.github/workflows/android.yml`, version files, and `CHANGELOG.md`**

- In `.github/workflows/android.yml:65-77`:
  ```yaml
      - name: Stage versioned & canonical APKs with SHA-256 checksums
        run: |
          PKG_VERSION=$(node -p "require('./package.json').version")
          APK_SRC="android/app/build/outputs/apk/debug/app-debug.apk"
          if [ ! -f "$APK_SRC" ]; then
            echo "Expected APK missing: $APK_SRC" >&2
            exit 1
          fi
          mkdir -p release-artifacts
          APK_VERSIONED="archons-descent-v${PKG_VERSION}-debug.apk"
          APK_CANONICAL="archons-descent.apk"
          cp "$APK_SRC" "release-artifacts/${APK_VERSIONED}"
          cp "$APK_SRC" "release-artifacts/${APK_CANONICAL}"
          (cd release-artifacts && sha256sum "${APK_VERSIONED}" > "${APK_VERSIONED}.sha256" && sha256sum "${APK_CANONICAL}" > "${APK_CANONICAL}.sha256")
          ls -lh release-artifacts
  ```
- Bump `package.json`, `package-lock.json` (root and `packages['']`), `src/game/data.js` (`GAME_VERSION = '2.4.1'` + refresh `CHANGELOG_ENTRIES` keeping 5–8 bullets with all required keywords + HUD zoom & Daily Share mention), `android/app/build.gradle` (`versionCode 8`, `versionName "2.4.1"`), and `CHANGELOG.md` (`## [2.4.1] - 2026-12-10` covering transparent vitals HUD, whole-floor dungeon zoom, Daily share code, cookieless analytics + opt-out, dismissible Support hooks, Hub/bounty/Continue polish, `README.md`, and canonical `archons-descent.apk` CI asset).

- [ ] **Step 4: Capture 4 fresh `v2.4.1` screenshots into `docs/screenshots/`, visually inspect them, and write `README.md`**

- Capture 4 `1280×800` screenshots against an isolated Vite server showing the real `v2.4.1` UI: `docs/screenshots/title.png` (Title with fair-play pitch & `v2.4.1`), `docs/screenshots/combat-hud.png` (Catacombs combat with transparent vitals HUD & Spirit Wolf), `docs/screenshots/floor-zoom.png` (whole-floor dungeon zoom), and `docs/screenshots/archon-hub.png` (Archon Hub). Inspect all 4 PNGs directly with `read_file` to verify framing and zero visual glitches.
- Create root `README.md` with title, fair-play pitch, live Play in Browser & Android APK (`archons-descent.apk`) links, `docs/screenshots/*.png` gallery, feature overview, tech stack, local dev/test/build/Android commands, configuration note for `src/game/siteConfig.js`, and ISC license.

- [ ] **Step 5: Run full verification suite & Capacitor Android sync**

Run:
- `npm test`
- `npm run test:smoke`
- `node scripts/ci-smoke.mjs tests/hudAndZoom.mjs tests/landscapeLayout.mjs tests/companionHud.mjs`
- `npm run cap:sync`
- `npm run verify:dist`
Expected: ALL commands exit 0 with 0 failures, 0 console/page errors, and `verify:dist` confirming `Deployed version matches v2.4.1`.

- [ ] **Step 6: Commit**

```powershell
git add README.md docs/screenshots/ .github/workflows/android.yml package.json package-lock.json src/game/data.js android/app/build.gradle CHANGELOG.md tests/version.test.mjs
git commit -m "chore(release): v2.4.1 (versionCode 8), README, screenshots, and canonical archons-descent.apk workflow"
```
