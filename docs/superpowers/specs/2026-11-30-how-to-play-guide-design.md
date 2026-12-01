# Pre-Run How to Play Guide — Design Specification

**Date:** 2026-11-30  
**Branch:** `Enhancement-advanced`  
**Size:** Small-to-medium feature (1 new modal component + guide data, wired into run start, Title, Pause, Settings, styles, Playwright tests, and Capacitor Android sync)

---

## 1. Intent & Why

New players opening **Archon's Descent** (on both the PC web build and the Capacitor Android build) currently drop straight into Floor `B01` without knowing the controls, what each skill button does, how combat/enemies work, how to manage inventory and weapons, or what the win condition is. Existing controls are buried at the bottom of `Settings`, and first-time tips only appear as brief toasts after bumping into specific objects.

This feature adds a clear, scannable **How to Play** briefing modal right before a player's first turn of a new run, covering both PC and Android controls and mechanics, with a **"Never show this again"** checkbox so returning players can skip it permanently while still re-opening it whenever they want.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Auto-show on new run start:** Opens automatically in `launchRun()` for every new run mode (Normal, Daily Challenge, Boss Rush, Endless, Archon Trials) unless dismissed via "Never show this again". Skipped on `resumeRun()`.
- **Non-intrusive freeze:** Opens through the existing `ModalHost` stack (`type: 'howToPlay'`), which freezes the run timer and blocks dungeon input (`ui.isBlocking()`) until dismissed.
- **Both PC (Web) and Android (Touch):** Built in shared React (`src/`) and synced to Android via `npm run cap:sync`. Auto-selects the **Android / Touch** or **PC / Web** control view based on the active device (`Capacitor.isNativePlatform()`, `settings.touchControls`, or `(pointer: coarse)`), while allowing a one-tap toggle to view either platform.
- **Complete, engine-accurate coverage across 4 tabs:**
  1. **Controls & Skills:** Platform switcher (`PC / Web` vs `Android / Touch`, plus Gamepad summary), all movement/action buttons, potions (`2`/`Q` & `3`/`E` — free action), and a **Skills per Button** breakdown (`1`, `4`, `5` Lv 10 Ultimate) using the game's real SVG skill icons (`SKILL_ICON_ART`), MP costs, cooldowns, and effects — spotlighting the active run's chosen class (with a class switcher so players can also inspect any of the 6 classes).
  2. **Enemies & Combat:** Turn-based bump-to-attack, Wait (`Space`/`.` or Hourglass) to bait enemies or tick cooldowns, 3× Sneak Attacks on unaware enemies, dodging red telegraphed zones, Mimic chests, exploding/ranged/trapper/summoner foes, and named Elites/Champions with affixes (Warded, Armored, Vampiric, Swift, Volatile, Frenzied).
  3. **Inventory & Weapons:** Opening the Bag (`I`/`Tab` or Backpack icon), 4 equipment slots (Weapon, Armor, Shield, Accessory), Equip/Drop/Destroy flow, rarity ramp (Common → Legendary + Named Uniques), Weapon Traits (Cleave & Ricochet), Arcane Anvil (Fuse 3 matching-rarity items + Enchant weapons), Merchant Camps (potions, gear, Spirit Wolf), and passive Relics & level-up Talents.
  4. **How to Win:** Descending `B01` → `B20` across 4 biomes (Catacombs `B01–B05`, Forges `B06–B10`, Drowned Depths `B11–B15`, Void `B16–B20`), defeating the Floor Guardian every 5 depths (Bone Colossus, Molten Behemoth, Tidemother, Void Archon Prime at `B20` to finish the story descent, with optional endless delving after), route splits, floor bounties, and spending Archon Souls on permanent upgrades in the **Archon Hub** across runs.
- **Persistent dismissal & easy re-entry:**
  - Footer **"Never show this again"** checkbox backed by `settings.showHowToPlay` (default `true`) in `archonDescent_settings` (`localStorage`), so it persists across sessions on Web & Android and travels with Save Export/Import.
  - Re-openable anytime from **Title** footer ("How to play"), **Pause menu** ("How to play"), and re-enableable via a switch in **Settings → Gameplay**.

### Non-Goals
- No interactive tutorial floor or scripted spotlight overlay pointing at HUD elements on the canvas.
- No changes to gameplay balance, combat rules, or existing first-time toast tips (`showTutorialTips`).
- No separate native Android Java/Kotlin UI — Android uses the synced Capacitor WebView bundle.

### Anti-Goals
- **Breaking existing Playwright tests:** Tests calling `g.startGame(...)` followed by `g.ui.closeAllModals()` must keep passing with zero regressions.
- **Android viewport clipping or cramped tap targets:** Modal must fit comfortably inside `390×844` portrait and landscape mobile viewports with safe-area insets, scrollable tab content, sticky header/tabs/footer, and ≥ 44px touch targets.
- **Colliding with Title's "What's new" modal:** Auto-showing only on run start prevents double-modal stacking on first launch.

---

## 3. Approaches Considered

| Approach | Summary | Trade-offs |
|---|---|---|
| **1. Tabbed Briefing Modal (Picked)** | Wide modal with 4 clear tabs (`Controls & Skills`, `Enemies`, `Inventory`, `How to Win`), PC/Android switcher, and pinned footer (`Never show this again` + `Begin Descent`). | Fast to skim, compact on Android phones, and doubles cleanly as a mid-run lookup from Pause. Relies on clear tab labels so beginners notice all 4 tabs. |
| **2. 5-Step Walkthrough Wizard** | Sequential `Back` / `Next` / `Skip` cards walking through topics one at a time. | Low density per screen, but slow to get into a run and awkward as a mid-run reference. |
| **3. Single Scrollable Sheet** | All 4 sections stacked vertically in one long scrolling modal. | No tab switching on desktop, but long and heavy to scroll on Android screens. |

**Chosen:** **Option 1 (Tabbed Briefing Modal)** — selected by the user because it stays compact on Android while letting PC and mobile players jump straight to any topic.

---

## 4. Behavioral Details & Architecture

### Data & State
- **`src/game/meta.js`:** Add `showHowToPlay: true` to `loadSettings()` defaults.
- **`src/game/guideData.js` (new):** Pure data module defining:
  - Per-platform control rows (`PC / Web` keyboard + mouse + gamepad; `Android / Touch` D-pad + tap-to-path + HUD buttons).
  - Accurate per-class skill reference for all 6 classes (matching `CLASS_INFO`, `SKILL_ICON_ART`, and `skills.js` mechanics: hotkey `1` / `4` / `5`, name, MP cost, cooldown turns, concise effect).
  - Structured concise cards/bullets for Enemies & Combat, Inventory & Weapons, and How to Win.

### UI & Wiring
- **`src/components/HowToPlayModal.jsx` (new):**
  - Reusable modal component built on the existing `Modal` shell (`wide`, `tone="default"`), enhanced with a sticky header + tab bar + scrollable body + pinned footer so the checkbox and CTA never scroll off-screen on Android.
  - Props: `{ preRun = false, classType = 'warrior', onClose }`.
  - Reads `settings.showHowToPlay` via `useMeta()`. Toggling **"Never show this again"** immediately calls `engine.updateSettings({ showHowToPlay: !checked })` so the preference is always saved regardless of whether the user clicks `Begin Descent`, `Close`, `Escape`, or Gamepad `B`.
  - Default platform tab: `android` when `window.Capacitor?.isNativePlatform?.()` is true, `settings.touchControls === 'on'`, or (`settings.touchControls !== 'off'` && `(pointer: coarse)` matches); otherwise `pc`.
  - Primary CTA text: `"Begin descent"` when `preRun` is true; `"Close"` otherwise.
- **`src/game/run.js`:** In `launchRun()`, after `this.generateLevel()`, if `this.settings && this.settings.showHowToPlay !== false`, call `this.ui.openModal('howToPlay', { preRun: true, classType: this.player.classType })`.
- **`src/components/Modals.jsx`:**
  - Register `howToPlay` in `MODALS`, calling `ui.closeModal('howToPlay')` on close.
  - Add a **How to play** button to `PauseMenu` that calls `ui.openModal('howToPlay', { preRun: false, classType })` (stacking cleanly over `pause` so closing returns to `PauseMenu`).
- **`src/game/input.js`:** Allow `handleEscape()` to close `top.type === 'howToPlay'`.
- **`src/pages/Title.jsx`:** Add a **How to play** footer button that opens `HowToPlayModal` locally (with Escape key dismissal).
- **`src/pages/Settings.jsx`:** Add a **"Pre-run guide"** switch in Gameplay bound to `settings.showHowToPlay`.
- **`src/styles/components.css`:** Add responsive styling for `.guide-modal` (flexbox max-height layout, platform segmented switcher, keycap badges, skill rows with SVG icon preview, compact cards, styled checkbox row, mobile breakpoints).

### Build & Sync
- Verify desktop (`1280×800`) and mobile touch (`390×844`) layouts & flows with Playwright, run existing regression tests (`tests/critical.mjs`, etc.), build web (`npm run build`), and sync Android assets (`npm run cap:sync`).

---

## 5. Left to the Builder
- Exact CSS spacing, icon choices (`lucide-react`), and visual polish matching `src/styles/tokens.css`.
- Exact concise phrasing of individual tip bullets while keeping every game number/mechanic strictly faithful to `src/game/skills.js`, `combat.js`, `items.js`, and `data.js`.
- Playwright test file structure for verifying pre-run display, all 4 tabs, PC/Android toggle, checkbox persistence across reloads, Pause/Title re-entry, and mobile viewport fit.
