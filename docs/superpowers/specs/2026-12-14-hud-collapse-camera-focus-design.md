as# Collapsible Health Hub & Camera Focus / Unfocus — Design Specification

**Date:** 2026-12-14  
**Base Branch:** `feat/month1-launch` (new feature branch: `feat/hud-collapse-camera-focus`)  
**Scope:** Medium project (shared Web + Capacitor Android HUD & camera engine upgrade)  
**Status:** Ready for owner approval (builder-checked)  
**Selected Approach:** Approach 1 — Extend `cameraZoom.js` Pure Math + Engine Focus/Pan State + Unified Camera Control Bar + Clickable Health Hub Toggle (Option A interaction style)

---

## 1. Intent & Why

Two closely related spatial pain points still limit dungeon readability during play, especially on phones and with a full 5-companion party:
1. **Left HUD crowding:** Even with transparent bars (`9f967b6`), a 5-companion party plus XP and status chips stacks tall down the left edge of the viewport and covers explored rooms. Players want to click/tap the Health Hub to **collapse** it into a tiny, minimal **HP + MP only** strip with small text, and click again to **expand** back to full details.
2. **Camera locked to map edges & no free inspection:** Today the camera clamps to `[0, mapWidth - viewWidth]`, pushing corner rooms toward the screen edge right under the HUD, and cannot be detached from the hero to inspect distant rooms while zoomed in. Players want:
   - **Focus camera on user:** puts the hero **directly in the dead center** of the viewport anywhere on the floor (unclamped to map borders).
   - **Unfocus camera on user:** detaches the camera for smooth mouse/touch drag-to-pan across the dungeon at any zoom level.
   - **Zoom in & zoom out:** works seamlessly in both Focus and Unfocus modes.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Collapsible Health Hub (`Vitals`):**
  - Clicking/tapping the Health Hub HP/MP header toggles between **Expanded** (default on fresh profiles) and **Collapsed** states, persisted in `localStorage` (`archonDescent_hudCollapsed`).
  - **Collapsed state:** shows **minimal HP and MP only with small text** and slim bars plus a subtle expand chevron — hiding the XP meter, status chips, and companion party rows/chips so the left side of the dungeon is unobstructed.
  - **Expanded state:** shows HP, MP, XP, status chips, and companion party rows/chips with a subtle collapse chevron; empty non-interactive areas of `.vitals` remain click-through (`pointer-events: none`), while `.vitals__toggle` and interactive companion ultimate buttons remain clickable (`pointer-events: auto`).
- **Dead-Center Camera Focus (`cameraFocused = true`):**
  - Always centers the player tile directly at the viewport center (`visualX + 0.5 - viewWidth / 2`, `visualY + 0.5 - viewHeight / 2`) at **every zoom level and screen size** (including 1080p/1440p/4K monitors and corner rooms) — unclamped to map edges with zero mid-zoom teleport jumps.
  - Clicking the `100%` / Full-Floor Fit button (`toggleFloorZoom()`) zooms out to full-floor overview (`minZoom`) and centers the entire 60×60 floor in Unfocused overview mode; clicking the `%` button again snaps back to `100%` and re-focuses dead-center on the hero.
- **Explicit Camera Unfocus / Free-Pan (`cameraFocused = false`):**
  - Toggled explicitly via a **Focus / Unfocus** button tucked into the existing `.zoom-controls` bar (next to `− / 100% / +`) or hotkey **`Z`** (ignored when typing in inputs, with modifier keys, or while modals block).
  - While Unfocused, dragging on the dungeon canvas (mouse drag or single-finger touch drag exceeding an **`8 px`** movement threshold) pans the camera freely across the floor at any zoom level (`15%–200%`), bounded so every floor tile `[0..mapWidth] × [0..mapHeight]` can be brought to viewport center without drifting infinitely into empty black void.
  - Short taps/clicks (`<= 8 px`) while Unfocused still perform normal tap-to-walk / Ranger shoot without re-locking the camera; WASD / D-pad movement also keeps the camera unfocused until the player toggles Focus back ON.
  - Zooming (wheel, pinch, `+`/`-`, or buttons) while Unfocused keeps the currently viewed screen center anchored instead of snapping back to the hero.
  - Toggling Focus back ON immediately centers directly on the player (smoothly lerped, or snapped immediately under Reduce Motion).
- **Safe lifecycle resets:** Starting a new run, descending to a new floor (`generateLevel()`), resuming a save (`resumeRun()`), returning to Title, climbing a vertical shaft ladder (`combat.js`), or using a Teleport Scroll (`items.js`) resets camera focus to **Focused (`true`)** and snaps cleanly onto the hero so you never teleport off-screen.
- **Cross-platform parity:** Synced into Capacitor Android (`npm run cap:sync`) and verified across desktop (`1280×800`), phone portrait (`360×740`), and short landscape (`800×360`, `667×375`) with `>= 44×44px` touch targets and zero overlap.

### Non-Goals
- Auto-unfocusing the camera on accidental drag while in Focus mode (owner selected **Option A**: explicit Focus/Unfocus toggle so Focus mode has zero drag-vs-tap conflict).
- Drawing a viewport rectangle on the minimap or adding minimap click-to-pan.
- Changing map generation dimensions (`60×60`), FOV radius, combat balance, or bottom ability belt / pack strip layout.
- Persisting Unfocused camera coordinates in run autosaves (resumed runs always start Focused on the hero).

### Anti-Goals (Failure Even If It Works)
- **Accidental hero movement after dragging the camera:** Releasing a mouse drag or 1-finger touch drag in Unfocus mode must NEVER trigger tap-to-walk or Ranger shooting.
- **Stuck drag state:** Releasing a mouse button outside the canvas/window, switching tabs (`blur`), opening a modal mid-drag, or lifting fingers sequentially from a 2-finger pinch must never leave panning stuck active.
- **Broken pointer-to-tile or FX alignment:** Lighting overlay, SVG skill FX (`fxWorld`), world particles, Ranger hover aim, and tap-to-walk coordinates must remain pixel-accurate when `camX`/`camY` is negative (corner room dead-center) or panned in Unfocus mode at any zoom level.
- **HUD overlap or undersized touch targets:** The collapsed `.vitals` toggle (plus desktop/portrait expanded `.vitals` toggle) and the 4-button `.zoom-controls` bar (Focus + `−` + `%` + `+`) must maintain `>= 44×44px` hit targets under `.hud--touch` with zero overlaps across `1280×800`, `360×740`, `800×360`, and `667×375` (including with 5 companions, or 2 companions + status chips in short landscape).

---

## 3. Constraints

- **Shared Web + Capacitor Android codebase:** All changes live in `src/` and sync to `android/app/src/main/assets/public/` via `npm run cap:sync`.
- **Keep `tileSize = 32` and `imageSmoothingEnabled = false`:** Pixel art stays sharp at every zoom level and pan offset.
- **Respect Reduce Motion (`calmMotion()`):** Re-focusing and zooming snap immediately without lerp when Reduce Motion is enabled.
- **Zero regressions across existing test suites:** `npm test` (including `tests/cameraZoom.test.mjs`), `npm run test:smoke` (9 suites), `tests/hudAndZoom.mjs`, `tests/landscapeLayout.mjs`, `tests/companionHud.mjs`, and `npm run verify:dist`.
- **Existing keybindings must not collide:** `C`/`7` = manual companion ultimate, `F` = Ranger shoot, `B`/`T`/`R` = consumables, `I`/`Tab` = Character drawer, `P`/`Esc` = Pause, `1`/`4`/`6`/`5` = skills, `2`/`Q`/`3`/`E` = potions, `+`/`-`/`0` = zoom. **`Z`** is free and intuitive right beside movement/zoom controls.

---

## 4. Approaches Considered & Selection

| Approach | Summary | Trade-offs | Verdict |
|---|---|---|---|
| **1. Extend `cameraZoom.js` + Unified Camera Bar + Clickable Health Hub** | Pure dead-center Focus, bounded Free-Cam pan, and anchor-preserving zoom in `cameraZoom.js`; Focus/Unfocus button inside `.zoom-controls` + `Z` hotkey; clickable HP/MP strip in `.vitals` collapsing to minimal HP/MP only. | Pure Node-testable camera math, direct click-on-HUD collapse/expand, zero new floating HUD clusters on crowded phones. | **Picked by owner** |
| **2. Separate Floating Buttons (Keep HP/MP Pixels Click-Through)** | Keep `.vitals` meters 100% click-through and place standalone Hide/Show and Focus/Unfocus buttons in topbar/corners. | Preserves click-through over the HP/MP bar pixels, but adds extra floating controls on tight `360×740` / `800×360` phone viewports and feels less direct. | Rejected |
| **3. Key / D-Pad Panning Only When Unfocused (No Canvas Drag)** | Remap WASD / D-pad to pan when Unfocused instead of dragging the canvas. | Simpler input handler, but feels unnatural on mobile touchscreens and desktop mice. | Rejected |

---

## 5. Detailed Design

### 5.1 Pure Camera Math (`src/game/cameraZoom.js`)

Extend `src/game/cameraZoom.js` with pure, side-effect-free functions:
- `computeCameraTarget(visualX, visualY, viewWidth, viewHeight)` *(updated — dead-center hero)*:
  - Always returns `{ camX: visualX + 0.5 - viewWidth / 2, camY: visualY + 0.5 - viewHeight / 2 }` (unclamped to map borders, with no `viewWidth >= mapWidth` snap branch so 1080p+ displays and mid-zoom transitions stay dead-center on the hero with zero sudden jumps).
- `computeFloorCenterCamera(viewWidth, viewHeight, mapWidth, mapHeight)`:
  - Returns `{ camX: (mapWidth - viewWidth) / 2, camY: (mapHeight - viewHeight) / 2 }` — used exclusively when entering full-floor overview via `toggleFloorZoom()`.
- `clampFreeCamera(camX, camY, viewWidth, viewHeight, mapWidth, mapHeight)`:
  - Clamps `camX` to `[-viewWidth / 2, mapWidth - viewWidth / 2]` and `camY` to `[-viewHeight / 2, mapHeight - viewHeight / 2]` on every screen size and zoom level (no `viewWidth >= mapWidth` lock branch). Because `[-viewWidth / 2, mapWidth - viewWidth / 2]` always contains both the map center and every valid tile `[0..mapWidth]`, panning works smoothly at `100%` on 1080p/1440p/4K monitors and across every zoom transition with zero mid-zoom jumps.
- `panCameraByPixels(camX, camY, dxPx, dyPx, { tileSize, zoom, viewWidth, viewHeight, mapWidth, mapHeight })`:
  - Subtracts `dxPx / (tileSize * zoom)` and `dyPx / (tileSize * zoom)` (natural "grab-and-drag the map" direction: dragging right pulls left-side rooms into view) and passes through `clampFreeCamera(...)`.
- `zoomAnchoredCamera(camX, camY, oldViewWidth, oldViewHeight, newViewWidth, newViewHeight, mapWidth, mapHeight)`:
  - Preserves the world center `(camX + oldViewWidth / 2, camY + oldViewHeight / 2)` across zoom changes while Unfocused, then clamps via `clampFreeCamera(...)`.

### 5.2 Engine Focus / Unfocus State & Renderer (`src/game/core.js`, `src/game/render.js`, `src/game/run.js`, `src/game/generation.js`, `src/game/combat.js`, `src/game/items.js`)

- **State on `DungeonEngine` (`core.js`):**
  - `this.cameraFocused = true`
  - `this.freeCamX = null`, `this.freeCamY = null`
- **Public methods (`core.js`):**
  - `focusCamera({ immediate = false } = {})`: sets `this.cameraFocused = true`, clears `this.freeCamX = null; this.freeCamY = null`, sets `this._snapCameraNextFrame = !!(immediate || (this.calmMotion && this.calmMotion()))`, emits HUD if focus state changed.
  - `unfocusCamera({ centerFloor = false } = {})`: computes initial `freeCamX`/`freeCamY` from `computeFloorCenterCamera(...)` when `centerFloor` is true, else from the current rendered `this.camX`/`this.camY` (or `computeCameraTarget` if `camX === null`), clamped via `clampFreeCamera`, sets `this.cameraFocused = false`, snaps `this.camX`/`this.camY` when `centerFloor` is true, and emits HUD if focus state changed.
  - `toggleCameraFocus(opts = {})`: calls `unfocusCamera()` if `this.cameraFocused`, else `focusCamera(opts)`.
  - `toggleFloorZoom(opts = {})` *(updated)*:
    - If currently near `1.0` (`Math.abs(cur - 1) <= 0.05`): zooms out to `getMinZoom()` and calls `unfocusCamera({ centerFloor: true })` so the whole 60×60 floor centers cleanly in overview mode (ready to inspect or pan).
    - Otherwise: resets zoom to `1.0` and calls `focusCamera(opts)` to snap dead-center back onto the hero.
  - `panCamera(dxCanvasPx, dyCanvasPx)`: no-op if `this.cameraFocused` or `!this.player` or `!this.canvas`; applies `panCameraByPixels(...)` in canvas-space pixels and updates `this.freeCamX`, `this.freeCamY`, `this.camX`, and `this.camY` immediately for crisp 1:1 drag feel.
- **Zoom interaction (`core.js:setZoom`, `core.js:resizeCanvas`, `render.js:render`):**
  - In `render(dt)`:
    - When `this.cameraFocused` is `true`: computes `targetCamX`/`targetCamY` from `computeCameraTarget(this.player.visualX, this.player.visualY, this.viewWidth, this.viewHeight)` and snaps or lerps cleanly as today.
    - When `this.cameraFocused` is `false`: on any frame where `zoom !== prevZoom` (smooth wheel/button zoom while Unfocused), shifts `this.freeCamX`/`this.freeCamY` via `zoomAnchoredCamera(this.freeCamX, this.freeCamY, prevViewW, prevViewH, this.viewWidth, this.viewHeight, this.mapWidth, this.mapHeight)` so zoom stays centered on the inspected area; clamps via `clampFreeCamera` and renders at `(this.freeCamX, this.freeCamY)`.
  - In `resizeCanvas()`: if `!this.cameraFocused` and `freeCamX !== null`, re-anchors/clamps `freeCamX`/`freeCamY` from old view dimensions to the new `viewWidth`/`viewHeight`.
  - In `emitHud()`: expose `cameraFocused: !!this.cameraFocused`.
- **Lifecycle resets (`run.js`, `generation.js`, `combat.js`, `items.js`):**
  - Reset `this.focusCamera({ immediate: true })` in `initNewPlayer()`, `resumeRun()`, `returnToTitle()`, `generateLevel()`, vertical shaft ladders (`combat.js:1604`), and Teleport Scroll (`items.js:460`) so every new run, floor change, or teleport lands dead-center on the hero.

### 5.3 Pointer Drag-to-Pan & Hotkey Input (`src/game/input.js`)

- **Keyboard (`_onKeyDown`):** When on `play` route, not in an input/textarea/select, not blocked by a modal, and without Ctrl/Cmd/Alt or key repeat: `e.code === 'KeyZ'` → `e.preventDefault(); this.toggleCameraFocus();`.
- **Mouse Drag-to-Pan (only when `!this.cameraFocused` and `!this.ui.isBlocking()`):**
  - `DRAG_THRESHOLD_PX = 8` (CSS pixels).
  - `_onMouseDown` on `this.canvas` (primary button `e.button === 0`, `!this.cameraFocused`): record `drag = { active: true, moved: false, startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY }`.
  - `_onWindowMouseMove` (registered on `window` so fast drags outside canvas stay smooth): if `drag.active`:
    - If `!this.player || this.ui.isBlocking() || this.cameraFocused`, cancel drag cleanly.
    - Once `Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >= 8`, set `drag.moved = true`.
    - When `drag.moved`, convert `(e.clientX - drag.lastX, e.clientY - drag.lastY)` to canvas pixels via `canvas.width / rect.width` and `canvas.height / rect.height`, call `this.panCamera(dxCanvas, dyCanvas)`, and update `lastX`/`lastY`.
  - `_onWindowMouseUp` & `_onBlur`: if `drag.moved`, record `drag.lastDragEndAt = Date.now()` so `_onClick` ignores the trailing click (within `250 ms`); clear `drag.active = false; drag.moved = false`.
  - Cursor feedback: apply CSS class `.stage__canvas--pan` (`cursor: grab` / `cursor: grabbing`) when Unfocused? *[Our call]* Toggle `data-camera="free"` on `.stage` (or `.stage__canvas`) based on `hud.cameraFocused` so desktop users get an instant `grab` cursor cue when Unfocused!
- **Touch 1-Finger Drag-to-Pan (only when `!this.cameraFocused`, `touches.length === 1`, and not pinching):**
  - `_onTouchStart`: when `touches.length === 1 && !pinch.active && !this.cameraFocused`, record `touchDrag = { active: true, moved: false, startX, startY, lastX, lastY }`. If a 2nd finger lands (`touches.length >= 2`), cancel `touchDrag.active = false` and enter pinch zoom cleanly.
  - `_onTouchMove`: when `touchDrag.active && !pinch.active && touches.length === 1 && !this.cameraFocused`, once distance from start `>= 8 px`, set `touchDrag.moved = true`, `e.preventDefault()`, convert delta to canvas pixels and call `this.panCamera(dxCanvas, dyCanvas)`.
  - `_onTouchEnd` / `_onTouchCancel`: if `touchDrag.moved`, suppress `handleTapMove`, set `pinch.lastEndAt = Date.now()` (blocks synthetic click), and reset `touchDrag`. Otherwise (tap `<= 8 px`), let `handleTapMove` run normally!
- **Cleanup:** Remove all new listeners (`mousedown`, `window mousemove`, `window mouseup`) cleanly in `unbindInput()`.

### 5.4 Collapsible Health Hub & Camera Control Bar (`src/components/Hud.jsx`, `src/styles/hud.css`)

- **Collapsible Health Hub (`Vitals` in `Hud.jsx`):**
  - Persistence key: `HUD_COLLAPSED_KEY = 'archonDescent_hudCollapsed'` (`'1'` = collapsed, default `false` / expanded on fresh profiles).
  - Structure inside `<section className={\`vitals\${collapsed ? ' vitals--collapsed' : ''}\`} ...>`:
    - `<button type="button" className="vitals__toggle" data-vitals-toggle aria-expanded={!collapsed} aria-label={collapsed ? 'Expand health hub' : 'Collapse health hub'} title={collapsed ? 'Show XP, effects and party' : 'Hide to minimal HP & MP'} onClick={toggleCollapsed}>`
      - **When Collapsed:** renders compact minimal HP & MP only (`Meter` with `compact` and small text `HP 172/206`, `MP 85/85` + tiny `ChevronDown` icon) — **no XP bar, no status chips, no companion party rows/chips**.
      - **When Expanded:** renders HP & MP meters + tiny `ChevronUp` icon inside `.vitals__toggle`, followed outside `.vitals__toggle` by the existing XP bar, `.vitals__chips`, and `.party` / `.party--chips`.
    - Pointer events: `.vitals` remains `pointer-events: none` (so empty transparent space around/below the toggle still passes clicks to the dungeon canvas!), while `.vitals__toggle`, `.party__ult`, and `.party__chip--ready` set `pointer-events: auto`.
    - Styling (`src/styles/hud.css`):
      - `.vitals__toggle`: transparent background, zero border, zero padding clutter, full grid width of `.vitals`, subtle hover highlight and `:focus-visible` outline, `cursor: pointer`, `-webkit-tap-highlight-color: transparent`.
      - `.vitals--collapsed`: shrinks width to `min(8.75rem, 36vw)` on desktop and `min(8rem, 38vw)` on mobile portrait (and `min(10.5rem, 28vw)` in short landscape), reduces `.meter__label` font size to `0.62rem` (`0.6rem` in short landscape) and `.meter__track` height to `4px`, keeping total footprint tiny while preserving `min-height: 44px` on `.hud--touch .vitals--collapsed .vitals__toggle` (and naturally `~47px` height on portrait/desktop expanded `.vitals__toggle`). In **short landscape (`max-height: 520px`) expanded mode**, `.vitals__toggle` keeps the compact 2-column HP/MP height (`~24px`) so 2 companions (with manual ult buttons) + status chips stay cleanly above `.pad` with zero overlap!
- **Camera Focus / Unfocus Button inside `.zoom-controls` (`Hud.jsx`, `hud.css`):**
  - Add a fourth button to `.zoom-controls` (`role="group" aria-label="Dungeon camera and zoom"`):
    - `data-camera-focus` button with `Crosshair` icon (when Focused — highlighted with `.zoom-btn--active` cyan state) / `Move` or unlocked `Crosshair` icon (when Unfocused), `aria-pressed={focused}`, `aria-label={focused ? 'Camera focused on hero — click to unfocus and pan (Z)' : 'Camera unfocused — click to focus on hero (Z)'}`, `title={focused ? 'Unfocus camera to pan (Z)' : 'Focus camera on hero (Z)'}`.
  - Responsive `.zoom-controls` sizing (`hud.css`):
    - **Desktop (`> 720px` and not short landscape):** widen `.zoom-controls` slightly or keep tidy 2-row or compact 4-button strip (`width: 120px`? Wait: 4 buttons in 120px = 28px + 28px + 34px + 28px = 118px! Or place Focus button cleanly beside/inside at `width: 146px` right-aligned flush with `.stage__minimap` — `146px` still stays 100% clear of center dungeon!). *[Our call]* Right-align `.zoom-controls` at `width: 148px` on desktop (4 crisp buttons: `[Crosshair] [−] [100%] [+]`), `flex-direction: column` with `44×44px` buttons on portrait phone (`<= 720px`, 4 buttons × 44px = 186px tall below 84px minimap, clearing the bottom-right belt/pack strip by >200px on `360×740`!), and horizontal row left of `.stage__minimap` on short landscape (`800×360` & `667×375`: 4 × 44px = 186px wide, right edge at `78 + 12 + 8 = 98px`, left edge at `800 - 284 = 516px` and `667 - 284 = 383px` — well clear of `.vitals` even with 5 companions at `52vw` = `346px`!).
- **Controls docs (`src/game/guideData.js`, `src/pages/Settings.jsx`):**
  - Add one concise controls line documenting **`Z`** (Focus / Unfocus camera & drag to pan) alongside **`+` / `-` / `0`** (Zoom) in `Settings.jsx` `CONTROLS` and `guideData.js` `GUIDE_CONTROLS`.

---

## 6. Calls Made by Assistant (Owner May Override)

1. **Hotkey `Z` for Focus / Unfocus:** Chosen because `C`, `F`, `B`, `T`, `R`, `I`, `P`, `Q`, `E` are already assigned to gameplay actions.
2. **Dead-center Focus everywhere + Full-Floor Overview toggle:** Focus ALWAYS dead-centers on the hero (`visualX + 0.5, visualY + 0.5`) at every zoom level and screen size (including 1080p/1440p/4K monitors, with zero mid-zoom jumps). Clicking `100%` (`toggleFloorZoom()`) zooms out to full-floor fit and centers the whole 60×60 floor in Unfocused overview mode; clicking `%` again snaps back to `100%` and re-focuses dead-center on the hero.
3. **Free-cam pan bounds:** Clamped to `[-viewWidth / 2, mapWidth - viewWidth / 2]` on every screen size and zoom level so any corner tile can be brought dead-center without panning into endless void or locking axes on 1080p+ monitors.
4. **Mid-floor teleports (`combat.js` shaft ladders, `items.js` Teleport Scroll):** Re-focus immediately (`focusCamera({ immediate: true })`) so the hero never teleports off-screen while Unfocused.
5. **Short-landscape expanded `.vitals__toggle` sizing:** Portrait/desktop `.vitals__toggle` (naturally `~47px`) and collapsed `.vitals__toggle` on all touch viewports stay `>= 44px` tall, while short-landscape (`<= 520px` height) expanded `.vitals__toggle` keeps its compact 2-column HP/MP row height so 2 companions + chips never overlap `.pad`.
6. **Zoom-while-Unfocused anchor & drag threshold:** Zooming in Unfocus mode preserves screen center; an `8 px` threshold separates drag-pan from tap-to-walk, and desktop canvas shows a `grab`/`grabbing` cursor while Unfocused.

---

## 7. What's Left to the Builder

- Exact Lucide icon pairing (`ChevronUp`/`ChevronDown`, `Crosshair`/`Move` or `LocateFixed`/`Scan`) and subtle transition CSS matching `src/styles/tokens.css` and `Reduce Motion`.
- Updating existing unit tests (`tests/cameraZoom.test.mjs`) and Playwright E2E checks (`tests/hudAndZoom.mjs`) for the new dead-center Focus behavior, Unfocus drag-pan, zoom-while-unfocused anchoring, and collapsible Health Hub persistence + layout checks across `1280×800`, `360×740`, `800×360`, and `667×375`.
- Capturing visual Playwright verification screenshots (collapsed vs. expanded Health Hub with 5 companions, dead-center corner room Focus, and Unfocused panned dungeon) to inspect rendered pixels before finishing.
