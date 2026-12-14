# Collapsible Health Hub & Camera Focus / Unfocus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a click-to-collapse / click-to-expand Health Hub (collapsing to minimal HP & MP only with small text) and explicit dead-center Camera Focus / drag-to-pan Unfocus + Zoom controls synced across Web and Capacitor Android.

**Architecture:** Extend the pure math module `src/game/cameraZoom.js` with dead-center Focus (`visualX + 0.5`), full-floor overview centering, bounded Free-Cam clamping (`[-viewWidth/2, mapWidth - viewWidth/2]`), pixel-delta drag panning, and center-preserving zoom anchoring. Wire `cameraFocused` / `freeCamX` / `freeCamY` state into `DungeonEngine` (`core.js`, `render.js`, `run.js`, `generation.js`, `combat.js`, `items.js`), add guarded `8 px`-threshold mouse + 1-finger touch drag-pan and hotkey `Z` in `input.js`, and update `Hud.jsx`, `GameStage.jsx`, `hud.css`, `guideData.js`, and `Settings.jsx` with the clickable `.vitals__toggle` and 4-button camera/zoom control bar.

**Tech Stack:** React 18, Vite 6, HTML5 Canvas 2D + SVG FX layer, Capacitor Android 8.5, Node `node:test`, Playwright (`playwright-core`).

**Spec:** `docs/superpowers/specs/2026-12-14-hud-collapse-camera-focus-design.md`

## Global Constraints

- Base branch: branch `feat/hud-collapse-camera-focus` off `feat/month1-launch` (never mutate `main` directly).
- Keep `this.tileSize = 32` and `imageSmoothingEnabled = false`.
- **Dead-center Focus:** `computeCameraTarget` always centers the hero at `(visualX + 0.5 - viewWidth / 2, visualY + 0.5 - viewHeight / 2)` on every screen size (including 1080p/1440p/4K) and zoom level — zero edge clamping and zero `viewWidth >= mapWidth` mid-zoom jumps.
- **Full-floor overview (`toggleFloorZoom`):** Zooming out from `~100%` sets `minZoom` and calls `unfocusCamera({ centerFloor: true })`; clicking `%` again resets to `100%` and calls `focusCamera()`.
- **Free-cam pan bounds:** Clamped to `[-viewWidth / 2, mapWidth - viewWidth / 2]` × `[-viewHeight / 2, mapHeight - viewHeight / 2]` so any floor tile can be brought to viewport center without drifting into endless void or locking axes on wide displays.
- **Explicit Option A toggle:** Dragging only pans when `!cameraFocused`; `8 px` movement threshold separates drag-pan from tap-to-walk; hotkey `Z` toggles Focus/Unfocus (no modifier keys, no key repeat, ignored in form inputs or when modals block).
- **Collapsible Health Hub:** Persisted in `localStorage['archonDescent_hudCollapsed']` (`'1'` = collapsed, default expanded). Collapsed shows **minimal HP and MP only with small text** (hides XP, chips, companions). `.vitals` stays transparent and `pointer-events: none` on empty space; `.vitals__toggle`, `.party__ult`, and `.party__chip--ready` use `pointer-events: auto`.
- **Touch targets & zero overlaps:** Collapsed touch `.vitals__toggle`, portrait/desktop `.vitals__toggle`, and all 4 `.zoom-controls` buttons (Focus, `−`, `%`, `+`) stay `>= 44×44 px` under `.hud--touch`; short-landscape (`<= 520 px` height) expanded `.vitals__toggle` keeps compact 2-column HP/MP height so 2 companions + chips never overlap `.pad`.
- **Reduce Motion (`calmMotion()`):** Re-focusing and zooming snap immediately without lerp.

## Review Focus

1. **1080p+/4K viewport & mid-zoom `viewWidth = 60` crossing:** Focused hero stays dead-center with zero teleport jumps, and Unfocused panning stays unlocked horizontally and vertically. *(Pinned in Task 1 & Task 5 tests.)*
2. **Drag-to-pan vs. tap-to-walk / Ranger shoot & interrupted drags (outside-canvas `mouseup`, `window blur`, 2nd finger landing mid-drag, modal opening mid-drag):** Dragging `>= 8 px` in Unfocus never walks/shoots; interrupted drags always clear cleanly and never break subsequent taps or pinches. *(Pinned in Task 5 E2E tests.)*
3. **Zooming and window resizing while Unfocused:** Must keep the inspected world center anchored rather than jumping back to the hero or drifting off-map. *(Pinned in Task 1, Task 2, & Task 5 tests.)*
4. **Mid-floor teleports (`combat.js` shaft ladders & `items.js` Teleport Scroll) and floor transitions while Unfocused:** Must re-focus immediately (`focusCamera({ immediate: true })`) so the hero never lands off-screen. *(Pinned in Task 2 & Task 5 tests.)*
5. **Responsive clearance across `1280×800`, `360×740`, `800×360`, and `667×375`:** Collapsed Health Hub renders minimal HP/MP only (`>= 44 px` touch height), expanded short-landscape with 2 companions (manual ult) + chips stays `>= 8 px` clear above `.pad`, and 4-button `.zoom-controls` stays `>= 44×44 px` on touch with zero overlap against `.vitals`, `.stage__minimap`, `.pack-strip`, and `.belt`. *(Pinned in Task 5 E2E + `landscapeLayout.mjs` + `companionHud.mjs`.)*

---

### Task 1: Pure Camera Focus, Free-Pan & Zoom-Anchor Math (`cameraZoom.js`)

**Files:**
- Modify: `src/game/cameraZoom.js:1-59`
- Test: `tests/cameraZoom.test.mjs:1-102`

**Interfaces:**
- Consumes: none (pure ES module).
- Produces (`src/game/cameraZoom.js`):
  - `ZOOM_DEFAULT`, `ZOOM_MAX`, `ZOOM_MIN_FLOOR`, `ZOOM_MIN_CAP`, `computeMinZoom`, `clampZoom`, `computeViewTiles`, `screenToTile`, `pinchZoomValue` *(existing)*
  - `computeCameraTarget(visualX, visualY, viewWidth, viewHeight) -> { camX, camY }` *(always dead-center on tile center `visualX + 0.5, visualY + 0.5`)*
  - `computeFloorCenterCamera(viewWidth, viewHeight, mapWidth, mapHeight) -> { camX, camY }`
  - `clampFreeCamera(camX, camY, viewWidth, viewHeight, mapWidth, mapHeight) -> { camX, camY }`
  - `panCameraByPixels(camX, camY, dxPx, dyPx, { tileSize, zoom, viewWidth, viewHeight, mapWidth, mapHeight }) -> { camX, camY }`
  - `zoomAnchoredCamera(camX, camY, oldViewWidth, oldViewHeight, newViewWidth, newViewHeight, mapWidth, mapHeight) -> { camX, camY }`

- [ ] **Step 1: Update `tests/cameraZoom.test.mjs` with failing tests for dead-center Focus, floor overview, bounded Free-Cam pan, and zoom anchoring**

Update the `computeCameraTarget` test and add 4 new tests asserting:
- `computeCameraTarget(1, 1, 40, 25)` returns `{ camX: -18.5, camY: -11 }` (corner room dead-center, unclamped); `computeCameraTarget(30, 30, 40, 25)` returns `{ camX: 10.5, camY: 18 }`; `computeCameraTarget(2, 2, 80, 45)` (1440p monitor where `viewWidth > mapWidth`) STILL returns `{ camX: -37.5, camY: -20 }` (no mid-zoom/1080p snap).
- `computeFloorCenterCamera(80, 65, 60, 60)` returns `{ camX: -10, camY: -2.5 }`.
- `clampFreeCamera` clamps to `[-viewWidth / 2, mapWidth - viewWidth / 2]` × `[-viewHeight / 2, mapHeight - viewHeight / 2]` on both normal (`40×25`) and wide (`80×65` on 1440p/4K) viewports — verifying both map center and `(0, 0)` / `(59, 59)` corner tiles stay inside bounds and panning never locks on wide monitors.
- `panCameraByPixels(10, 10, 64, -32, { tileSize: 32, zoom: 2, viewWidth: 20, viewHeight: 12.5, mapWidth: 60, mapHeight: 60 })` shifts by `(-1, +0.5)` tiles → `{ camX: 9, camY: 10.5 }` (grab-and-drag direction) and clamps extremes cleanly.
- `zoomAnchoredCamera(10, 15, 40, 25, 20, 12.5, 60, 60)` preserves center `(30, 27.5)` → `{ camX: 20, camY: 21.25 }` and clamps safely if zoomed out from a corner.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/cameraZoom.test.mjs`  
Expected: FAIL (missing exports `computeFloorCenterCamera`, `clampFreeCamera`, `panCameraByPixels`, `zoomAnchoredCamera`, and `computeCameraTarget` still clamps to `0`).

- [ ] **Step 3: Implement the pure camera functions in `src/game/cameraZoom.js`**

Update `computeCameraTarget` and export `computeFloorCenterCamera`, `clampFreeCamera`, `panCameraByPixels`, and `zoomAnchoredCamera` per the Interfaces block (handling non-finite inputs safely).

- [ ] **Step 4: Run unit tests to verify GREEN**

Run: `node --test tests/cameraZoom.test.mjs; npm test`  
Expected: PASS (0 failures, syntax OK).

- [ ] **Step 5: Commit**

```powershell
git add src/game/cameraZoom.js tests/cameraZoom.test.mjs
git commit -m "feat(camera): dead-center Focus math, bounded free-pan, and zoom anchor helpers"
```

---

### Task 2: Engine Focus / Unfocus State, Renderer Anchor & Lifecycle Resets

**Files:**
- Modify: `src/game/core.js:1-15, 70-85, 134-208, 456-530`
- Modify: `src/game/render.js:1-45`
- Modify: `src/game/run.js:24-36, 475-492, 650-670`
- Modify: `src/game/generation.js:55-65`
- Modify: `src/game/combat.js:1600-1610`
- Modify: `src/game/items.js:455-466`
- Test: `tests/cameraFocus.test.mjs` (create)

**Interfaces:**
- Consumes: `computeCameraTarget`, `computeFloorCenterCamera`, `clampFreeCamera`, `panCameraByPixels`, `zoomAnchoredCamera`, `computeViewTiles`, `ZOOM_DEFAULT` (`src/game/cameraZoom.js`).
- Produces on `DungeonEngine`:
  - `this.cameraFocused` (`boolean`, default `true`), `this.freeCamX` (`number | null`), `this.freeCamY` (`number | null`)
  - `focusCamera({ immediate = false } = {}) -> boolean`
  - `unfocusCamera({ centerFloor = false } = {}) -> boolean`
  - `toggleCameraFocus(opts = {}) -> boolean`
  - `panCamera(dxCanvasPx, dyCanvasPx) -> boolean`
  - `toggleFloorZoom(opts = {}) -> number` (zoom-out enters centered floor overview via `unfocusCamera({ centerFloor: true })`; zoom-back to `100%` re-focuses hero via `focusCamera(opts)`)
  - `hud.cameraFocused` (`boolean`) in `emitHud()`

- [ ] **Step 1: Write failing unit test `tests/cameraFocus.test.mjs`**

Test via lightweight engine harness (calling real `DungeonEngine.prototype` / `renderMethods` methods without DOM/Chrome):
- `focusCamera` / `unfocusCamera` / `toggleCameraFocus`: toggling from Focused to Unfocused seeds `freeCamX`/`freeCamY` from current `camX`/`camY`; `panCamera` shifts `freeCamX`/`freeCamY`/`camX`/`camY` ONLY when `!cameraFocused` (returns `false` and no-ops when `cameraFocused === true`).
- `render()` in Focused mode places `camX = player.visualX + 0.5 - viewWidth / 2`, `camY = player.visualY + 0.5 - viewHeight / 2` (even at corner `(1, 1)` on a `60×60` map).
- `render()` in Unfocused mode keeps `camX === freeCamX` even when `player.visualX` moves, AND when `zoom` changes from `1.0` to `2.0` keeps the inspected world center `(freeCamX + viewWidth/2, freeCamY + viewHeight/2)` anchored instead of snapping back to the hero.
- `toggleFloorZoom()`: from `1.0` sets `targetZoom = minZoom`, sets `cameraFocused = false`, and centers `freeCamX`/`freeCamY` at `computeFloorCenterCamera(...)`; calling `toggleFloorZoom()` again returns `targetZoom = 1.0` and `cameraFocused = true`.
- `resizeCanvas()` while Unfocused re-anchors `freeCamX`/`freeCamY` to the new canvas dimensions cleanly.
- Mid-floor teleports (`combat.js` shaft ladder + `items.js` Teleport Scroll) and `generation.js` floor setup re-lock `cameraFocused = true` (asserted via static or direct unit check + live E2E in Task 5).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/cameraFocus.test.mjs`  
Expected: FAIL (`focusCamera` / `unfocusCamera` / `panCamera` not defined on `DungeonEngine.prototype`).

- [ ] **Step 3: Implement engine camera focus/pan state, renderer branch, and lifecycle resets**

- In `src/game/core.js`:
  - Import `computeCameraTarget`, `computeFloorCenterCamera`, `clampFreeCamera`, `panCameraByPixels`, `zoomAnchoredCamera` from `./cameraZoom.js`.
  - Initialize `this.cameraFocused = true; this.freeCamX = null; this.freeCamY = null;` in constructor.
  - Implement `focusCamera`, `unfocusCamera`, `toggleCameraFocus`, `panCamera`, update `toggleFloorZoom` (zoom-out calls `setZoom(minZ, opts)` then `unfocusCamera({ centerFloor: true })`; zoom-back calls `setZoom(ZOOM_DEFAULT, opts)` then `focusCamera(opts)`), update `resizeCanvas` (preserve `prevViewW`/`prevViewH` and re-anchor `freeCamX`/`freeCamY` via `zoomAnchoredCamera` when `!this.cameraFocused`), and include `cameraFocused: !!this.cameraFocused` in `emitHud()`.
  - Also update `setZoom(value, { immediate })`: when `!this.cameraFocused` and `immediate || calmMotion()`, re-anchor `freeCamX`/`freeCamY` immediately using `zoomAnchoredCamera` so immediate pinch-to-zoom while Unfocused stays dead-anchored on the inspected room!
- In `src/game/render.js:19-42`:
  - Capture `prevView = computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, prevZoom)` before computing new `view`.
  - If `this.cameraFocused !== false`: compute `{ camX: targetCamX, camY: targetCamY } = computeCameraTarget(this.player.visualX, this.player.visualY, this.viewWidth, this.viewHeight)` and snap/lerp as before.
  - Else (Unfocused): if `this.freeCamX === null || this.freeCamY === null`, seed from `this.camX`/`this.camY` or `computeCameraTarget`; if `zoomingNow`, anchor via `zoomAnchoredCamera(this.freeCamX, this.freeCamY, prevView.viewWidth, prevView.viewHeight, this.viewWidth, this.viewHeight, this.mapWidth, this.mapHeight)`; clamp via `clampFreeCamera`; set `this.camX = this.freeCamX; this.camY = this.freeCamY;`.
- In `src/game/run.js` (`initNewPlayer`, `returnToTitle`, `resumeRun`), `src/game/generation.js:60`, `src/game/combat.js:1604` (vertical shaft), and `src/game/items.js:460` (Teleport Scroll): call `if (this.focusCamera) this.focusCamera({ immediate: true });` alongside `this.camX = null; this.camY = null;`.

- [ ] **Step 4: Run tests to verify GREEN**

Run: `node --test tests/cameraFocus.test.mjs tests/cameraZoom.test.mjs; npm test`  
Expected: PASS (0 failures, syntax OK).

- [ ] **Step 5: Commit**

```powershell
git add src/game/core.js src/game/render.js src/game/run.js src/game/generation.js src/game/combat.js src/game/items.js tests/cameraFocus.test.mjs
git commit -m "feat(camera): add Focus/Unfocus engine state, center-anchored zoom, and teleport resets"
```

---

### Task 3: Canvas Drag-to-Pan (Mouse + 1-Finger Touch), Hotkey `Z` & Cursor Cue

**Files:**
- Modify: `src/game/input.js:1-20, 95-130, 170-265`
- Modify: `src/components/GameStage.jsx:1-28`
- Modify: `src/styles/hud.css:1-15`

**Interfaces:**
- Consumes: `this.cameraFocused`, `this.toggleCameraFocus()`, `this.panCamera(dxCanvasPx, dyCanvasPx)` (`src/game/core.js`), `hud.cameraFocused` (`src/bridge/store.js`).
- Produces:
  - Hotkey `Z` (`e.code === 'KeyZ'`, no modifiers/repeat, unblocked) toggles Focus/Unfocus.
  - Mouse drag (`mousedown` on canvas + `window mousemove`/`mouseup`, `>= 8 px` threshold) and 1-finger touch drag (`>= 8 px` threshold, yields cleanly to 2-finger pinch) pan the canvas ONLY while `!this.cameraFocused`, suppressing trailing tap-to-walk / synthetic click.
  - `.stage[data-camera="free"]` attribute on `GameStage` driving `cursor: grab` / `cursor: grabbing` on `.stage__canvas`.

- [ ] **Step 1: Add `Z` hotkey and guarded mouse + 1-finger touch drag-to-pan in `src/game/input.js`**

- Define `DRAG_THRESHOLD_PX = 8`.
- In `_onKeyDown`: add `else if (e.code === 'KeyZ' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { e.preventDefault(); this.toggleCameraFocus(); }` alongside the zoom keys (note: runs when `this.player && !this.ui.isBlocking()`, even during animations so toggling camera feels instant).
- Mouse drag state `mouseDrag = { active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0, lastEndAt: 0 }`:
  - `_onMouseDown`: ignore if `e.button !== 0 || !this.player || this.ui.isBlocking() || this.cameraFocused`; start `mouseDrag`.
  - `_onWindowMouseMove`: if `!mouseDrag.active`, return; if `!this.player || this.ui.isBlocking() || this.cameraFocused`, reset `mouseDrag.active = false; mouseDrag.moved = false;` and return; check `Math.hypot(e.clientX - mouseDrag.startX, e.clientY - mouseDrag.startY) >= DRAG_THRESHOLD_PX` to set `mouseDrag.moved = true`; when `moved`, scale `(dx, dy)` by `(canvas.width / rect.width, canvas.height / rect.height)` and call `this.panCamera(dxCanvas, dyCanvas)`.
  - `_onWindowMouseUp` and `_onBlur`: if `mouseDrag.moved`, set `mouseDrag.lastEndAt = Date.now()`; reset `mouseDrag.active = false; mouseDrag.moved = false;` and also reset `touchDrag` on `_onBlur`.
  - `_onClick`: return early if `Date.now() - mouseDrag.lastEndAt < 250` (in addition to existing `pinch.lastEndAt < 400`).
- Touch 1-finger drag state `touchDrag = { active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0 }`:
  - In `_onTouchStart`: when `touches.length >= 2`, cancel `touchDrag.active = false; touchDrag.moved = false;` and start pinch as before. When `touches.length === 1 && !pinch.active && !this.cameraFocused`, initialize `touchDrag`.
  - In `_onTouchMove`: if `pinch.active`, handle pinch as before. Else if `touchDrag.active && touches.length === 1`: if `!this.player || this.ui.isBlocking() || this.cameraFocused`, cancel `touchDrag`; otherwise check `>= DRAG_THRESHOLD_PX`, set `touchDrag.moved = true`, `e.preventDefault()`, scale delta by canvas/rect ratio, and call `this.panCamera(dxCanvas, dyCanvas)`.
  - In `_onTouchEnd` / `_onTouchCancel`: if `touchDrag.moved`, `e.preventDefault()`, set `pinch.lastEndAt = Date.now()`, clear `touchDrag`, and return without calling `handleTapMove`! Always clear `touchDrag.active = false; touchDrag.moved = false` when `remaining === 0`.
- Bind `mousedown` on `this.canvas` and `mousemove`/`mouseup` on `window`; remove all three cleanly in `unbindInput()`.

- [ ] **Step 2: Add `data-camera` attribute to `src/components/GameStage.jsx` and grab cursor CSS in `src/styles/hud.css`**

- In `src/components/GameStage.jsx`: read `const cameraFocused = useStore(s => (s.hud ? s.hud.cameraFocused !== false : true));` and render `<div className={...} data-camera={cameraFocused ? 'focused' : 'free'} aria-hidden={!active}>`.
- In `src/styles/hud.css`: add `.stage[data-camera="free"] .stage__canvas { cursor: grab; }` and `.stage[data-camera="free"] .stage__canvas:active { cursor: grabbing; }`.

- [ ] **Step 3: Run syntax check, unit tests & build**

Run: `npm test; npm run build`  
Expected: PASS (0 failures, clean Vite bundle).

- [ ] **Step 4: Commit**

```powershell
git add src/game/input.js src/components/GameStage.jsx src/styles/hud.css
git commit -m "feat(input): add Unfocus drag-to-pan (mouse/touch), Z hotkey, and grab cursor cue"
```

---

### Task 4: Collapsible Health Hub (`Vitals`), 4-Button Camera Bar & Controls Docs

**Files:**
- Modify: `src/components/Hud.jsx:1-15, 235-340`
- Modify: `src/styles/hud.css:45-105, 263-280, 309-350`
- Modify: `src/game/guideData.js:22-56`
- Modify: `src/pages/Settings.jsx:25-35`

**Interfaces:**
- Consumes: `hud.cameraFocused`, `hud.zoom`, `hud.zoomMin`, `hud.zoomMax`, `hud.zoomIsFit` (`store.js`), `engine.toggleCameraFocus()`, `engine.zoomBy()`, `engine.toggleFloorZoom()` (`core.js`).
- Produces:
  - `HUD_COLLAPSED_KEY = 'archonDescent_hudCollapsed'` persisted toggle inside `Vitals` (`button.vitals__toggle[data-vitals-toggle][aria-expanded]`).
  - `.vitals.vitals--collapsed` showing minimal HP & MP only with small text (hiding XP bar, `.vitals__chips`, and `.party`).
  - Focus/Unfocus button (`button.zoom-btn.zoom-btn--focus[data-camera-focus][aria-pressed]`) inside `.zoom-controls`.

- [ ] **Step 1: Update `Vitals` and `ZoomControls` in `src/components/Hud.jsx`**

- Import `ChevronDown`, `ChevronUp`, `Crosshair`, `Move` from `lucide-react`.
- In `Vitals({ hud })`:
  - Read initial `collapsed` state from `localStorage.getItem('archonDescent_hudCollapsed') === '1'` (inside `try/catch`).
  - `toggleCollapsed`: flips state and writes `'1'` / `'0'` to `localStorage` (inside `try/catch`).
  - Render `<section className={\`vitals\${collapsed ? ' vitals--collapsed' : ''}\`} aria-label={...} style={{ '--cls': hud.color }}>`:
    - `<button type="button" className="vitals__toggle" data-vitals-toggle aria-expanded={!collapsed} aria-label={collapsed ? 'Expand health hub' : 'Collapse health hub'} title={collapsed ? 'Expand XP, effects and party' : 'Collapse to minimal HP and MP'} onClick={toggleCollapsed}>`
      - Inside button: `<div className="vitals__bars"><Meter label="HP" ... compact /><Meter label="MP" ... compact /></div><span className="vitals__chevron" aria-hidden="true">{collapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}</span>`
    - Only when `!collapsed`: render XP `Meter`, conditional `.vitals__chips`, and conditional `.party`.
- In `ZoomControls({ hud })`:
  - `const focused = hud.cameraFocused !== false;`
  - Update container `aria-label="Dungeon camera and zoom"`.
  - Render `<button type="button" className={\`zoom-btn zoom-btn--focus\${focused ? ' zoom-btn--active' : ''}\`} data-camera-focus aria-pressed={focused} onClick={() => engine && engine.toggleCameraFocus()} aria-label={focused ? 'Camera focused on hero — click to unfocus and pan (Z)' : 'Camera unfocused — click to focus on hero (Z)'} title={focused ? 'Unfocus camera to pan (Z)' : 'Focus camera on hero (Z)'}>{focused ? <Crosshair size={15} aria-hidden="true" /> : <Move size={15} aria-hidden="true" />}</button>` as the first button inside `.zoom-controls` ahead of `−`, `{zoom}%`, and `+`.

- [ ] **Step 2: Style `.vitals__toggle`, `.vitals--collapsed`, and 4-button `.zoom-controls` in `src/styles/hud.css`**

- `.vitals__toggle`: `pointer-events: auto; display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 0.3rem; width: 100%; padding: 0; margin: 0; background: transparent; border: 0; border-radius: var(--r-control); text-align: left; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent;` with subtle hover tint (`rgba(15, 23, 42, 0.32)`) and `:focus-visible` cyan outline; `.vitals__bars { display: grid; gap: 0.24rem; min-width: 0; }` and `.vitals__chevron { color: var(--muted); display: inline-grid; place-items: center; }`.
- `.hud .vitals.vitals--collapsed`:
  - Desktop: `width: min(8.75rem, 36vw); gap: 0;`
  - Minimal small text & slim tracks inside `.vitals--collapsed`: `.vitals--collapsed .vitals__bars { gap: 2px; }`, `.vitals--collapsed .meter { gap: 1px; }`, `.vitals--collapsed .meter__label { font-size: 0.62rem; line-height: 1.05; }`, `.vitals--collapsed .meter--compact .meter__track { height: 4px; }`.
  - Touch collapsed target: `.hud--touch .vitals--collapsed .vitals__toggle { min-height: 44px; padding: 0.2rem 0.15rem; }` so tapping back open is always `>= 44 px`!
- Portrait (`@media (max-width: 720px)`): `.hud .vitals.vitals--collapsed { width: min(8.25rem, 38vw); }`.
- Short landscape (`@media (max-height: 520px) and (orientation: landscape)`):
  - `.vitals__toggle { grid-column: 1 / -1; }` and `.vitals__bars { grid-template-columns: 1fr 1fr; gap: 0.2rem 0.45rem; }` so expanded HP+MP stays on 1 compact row (~22 px tall, zero overlap with `.pad` even with 2 companions + manual ult + chips!).
  - `.hud .vitals.vitals--collapsed { width: min(10.5rem, 30vw); }` with `.vitals--collapsed .vitals__bars { grid-template-columns: 1fr; gap: 2px; }` and `.hud--touch .vitals--collapsed .vitals__toggle { min-height: 44px; }` so collapsed short-landscape is tiny horizontally AND `>= 44 px` tall on touch!
- `.zoom-controls`: widen desktop width from `120px` to `148px` (accommodates 4 crisp buttons flush right below the minimap); portrait phone stays `flex-direction: column; width: auto;` (`44×44 px` touch buttons); short landscape stays `flex-direction: row; width: auto;` to the left of the minimap (`4 × 44 px` touch buttons, clear of `.vitals`).

- [ ] **Step 3: Document camera Focus/Unfocus & Zoom shortcuts in `src/game/guideData.js` and `src/pages/Settings.jsx`**

- Add concise camera/zoom entries to `GUIDE_CONTROLS.pc` (`Z` Focus/Unfocus + drag to pan, `+/- / 0 / Wheel` Zoom) and `GUIDE_CONTROLS.android` (`Camera Bar / Pinch` Focus/Unfocus, drag to pan, pinch to zoom), and add `['Camera & zoom', 'Z focus/unfocus (drag to pan) · + / - / 0 or wheel to zoom']` to `Settings.jsx` `CONTROLS`.

- [ ] **Step 4: Run tests & build check**

Run: `npm test; npm run build`  
Expected: PASS (0 failures, clean Vite bundle).

- [ ] **Step 5: Commit**

```powershell
git add src/components/Hud.jsx src/styles/hud.css src/game/guideData.js src/pages/Settings.jsx
git commit -m "feat(hud): collapsible minimal HP/MP Health Hub and Focus/Unfocus camera bar button"
```

---

### Task 5: End-to-End Playwright Verification (`tests/hudAndZoom.mjs`), Full Regression Suites, Visual Screenshot Inspection & Capacitor Android Sync

**Files:**
- Modify: `tests/hudAndZoom.mjs:1-408`
- Sync: `dist/` & `android/app/src/main/assets/public/` via `npm run cap:sync`

**Interfaces:**
- Consumes: `window.game`, `[data-vitals-toggle]`, `[data-camera-focus]`, `.vitals--collapsed`, `.stage[data-camera="free"]`.
- Produces: complete passing Playwright E2E coverage across Desktop (`1280×800`), 1080p (`1920×1080`), Portrait (`360×740`), and Short Landscape (`800×360`, `667×375`), plus visually inspected verification screenshots in scratch.

- [ ] **Step 1: Extend `tests/hudAndZoom.mjs` to cover all new Collapsible Health Hub & Camera Focus/Unfocus behaviors**

Update and add assertions covering every Review Focus item:
1. **Collapsible Health Hub:**
   - Starts expanded (HP, MP, XP, chips, companions visible; `.vitals` transparent & `pointer-events: none` on non-toggle empty space; `.party__ult` clickable).
   - Clicking `[data-vitals-toggle]` collapses to `.vitals--collapsed` (`aria-expanded="false"`): HP & MP remain visible with small compact text, XP/chips/party are hidden, bounding height shrinks dramatically (`< 70 px`), and `localStorage['archonDescent_hudCollapsed'] === '1'` persists across reload.
   - Clicking `[data-vitals-toggle]` again expands back (`aria-expanded="true"`), restoring XP, chips, and companions cleanly.
2. **Dead-center Focus (including corner room & `1920×1080` viewport):**
   - Place player at corner `(2, 2)` on `1280×800` and `1920×1080`: verify Focused camera puts `(player.visualX + 0.5) - camX === viewWidth / 2` and `(player.visualY + 0.5) - camY === viewHeight / 2` (exact pixel center, no map-edge clamping!).
   - Zoom smoothly across `67%` (`viewWidth = 60` on `1280×800`): verify hero stays dead-center with zero teleport jump!
3. **Explicit Unfocus, Drag-to-Pan & Zoom Anchor:**
   - Clicking `[data-camera-focus]` or pressing `Z` toggles `cameraFocused === false` (`data-camera="free"`, `aria-pressed="false"`).
   - Mouse drag `>= 40 px` on canvas shifts `camX`/`camY` smoothly AND does **not** move `player.x`/`player.y` or queue `player.path`.
   - Short click (`< 8 px`) on an adjacent floor tile while Unfocused walks the player WITHOUT re-locking `cameraFocused`.
   - Zooming in/out while Unfocused keeps the inspected screen center `(camX + viewWidth/2, camY + viewHeight/2)` anchored.
   - Dragging while `mouseup` fires outside canvas / on `window blur` cleanly clears drag state (next tap walks normally).
   - Clicking `[data-camera-focus]` / pressing `Z` again re-locks `cameraFocused === true` and snaps dead-center onto the hero.
   - Clicking `%` (`toggleFloorZoom()`) zooms out to full-floor centered overview (`cameraFocused === false`); clicking `%` again restores `100%` and `cameraFocused === true`.
   - Using Teleport Scroll / descending stairs (`generateLevel`) while Unfocused resets `cameraFocused === true` onto the hero.
4. **Touch 1-Finger Drag-Pan vs. 2-Finger Pinch & Responsive Zero-Overlap Layouts (`360×740`, `800×360`, `667×375`):**
   - Mobile `360×740` Unfocused: 1-finger drag `>= 30 px` pans camera without moving player; adding a 2nd finger mid-drag smoothly transitions to pinch zoom without moving player.
   - `360×740`, `800×360`, and `667×375` (with 5 companions, AND `800×360` with 2 companions + manual ult + status chips + bounty + pack): verify zero overlaps between `.topbar__where`, `.vitals` (both expanded and collapsed), `.pad`, `.stage__minimap`, `.zoom-controls` (all 4 buttons `>= 44×44 px` on touch), `.pack-strip`, and `.belt`, and collapsed touch `.vitals__toggle` height `>= 44 px`!

- [ ] **Step 2: Run full test & regression suite + Capacitor Android sync + dist verification**

Run:
- `npm test`
- `node scripts/ci-smoke.mjs tests/hudAndZoom.mjs tests/landscapeLayout.mjs tests/companionHud.mjs`
- `npm run test:smoke`
- `npm run cap:sync`
- `npm run verify:dist`
Expected: ALL commands exit 0 with 0 failures and 0 console/page errors.

- [ ] **Step 3: Capture & visually inspect Playwright verification screenshots (scratch)**

Capture desktop (`1280×800`) and mobile (`360×740`) screenshots into conversation scratch showing:
1. Expanded vs. Collapsed Health Hub with 5 companions (confirming left dungeon is cleared!)
2. Corner-room hero dead-centered under Focus mode
3. Unfocused panned dungeon view with 4-button camera/zoom bar
Inspect each screenshot with `read_file` to verify crisp visual polish.

- [ ] **Step 4: Commit**

```powershell
git add tests/hudAndZoom.mjs
git commit -m "test(hud,camera): verify collapsible Health Hub, dead-center Focus, Unfocus pan, and mobile layouts"
```
