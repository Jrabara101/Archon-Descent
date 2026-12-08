# Transparent Vitals HUD & Dungeon Floor Zoom — Design Spec

**Date:** 2026-12-07
**Scope:** Small, focused UI + camera change shared by the website and the Android debug APK (Capacitor build).

## 1. Intent & Why

On both the Android debug APK and the website, the top-left `.vitals` card ("Health Hub") renders inside a dark blurred box that hides too much of the dungeon floor plan and intercepts taps/clicks behind it. At the same time, the dungeon canvas renders at a fixed 32 px tile scale with no way to zoom out to inspect the floor plan or zoom in for close combat.

Removing the card enclosure, tightening the floating HP/MP/XP bars, and adding smooth whole-floor zoom opens up the playfield on phones and desktop without giving up combat readability.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Remove the `.vitals` card background, border, left accent box, padding box, and backdrop blur so clean **HP, MP, and XP bars** float directly over the dungeon.
- Hide the redundant `Class / Level` header line from the live HUD (full class, level, and rank remain in the Character drawer via Bag / `I`) so the top-left footprint stays as compact as possible.
- Make `.vitals` click-through (`pointer-events: none`) so taps/clicks reach dungeon tiles underneath, while interactive companion ultimate buttons/chips remain clickable (`pointer-events: auto`).
- Keep active status chips and companion party bars/chips floating transparently beneath the bars only when active, maintaining `>= 44px` touch targets and zero overlap with the top bar, minimap, D-pad, and ability belt across desktop, phone portrait (`360×740`, `390×844`), and phone landscape (`800×360`, `667×375`).
- Add smooth camera zoom across the whole dungeon floor — from **full-floor fit** (auto-centering the entire 60×60 map on screen) up to **2.0× close-up**, defaulting to **1.0×**.
- Support **pinch-to-zoom** (Android APK / touch screens, guarded so pinching never fires tap-to-walk), **scroll wheel** and `+` / `-` / `0` keys (desktop), plus compact **`−` / `100%` / `+`** controls tucked by the minimap.
- Keep canvas tiles, entities, lighting/fog overlay, world particles, Ranger aim overlay, SVG skill FX, and tap/click tile picking perfectly aligned at every zoom level.
- Sync the updated web bundle into the Capacitor Android project (`npm run cap:sync`) so the Android debug APK gets the same changes.

### Non-Goals
- Restyling the bottom ability belt, minimap frame, or modals/drawers.
- Free-drag camera panning while zoomed in.
- Changing map generation dimensions (60×60), FOV mechanics, or gameplay balance.

### Anti-Goals
- Unreadable HP/MP text over bright floor tiles, lava, or combat particles.
- Accidental player movement when lifting two fingers after a pinch gesture.
- Broken SVG skill effects, mispositioned fog/lighting circles, or off-by-scale tap-to-walk coordinates.
- Regressions in existing Playwright layout tests (`landscapeLayout.mjs`, `companionHud.mjs`) or `>= 44px` mobile touch target requirements.

## 3. Approaches Considered

### HUD Layout
1. **Transparent bars-only vitals tucked tight at top-left (Picked — Option 1 + UX recommendation to drop `Class / Level` line):** Strips card background/border/blur and the redundant class/level header, leaving slim, crisp HP, MP, and XP bars with text-shadows and dark tracks floating click-through over the map; active status chips and companion bars float lightly below only when present.
   - *Trade-off:* Class name and level move strictly to the Character drawer, saving ~22 px height and removing visual noise.
2. **Strictly HP/MP/XP only, hiding status chips and companion bars (Not picked):** Loses essential turn-by-turn feedback for debuffs (Burn, Chill, Keys) and companion ultimates.
3. **Transparent backgrounds on every HUD element including belt & minimap (Not picked):** Makes ability cooldown rings and minimap edges harder to distinguish during hectic combat.

### Dungeon Floor Zoom
1. **Hero-anchored camera transform zoom + full-floor fit (Recommended — Approach A):** Applies `ctx.scale(zoom, zoom)` in the canvas world pass (preserving `tileSize = 32` for textures, sprites, and particle physics), scales the SVG skill FX group and lighting overlay in lockstep, centers the floor whenever the viewport exceeds map dimensions, and maps pointer coordinates by dividing by `zoom`.
   - *Trade-off:* No free drag-panning when zoomed in, which keeps single-finger tap-to-walk instant and free of drag-vs-tap conflicts on mobile.
2. **Camera zoom + free drag-to-pan (Not picked — Approach B):** Allows inspecting distant rooms while zoomed in, but introduces tap-vs-drag hesitation/misfires on touch tap-to-walk; full-floor zoom-out already shows the entire explored floor plan.
3. **Rebuild tile/sprite caches at variable `tileSize` (Dropped — Approach C):** Causes stutter during pinch gestures and breaks hardcoded 32 px pixel offsets across `render.js`.

## 4. Detailed Design

### 4.1 Transparent Vitals HUD (`src/components/Hud.jsx`, `src/styles/hud.css`, `src/styles/components.css`)
- Remove `.vitals__head` from `Vitals` (preserve accessible `aria-label` on `<section className="vitals">`).
- Style `.vitals` with `background: transparent`, `border: 0`, `backdrop-filter: none`, `padding: 0`, `pointer-events: none`.
- Re-enable `pointer-events: auto` only on interactive buttons inside `.vitals` (`.party__ult`, `.party__chip--ready`).
- Position `.vitals` tightly beneath `.topbar` (always `top >= topbar__where.bottom` to keep zero overlap):
  - Desktop: `top: calc(3.25rem + var(--safe-top))`, `width: min(13.5rem, 42vw)`, `gap: 0.28rem`.
  - Mobile portrait (`<= 720px`): `top: calc(3.15rem + var(--safe-top))`, `width: min(11.5rem, 46vw)`, `gap: 0.24rem`.
  - Short landscape (`max-height: 520px and orientation: landscape`): `top: calc(2.75rem + var(--safe-top))`, `width: min(15rem, 34vw)`, 2-column HP/MP with full-width slim XP bar below.
- Make the XP meter compact inline (`XP` label beside a thin `4–5px` gold bar) across all viewports, and add crisp dark text-shadows (`0 1px 3px rgba(0,0,0,0.95)`) and translucent dark tracks (`rgba(5, 7, 14, 0.78)`) so HP, MP, and XP remain effortlessly legible with zero card box behind them.
- Keep `.party` floating lightly underneath with a subtle divider (`rgba(148, 163, 184, 0.22)`), keeping `.party__row` left accents (including sulking `#b45454`) and `.party__chip` `>= 44×44px` tap targets.

### 4.2 Camera Zoom Engine (`src/game/core.js`, `src/game/render.js`, `src/game/skills.js`)
- State on `DungeonEngine`: `this.zoom = 1`, `this.targetZoom = 1`, `this.maxZoom = 2`.
- `getMinZoom()`: computes the scale that fits the full `mapWidth × tileSize` by `mapHeight × tileSize` floor inside the canvas with a small margin (~94%), capped at `0.5` and floored at `0.15`.
- Public methods:
  - `setZoom(value, { immediate = false } = {})`: clamps to `[getMinZoom(), maxZoom]`, updates `targetZoom` (and `zoom` immediately if `immediate` or `calmMotion()`), and emits a HUD update only when the rounded display percentage changes.
  - `zoomBy(factor, opts)`: multiplies `targetZoom` by `factor`.
  - `resetZoom(opts)`: sets zoom to `1`.
  - `toggleFloorZoom()`: if currently near `1.0` (within 0.05), zooms out to `getMinZoom()` (full floor); otherwise resets to `1.0`.
- Camera & viewport math in `render(dt)`:
  - Lerp `this.zoom` toward `this.targetZoom` smoothly (instant when `calmMotion()`).
  - `this.viewWidth = this.canvas.width / (this.tileSize * this.zoom)` and `this.viewHeight = this.canvas.height / (this.tileSize * this.zoom)`.
  - Center map axis when zoomed out beyond map bounds:
    - `targetCamX = this.viewWidth >= this.mapWidth ? (this.mapWidth - this.viewWidth) / 2 : clamp(player.visualX - viewWidth / 2, 0, mapWidth - viewWidth)` (same for Y).
  - Keep `this.ctx.imageSmoothingEnabled = false` so pixel art stays crisp at every zoom level.
- Layer synchronization:
  - World pass executes under `ctx.save(); ctx.translate(shakeX, shakeY); ctx.scale(zoom, zoom); ... ctx.restore();`.
  - Lighting overlay (`renderLightingOverlay`) transforms `lightCanvas` with the same `(shakeX, shakeY)` + `scale(zoom, zoom)` and composites onto `this.ctx` in native screen pixels (before world particles, so damage numbers and sparks stay bright above fog).
  - Screen-space particles (`screenSpace: true`, e.g., `screenflash`, `levelUpShatter`), transitions, and `LEVEL UP!` cinematics render after restoring the world transform so they always fill the viewport cleanly.
  - `syncSkillFXCamera(ox, oy, zoom, shakeX, shakeY)` updates `this.fxWorld` with `translate(${shakeX} ${shakeY}) scale(${zoom}) translate(${ox} ${oy})`.

### 4.3 Zoom Input & Controls (`src/game/input.js`, `src/components/Hud.jsx`, `src/styles/hud.css`)
- Coordinate conversion (`tileAt`, `handleTapMove`): divide canvas-space mouse/touch X and Y by `this.zoom` before dividing by `this.tileSize` and adding `camX`/`camY`.
- Desktop wheel: `wheel` listener on `this.canvas` (`{ passive: false }`), active when `canAct()` (or paused? active whenever on `play` route and not blocked by a modal), prevents default scroll and calls `zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12)`.
- Keyboard: `+`/`=`/`NumpadAdd` zoom in (`1.2×`), `-`/`_`/`NumpadSubtract` zoom out (`/ 1.2`), `0`/`Numpad0` resets to `1×` (ignored in form inputs or when modal blocks).
- Touch pinch-to-zoom: `touchstart` / `touchmove` / `touchend` / `touchcancel` on `this.canvas` (`{ passive: false }`). Two active touches start pinch tracking (`startDist`, `startZoom`), update zoom immediately while pinching, and suppress single-tap movement until all fingers lift (plus a short guard against synthetic `click`).
- Compact HUD zoom controls (`.zoom-controls`): three subtle translucent buttons (`−`, `100%` toggle/reset, `+`) placed just below `.stage__minimap` on desktop & portrait, and horizontally to the left of `.stage__minimap` in short landscape (`max-height: 520px`) so the minimap-to-belt gap stays unobstructed. Uses `>= 44px` hit area under `.hud--touch` and stays outside `.topbar` (preserving existing topbar layout & tests).

## 5. Verification Plan (Left to Implementation Plan)
- Unit / syntax checks: `npm test`.
- Playwright layout & functional checks: existing `tests/landscapeLayout.mjs` and `tests/companionHud.mjs`, plus a new Playwright verification covering transparent click-through vitals, zoom in/out/full-floor fit, wheel/keyboard/button/pinch zoom, tap-to-walk accuracy while zoomed, and no-overlap across desktop, portrait, and landscape viewports.
- Production build & Android sync: `npm run cap:sync` (and debug APK build check if Gradle/SDK is available locally).
