# Stage 1: Floor Choice and Floors Batch 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a floor-type registry, offer floor types on route-choice floors, roll them on other random floors, and ship five new floors (Sundered Span, Spore Garden, Sealed Sanctum, Rift Isles, Lantern Labyrinth), with intro cards, a HUD chip, a Codex Floor Atlas, and the Stage 0 carry-overs (terrain juice, minimap hazard colours and shapes).

**Architecture:** One module per floor under `src/game/floors/`, registered in `src/game/floors/index.js`. A floor's live state is plain JSON in `this.floorState`, so save and resume are uniform (`floorType` + `floorState` in the run save). Generation calls the chosen module's `generate(g)` in place of the standard/caverns generator. Optional hooks plug into existing systems: `onTurn` (per-turn), `onEnter` (from `enterTile`), `pathCost` (added to `hazardPathCost`), `fovRadius`, `hud`. Blocking floor objects (thornvine, puffcap, bloodbloom, ward pillar, brazier) are destructibles on tile 4 with a `type`, so walls, A*, reachability and blasts already treat them correctly.

**Tech Stack:** JavaScript ES modules, React + Vite, canvas renderer, `node --test` unit tests, Playwright (`playwright-core` via `tests/browser.mjs`) E2E scripts against the Vite dev server (`window.game`).

**Spec:** `docs/superpowers/specs/2026-12-22-new-floor-types-design.md` (sections "The ten floors" 1, 3, 6, 9, 10; "Scheduling"; "UI"; "Approaches" A; "Terrain" Stage 0 items 4-5; "Build order" stage 1; "Testing")

## Global Constraints

- Worktree `C:\Users\Admin\dc-terrain`, branch `feat/terrain-floors-biomes`. Never touch `C:\Users\Admin\dc-slots` (owner's dev server on 5173).
- E2E runs against `npm run dev -- --port 5174 --strictPort` from this worktree; pass `http://localhost:5174/` to each test script.
- Generation may only use `Math.random` inside `generateLevel` (Daily is seeded there). Turn-time randomness (reshuffles, waves) may use `Math.random` outside it.
- B01, bosses (every 5th), camps (every 4th) are unchanged. Trials, Boss Rush, Endless never get new floor types. Daily gets them by roll, never by choice.
- Every lethal rule is telegraphed at least 2 turns ahead; timers count turns, never seconds.
- Every warning uses shape or text, not colour alone. Shake respects the shake setting; motion respects Reduce Motion; vibration respects a new `vibration` setting (default on).
- New tile codes: `16` cracked bridge, `17` rift pad. Both walkable.
- Biome skins: every floor draws with the current biome's texture set and hazard flavour (Forges lava glow under Span bridges, Drowned water, etc.); per-floor art beyond that is out of scope for this stage.
- Tuning values (one place each, in the floor module): `FLOOR_RATE = 0.4`, `FLOOR_RATE_B02 = 0.6`, weights and min depths as the spec lists.
- Commit after each task with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Every generated floor is finishable** → stairs reachable from the start for 200 seeds per floor in each of the 4 biomes, counting bridges and rift pads; no softlock from a broken cracked bridge on the critical path (cracked bridges never sit on the only route to the stairs). Test in Task 10.
2. **Daily determinism** → the same Daily seed yields the same floor type and identical map for B02-B12. Test in Task 1.
3. **Save and resume mid-floor** → reloading restores floor type, floor state (cracked counts, lit braziers, broken pillars, pad pairs, Watcher position, plants) and the HUD chip; an old save with no `floorType` resumes as a standard floor. Test in Task 10.
4. **Teleport and fall edge cases** → an enemy pushed off a bridge dies once with XP and no drop; a rift pad whose pair is occupied does not stack two actors; the Watcher never moves on a turn it is visible. Tests in Tasks 4, 7, 8.
5. **The route-choice screen with a thin pool** → at B03 only types with min depth ≤ 3 are offered, never a repeat of the last three new floors, and if fewer than two qualify the free slots fall back to standard paths. Test in Task 2.

---

### Task 1: Floor registry, roll, save and depth label

**Files:**
- Create: `src/game/floors/index.js`
- Modify: `src/game/generation.js` (`generateLevelInner`), `src/game/run.js` (serialize/load), `src/game/core.js` (run reset of `recentFloors`), `src/game/terrain.js` (`hazardPathCost` adds floor `pathCost`; `enterTile` calls floor `onEnter`), `src/game/combat.js` (`postTurnSystems` calls floor `onTurn`; `getFovRadius` honours floor `fovRadius`)
- Test: `tests/floorRegistry.test.mjs`, `tests/floorFramework.mjs` (E2E)

**Interfaces:**
- Produces (`src/game/floors/index.js`):
  - `FLOOR_RATE = 0.4`, `FLOOR_RATE_B02 = 0.6`
  - `FLOORS` — array of floor modules (empty until Tasks 4-8 add theirs).
  - Floor module shape: `{ id, name, rule, counter, minDepth, weight, generate(g), onTurn?(g), onEnter?(g, actor), pathCost?(g, actor, x, y) => number, fovRadius?(g) => number, hud?(g) => string, onStairs?(g) => string | null }`.
  - `availableFloors(depth, recent, registry = FLOORS)` — modules with `minDepth <= depth`, not in `recent` (last 3 ids).
  - `pickFloorType(depth, recent, rng, registry = FLOORS)` — weighted pick from `availableFloors`, or `null`.
  - `rollRandomFloor(depth, recent, rng, registry = FLOORS)` — `null` when `depth < 2` or `rng() >= (depth === 2 ? FLOOR_RATE_B02 : FLOOR_RATE)`, else `pickFloorType(...)`.
  - `floorById(id)`.
- Produces on the engine: `this.floorType` (id or null), `this.floorState` (plain object), `this.recentFloors` (last 3 ids, run-scoped), `this.currentFloor()` → module or null.
- Rules: in normal descents only, a non-boss, non-camp floor uses `this.pendingFloorType` (set by the route choice, consumed once) or else `rollRandomFloor(level, recentFloors, Math.random)`. When a floor type is chosen: `darknessFloor` and `unstableFloor` are false, `floorState = {}`, the module's `generate(g)` runs instead of gauntlet/caverns/dungeon, `recentFloors` gets the id (keep 3), and the depth label becomes `DEPTH B07 - FORGES · RISING TIDE` style (`· ${name.toUpperCase()}`).
- Save: `floorType`, `floorState`, `recentFloors`, `pendingFloorType` in `serializeRun`; load defaults to `null`/`{}`/`[]`.
- `hud.floorChip` in `emitHud`: `{ name, text }` from `currentFloor().hud(g)` when present.

- [ ] **Step 1: Write failing unit tests** `tests/floorRegistry.test.mjs` with a fixture registry (`[{ id: 'a', minDepth: 2, weight: 1 }, { id: 'b', minDepth: 3, weight: 3 }, { id: 'c', minDepth: 6, weight: 1 }]`):
  - `availableFloors(3, [], R)` ids are `['a','b']`; `availableFloors(3, ['b'], R)` is `['a']`.
  - `pickFloorType` with `rng = () => 0` returns `a`; with `rng = () => 0.99` returns `b`; returns `null` when nothing qualifies.
  - `rollRandomFloor(1, [], () => 0, R)` is `null`; at depth 2 `rng 0.55` picks (60%), at depth 4 `rng 0.55` is `null` (40%).
- [ ] **Step 2: Run** `node --test tests/floorRegistry.test.mjs` → FAIL (module missing).
- [ ] **Step 3: Implement** `src/game/floors/index.js` and the engine wiring above.
- [ ] **Step 4: Write failing E2E** `tests/floorFramework.mjs`: register a test floor at runtime by pushing a fixture module into the exported `FLOORS` (in the page: `const m = await import('/src/game/floors/index.js'); m.FLOORS.push(fixture)`, which is the same module instance the game uses under Vite) that carves a 10×10 room and sets `floorState.counter = 3`, `hud: g => 'Counter ' + g.floorState.counter`:
  - forced via `g.pendingFloorType = 'test'` then `g.level = 4; g.generateLevel()` → `g.floorType === 'test'`, depth label ends with `· TEST FLOOR`, `g.darknessFloor === false`, `hud.floorChip.text === 'Counter 3'`.
  - `onTurn` increments a counter once per `postTurnSystems`.
  - `serializeRun()` then `loadRun(data)` round-trips `floorType`, `floorState`, `recentFloors`.
  - Daily: `g.dailyMode = true; g.dailySeed = 777`, generate B02-B12 twice; `floorType` sequence and `JSON.stringify(g.map)` per level match.
- [ ] **Step 5: Run** `node tests/floorFramework.mjs http://localhost:5174/` → FAIL, then implement until PASS. Run `npm test`.
- [ ] **Step 6: Commit** `feat(floors): floor registry, roll, save and depth label`

---

### Task 2: Floor types on route-choice floors

**Files:**
- Modify: `src/game/combat.js` (stairs: build the offer), `src/game/run.js` (`chooseRoute`), `src/components/Modals.jsx` (`Route`), `src/styles/*.css` only if needed
- Test: `tests/floorChoice.mjs` (E2E)

**Interfaces:**
- Consumes: `pickFloorType`, `availableFloors`, `floorById` (Task 1).
- Produces: `this.buildRouteOffer(nextLevel) => Array<{ id, kind: 'floor' | 'standard', name, desc, icon?, danger? }>` — two floor types picked without replacement by weight from `availableFloors(nextLevel, recentFloors)` (kind `floor`, `id` = `floor:<id>`, `desc` = module `rule`), plus one standard path picked at random from Vault, Shrine, Gauntlet; free floor slots fall back to other standard paths. The modal receives `{ nextLevel, offer }` and renders `offer`. `chooseRoute('floor:<id>')` sets `pendingFloorType`; standard ids set `routeModifier` as today. Daily never opens the modal (unchanged rule).

- [ ] **Step 1: Write failing E2E** `tests/floorChoice.mjs` with fixture floors registered as in Task 1:
  - At B02 stairs with three fixture floors (min depth 3, 3, 6) the offer at B03 has exactly two `floor:` entries from the min-depth-3 pair plus one of vault/shrine/gauntlet, and the route modal shows three buttons.
  - With `recentFloors` holding both min-depth-3 fixtures, the offer has zero floor entries and three standard paths.
  - Clicking a floor button leads to a B03 whose `floorType` is that id.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; run `tests/phase3.mjs` (route flows) and `npm test`.
- [ ] **Step 5: Commit** `feat(floors): route-choice floors offer floor types`

---

### Task 3: Intro card, HUD chip, Floor Atlas

**Files:**
- Modify: `src/components/Modals.jsx` (new `FloorIntro` modal registered like `route`), `src/components/Hud.jsx` (`TopBar` floor chip next to the bounty chip), `src/game/generation.js` (open intro on first visit, else log a short banner line), `src/game/meta.js` (`meta.floorsSeen` array, saved with meta), `src/pages/Codex.jsx` (Floor Atlas section at the top of the Terrain tab)
- Test: `tests/floorUi.mjs` (E2E)

**Interfaces:**
- Consumes: module `name`, `rule`, `counter`, `hud` (Task 1).
- Produces: modal id `floorIntro` with props `{ id, name, rule, counter }`, title = floor name, body = rule then counter, one button "Got it" focused on open; any key closes. `meta.floorsSeen` gains the id on first generation of that type and the modal opens once; later visits log `"<Name>: <rule>"`. HUD chip: `<span className="topbar__floor">` with the chip text, `title` = rule. Codex: heading "Floor Atlas", one card per registered floor with `data-codex-floor={id}`; unseen floors show "Not yet found" and hide the rule.

- [ ] **Step 1: Write failing E2E** `tests/floorUi.mjs` (fixture floor): first generation opens `floorIntro` with name, rule and counter and focus on "Got it"; second generation does not open it and logs the banner; HUD shows `.topbar__floor` with the chip text; Codex Terrain tab lists `[data-codex-floor="test"]` with the rule after it was seen, and "Not yet found" before.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; run `tests/phase6Polish.mjs`, `tests/hudAndZoom.mjs`.
- [ ] **Step 5: Commit** `feat(floors): first-visit intro card, HUD chip and Floor Atlas`

---

### Task 4: Sundered Span (chasm bridges), push-off-edge

**Files:**
- Create: `src/game/floors/span.js`
- Modify: `src/game/floors/index.js` (register), `src/game/terrain.js` (`TILE.CRACKED = 16`, `TERRAIN_INFO[16]`, cracked crossing in `enterTile`), `src/game/combat.js` (new `pushActor`; gale knockback and barrel blast use it; chasm fall cost on Span), `src/game/skillActions.js` (Charge knockback uses `pushActor`), `src/game/render.js` (cracked tile hairlines), `src/game/astar.js`/roamer passable set only if tile 16 is not already walkable there
- Test: `tests/floorSpan.mjs` (E2E)

**Interfaces:**
- Module: `{ id: 'span', name: 'Sundered Span', rule: 'Bridges over a chasm. Anything pushed off an edge falls.', counter: 'Knock foes off the bridges. Cracked bridges break after two crossings.', minDepth: 2, weight: 12 }`.
- `generate(g)`: chasm (11) everywhere inside a 1-tile wall border; 5-8 rock islands (5×5 to 9×9, non-overlapping) linked by a spanning tree of 1-wide bridges (≈30% 2-wide); start on island 0, stairs on the island farthest by bridge hops; one extra vault island linked only by a cracked bridge holds a chest; 1-2 other cracked bridge tiles only on bridges that are not the sole route to the stairs (an alternate route exists). Enemies and destructibles as the standard generator does per island. `floorState = { cracks: { 'x,y': crossingsLeft } }` with 2 crossings each.
- `onEnter(g, actor)`: stepping onto a cracked tile decrements it; at 0 the tile becomes chasm (11) after the actor leaves (the actor standing on it is not dropped: it breaks behind them, logged "The bridge crumbles behind <name>!").
- `pathCost(g, actor, x, y)`: melee enemies pay +2 for tiles orthogonally next to chasm unless that tile is adjacent to their target.
- `hud(g)`: `Cracked bridges: N` (N = cracked tiles still standing).
- `pushActor(actor, dx, dy, source) => 'moved' | 'fell' | 'blocked'` on the engine: one-tile push; onto a free walkable tile → moves and `enterTile`; onto chasm (11) → an enemy falls: `hp = 0`, `killedBy = 'a fall'`, `noDrop = true` (reaped by `checkEnemyDeaths`, which skips loot when `noDrop`); a companion falls: it is downed and placed beside the leader ("<name> is pulled back up, badly hurt" — never lost); the player is never pushed by these calls. Bosses are never pushed.
- Barrel blast: actors in the 3×3 (not the centre) are pushed one tile away from the barrel after damage.
- Player chasm fall on Span: lose 20% max HP (not below 1) before descending; classic chasm elsewhere unchanged.

- [ ] **Step 1: Write failing E2E** `tests/floorSpan.mjs`:
  - generation for 50 seeds: stairs reachable from start (BFS over walkable tiles counting cracked as walkable), at least 5 islands' worth of floor, vault chest reachable only across a cracked tile.
  - a cracked tile breaks to chasm after the second crossing, and not under the actor.
  - gale-pushing an enemy toward chasm kills it once, grants XP, drops nothing, `killedBy === 'a fall'`.
  - a barrel blast next to a bridge edge knocks an enemy into the chasm.
  - a companion pushed off is downed beside the leader, not removed.
  - the player stepping into the chasm on Span loses 20% max HP and reaches the next level; on a standard floor loses nothing.
  - chip reads `Cracked bridges: N`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; run `tests/terrainHazards.mjs`, `tests/terrainReactions.mjs`, `tests/newSkills.mjs`.
- [ ] **Step 5: Commit** `feat(floors): Sundered Span with cracked bridges and push-off-edge`

---

### Task 5: Spore Garden (chain reactions)

**Files:**
- Create: `src/game/floors/spores.js`
- Modify: `src/game/floors/index.js`, `src/game/combat.js` (`breakDestructibleAt` handles plant types; destructible `hp`; poison-cloud zones in `tickFieldEffects`), `src/game/terrain.js` (`igniteTile` also burns flammable destructibles; `TERRAIN_INFO`-style info for plants via `tileInfoAt`), `src/game/render.js` (plant drawing)
- Test: `tests/floorSpores.mjs` (E2E)

**Interfaces:**
- Module: `{ id: 'spores', name: 'Spore Garden', rule: 'Puffcaps burst into poison clouds when anything steps beside them. Fire spreads along the plants.', counter: 'Lure foes past Puffcaps, or burn a patch clear.', minDepth: 3, weight: 10 }`.
- Plants are destructibles on tile 4: `{ x, y, type: 'puffcap' | 'thornvine' | 'bloodbloom', hp, flammable: true }`.
  - Puffcap (hp 1): bursts when any actor ends a move orthogonally or diagonally adjacent (via `onEnter`) or when hit/burned → removed, tile floor, zone `{ x, y, r: 1, turns: 3, dmg: 0, poisonCloud: true, source: 'a Puffcap' }`. Poison clouds poison everyone inside each turn (`applyStatus(actor, 'poison', 3)`) except the Sporeling companion (`cid === 'sporeling'`, if it exists), which heals 5% max HP inside instead.
  - Thornvine (hp 2): blocks; each bump or hit removes 1 hp; at 0 becomes floor.
  - Bloodbloom (hp 1, exactly 3 per floor): bump to pick → heals the picker 20% max HP ("You pick a Bloodbloom (+N HP)").
  - `igniteTile(x, y)`: a flammable destructible there burns away (puffcaps burst, others removed) and fire spreads to neighbours as webs do.
- `generate(g)`: caverns layout (reuse `generateCaverns`, then scatter 8-14 puffcaps, 6-10 thornvine clumps across corridors but never sealing the only route to the stairs, 3 bloodblooms).
- `pathCost`: non-enraged enemies +3 for tiles adjacent to a puffcap; enemies on their own pay the cost, so luring works.
- `hud(g)`: `Bloodblooms N`.

- [ ] **Step 1: Write failing E2E** `tests/floorSpores.mjs`: 50 seeds keep stairs reachable with thornvines treated as passable-after-cutting AND with them as walls there is still a route (no sealing); stepping beside a puffcap bursts it into a 3×3 poison cloud that poisons an enemy inside; thornvine needs exactly 2 bumps; bloodbloom heals 20% and the chip counts down; a burn skill tile on a thornvine clump burns the whole clump over successive turns; enemies route around puffcaps when a route exists.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; run `tests/terrainReactions.mjs`, `tests/companions.mjs`.
- [ ] **Step 5: Commit** `feat(floors): Spore Garden with puffcaps, thornvines and bloodblooms`

---

### Task 6: Sealed Sanctum (break the wards)

**Files:**
- Create: `src/game/floors/sanctum.js`
- Modify: `src/game/floors/index.js`, `src/game/combat.js` (stairs check calls floor `onStairs`; ward pillars in `breakDestructibleAt`; Warden leash in `runEnemyAction`), `src/game/render.js` (pillar drawing, link lines to shielded foes)
- Test: `tests/floorSanctum.mjs` (E2E)

**Interfaces:**
- Module: `{ id: 'sanctum', name: 'Sealed Sanctum', rule: 'The stairs stay sealed until all four ward pillars break. Each pillar shields nearby foes.', counter: 'Pick the order: each broken pillar either calls a small wave or angers the rest.', minDepth: 6, weight: 8 }`.
- `generate(g)`: a central sanctum room holding the stairs, four rooms around it each holding one pillar destructible `{ type: 'ward_pillar', hp: 3 + rng(0..1) }` and 2-3 Wardens (normal spawns with `anchor: { x, y }` = pillar position), corridors joining all rooms. `floorState = { pillars: 4, broken: 0, rage: 0, sanctumChest: { x, y } }`.
- Shield: each turn (`onTurn`), every enemy within 3 tiles (Chebyshev) of a standing pillar with `wardCharge` 0 regains it when its `wardCooldown` reaches 0 (cooldown 3).
- Breaking a pillar: alternate by break order (1st and 3rd call a wave of 2-3 foes in that room via `spawnAmbush`; 2nd and 4th give remaining foes +10% attack, `rage += 1`) — logged with which effect happened.
- `onStairs(g)`: returns `"The stairs are sealed. Wards left: N."` while pillars stand (blocks descending), else `null`.
- When the last pillar breaks: stairs unseal, a chest (rare or better) spawns at `sanctumChest`.
- Warden leash: an enemy with `anchor` that is more than 3 tiles from it and not adjacent to its target steps back toward the anchor.
- `hud(g)`: `Seals N/4` (N broken).

- [ ] **Step 1: Write failing E2E** `tests/floorSanctum.mjs`: 50 seeds reachable; stairs refuse while pillars stand and accept after; a pillar takes 3-4 hits; foes within 3 tiles regain wards; break order effects alternate wave/rage; last pillar spawns the sanctum chest; a Warden lured 6 tiles away walks back; chip text.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; run `tests/damage.mjs`.
- [ ] **Step 5: Commit** `feat(floors): Sealed Sanctum with ward pillars`

---

### Task 7: Rift Isles (teleport pads)

**Files:**
- Create: `src/game/floors/rift.js`
- Modify: `src/game/floors/index.js`, `src/game/terrain.js` (`TILE.RIFT = 17`, `TERRAIN_INFO[17]`, pad teleport in `enterTile` for every actor), `src/game/combat.js` (enemy chase picks a pad when the target is on another isle), `src/game/render.js` (pad colour + shape per pair), `src/game/render.js` `drawMinimap` (dotted lines for found links)
- Test: `tests/floorRift.mjs` (E2E)

**Interfaces:**
- Module: `{ id: 'rift', name: 'Rift Isles', rule: 'Sealed rooms joined only by rift pads. Step on a pad to arrive at its pair.', counter: 'Learn the links. One pair shifts its destination every 12 turns.', minDepth: 6, weight: 8 }`.
- `generate(g)`: 6-9 rooms with no corridors; pads (tile 17) paired so every room is reachable from the start room through the pad graph; one unstable pair; one one-way pad to an extra isle with a relic shrine. `floorState = { pads: { 'x,y': { to: 'x,y', pair: n, shape, oneWay?: true } }, unstable: n, reshuffleIn: 12, found: [pairIds] }`. Shapes cycle diamond, circle, triangle, square, star, cross, hex, bar.
- Teleport: entering a pad (any actor, not `fromCurrent`) moves it to the destination pad if that tile is free (else it stays, "The rift flickers: something blocks the other side"); arriving does not re-trigger; marks the pair found.
- `onTurn`: every 12 turns the unstable pair's destination moves to another room's free pad slot; 2 turns before, its pads pulse (telegraph) and the chip warns.
- Enemy chase: an aware enemy whose A* path to its target is empty picks the nearest pad in its room whose destination room contains the target and paths to it (melee); ranged enemies instead hold position near the arrival pad of the target's room.
- `hud(g)`: `Links found N/M`, or `Rift shifts in N` during the last 2 turns.

- [ ] **Step 1: Write failing E2E** `tests/floorRift.mjs`: 50 seeds: every room reachable through the pad graph and the stairs reachable; stepping on a pad lands on its pair; a blocked destination does not stack actors; an enemy follows the player through a pad within 4 turns; the unstable pair changes destination at turn 12 and warns at turn 10; the one-way pad has no return; each pair has a distinct shape.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; run `tests/terrainHazards.mjs`.
- [ ] **Step 5: Commit** `feat(floors): Rift Isles with paired teleport pads`

---

### Task 8: Lantern Labyrinth (the Watcher)

**Files:**
- Create: `src/game/floors/labyrinth.js`
- Modify: `src/game/floors/index.js`, `src/game/combat.js` (`updateFOV` also lights around lit braziers; Watcher behaviour in `runEnemyAction`; brazier bump in `breakDestructibleAt`), `src/game/render.js` (brazier drawing, Watcher eye aura, screen-edge eye marker), `src/game/audio.js` (heartbeat sound)
- Test: `tests/floorLabyrinth.mjs` (E2E)

**Interfaces:**
- Module: `{ id: 'labyrinth', name: 'Lantern Labyrinth', rule: 'A dark maze. The Watcher moves only when you cannot see it.', counter: 'Light braziers: light freezes it, and keeps it frozen.', minDepth: 3, weight: 10 }`.
- `generate(g)`: recursive-backtracker maze on 2-tile cells across the map, 3-5 small chambers carved in, 6-10 braziers (destructible `{ type: 'brazier', lit: false }`, never broken by bumps), 2 dead-end chests, stairs at the farthest cell from the start, normal enemies sparse, one Watcher: a normal biome enemy from `spawnEnemy` turned into `{ ai: 'watcher', name: 'The Watcher', watcher: true, hp ×2.5, atk ×1.8 }`, placed ≥ 15 maze steps from the start.
- `fovRadius(g)`: 3.
- Brazier: bump to light (`lit: true`, log, sound); lit braziers cast radius-5 light every `updateFOV` and mark that area explored for the minimap.
- Watcher state each enemy phase: Frozen if the player can see its tile (`fog === 2`) or it stands within 5 tiles of a lit brazier; else Stalk (one A* step toward the player); Strike when adjacent and not frozen. It never moves on a Frozen turn.
- Warning: when the Watcher is within 6 tiles and not visible, an eye marker shows at the screen edge pointing at it and a heartbeat plays (respecting sfx volume), at least 2 turns before it can reach striking range from 6 tiles.
- `hud(g)`: `Braziers L/T`.

- [ ] **Step 1: Write failing E2E** `tests/floorLabyrinth.mjs`: 50 seeds reachable, braziers in 6-10, one Watcher; with the Watcher visible it does not move over 5 phases; hidden it steps closer each phase; standing near a lit brazier it does not move; lighting a brazier lights radius 5 on `updateFOV`; light radius is 3 on this floor; the eye marker flag (`g.watcherWarning`) is set within 6 tiles when hidden; chip counts lit braziers.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; run `tests/hudAndZoom.mjs`.
- [ ] **Step 5: Commit** `feat(floors): Lantern Labyrinth with braziers and the Watcher`

---

### Task 9: Terrain juice and minimap hazards (Stage 0 carry-over)

**Files:**
- Modify: `src/game/render.js` (lava glow lighting, ember / web-strand / water particles, chasm depth shading, minimap colours and shapes), `src/game/combat.js` and `src/game/terrain.js` (footstep sound per terrain; vibration on hazard hits to the player), `src/game/audio.js` (terrain step variants), `src/game/meta.js` (setting `vibration: true`), settings UI component that lists toggles (add "Vibration")
- Test: `tests/terrainJuice.mjs` (E2E)

**Interfaces:**
- `this.vibrate(ms)` — calls `navigator.vibrate(ms)` only when `settings.vibration` and the API exists; used on player hazard damage (spikes 40, lava 60, fall 120).
- `sfx.playStep(kind)` — `kind` in `'stone' | 'web' | 'water' | 'lava' | 'bridge'`; existing calls without a kind keep today's sound.
- Minimap: spikes small cross, lava orange fill, web violet dot, current teal arrow-ish bar, chasm black with grey outline, cracked bridge dashed, rift pad its pair colour, braziers yellow when lit / grey unlit, ward pillars red.
- Particles respect Reduce Motion (none spawned when on).

- [ ] **Step 1: Write failing E2E** `tests/terrainJuice.mjs`: `settings.vibration` exists and defaults true; with a stubbed `navigator.vibrate` the player stepping on lava calls it once, and not when the setting is off; `sfx.playStep('web')` is called when the hero steps onto a web (stub sfx); the minimap paints a lava tile with the lava colour (read a pixel); with Reduce Motion on, standing near lava spawns no ember particles.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; screenshot a Forges lava room and a Void web room to check the look.
- [ ] **Step 5: Commit** `feat(terrain): lava glow, terrain particles, step sounds, vibration, minimap hazards`

---

### Task 10: Full verification

- [ ] **Step 1:** `npm test` → all pass.
- [ ] **Step 2:** `npm run build` → succeeds (the existing large-bundle notice is pre-existing).
- [ ] **Step 3:** `tests/floorGenFuzz.mjs` (new): for each of the 5 floors × 4 biomes × 200 seeds, generate at the floor's min depth (and B12): stairs reachable from start through walkable tiles, bridges and pads; no page errors. Expected: all pass.
- [ ] **Step 4:** `tests/floorSave.mjs` (new): for each floor, change its live state (break a crack, light a brazier, break a pillar, find a pad, move the Watcher, pick a bloodbloom), `serializeRun` → `loadRun` → state and chip equal; an old save object without `floorType` loads as a standard floor.
- [ ] **Step 5:** Re-run all terrain, floor and broad suites (`fuzz`, `critical`, `high`, `medium`, `low`, `phase3`, `phase6Polish`, `companions`, `damage`) → PASS, no `pageerror`.
- [ ] **Step 6:** Manual look: force each floor once (`g.pendingFloorType = '<id>'; g.level = 6; g.generateLevel()`), screenshot, and check the intro card, chip, depth label and the floor's rule in play.
- [ ] **Step 7:** Stop the 5174 dev server you started (by its process id only).
