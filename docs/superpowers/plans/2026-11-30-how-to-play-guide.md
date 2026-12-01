# Pre-Run How to Play Guide Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a tabbed pre-run **How to Play** briefing modal covering PC (Web) and Android (Touch) controls, skills per button, combat/enemies, inventory & weapons, and how to win, with a persistent **"Never show this again"** checkbox and manual re-entry from Title, Pause, and Settings.

**Architecture:** A pure data module (`src/game/guideData.js`) supplies platform detection and engine-accurate content for 4 tabs. `DungeonEngine.launchRun()` opens a blocking `howToPlay` modal through the existing `ui` modal stack when `settings.showHowToPlay !== false`, while a reusable `HowToPlayModal` component renders both inside `ModalHost` (pre-run & Pause) and locally on `Title.jsx`.

**Tech Stack:** React 18, Vite 6, Lucide icons, vanilla CSS tokens (`src/styles/components.css`), Capacitor 8 (`npm run cap:sync`), Node test runner (`node --test`), and Playwright (`playwright-core`).

**Spec:** [docs/superpowers/specs/2026-11-30-how-to-play-guide-design.md](file:///c:/Users/Admin/Dungeon%20Crawler/docs/superpowers/specs/2026-11-30-how-to-play-guide-design.md)

## Global Constraints

- One shared React/Vite implementation powers both PC (web) and Android (Capacitor WebView synced via `npm run cap:sync`); zero native Java/Kotlin changes.
- Checkbox label must read `"Never show this again"` and persist via `settings.showHowToPlay` (default `true`) in `archonDescent_settings` (`localStorage`), so it travels with Save Export/Import.
- Auto-opens in `launchRun()` for all new runs (Normal, Daily, Boss Rush, Endless, Trials) and never opens in `resumeRun()`.
- All skill names, hotkeys (`1`, `4`, `5` Lv 10 Ultimate; potions `2`/`Q`, `3`/`E`), MP costs, cooldowns, biomes (`B01–B20`), and mechanics must match `src/game/data.js`, `src/game/skills.js`, `src/game/combat.js`, and `src/game/items.js`.
- Mobile layouts (`390×844` portrait and landscape) must honor `--safe-*` insets, scroll internally with sticky header/tabs and pinned footer, and keep interactive touch targets ≥ 44px.
- All existing Playwright regression tests (`tests/critical.mjs`, `tests/high.mjs`, etc.) must continue to pass.

## Review Focus

- **Checkbox + Escape dismissal:** Checking `"Never show this again"` and dismissing via `Escape` (or Gamepad `B`) instead of clicking `"Begin descent"` must still persist `showHowToPlay: false`. (Pinned in Task 3)
- **Pause → How to play → Escape stack:** Pressing `Escape` while viewing `How to play` from `PauseMenu` must pop only `howToPlay` and return to `PauseMenu` while remaining paused. (Pinned in Task 2 & Task 3)
- **Small Android viewport fit (`390×844` & `667×375`):** The pinned footer (`Never show this again` + `Begin descent`) must remain visible inside the viewport with zero horizontal overflow and ≥ 44px touch targets. (Pinned in Task 3)
- **Run timer & input freeze:** While the pre-run guide is open on `B01`, movement keys (`KeyD`/`ArrowRight`) and canvas clicks must not move the player and `runStats.activeMs` must stay `0`. (Pinned in Task 2 & Task 3)
- **Legacy `localStorage` settings & Resume:** Existing `archonDescent_settings` JSON lacking `showHowToPlay` must default to `true` on a new run, and `resumeRun()` must never open `howToPlay`. (Pinned in Task 2)

---

## File Structure

- **Create:** `src/game/guideData.js` — `detectDefaultGuidePlatform()`, `GUIDE_TABS`, `GUIDE_CONTROLS`, `CLASS_SKILL_GUIDES`, `GUIDE_POTIONS`, `GUIDE_ENEMIES`, `GUIDE_INVENTORY`, `GUIDE_WIN`.
- **Create:** `src/components/HowToPlayModal.jsx` — Reusable tabbed briefing modal with PC/Android toggle, per-class skills preview using `SKILL_ICON_ART`, pinned checkbox + CTA footer, and Escape support when rendered outside `Play`.
- **Modify:** `src/game/meta.js` — Add `showHowToPlay: true` to `loadSettings()` defaults.
- **Modify:** `src/game/run.js` — Open `howToPlay` modal at end of `launchRun()` when `settings.showHowToPlay !== false`.
- **Modify:** `src/game/input.js` — Handle `top.type === 'howToPlay'` in `handleEscape()`.
- **Modify:** `src/components/Modals.jsx` — Register `howToPlay` in `MODALS` and add `How to play` button to `PauseMenu`.
- **Modify:** `src/pages/Title.jsx` — Add `How to play` footer button opening `HowToPlayModal` locally.
- **Modify:** `src/pages/Settings.jsx` — Add `"Pre-run guide"` toggle bound to `settings.showHowToPlay`.
- **Modify:** `src/styles/components.css` — Responsive styles for `.guide-modal` and its controls/skills/cards/checkbox.
- **Create:** `tests/guideData.test.mjs` — Node unit tests for `src/game/guideData.js`.
- **Create:** `tests/howToPlay.mjs` — Playwright end-to-end tests covering engine wiring, all UI flows, and desktop + mobile viewports.

---

### Task 1: Guide Data & Platform Detection

**Files:**
- Create: `src/game/guideData.js`
- Test: `tests/guideData.test.mjs`

**Interfaces:**
- Consumes: `ALL_CLASSES`, `CLASS_INFO`, `BIOME_INFO` from `src/game/data.js`.
- Produces:
  - `detectDefaultGuidePlatform({ isNative, touchControls, coarsePointer }) -> 'android' | 'pc'`
  - `GUIDE_TABS: Array<{ id: 'controls' | 'enemies' | 'inventory' | 'win', label: string }>`
  - `GUIDE_CONTROLS: { pc: Array<{ action: string, keys: string[], note?: string }>, android: Array<{ action: string, keys: string[], note?: string }>, gamepad: Array<{ action: string, keys: string[] }> }`
  - `CLASS_SKILL_GUIDES: Record<ClassId, Array<{ slotIndex: 0 | 1 | 2, hotkey: '1' | '4' | '5', name: string, mpCost: number, cooldown: number, unlockLevel?: number, desc: string }>>`
  - `GUIDE_POTIONS: Array<{ hotkey: string, touchLabel: string, icon: string, name: string, desc: string }>`
  - `GUIDE_ENEMIES: Array<{ title: string, icon: string, points: string[] }>`
  - `GUIDE_INVENTORY: Array<{ title: string, icon: string, points: string[] }>`
  - `GUIDE_WIN: { summary: string, biomes: Array<{ id: string, name: string, depths: string, guardian: string }>, loops: Array<{ title: string, icon: string, points: string[] }> }`

- [ ] **Step 1: Write the failing unit test `tests/guideData.test.mjs`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CLASSES, CLASS_INFO } from '../src/game/data.js';
import {
    detectDefaultGuidePlatform, GUIDE_TABS, GUIDE_CONTROLS,
    CLASS_SKILL_GUIDES, GUIDE_POTIONS, GUIDE_ENEMIES, GUIDE_INVENTORY, GUIDE_WIN
} from '../src/game/guideData.js';

test('detectDefaultGuidePlatform prioritizes native Android and touch settings', () => {
    assert.equal(detectDefaultGuidePlatform({ isNative: true, touchControls: 'off', coarsePointer: false }), 'android');
    assert.equal(detectDefaultGuidePlatform({ isNative: false, touchControls: 'on', coarsePointer: false }), 'android');
    assert.equal(detectDefaultGuidePlatform({ isNative: false, touchControls: 'auto', coarsePointer: true }), 'android');
    assert.equal(detectDefaultGuidePlatform({ isNative: false, touchControls: 'off', coarsePointer: true }), 'pc');
    assert.equal(detectDefaultGuidePlatform({ isNative: false, touchControls: 'auto', coarsePointer: false }), 'pc');
});

test('GUIDE_TABS exposes the 4 required sections in order', () => {
    assert.deepEqual(GUIDE_TABS.map(t => t.id), ['controls', 'enemies', 'inventory', 'win']);
});

test('CLASS_SKILL_GUIDES covers all 6 classes and matches CLASS_INFO ability names and hotkeys', () => {
    for (const cls of ALL_CLASSES) {
        const skills = CLASS_SKILL_GUIDES[cls];
        assert.ok(Array.isArray(skills) && skills.length === 3, `${cls} should have 3 skills`);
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/guideData.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/game/guideData.js`.

- [ ] **Step 3: Implement `src/game/guideData.js`**

Export all symbols from the Interfaces block above. Keep all numbers strictly faithful to the engine:
- Warrior: Shield Slam (`1`, 0 MP, 5 CD — hits & stuns adjacent foes 2 turns), Battle Cry (`4`, 0 MP, 10 CD — +4 ATK & +4 DEF for 8 turns), Titan's Wrath (`5`, Lv 10, 0 MP, 20 CD — 2× ATK + 2-turn stun in 2-tile diamond + Battle Cry).
- Mage: Fireball (`1`, 20 MP, 3 CD — ranged bolt up to 7 tiles, 2× base ATK + 3-turn Burn), Frost Nova (`4`, 15 MP, 6 CD — hits & chills all 8 adjacent tiles 4 turns), Meteor Storm (`5`, Lv 10, 35 MP, 20 CD — 2.5× ATK + 4-turn Burn in 2-tile radius around nearest visible foe).
- Rogue: Shadowstep (`1`, 0 MP, 4 CD — blinks up to 3 tiles in sight & picks up loot), Poison Blade (`4`, 0 MP, 7 CD — adjacent ATK+5 + 5-turn Poison), Death Mark (`5`, Lv 10, 0 MP, 20 CD — teleports to lowest-HP visible foe within 10 tiles for 3× (ATK+15)).
- Paladin: Holy Strike (`1`, 0 MP, 4 CD — adjacent ATK+6 & heals 30% of damage dealt), Lay on Hands (`4`, 20 MP, 9 CD — heals 35 HP & cleanses all statuses), Divine Judgment (`5`, Lv 10, 30 MP, 20 CD — heals 50% Max HP, cleanses statuses, smites all adjacent foes for 1.8× ATK).
- Necromancer: Raise Skeleton (`1`, 25 MP, 6 CD — summons skeleton companion for 60 turns), Drain Life (`4`, 20 MP, 4 CD — ranged ATK+10 up to 7 tiles & heals 40% of damage dealt), Army of the Dead (`5`, Lv 10, 40 MP, 20 CD — raises up to 3 skeletons for 60 turns).
- Ranger: Piercing Shot (`1`, 0 MP, 4 CD — shoots line across sight hitting every enemy for ATK+6), Snare Trap (`4`, 0 MP, 6 CD — lays trap dealing ATK+8 & 2-turn stun), Rain of Arrows (`5`, Lv 10, 0 MP, 20 CD — strikes all visible enemies for 1.4× ATK).
- Potions: Health Potion (`2` / `Q`, 🍎, +50 HP, free action), Mana Potion (`3` / `E`, 🧪, +50 MP, free action).
- PC controls: Move (`WASD` / Arrows / Numpad), Diagonal (`W+D` chord / Numpad `7 9 1 3`), Click-to-path (click visible tile / adjacent to interact), Wait (`Space` / `.`), Skills (`1`, `4`, `5`), Potions (`2`/`Q`, `3`/`E`), Inventory (`I` / `Tab`), Pause (`Esc` / `P`).
- Android controls: Movement Pad (8-way D-pad + hold to walk), Tap-to-path (tap visible tile; tap adjacent to attack/open/talk), Wait (center Hourglass button), Skills & Potions (bottom-right belt buttons), Inventory (top-right Backpack icon), Pause (top-right Pause icon).
- Enemies, Inventory & Weapons, and How to Win cards covering every item listed in Spec Section 2.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/guideData.test.mjs`
Expected: PASS (4/4 tests passing).

- [ ] **Step 5: Commit Task 1**

```bash
git add src/game/guideData.js tests/guideData.test.mjs
git commit -m "feat: add How to Play guide data and platform detection"
```

---

### Task 2: Engine Settings Default, Pre-Run Auto-Open & Escape Dismissal

**Files:**
- Modify: `src/game/meta.js:104-111`
- Modify: `src/game/run.js:104-113`
- Modify: `src/game/input.js:168-176`
- Test: `tests/howToPlay.mjs` (created here with engine-layer checks, expanded in Task 3 with full UI/viewport checks)

**Interfaces:**
- Consumes: `ui.openModal('howToPlay', { preRun, classType })`, `ui.closeModal()`, `ui.topModal()` from `src/bridge/store.js`.
- Produces:
  - `engine.settings.showHowToPlay: boolean` (default `true` in `loadSettings()`, preserved across `exportSaveData`/`importSaveData` and legacy saved settings without the key).
  - `engine.launchRun()` pushes `{ type: 'howToPlay', props: { preRun: true, classType: this.player.classType } }` when `this.settings.showHowToPlay !== false`.
  - `engine.handleEscape()` closes `howToPlay` (popping only the top modal so stacked `pause` underneath stays intact).

- [ ] **Step 1: Write failing engine checks in `tests/howToPlay.mjs`**

Create `tests/howToPlay.mjs` (Playwright runner matching `tests/critical.mjs` style against `http://localhost:5173/`) with assertions for:
1. Fresh profile has `window.game.settings.showHowToPlay === true`.
2. Legacy `localStorage['archonDescent_settings']` missing `showHowToPlay` reloads with `showHowToPlay === true`.
3. `startGame('mage')` opens top modal `{ type: 'howToPlay', props: { preRun: true, classType: 'mage' } }`; `startDailyChallenge()`, `startEndless('rogue')`, `startTrial('trial_steel')` all open `howToPlay`.
4. While `howToPlay` is open, `ui.isBlocking()` is `true`, `executeTurn` via keyboard `KeyD` does not move player, and `runStats.activeMs` stays `0` over 350ms.
5. `handleEscape()` closes `howToPlay` (and when stacked over `pause`, pops only `howToPlay`, leaving `pause` as top modal).
6. Setting `updateSettings({ showHowToPlay: false })` stops `startGame('warrior')` from opening `howToPlay`.
7. With `showHowToPlay: true`, `returnToTitle()` + `resumeRun()` does NOT open `howToPlay`.

- [ ] **Step 2: Run `tests/howToPlay.mjs` against dev server to verify failures**

Start dev server (`npm run dev`) and run: `node tests/howToPlay.mjs`
Expected: FAIL on missing `showHowToPlay` default, missing pre-run modal, and Escape handling.

- [ ] **Step 3: Implement engine changes in `meta.js`, `run.js`, and `input.js`**

- In `src/game/meta.js` (`loadSettings`): add `showHowToPlay: true` to `defaults`.
- In `src/game/run.js` (`launchRun`): after `music.setTarget(0);`, add:
  ```js
  if (this.settings && this.settings.showHowToPlay !== false && this.player) {
      this.ui.openModal('howToPlay', { preRun: true, classType: this.player.classType });
  }
  ```
- In `src/game/input.js` (`handleEscape`): allow `top.type === 'howToPlay'` to close via `this.ui.closeModal('howToPlay'); return true;`.

- [ ] **Step 4: Run `tests/howToPlay.mjs` to verify engine checks pass**

Run: `node tests/howToPlay.mjs`
Expected: PASS (all engine assertions green, zero console/page errors).

- [ ] **Step 5: Commit Task 2**

```bash
git add src/game/meta.js src/game/run.js src/game/input.js tests/howToPlay.mjs
git commit -m "feat: trigger pre-run How to Play modal in launchRun with settings flag"
```

---

### Task 3: `HowToPlayModal` UI, Title/Pause/Settings Wiring & Responsive Styling

**Files:**
- Create: `src/components/HowToPlayModal.jsx`
- Modify: `src/components/Modals.jsx:1-10, 142-174, 253-265`
- Modify: `src/pages/Title.jsx:1-10, 92-109`
- Modify: `src/pages/Settings.jsx:65-77`
- Modify: `src/styles/components.css:108-145, 228-239` (append guide styles cleanly)
- Test: `tests/howToPlay.mjs` (expand with full UI, persistence, and desktop + mobile viewport tests)

**Interfaces:**
- Consumes: `detectDefaultGuidePlatform`, `GUIDE_TABS`, `GUIDE_CONTROLS`, `CLASS_SKILL_GUIDES`, `GUIDE_POTIONS`, `GUIDE_ENEMIES`, `GUIDE_INVENTORY`, `GUIDE_WIN` from `src/game/guideData.js`; `SKILL_ICON_ART` from `src/game/skillArt.js`; `ALL_CLASSES`, `CLASS_INFO`, `PLAYER_COLORS` from `src/game/data.js`; `Modal` from `src/components/ui.jsx`; `useMeta` from `src/bridge/engine.js`; `ui` from `src/bridge/store.js`.
- Produces:
  - `HowToPlayModal({ preRun = false, classType = 'warrior', onClose })` (default export in `src/components/HowToPlayModal.jsx`).
  - `MODALS.howToPlay` in `src/components/Modals.jsx`.

- [ ] **Step 1: Expand `tests/howToPlay.mjs` with failing UI, persistence, and viewport tests**

Append Playwright checks to `tests/howToPlay.mjs`:
1. **Pre-run UI flow (Desktop `1280×800`):** Clicking `Begin the descent` → `Begin descent` opens the `How to play` dialog (`role="dialog"`), defaults platform tab to `PC / Web`, highlights the chosen class's 3 skills, and shows the `"Never show this again"` checkbox unchecked + `"Begin descent"` button.
2. **All 4 tabs & switchers:** Clicking `Android / Touch` shows D-pad/tap controls; switching class pill (e.g., `Mage`) displays `Fireball`, `Frost Nova`, `Meteor Storm`; clicking `Enemies`, `Inventory`, and `How to Win` renders each section's real content (`Sneak`, `Cleave`, `Void Archon Prime`).
3. **Checkbox + Escape persistence (Review Focus #1):** Ticking `"Never show this again"` and pressing `Escape` dismisses the modal, persists `archonDescent_settings.showHowToPlay === false` across `page.reload()`, and starting a new run skips the guide.
4. **Settings toggle & Title / Pause re-entry (Review Focus #2):**
   - Settings page has `"Pre-run guide"` switch (`#set-guide`) reflecting `false`, toggling it back to `true` re-enables pre-run guide.
   - Title screen footer `"How to play"` button opens the guide modal with `"Close"` button and closes cleanly on `Escape` (without colliding with `What's new`).
   - Pause menu `"How to play"` button opens the guide over Pause; pressing `Escape` returns to `Paused` modal while `engine.paused === true`.
5. **Mobile Android viewport fit (`390×844` with `hasTouch: true` & landscape `667×375`) (Review Focus #3):**
   - Auto-selects `Android / Touch` platform tab on coarse/touch context.
   - Modal fits within viewport (`scrollWidth <= clientWidth`), checkbox and primary button bounding boxes are fully inside the viewport (`bottom <= innerHeight`), and tab/CTA buttons meet ≥ 44px height.

- [ ] **Step 2: Run `tests/howToPlay.mjs` to verify UI tests fail**

Run: `node tests/howToPlay.mjs`
Expected: FAIL on missing `HowToPlayModal` dialog and controls.

- [ ] **Step 3: Implement `src/components/HowToPlayModal.jsx`**

Build `HowToPlayModal({ preRun = false, classType = 'warrior', onClose })`:
- Detect initial platform via `detectDefaultGuidePlatform({ isNative: Boolean(window.Capacitor?.isNativePlatform?.()), touchControls: settings?.touchControls || 'auto', coarsePointer: Boolean(window.matchMedia?.('(pointer: coarse)').matches) })`.
- Render inside `<Modal title="How to play" wide className="guide-modal" ...>` with:
  - Sticky header row containing the `PC / Web` vs `Android / Touch` segmented pill switcher (`role="group"`).
  - 4-tab bar (`role="tablist"`) for `GUIDE_TABS` (`Controls & Skills`, `Enemies`, `Inventory`, `How to Win`) using existing `.tabs` / `.tab` semantics.
  - Scrollable `.guide__panel` (`role="tabpanel"`) rendering:
    - **Controls & Skills:** Platform control list with `<kbd>` badges (+ concise Gamepad bar in PC mode), Potions row (`2`/`Q` & `3`/`E` free action), and **Skills per button** list showing the active class's 3 skills with inline SVG icons from `SKILL_ICON_ART[skillClass]`, hotkey badge (`1`, `4`, `5`), MP cost, CD, `Lv 10` tag on ultimate, plus compact 6-class selector chips defaulting to `classType`.
    - **Enemies:** Card grid from `GUIDE_ENEMIES`.
    - **Inventory:** Card grid from `GUIDE_INVENTORY` + color-coded rarity ramp strip (`Common`, `Rare`, `Epic`, `Legendary`).
    - **How to Win:** Biome progression ladder (`B01–B05` → `B16–B20` with guardian names) + `GUIDE_WIN.loops` cards.
  - Pinned footer (`actions` prop on `Modal` styled as flex `justify-content: space-between` / wrapping cleanly on mobile):
    - `<label className="guide__check"><input type="checkbox" checked={neverShow} onChange={...} /> Never show this again</label>` — toggling immediately calls `engine.updateSettings({ showHowToPlay: !nextChecked })`.
    - Primary button (`data-autofocus`): `preRun ? 'Begin descent' : 'Close'` calling `onClose()`.
- When rendered outside `Play` (e.g., on `Title.jsx`), attach a `document` `keydown` listener for `Escape` calling `onClose()` (or let `Title.jsx` attach it while `showGuide` is true so `input.js` stays the single Escape owner inside `Play`).

- [ ] **Step 4: Wire `Modals.jsx`, `Title.jsx`, `Settings.jsx`, and `src/styles/components.css`**

- **`src/components/Modals.jsx`:**
  - Import `HelpCircle` from `lucide-react` and `HowToPlayModal` from `./HowToPlayModal.jsx`.
  - Add `HowToPlayHost({ preRun, classType })` rendering `<HowToPlayModal preRun={preRun} classType={classType} onClose={() => ui.closeModal('howToPlay')} />` and register `howToPlay: HowToPlayHost` in `MODALS`.
  - In `PauseMenu`, add `<button className="btn" onClick={() => ui.openModal('howToPlay', { preRun: false, classType })}><HelpCircle size={16} aria-hidden="true" /> How to play</button>` right under `Resume`.
- **`src/pages/Title.jsx`:**
  - Import `HelpCircle` from `lucide-react` and `HowToPlayModal` from `../components/HowToPlayModal.jsx`.
  - Add `const [showGuide, setShowGuide] = useState(false);` and an Escape listener while `showGuide` is open.
  - Add `<button className="link-btn" onClick={() => setShowGuide(true)}><HelpCircle size={14} aria-hidden="true" /> How to play</button>` in `.title-page__foot`.
  - Render `{showGuide && <HowToPlayModal preRun={false} classType={featured} onClose={() => setShowGuide(false)} />}`.
- **`src/pages/Settings.jsx`:**
  - In Gameplay panel right next to `First-time tips`, add:
    `<Toggle id="set-guide" label="Pre-run guide" hint="Show the How to Play briefing before each new descent." checked={settings.showHowToPlay !== false} onChange={v => set({ showHowToPlay: v })} />`.
- **`src/styles/components.css`:**
  - Style `.guide-modal` as a flex column (`display: flex; flex-direction: column; max-height: calc(100dvh - 2rem - var(--safe-top) - var(--safe-bottom)); overflow: hidden;`) with `.guide-modal .modal__body` scrolling smoothly (`flex: 1 1 auto; min-height: 0; overflow-y: auto;`) and `.guide-modal .modal__actions` pinned at the bottom (`flex-shrink: 0; justify-content: space-between; align-items: center; border-top: 1px solid var(--line); padding-top: var(--space-3);`).
  - Style platform segmented switch (`.guide__platform`), keycap badges (`.kbd`), class chips (`.guide__classes`), skill rows (`.guide__skill`, `.guide__skill-icon` reusing `.skill-svg` colors), 2-column responsive info cards (`.guide__cards`), biome ladder (`.guide__biomes`), and checkbox label (`.guide__check`, min-height `44px` for Android touch).
  - Add `@media (max-width: 640px)` and `@media (max-height: 500px)` rules so portrait and landscape phone viewports stack cleanly with zero horizontal overflow.

- [ ] **Step 5: Run `tests/howToPlay.mjs` and verify all assertions pass**

Run: `node tests/howToPlay.mjs`
Expected: PASS (all engine, UI, persistence, desktop, portrait mobile, and landscape mobile checks green with 0 console/page errors).

- [ ] **Step 6: Commit Task 3**

```bash
git add src/components/HowToPlayModal.jsx src/components/Modals.jsx src/pages/Title.jsx src/pages/Settings.jsx src/styles/components.css tests/howToPlay.mjs
git commit -m "feat: add tabbed How to Play modal for PC and Android with dismissal checkbox"
```

---

### Task 4: Regression Verification, Production Web Build & Capacitor Android Sync

**Files:**
- Verify: `tests/guideData.test.mjs`, `tests/howToPlay.mjs`, `tests/critical.mjs`, `tests/high.mjs`
- Sync: `dist/` and `android/app/src/main/assets/public/` via `npm run cap:sync`

**Interfaces:**
- Consumes: Complete feature from Tasks 1–3.
- Produces: Verified production web bundle (`dist/`) and synced Android Capacitor assets.

- [ ] **Step 1: Run all unit and Playwright regression suites against dev server**

Run:
```bash
node --test tests/guideData.test.mjs
node tests/howToPlay.mjs
node tests/critical.mjs
node tests/high.mjs
```
Expected: All PASS with zero console/page errors.

- [ ] **Step 2: Build web app and sync Android Capacitor assets**

Run: `npm run cap:sync`
Expected: `vite build` succeeds cleanly and `cap sync android` copies the updated `dist/` bundle into `android/app/src/main/assets/public/` with exit code 0.

- [ ] **Step 3: Smoke-test the built production bundle via `vite preview`**

Ensure `tests/howToPlay.mjs` skips `window.game`-dependent engine checks when `window.game` is absent (production builds only expose `window.game` in `import.meta.env.DEV`) and runs the full real-UI flow (Title → Class Select → Begin descent → How to Play modal → all 4 tabs → PC/Android toggle → check "Never show this again" → Begin descent → reload → new run skips modal → Pause → How to Play → Title → How to Play).
Start `npm run preview -- --port 4173` and run: `node tests/howToPlay.mjs http://localhost:4173/`
Expected: PASS on both dev server and production preview (`http://localhost:4173/`) with 0 console/page errors.

- [ ] **Step 4: Commit any test/sync adjustments if needed**

Check `git status -sb` to confirm only intended files were modified (never commit unrelated pre-existing dirty files like `.claude/settings.json`).
