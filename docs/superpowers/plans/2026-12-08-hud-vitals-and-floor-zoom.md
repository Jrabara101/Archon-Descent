# Transparent Vitals HUD & Dungeon Floor Zoom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the opaque top-left vitals card with sleek, click-through transparent HP/MP/XP bars tucked under the depth header, and add smooth whole-floor camera zoom (full-floor fit up to 2×) synced across the website and Capacitor Android APK.

**Architecture:** Extract pure zoom/camera math into `src/game/cameraZoom.js` so clamping, full-floor fit, map centering, and pointer-to-tile inverse mapping are unit-tested independently. Wire camera zoom state into `DungeonEngine` (`core.js`), scale world rendering, lighting, and SVG skill FX in lockstep (`render.js`, `skills.js`), add pinch/wheel/keyboard zoom inputs (`input.js`), and update the HUD (`Hud.jsx`, `hud.css`, `components.css`) with transparent click-through vitals and responsive zoom controls.

**Tech Stack:** React 18, Vite 6, HTML5 Canvas 2D + SVG FX layer, Capacitor Android 8.5, Node `node:test`, Playwright (`playwright-core`).

**Spec:** `docs/superpowers/specs/2026-12-07-hud-vitals-and-floor-zoom-design.md`

## Global Constraints

- Both the website and the Android debug APK share the same `src/` build (synced via `npm run cap:sync`).
- Keep `this.tileSize = 32` unchanged; pixel art stays crisp (`imageSmoothingEnabled = false`).
- Zoom range: `[getMinZoom(), 2.0]`, where `getMinZoom()` fits the full `60 × 60` floor inside the canvas with ~94% margin, clamped to `[0.15, 0.5]`; default zoom is `1.0`.
- `.vitals` has no card background, no border, no backdrop-filter, no padding box, no `.vitals__head` class/level header, and `pointer-events: none` (interactive companion buttons keep `pointer-events: auto`).
- Preserve existing layout guarantees: zero overlap between `.topbar`, `.vitals`, `.pad`, `.stage__minimap`, `.zoom-controls`, `.pack-strip`, and `.belt` across desktop (`1280×800`), phone portrait (`360×740`, `390×844`), and short landscape (`800×360`, `667×375`); all touch controls `>= 44×44px`; `.topbar` keeps exactly 2 `.icon-btn` elements; vitals `<= 34%` viewport height on `360×740` with 5 companions; `.party__row--sulking` retains `border-left-color: rgb(180, 84, 84)`.
- Respect Reduce Motion (`calmMotion()`): zoom transitions snap immediately instead of lerping.

## Review Focus

1. **Window resize / orientation rotation while zoomed out:** `resizeCanvas()` changes `getMinZoom()`; zoom and `targetZoom` must re-clamp so the canvas never gets stuck outside valid bounds or displays stale `viewWidth`/`viewHeight`. (Covered by Task 2 unit & integration tests.)
2. **Pinch-to-zoom release triggering tap-to-walk or synthetic click:** Lifting two fingers sequentially fires `touchend` with 1 remaining touch and then 0 touches, and WebViews may fire a synthetic `click`; tap-to-walk must stay suppressed until all fingers lift plus a short click guard window. (Covered by Task 3 tests.)
3. **Screen-space particles & lighting under zoom:** `screenflash` / `levelUpShatter` particles must cover 100% of the viewport regardless of zoom, and `lightCanvas` gradients must scale & align without darkening explored rooms (`fog === 1`) at full-floor fit. (Covered by Task 2 tests.)
4. **Companion ultimate buttons inside click-through `.vitals`:** Setting `pointer-events: none` on `.vitals` must NOT block clicking/tapping `.party__ult` or `.party__chip--ready`, while empty space over `.vitals` passes clicks straight through to `.stage__canvas`. (Covered by Task 4 tests.)
5. **5-companion phone layouts (`360×740` portrait & `667×375` landscape) with `.zoom-controls`:** Zoom buttons must never overlap `.vitals`, `.stage__minimap`, `.pack-strip`, or `.belt`, and must keep `>= 44×44px` hit targets under `.hud--touch`. (Covered by Task 4 + existing `tests/companionHud.mjs` & `tests/landscapeLayout.mjs`.)

---

### Task 1: Pure Camera Zoom Math Module

**Files:**
- Create: `src/game/cameraZoom.js`
- Test: `tests/cameraZoom.test.mjs`

**Interfaces:**
- Consumes: none (pure ES module)
- Produces:
  - `ZOOM_DEFAULT = 1`, `ZOOM_MAX = 2`, `ZOOM_MIN_FLOOR = 0.15`, `ZOOM_MIN_CAP = 0.5`
  - `computeMinZoom(canvasW, canvasH, mapW, mapH, tileSize) -> number`
  - `clampZoom(value, minZoom, maxZoom = ZOOM_MAX) -> number`
  - `computeViewTiles(canvasW, canvasH, tileSize, zoom) -> { viewWidth, viewHeight }`
  - `computeCameraTarget(visualX, visualY, viewWidth, viewHeight, mapWidth, mapHeight) -> { camX, camY }`
  - `screenToTile({ clientX, clientY, rect, canvasW, canvasH, camX, camY, tileSize, zoom, mapWidth, mapHeight }) -> { x, y } | null`
  - `pinchZoomValue(startZoom, startDist, currentDist, minZoom, maxZoom = ZOOM_MAX) -> number`

- [ ] **Step 1: Write the failing unit test `tests/cameraZoom.test.mjs`**

Test cases to assert:
- `computeMinZoom` fits a 60×60×32 (1920×1920) floor into desktop `1280×800` (`~0.3917`), portrait `360×740` (`~0.17625`), and landscape `800×360` (`~0.17625`), clamps tiny viewports at `0.15`, and caps huge viewports at `0.5`.
- `clampZoom` clamps below `minZoom`, above `2.0`, and defaults non-finite input to `1`.
- `computeCameraTarget` centers the map `(mapSize - viewSize) / 2` whenever `viewSize >= mapSize` (zoomed out to whole floor) and clamps to `[0, mapSize - viewSize]` around `visualX`/`visualY` otherwise.
- `screenToTile` maps canvas clicks accurately at `zoom = 1`, `zoom = 2`, and `zoom = 0.35` (including negative centered `camX`/`camY`), returning `null` for clicks outside `[0, mapWidth) × [0, mapHeight)`.
- `pinchZoomValue` scales proportionally with finger distance, clamps to `[minZoom, maxZoom]`, and safely returns clamped `startZoom` when `startDist <= 0`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/cameraZoom.test.mjs`
Expected: FAIL with module not found for `../src/game/cameraZoom.js`.

- [ ] **Step 3: Implement `src/game/cameraZoom.js`**

Export `ZOOM_DEFAULT`, `ZOOM_MAX`, `ZOOM_MIN_FLOOR`, `ZOOM_MIN_CAP`, `computeMinZoom`, `clampZoom`, `computeViewTiles`, `computeCameraTarget`, `screenToTile`, `pinchZoomValue`.

- [ ] **Step 4: Run test and full unit suite**

Run: `node --test tests/cameraZoom.test.mjs && npm test`
Expected: PASS (all unit tests pass + syntax check passes with 29 engine modules).

- [ ] **Step 5: Commit**

Commit `src/game/cameraZoom.js` and `tests/cameraZoom.test.mjs`.

---

### Task 2: Engine Zoom State, Renderer Transform, Lighting & SVG FX Sync

**Files:**
- Modify: `src/game/core.js:70-145, 389-453`
- Modify: `src/game/render.js:8-35, 415-494, 546-578`
- Modify: `src/game/skills.js:156-160`
- Test: `tests/cameraZoom.test.mjs` (extend with SVG transform helper check if needed) + `tests/hudAndZoom.mjs` (Playwright E2E created in Task 4, verified against renderer & FX)

**Interfaces:**
- Consumes: `src/game/cameraZoom.js` (`ZOOM_DEFAULT`, `ZOOM_MAX`, `computeMinZoom`, `clampZoom`, `computeViewTiles`, `computeCameraTarget`)
- Produces on `DungeonEngine`:
  - `this.zoom`, `this.targetZoom`, `this.maxZoom`
  - `getMinZoom() -> number`
  - `setZoom(value, { immediate = false } = {}) -> number`
  - `zoomBy(factor, opts) -> number`
  - `resetZoom(opts) -> number`
  - `toggleFloorZoom(opts) -> number`
  - `hud.zoom` (integer percent, e.g., `100`), `hud.zoomMin` (integer percent), `hud.zoomMax` (integer percent), `hud.zoomIsFit` (boolean)
  - `syncSkillFXCamera(ox, oy, zoom = 1, shakeX = 0, shakeY = 0)`

- [ ] **Step 1: Add engine zoom API & `resizeCanvas()` re-clamping in `src/game/core.js`**

Initialize `this.zoom = ZOOM_DEFAULT`, `this.targetZoom = ZOOM_DEFAULT`, `this.maxZoom = ZOOM_MAX`, `this._lastHudZoomPct = 100` before `this.resizeCanvas()`.
In `resizeCanvas()`, compute `minZoom = this.getMinZoom()`, re-clamp `this.zoom` and `this.targetZoom`, set `viewWidth` / `viewHeight` via `computeViewTiles(...)`, and emit HUD if rounded zoom changed.
Implement `getMinZoom()`, `setZoom(value, { immediate = false } = {})`, `zoomBy(factor, opts)`, `resetZoom(opts)`, and `toggleFloorZoom(opts)` (snapping `this.zoom` immediately when `immediate || this.calmMotion()`, and calling `this.emitHud()` only when rounded zoom % changes while `this.player` exists).
Expose `zoom: Math.round((this.targetZoom || 1) * 100)`, `zoomMin: Math.round(this.getMinZoom() * 100)`, `zoomMax: Math.round(this.maxZoom * 100)`, and `zoomIsFit: Math.abs((this.targetZoom || 1) - this.getMinZoom()) <= 0.02` in `emitHud()`.

- [ ] **Step 2: Update `src/game/skills.js` `syncSkillFXCamera`**

Change signature to `syncSkillFXCamera(ox, oy, zoom = 1, shakeX = 0, shakeY = 0)` and set `this.fxWorld.setAttribute('transform', \`translate(${shakeX} ${shakeY}) scale(${zoom}) translate(${ox} ${oy})\`)`.

- [ ] **Step 3: Update `src/game/render.js` for zoom transform, centering, lighting & screen-space particles**

- Lerp `this.zoom` toward `this.targetZoom` (snap if `this.calmMotion()` or `Math.abs(diff) < 0.001`).
- Recompute `this.viewWidth` and `this.viewHeight` via `computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, this.zoom)`.
- Compute `{ camX: targetCamX, camY: targetCamY }` via `computeCameraTarget(...)` so zoomed-out full-floor views center cleanly.
- Apply `this.ctx.translate(shakeX, shakeY); this.ctx.scale(this.zoom, this.zoom);` and `this.ctx.imageSmoothingEnabled = false;` for the world pass.
- Call `this.syncSkillFXCamera(ox, oy, this.zoom, shakeX, shakeY)`.
- Pass `shakeX, shakeY` into `this.renderLightingOverlay(ox, oy, startX, endX, startY, endY, step60, shakeX, shakeY)`: inside `renderLightingOverlay`, scale light positions/radii by `this.zoom` (plus `shakeX`/`shakeY`) on `lightCanvas`, blit `lightCanvas` at identity transform (`setTransform(1,0,0,1,0,0)`), then draw `fog === 1` tiles in world transform.
- Render world-space particles (`!p.screenSpace`) inside the scaled world pass, then restore `this.ctx` and render `p.screenSpace` particles (`screenflash`, `levelUpShatter`) in native canvas pixels before `renderTransition()` and `renderLevelUpCinematic()`.

- [ ] **Step 4: Run `npm test` to verify syntax and existing unit suite**

Run: `npm test`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

Commit `src/game/core.js`, `src/game/render.js`, `src/game/skills.js`.

---

### Task 3: Zoom Inputs — Wheel, Keyboard, Pinch-to-Zoom & Zoomed Tap-to-Walk

**Files:**
- Modify: `src/game/input.js:90-195`
- Test: verified via Playwright in Task 5 (`tests/hudAndZoom.mjs`) and unit test for `screenToTile`/`pinchZoomValue` in Task 1.

**Interfaces:**
- Consumes: `screenToTile`, `pinchZoomValue` from `src/game/cameraZoom.js`; `this.zoom`, `this.targetZoom`, `this.getMinZoom()`, `this.setZoom()`, `this.zoomBy()`, `this.resetZoom()` on `DungeonEngine`.
- Produces: canvas `wheel`, `touchstart`, `touchmove`, `touchend`, `touchcancel` handlers + keyboard `+`/`=`/`-`/`0` zoom bindings, cleaned up in `unbindInput()`.

- [ ] **Step 1: Update `tileAt` & `handleTapMove` in `src/game/input.js`**

Route both `tileAt` and `handleTapMove` through `screenToTile(...)` passing `zoom: this.zoom || 1`.

- [ ] **Step 2: Add keyboard zoom shortcuts (`+`/`=`, `-`, `0`)**

In `_onKeyDown` (when on `play` route, not in an input/textarea/select, and `!this.ui.isBlocking()`, and without Ctrl/Cmd/Alt so browser shortcuts still work if modified):
- `e.key === '+' || e.key === '=' || e.code === 'NumpadAdd'` → `e.preventDefault(); this.zoomBy(1.2);`
- `e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract'` → `e.preventDefault(); this.zoomBy(1 / 1.2);`
- `e.key === '0' || e.code === 'Numpad0'` → `e.preventDefault(); this.resetZoom();`

- [ ] **Step 3: Add mouse wheel zoom & guarded two-finger pinch-to-zoom**

- `_onWheel`: if `this.player && !this.ui.isBlocking()`, `e.preventDefault()`, call `this.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12)`.
- Pinch state `{ active, startDist, startZoom, suppressTap, lastEndAt }`:
  - `_onTouchStart`: when `e.touches.length >= 2`, `e.preventDefault()`, capture `startDist` and `startZoom = this.targetZoom || 1`, set `active = true`, `suppressTap = true`.
  - `_onTouchMove`: when `pinch.active && e.touches.length >= 2`, `e.preventDefault()`, compute `dist` and call `this.setZoom(pinchZoomValue(pinch.startZoom, pinch.startDist, dist, this.getMinZoom(), this.maxZoom), { immediate: true })`.
  - `_onTouchEnd` / `_onTouchCancel`: if `pinch.suppressTap`, `e.preventDefault()`, set `pinch.active = false`, `pinch.lastEndAt = Date.now()`, clear `suppressTap = false` only when `e.touches.length === 0`, and return without calling `handleTapMove`.
  - `_onClick`: ignore synthetic clicks within `400ms` of `pinch.lastEndAt`.
- Register listeners in `bindInput()` (`{ passive: false }` for `wheel`, `touchstart`, `touchmove`, `touchend`, `touchcancel`) and remove all of them in `unbindInput()`.

- [ ] **Step 4: Run `npm test`**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

Commit `src/game/input.js`.

---

### Task 4: Transparent Click-Through Vitals HUD & Zoom Controls

**Files:**
- Modify: `src/components/Hud.jsx:1-12, 235-270, 472-498`
- Modify: `src/styles/hud.css:36-47, 208-295, 313-390`
- Modify: `src/styles/components.css:66-82`

**Interfaces:**
- Consumes: `hud.zoom`, `hud.zoomMin`, `hud.zoomMax`, `hud.zoomIsFit` from `store.js`; `engine.zoomBy()`, `engine.toggleFloorZoom()` from `engine.js`.
- Produces:
  - Transparent `.vitals` without `.vitals__head` (bars-only HP, MP, XP + optional status chips & companion party), click-through with interactive companion controls clickable.
  - `.zoom-controls` (`ZoomControls` component) with `−`, zoom percentage/fit toggle button, and `+` buttons.

- [ ] **Step 1: Update `Vitals` and add `ZoomControls` in `src/components/Hud.jsx`**

- In `Vitals`: remove `<div className="vitals__head">...</div>`; give `<section className="vitals" aria-label={`${CLASS_INFO[hud.classType].name}, level ${hud.lvl} vitals`}>` accessible context; keep HP, MP, XP `Meter`s, conditional `.vitals__chips`, and conditional `.party`.
- Add `ZoomControls({ hud })` using Lucide `ZoomIn` / `ZoomOut` (or crisp `−` / `+` icons) and a center readout button showing `${hud.zoom}%` (title/aria-label toggles full-floor fit and 100%). Disable `−` when `hud.zoom <= hud.zoomMin`, disable `+` when `hud.zoom >= hud.zoomMax`.
- Render `<ZoomControls hud={hud} />` inside `<div className="hud">`.

- [ ] **Step 2: Update `src/styles/hud.css` and `src/styles/components.css`**

- Strip card enclosure from `.vitals`: `background: transparent; border: 0; backdrop-filter: none; padding: 0; pointer-events: none;`.
- Tighten `.vitals` positioning & width across desktop (`top: calc(3.25rem + var(--safe-top))`, `width: min(13.5rem, 42vw)`, `gap: 0.28rem`), mobile portrait (`top: calc(3.15rem + var(--safe-top))`, `width: min(11.5rem, 46vw)`), and short landscape (`top: calc(2.75rem + var(--safe-top))`, `width: min(15rem, 34vw)`, 2-col HP/MP + full-width XP).
- Inline `.vitals .meter--xp` across all viewports (`grid-template-columns: auto 1fr; align-items: center; gap: 0.4rem;` with `4px` tall track).
- Add crisp dark text-shadow (`0 1px 3px rgba(0, 0, 0, 0.95), 0 0 6px rgba(0, 0, 0, 0.85)`) on `.vitals .meter__label`, `.party__head`, `.party__down` and translucent dark `.meter__track` (`rgba(5, 7, 14, 0.78)` with subtle drop shadow) so bars pop cleanly over any tile.
- Keep `pointer-events: auto` on `.vitals button` (`.party__ult`, `.party__chip--ready`) so companion ultimates remain tappable while the rest of `.vitals` is click-through.
- Style `.zoom-controls`:
  - Desktop (`> 720px` and not short landscape): horizontal pill below `.stage__minimap` (`top: calc(4.25rem + 120px + 0.45rem + var(--safe-top)); right: calc(var(--space-4) + var(--safe-right)); width: 120px;`).
  - Portrait phone (`<= 720px`): vertical column flush right below `.stage__minimap` (`top: calc(4.25rem + 84px + 0.4rem + var(--safe-top)); right: calc(var(--space-4) + var(--safe-right)); flex-direction: column; width: 44px;`) with `>= 44×44px` buttons under `.hud--touch`, keeping `>= 47px` clear of `.vitals` even with 5 companions!
  - Short landscape (`max-height: 520px and orientation: landscape`): horizontal bar to the LEFT of `.stage__minimap` (`top: calc(3.6rem + var(--safe-top)); right: calc(var(--space-3) + var(--safe-right) + 78px + 8px);`) with `>= 44px` touch height, keeping the minimap-to-belt vertical corridor completely open!

- [ ] **Step 3: Run `npm test`**

Run: `npm test`
Expected: PASS.

- [ ] **Step 4: Commit**

Commit `src/components/Hud.jsx`, `src/styles/hud.css`, `src/styles/components.css`.

---

### Task 5: End-to-End Playwright Verification, Regression Suites & Android Sync

**Files:**
- Create: `tests/hudAndZoom.mjs`
- Sync: `dist/` & `android/app/src/main/assets/public/` via `npm run cap:sync`

- [ ] **Step 1: Write Playwright E2E test `tests/hudAndZoom.mjs`**

Verify against live Vite dev server (via `node scripts/ci-smoke.mjs tests/hudAndZoom.mjs`):
1. Transparent vitals: `.vitals` has `backgroundColor === 'rgba(0, 0, 0, 0)'`, `borderTopWidth === '0px'`, `backdropFilter === 'none'`, `pointerEvents === 'none'`, no `.vitals__head` rendered, and HP / MP / XP meters are visible.
2. Click-through & companion interactivity: `document.elementFromPoint` over empty vitals area resolves to `.stage__canvas` (not `.vitals`), while `.party__ult` / `.party__chip--ready` remains clickable (`pointerEvents === 'auto'`).
3. Zoom controls, wheel, keyboard, and full-floor fit:
   - Default zoom is `100%` (`1.0`).
   - Clicking `+` and pressing `+` increases zoom up to `200%`; clicking `−` and wheel-down decreases zoom down to `getMinZoom()` where `viewWidth >= mapWidth || viewHeight >= mapHeight` and camera centers the floor.
   - Tapping the center `100%` button toggles to full-floor fit and back to `100%`.
   - `fxWorld` SVG transform includes `scale(...)` matching `window.game.zoom`.
   - Clicking a visible tile while zoomed (`1.5×` and `0.5×`) walks/paths the hero to that exact tile (no coordinate drift).
   - Window resize while at min zoom re-clamps zoom cleanly.
4. Pinch-to-zoom guard: dispatching a two-finger `touchstart` → `touchmove` (spread apart) → sequential `touchend` changes zoom AND does NOT move the player or queue `player.path`.
5. Zero overlaps & `>= 44px` touch targets for `.zoom-controls`, `.vitals`, `.stage__minimap`, `.pad`, `.belt` across desktop `1280×800`, portrait `360×740` (with 5 companions), and short landscape `800×360` & `667×375` (with 5 companions).

- [ ] **Step 2: Run new suite + existing layout/HUD/smoke suites**

Run:
- `npm test`
- `node scripts/ci-smoke.mjs tests/hudAndZoom.mjs tests/landscapeLayout.mjs tests/companionHud.mjs`
- `npm run test:smoke`
Expected: ALL suites PASS with 0 failures and 0 console/page errors.

- [ ] **Step 3: Build production web bundle, sync Capacitor Android, and check APK build**

Run:
- `npm run cap:sync`
- `npm run verify:dist`
- If Gradle / Android SDK is available locally, run `.\gradlew.bat assembleDebug` inside `android/` to build the fresh debug APK.
Expected: exit 0 on build, sync, dist verification, and debug APK (if SDK installed).

- [ ] **Step 4: Visual screenshot inspection**

Capture fresh desktop (`1280×800`), mobile portrait (`390×844`), and zoomed-out full-floor screenshots via Playwright to inspect the rendered pixels directly before finishing.

- [ ] **Step 5: Whole-branch fresh code review + final commit**

Dispatch a fresh review subagent (`research`) to review the whole diff against the spec and Review Focus, address any Critical/Important findings via TDD, and commit verified changes.
