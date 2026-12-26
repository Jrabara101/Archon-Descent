# Stage 4A: Six Biome Guardians Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each of the six new biomes gets its own guardian with a signature move built on that biome's hazard.

**Architecture:** One module per guardian in `src/game/guardians/`, listed in a registry like `src/game/floors/`. `spawnBoss` builds the guardian from its module; `runEnemyAction` hands the turn to the module first and falls back to walking and the plain slam. Live fight state is plain JSON on the enemy (`enemy.gs`), so it saves with the run.

**Tech Stack:** JavaScript ES modules, canvas renderer, `node --test`, Playwright E2E scripts using `tests/arenaKit.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-27-stage4a-biome-guardians-design.md`

## Global Constraints

- Worktree `C:\Users\Admin\dc-terrain`, branch `feat/biome-guardians`, from `main` b3bb830. Dev server: `npx vite --port 5175 --strictPort`; pass the URL to each test.
- **Switch off means unchanged:** the four old guardians, their `Math.random` order, Codex count, achievements and Boss Rush.
- Health and attack come from the existing `scaleEnemy(BOSS_BIOME_BASES[biome], level)` and `BOSS_MULT`, unchanged.
- Every signature hit is warned at least 1 turn ahead (Storm Herald: 2). The hero always has a safe tile within one step when a warning appears.
- One signature hit deals at most `atk * 1.5` before defence. A turn never hits the same actor twice with one signature.
- Lifetime healing per fight is capped at 30% of max HP. Guardian-made terrain is capped (ice 40 tiles, flesh 40 tiles, puffcaps 6, crystals 6).
- Phases: 2 at 50% HP, once, for all; the existing ring attack of Ascension 2+ at 25% stays for all guardians. The new six summon no minions.
- Terrain placed mid-fight never covers the hero's or an ally's tile, or the stairs and the tiles beside them, and never cuts off the stairs.
- Hits apply to companions as well as the hero. Warnings use shape as well as colour, and stand still with Reduce Motion.
- Tuning values are named constants at the top of each module.
- Run E2E suites at most 2 at a time (4 exhausted memory), and `high.mjs` alone. Commit after each task with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **A fight that cannot be finished.** All crates broken, all crystals gone, all flesh burnt, or the guardian boxed in by its own terrain: it must still act and be killable. Test: Task 8.
2. **Saving mid-warning.** Close and reopen between a warning and its hit: the same hit lands once, and countdowns carry on. Test: Task 1, then each guardian's task.
3. **Companion-led parties.** The guardian aims at whoever it is fighting, and a pull or shove on a leading companion or the hero never stacks two actors on a tile. Tests: Tasks 2 and 7.
4. **Guardian killed or stunned mid-move.** Its pending warnings vanish on death; a stun cancels the move rather than delaying it invisibly. Test: Task 1.
5. **Boss Rush and Daily.** Six guardians in a row leave no state behind, and Void Archon Prime still ends the story exactly once. Test: Task 8.

---

### Task 1: Guardian framework

**Files:** Create `src/game/guardians/index.js`, `src/game/guardians/shared.js`. Modify `generation.js` (`spawnBoss`, `generateBossArena`), `combat.js` (`runEnemyAction`, `applyDamageToEnemy`, `postTurnSystems`, `checkEnemyDeaths`), `biomes.js` (`guardianKin`), `run.js` (save), `render.js` (warnings). Test: `tests/guardians.test.mjs`, `tests/guardianKit.mjs` (new E2E).

**Interfaces, produces:**
- A module: `{ id, biome, name, icon, color, hint, every: [phase1, phase2], arena?(g, cx, cy), start(g, boss, target), step(g, boss, target) => boolean, onHalf?(g, boss), onDeath?(g, boss) }`. `every` is turns between signatures. `start` opens a signature; `step` runs each turn while `boss.gs.move` is set and returns true when it used the turn.
- `GUARDIANS`: array of modules; `guardianFor(biome) => module | null`; `guardianOf(enemy) => module | null` (by `codexKey`).
- `engine.guardianTurn(boss, target) => boolean`: counts down `boss.gs.cd`, calls `start` or `step`, logs `hint` once per fight.
- `engine.warn(x, y, { dmg, turns = 1, source, kind })`: a thin telegraph. `kind` picks the mark drawn (`'charge' | 'light' | 'shard' | 'storm' | 'pull'`). `dmg: 0` marks without hitting.
- `engine.guardianHeal(boss, amount) => number healed`: enforces the 30% lifetime cap (`gs.healed`).
- `boss.exposed` (turns): `applyDamageToEnemy` multiplies by 1.25; counts down each turn.
- `safeStepExists(g, actor, danger: Set<'x,y'>) => boolean` in `shared.js`.

Rules:
- `guardianKin` of the six becomes their own id; the "has not woken" log then never shows.
- With no signature running, the guardian walks and uses the existing slam (3x3, `atk * 2`, 1 turn of warning). Slams from the six leave no spikes. They don't use the random 3-tile charge.
- Stunned while a signature is running: the move ends, its warnings are removed, `cd` restarts.
- `serializeRun` writes `telegraphs` when the arena holds one of the six; resume restores them with a fresh `spawnTime`.

- [ ] **Step 1: Failing tests.** Unit: six modules, one per new biome, unique `codexKey`, `every[1] < every[0]`; `guardianFor('forges') === null`. E2E with a stub module: `start` runs on the countdown; `hint` logs once; a stun cancels and removes warnings; death removes warnings; `guardianHeal` stops at 30%; `exposed` gives 1.25x for its turns; save and resume mid-warning lands the hit once; the four old guardians' fights are identical for 60 turns under a seeded `Math.random` before and after (record the trace first).
- [ ] **Step 2: Run.** Expected: FAIL (no module). **Step 3: Implement.**
- [ ] **Step 4: Run** `guardianKit`, `biomeSkins` (update its stand-in checks), `floorSave`, `critical`, `scaling`, `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(guardians): registry, turn hooks, warnings and healing cap`

### Task 2: Rime Warden (`rime_warden`, 🧊 `#7dd3fc`, every 6 / 4)

**Files:** Create `src/game/guardians/rime.js`. Test: `tests/guardianRime.mjs`.

- Turn 1, freeze: lays ice 3 wide along the best of 8 directions toward the target, up to 12 tiles. Over 40 ice tiles, the oldest thaw.
- Turn 2, warn: marks the centre line up to the first solid tile. Turn 3: everyone on the line takes `atk * 1.5` and is shoved one tile aside if there is room; the Warden slides to the end of the line.
- Ends against a crate or pillar: it shatters and the Warden is stunned 2 turns and exposed 3. Ends against the wall: stunned 1 turn.
- Phase 2: after a charge that hit no pillar, it warns and charges once more at once.
- Hint: `The Rime Warden lines up a charge. Get a pillar behind you!`

- [ ] **Step 1: Failing E2E:** ice laid in line and never under the hero; the warning covers exactly the tiles hit; stepping aside avoids it; pillar and wall outcomes; phase 2 second charge, and none after a pillar; the hero, a companion leader and a follower each shoved to a free tile; ice cap; save between warning and charge.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement. Step 4: Run** `guardianRime`, `terrainIce`. Expected: pass.
- [ ] **Step 5: Commit** `feat(guardians): Rime Warden`

### Task 3: Mother Mycelia (`mother_mycelia`, 🍄 `#84cc16`, every 7 / 5)

**Files:** Create `src/game/guardians/mycelia.js`. Modify `terrain.js` (guardians don't burst puffcaps). Test: `tests/guardianMycelia.mjs`.

- Turn 1: three spots within 3 tiles of her are marked, turn 2 they sprout (at most 6 caps in total). Turns 3-4: she gathers, with a pulse on each cap in reach. Turn 5, feed: every cap within 3 tiles of her is eaten, healing 4% of max HP each.
- She stays still from sprouting to feeding. Eating nothing leaves her exposed 3 turns.
- Phase 2: also sprouts 4 caps around the target, 2 tiles away, never closing the ring.
- Hint: `Mother Mycelia is about to feed. Burst her puffcaps!`

- [ ] **Step 1: Failing E2E:** sprouting is marked first; heal equals 4% per cap left; bursting all of them heals nothing and exposes her; her own steps burst none; a cap can be burst by a step, an arrow and a companion; the ring always has a gap; the 30% cap.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement. Step 4: Run** `guardianMycelia`, `floorSpores`, `terrainStand`. Expected: pass.
- [ ] **Step 5: Commit** `feat(guardians): Mother Mycelia`

### Task 4: The Fallen Saint (`fallen_saint`, 😇 `#fde68a`, every 7 / 5)

**Files:** Create `src/game/guardians/saint.js`. Test: `tests/guardianSaint.mjs`.

- Stands still and sweeps: beams run from it to the wall in 4 directions, alternating straight and diagonal arms. Each set is warned 1 turn, then burns for `atk * 1.2` plus 2 turns of burn. Three sets per sweep.
- Walls and crates stop a beam. Broken crates stop nothing afterwards.
- Phase 2: five sets, and the next set is warned on the same turn the last one burns.
- Hint: `The Fallen Saint's light turns. Step into the gaps!`

- [ ] **Step 1: Failing E2E:** arm tiles for both sets match the drawn warning; a crate shades the tiles behind it; from every tile within 8 of the Saint a safe step exists at each set (`safeStepExists`), in both phases; one hit per set at most; the Saint doesn't move mid-sweep; save mid-sweep.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement. Step 4: Run** `guardianSaint`, `terrainBiomes`. Expected: pass.
- [ ] **Step 5: Commit** `feat(guardians): The Fallen Saint`

### Task 5: Prism Tyrant (`prism_tyrant`, 💎 `#a5f3fc`, every 5 / 4)

**Files:** Create `src/game/guardians/prism.js`. Test: `tests/guardianPrism.mjs`.

- `arena`: 6 of the 10 pillars are crystals, evenly spaced, instead of crates.
- Volley: up to 3 crystals with a clear line to both it and the target's tile each carry a shot. The whole path of each is marked for 1 turn, then everyone on a path takes `atk * 1.2`, once.
- Breaking a crystal before the volley cancels its shot. With no usable crystal it fires one straight, marked shot.
- No crystals left standing: it is exposed until 3 grow back after 6 turns, on free tiles of the ring.
- Phase 2: up to 5 shots, and at half health crystals are topped up to 6 once.
- Hint: `The Prism Tyrant aims through its crystals. Shatter them!`

- [ ] **Step 1: Failing E2E:** six crystals and the stairs reachable; marked tiles equal the tiles hit; a crystal broken in between cancels its path only; overlapping paths hit once; exposed at zero crystals, ends on regrowth; the hero's own bounced shot still damages it; a safe step exists.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement. Step 4: Run** `guardianPrism`, `ranger`, `terrainBiomes`. Expected: pass.
- [ ] **Step 5: Commit** `feat(guardians): Prism Tyrant`

### Task 6: Storm Herald (`storm_herald`, 🌩️ `#facc15`, every 7 / 5)

**Files:** Create `src/game/guardians/storm.js`. Test: `tests/guardianStorm.mjs`.

- Marks a pattern on the 11x11 around the target, in rotation: 2-wide rows, 2-wide columns, 2x2 checkers. Two turns of warning, with the count shown, then `atk * 1.5` to everyone on it.
- After the discharge it is spent: stunned 1 turn and exposed 3.
- Phase 2: the opposite tiles are warned as the first set strikes, and strike 1 turn later. It is spent after the second.
- Hint: `The Storm Herald charges the floor. Find a tile without a mark, then strike!`

- [ ] **Step 1: Failing E2E:** each pattern, its inverse and their rotation; 2 turns of warning; a safe step for every tile of the area, in both phases; spent state and its length; walls and the stairs aren't marked; save between the warning turns.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement. Step 4: Run** `guardianStorm`. Expected: pass.
- [ ] **Step 5: Commit** `feat(guardians): Storm Herald`

### Task 7: The Maw (`the_maw`, 👄 `#fb7185`, every 6 / 4)

**Files:** Create `src/game/guardians/maw.js`. Test: `tests/guardianMaw.mjs`.

- `arena`: 4 of the pillars are barrels; three flesh patches of 8 near its start.
- Inhale: marks the lines to every party member within 8 tiles in clear view. Next turn each still in clear view within 8 is dragged up to 3 tiles toward it, stopping before anything solid; anyone who ends beside it is bitten for `atk * 1.5`. A crate between you and it, or distance, saves you.
- It heals 2% of max HP at the end of each turn it stands on flesh, within the 30% cap, and prefers to stand on flesh within 3 tiles.
- Every second signature it spits a 6-tile flesh patch beneath itself (cap 40).
- Fire burns flesh away as it does today; a barrel's blast lights it. If its own patch burns, it is exposed 3 turns.
- Phase 2: drags 5 tiles and leaves flesh along the drag.
- Hint: `The Maw feeds on the living floor. Set it alight!`

- [ ] **Step 1: Failing E2E:** drag distance, stops and no stacking for hero, leader and follower; a crate blocks it; a dragged hero triggers the tiles as `enterTile` does, once; heal and cap; a barrel burns the patch and exposes it; Warrior (no fire) can do so; other guardians still don't heal on flesh.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement. Step 4: Run** `guardianMaw`, `terrainReactions`, `partyControlE2E`. Expected: pass.
- [ ] **Step 5: Commit** `feat(guardians): The Maw`

### Task 8: Records, story and modes

**Files:** Modify `data.js` (`BESTIARY_DB`, `BOSS_ACT_LORE`), `meta.js`, `Codex.jsx`, `generation.js`. Test: `tests/guardianModes.mjs`, `tests/guardians.test.mjs`.

- Each gets a Bestiary entry of two sentences, the second hinting at the counter, and a `pre` and `post` story line in the existing shape. The six carry `newBiome: true`.
- With the switch off, entries with `newBiome` that were never met are hidden from the Codex and its count, and `bestiary_complete` ignores them. `triple_threat` and `warden_breaker` stay on the old guardians.
- Boss Rush with the switch on runs the path's own six guardians.

- [ ] **Step 1: Failing tests:** Codex count off equals today's and on is 6 more; `bestiary_complete` unlocks with the old list alone when off; a full Boss Rush through each road leaves no `gs`, warnings or `exposed` behind; the epilogue fires once at B30; every guardian still acts and dies in 60 turns after its crates, crystals, barrels, flesh or caps are all removed.
- [ ] **Step 2: Run.** Expected: FAIL. **Step 3: Implement. Step 4: Run** `guardianModes`, `biomeSkins`, `biomeRun`, `hub`, `npm test`. Expected: pass.
- [ ] **Step 5: Commit** `feat(guardians): Bestiary, story lines, Boss Rush`

### Task 9: Balance and full verification

**Files:** Create `tests/guardianBalance.mjs`.

- A simple scripted hero (walks up, attacks, steps off warnings) at `paceLevelAtDepth(level)` with matching gear fights each guardian 20 times as Warrior, Rogue, Mage and Ranger, against the old guardian of the same strength as a baseline.
- Target: median turns to win within 0.8-1.6x of the baseline and median HP lost within 0.7-1.5x. Outside it, change the module's constants, not its health or attack, and record the change.

- [ ] **Step 1: Write it, run it, tune.** Record the table in the ledger.
- [ ] **Step 2: Full run:** `npm test`, the production build (no `tenbiomes`), every E2E suite 2 at a time, `high` alone, `biomeFuzz` 50 seeds.
- [ ] **Step 3: Screenshots** of each signature's warning at 1280x800 and 390x844, reviewed for readable marks.
- [ ] **Step 4: Commit** `test(guardians): balance and full coverage`
