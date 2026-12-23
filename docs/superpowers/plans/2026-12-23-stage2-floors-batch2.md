# Stage 2: Floors Batch 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the five floors that need new systems: The Collapse, Rising Tide, Sentry Keep, Old Mine Rails and The Hunt. Each is in the random pool and the route choice, with its rule, layout, enemy behaviour, reward, HUD chip and save/resume.

**Architecture:** Same as Stage 1. Each floor is one module under `src/game/floors/`, registered in `FLOORS`, with its live state as plain JSON in `g.floorState`. Task 1 adds the engine hooks these floors need and nothing else:
- `unawareTurn`: a turn for foes that haven't noticed you yet.
- `onEnemyDeath`: runs when a foe dies.
- `stepCost`: wading costs an extra turn.
- `hudPulse`: makes the HUD chip pulse.
- `oncePerBiome` and `noBlackMarket`: flags a floor module can set.
- `dropPartyToNextFloor`: one shared way for the party to fall.
- A sleeping foe takes double damage from the first hit.

**Tech Stack:** JavaScript ES modules, React + Vite, canvas renderer, `node --test` unit tests, Playwright E2E scripts (`tests/browser.mjs`) against the Vite dev server (`window.game`).

**Spec:** `docs/superpowers/specs/2026-12-22-new-floor-types-design.md`. Relevant sections: "The ten floors" 2, 4, 5, 7, 8; "Scheduling"; "UI"; "Terrain" (new terrain with the floors); "Build order" stage 2; "Testing".

## Global Constraints

- Worktree `C:\Users\Admin\dc-terrain`, branch `feat/terrain-floors-biomes` (it continues from Stage 1, commit 66b86cf). Never touch `C:\Users\Admin\dc-slots`, where the owner's dev server runs on port 5173.
- E2E runs against `npm run dev -- --port 5174 --strictPort` (or the next free port) from this worktree. Pass the URL to each test script.
- Generation may only use `Math.random`, inside `generate(g)`, so Dailies stay deterministic. Turn-time randomness (the Hunter's lunge, sentry and cart choices) may use `Math.random`.
- B01, bosses (every 5th floor) and camps (every 4th) are unchanged. Trials, Boss Rush and Endless never get new floor types.
- Every lethal rule is telegraphed at least 2 turns ahead. Timers count turns, never seconds.
- Warnings use shape or text, not colour alone. Shake goes through `triggerCameraShake` (which already respects the shake setting and Reduce Motion). Animated overlays stand still with Reduce Motion.
- New tile code `18` is a rail: walkable, and a valid shove landing. Floods (Tide) and cracks (Collapse) are overlays drawn from `floorState`. A collapsed tile becomes chasm `11`.
- Min depths and weights from the spec: Collapse B03/w8, Keep B03/w10, Rails B03/w8, Tide B07/w8, Hunt B07/w6 (at most once per biome). Black Market stalls are never placed on The Collapse or The Hunt.
- The tuning values in this plan live as named constants at the top of each floor module.
- Commit after each task. Each commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Every floor is finishable.** In all 4 live biomes, the stairs must be reachable from the start for 200 seeds per floor. This counts rails and carts as placed, and Keep gates and doors. The Collapse never crumbles the stairs room. Test: Task 7, via fuzz, which reads the registry.
2. **Save and resume mid-floor.** Each of these must survive a reload: the tide level and its countdown, the collapse front and turn count, the horn countdown, the Hunter's stats, its scent and the touched seals, sentry states and patrol steps, whether a bell rang, cart wind-ups and junction settings. Tests: Task 7, `floorSave` cases.
3. **Falling when the leader isn't the hero.** When a collapsing tile is under the active leader, or under the hero while a companion leads, the whole party drops one floor exactly once. The hero takes the 20% max-HP loss and never loses the last HP point. A companion on a collapsing tile that isn't the leader is pulled up beside the leader instead. Test: Task 2.
4. **A sentry's alarm can be stopped.** Killing a sentry while it runs to a bell means no bell rings. Smashing every bell turns a spotting sentry into a plain fighter. The vault chest stays epic only if no bell rang. A sleeping foe's double damage applies to one hit only. Test: Task 4.
5. **Rolling carts always stop.** A cart on a rail loop stops within 60 steps. A cart never lands on an actor, a wall or another cart. A barrel in its path explodes once and the cart stops in front of it. Blasts never move carts. Test: Task 5.

---

### Task 1: Engine hooks for batch 2

**Files:**
- Modify:
  - `src/game/floors/index.js`: `blocked` parameter
  - `src/game/generation.js`: floor log, blocked list, Black Market flag
  - `src/game/run.js`: save and load `floorLog`
  - `src/game/core.js`: reset `floorLog`
  - `src/game/combat.js`: `processEnemyAI`, `checkEnemyDeaths`, `applyDamageToEnemy`, the player step, the chasm step, `runCatchUpTurn`, `dropPartyToNextFloor`
  - `src/game/partyControl.js`: the companion-led chasm step and wading
  - `src/game/terrain.js`: `enterTile` stepCost debt
  - `src/game/core.js` (`emitHud`) and `src/components/Hud.jsx`: chip pulse
  - `src/game/render.js`: 💤 only for `asleep` foes, nothing for patrolling ones
- Test: `tests/floorRegistry.test.mjs` (extend), `tests/floorHooks.mjs` (new E2E)

**Interfaces:**
- Produces in `index.js`:
  - `availableFloors(depth, recent = [], registry = FLOORS, blocked = [])`, `pickFloorType(depth, recent, rng, registry = FLOORS, blocked = [])`, `rollRandomFloor(depth, recent, rng, registry = FLOORS, blocked = [])` and `buildRouteOffer(depth, recent, rng, registry = FLOORS, blocked = [])`. Each excludes ids in `blocked`.
- New optional floor-module fields:
  - `unawareTurn?(g, enemy) => boolean`
  - `onEnemyDeath?(g, enemy)`
  - `stepCost?(g, actor, x, y) => 0 | 1`
  - `hudPulse?(g) => boolean`
  - `oncePerBiome?: true`
  - `noBlackMarket?: true`
- On the engine:
  - `this.floorLog`: an array of `{ id, biome }`. It is run-scoped and saved. Each new floor type pushes one entry, with the biome from `biomeForDepth(level)`.
  - `this.blockedFloors(depth) => string[]`: the ids of `oncePerBiome` floors already in `floorLog` for `biomeForDepth(depth)`.
  - `this.dropPartyToNextFloor(message, { fallDamage = true } = {}) => boolean`. It does nothing (returns false) while `chasmFalling` is set. Otherwise it sets `chasmFalling`, logs, applies the floor fall damage to the hero if asked, vibrates (120), shakes, plays the hurt sound, and starts the level transition (`level++`, `generateLevel`).
  - `this.runCatchUpTurn()`: this is the existing diagonal catch-up block, extracted.
- Rules:
  - `processEnemyAI` calls `floor.unawareTurn(g, enemy)` for an enemy with `!enemy.aware`, before `updateEnemyAwareness`. A `true` return ends that enemy's turn.
  - `checkEnemyDeaths` calls `floor.onEnemyDeath(g, enemy)` once per newly dying enemy.
  - In `applyDamageToEnemy`: when `enemy.asleep`, damage is multiplied by 2, then `asleep = false` and `aware = true`. This happens after the ward check, so a ward swallows the hit and the foe stays asleep.
  - After the hero's step, or a companion leader's step, onto a tile where `floor.stepCost(...) === 1`: run `runCatchUpTurn()` once and log "You wade through the flood." the first time on that floor.
  - `enterTile` adds `diagDebt += 10` to an enemy that enters a tile with `stepCost === 1`.
  - `maybeSpawnBlackMarket` returns false when `currentFloor().noBlackMarket` is set.
  - `emitHud`: `floorChip.pulse = !!(floor.hudPulse && floor.hudPulse(g))`. `Hud.jsx` adds the class `topbar__floor--pulse` (a CSS pulse with a static style under Reduce Motion).

- [ ] **Step 1: Write the failing unit tests.** Add to `tests/floorRegistry.test.mjs`:
  - `availableFloors(3, [], R, ['b'])` gives the ids `['a']`.
  - `buildRouteOffer(6, [], () => 0, R, ['a','b'])` contains no floor `a` or `b`.
- [ ] **Step 2: Run** `node --test tests/floorRegistry.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement the `blocked` parameter** in `index.js`, then pass `this.blockedFloors(level)` from generation and from the engine's `buildRouteOffer(nextLevel)`.
- [ ] **Step 4: Write the failing E2E** `tests/floorHooks.mjs`. It uses a fixture module pushed into `g.floorRegistry()` with id `hooktest`, minDepth 2, weight 0. It checks:
  - `unawareTurn` runs once per turn for an unaware foe and never for an aware one.
  - `onEnemyDeath` fires once for a killed foe.
  - An asleep foe hit for X by `applyDamageToEnemy` takes about 2X (within the ±10% spread band), then has `asleep === false` and `aware === true`. A second identical hit takes about X.
  - With `stepCost` returning 1 on the tile east of the hero: stepping there advances `player.turnNo` by 1, and the enemies act twice. Count this with an `unawareTurn` counter on an unaware foe.
  - `dropPartyToNextFloor('test')` twice in a row raises `level` by exactly 1 after the transition finishes, and the hero's HP drops by `round(maxHp * fallDamage)` (floor at 1).
  - With `oncePerBiome: true` on the fixture, after one forced visit at B07, `g.blockedFloors(8)` includes `'hooktest'` and `g.blockedFloors(11)` does not, because B11 is a new biome.
  - With `noBlackMarket` set, `maybeSpawnBlackMarket` returns false.
  - The chip has `pulse: true` when `hudPulse` returns true.
  - A save/resume round trip keeps `floorLog`.
- [ ] **Step 5: Run** `node tests/floorHooks.mjs <url>`. Expected: FAIL. Implement until it prints ALL PASS. Then run `npm test`, `floorFramework`, `floorChoice`, `floorSpan`, `partyControlE2E` and `terrainHazards`, and confirm all PASS.
- [ ] **Step 6: Commit** `feat(floors): engine hooks for batch 2 (unaware turns, death hook, wading, party fall, once per biome)`

### Task 2: The Collapse (outrun the floor)

**Files:** Create `src/game/floors/collapse.js`. Modify `index.js` (register), `render.js` (crack band overlay, minimap) and `terrain.js` (`tileInfoAt` for a crumbling tile). Test: `tests/floorCollapse.mjs`.

**Interfaces:**
- Module: `{ id: 'collapse', name: 'The Collapse', icon: '🪨', minDepth: 3, weight: 8, fallDamage: 0.2, noBlackMarket: true }`.
- Copy:
  - rule: `'The floor crumbles behind you, from the entrance toward the stairs.'`
  - counter: `'Keep moving. Side pockets hold loot, if you dare the detour.'`
- Constants: `START_TURN = 6`, `FRONT_EVERY = 2` (turns per collapsed line), `BAND = 2` (lines shown cracking ahead of the front), `FLEE_RANGE = 3`.
- `floorState`: `{ axis: 'x'|'y', turn: 0, front, stopAt, sinceAdvance: 0 }`.
  - `front` is the first line (column if axis `x`, row if `y`) not yet collapsed. It starts at 1.
  - `stopAt` is the first line of the stairs room. Lines at or past `stopAt` never collapse.
- Exported helper: `crackingLines(state) => number[]`, the next `BAND` lines from `front` when `turn >= START_TURN - BAND*FRONT_EVERY`, else `[]`. Render and tests use it.

- [ ] **Step 1: Write the failing E2E** `tests/floorCollapse.mjs` (forced via `pendingFloorType = 'collapse'`, level 7, hero HP set high). It checks:
  - **Generation**, 50 seeds:
    - 5-8 rooms along one axis, connected in a chain.
    - At least 2 side pockets, each with a chest.
    - The stairs are reachable.
    - `stopAt` is less than or equal to every tile of the stairs room on the axis.
    - The hero starts in the first room.
  - **Timing:**
    - The chip shows `Collapse in 6`, then `Collapse in 5` after one turn.
    - No line collapses before turn 6.
    - From turn 6, the front advances one line every 2 turns.
    - Collapsed tiles are `11`. Lines in `crackingLines` show a crack overlay, and `tileInfoAt` reads "Crumbling floor".
    - After that the chip shows `Front: N tiles behind`, where N is the leader's axis coordinate minus `front`.
  - **Falling:**
    - An enemy on a collapsing line dies with `killedBy === 'a fall'` and no drop.
    - A non-leader companion is pulled up beside the leader.
    - The hero on a collapsing line (as leader, and as follower while a companion leads) drops to the next level exactly once, with HP equal to `max(1, hp - round(maxHp*0.2))`.
  - **Flee:** an aware melee foe within 3 lines of the front steps away from it, so its axis coordinate grows.
  - **Edge cases:** the stairs room never collapses, even after 400 turns. A Black Market never spawns (100 forced generations with the stall chance at 1).
- [ ] **Step 2: Run** it. Expected: FAIL (`collapse` is unknown).
- [ ] **Step 3: Implement `collapse.js`.**
  - Generation draws a horizontal chain into a 60×60 map, then transposes when `axis === 'y'`: write through `set(a, b, tile)`, which maps to `map[b][a]` or `map[a][b]`.
    - Rooms are 6-9 long and 7-11 wide, centred on the middle line ±4, with 2-4 tile corridors between them.
    - Middle rooms get a 3×3 side pocket with 50% chance (at least 2 in total), 3-5 tiles off the room's side through a 1-wide corridor. Each pocket holds a chest.
    - Rooms other than the first and last get 1-3 enemies, plus 1 more past B06.
    - Torches go at the room tops. The stairs go at the last room's centre.
  - `onTurn`:
    - `turn++`.
    - When `turn >= START_TURN` and `++sinceAdvance >= FRONT_EVERY` and `front < stopAt`, collapse line `front`: every non-wall tile becomes `11`, and the chests, shrines, items and torches on it are removed. Then `front++`, `sinceAdvance = 0`, `triggerCameraShake(4, 140)`, and log the first time: "The floor behind you crumbles into the dark!"
    - Actors on the line:
      - Enemies not flying (`FLYING = ['fire_elemental','void_archon']`) go through `fallIntoChasm`.
      - The leader, or the hero, calls `dropPartyToNextFloor('The floor gives way beneath you!')`.
      - Other companions are pulled up beside the leader (`fallIntoChasm` handles allies).
  - `enemyTurn(g, enemy)`: an aware, non-flying foe whose axis coordinate minus `front` is at most `FLEE_RANGE`, while `turn >= START_TURN - 2`, takes one step (`floorEnemyStep`, A*) toward the tile 6 lines further on. Returns true. All others return false.
  - `hud(g)`: `Collapse in ${START_TURN - turn}` before the start, else `Front: ${leaderAxis - front} tiles behind`.
  - Render:
    - In `renderFloorOverlay`, draw hairline cracks plus a static dark-amber edge on the non-chasm tiles of the cracking lines (pulsing alpha unless Reduce Motion).
    - On the minimap, draw the cracking lines with dotted amber pixels.
  - Register in `FLOORS`.
- [ ] **Step 4: Run** `tests/floorCollapse.mjs` until ALL PASS. Also run `floorGenFuzz`.
- [ ] **Step 5: Commit** `feat(floors): The Collapse — outrun the crumbling floor`

### Task 3: Rising Tide (high ground)

**Files:** Create `src/game/floors/tide.js`. Modify `index.js`, `render.js` (tier shading, flood overlay, shimmer, minimap) and `terrain.js` (`tileInfoAt` flood labels). Test: `tests/floorTide.mjs`.

**Interfaces:**
- Module: `{ id: 'tide', name: 'Rising Tide', icon: '🌊', minDepth: 7, weight: 8 }`.
- Copy:
  - rule: `'The flood rises one tier every 10 turns. Flooded ground is slow, and the deepest water hurts.'`
  - counter: `'Climb to high ground. The stairs are on the highest tier.'`
- Constants: `RISE_EVERY = 10`, `MAX_LEVEL = 2`, `SHIMMER = 2`.
- `floorState`:
  - `heights`: a string of length `mapWidth*mapHeight`, read as `heights[y*W+x]`. `'0'` is low, `'1'` mid, `'2'` high, `'-'` not floor.
  - `level` (0-2), `risesIn`, `kind`.
  - `kind` comes from the biome: `'water'` (catacombs, drowned), `'magma'` (forges) or `'ooze'` (void).
- Exported helpers:
  - `tierAt(state, x, y, W) => -1|0|1|2`
  - `floodAt(state, x, y, W) => 'none'|'shallow'|'deep'`. A tile is flooded when `tier < level`, and deep when `tier < level - 1`.
  - `aboutToFlood(state, x, y, W) => boolean`: true when `risesIn <= SHIMMER`, `level < MAX_LEVEL`, and the tile's tier equals `level`, or equals `level - 1` (it is about to turn deep).

- [ ] **Step 1: Write the failing E2E** `tests/floorTide.mjs` (forced, level 8). It checks:
  - **Generation**, 50 seeds:
    - All three tiers exist, and the high tier is at least 10% of the floor tiles.
    - The stairs are on tier 2, the hero starts on tier 0, and the stairs are reachable.
    - `kind` matches the biome for each of the 4 live biomes.
  - **Rising:**
    - The chip reads `Rises in 10` and counts down.
    - At turn 8, tier 0 reports `aboutToFlood`, and the log has "The water is rising!" (or "magma" / "ooze", matching the kind).
    - At turn 10, level is 1, tier 0 is shallow, and `risesIn` resets to 10.
    - At 20, tier 0 is deep and tier 1 is shallow. Level never passes 2.
  - **Wading:**
    - The hero stepping onto a shallow tile gives enemies a catch-up turn (Task 1 hook).
    - An enemy entering shallow gets `diagDebt >= 10`.
    - A resistant native (`tide_leech`) gets no debt and no damage.
  - **Deep damage** at the end of a turn, standing on deep:
    - water: the hero loses `hazardDamage(4)`.
    - magma: burn is applied.
    - ooze: chill is applied.
    - An enemy on deep takes `terrainHazardDamage(4)`.
  - **Pathing:** a land foe's path cost is +4 on shallow and +10 on deep (via `pathCost`), and 0 for natives.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement `tide.js`.**
  - Generation:
    - `g.generateCaverns()` (re-roll up to 12 times until the stairs are reachable), then `g.routeModifier = null`.
    - Step distance (BFS, 4-way, from the hero) to every reachable floor tile. Move the stairs to the farthest tile (reset the old stairs tile to floor).
    - Then compute the BFS distance `d` from the stairs. Tiles with `d <= 0.3*max` are tier 2, `d <= 0.62*max` tier 1, and the rest tier 0. Unreachable floor tiles are tier 0.
    - Set `state = { heights, level: 0, risesIn: RISE_EVERY, kind }`.
  - `onTurn`:
    - `risesIn--`.
    - When `risesIn === SHIMMER` and `level < MAX_LEVEL`, log the rising message (`log-combat-enemy`).
    - At 0, if `level < MAX_LEVEL`, then `level++`. `risesIn = RISE_EVERY`. Shake (5, 160), and log "The flood rises a tier!".
    - Then deep damage to everyone standing on deep, skipping `resistsTile(actor, 15)` natives:
      - water: damage only.
      - magma: damage plus `burn` 2.
      - ooze: damage plus `chill` 2.
      - The hero gets `hazardDamage(4)` with `lastAttacker = 'the flood'`. Companions go through `damageCompanion`. Enemies take `terrainHazardDamage(4)` with `killedBy = 'the flood'`.
  - `stepCost(g, actor, x, y)`: 1 when `floodAt` is not `'none'` and the actor does not resist tile 15. Else 0.
  - `pathCost(g, actor, x, y)`: 0 for the hero and companions. Otherwise shallow 4 and deep 10 (0 for resistant natives).
  - `hud`: `Rises in ${risesIn}`, or `Flood at its peak` at `MAX_LEVEL`.
  - `tileInfoAt`: on a flooded tile, `{ name: 'Flood (shallow)' | 'Flood (deep)', desc }`.
  - Render:
    - Tier shading: tier 0 gets a 0.18 black overlay and tier 1 gets 0.08.
    - Flood overlay colours: water `rgba(56,189,248,.35/.55)`, magma `rgba(249,115,22,.4/.6)`, ooze `rgba(168,85,247,.35/.55)` (shallow/deep). Deep water also gets a wave-line pattern, so depth is not read by colour alone.
    - About-to-flood tiles get a dashed outline (static under Reduce Motion).
    - Minimap: flooded tiles in the kind's colour.
  - Register.
- [ ] **Step 4: Run** `floorTide` until ALL PASS. Also run `floorGenFuzz`.
- [ ] **Step 5: Commit** `feat(floors): Rising Tide — flood tiers, wading, deep water`

### Task 4: Sentry Keep (stealth)

**Files:** Create `src/game/floors/keep.js`. Modify `index.js`, `terrain.js` (`OBJECT_INFO.bell`), `render.js` (sight tiles, bell object, ❓/❗/💤 marks) and `items.js` if needed. Test: `tests/floorKeep.mjs`.

**Interfaces:**
- Module: `{ id: 'keep', name: 'Sentry Keep', icon: '🏰', minDepth: 3, weight: 10 }`.
- Copy:
  - rule: `'Sentries patrol and sleepers doze. A sentry that sees you runs to ring an alarm bell.'`
  - counter: `'Stay out of their sight cones, strike sleepers first, or smash the bells.'`
- Constants: `SIGHT = 5`, `BELL_HP = 2`, `WAVE = 3` (plus `floor(level/6)`).
- Enemy fields:
  - `keepRole`: `'sentry'` or `'sleeper'`.
  - `keepState`: `'patrol'`, `'suspicious'`, `'alarm'` or `'fight'`.
  - `patrol`: an array of `{x,y}` waypoints, with `patrolIdx`.
  - `facing`: `[dx,dy]`.
  - `asleep`: a boolean (sleepers only).
- `floorState`: `{ rung: false, vault: {x,y} }`. Bells are destructibles `{ type: 'bell', hp: 2 }`.
- Exported helper: `sightTiles(g, enemy) => {x,y}[]`. It covers the tiles within Chebyshev `SIGHT`, inside the facing cone (forward distance `f >= 1` and `|lateral| <= f`), with `g.hasClearLine` from the enemy. It returns empty for sleepers and for any foe whose `keepState` is `alarm` or `fight`.

- [ ] **Step 1: Write the failing E2E** `tests/floorKeep.mjs` (forced, level 5). It checks:
  - **Generation**, 50 seeds:
    - An outer wall ring with exactly 1 gate.
    - 2-3 bells, reachable.
    - At least 2 sentries with patrol loops of at least 2 waypoints. At least 2 sleepers with `asleep === true`.
    - One chest at `floorState.vault` with `guaranteed === 'epic'` and `mimic === false`.
    - The stairs inside the keep and reachable. The hero in the yard and outside every sight cone.
  - **Patrol:** an unseen sentry moves along its waypoints and turns to face its step.
  - **Spotting:**
    - Hero inside a cone: the sentry goes `suspicious` (no move that turn), then `alarm` the next turn if the hero is still in the cone. It then walks toward the nearest bell.
    - Hero leaving the cone during the suspicious turn: back to `patrol`.
  - **Ring:** an alarmed sentry next to a bell rings it.
    - `rung === true`, and every foe is `aware` and not `asleep`.
    - At least `WAVE` new aware foes, and the chip reads `Alarm raised`.
    - The vault chest no longer has `guaranteed`.
    - The log has "The alarm bell rings!".
  - **Counters:**
    - Killing the running sentry before it arrives means no ring.
    - With every bell smashed (2 hits each, logged), a spotting sentry becomes `fight` without ringing.
    - A sleeper's first hit is doubled and the second is not (Task 1).
    - The chip reads `Unseen` until a ring.
  - **Default wake-up skipped:** a hero standing next to a sleeper for 3 turns doesn't wake it.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement `keep.js`.**
  - Generation:
    - Fill the yard (rows and columns 3..56) with floor and 10-16 cover blocks (2×2 walls, or a crate), never within 3 of the keep wall.
    - The keep is a wall ring at x and y 15..45 with 1 gate in the middle of a random side.
    - Inside is a 3×3 grid of halls separated by 1-tile walls, opened with 1-wide doors on a random spanning tree plus 1-2 extra doors.
    - The hero starts in the yard 6-8 tiles outside the gate. The stairs go in the hall farthest (in grid hops) from the gate hall. The vault chest goes in another far hall.
    - Bells: 1 in the yard within 6 of the gate, and 1-2 in halls.
    - Sentries:
      - 2 in the yard on a rectangle loop around the keep, at 3 tiles from the wall, with 4 corner waypoints.
      - 1-2 in halls, on 2-waypoint loops between hall centres.
      - Each faces its first waypoint.
    - Sleepers: 2-5 in halls, plus 1 more past B06.
    - The first and last spawns come from `g.spawnEnemy`, then get the role fields set.
    - Validate that the stairs, every bell and the vault are reachable, and that no sight cone covers the start. Retry up to 30 times with `clearFloorContents`.
  - `unawareTurn(g, enemy)`:
    - Sleepers do nothing and return true.
    - Sentries:
      - Seen check: any standing party member on a `sightTiles` tile, or Chebyshev-adjacent. The hero counts as unseen while `playerInSmoke()`.
      - `patrol` + seen: become `suspicious`, face the seen member, log "A sentry spots something...", return true.
      - `suspicious` + seen: become `alarm`, `aware = true`, log "The sentry runs for the bell!", return true.
      - `suspicious` + not seen: back to `patrol`.
      - `patrol` + not seen: step toward `patrol[patrolIdx]` with `floorEnemyStep` and A*. On arrival, `patrolIdx` advances (it wraps). Update `facing`. Return true.
  - `enemyTurn(g, enemy, target)`:
    - A sentry that is aware while in `patrol` or `suspicious` (for example after being hit) becomes `alarm`.
    - In `alarm`: if no bell stands, become `fight` and return false. If Chebyshev ≤ 1 to the nearest bell, `ringBell(g, bell)` and return true. Otherwise A*-step toward it and return true.
    - Everything else returns false.
  - `ringBell(g, bell)`:
    - Do nothing if `rung` is already set.
    - Set `rung = true`. Every enemy: `aware = true`, `asleep = false`, `keepState = 'fight'`.
    - Remove `guaranteed` from the vault chest.
    - `g.spawnAmbush({ rx: bell.x-4, ry: bell.y-4, rw: 9, rh: 9, count: WAVE + floor(level/6), spawned: false })`.
    - Shake (8, 220), `sfx.playHurt()`, and log `'The alarm bell rings! The whole keep wakes.'`.
  - `hitObject` for a bell: hp−1 with a damage number. At 0: remove it, set the tile to floor, log "The bell is smashed. It will never ring." Return true.
  - `hud`: `Unseen` or `Alarm raised`.
  - Render:
    - Sight tiles of visible `patrol` and `suspicious` sentries: amber `rgba(251,191,36,.16)`, or `.28` with an eye-dot when suspicious.
    - The bell object: a bronze bell shape.
    - Marks: ❓ for `suspicious`, ❗ (persistent) for `alarm`, 💤 only for `asleep`.
  - Register. Add `bell` to `OBJECT_INFO` ("Rings the alarm. Smash it (2 hits) to silence it.").
- [ ] **Step 4: Run** `floorKeep` until ALL PASS. Also run `floorGenFuzz` and `damage`.
- [ ] **Step 5: Commit** `feat(floors): Sentry Keep — patrols, sight cones, alarm bells, Unseen vault`

### Task 5: Old Mine Rails (ore carts)

**Files:** Create `src/game/floors/rails.js`. Modify `index.js` and `terrain.js` (`TILE.RAIL = 18`, `PUSH_LANDING` gets 18, `TERRAIN_INFO[18]`, `OBJECT_INFO` for cart, lever and ore_vein). Modify `render.js` (rail tile with junction arrow, cart, lever, ore vein, cart path telegraph, minimap) and `combat.js` (`playStepFor`: rail is `'stone'`). Test: `tests/floorRails.mjs`.

**Interfaces:**
- Module: `{ id: 'rails', name: 'Old Mine Rails', icon: '⛏️', minDepth: 3, weight: 8 }`.
- Copy:
  - rule: `'Bump an ore cart from behind and it rolls until it hits something, hurting everyone in its path.'`
  - counter: `'Line carts up on foes. Levers flip junctions. Ore veins pay out after 3 hits.'`
- Constants: `CART_STEPS = 60`, `WINDUP = 2`, `VEIN_HITS = 3`.
- Destructibles:
  - `{ type: 'cart', under: 18, windup?: n, dir?: [dx,dy] }`
  - `{ type: 'lever', junction: 'x,y' }`
  - `{ type: 'ore_vein', hp: 3 }`
- `floorState`: `{ junctions: { 'x,y': { exits: [[dx,dy]...], exit: index } } }`.
- Exported helpers:
  - `cartPath(g, cart, dx, dy) => { path: {x,y}[], stop: 'wall'|'end'|'cart'|'barrel'|'actor'|'limit', barrel?: {x,y} }`. The path lists the tiles the cart passes, in order, excluding its start.
  - `rollCart(g, cart, dx, dy)`.

- [ ] **Step 1: Write the failing E2E** `tests/floorRails.mjs` (forced, level 5). It checks:
  - **Generation**, 50 seeds:
    - 3-5 rail lines, at least 1 junction with a lever.
    - 3-5 carts on rail, 3-6 ore veins in walls beside open tiles.
    - The stairs are reachable with carts as walls.
    - Every lever is reachable.
  - **Push:**
    - The hero bumping a cart along its rail rolls it to the end of the line. The cart's old tile goes back to `18`.
    - A cart pushed into a wall end stops on the last rail.
    - A side bump doesn't move it ("won't roll that way").
    - A barrel blast next to a cart doesn't move it.
  - **Hits:**
    - Each enemy in the path takes `terrainHazardDamage(14)` and is shoved to a free side tile, and the cart continues.
    - If an enemy has no free side, the cart stops in front of it.
    - A companion in the path takes damage through `damageCompanion`.
  - **Barrel:** a barrel on the path explodes once, and the cart stops on the tile before it.
  - **Junction:**
    - A cart passing a junction leaves by its `exit`. If `exit` is where the cart came from, it goes straight on.
    - Bumping the lever cycles `exit` and logs the new direction.
  - **Loop limit:** a hand-built rail loop stops the cart within 60 steps.
  - **Enemy push:**
    - An aware foe beside a cart whose path covers the hero starts a wind-up: `windup === 2`, and the render path telegraph appears.
    - The cart rolls 2 turns later.
    - An aware foe standing on a winding cart's path steps off it.
  - **Ore veins:** 3 bumps give gold (`gold` rises), and the tile becomes floor.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement `rails.js`.**
  - Generation:
    - `g.generateDungeon()`, then lay 3-5 straight lines.
    - Each line: a random axis, a fixed coordinate in 4..55, and a span of 14-30 inside 3..56.
    - Skip a line that touches the start, the stairs, a chest, a shrine, or a tile not in {0,1}. Otherwise set its tiles to `18`.
    - The second line is chosen to cross the first. Every crossing of perpendicular lines becomes a junction, whose exits are its rail neighbours.
    - Each junction gets a lever on an orthogonally adjacent non-rail tile (tile 4). Keep it only if the stairs stay reachable.
    - Carts: 3-5 on random non-junction rail tiles, each kept only if the stairs stay reachable (as in Spore Garden's `tryPlant`).
    - 0-2 barrels on rail tiles.
    - Ore veins: 3-6 wall tiles with a 4-neighbour of floor or rail.
  - `cartPath`:
    - Step along `(dx,dy)`.
    - On a junction tile, switch direction to `exits[exit]`, unless that is the reverse of the incoming direction. In that case keep straight if the next tile is rail, else stop with `'end'`.
    - Stop before: a non-rail tile (`'wall'` or `'end'`), another cart (`'cart'`), a barrel (`'barrel'`, recording its position), or `CART_STEPS` (`'limit'`).
    - An actor on the next tile is listed in the path. The roll decides whether they shove or block.
  - `rollCart`:
    - Walk the path.
    - For each actor on the next tile: hit them. Enemies take `terrainHazardDamage(14)` with `killedBy = 'an ore cart'`. The hero takes `damagePlayer(hazardDamage(10))` with `lastAttacker = 'an ore cart'`. Companions take `damageCompanion(c, terrainHazardDamage(10), 'an ore cart')`.
    - Then shove them perpendicular, to a free side (`pushActor`, which handles the hero too via a small direct move). If no side is free, the cart stops.
    - Move the cart: restore the old tile to `cart.under`, and set the new tile to 4.
    - At a barrel, call `g.explodeBarrel`.
    - Then shake (6, 160), `sfx.playHit()`, `checkEnemyDeaths()`, and handle game over if the hero has died.
  - `hitObject(g, d, by)`:
    - `cart`: if `by` is not Chebyshev-adjacent, do nothing and return true. The direction is `sign(d - by)`. If it is diagonal, or the next tile that way isn't rail and the cart's own tile isn't a junction that allows it, log "The cart won't roll that way." Otherwise roll at once.
    - `lever`: cycle `exit`, log `The junction now sends carts ${arrow}`.
    - `ore_vein`: hp−1. At 0, `g.dropGoldAt(x, y, 20 + level*6)`, set the tile to floor, log "The ore vein gives up its gold."
    - Return true for these three types and false otherwise.
  - `enemyTurn(g, enemy, target)`:
    - If the foe is aware and standing on the predicted path of any winding cart, step to a free 8-neighbour that's off that path, and return true.
    - Else, if it is aware and orthogonally adjacent to a cart that isn't winding, and `cartPath` in the push direction contains a party member's tile: with chance 0.5, set `windup = WINDUP` and `dir`, log `${enemy.name} shoves an ore cart!` when visible, and return true.
    - Else return false.
  - `onTurn`: each cart with `windup` decrements it. At 0 it rolls along `dir`, and `windup` and `dir` are removed.
  - `hud`: `Carts ${carts}`.
  - Render:
    - Rail: two rails plus sleepers along the axis of its rail neighbours. Junctions get a small arrow toward their exit (shape, not colour).
    - Cart: a box on wheels. Lever: a stick at its angle. Ore vein: wall texture with gold flecks.
    - The winding path is drawn as a dashed red line with arrowheads (static under Reduce Motion).
    - Minimap: rails in brown.
  - Register.
- [ ] **Step 4: Run** `floorRails` until ALL PASS. Also run `floorGenFuzz`, `terrainReactions` and `tileInspect`.
- [ ] **Step 5: Commit** `feat(floors): Old Mine Rails — rails, rolling carts, junctions, ore veins`

### Task 6: The Hunt (something is tracking you)

**Files:** Create `src/game/floors/hunt.js`. Modify `index.js`, `terrain.js` (`OBJECT_INFO.hunter_seal`) and `render.js` (seal object, Hunter aura). Test: `tests/floorHunt.mjs`.

**Interfaces:**
- Module: `{ id: 'hunt', name: 'The Hunt', icon: '🐺', minDepth: 7, weight: 6, oncePerBiome: true, noBlackMarket: true }`.
- Copy:
  - rule: `'A horn sounds. In 15 turns the Hunter enters. Killing it yields a legendary item.'`
  - counter: `'Touch the three seals to weaken it, or run: the stairs are always open.'`
- Constants: `HORN_TURNS = 15`, `SCENT_LEN = 30`, `SEAL_MULT = 0.75`, `HP_MULT = 4`, `ATK_MULT = 1.6`, `LUNGE_CHANCE = 0.35`.
- Skins by biome:
  - catacombs: `{ name: 'Bone Huntsman', icon: '💀', color: '#e5e7eb' }`
  - forges: `{ 'Forge Ravager', '🐗', '#f97316' }`
  - drowned: `{ 'Drowned Stalker', '🦈', '#2dd4bf' }`
  - void: `{ 'Void Hound', '🐺', '#a855f7' }`
- `floorState`: `{ hornIn, entry: {x,y}, scent: [{x,y}], seals: 0, spawned: false, slain: false }`.
- The Hunter enemy has `hunter: true`, `aware: true` and `noDrop: true`.

- [ ] **Step 1: Write the failing E2E** `tests/floorHunt.mjs` (forced, level 8). It checks:
  - **Generation**, 50 seeds:
    - Standard rooms with exactly 3 seals in 3 different rooms.
    - Every seal is reachable and at least 8 steps from the start.
    - `hornIn === 15`, and the stairs are reachable.
  - **The horn:**
    - The arrival log has "A hunting horn sounds".
    - The chip shows `Horn: 15`, then counts down.
    - At `hornIn === 2`, a second warning is logged.
    - At 0 the Hunter spawns: at least 8 tiles from the leader, aware, with the biome-skin name, and stats of about the base times `HP_MULT` / `ATK_MULT`.
    - The chip then shows `Hunter: N tiles` with `pulse: true`.
  - **Seals:**
    - Touching a seal before the spawn: the Hunter spawns with `hp` and `atk` multiplied by 0.75.
    - Touching one after the spawn multiplies its current `hp`, `maxHp` and `atk` by 0.75.
    - The seal tile becomes floor, and the log says "The seal breaks. The Hunter weakens."
  - **Scent:**
    - With the Hunter out of sight (a wall between), it moves along the hero's last tiles in order. It is never farther from the scent trail after a step.
    - `scent` keeps at most 30 entries.
  - **Sight:** within 8 tiles with a clear line, it closes in by A*.
  - **Crates:** a crate between it and the hero is smashed, which uses its turn.
  - **Lunge:** at distance 2, a lunge creates a thin telegraph on the target tile with `turnsLeft === 1`.
  - **Kill:** a legendary item is added to the inventory, or put on the ground if the bag is full. `slain === true`, and the chip reads `Hunter slain`.
  - **Stairs:** descending is allowed at any time.
  - **Once per biome:** after one Hunt at B07, rolls and route offers for B08-B10 never include `hunt`, and B11 can.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement `hunt.js`.**
  - Generation:
    - `g.generateDungeon()`, then pick 3 rooms other than the start's, spread out: a greedy farthest-first pick on room centres, each at least 8 BFS steps from the start.
    - Put a seal (tile 4, `{type: 'hunter_seal'}`) at a free tile near each centre, kept only if the stairs stay reachable.
    - State: `entry` is the start, `hornIn = HORN_TURNS`.
    - Log the horn at the end of generate. Generation logs are fine because `generateLevelInner` logs too.
  - `onTurn`:
    - Push the leader's tile onto `scent`, ignoring a repeat of the last entry, and trim to 30.
    - If not yet spawned: `hornIn--`. At 2, log "The horn sounds again. The Hunter is near." At 0, call `spawnHunter`.
  - `spawnHunter(g)`:
    - Tile: `entry` if it is at least 8 Chebyshev from the leader and free. Otherwise the reachable free tile farthest from the leader.
    - `g.spawnEnemy`, then override with the skin. `hp = maxHp = ghostHp = round(hp*HP_MULT*SEAL_MULT^seals)`, `atk = round(atk*ATK_MULT*SEAL_MULT^seals)`, `def += 3`, `xpReward *= 4`.
    - Clear `elite` and `affixes`. Set `aware`, `hunter` and `noDrop`.
    - Shake (10, 240), and log `'${name} has entered the floor!'`.
  - `enemyTurn(g, enemy, target)` for the Hunter:
    - Chebyshev 1: return false (normal melee).
    - `sees` = Chebyshev ≤ 8 and `hasClearLine`. Then:
      - If `sees`, Chebyshev is 2, and `Math.random() < LUNGE_CHANCE`: push a thin telegraph on the target (`dmg: atk*1.5`, `turnsLeft: 1`, `source: name`), log "${name} crouches to lunge!", return true.
      - If `sees`, the goal is the target.
      - Otherwise the goal is the scent tile after the newest scent tile within Chebyshev 1 of it. If none is within 1, the goal is the nearest scent tile.
    - Path with A* on a map copy where crate and barrel tiles count as floor.
    - If the first step is a crate or barrel tile, call `g.breakDestructibleAt(x, y, enemy)` and return true.
    - Otherwise call `g.floorEnemyStep` and return true.
  - `hitObject` for a `hunter_seal` (by an adjacent party member):
    - Remove it, set the tile to floor, `seals++`.
    - If the Hunter lives, scale its `hp`, `maxHp` and `atk` by `SEAL_MULT` (rounded, `hp` at least 1).
    - Log the message with the count: `(${seals}/3)`.
  - `onEnemyDeath(g, enemy)` for the Hunter: `slain = true`, then add `g.generateProceduralItem('legendary')` to the inventory. If the bag is full, drop it at the Hunter's tile with the pop animation. Log `'The Hunter falls. Its trophy: ${item.name}!'`.
  - `hud`: before the spawn, `Horn: ${hornIn}`. While alive, `Hunter: ${cheb} tiles`. After, `Hunter slain`.
  - `hudPulse`: true while the Hunter is spawned and alive.
  - Render:
    - The seal is a ringed stone disc with a rune.
    - The Hunter gets a dark red pulsing aura ring (static under Reduce Motion) and its emoji drawn at 1.25× size.
  - Register. Add `hunter_seal` to `OBJECT_INFO` ("Touch it to weaken the Hunter.").
- [ ] **Step 4: Run** `floorHunt` until ALL PASS. Also run `floorGenFuzz` and `floorChoice`.
- [ ] **Step 5: Commit** `feat(floors): The Hunt — horn, scent-tracking Hunter, seals, legendary trophy`

### Task 7: Full verification

**Files:** Modify `tests/floorSave.mjs` (5 new cases), `tests/floorGenFuzz.mjs` (it picks up the new floors from the registry, so only floor-specific checks need adding), `tests/floorUi.mjs` (the Atlas lists 10 floors).

- [ ] **Step 1: Add `floorSave` cases.**
  - collapse: turn 9 with the front advanced.
  - tide: level 1 with `risesIn` 4.
  - keep: one sentry suspicious, one bell smashed, `patrolIdx` moved.
  - rails: one cart winding, one junction flipped.
  - hunt: spawned, 1 seal touched, 5 scent tiles.
  - Each case compares its state and the chip across a round trip. Run it. Expected: ALL PASS.
- [ ] **Step 2: Run the fuzz.** `floorGenFuzz` covers 200 seeds × 4 biomes per floor at B07 or B08 (and B14), plus B03 for the B03 floors. Stairs must be reachable, and generation must never throw. Expected: ALL PASS.
- [ ] **Step 3: Run the full suite.** Unit `npm test`, `npm run build`, then the E2E:
  - floorHooks, floorCollapse, floorTide, floorKeep, floorRails, floorHunt
  - floorSave, floorGenFuzz, floorReviewFixes, floorFramework, floorChoice, floorUi
  - floorSpan, floorSpores, floorSanctum, floorRift, floorLabyrinth
  - fuzz, critical, high, medium, low, phase3, phase6Polish
  - companions, damage, terrainHazards, terrainReactions, terrainJuice, tileInspect
  - partyControlE2E, hudAndZoom

  Expected: all pass with no page errors.
- [ ] **Step 4: Commit** `test(floors): batch 2 save/resume and fuzz coverage`
