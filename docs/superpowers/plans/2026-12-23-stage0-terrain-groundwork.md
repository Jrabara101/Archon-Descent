# Stage 0: Terrain Groundwork Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make terrain affect everyone (player, companions, enemies), make AI path around hazards, add the first terrain reactions (fire on webs, explosions, currents), warn before spikes rise, let players inspect any tile, and list terrain in the Codex.

**Architecture:** A new `src/game/terrain.js` holds pure terrain data and rules (tile info, hazard path costs, resistances, flammable and blast-breakable sets, spike phase) plus a `terrainMethods` mixin (`enterTile`, `igniteTile`, `tileInfoAt`, `hazardPathCost`) registered with the other method modules in `core.js`. Existing step code for the player and player-controlled companions moves onto `enterTile`; enemy and AI-companion moves start calling it. `AStar.findPath` gains an optional per-tile cost.

**Tech Stack:** JavaScript (ES modules), React + Vite, canvas renderer, `node --test` unit tests, Playwright (`playwright-core` via `tests/browser.mjs`) end-to-end scripts against the Vite dev server (`window.game`).

**Spec:** `docs/superpowers/specs/2026-12-22-new-floor-types-design.md` (sections "Terrain" and "Build order", stage 0)

## Global Constraints

- Work in worktree `C:\Users\Admin\dc-terrain`, branch `feat/terrain-floors-biomes`. Never touch `C:\Users\Admin\dc-slots` (it serves the owner's dev server on port 5173).
- E2E tests run against a dev server from this worktree on **port 5174**: `npm run dev -- --port 5174 --strictPort` (start it in the background; pass `http://localhost:5174/` to each test script).
- Hazards ignore DEF and scale with depth: always go through `this.hazardDamage(base)`. Bases stay as today: spikes 5, lava 8, barrel blast 18 (party) / 22 (enemies).
- `frost_walker` relic behaviour for the player is unchanged (spikes and webs blocked, lava halved).
- Every new player-facing warning uses shape or text, not colour alone.
- Juice (particles, lava light, footstep sounds, vibration) and minimap colours are **not** in this plan; they move to stage 1.
- Generation randomness is untouched (Daily seeds only cover `generateLevel`); new turn-time logic must not call `Math.random` inside `generateLevel`.
- Commit after each task with the repo's attribution line: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **An enemy dies to a hazard on its own move** → it is reaped once by `checkEnemyDeaths` (XP, kill log, codex), never left standing at 0 HP, and `killedBy` names the hazard. Test in Task 3.
2. **A current carries an actor onto lava or spikes** → the landing tile's hazard applies once, with no recursion or infinite loop. Test in Task 3.
3. **A large web field catches fire** → every web burns exactly once and the spread ends; no frame stalls. Test in Task 5.
4. **Long-press on a phone** → shows the tile info and does not also walk the hero there; a normal tap, pan and pinch still work. Test in Task 6.
5. **Bosses and biome natives on their own hazard** (Molten Behemoth on lava, Void foes on webs) → take no hazard effect and path across freely, so arenas and biome fights keep today's difficulty. Test in Task 3.

---

### Task 1: Terrain data module

**Files:**
- Create: `src/game/terrain.js`
- Test: `tests/terrain.test.mjs`

**Interfaces:**
- Produces (all exported from `src/game/terrain.js`):
  - `TILE` — `{ WALL: 0, FLOOR: 1, STAIRS: 3, BREAKABLE: 4, SPIKES: 5, VAULT_DOOR: 6, LAVA: 7, WEB: 8, SECRET: 9, CLASS_WALL: 10, CHASM: 11, SWITCH: 12, LADDER_DOWN: 13, LADDER_UP: 14, CURRENT: 15 }`
  - `TERRAIN_INFO` — `{ [tile: number]: { name: string, desc: string } }` for tiles 3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15. Tiles 0, 1, 9, 10 have no entry (secret and class walls must look like rock).
  - `HAZARD_PATH_COST` — `{ 5: 3, 7: 6, 8: 2 }` (extra tiles of path cost; currents cost 0).
  - `FLAMMABLE_TILES` — `Set([8])`
  - `BLAST_BREAKS` — `Set([4, 9])`
  - `HAZARD_RESIST` — `{ 7: ['fire_elemental', 'lava_orc'], 8: ['void_summoner', 'void_archon', 'void_spawn', 'hex_weaver'], 15: ['drowned_husk', 'siren', 'tide_leech', 'abyssal_angler', 'brine_spawn'] }`
  - `resistsTile(actor: { isBoss?: boolean, codexKey?: string }, tile: number) => boolean` — bosses resist every hazard tile (5, 7, 8, 15); otherwise looks up `HAZARD_RESIST`.
  - `spikePhase(trap: { active: boolean, timer: number } | undefined) => 'up' | 'warn' | 'down'` — missing trap = `'up'`; `active` = `'up'`; inactive with `timer === 1` = `'warn'`; else `'down'`.
  - `isSpikeDangerous(trap) => boolean` — `spikePhase(trap) !== 'down'`.

- [ ] **Step 1: Install dependencies in the worktree**

Run: `npm ci` in `C:\Users\Admin\dc-terrain`
Expected: completes; `node_modules/playwright-core` exists.

- [ ] **Step 2: Write the failing tests** in `tests/terrain.test.mjs`

```js
test('spikePhase: missing or active is up, inactive with 1 turn left warns, else down', () => {
    assert.equal(spikePhase(undefined), 'up');
    assert.equal(spikePhase({ active: true, timer: 3 }), 'up');
    assert.equal(spikePhase({ active: false, timer: 1 }), 'warn');
    assert.equal(spikePhase({ active: false, timer: 2 }), 'down');
    assert.equal(isSpikeDangerous({ active: false, timer: 1 }), true);
    assert.equal(isSpikeDangerous({ active: false, timer: 3 }), false);
});
test('resistsTile: bosses resist all hazards; natives resist their biome hazard only', () => {
    assert.equal(resistsTile({ isBoss: true }, TILE.LAVA), true);
    assert.equal(resistsTile({ isBoss: true }, TILE.SPIKES), true);
    assert.equal(resistsTile({ codexKey: 'lava_orc' }, TILE.LAVA), true);
    assert.equal(resistsTile({ codexKey: 'lava_orc' }, TILE.WEB), false);
    assert.equal(resistsTile({ codexKey: 'void_spawn' }, TILE.WEB), true);
    assert.equal(resistsTile({ codexKey: 'siren' }, TILE.CURRENT), true);
    assert.equal(resistsTile({ codexKey: 'goblin_scout' }, TILE.SPIKES), false);
    assert.equal(resistsTile({}, TILE.LAVA), false);
});
test('tables: hazard costs, flammables, blast-breakables and info entries', () => {
    assert.deepEqual(HAZARD_PATH_COST, { 5: 3, 7: 6, 8: 2 });
    assert.ok(FLAMMABLE_TILES.has(TILE.WEB));
    assert.ok(BLAST_BREAKS.has(TILE.BREAKABLE) && BLAST_BREAKS.has(TILE.SECRET));
    for (const t of [3, 4, 5, 6, 7, 8, 11, 12, 13, 14, 15]) assert.ok(TERRAIN_INFO[t]?.name && TERRAIN_INFO[t]?.desc, `info for ${t}`);
    for (const t of [0, 1, 9, 10]) assert.equal(TERRAIN_INFO[t], undefined, `no info for ${t}`);
});
```

- [ ] **Step 3: Run to verify they fail**

Run: `node --test tests/terrain.test.mjs`
Expected: FAIL, cannot find module `../src/game/terrain.js`.

- [ ] **Step 4: Implement the exports in `src/game/terrain.js`**

`TERRAIN_INFO` copy (sentence case, plain): 3 Stairs: "Leads down to the next floor." · 4 Crate or barrel: "Breakable. Barrels explode." · 5 Spike trap: "Rises and falls on a timer. Hurts anyone standing on it when up." · 6 Vault door: "Locked. Opens with a key or its floor switch." · 7 Lava: "Burns anyone who crosses it." · 8 Web: "Slows anyone caught in it. Burns away when fire touches it." · 11 Chasm: "A drop to the next floor." · 12 Floor switch: "Step on it to open the linked vault." · 13 Ladder down: "Climbs down to a hidden chamber." · 14 Ladder up: "Climbs back up to the main floor." · 15 Water current: "Carries anyone along its arrows."

- [ ] **Step 5: Run tests to verify they pass**

Run: `node --test tests/terrain.test.mjs`
Expected: 3 passing.

- [ ] **Step 6: Commit**

```bash
git add src/game/terrain.js tests/terrain.test.mjs
git commit -m "feat(terrain): terrain data, resistances and spike phases"
```

---

### Task 2: Hazard-aware pathfinding

**Files:**
- Modify: `src/game/astar.js` (options gain `tileCost`)
- Modify: `src/game/terrain.js` (add `terrainMethods.hazardPathCost`)
- Modify: `src/game/core.js` (register `terrainMethods` in the mixin list at line ~666)
- Modify: `src/game/combat.js` (enemy chase ~1058, `stepSearch` ~712, rescued/pet ally follow ~1152)
- Modify: `src/game/companions.js` (`companionStep` ~211)
- Modify: `src/game/input.js` (tap-to-walk path ~199)
- Test: `tests/astarCost.test.mjs`

**Interfaces:**
- Consumes: `HAZARD_PATH_COST`, `resistsTile`, `isSpikeDangerous`, `TILE` from Task 1.
- Produces:
  - `AStar.findPath(..., options)` where `options.tileCost?: (x: number, y: number) => number` returns extra cost **in tiles**; the search adds `tileCost(x, y) * stepCard` to each step into that tile, except the end tile.
  - `terrainMethods.hazardPathCost(actor) => (x, y) => number` — returns 0 for tiles the actor resists and for spikes that are `'down'` (via `this.trapStates`), else `HAZARD_PATH_COST[tile] || 0`.
  - `terrainMethods` is mixed into the game like `combatMethods`.

- [ ] **Step 1: Write the failing tests** in `tests/astarCost.test.mjs`

Build a 7×3 map of floor with a lava tile (7) in the middle row's centre and floor rows above and below it.

```js
test('without tileCost the path goes straight through the costly tile', () => {
    const p = AStar.findPath(map, 7, 3, { x: 0, y: 1 }, { x: 6, y: 1 });
    assert.ok(p.some(s => s.x === 3 && s.y === 1));
});
test('with tileCost the path detours around it when a detour exists', () => {
    const cost = (x, y) => (map[y][x] === 7 ? 6 : 0);
    const p = AStar.findPath(map, 7, 3, { x: 0, y: 1 }, { x: 6, y: 1 }, [], null, undefined, { allowDiagonal: true, tileCost: cost });
    assert.ok(!p.some(s => s.x === 3 && s.y === 1));
    assert.deepEqual(p.at(-1), { x: 6, y: 1 });
});
test('with tileCost it still crosses when no detour exists', () => {
    // single-row corridor: 7x1 with lava at x=3
    const p = AStar.findPath([[1, 1, 1, 7, 1, 1, 1]], 7, 1, { x: 0, y: 0 }, { x: 6, y: 0 }, [], null, undefined, { tileCost: (x, y) => (x === 3 ? 6 : 0) });
    assert.equal(p.length, 6);
});
test('the end tile is never penalised', () => {
    const p = AStar.findPath([[1, 1, 7]], 3, 1, { x: 0, y: 0 }, { x: 2, y: 0 }, [], null, undefined, { tileCost: () => 99 });
    assert.equal(p.length, 2);
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `node --test tests/astarCost.test.mjs`
Expected: the detour test FAILS (path crosses x=3).

- [ ] **Step 3: Add `tileCost` to `AStar.findPath` in `src/game/astar.js`**

Read `options.tileCost` next to `isCornerSolid`; in the neighbour loop, for `nIdx !== endIdx` add `tileCost(nx, ny) * stepCard` to `nextG`. The heuristic stays as is (still admissible: costs only add).

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/astarCost.test.mjs`
Expected: 4 passing.

- [ ] **Step 5: Add `terrainMethods.hazardPathCost(actor)`, register the mixin, and pass `tileCost: this.hazardPathCost(actor)` at the five call sites**

Call sites: enemy chase (`actor` = the enemy), `stepSearch` (the enemy), `companionStep` (the companion), rescued/pet follow in combat.js (the ally), and input.js tap-to-walk (the leader; it currently passes no options, so pass `{ tileCost: this.hazardPathCost(leader) }`).

- [ ] **Step 6: Run the unit suite**

Run: `npm test`
Expected: all unit tests pass (including the 26 existing files).

- [ ] **Step 7: Commit**

```bash
git add src/game/astar.js src/game/terrain.js src/game/core.js src/game/combat.js src/game/companions.js src/game/input.js tests/astarCost.test.mjs
git commit -m "feat(terrain): enemies, companions and tap-to-walk path around hazards"
```

---

### Task 3: One enter-tile effect for everyone

**Files:**
- Modify: `src/game/terrain.js` (add `terrainMethods.enterTile`)
- Modify: `src/game/combat.js` (player step block ~1695-1736; enemy moves at ~228 gale knockback, ~720 `stepSearch`, ~924 ranged step-back, ~1068 chase; ally follow ~1157)
- Modify: `src/game/partyControl.js` (controlled-companion step block ~273-296)
- Modify: `src/game/companions.js` (`companionStep` ~218, `companionRetreat` ~246)
- Modify: `src/game/skillActions.js` (~534, an enemy moved by a skill)
- Test: `tests/terrainHazards.mjs` (E2E)

**Interfaces:**
- Consumes: `TILE`, `resistsTile`, `isSpikeDangerous` (Task 1).
- Produces: `terrainMethods.enterTile(actor, { fromCurrent = false } = {}) => void` — applies the effect of `this.map[actor.y][actor.x]` for tiles 5, 7, 8, 15. Actor kind: `actor === this.player` → player; `this.allies.includes(actor)` with `actor.type === 'companion'` → companion; `this.enemies.includes(actor)` → enemy; other allies (pets, rescued, spectral) → companion rules without `damageCompanion` (they take no hazard damage, but webs chill and currents carry). Does nothing if `resistsTile(actor, tile)`.
  - **Player:** today's exact behaviour, messages and `frost_walker` handling (move the existing block here unchanged).
  - **Companion:** today's `partyControl` behaviour (`damageCompanion(c, hazardDamage(5|8), 'a spike trap'|'a lava pool')`, chill 2 turns on webs, `rideCurrentFor`).
  - **Enemy:** spikes (when `isSpikeDangerous`) and lava deal `applyDamageToEnemy(enemy, hazardDamage(5|8))`, set `enemy.killedBy = 'a spike trap' | 'a lava pool'` when it drops to 0 or below, flash + damage number; webs apply `chill` 3; currents call `rideCurrentFor(enemy)`. Log lines only when the tile is visible (`this.fog[y][x] === 2`).
  - **Currents:** after `rideCurrentFor` moves the actor, call `enterTile(actor, { fromCurrent: true })` once for the landing tile; when `fromCurrent` is true, a current tile does nothing (no second ride).
  - Enemy deaths are reaped by the existing `checkEnemyDeaths()` calls after the enemy phase; do not reap inside `enterTile`.

- [ ] **Step 1: Write the failing E2E test** `tests/terrainHazards.mjs` (same harness as `tests/hubUpgradeAll.mjs`: `launchBrowser`, `check(name, ok)`, URL from `process.argv[2]`)

Start a run (`g.startRun('warrior')` or the helper other E2E tests use; copy from `tests/damage.mjs`), then for each case clear `g.enemies`, place things on a known floor area and call `g.processEnemyAI()` or the companion turn:

- `enemy walks onto lava` → lava at the only tile between a goblin and the player in a 1-wide corridor; after one enemy phase the goblin stands on the lava and `hp < before`. Record this drop as `lavaDrop` for the current case below.
- `enemy detours when it can` → open room with lava between goblin and player; after 3 enemy phases the goblin never stood on lava.
- `lava kill is reaped with credit` → goblin at 1 HP steps on lava; after the phase it is gone from `g.enemies` (or `dying`) and the log contains `lava`.
- `lava orc and bosses ignore lava` → a `lava_orc` and a boss stepped onto lava keep full HP.
- `companion AI takes lava damage` → companion following the player through a 1-wide lava corridor loses HP.
- `current carries an enemy onto lava once` → current tile (15, `g.currents['x,y'] = {dx:1,dy:0}`) pointing into lava; a fresh goblin of the same level steps on the current; it ends on the lava tile and `before - hp === lavaDrop` (hit once, not twice).
- `player behaviour unchanged` → with `frost_walker` in `g.relics`, the player stepping on lava takes `Math.ceil(g.hazardDamage(8) / 2)`.

- [ ] **Step 2: Run to verify it fails**

Run: `node tests/terrainHazards.mjs http://localhost:5174/`
Expected: FAIL on the enemy and companion cases (enemies ignore lava today).

- [ ] **Step 3: Implement `enterTile` and move the player and controlled-companion hazard branches onto it**

In combat.js and partyControl.js, replace only the 5 / 7 / 8 / 15 branches with `this.enterTile(actor)`; the 12 (switch) and 13/14 (ladder) branches stay where they are.

- [ ] **Step 4: Call `this.enterTile(enemy)` / `this.enterTile(c)` after every enemy and AI-companion move listed in Files**

Place it right after the position assignment (next to the existing `checkPlayerTrapTrigger(enemy)` calls where they exist).

- [ ] **Step 5: Run the new test and the combat E2E suites**

Run: `node tests/terrainHazards.mjs http://localhost:5174/`, then `node tests/damage.mjs http://localhost:5174/`, `node tests/companions.mjs http://localhost:5174/`, `node tests/partyControlE2E.mjs http://localhost:5174/`
Expected: all PASS; no `pageerror`.

- [ ] **Step 6: Commit**

```bash
git add src/game/terrain.js src/game/combat.js src/game/partyControl.js src/game/companions.js src/game/skillActions.js tests/terrainHazards.mjs
git commit -m "feat(terrain): hazards affect enemies and companions, with biome resistances"
```

---

### Task 4: Spike warning

**Files:**
- Modify: `src/game/render.js` (spike drawing ~86-92)
- Test: extend `tests/terrainHazards.mjs`

**Interfaces:**
- Consumes: `spikePhase` (Task 1). Pathing and `enterTile` already use `isSpikeDangerous`.

- [ ] **Step 1: Add the test case** `spikes warn one turn before rising`: in an open room, a spike tile with trap `{ active: false, timer: 1 }` sits on the straight line between a goblin and the player. Assert the goblin's next step avoids the spike tile (the warning counts as dangerous), and that after one world tick the trap is `active`. Add a second case with `{ active: false, timer: 3 }` where the goblin may step on it.

- [ ] **Step 2: Run it**

Run: `node tests/terrainHazards.mjs http://localhost:5174/`
Expected: PASS once Tasks 2-3 are in (they already use `isSpikeDangerous`); this case guards that behaviour while the drawing changes.

- [ ] **Step 3: Draw the warning in `render.js`**

`'up'`: today's raised spikes. `'down'`: today's small retracted dots. `'warn'`: retracted dots plus a pulsing outline of four short tick marks at the tile corners (shape, not just colour), using `this.fxNow()` for the pulse and no pulse when `this.settings.reduceMotion` is on.

- [ ] **Step 4: Screenshot check**

Run the test with `SHOTS=1` and confirm a warning tile looks distinct from up and down in the saved screenshot.

- [ ] **Step 5: Commit**

```bash
git add src/game/render.js tests/terrainHazards.mjs
git commit -m "feat(terrain): spikes show a warning the turn before they rise"
```

---

### Task 5: Terrain reactions (fire on webs, explosions)

**Files:**
- Modify: `src/game/terrain.js` (add `terrainMethods.igniteTile`, `terrainMethods.tickWildfire`)
- Modify: `src/game/combat.js` (`explodeBarrel` ~584; `tickFieldEffects` ~779)
- Modify: `src/game/companions.js` (`addBurningFloor` ~581)
- Test: `tests/terrainReactions.mjs` (E2E)

**Interfaces:**
- Consumes: `FLAMMABLE_TILES`, `BLAST_BREAKS`, `TILE` (Task 1); `enterTile` (Task 3).
- Produces:
  - `terrainMethods.igniteTile(x, y, source = 'wildfire') => boolean` — if the tile is in `FLAMMABLE_TILES`: set it to `TILE.FLOOR`, push a zone `{ x, y, r: 0, turns: 3, dmg: 0, burnFloor: true, wildfire: true, source }`, queue its 8 neighbours in `this.pendingIgnites` (array of `{x, y}`), return true. Otherwise false.
  - `terrainMethods.tickWildfire() => void` — takes the current `pendingIgnites`, clears the queue, and calls `igniteTile` on each (so fire spreads one ring per turn and every web burns once).
  - Zones with `wildfire: true` burn **everyone** standing in them (player, companions, enemies: `applyStatus(actor, 'burn', 3, { source })`); skill-made `burnFloor` zones keep sparing the party.
- Ignition sources: `explodeBarrel` (every tile in its 3×3), `addBurningFloor` (its tile), and any actor with a `burn` status standing on a flammable tile when `tickFieldEffects` runs.
- Explosions also: break crates in the 3×3 with `breakDestructibleAt` (barrels keep chaining as today), open secret walls in the 3×3 with `openSecretWallAt`, and damage companions in the 3×3 with `damageCompanion(c, hazardDamage(18), 'an exploding barrel')`.

- [ ] **Step 1: Write the failing E2E test** `tests/terrainReactions.mjs`

- `explosion ignites adjacent web` → web next to a barrel; `g.explodeBarrel(x, y)`; the web tile is now floor (1) and a `wildfire` zone sits on it.
- `fire spreads one ring per turn and stops` → a 6×6 block of webs with one corner ignited; after N world ticks (N ≤ 12) no web tiles remain in the block, `g.pendingIgnites.length === 0`, and the zone count is ≤ 36.
- `wildfire burns the player but skill fire does not` → player on a wildfire zone gets `burn`; player on a plain `burnFloor` zone does not.
- `explosion breaks crates and opens secret walls` → crate (4, destructible type `crate`) and secret wall (9, in `g.secretWalls`) next to a barrel become floor; an item drops at the secret wall.
- `explosion hurts a companion` → companion in the 3×3 loses HP.
- `burning enemy on a web ignites it` → enemy with `burn` status on a web; after one tick the web is gone.

- [ ] **Step 2: Run to verify it fails**

Run: `node tests/terrainReactions.mjs http://localhost:5174/`
Expected: FAIL (no ignition today).

- [ ] **Step 3: Implement `igniteTile`, `tickWildfire`, the wildfire zone rule and the explosion additions**

Call `this.tickWildfire()` at the start of `tickFieldEffects`, before zones tick.

- [ ] **Step 4: Run the tests**

Run: `node tests/terrainReactions.mjs http://localhost:5174/`, then `node tests/terrainHazards.mjs http://localhost:5174/`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/terrain.js src/game/combat.js src/game/companions.js tests/terrainReactions.mjs
git commit -m "feat(terrain): fire spreads along webs; blasts break crates and secret walls"
```

---

### Task 6: Inspect any tile

**Files:**
- Modify: `src/game/terrain.js` (add `terrainMethods.tileInfoAt`)
- Modify: `src/game/input.js` (long-press in the touch handlers ~300-366)
- Modify: `src/game/render.js` (draw the label next to `renderRangerAim` ~182)
- Test: `tests/tileInspect.mjs` (E2E)

**Interfaces:**
- Consumes: `TERRAIN_INFO`, `spikePhase`, `TILE` (Task 1).
- Produces:
  - `terrainMethods.tileInfoAt(x, y) => { name: string, desc: string } | null` — null if out of bounds, unexplored (`fog === 0`) or no `TERRAIN_INFO` entry. Dynamic text: spikes append " Up now." / " Rising next turn." / " Down now." by phase; a tile with a `wildfire` zone returns `{ name: 'Fire', desc: 'Burns anyone standing in it.' }`.
  - `this.inspectTile: { x, y, until: number } | null` — set by a long-press, cleared when `Date.now() > until`.
- Rules: desktop shows the label for `this.hoverTile` while the mouse rests on a tile with info. Touch: a touch held **450 ms** without moving more than the existing drag threshold sets `inspectTile` for **2500 ms** and marks the touch so `touchend` does not call `handleTapMove`. Pinch and pan behaviour is unchanged. The label is a small dark box with the name in bold and the description below, placed above the tile and kept inside the canvas.

- [ ] **Step 1: Write the failing E2E test** `tests/tileInspect.mjs`

- `tileInfoAt names lava and hides secret walls` → lava tile returns `name === 'Lava'`; a secret wall (9) returns `null`; an unexplored tile returns `null`.
- `spike text follows the phase` → `{active:false,timer:1}` desc ends with `Rising next turn.`
- `long-press shows info and does not move the hero` → in a context created with `hasTouch: true`, dispatch `touchstart` on the canvas over a visible lava tile two tiles away, wait 600 ms, dispatch `touchend`; assert `g.inspectTile` matches that tile and the player position is unchanged.
- `short tap still walks` → touchstart/touchend within 100 ms on a floor tile two tiles away; the player gets a path (`g.player.path.length > 0`) or moves.

- [ ] **Step 2: Run to verify it fails**

Run: `node tests/tileInspect.mjs http://localhost:5174/`
Expected: FAIL (`tileInfoAt` is not a function).

- [ ] **Step 3: Implement `tileInfoAt`, the long-press and the label drawing**

- [ ] **Step 4: Run the tests plus the existing input suites**

Run: `node tests/tileInspect.mjs http://localhost:5174/`, `node tests/hudAndZoom.mjs http://localhost:5174/`, `node --test tests/partyInput.test.mjs tests/cameraZoom.test.mjs`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game/terrain.js src/game/input.js src/game/render.js tests/tileInspect.mjs
git commit -m "feat(terrain): hover or long-press any tile to see what it does"
```

---

### Task 7: Codex terrain section, guide line, changelog

**Files:**
- Modify: `src/pages/Codex.jsx` (new section before "Element Reactions" at ~130)
- Modify: `src/game/guideData.js` (the "Dodge red telegraphs & hazards" entry ~128)
- Modify: `CHANGELOG.md` (`## [Unreleased]`)
- Test: extend `tests/tileInspect.mjs`

**Interfaces:**
- Consumes: `TERRAIN_INFO`, `HAZARD_RESIST` (Task 1).
- Codex section title: "Terrain". One card per `TERRAIN_INFO` entry with `data-codex-terrain={tile}`, name as heading, desc as text. Below the cards, three reaction lines: "Fire spreads along webs, one tile further each turn." · "Explosions break crates and secret walls, and set webs alight." · "Currents carry anyone, foes included." Then one resistance line: "Lava Orcs and Fire Elementals ignore lava. Void foes and Hex Weavers ignore webs. Drowned foes ride currents freely. Guardians ignore all hazards."
- Guide entry gains: "Hazards hurt your foes too: lure them through lava and spikes. Hover or long-press a tile to see what it does."
- Changelog: one "Added" bullet per user-visible change (hazards affect everyone, smarter pathing, fire on webs, explosion breaks, spike warning, tile inspect, Codex terrain).

- [ ] **Step 1: Add the failing test case** `codex lists terrain` → navigate to the Codex (`g.ui.navigate('codex')`, check the exact route name in `src/pages/Codex.jsx` usage); assert `document.querySelectorAll('[data-codex-terrain]').length === 11` and the page text contains `Guardians ignore all hazards.`

- [ ] **Step 2: Run to verify it fails**

Run: `node tests/tileInspect.mjs http://localhost:5174/`
Expected: FAIL on the codex case.

- [ ] **Step 3: Implement the section, the guide line and the changelog entry**

- [ ] **Step 4: Run tests**

Run: `node tests/tileInspect.mjs http://localhost:5174/` and `node --test tests/guideData.test.mjs`
Expected: PASS (update `guideData.test.mjs` only if it pins the old guide text).

- [ ] **Step 5: Commit**

```bash
git add src/pages/Codex.jsx src/game/guideData.js CHANGELOG.md tests/tileInspect.mjs tests/guideData.test.mjs
git commit -m "docs(terrain): Codex terrain section, guide hint and changelog"
```

---

### Task 8: Full verification

**Files:** none new.

- [ ] **Step 1: Unit tests and syntax**

Run: `npm test`
Expected: all pass.

- [ ] **Step 2: Production build**

Run: `npm run build`
Expected: build succeeds with no new warnings about missing exports.

- [ ] **Step 3: Crash fuzz and broad E2E**

Run: `node tests/fuzz.mjs http://localhost:5174/`, `node tests/critical.mjs http://localhost:5174/`, `node tests/high.mjs http://localhost:5174/`
Expected: PASS, no `pageerror`. Any failure that also fails on `main` is pre-existing: note it in the hand-off, do not fix it here.

- [ ] **Step 4: Manual look**

In the 5174 dev server, play to a Forges floor with lava (use `g.level = 6; g.generateLevel()` from the console) and confirm: Lava Orcs walk on lava, goblins route around it, hovering lava shows its label, an exploded barrel next to webs starts a spreading fire.

- [ ] **Step 5: Stop the 5174 dev server you started** (by its process id only).
