# Month 1 Launch Foundations (`v2.4.1`) — Design Specification

**Date:** 2026-12-10  
**Scope:** Medium project (Month 1 engineering deliverables from `docs/superpowers/specs/2026-12-05-business-roadmap-design.md` & `docs/Archons-Descent-12-Month-Plan.pdf`)  
**Status:** Ready for owner approval (builder-checked)  
**Selected Approach:** Approach 1 — Pure Helper Modules (`siteConfig.js`, `analytics.js`, `dailyShare.js`) + Zero-Script Beacon + Thin UI Wiring

---

## 1. Intent & Why

Turn Archon's Descent (`v2.4.0` + local HUD/zoom commit `9f967b6`) into a publicly pitchable, measurable, shareable release for **Month 1 ("Ship & open the tip jar")** of the 12-Month Business Plan:
- Close the last deferred polish items from the Progression & Hub overhaul so the public launch build feels tight.
- Put the game's core differentiator (**"Free. Fair. No energy. No ads. Works offline."**) front and center alongside unobtrusive, dismissible tip-jar hooks that activate as soon as external accounts (Ko-fi, itch.io, GitHub Sponsors, Discord) are configured.
- Measure real player engagement (page views, runs started/finished, depth reached) with zero cookies, zero external scripts, and an explicit opt-out switch — producing the public numbers needed for devlogs, grant/publisher pitches, and portfolio proof.
- Give Daily Challenge players a one-tap Wordle-style text share code so anyone can post results on Discord, Reddit, or X with zero backend.
- Add a portfolio-grade `README.md` with fresh `v2.4.1` screenshots and prepare the synced `v2.4.1` (`versionCode 8`) web + Android release bundle.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Centralized site & monetization config (`src/game/siteConfig.js`):** Single source of truth for the fair-play pitch line, canonical live web URL, latest APK URL, optional support/community URLs (`kofi`, `itch`, `githubSponsors`, `discord`), and optional `goatcounterSite` (supporting both direct edits and optional `VITE_*` build-time env overrides).
- **Dismissible "Support the Archon" UI + Fair-Play Pitch:**
  - Fair-play tagline visible on Title and Settings → About & Privacy.
  - Dismissible "Support the Archon" button on Title and Game Over (`Death`) screens that stays cleanly hidden while no support URLs are configured and never blocks play when configured.
- **Cookieless Analytics (`src/game/analytics.js`) + Privacy Opt-Out:**
  - Zero-cookie, zero-script-tag GoatCounter `/count` beacon tracking 4 anonymous counters: `page_view`, `run_start`, `run_end`, and `depth_reached`.
  - Settings → **About & Privacy** panel with a clear privacy note and an **Anonymous usage stats** toggle (`settings.analytics`, default `true`).
  - Hard-disabled whenever unconfigured, opted out, offline, running on `localhost`/`127.0.0.1`/`::1`, or running inside the native Capacitor Android app.
- **Wordle-Style Daily Challenge Share Code (`src/game/dailyShare.js`):**
  - Pure formatter generating a spoiler-free 3-line summary (edition number + date, class/level/depth/killer/time, live play URL).
  - Persist `cls`, `lvl`, and `killer` on `meta.dailyBest` (backward-compatible with existing `{ date, depth, ms }` saves) and pass full `dailyRun` data to the `Death` modal so both the current Daily run and today's Daily best (on Modes) can be copied in one tap.
- **Deferred Minors Fix Batch:**
  - `resolveBounty()` logs actual Scholar-scaled XP returned by `grantXp(xp)`.
  - `getHubTier()` and Archon Hub banners scale cleanly across all 66 total Hub upgrade ranks (`tier = Math.min(3, Math.floor(totalRank / 18))`, `banners = Math.min(6, Math.floor(totalRank / 10))`).
  - Hub Skill Shop class tabs support `Home` and `End` keys per WAI-ARIA Tabs pattern.
  - `resumeRun()` refreshes derived player stats on v3 saves so Hub stat upgrades bought between sessions apply when continuing a run (clamping current HP/MP cleanly without healing).
- **Portfolio `README.md` + `v2.4.1` Release Prep:**
  - Create root `README.md` with fresh `v2.4.1` screenshots (Title, live combat with transparent HUD/companions, full-floor zoom, Archon Hub Menagerie), feature highlights, fair-play positioning, tech stack, live web + APK links, and dev/build/test commands.
  - Update `index.html` `<meta name="description">` to reflect all 4 biomes and the fair-play pitch.
  - Bump version to `2.4.1` (`versionCode 8`) across all 5 version-locked files, update `.github/workflows/android.yml` to also publish `archons-descent.apk` (plus `.sha256`) alongside the versioned debug APK so printed QR codes and direct download links resolve on every `v*` release, and sync Android assets (`npm run cap:sync`).

### Non-Goals
- Creating external accounts (Ko-fi, itch.io, GitHub Sponsors, GoatCounter, Discord, IndieDB) — owner handles those outside the repo and later pastes URLs/site ID into `src/game/siteConfig.js`.
- Pushing to `origin/main` or creating a GitHub Release tag without explicit owner confirmation.
- Supporter Pack cosmetics / offline unlock codes (Month 2–3), Game-Feel pass (Months 2–3), Shareable GIF/video replays (Month 3), or Nemesis system (Month 4).
- Adding any backend server, user accounts, cookies, local analytics IDs, or tracking of run seeds / custom companion nicknames.

### Anti-Goals (Failure Even If It Works)
- **Broken or dead links in production:** Showing a "Support the Archon" button that leads nowhere or displays placeholder URLs when `siteConfig.js` URLs are blank.
- **Console / CI errors from analytics:** Emitting `console.error`, `pageerror`, or failed network requests during `npm run test:smoke`, `npm run verify:dist`, `npm run verify:live`, local dev, or offline Android APK sessions.
- **Nagging or blocking monetization:** Popups, countdowns, or support buttons that block "Begin the descent" / "Descend again" or reappear after dismissal.
- **Breaking existing contracts:** Breaking `tests/version.test.mjs`, `verify-live.mjs`'s `.title-page__foot` version check, `>= 44×44px` mobile touch targets, or existing Playwright smoke suites.

---

## 3. Constraints

- **Static hosting + offline APK:** GitHub Pages serves the production bundle at `/Archon-Descent/` (`vite.config.js` uses `base: './'`); Android APK runs offline inside Capacitor WebView (`android/`).
- **Zero-error verification gate:** `scripts/verify-live.mjs` fails on any `pageerror`, `console.error`, or same-origin `>= 400` response, and checks `.title-page__foot` for `v<package.json version>`.
- **Version parity contract (`tests/version.test.mjs`):** `package.json`, `package-lock.json` (root + `packages['']`), `src/game/data.js` (`GAME_VERSION`), `android/app/build.gradle` (`versionName` + `versionCode`), and `CHANGELOG.md` must all agree (`2.4.1`, `versionCode 8`), and `CHANGELOG_ENTRIES` must stay 5–8 entries containing all required feature keywords.
- **Accessibility & mobile layout:** WAI-ARIA tabs (`ArrowLeft`/`ArrowRight`/`Home`/`End`), keyboard Escape dismissal on modals, `>= 44×44px` touch targets under mobile viewports (`360×740`, `800×360`), zero horizontal overflow.
- **Save compatibility:** Existing `archonDescent_meta`, `archonDescent_settings`, and `archonDescent_autosave` saves must load cleanly without losing progress.

---

## 4. Approaches Considered & Selection

| Approach | Summary | Trade-offs | Verdict |
|---|---|---|---|
| **1. Pure Helper Modules + Zero-Script Beacon** | Three small pure ES modules (`siteConfig.js`, `analytics.js`, `dailyShare.js`), GoatCounter `/count` beacon via `fetch(..., { mode: 'no-cors', keepalive: true, credentials: 'omit' })`, thin React/engine wiring, single `v2.4.1` release. | Adds 3 small files (~40–80 lines each), but keeps every rule Node unit-testable, eliminates external `<script>` errors in CI/offline APKs, and makes activating Ko-fi/itch/GoatCounter a 1-file edit later. | **Picked by owner** |
| **2. Official GoatCounter `<script>` Embed + Inline Helpers** | Inject GoatCounter's external `count.js` script tag and put share/link helpers inline in `data.js` and `Modals.jsx`. | Fewer files and automatic referrer/screen stats, but external script injection risks ad-blocker/offline console errors in `verify-live.mjs` / Android WebViews and couples UI formatting to `data.js`. | Rejected |
| **3. Split into Two Releases** | Ship deferred minors, Daily Share, and `README.md` now; build Support UI and analytics in a second release after accounts exist. | Zero dormant config strings today, but forces a redundant second build/test/APK release cycle next week. | Rejected |

---

## 5. Detailed Design

### 5.1 Centralized Site Config (`src/game/siteConfig.js`)

Exports:
- `FAIR_PLAY_PITCH = 'Free. Fair. No energy. No ads. Works offline.'`
- `SITE_CONFIG` (with optional Vite build-time env overrides `import.meta?.env?.VITE_*` so CI or local builds can also inject values without touching source):
  - `playUrl`: `'https://jrabara101.github.io/Archon-Descent/'`
  - `apkUrl`: `'https://github.com/Jrabara101/Archon-Descent/releases/latest/download/archons-descent.apk'`
  - `repoUrl`: `'https://github.com/Jrabara101/Archon-Descent'`
  - `support`: `{ kofi: '', itch: '', githubSponsors: '' }` *(blank by default — filled in once accounts exist)*
  - `community`: `{ discord: '' }` *(blank by default)*
  - `goatcounterSite`: `''` *(blank by default — e.g. `'archons-descent'` once created)*
- Pure helpers (accepting an optional `cfg = SITE_CONFIG` parameter for unit tests and Playwright overrides):
  - `normalizeHttpUrl(raw)` — returns trimmed `https://` or `http://` URL string, or `''` if blank/invalid (prevents `javascript:` or broken relative URLs).
  - `getSupportLinks(cfg = SITE_CONFIG)` — returns array of `{ id, label, desc, url }` for every configured non-empty support URL (`Ko-fi`, `itch.io`, `GitHub Sponsors`).
  - `hasSupportLinks(cfg = SITE_CONFIG)` — returns `getSupportLinks(cfg).length > 0`.
  - `getCommunityLinks(cfg = SITE_CONFIG)` — returns array of configured community links (e.g., `Discord`).

*[Our call]* Allowing a dev/test runtime override hook (e.g. `setSiteConfigOverride(patch)` or reading `cfg` argument in helpers, with `window.__SITE_CONFIG_OVERRIDE__` read only when `import.meta.env.DEV`) lets Playwright E2E tests verify the live Support button, multi-link Support modal, and dismissal flow deterministically while keeping default production config clean (`support` URLs blank).

### 5.2 Dismissible "Support the Archon" UI & Fair-Play Pitch

- **Persistence:** Dismissing the Support prompt sets `localStorage['archonDescent_supportDismissed'] = '1'` (guarded with `try/catch`).
- **Title screen (`src/pages/Title.jsx`):**
  - Show a concise fair-play line right under the existing `.title-page__tag`: `Free. Fair. No energy. No ads. Works offline.` (subtle muted accent styling so it adds identity without pushing the menu below the fold on mobile).
  - When `hasSupportLinks()` is true AND not dismissed, render a compact, non-blocking **"Support the Archon"** pill inside `.title-page__foot` (or right above `.title-page__foot`) paired with a small `×` dismiss button (`aria-label="Dismiss support prompt"`).
  - Clicking **"Support the Archon"**:
    - If exactly 1 support link is configured → opens it directly in a new tab (`target="_blank" rel="noopener noreferrer"`).
    - If 2+ links are configured → opens a lightweight `SupportModal` showing the fair-play promise and one button per configured platform (`Ko-fi`, `itch.io`, `GitHub Sponsors`), dismissible via `Close` or `Escape`.
  - Preserve `What's new in v{GAME_VERSION}` inside `.title-page__foot` unchanged so `verify-live.mjs` keeps passing.
- **Game Over modal (`Death` in `src/components/Modals.jsx`):**
  - When `hasSupportLinks()` is true AND not dismissed, render a compact secondary support row inside the modal body below the stats/daily summary (never replacing or reordering the primary `Descend again` / `Save build card` / `Title` actions), with the same link/modal behavior and inline `Dismiss` (`×`) button.
- **Settings → About & Privacy (`src/pages/Settings.jsx`):**
  - Always visible (when `!inRun` or compact in-run — *[our call]* show when `!inRun`, matching the `Save data` panel so pause-menu Settings stays uncluttered).
  - Shows:
    - Game version (`Archon's Descent v{GAME_VERSION}`) + `FAIR_PLAY_PITCH`
    - Privacy statement: *"Zero cookies, zero tracking profiles, zero ads. When enabled on the web, the game sends only anonymous counters (page visits, runs started/ended, and depth brackets) to GoatCounter. Never sent offline or in the Android app."*
    - **Anonymous usage stats** toggle (`role="switch"`, bound to `settings.analytics !== false`).
    - Any configured support/community links (plus GitHub repo link) so players who dismissed the Title/Game Over prompt can still reach them anytime.

### 5.3 Cookieless Analytics (`src/game/analytics.js`)

- **Settings default (`src/game/meta.js`):** Add `analytics: true` to `loadSettings()` defaults (preserving opt-out across saves & Save Export/Import).
- **Pure helpers:**
  - `depthBucket(depth, mode)`:
    - For `endless`: `W01-05`, `W06-10`, `W11-15`, `W16-20`, `W21+`
    - For all other modes: `B01-05`, `B06-10`, `B11-15`, `B16-20`, `B21+`
  - `isLocalHost(hostname)`: returns `true` for `''`, `'localhost'`, `'127.0.0.1'`, `'::1'`, `'[::1]'`, or `*.local`.
  - `shouldSendAnalytics({ site, enabled, hostname, protocol, online, isNative })`: returns `true` ONLY when `site` is a valid non-empty slug (`^[a-z0-9-]+$` case-insensitive), `enabled !== false`, `!isLocalHost(hostname)`, `protocol === 'http:' || protocol === 'https:'`, `online !== false`, and `!isNative`.
  - `buildGoatCounterUrl(site, { path, title, isEvent })`: returns `https://${site}.goatcounter.com/count?p=${encodeURIComponent(path)}&t=${encodeURIComponent(title)}${isEvent ? '&e=true' : ''}`.
- **Transport:** `sendBeaconPing(url, fetchImpl)`: calls `fetchImpl(url, { method: 'GET', mode: 'no-cors', keepalive: true, credentials: 'omit' }).catch(() => {})`. Never throws, never awaits UI, never attaches cookies, never logs to console.
- **Event hooks (4 counters only):**
  1. `trackPageView(routeName, settings)` — called from `App.jsx` when `route.name` changes (deduplicated against the previous route name; sends path `/${routeName}`).
  2. `trackRunStart({ mode, classType }, settings)` — called from `launchRun()` in `src/game/run.js` (`event/run-start/${mode}/${classType}`).
  3. `trackRunEnd({ mode, classType, outcome }, settings)` — called from `handleGameOver()` (`outcome = 'death'`), `BossRushVictory` clear (`outcome = 'victory'`), and `TrialVictory` clear (`outcome = 'victory'`).
  4. `trackDepthReached({ mode, depth }, settings)` — called alongside `trackRunEnd` (`event/depth/${mode}/${depthBucket(depth, mode)}`).

*[Our call]* Deduplicating `trackRunEnd`/`trackDepthReached` via `handleGameOver`'s existing `this.gameOverHandled` guard (and firing once on Boss Rush clear / Trial clear) prevents double-counting if a modal re-renders.

### 5.4 Wordle-Style Daily Challenge Share Code (`src/game/dailyShare.js`)

- **Daily edition number:** `DAILY_EPOCH_UTC = Date.UTC(2026, 7, 13)` (2026-08-13, when Daily Challenge shipped). `dailyNumber(dateKey)` parses `YYYY-MM-DD` strictly as UTC midnight (`Date.UTC(y, m - 1, d)`) and returns `Math.max(1, Math.floor((dayUtc - DAILY_EPOCH_UTC) / 86400000) + 1)` so all players worldwide see the exact same `#N` for a given `dateKey`.
- **Duration formatter:** `formatShareTime(ms)` → `M:SS` (e.g., `12:40`, `0:45`; returns `''` if `!Number.isFinite(ms) || ms <= 0`).
- **Share text formatter (`formatDailyShare({ dateKey, classType, lvl, depth, timeMs, killer, url })`):**
  ```text
  Archon's Descent Daily #120 (2026-12-10)
  ⚔️ Mage Lv12 · B14 · 💀 Lich · 🕒 12:40
  https://jrabara101.github.io/Archon-Descent/
  ```
  - Class name resolved via `CLASS_INFO[classType]?.name` (fallback to capitalized `classType`).
  - Depth formatted as `B01`..`B99` (`depthCode`).
  - Graceful omission for older pre-v2.4.1 `dailyBest` saves that lack `lvl`, `killer`, or `ms` (never prints `undefined`, `Lvundefined`, or `💀 undefined`).
  - Defaults `url` to `SITE_CONFIG.playUrl`.
- **Clipboard helper (`copyShareText(text)`):**
  - Tries `navigator.clipboard.writeText(text)` first; if unavailable or rejected, falls back to a temporary off-screen `<textarea>` + `document.execCommand('copy')`; returns `Promise<boolean>`.
- **Data capture (`src/game/run.js`):**
  - In `handleGameOver()` when `this.dailyMode && this.dailyKey`:
    - Save `this.meta.dailyBest = { date: this.dailyKey, depth: this.level, ms: runMs, cls: this.player.classType, lvl: this.player.lvl, killer }` whenever `isNew` (or if tied on depth with faster `ms` — *[our call]* keep existing strict `>` for `isNew` so existing daily best behavior is untouched, and backfill missing `cls`/`killer`/`lvl` if tied on an older save).
    - Include `run: { dateKey: this.dailyKey, classType: this.player.classType, lvl: this.player.lvl, depth: this.level, timeMs: runMs, killer }` on the `daily` object passed to `Death` modal props so clicking **Copy daily result** on Game Over shares the run you just finished (even if it wasn't a new PB).
- **UI wiring:**
  - `Death` modal (`src/components/Modals.jsx`): when `daily && daily.run`, render a **"Copy daily result"** button alongside `Save build card` (changes to **"Copied!"** with a check icon for 2 s and shows a toast if clipboard access fails).
  - `Modes` page (`src/pages/Modes.jsx`): on the Daily Challenge card, when `daily.best` exists, render a secondary **"Copy today's best"** button next to `Play {daily.key}` using `{ dateKey: daily.key, classType: daily.best.cls || daily.cls, lvl: daily.best.lvl, depth: daily.best.depth, timeMs: daily.best.ms, killer: daily.best.killer }`.

### 5.5 Deferred Minors Fix Batch

1. **Bounty XP log (`src/game/meta.js:174-181`):**
   ```js
   const gainedXp = this.grantXp(xp);
   this.bumpStat('bountiesCompleted', 1);
   this.logMessage(`Bounty complete: ${def.name}! +${gold} gold, +${gainedXp} XP.`, 'log-loot');
   ```
2. **Archon Hub tier & banners scaling (`src/game/meta.js:334-337`, `src/pages/Hub.jsx:143`):**
   - `HUB_UPGRADES` now totals 66 ranks (`6 × 10 + 2 × 3`), up from 30.
   - Change `getHubTier()` to `tier: Math.min(3, Math.floor(totalRank / 18))` (Tier 1 at 18, Tier 2 at 36, Tier 3 at 54 — ~82% of max, matching the original 24/30 ratio).
   - Change Hub banners in `Hub.jsx` from `Math.floor(totalRank / 4)` to `Math.min(6, Math.floor(totalRank / 10))` (scales up to 6 banners at rank 60).
3. **Hub Skill Shop WAI-ARIA `Home` / `End` keys (`src/pages/Hub.jsx:88-96`):**
   - Handle `e.key === 'Home'` → jump to `ALL_CLASSES[0]` and `e.key === 'End'` → jump to `ALL_CLASSES[ALL_CLASSES.length - 1]`, calling `e.preventDefault()`, updating `cls`, clearing `previewId`, and focusing the target tab button.
4. **Continue / `resumeRun()` derived stat sync (`src/game/run.js:604-612`):**
   - Call `if (!migratedStats) this.refreshPlayerStats();` right after `this.loadout` is restored so Hub upgrades (`vitality`, `power`, `ironSkin`, `arcaneWell`) bought while a run is autosaved take effect when clicking **Continue**. Current `hp`/`mp` stay clamped to `[0, maxHp]`/`[0, maxMp]` without free healing.

### 5.6 Portfolio `README.md`, Metadata & Release Prep (`v2.4.1`, `versionCode 8`)

- **Fresh `v2.4.1` screenshots:** Capture 4 clean, current Playwright PNG screenshots into `docs/screenshots/` (`title.png`, `combat-hud.png`, `floor-zoom.png`, `archon-hub.png`) during verification so `README.md` shows the real React + v2.4.1 UI (not July 2026 v1 art).
- **Root `README.md`:**
  - Title, one-line hook + fair-play tagline (`Free. Fair. No energy. No ads. Works offline.`), live Play in Browser (GitHub Pages) + Download Android APK (`releases/latest/download/archons-descent.apk`) links.
  - Screenshot gallery (`docs/screenshots/*.png`).
  - Feature highlights (6 classes & 5-slot skill loadouts, 4 biomes + guardians, 9 evolving companions + 90 gear items, 30 Class Arsenals, Arcane Anvil + 4 Element Reactions, Merchant Camp v2 + Black Market, Transparent HUD + Whole-Floor Zoom, Daily Challenge + Share Code, Modes & Accessibility).
  - Tech stack (`React 18`, `Vite 6`, HTML5 Canvas + SVG FX, `Capacitor 8` Android, Node test runner + Playwright CI/CD) and quickstart commands (`npm install`, `npm run dev`, `npm test`, `npm run test:smoke`, `npm run build`, `npm run cap:sync`).
  - Notes on where to configure support/analytics links (`src/game/siteConfig.js`).
- **`index.html`:** Update `<meta name="description">` to cover all 4 biomes (*Catacombs, Forges, Drowned Depths, Void*) and the fair-play pitch.
- **Version bump (`2.4.1`, `versionCode 8`):**
  - Update `package.json`, `package-lock.json`, `src/game/data.js` (`GAME_VERSION = '2.4.1'` + refresh `CHANGELOG_ENTRIES` within 5–8 items preserving all required keywords), `android/app/build.gradle` (`versionCode 8`, `versionName "2.4.1"`), `CHANGELOG.md` (`## [2.4.1] - 2026-12-10` documenting both HUD/zoom `9f967b6` and Month 1 items), and `tests/version.test.mjs`.
- **Android Release Workflow (`.github/workflows/android.yml` — owner decision: Option 1):** In the `Stage versioned APK & SHA-256 checksum` step, stage `archons-descent.apk` (plus `archons-descent.apk.sha256`) **alongside** `archons-descent-v${PKG_VERSION}-debug.apk` (plus its `.sha256`) so `https://github.com/Jrabara101/Archon-Descent/releases/latest/download/archons-descent.apk` (used by printed business-card QR codes, `SITE_CONFIG.apkUrl`, and `README.md`) always resolves without 404 on every `v*` tag.
- **Android sync & verification:** Run `npm test`, new Playwright E2E suite (`tests/month1Launch.mjs`), full `npm run test:smoke`, `npm run cap:sync`, and `npm run verify:dist`. Do **not** auto-push or tag `origin/main` until owner gives the green light.

---

## 6. Calls Made by Assistant (Owner May Override)

1. **Daily edition epoch:** `2026-08-13` UTC (Daily Challenge launch date), making `2026-12-10` = Daily `#120`.
2. **Hub tier & banner thresholds:** `Math.floor(totalRank / 18)` (max Tier 3 at rank 54/66) and `Math.floor(totalRank / 10)` (max 6 banners at rank 60/66).
3. **About & Privacy placement:** Shown in full Settings (outside active run, beside Save data) so the mid-run Pause Settings stays compact.
4. **Support button behavior:** Single configured link opens directly in a new tab; 2+ configured links open a small Support modal; zero configured links hide the prompt cleanly (while keeping a dev-only test override hook for Playwright verification).
5. **Fresh screenshots folder:** Store new v2.4.1 README screenshots in `docs/screenshots/` rather than overwriting legacy July 2026 files in `screenshots/`.

---

## 7. What's Left to the Builder

- Exact CSS styling, spacing, and Lucide icons for the fair-play tagline, Support pill/modal, Copy Daily Result button, and About & Privacy panel matching `src/styles/tokens.css`, `pages.css`, and `components.css`.
- Exact unit test breakdown (`tests/siteConfig.test.mjs`, `tests/analytics.test.mjs`, `tests/dailyShare.test.mjs`, plus bounty/hub/resume tests) and Playwright E2E coverage (`tests/month1Launch.mjs`) integrated cleanly with `scripts/ci-smoke.mjs` if desired.
- Exact `CHANGELOG_ENTRIES` wording keeping 5–8 items and passing all keyword assertions in `tests/version.test.mjs`.
- Capturing clean, visually inspected `v2.4.1` screenshots for `README.md`.
