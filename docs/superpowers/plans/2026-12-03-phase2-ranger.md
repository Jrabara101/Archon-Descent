# Phase 2 — Ranger Ranged Basic Attack Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Ranger shoots enemies up to 4 tiles away with its basic attack (full ATK), shoots point-blank at 70% when adjacent, has F / LB "shoot nearest", readable shot visuals, and guide text that says so.

**Architecture:** The shot reuses `combatRound` (so sneak, crit, momentum, Cleave, Ricochet, lifesteal and talents apply unchanged) through a new `opts.shot` argument (`'ranged'` | `'pointblank'`). Targeting lives in three small engine methods in `combat.js`; input (`input.js`) routes clicks/taps, F and LB to them; visuals are new particle types in `render.js` plus an aim overlay drawn from a hover tile. Game-feel tier: light hit (sound, spark, light knockback 3, small shake); hit-stop stays reserved for kills.

**Tech Stack:** React 18 + Vite 6, canvas engine mixins in `src/game/*.js`, `node:test` for data, Playwright (playwright-core + system Chrome) against the dev server on :5173.

**Spec:** `docs/superpowers/specs/2026-12-03-progression-skills-overhaul-design.md` — §5.5 (mechanics), §5.11 "Ranger shot" (visuals), §5.13 (Ranger lines only).

## Global Constraints

- Range: a visible enemy (`fog === 2`) **within 4 tiles** (Chebyshev distance 2–4) **with a clear line** (`hasClearLine`) — "shoots it for full ATK. It costs one turn, like a melee attack."
- Adjacent bump / attack = "point-blank shot at 70% damage".
- "F (keyboard) and LB (gamepad) shoot the nearest valid target." LB = standard-mapping button 4.
- "For the Ranger only, clicking an enemy in range shoots instead of walking toward it. Enemies out of range still walk you there."
- "Sneak, crit, momentum, Cleave and Ricochet apply to shots the same way as to melee hits."
- Visuals: "lean back 2px (80 ms); a teal arrow streak at about 25 ms per tile with a fading trail; spark and light knockback on hit. Point-blank: a puff, no flight, dimmer damage number. Hovering or tapping shows a faint teal outline on tiles in range with a clear line, and a crosshair on enemies you can hit." Knockback light = 3 (§5.11 table).
- Reduce Motion (`settings.reduceMotion`): no shake or hit-stop, no lean.
- Guide copy is exact (§5.13): PC row `Shoot (Ranger)` keys `Click Enemy`, `F`; Android row `Shoot (Ranger)` key `Tap Enemy`; gamepad `Shoot nearest (Ranger)` key `LB`; combat tip sentence "Rangers shoot from up to 4 tiles away instead."; Ranger basic attack line "Longbow — range 4, full ATK; 70% when adjacent"; Class Select blurb "Shoots from 4 tiles away. Sees furthest in the dark and pins whole corridors with a single arrow."
- Out of scope (Phase 3): skill row "1, 4, 6 and Ultimate 5", "Skill 3 — LT", starter-kit text.
- Version stays 2.2.2 (bump is Phase 6). Never stage `.claude/settings.json` or `android/*.gradle`.

## Review Focus

1. Pressing F / LB with no valid target must not spend a turn — log "No target in range." and nothing else. (Task 2 test)
2. A wall between Ranger and enemy (enemy visible around a corner but no clear line) must not be shot through — clicking walks instead. (Task 1 test)
3. Clicking an enemy 5+ tiles away, or any enemy as a non-Ranger, must keep the old walk-there behaviour. (Task 2 test)
4. A shot that kills must still award XP and trigger death handling exactly once (no double `checkEnemyDeaths` side effects). (Task 1 test)
5. Cleave on a ranged shot: the old rule (splash must also be adjacent to the player) would never fire at range. (Task 1 ruling + test: splash hits enemies adjacent to the target.)

---

### Task 1: Shot mechanics

**Files:**
- Modify: `src/game/combat.js` (`combatRound` at ~130, bump branch at ~925, new methods next to `hasClearLine` ~757)
- Test: `tests/ranger.mjs` (Playwright, new)

**Interfaces:**
- Produces:
  - `RANGER_SHOT = { range: 4, pointBlankMult: 0.7 }` exported from `src/game/data.js`, next to `SKILL_TUNING`.
  - `combatRound(enemyIdx, isBonus = false, opts = {})` — `opts.shot ∈ {undefined, 'ranged', 'pointblank'}`; `'pointblank'` multiplies the starting raw damage by `RANGER_SHOT.pointBlankMult` before momentum/crit/sneak; the Berserker bonus strike passes `opts` through.
  - `canShootEnemy(enemy) -> boolean` — Ranger only, not dying, `fog[y][x] === 2`, Chebyshev distance 2..`RANGER_SHOT.range`, `hasClearLine(player → enemy)`.
  - `getShootTargets() -> enemy[]` — valid targets sorted by Chebyshev distance, then Euclidean.
  - `rangerShoot(enemy) -> boolean` — if `canShootEnemy`, clears `player.path`, runs `combatRound(idx, false, { shot: 'ranged' })`, then `postTurnSystems()`; returns whether it fired.
  - `shootNearest() -> boolean` — fires at `getShootTargets()[0]`; with none logs "No target in range." (`log-system`) and returns false without a turn.
  - Bump into an adjacent enemy as Ranger → `combatRound(idx, false, { shot: 'pointblank' })`.
  - Cleave with `opts.shot` set: splash every non-dying enemy adjacent to the target (drop the player-adjacency check). Ricochet unchanged.

- [ ] **Step 1: Write the failing test** `tests/ranger.mjs` with a `__setup(cls)` helper (start run, clear enemies, open fog around the player, `Math.random` pinned to 0.5 so no crit and variance ×1.0) and a dummy enemy factory (`def: 0`, `aware: true`, big HP). Checks:
  - `ranged shot at distance 3 deals full ATK` — lost HP === `getPlayerAttack()`, player did not move, `postTurnSystems` called once.
  - `point-blank bump deals 70%` — `executeTurn(dx,dy)` into an adjacent dummy; lost === `Math.round(getPlayerAttack() * 0.7)`.
  - `distance 5 is out of range` — `canShootEnemy` false, `rangerShoot` returns false, HP unchanged.
  - `wall blocks the shot` — set a wall tile between; `canShootEnemy` false.
  - `non-Ranger cannot shoot` — Warrior, distance 3: `canShootEnemy` false.
  - `sneak applies to shots` — `aware: false` dummy at distance 3: lost === `getPlayerAttack() * 3`.
  - `cleave splashes around the target at range` — weapon `weaponTrait: 'cleave'`, second dummy adjacent to the target (not the player): it loses HP.
  - `killing shot awards XP once` — 1-HP dummy with `xpReward: 50` at distance 3: `player.xp` rises by exactly the dummy's reward after the shot (check the kill path's XP via `xpBefore`).
  - `shootNearest picks the closer target` — dummies at 2 and 4: only the distance-2 one loses HP.
  - no page errors.

- [ ] **Step 2: Run** `node tests/ranger.mjs`. Expected: FAIL (`canShootEnemy is not a function`).

- [ ] **Step 3: Implement** the Interfaces above in `combat.js` and `RANGER_SHOT` in `data.js`.

- [ ] **Step 4: Run** `node tests/ranger.mjs` and `node tests/critical.mjs`. Expected: ALL PASS / 8/8.

- [ ] **Step 5: Commit** `feat(ranger): ranged basic attack and point-blank shot`

### Task 2: Input — click/tap, F, LB, aim hover

**Files:**
- Modify: `src/game/input.js` (`_onKeyDown`, `handleTapMove`, `pollGamepad`, new `mousemove`/`mouseleave` listeners, `unbindInput`)
- Test: `tests/ranger.mjs` (extend)

**Interfaces:**
- Consumes: `canShootEnemy`, `rangerShoot`, `shootNearest` (Task 1).
- Produces: `this.hoverTile = {x, y} | null` (canvas mouse position in tiles, null on leave); `this.aimFlashUntil` (ms timestamp, set to `now + 600` after a tap/click shot so touch players see the overlay briefly).
- Click/tap: after the bounds/fog checks and **before** the adjacent-tile branch, if Ranger and an enemy on the tile passes `canShootEnemy` → `rangerShoot(enemy)`; return. Everything else unchanged.
- F: `e.code === 'KeyF'` → `shootNearest()` (Ranger only; ignored for other classes).
- LB: `justPressed(4)` → `shootNearest()` for the Ranger.

- [ ] **Step 1: Extend the test** with:
  - `click on an in-range enemy shoots` — dispatch a `click` on the canvas at the enemy's screen tile (compute from `tileSize`, `camX/camY` and canvas rect): enemy loses HP, `player.path` empty.
  - `click on an enemy 6 tiles away walks` — enemy HP unchanged, `player.path.length > 0`.
  - `Warrior click on enemy at 3 walks` — HP unchanged, path set.
  - `F shoots nearest` — `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF' }))`: nearest dummy loses HP.
  - `F with no target spends no turn` — `postTurnSystems` spy count 0, log contains "No target in range."
  - `LB shoots nearest` — stub `navigator.getGamepads` to return one pad whose button 4 is pressed (and previous state unpressed), call `pollGamepad(performance.now())`: nearest dummy loses HP.
  - `mousemove sets hoverTile` — dispatch `mousemove` on the canvas; `hoverTile` equals the tile under the pointer; `mouseleave` → null.

- [ ] **Step 2: Run** `node tests/ranger.mjs`. Expected: FAIL on the new checks.

- [ ] **Step 3: Implement** the Interfaces above.

- [ ] **Step 4: Run** `node tests/ranger.mjs`, `node tests/high.mjs` (tap-to-walk checks). Expected: ALL PASS / 26/26.

- [ ] **Step 5: Commit** `feat(ranger): click, tap, F and LB to shoot`

### Task 3: Shot visuals and aim overlay

**Files:**
- Modify: `src/game/render.js` (new particle types in `updateParticles` / the particle draw switch, aim overlay after telegraphs ~124, `triggerKnockback` gains a `strength = 5` parameter), `src/game/combat.js` (`combatRound` visual branch when `opts.shot`)
- Test: `tests/ranger.mjs` (extend), screenshot

**Interfaces:**
- Consumes: `opts.shot` (Task 1), `hoverTile`, `aimFlashUntil` (Task 2), `getShootTargets`, `canShootEnemy`.
- Produces:
  - `triggerKnockback(entity, fromX, fromY, strength = 5)` — existing callers unchanged.
  - `spawnArrowShot(fromX, fromY, toX, toY)` — particle `{ type: 'arrow', … , dur: 25 * tiles ms }`; draws a teal (`#2dd4bf`) streak with a short fading trail; on arrival spawns `spawnSparks` at the target. Visual only — damage already applied.
  - `spawnPointBlankPuff(x, y)` — particle `{ type: 'puff' }`, a small expanding grey-teal ring, no flight.
  - Ranged shot branch in `combatRound`: no `spawnAttackSwipe`; `spawnArrowShot`; enemy knockback strength 3; player lean `knockX/knockY = −2 px` away from the target (skipped under Reduce Motion); shake skipped under Reduce Motion (existing `triggerCameraShake` call guarded); damage number colour unchanged.
  - Point-blank branch: `spawnPointBlankPuff`, knockback 3, damage number colour `#fda4af` (dimmer than `#fb7185`).
  - Aim overlay (Ranger only, when `hoverTile` is on the map or `Date.now() < aimFlashUntil`): every floor tile within Chebyshev 4 with `fog === 2` and `hasClearLine` gets `rgba(45, 212, 191, 0.12)` fill + 1px `rgba(45, 212, 191, 0.35)` outline; every enemy in `getShootTargets()` gets a teal crosshair (circle r = tileSize × 0.35 plus four ticks).
- Reduce Motion: `this.settings.reduceMotion` — no lean, no shake, no hit-stop from shots; particle counts unchanged (arrow is a single particle).

- [ ] **Step 1: Extend the test**:
  - `ranged shot spawns an arrow, not a swipe` — after a shot, `particles` has a `type: 'arrow'` and no new `type: 'swipe'`.
  - `point-blank spawns a puff and no arrow`.
  - `ranged shot leans the Ranger back` — right after the shot `player.knockX`/`knockY` points away from the target with magnitude ≈ 2.
  - `Reduce Motion: no lean, no shake` — `settings.reduceMotion = true`: `player.knockX === 0 && player.knockY === 0`, and the camera shake state (`shakeIntensity` or whatever `triggerCameraShake` sets — read it first) stays 0.
  - `aim overlay renders without errors` — set `hoverTile`, call the frame render once; no page errors. Save `tests/screens/ranger-aim.png` (create the folder if missing; it is git-ignored or committed with the test — check `.gitignore`).

- [ ] **Step 2: Run** `node tests/ranger.mjs`. Expected: FAIL on the new checks.

- [ ] **Step 3: Implement** the Interfaces above.

- [ ] **Step 4: Run** `node tests/ranger.mjs`; open the screenshot and confirm the teal outline and crosshair are visible and faint. Expected: ALL PASS.

- [ ] **Step 5: Commit** `feat(ranger): arrow streak, point-blank puff and aim overlay`

### Task 4: Guide and class text

**Files:**
- Modify: `src/game/guideData.js` (`GUIDE_CONTROLS`, `GUIDE_ENEMIES` combat tips, new `CLASS_BASIC_ATTACKS`), `src/game/data.js:392` (`CLASS_INFO.ranger.blurb`), `src/components/HowToPlayModal.jsx` (basic attack line above the skills list)
- Test: `tests/guideData.test.mjs` (extend), `tests/howToPlay.mjs` (run)

**Interfaces:**
- Produces: `CLASS_BASIC_ATTACKS` — `{ ranger: 'Longbow — range 4, full ATK; 70% when adjacent', default: 'Melee — bump an adjacent enemy for full ATK' }`; the modal shows `CLASS_BASIC_ATTACKS[cls] || CLASS_BASIC_ATTACKS.default` as a "Basic attack" line.
- PC controls: new row `{ action: 'Shoot (Ranger)', keys: ['Click Enemy', 'F'], note: 'Shoots a visible enemy up to 4 tiles away with a clear line' }` after "Click to walk or act"; that row's note gains " (Rangers shoot enemies in range instead)".
- Android: `{ action: 'Shoot (Ranger)', keys: ['Tap Enemy'], note: 'Tap a visible enemy up to 4 tiles away to shoot it' }`.
- Gamepad: `{ action: 'Shoot nearest (Ranger)', keys: ['LB'] }`.
- Combat tip: the first `GUIDE_ENEMIES` point gains the sentence " Rangers shoot from up to 4 tiles away instead."
- `CLASS_INFO.ranger.blurb` = "Shoots from 4 tiles away. Sees furthest in the dark and pins whole corridors with a single arrow."

- [ ] **Step 1: Write the failing test** in `tests/guideData.test.mjs`: `Ranger shooting is documented` — asserts the three control rows (exact actions and keys), the tip sentence, `CLASS_BASIC_ATTACKS.ranger` exact text, and the exact blurb (import `CLASS_INFO`).

- [ ] **Step 2: Run** `node --test tests/guideData.test.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement** the Interfaces above.

- [ ] **Step 4: Run** `node --test tests/guideData.test.mjs` and `node tests/howToPlay.mjs`. Expected: PASS / 18/18.

- [ ] **Step 5: Commit** `docs(guide): Ranger shooting controls, tips and class text`

### Task 5: Regression

- [ ] **Step 1:** `npx vite build`; `node --test tests/*.test.mjs`; Playwright suites `critical high medium low fuzz pickup howToPlay landscapeLayout phase3 stats damage scaling skills saves ranger`. Expected: all pass except the known pre-existing `low #26` (Endless toast deferred behind How to Play since f4e90e4).
- [ ] **Step 2:** Run `node tests/playtest.mjs` and compare the Ranger row with the Phase 1 numbers (Ranger now chooses to shoot in the harness only where the harness bumps, i.e. point-blank — note the 70% effect on hits-to-kill).
- [ ] **Step 3:** Report results, rulings and commits.
