# Stage 3: Branching Biome Paths Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A run picks its own path through 10 biomes: 6 new biomes with their look, music and hazard, plus 5 general terrains, all behind a developer switch.

**Architecture:** Biome data and path rules become pure functions in a new `src/game/biomes.js`; the engine keeps `this.biomePath` (an array of ids, or `null` for today's fixed order) and asks `this.biomeAt(level)`. New tile rules live in a second terrain mixin, `src/game/terrainNew.js`, called from the existing `enterTile` and `postTurnSystems`. With the switch off, no new code draws from `Math.random`, so today's runs and Dailies don't change.

**Tech Stack:** JavaScript ES modules, React + Vite, canvas renderer, `node --test` unit tests, Playwright E2E scripts (`tests/browser.mjs`) against the Vite dev server (`window.game`).

**Spec:** `docs/superpowers/specs/2026-12-22-new-floor-types-design.md`: "Branching biome paths", "New terrain", "Build order" stage 3, "Testing".

## Global Constraints

- Worktree `C:\Users\Admin\dc-terrain`, branch `feat/terrain-floors-biomes`, from commit 4bc2e47. Dev server: `npx vite --port 5175 --strictPort`; pass the URL to each test.
- **Switch off means unchanged.** With the switch off: Catacombs B01-05, Forges B06-10, Drowned B11-15, Void B16+; 4 Boss Rush guardians; Endless uses the 4 old biomes; none of the new tiles appear.
- The switch works in dev builds only. Production builds always read it as off.
- Generation uses only `Math.random`, inside `generateLevel`. The Daily path comes from the Daily seed.
- Tiers (switch on): B01-05 Catacombs; B06-10 Forges or Frostbound Vaults; B11-15 Drowned or Fungal Hollows; B16-20 Hallowed Ruin or Prism Deep; B21-25 Storm Spire or Flesh Pits; B26+ Void.
- Every hazard that deals damage on a timer shows a warning 2 turns ahead. Timers count turns. Warnings use shape or text, not colour alone. Animations stand still with Reduce Motion.
- Hazards apply to the hero, companions and enemies through `enterTile`. Bosses and their bound minions ignore them.
- No new enemies or guardians (stage 4). New biomes borrow existing ones.
- Tuning values are named constants at the top of their module.
- Run `tests/high.mjs` alone: its walk checks fail under parallel load. Other E2E suites may run 4 at a time.
- Commit after each task, ending with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## New tile codes

`ICE 19`, `GRASS 20`, `SHALLOW 21`, `OIL 22`, `RUBBLE 23`, `PLATE 24`, `BEAM 25`, `CHARGED 26`, `FLESH 27`. All are walkable and valid shove landings. Prism crystals are a destructible `{ type: 'crystal' }` on tile 4. The Fungal hazard is the existing `puffcap`.

## Review Focus

1. **Ice never traps the party.** Sliding means some tiles can't be stopped on. The stairs must still be reachable using real slide moves, from the start and from every tile a slide can end on. Test: Task 5.
2. **Old saves.** A mid-run save with no path resumes on the classic path, even with the switch on, and never shows a biome choice. Test: Task 2.
3. **Leaving a guardian without choosing.** Closing and reopening the game with the biome choice open must offer it again, not skip it or pick silently. Test: Task 3.
4. **The epilogue fires once, at the end.** Borrowed guardians must never be the Void Archon Prime, whose death ends the story. "Into the Void" unlocks on reaching the Void, not at B20 in another biome. Test: Task 4.
5. **Companion-led and multi-actor slides.** A companion leader slides like the hero, and nobody lands on an occupied tile, chest, shrine or the stairs. Test: Task 5.

---

### Task 1: Biome data and the developer switch

**Files:** Create `src/game/biomes.js`. Modify `src/game/data.js` (re-export `BIOME_INFO`, `BIOME_ORDER`, `biomeForDepth` from it), `src/game/accessCodes.js`, `src/pages/HubAccessCode.jsx`, `src/game/meta.js`. Test: `tests/biomes.test.mjs`, `tests/accessCodes.test.mjs`.

**Interfaces — produces:**
- `BIOMES`: id → `{ name, tier, hazard, hazardText, look, guardian, roster, guardianKin, favours }` for all 10. New ids: `frostbound`, `fungal`, `hallowed`, `prism`, `storm`, `flesh`.
- `CLASSIC_ORDER` (the 4 old ids), `ALL_BIOMES` (10, tier order, A before B), `TIERS` (`[['catacombs'],['forges','frostbound'],['drowned','fungal'],['hallowed','prism'],['storm','flesh'],['void']]`).
- `tierOf(level) => 0..5` (`min(5, floor((level-1)/5))`).
- `biomeOnPath(path, level) => id`: classic order when `path` is null; otherwise `path[tier]`, falling back to `TIERS[tier][0]`.
- `biomeChoices(path, level) => id[]`: the two ids when `path` is an array, `path[tierOf(level)]` is unset and the tier has two; else `[]`.
- `seededPath(seed) => id[6]` using `mulberry32(seed ^ 0x6b10e5)`.
- `engine.newBiomesOn() => boolean`: `import.meta.env.DEV && meta.devNewBiomes === true` (guard `import.meta.env` as `siteConfig.js` does).
- Access code `tenbiomes`: `{ toggle: 'devNewBiomes', message }`; `engine.toggleDevFlag(key) => boolean` flips and saves it.

Stand-ins and favourites (`favours` = doubled floor weight):

| Biome | roster | guardianKin | favours |
|---|---|---|---|
| catacombs / forges / drowned / void | itself | itself | labyrinth / rails, collapse / tide / rift, hunt |
| frostbound | forges | forges | span |
| fungal | drowned | drowned | spores |
| hallowed | void | catacombs | sanctum, keep |
| prism | void | drowned | rift |
| storm | void | forges | collapse, rails |
| flesh | drowned | catacombs | hunt |

- [ ] **Step 1: Failing unit tests.** `biomeOnPath(null, L)` equals today's `biomeForDepth` for L 1..40; tiers change at 6, 11, 16, 21, 26; `seededPath` is stable for a seed, starts with catacombs, ends with void, each entry is in its tier, and 200 seeds use all 10 biomes; `biomeChoices(['catacombs'], 6)` is `['forges','frostbound']`, and `[]` for `null` or a filled tier; no `guardianKin` is `void` except Void's own; the code resolves in any case.
- [ ] **Step 2: Run** `node --test tests/biomes.test.mjs`. Expected: FAIL (no module).
- [ ] **Step 3: Implement.** `HubAccessCode` calls `toggleDevFlag` for a toggle code and says "New biomes: on" or "New biomes: off".
- [ ] **Step 4: Run** `npm test`. Expected: PASS, including `guideData.test.mjs` unchanged.
- [ ] **Step 5: Commit** `feat(biomes): ten-biome data, path rules and developer switch`

### Task 2: The run follows its path

**Files:** Modify `generation.js` (4 uses), `run.js` (start, save, resume, Boss Rush), `core.js`, `meta.js`, `floors/index.js` (favourite weights). Test: `tests/biomePath.mjs` (new E2E), `tests/floorRegistry.test.mjs`.

**Interfaces:**
- Consumes Task 1.
- Produces: `this.biomePath` (`null` or array); `this.biomeAt(level)`; `serializeRun` writes `biomePath`; `pickFloorType`, `rollRandomFloor` and `buildRouteOffer` gain a last parameter `favours = []` that doubles those ids' weight.

Rules:
- Switch on: a normal run starts with `['catacombs']`; a Daily starts with `seededPath(dailySeed)`; Boss Rush uses a random path's 6 biomes as `bossRushOrder` (the Void Archon last); Endless uses `ALL_BIOMES[floor(wave / 5) % 10]`.
- Switch off: `biomePath = null`, and `bossRushOrder` and Endless stay as they are today.
- Resume uses the saved path whatever the switch says. No saved path means `null`.
- "Into the Void" unlocks when the biome is `void` and level >= 16 on a branching path; on the classic path it stays at level 20.
- Favourite weights apply with the switch on or off.

- [ ] **Step 1: Failing E2E** `biomePath.mjs`: switch off, B1..B30 biomes equal the classic list and a fixed Daily seed's B02 map is byte-identical before and after this task (record its hash first); switch on, a set path is followed at B06, B11, B16, B21, B26 and B31; the same Daily seed gives the same path twice; save and resume keeps the path; a save with `biomePath` deleted resumes classic with the switch on; Boss Rush has 6 guardians in tier order when on and 4 when off; Endless wave 26 is in the sixth biome when on.
- [ ] **Step 2: Run** it. Expected: FAIL. **Step 3: Implement.**
- [ ] **Step 4: Run** `biomePath`, `floorSave`, `floorChoice`, `medium`, `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(biomes): runs follow a saved biome path`

### Task 3: The biome choice screen

**Files:** Modify `combat.js` (`descendStairsAt`), `run.js` (`chooseBiome`), `Modals.jsx` (`Route`), the modal stylesheet that holds `.routes`. Test: `tests/biomeChoice.mjs`.

**Interfaces:**
- The route modal takes `{ nextLevel, biomes?: id[], offer? }`. With both, it shows the biome step, then the floor step, in the same modal.
- `engine.chooseBiome(id)`: ignores ids not offered; sets `biomePath[tier]`; with a floor offer pending it moves to step two (the offer is built after the pick, so favourites count); otherwise it descends.

Rules:
- Offered when `biomeChoices(biomePath, nextLevel)` isn't empty: B06 and B21 also have the floor step, B11 and B16 don't.
- Title: `Choose the road below`. Each card shows the biome name, look, hazard line and `Guardian: <name>`, with a two-colour swatch from its texture colours.
- First card has `data-autofocus`; cards work by mouse, touch, keyboard and gamepad as route cards do. Escape doesn't dismiss it.
- The hero stays on the stair's neighbour until a pick is made, so a reload resumes there and the stairs offer the choice again.

- [ ] **Step 1: Failing E2E:** at B05's stairs two biome cards show, then two floors and one standard path; picking Frostbound lands on B06 in Frostbound; B10 shows one step only; an id not offered changes nothing; reload with the modal open, step on the stairs, and it is offered again; a Daily and a classic run never show it; at 390×844 both cards fit without sideways scroll.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.**
- [ ] **Step 4: Run** `biomeChoice`, `floorChoice`, `floorReviewFixes`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(biomes): choose your road after each guardian`

### Task 4: Six looks, music and stand-ins

**Files:** Modify `sprites.js`, `audio.js`, `generation.js` (`spawnEnemy`, `spawnBoss`, `BOSS_BIOME_BASES`), `floors/tide.js`, `floors/hunt.js`. Test: `tests/biomeSkins.mjs`.

| Biome | floor | wall | tide | Hunter |
|---|---|---|---|---|
| frostbound | `#1e3a4c` `#122635` | `#7dd3fc` `#38668a` `#e0f2fe` | water | Rime Stalker 🐺 `#7dd3fc` |
| fungal | `#1a2e1f` `#0e1c13` | `#3f6212` `#365314` `#84cc16` | ooze | Spore Stalker 🍄 `#84cc16` |
| hallowed | `#3b3427` `#231f17` | `#a8a29e` `#78716c` `#fde68a` | water | Fallen Inquisitor 🗡️ `#fde68a` |
| prism | `#2a1e4a` `#180f30` | `#6d28d9` `#0e7490` `#a5f3fc` | ooze | Shard Hound 💎 `#a5f3fc` |
| storm | `#1f2937` `#111827` | `#374151` `#4b5563` `#facc15` | water | Storm Hound ⚡ `#facc15` |
| flesh | `#4a1420` `#2b0a12` | `#7f1d1d` `#9f1239` `#fda4af` | ooze | Gore Hound 🩸 `#fda4af` |

- Music: one config per biome in the existing shape. Tempos: frostbound 60, fungal 70, hallowed 66, prism 76, storm 100, flesh 84. Each has its own `notes` list.
- `spawnEnemy` rolls from the biome's `roster`. `spawnBoss` uses `guardianKin`'s guardian, with its name and `codexKey`, and logs `The <biome guardian> has not woken. <kin guardian> holds the gate.`
- `BOSS_BIOME_BASES` for a new biome is `FLOOR_MODEL.avgBase(min(20, tier * 5 + 5))`, so both biomes of a tier are equally hard.

- [ ] **Step 1: Failing E2E:** each new biome's floor and wall canvases differ from every other biome's; each has a music config; 200 spawns per new biome use only its roster; no new biome's guardian is `void_archon_prime`; killing the B20 guardian on a branching path opens no epilogue, and B30's Void Archon Prime opens it once; Tide and Hunt generate in all 10.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.**
- [ ] **Step 4: Run** `biomeSkins`, `floorTide`, `floorHunt`, `scaling`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(biomes): looks, music and stand-in foes for six new biomes`

### Task 5: Slick ice

**Files:** Create `src/game/terrainNew.js` (mixin `terrainNewMethods`, installed where `terrainMethods` is). Modify `terrain.js` (`TILE`, `PUSH_LANDING`, `TERRAIN_INFO`, `enterTile`), every `enterTile` caller that moves an actor one step (`combat.js`, `companions.js`, `partyControl.js`, `rails.js`), `generation.js`, `render.js`. Test: `tests/terrainIce.mjs`.

**Interfaces — produces:**
- `enterTile(actor, { fromCurrent, from: {x, y} })`: `from` is the tile stepped off. Without it there is no slide.
- `slideOnIce(actor, dx, dy) => boolean`.
- `slideReachable(from) => Set<'x,y'>`: tiles where a walker can stop, using real slide moves.
- `placeBiomeHazard(x, y, { arena = false } = {})`: replaces the three copies of the per-biome hazard choice. The four old biomes keep their exact chances and `Math.random` calls, in the same order.

Rules:
- Entering ice by a step or shove slides the actor on in that direction, over ice, until the next tile is not free. The actor also stops on the first tile past the ice, and that tile's effect applies.
- Not free: walls and solid tiles, an actor, an unopened chest, shrine, captive, destructible, the stairs. A chasm past the ice is a fall.
- The hero picks up items on tiles they slide over. A slide is one turn.
- Fire on ice turns that tile to `SHALLOW` (its rule arrives in Task 6; until then it is plain ground). Lava placed beside ice does the same.
- Patches are blobs of 6-12 tiles in rooms and caverns, never on or next to the start or stairs. After generation, if `slideReachable` from the start misses the stairs, or any tile it contains can't reach them, remove patches one at a time until neither is true.
- Tap-to-walk paths re-plan after a slide instead of continuing a stale path.

- [ ] **Step 1: Failing E2E:** hero slides 5 ice tiles and stops one past; stops before a wall, a foe, a chest and the stairs; diagonal slides work and respect pinched corners; a shoved foe slides; a companion leader slides; items on the way are collected; a slide into lava burns once; a slide off an edge falls; 200 Frostbound layouts at B06-B10 pass the reachability rule above.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement**, with art: pale tile, two diagonal glints.
- [ ] **Step 4: Run** `terrainIce`, `terrainHazards`, `floorSpan`, `partyControlE2E`, then `biomePath` for the unchanged Daily map. Expected: all pass.
- [ ] **Step 5: Commit** `feat(terrain): slick ice`

### Task 6: Timed and living hazards

**Files:** Modify `terrainNew.js`, `terrain.js`, `combat.js` (`postTurnSystems`, ranged attacks), `skillActions.js` (Fireball), `floors/spores.js`, `generation.js`, `render.js`, `run.js` (save `terrainClock`). Test: `tests/terrainPhases.test.mjs`, `tests/terrainBiomes.mjs`.

**Interfaces — produces:**
- `this.terrainClock`: turns on this floor, saved. `terrainPhase(kind, clock) => 'off' | 'warn' | 'on'`: beam = 3 off, 2 warn, 3 on; charged = 4 off, 2 warn, 1 on.
- `shotPath(from, to, range) => { clear: boolean, via: {x, y} | null }`.

Rules:
- **Beam (Hallowed):** lines of 4-8 tiles across a room. While on, anyone standing in or entering it takes `hazardDamage(7)` and burns for 2 turns.
- **Charged (Storm):** clusters of 5-9 tiles. When on, everyone on them takes `hazardDamage(9)` once. The arc also runs through every connected `SHALLOW` or `CURRENT` tile, which shows the same warning.
- **Flesh:** blobs of 6-10 tiles. An enemy standing on it at the end of a turn heals 4% of max HP, shown as a number. Bosses don't heal. Fire burns it to floor.
- **Puffcaps (Fungal):** move the burst-on-step-beside and path-cost rules from `spores.js` into the shared terrain code so they work on any floor. Place 5-8 per floor.
- **Crystals (Prism):** 4-7 per floor, each kept only if the stairs stay reachable. When a shot has no clear line but a crystal within range has a clear line to both ends, it bounces once for 75% damage. Applies to the Ranger's basic shot, Fireball and enemy `ranged` shots. The total distance through the crystal must be within range. Two hits break one; blasts break it.
- Enemies path around beams and charged tiles while they warn or are on. `terrainPhase` drives the art: warn is a dashed outline, on is a filled tile with a mark.

- [ ] **Step 1: Failing tests.** Unit: phase tables over 16 turns, always 2 `warn` turns before `on`. E2E: one check per rule above for the hero, a companion and an enemy; bosses unaffected; the clock survives save and resume; a bounced shot hits for 75% and an out-of-range bounce isn't offered; Spore Garden's own suite still passes.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.**
- [ ] **Step 4: Run** `terrainBiomes`, `floorSpores`, `terrainReactions`, `companions`, `damage`, `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(terrain): beams, charged tiles, flesh, puffcaps and crystals`

### Task 7: Five general terrains

**Files:** Modify `terrainNew.js`, `terrain.js`, `combat.js`, `skillActions.js`, `generation.js`, `render.js`. Test: `tests/terrainGeneral.mjs`.

**Interfaces — produces:** `scatterTerrain()`, called after `generateDungeon` and `generateCaverns` on normal floors only when `newBiomesOn()`; 1-3 patches of random kinds, 5-10 tiles each, on plain floor. `actorHidden(actor, viewer) => boolean`. `floorWadeAt` and `enterTile` also charge the extra turn for `RUBBLE`.

Rules:
- **Tall grass:** whoever stands in it can't be seen from more than 2 tiles away. The hero there is ignored like a hero in smoke; an unaware enemy there isn't drawn or targetable. Attacking reveals you for 2 turns. Flammable.
- **Shallow water:** entering it ends `burn`. Fire reaching it leaves a smoke cloud (steam) for 2 turns and stops. Conducts charged arcs.
- **Oil slick:** any fire lights the whole connected slick at once: `hazardDamage(6)` and `burn` to anyone on it, then normal wildfire.
- **Rubble:** costs an extra turn, like flooded ground. Blasts clear it to floor.
- **Arrow plate:** set in a room with a wall launcher in line with it. Drawn as a faint outline, visible within 2 tiles, or at any range once seen. Any actor stepping on it fires a bolt along the line for `hazardDamage(10)` to the first actor in the way, then it needs 5 turns to reset. Enemies avoid plates unless unaware.

- [ ] **Step 1: Failing E2E:** one check per rule for the hero and an enemy; oil ignites all at once and never twice; a plate fires, waits 5 turns, fires again, and its cooldown survives a reload; with the switch off, 100 floors contain no tile code 19-27.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement.**
- [ ] **Step 4: Run** `terrainGeneral`, `terrainReactions`, `terrainBiomes`, `fuzz`, `critical`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(terrain): tall grass, shallow water, oil, rubble and arrow plates`

### Task 8: Inspect, Codex and minimap

**Files:** Modify `terrain.js` (`TERRAIN_INFO`, `OBJECT_INFO`), the Codex terrain page, `render.js` (minimap), `HowToPlayModal.jsx`, `guideData.js`. Test: `tests/tileInspect.mjs`, `tests/terrainJuice.mjs`, `tests/guideData.test.mjs`.

- Every new tile has a name and a one-sentence effect. Beams, charged tiles and plates add their live state: `Lit now.`, `Lights in 2 turns.`, `Dark now.`
- Each new tile has its own minimap colour and mark.
- With the switch off, the Codex and the guide show only today's terrains and 4 biomes. With it on, they show all 10 biomes by tier.

- [ ] **Step 1: Failing tests:** all 9 tile codes and `crystal` have info; switch off hides them from the Codex; the guide lists 4 biomes off and 10 on.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement. Step 4: Run** the three tests plus `howToPlay`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(terrain): inspect labels, Codex and minimap for new terrain`

### Task 9: Full verification

**Files:** Modify `tests/floorGenFuzz.mjs`, `tests/floorSave.mjs`.

- [ ] **Step 1: Fuzz.** All 10 floor types plus standard rooms and caverns, in all 10 biomes, 50 seeds each, split across 4 parallel processes by biome. The stairs are reachable (through `slideReachable` where there is ice) and nothing throws.
- [ ] **Step 2: Save cases:** the terrain clock, plate cooldowns, crystals, ice and the path.
- [ ] **Step 3: Play a whole branching run** in the E2E by descending B01 to B31, once choosing every A biome and once every B. No page errors.
- [ ] **Step 4: Full suite:** `npm test`, `npm run build`, and every E2E in Stage 2's Task 7 list plus this stage's. Run `high` alone. Check the production build doesn't contain `tenbiomes`.
- [ ] **Step 5: Screenshots** of each new biome at 1280×800 and the choice screen at 390×844, reviewed for readable hazards.
- [ ] **Step 6: Commit** `test(biomes): ten-biome fuzz, save and full-run coverage`

## Decisions made here, for the owner to check

- The 5 general terrains stay behind the switch with the biomes, following "Hidden behind a developer switch" in the build order.
- Until stage 4, new biomes borrow enemies and guardians from old ones.
- A branching run ends at B30, not B20, so the epilogue moves there when the switch is on.
- Crystal bounces cover the Ranger's shot, Fireball and enemy archers, not every spell.
