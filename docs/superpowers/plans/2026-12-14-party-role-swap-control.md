# Party Role Swapping, Follow/Search Modes & Smart Incident Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable instant Hero ↔ Companion Leader swapping with direct movement and companion skill control, a party-wide Follow Leader vs. Search Dungeon toggle (including dark-dungeon catch-up), and Smart Incident Camera + Switch-Leader Dialogue alerts across Web and Capacitor Android.

**Architecture:** Keep `this.player` as the permanent Hero entity (preserving v3 save compatibility and all existing tests) and layer an Active Leader state (`activeLeaderId`, `partyMode`, `partyAlert`) backed by a pure decision module (`src/game/partyLogic.js`) and an engine mixin (`src/game/partyControl.js`). Extend FOV/lighting, enemy targeting, input routing, and the React HUD (`Hud.jsx`, `hud.css`) with `.party-controls`, an adaptive Companion skill belt, and a non-modal `PartyAlertBanner`.

**Tech Stack:** React 18, Vite 6, HTML5 Canvas 2D + SVG FX layer, Capacitor Android 8.5, Node `node:test`, Playwright (`playwright-core`).

**Spec:** `docs/superpowers/specs/2026-12-14-party-role-swap-control-design.md`

## Global Constraints

- Base branch: `feat/party-role-swap-control` (branched off `feat/hud-collapse-camera-focus`; never mutate `main` directly).
- Keep `this.tileSize = 32`, `imageSmoothingEnabled = false`, and v3 save compatibility (`activeLeaderId` and `partyMode` saved as optional fields, defaulting to `'hero'` and `'follow'`).
- **Default classic behavior preserved:** When `activeLeaderId === 'hero'` and `partyMode === 'follow'`, classic stealth, Sneak Attacks, `Smoke Bomb` (`tests/newSkills.mjs`), Boss Rush, Endless, Trials (`companionsAllowed() === false`), and all 126 existing unit tests + 9 CI smoke suites remain green.
- **Option A (single party-wide toggle):** `partyMode` is `'follow' | 'search'` for all non-leaders (including off-lead Hero). Hotkeys: **`V`** cycles Leader, **`G`** toggles Follow/Search.
- **Option 1 (Smart Incident Alerts):** Triggered only in `'search'` mode for off-lead members on first hit in an encounter, critical HP (`<= 35%`), hazards/ambushes/telegraphs, or POI discovery (`stairs`, unopened `chest`, unused `shrine`, unrescued `captive`). Declining suppresses repeat hit alerts for the same fight (until critical `<= 35%` HP or 2 calm turns), retains remaining danger alerts (`priority >= 75`), and drops unshown POIs without permanently marking them seen.
- **AI Hero safety:** Off-lead Hero never auto-consumes potions, consumables, or ultimates; Hero death (`player.hp <= 0`) remains Game Over regardless of who leads; active Companion Leader knockdown automatically returns control to `'hero'`.
- **Touch targets & zero overlaps:** All `.party-controls` buttons (`[data-leader-cycle]`, `[data-party-mode]`), `.party-alert` action buttons, and `.belt` slots stay `>= 44×44 px` under `.hud--touch` with zero overlap across `1280×800`, `360×740`, `800×360`, and `667×375` (both expanded and collapsed Health Hub).
- **Accessible HTML:** Never nest `<div>` or `[role="meter"]` inside `<button>`; keep `.vitals` empty space `pointer-events: none`.

## Review Focus

1. **Rogue `Smoke Bomb` & Sneak Attack stealth in `Follow` mode vs. enemy aggro in `Search` mode:** Leashed followers in `Follow` mode MUST NEVER wake sleeping enemies or cancel `Smoke Bomb` search state (`tests/newSkills.mjs`); roamers in `Search` mode MUST wake and fight enemies across rooms. *(Pinned in Task 4 & Task 7 tests.)*
2. **Darkness floor (`darknessFloor`) catch-up & illuminated Incident Camera:** Following in a dark floor catches up cleanly (`> 12` tile warp if separated) without losing followers, and jumping camera to an off-lead roamer's Incident Alert in a dark floor illuminates the incident tiles (`fog === 2` + secondary light circle) instead of showing pitch black. *(Pinned in Task 2, Task 4 & Task 7 tests.)*
3. **Alert anti-spam, multi-incident queue priority & input locking:** Taking repeated hits in the same fight after *Keep leading* does NOT spam dialogues; Hero danger outranks companion alerts; `Keep leading` retains queued danger alerts while un-marking unshown POIs; `partyAlert` pauses `runStats.activeMs`, blocks accidental walks, intercepts `Esc` before Pause, and still allows zoom/pan inspection. *(Pinned in Task 1, Task 4, Task 5 & Task 7 tests.)*
4. **Companion Leader edge cases (knockdown mid-lead, Hero-only altars/walls, all 9 manual skills, `ultSanctuary`/`ultTitanWall`, `B`/`T`/`R` supplies, mobile `PartyChip` manual ult):** Knocking down the leading Companion seamlessly snaps control & Focus back to Hero; Purify heals Leader while `blood`/`curse`/`haste`/`forge` and class walls (`10`) require Hero; Moth Sanctuary & `B`/`T`/`R` anchor on Leader; Golem Titan Wall shields both Hero and Golem; glowing ready mobile `PartyChip` still fires ult in manual mode while non-ready chips & `[data-leader-cycle]` swap Leader. *(Pinned in Task 3, Task 6 & Task 7 tests.)*
5. **Responsive clearance across `1280×800`, `360×740`, `800×360`, and `667×375`:** `.party-controls`, adapted Companion `.belt`, and open `.party-alert` dialogue have zero overlap with `.vitals` (expanded & collapsed), `.topbar`, `.stage__minimap`, `.zoom-controls`, `.pack-strip`, and `.pad`, and all touch buttons meet `>= 44×44 px`. *(Pinned in Task 7 E2E + `hudAndZoom.mjs` + `landscapeLayout.mjs` + `companionHud.mjs`.)*

---

### Task 1: Pure Party Control, Roam Frontier & Smart Incident Alert Logic (`src/game/partyLogic.js`)

**Files:**
- Create: `src/game/partyLogic.js`
- Test: `tests/partyLogic.test.mjs` (create)

**Interfaces:**
- Consumes: none (pure ES module, zero DOM/canvas dependencies).
- Produces (`src/game/partyLogic.js`):
  - `PARTY_MODES = { FOLLOW: 'follow', SEARCH: 'search' }`
  - `CRIT_HP_RATIO = 0.35`, `CRIT_RESET_RATIO = 0.50`, `FOLLOW_WARP_DIST = 12`, `DANGER_PRIORITY_MIN = 75`
  - `nextLeaderId(currentId, standingCids) -> string`
  - `alertPriority({ memberId, kind, poiKind }) -> number`
  - `createAlertMemory() -> { inCombat: false, calmTurns: 0, critAlerted: false, lastHazardTurn: -99 }`
  - `shouldQueueIncident(memory, { kind, hp, maxHp, turnNo, poiKey, alertedPois }) -> { allow: boolean, effectiveKind: string, nextMemory: object }`
  - `tickAlertMemory(memory, { enemyNearby: boolean, hp: number, maxHp: number }) -> object`
  - `dedupeAndSortAlerts(queue) -> Array<object>`
  - `filterQueueOnDismiss(queue) -> Array<object>`
  - `isRoamerPassableTile(tile) -> boolean` (true for floor/spikes/lava/web/stairs/switch; false for `0, 4, 6, 9, 10, 11, 13, 14, 15`)
  - `pickRoamTarget(actor, { map, fog, mapWidth, mapHeight, claimedTargets = [] }) -> { x: number, y: number } | null`

- [ ] **Step 1: Write failing unit tests in `tests/partyLogic.test.mjs`**

Assert:
- `nextLeaderId('hero', ['wolf', 'drake'])` -> `'wolf'`, `nextLeaderId('wolf', ['wolf', 'drake'])` -> `'drake'`, `nextLeaderId('drake', ['wolf', 'drake'])` -> `'hero'`, `nextLeaderId('hero', [])` -> `'hero'`, `nextLeaderId('missing', ['wolf'])` -> `'hero'`.
- `alertPriority` ranks Hero critical (`110`) > Companion critical (`100`) > Hero attacked (`90`) > Hero hazard (`85`) > Companion attacked (`80`) > Companion hazard (`75`) > POI (`stairs` `45` > `captive` `44` > `shrine` `42` > `chest` `40`).
- `shouldQueueIncident` Option 1 anti-spam:
  - First `'attacked'` at 80% HP -> `allow: true, effectiveKind: 'attacked', nextMemory.inCombat: true`.
  - Second `'attacked'` at 60% HP while `inCombat === true` -> `allow: false`.
  - Third `'attacked'` dropping to 30% HP (`<= 0.35`) -> `allow: true, effectiveKind: 'critical', nextMemory.critAlerted: true`.
  - Fourth `'attacked'` at 20% HP while `critAlerted === true` -> `allow: false`.
  - `tickAlertMemory` resets `inCombat` to `false` after 2 consecutive `enemyNearby: false` turns, and resets `critAlerted` to `false` when `hp / maxHp > 0.50`.
  - `'hazard'` throttles duplicate alerts within 2 turns (`turnNo - lastHazardTurn < 2`) unless HP drops `<= 35%` (`!critAlerted`).
  - `'poi'` checks `!alertedPois.has(poiKey)` without mutating `alertedPois` prematurely.
- `dedupeAndSortAlerts` keeps only the highest-priority alert per `memberId` and sorts descending by `priority`; `filterQueueOnDismiss` keeps alerts with `priority >= 75` and drops `'poi'` alerts.
- `isRoamerPassableTile` rejects walls (`0`), destructibles (`4`), locked doors (`6`), secret/class walls (`9`, `10`), chasms (`11`), shaft ladders (`13`, `14`), and currents (`15`), while accepting floor (`1`), stairs (`3`), spikes (`5`), lava (`7`), web (`8`), switch (`12`).
- `pickRoamTarget` finds the nearest passable frontier tile adjacent to `fog === 0`, skips tiles within Chebyshev distance 6 of another roamer's `claimedTargets` when an alternative frontier exists, and returns `null` when the entire reachable map is explored.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/partyLogic.test.mjs`  
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `../src/game/partyLogic.js`).

- [ ] **Step 3: Implement `src/game/partyLogic.js`**

Implement all exported pure constants and functions cleanly with defensive handling for missing/empty inputs.

- [ ] **Step 4: Run tests to verify GREEN**

Run: `node --test tests/partyLogic.test.mjs; npm test`  
Expected: PASS (0 failures, syntax OK).

- [ ] **Step 5: Commit**

```powershell
git add src/game/partyLogic.js tests/partyLogic.test.mjs
git commit -m "feat(party): add pure leader cycle, roam frontier, and smart incident alert logic"
```

---

### Task 2: Engine Leader State, Camera/Lighting Integration & Save Compatibility

**Files:**
- Create: `src/game/partyControl.js` (initial state/leader/mode/alert lifecycle methods)
- Modify: `src/game/core.js:25-115, 240-385, 535-652`
- Modify: `src/game/render.js:25-48, 360-445, 610-645`
- Modify: `src/game/run.js:25-45, 480-495, 540-560, 605-675`
- Modify: `src/game/generation.js:55-68`
- Test: `tests/partyLeader.test.mjs` (create)

**Interfaces:**
- Consumes: `PARTY_MODES`, `nextLeaderId`, `createAlertMemory` (`src/game/partyLogic.js`), `computeCameraTarget`, `clampFreeCamera` (`src/game/cameraZoom.js`).
- Produces on `DungeonEngine` (via `partyControlMethods` mixed into `DungeonEngine.prototype` in `core.js`):
  - State fields: `activeLeaderId` (`'hero' | string`), `partyMode` (`'follow' | 'search'`), `partyAlert` (`object | null`), `partyAlertQueue` (`Array`), `_preAlertCamera` (`object | null`), `_alertMemory` (`object`), `_alertedPois` (`Set`).
  - `getActiveLeader() -> player | companion`
  - `isCompanionLeading() -> boolean`
  - `getStandingParty() -> Array<player | companion>`
  - `setLeader(memberId, { immediate = false, silent = false } = {}) -> boolean`
  - `cycleLeader() -> string`
  - `setPartyMode(mode, { silent = false } = {}) -> string`
  - `togglePartyMode() -> string`
  - `resetPartyControlState({ keepLeader = false, silent = false } = {})`
  - `emitHud()` publishes `activeLeaderId`, `partyMode`, `partyAlert`, and `leaderKit` (`null` when Hero leads, or `{ cid, name, icon, color, level, hp, maxHp, passive, skill, skillCd, skillLocked, ultimate, gauge, ultReady, ultLocked }`).

- [ ] **Step 1: Write failing unit tests in `tests/partyLeader.test.mjs`**

Assert:
- `getActiveLeader()` returns `player` initially; `setLeader('wolf')` switches `activeLeaderId` to `'wolf'`, clears paths, focuses camera, and emits HUD with `leaderKit` describing Spirit Wolf's Passive (`Pack Instinct`), Active (`Pounce`), and Ultimate (`Alpha Howl`).
- `setLeader('wolf')` rejects downed companions (`c.down = true`) and normalizes back to `'hero'` if active leader is later marked `down`.
- `cycleLeader()` cycles `'hero' -> 'wolf' -> 'drake' -> 'hero'` (skipping downed companions).
- `togglePartyMode()` switches `'follow' <-> 'search'` (no-op when `companions()` is empty) and switching to `'follow'` clears `partyAlert` and `partyAlertQueue`.
- `render()` Focus camera centers dead-center on `wolf.visualX, wolf.visualY` (NOT `player.visualX, player.visualY`) when `'wolf'` is active leader.
- `renderLightingOverlay()` punches primary light around `getActiveLeader()` AND secondary light around separated standing members (`cheb > 2`) AND active `partyAlert` coordinates (verified by recording `arc()` calls on a stub `lightCanvas` context).
- `serializeRun()` stores `activeLeaderId` and `partyMode`; `resumeRun()` restores valid standing `activeLeaderId` & `partyMode`, falls back to `'hero'` when saved leader is downed/missing, and handles legacy v3 saves without those fields cleanly.
- `generateLevelInner()` resets `partyMode = 'follow'` and clears `partyAlert`, preserving standing `activeLeaderId`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/partyLeader.test.mjs`  
Expected: FAIL (`setLeader` / `getActiveLeader` not defined on `DungeonEngine.prototype`).

- [ ] **Step 3: Implement `src/game/partyControl.js` (core leader/mode state) and wire `core.js`, `render.js`, `run.js`, `generation.js`**

- Create `src/game/partyControl.js` exporting `partyControlMethods` and mix it into `DungeonEngine.prototype` in `core.js`.
- In `core.js`: initialize fields in constructor; freeze `runStats.activeMs` while `this.partyAlert` is open; update `gameLoop()` auto-walk to step `leader = this.getActiveLeader()` (skipping while `this.partyAlert` is open); update `unfocusCamera`/`panCamera` fallback to `getActiveLeader()`; include `activeLeaderId`, `partyMode`, `partyAlert`, and `leaderKit` in `emitHud()`.
- In `render.js`: point `computeCameraTarget` at `leader = this.getActiveLeader()`; draw a glowing cyan/gold Leader ring under `leader` (whether Hero or Companion); extend `renderLightingOverlay` to illuminate `leader`, separated standing members (`cheb > 2`), and active `partyAlert`.
- In `run.js` and `generation.js`: serialize/restore `activeLeaderId` & `partyMode` cleanly and call `resetPartyControlState` on `initNewPlayer`, `returnToTitle`, and `generateLevelInner`.

- [ ] **Step 4: Run tests to verify GREEN**

Run: `node --test tests/partyLeader.test.mjs; npm test`  
Expected: PASS (0 failures, syntax OK).

- [ ] **Step 5: Commit**

```powershell
git add src/game/partyControl.js src/game/core.js src/game/render.js src/game/run.js src/game/generation.js tests/partyLeader.test.mjs
git commit -m "feat(party): add active Leader state, multi-source lighting, Leader camera tracking, and save support"
```

---

### Task 3: Direct Companion Leader Control, Shared Interactions, Manual Skills, Ultimates & Supplies

**Files:**
- Modify: `src/game/partyControl.js`
- Modify: `src/game/combat.js:1228-1635, 1716-1765`
- Modify: `src/game/companions.js:157-177, 290-335, 385-410`
- Modify: `src/game/companionKits.js:215-370, 550-570`
- Modify: `src/game/items.js:380-494`
- Test: `tests/companionControl.test.mjs` (create)

**Interfaces:**
- Consumes: `getActiveLeader`, `isCompanionLeading`, `setLeader` (Task 2).
- Produces on `DungeonEngine`:
  - `processCompanionAction(c, targetX, targetY) -> boolean`
  - `useActiveLeaderSkill() -> boolean`
  - `useActiveLeaderUltimate() -> boolean`
  - `tickActiveCompanionLeader(c)` (ticks `c.skillCd`, `tickCompanionKit(c)`, `c.wyrmTurns`, `c.titanWall`, statuses, and gear regen once per turn in `postTurnSystems()` without running AI movement)
  - Shared interaction helpers on `combatMethods`: `breakDestructibleAt(x, y)`, `interactShrineAt(shrineIndex, x, y, actor)`, `rescueCaptiveAt(captiveIndex, x, y)`, `descendStairsAt(x, y)`
  - `useCompanionSkill(c, { manual = false } = {}) -> boolean`

- [ ] **Step 1: Write failing unit tests in `tests/companionControl.test.mjs`**

Assert:
- `executeTurn(1, 0)` while `'wolf'` leads moves `wolf` (not `player`), attacks adjacent enemy via `companionAttack`, swaps places with Hero or another companion on bump, unlocks locked door (`6`) using Hero's shared key, breaks crate (`4`), opens chest, rescues captive, and triggers floor descent at stairs (`this.stairs`).
- Bumping class-locked wall (`10`) or Hero-stat altars (`blood`, `curse`, `haste`, `forge`) as Companion Leader returns `false` with helpful log and does NOT consume the shrine/wall or spend a turn; bumping `purify` heals & cleanses the Companion Leader (not Hero).
- Stepping on spikes (`5`) or lava (`7`) as Companion Leader damages the Companion via `damageCompanion`; knocking down the active Companion Leader immediately resets `activeLeaderId = 'hero'` and snaps Focus camera to Hero.
- `useActiveLeaderSkill()` while Companion leads:
  - Returns `false` if `c.level < 3` or `c.skillCd > 0`.
  - Fires manual utility overrides cleanly: Golem `Intercept` taunts foes within 3 tiles of Golem without needing a foe next to Hero; Moth `Mending Dust` heals most injured standing member below 100% HP; Nyx `Shadow Swap` swaps with Hero within 6 tiles; Wisp `Flare` casts even on explored floor; Sporeling `Bloom` splits minis when room exists; Wolf `Pounce` leaps & stuns; sets `c.skillCd = sk.cooldown` and advances 1 turn.
- `useActiveLeaderUltimate()` fires `fireCompanionUltimate(c)` when `c.level >= 6 && c.gauge >= 100`: Moth `ultSanctuary` spawns centered on `(c.x, c.y)`; Golem `ultTitanWall` sets both `player.titanWall` and `c.titanWall` so `damageCompanion(c, ...)` returns `0` (`'IMMUNE'`).
- `usePotion('hp')` heals active Companion Leader when Companion leads; `useConsumable('bomb')` blasts enemies around Companion Leader; `useConsumable('teleport_scroll')` blinks Companion Leader (pulling party only in `'follow'` mode, leaving Search roamers in place!); `useConsumable('revive_token')` places revived companion adjacent to active Leader.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/companionControl.test.mjs`  
Expected: FAIL (`processCompanionAction` / `useActiveLeaderSkill` not defined).

- [ ] **Step 3: Implement Companion Leader control, shared helpers, manual skills/ults, and Leader-anchored supplies**

- Extract `breakDestructibleAt`, `interactShrineAt`, `rescueCaptiveAt`, `descendStairsAt` in `src/game/combat.js`; update `executeTurn` and `usePotion` to dispatch via `getActiveLeader()`; call `tickActiveCompanionLeader` once per turn in `postTurnSystems()` when `isCompanionLeading()`.
- Implement `processCompanionAction`, `useActiveLeaderSkill`, `useActiveLeaderUltimate`, and `tickActiveCompanionLeader` in `src/game/partyControl.js`.
- Update `src/game/companions.js`: `knockDownCompanion` auto-returns Leader to `'hero'` when active Companion falls; `damageCompanion` respects `c.titanWall > 0` (`'IMMUNE'`); `useCompanionSkill(c, opts)` forwards `opts` to skill handlers.
- Update `src/game/companionKits.js`: support `{ manual }` on `companionIntercept`, `companionMendingDust`, `companionShadowSwap`, `companionFlare`, `companionBloom`; anchor `ultSanctuary` on active Leader and apply `c.titanWall` in `ultTitanWall` / clear in `endTitanWall`.
- Update `src/game/items.js`: anchor `bomb`, `teleport_scroll` (respecting `partyMode === 'follow'` for companion pull), and `revive_token` on `getActiveLeader()`.

- [ ] **Step 4: Run tests to verify GREEN**

Run: `node --test tests/companionControl.test.mjs; npm test`  
Expected: PASS (0 failures, syntax OK).

- [ ] **Step 5: Commit**

```powershell
git add src/game/partyControl.js src/game/combat.js src/game/companions.js src/game/companionKits.js src/game/items.js tests/companionControl.test.mjs
git commit -m "feat(party): add direct Companion Leader movement, manual skills/ults, shared interactions, and supply anchoring"
```

---

### Task 4: Follow vs. Search AI, Multi-Member Enemy Aggro, Shared FOV & Smart Incident Alert Loop

**Files:**
- Modify: `src/game/partyControl.js`
- Modify: `src/game/companions.js:157-233, 290-346`
- Modify: `src/game/combat.js:27-60, 668-1005, 1050-1087, 1202-1226, 1665-1715`
- Test: `tests/partySearchAlerts.test.mjs` (create)

**Interfaces:**
- Consumes: `PARTY_MODES`, `FOLLOW_WARP_DIST`, `alertPriority`, `createAlertMemory`, `shouldQueueIncident`, `tickAlertMemory`, `dedupeAndSortAlerts`, `filterQueueOnDismiss`, `pickRoamTarget`, `isRoamerPassableTile` (Task 1); `getActiveLeader`, `getStandingParty`, `setLeader`, `focusCamera`, `unfocusCamera` (Task 2).
- Produces on `DungeonEngine`:
  - `followTarget(actor, leader) -> boolean` (dark-dungeon safe A* follow + `> 12` tile catch-up warp to free adjacent tile)
  - `heroAiTurn()` (off-lead Hero AI for both `'follow'` and `'search'`; never consumes potions/consumables/ultimates)
  - `stepPartyRoamer(actor, { isHero = false } = {}) -> boolean`
  - `pickEnemyTarget(enemy) -> player | companion`
  - `recordPartyIncident(memberId, kind, { reason, x, y, poiKey, poiKind })`
  - `surfaceNextPartyAlert() -> object | null`
  - `acceptPartyAlert() -> boolean`
  - `dismissPartyAlert() -> boolean`
  - `recallPartyFromAlert() -> boolean`

- [ ] **Step 1: Write failing unit tests in `tests/partySearchAlerts.test.mjs`**

Assert:
- **Stealth safety in `'follow'` mode:** With Hero leading in `'follow'` mode and Wolf 2 tiles from a sleeping enemy (`aware: false`), `updateEnemyAwareness` does NOT wake the enemy; with Rogue in `smokeClouds` (`enemy.search` set), Wolf near the Rogue does NOT cancel `enemy.search`!
- **Dark-floor Follow catch-up:** In `'follow'` mode on a `darknessFloor` when a follower (companion OR off-lead Hero) is separated by `15` tiles (`> FOLLOW_WARP_DIST`), `followTarget` warps them onto a free tile adjacent to `getActiveLeader()`.
- **Search mode exploration & multi-member combat:** In `'search'` mode, off-lead Wolf and off-lead Hero step toward unexplored (`fog === 0`) tiles (avoiding shaft ladders `13`/`14`, chasms `11`, and currents `15`), reveal shared `fog === 2` tiles around them via `updateFOV()`, wake enemies they approach, and enemies chase/attack the nearest party member (including ranged shots and telegraphs hitting companions cleanly).
- **AI Hero restraint:** Off-lead Hero in `'search'` fights with melee / Ranger bow without ever spending Hero potions, consumables, or ultimates.
- **Smart Incident Alerts (Option 1):**
  - Off-lead companion taking first hit in `'search'` queues `'attacked'` -> `surfaceNextPartyAlert()` pops it into `partyAlert`, clears `leader.path`, saves `_preAlertCamera`, and jumps camera dead-center onto `(alert.x, alert.y)`.
  - `dismissPartyAlert()` restores `_preAlertCamera` (re-locking Focus if previously focused); taking a second hit on the next turn at 70% HP does NOT re-open `partyAlert`; dropping to 30% HP DOES open `'critical'` alert!
  - Simultaneous Companion `'attacked'` (80), Hero `'attacked'` (90), and `'poi'` chest (40): Hero `'attacked'` surfaces first; `dismissPartyAlert()` surfaces Companion `'attacked'` next (retaining danger alerts!) and drops the unshown chest `'poi'` WITHOUT adding it to `_alertedPois`!
  - `acceptPartyAlert()` switches `activeLeaderId` to `alert.memberId`, focuses camera onto them, and clears `partyAlert`.
  - `recallPartyFromAlert()` sets `partyMode = 'follow'`, clears `partyAlert` + queue, and restores camera to current Leader.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/partySearchAlerts.test.mjs`  
Expected: FAIL (`stepPartyRoamer` / `recordPartyIncident` / `surfaceNextPartyAlert` not defined).

- [ ] **Step 3: Implement Follow/Search AI, multi-member enemy targeting, shared FOV, and Smart Incident Alerts**

- In `src/game/partyControl.js`: implement `followTarget`, `catchUpToLeader`, `heroAiTurn`, `stepPartyRoamer`, `scanRoamerPois`, `recordPartyIncident`, `tickAllAlertMemories`, `surfaceNextPartyAlert`, `acceptPartyAlert`, `dismissPartyAlert`, `recallPartyFromAlert`.
- In `src/game/companions.js`: update `companionAct`/`companionFollow`/`companionRetreat` to anchor on `getActiveLeader()` in `'follow'` mode and delegate to `stepPartyRoamer` in `'search'` mode; call `recordPartyIncident` in `damageCompanion` when `dmg > 0` in `'search'` mode for off-lead companions.
- In `src/game/combat.js`:
  - Update `updateFOV()` to cast primary FOV from `getActiveLeader()` + secondary FOV (`Math.max(3, Math.min(5, radius))`) from separated standing party members (`partyMode === 'search' || cheb > 2`) and active `partyAlert`.
  - Update `updateEnemyAwareness(enemy)` to check ONLY `getActiveLeader()` in `'follow'` mode and ALL standing party members in `'search'` mode (skipping smoked Hero).
  - Add `pickEnemyTarget(enemy)` and update `runEnemyAction(enemy)` (melee, ranged projectile callback, trapper, telegraph, chase A*) to target `pickEnemyTarget(enemy)`, and extend telegraph detonation in `postTurnSystems()` to hit standing companions in the blast zone as well as `this.player`.
  - Call `recordPartyIncident('hero', ...)` in `damagePlayer` when `dmg > 0` and `activeLeaderId !== 'hero'` in `'search'` mode.
  - Update `updateAllies()` to skip active Companion Leader and run `heroAiTurn()` when a Companion leads; call `tickAllAlertMemories()` and `surfaceNextPartyAlert()` at the end of `postTurnSystems()`.

- [ ] **Step 4: Run tests to verify GREEN**

Run: `node --test tests/partySearchAlerts.test.mjs; npm test`  
Expected: PASS (0 failures, syntax OK).

- [ ] **Step 5: Commit**

```powershell
git add src/game/partyControl.js src/game/companions.js src/game/combat.js tests/partySearchAlerts.test.mjs
git commit -m "feat(party): add Follow dark-floor catch-up, Search exploration AI, multi-member aggro, shared FOV, and incident alerts"
```

---

### Task 5: Input Bindings (`V`, `G`, `Enter`, `Esc`, Leader Tap-to-Walk) & Alert Guards (`src/game/input.js`)

**Files:**
- Modify: `src/game/input.js:27-35, 100-175, 290-370`
- Test: `tests/partyInput.test.mjs` (create)

**Interfaces:**
- Consumes: `getActiveLeader`, `isCompanionLeading`, `cycleLeader`, `togglePartyMode`, `useActiveLeaderSkill`, `useActiveLeaderUltimate`, `acceptPartyAlert`, `dismissPartyAlert`, `recallPartyFromAlert`, `partyAlert` (Tasks 2–4).
- Produces:
  - `canAct()` returns `false` while `this.partyAlert` is open.
  - `handleEscape()` dismisses `this.partyAlert` first (before Pause).
  - Hotkeys: `KeyV` (`cycleLeader`, clears alert if open), `KeyG` (`togglePartyMode` / `recallPartyFromAlert`), `Enter` (`acceptPartyAlert` when alert open), `KeyZ` (dismisses alert if open + toggles/focuses camera), `1` (`useActiveLeaderSkill`), `5` (`useActiveLeaderUltimate`), `4`/`6`/`KeyF` (Hero-only), `Space`/`.` (`waitTurn` for active Leader), `handleTapMove` paths from `getActiveLeader()`.

- [ ] **Step 1: Write failing unit tests in `tests/partyInput.test.mjs`**

Assert (using lightweight DOM/window listener harness like `cameraFocus.test.mjs`):
- When `partyAlert` is open: `canAct()` is `false`; WASD does not move; `Enter` calls `acceptPartyAlert()`; `Esc` calls `dismissPartyAlert()` and does NOT open Pause; `G` calls `recallPartyFromAlert()`; `Z` dismisses alert and re-focuses current Leader; wheel/`+`/`-` zoom still work!
- When no alert is open: `KeyV` calls `cycleLeader()`; `KeyG` calls `togglePartyMode()`; `1` calls `useActiveLeaderSkill()`; `5` calls `useActiveLeaderUltimate()`; `4`/`6`/`KeyF` no-op when `isCompanionLeading() === true`.
- `handleTapMove` computes adjacent bump & A* path starting from `wolf` (not `player`) when `'wolf'` leads, and skips Ranger tap-to-shoot while Companion leads.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/partyInput.test.mjs`  
Expected: FAIL (`KeyV`/`KeyG`/`partyAlert` handling not yet wired in `input.js`).

- [ ] **Step 3: Implement input bindings & alert guards in `src/game/input.js`**

Update `canAct`, `_onKeyDown`, `handleTapMove`, `waitTurn`, and `handleEscape` cleanly (no modifier keys, no key auto-repeat on `KeyV`/`KeyG`/`Enter`).

- [ ] **Step 4: Run tests to verify GREEN**

Run: `node --test tests/partyInput.test.mjs; npm test`  
Expected: PASS (0 failures, syntax OK).

- [ ] **Step 5: Commit**

```powershell
git add src/game/input.js tests/partyInput.test.mjs
git commit -m "feat(input): add V/G party hotkeys, Leader tap-to-walk, and partyAlert keyboard guards"
```

---

### Task 6: Adaptive Companion Skill Belt, Party Controls Cluster, Leader HUD Indicators, Incident Dialogue & Docs

**Files:**
- Modify: `src/components/Hud.jsx:1-15, 90-355, 510-565`
- Modify: `src/styles/hud.css:50-165, 290-495`
- Modify: `src/game/guideData.js:22-56`
- Modify: `src/pages/Settings.jsx:25-38`

**Interfaces:**
- Consumes: `hud.activeLeaderId`, `hud.partyMode`, `hud.partyAlert`, `hud.leaderKit` (`src/bridge/store.js`), `engine.setLeader()`, `engine.cycleLeader()`, `engine.togglePartyMode()`, `engine.useActiveLeaderSkill()`, `engine.useActiveLeaderUltimate()`, `engine.acceptPartyAlert()`, `engine.dismissPartyAlert()`, `engine.recallPartyFromAlert()` (`src/game/partyControl.js`).
- Produces:
  - `.party-controls` (`[data-leader-cycle]`, `[data-party-mode][aria-pressed]`) anchored directly below `.zoom-controls` whenever `party.length > 0`.
  - Clickable `[data-lead-cid={cid}]` button in `PartyRow` (separate from `.party__ult`), Leader highlight class (`party__row--leader` / `party__chip--leader`), and `[data-lead-hero]` quick pill when a Companion leads (keeping `[data-vitals-toggle]` collapse/expand untouched and valid HTML5!).
  - `PartyChip` preserves firing ult when `canFire` (`ultReady && manual`), and calls `engine.setLeader(c.cid)` on standing non-ready chips!
  - Adaptive `Belt` (`data-belt-leader="hero" | cid`) showing Companion Passive (`P`), Active Skill (`1`), Ultimate (`5`), HP/MP Potions (`2`/`3`), and quick Hero return (`V`) when Companion leads.
  - `PartyAlertBanner` (`.party-alert[role="alertdialog"]`, `[data-alert-switch]`, `[data-alert-dismiss]`, `[data-alert-follow]`) rendered cleanly when `hud.partyAlert` is non-null.

- [ ] **Step 1: Update `src/components/Hud.jsx`**

- Import `Users`, `Compass`, `ArrowLeftRight`, `Crown`, `AlertTriangle` from `lucide-react`.
- Add `PartyControls({ hud })` rendered inside `.hud` whenever `hud.allies.some(a => a.type === 'companion')`.
- Add `PartyAlertBanner({ alert })` rendered inside `.hud` whenever `hud.partyAlert` is present (with `Switch to ${alert.name}`, `Keep leading`, and `Follow`).
- Update `Belt({ hud })` to render the Companion Leader belt when `hud.leaderKit` is present (Passive tile, Active Skill button `1`, Ultimate button `5`, HP/MP Potions `2`/`3`, and Hero swap slot `V`) while leaving the Hero belt untouched when `activeLeaderId === 'hero'`.
- Update `Vitals`, `PartyRow`, and `PartyChip` with Leader indicator (`--leader`), clickable `[data-lead-cid]` on standing `PartyRow`, `[data-lead-hero]` return chip when Companion leads (outside `<button data-vitals-toggle>` to preserve HTML5 validity!), and non-ready `PartyChip` tap-to-lead.

- [ ] **Step 2: Style `.party-controls`, Leader badges, Companion belt slots, and `.party-alert` in `src/styles/hud.css`**

- Desktop: `.party-controls` right below `.zoom-controls` (`top: calc(4.25rem + 120px + 0.45rem + 34px + 0.35rem + var(--safe-top)); right: calc(var(--space-4) + var(--safe-right)); width: 148px;`), 2 crisp buttons.
- Mobile portrait (`@media (max-width: 720px)`): `.party-controls` vertical directly below `.zoom-controls` (`top: calc(4.25rem + 84px + 0.4rem + 190px + 0.4rem + var(--safe-top)); flex-direction: column; width: auto;`), `44×44 px` touch buttons (`y = 352..446px`, clear of `.pack-strip` at `y = 538px`!).
- Short landscape (`@media (max-height: 520px) and (orientation: landscape)`): `.party-controls` horizontal tucked directly under the left half of `.zoom-controls` (`top: calc(3.6rem + 52px + var(--safe-top)); right: calc(var(--space-3) + var(--safe-right) + 78px + 0.45rem + 92px); flex-direction: row; width: auto;`), `44×44 px` touch buttons (`x = 515..611px` on `800×360` and `x = 382..478px` on `667×375`, `y = 110..160px`, cleanly clear of `.zoom-controls`, `.pack-strip`, `.vitals`, `.minimap`, and `.belt`!).
- `.party-alert`: elevated card with `>= 44 px` action buttons on `.hud--touch` positioned without covering the dead-centered alerted character:
  - Desktop: centered above `.belt` (`bottom: calc(var(--space-4) + var(--safe-bottom) + 5.2rem); left: 50%; transform: translateX(-50%); width: min(28rem, calc(100vw - 2rem)); z-index: 6;`).
  - Mobile portrait (`@media (max-width: 720px)`): tucked just above `.pack-strip`/`.pad` (`bottom: calc(13.2rem + var(--safe-bottom)); left: 0.75rem; right: 0.75rem; transform: none; width: auto;`) so the alerted character in the center stays visible and buttons clear `.pack-strip`/`.pad`/`.belt`!
  - Short landscape (`@media (max-height: 520px) and (orientation: landscape)`): nestled in the open bottom-center channel between `.pad` and `.belt` (`bottom: calc(0.5rem + var(--safe-bottom)); left: calc(var(--space-3) + var(--safe-left) + 9.4rem); right: calc(var(--space-3) + var(--safe-right) + 14.3rem); transform: none; width: auto;`) leaving the alerted character dead-center completely unobstructed!
- Add `pointer-events: auto` to `[data-lead-cid]` and `[data-lead-hero]` inside `.vitals` while keeping `.vitals` empty background `pointer-events: none`.

- [ ] **Step 3: Document `V` (Switch Leader) and `G` (Follow / Search) in `src/game/guideData.js` and `src/pages/Settings.jsx`**

Append concise PC & Android entries to `GUIDE_CONTROLS` and `Settings.jsx` `CONTROLS` (never mentioning "Android Back" in `GUIDE_CONTROLS.android`!).

- [ ] **Step 4: Run tests & production build check**

Run: `npm test; npm run build`  
Expected: PASS (0 failures, clean Vite bundle).

- [ ] **Step 5: Commit**

```powershell
git add src/components/Hud.jsx src/styles/hud.css src/game/guideData.js src/pages/Settings.jsx
git commit -m "feat(hud): add party role-swap controls, Follow/Search toggle, Companion skill belt, and incident dialogue"
```

---

### Task 7: End-to-End Playwright Verification (`tests/partyControlE2E.mjs`), Full Regression Suites, Visual Screenshot Inspection & Capacitor Android Sync

**Files:**
- Create: `tests/partyControlE2E.mjs`
- Modify: `tests/hudAndZoom.mjs` (verify `.party-controls` has zero overlaps with existing HUD elements across all viewports)
- Sync: `dist/` & `android/app/src/main/assets/public/` via `npm run cap:sync`

**Interfaces:**
- Consumes: `window.game`, `[data-leader-cycle]`, `[data-party-mode]`, `[data-lead-cid]`, `[data-lead-hero]`, `[data-belt-leader]`, `.party-alert`, `[data-alert-switch]`, `[data-alert-dismiss]`, `[data-alert-follow]`.
- Produces: complete passing Playwright E2E coverage across Desktop (`1280×800`), Mobile Portrait (`360×740`), and Short Landscape (`800×360`, `667×375`), plus visually inspected verification screenshots in scratch.

- [ ] **Step 1: Write `tests/partyControlE2E.mjs` and add `.party-controls` clearance check in `tests/hudAndZoom.mjs`**

Cover every Review Focus item in headless Chrome:
1. **Desktop Role Swapping & Companion Leader Play:**
   - Start with Warrior + Spirit Wolf + Ember Hatchling + Bulwark Golem (Lv 6, full gauge).
   - Click `[data-lead-cid="wolf"]` (and test hotkey `V`): `activeLeaderId === 'wolf'`, Focus camera dead-centers on Wolf, Belt switches to `data-belt-leader="wolf"` showing Passive + Pounce (`1`) + Alpha Howl (`5`) + Potions + Hero (`V`).
   - Move Wolf via keyboard (`ArrowRight`) & tap-to-walk, fire Pounce (`1`), fire Alpha Howl (`5`), drink HP potion (`2`) healing Wolf, verify Hero-only altars refuse Companion Leader cleanly, and knock down Wolf -> auto-returns control & Focus camera to Hero!
   - Collapse Health Hub (`[data-vitals-toggle]`) and verify `[data-leader-cycle]` and `[data-party-mode]` STILL work cleanly!
2. **Follow Mode Dark-Dungeon Catch-Up & Stealth Safety:**
   - Enable `darknessFloor = true` + `partyMode = 'follow'`; move Leader far from companion (`> 13` tiles) -> step 1 turn -> companion catches up next to Leader.
   - Verify Rogue `Smoke Bomb` with Spirit Wolf in `Follow` mode preserves `enemy.search` without waking sleepers.
3. **Search Mode Exploration & Smart Incident Camera + Dialogue (Option 1):**
   - Click `[data-party-mode]` (or press `G`) -> `partyMode === 'search'`.
   - Step turns: off-lead companions and off-lead Hero explore unexplored tiles, reveal `fog === 2`, and battle enemies.
   - Trigger off-lead attack on a `darknessFloor`: `partyAlert` opens (`.party-alert` visible), `runStats.activeMs` pauses, camera snaps onto the attacked member with `fog === 2` tiles & lighting active!
   - Test `Keep leading` (`[data-alert-dismiss]` / `Esc`): returns camera to current Leader; second non-critical hit in same fight does NOT re-open dialogue; dropping below 35% HP DOES open critical dialogue!
   - Test `Switch to [Name]` (`[data-alert-switch]` / `Enter`): switches Leader straight to that member, Focus camera dead-centers on them, and their skill belt appears ready!
   - Test `Follow me` (`[data-alert-follow]`): switches `partyMode = 'follow'`, dismisses dialogue, and restores camera.
   - Test save & `resumeRun()` round-trip preserving `activeLeaderId` and `partyMode`.
4. **Responsive Touch Layouts (`360×740`, `800×360`, `667×375`):**
   - Verify `.party-controls`, Companion `.belt`, and open `.party-alert` have `>= 44×44 px` touch targets and zero overlap with `.topbar`, `.vitals` (both expanded & collapsed, 2 and 5 companions), `.stage__minimap`, `.zoom-controls`, `.pack-strip`, and `.pad`.
   - Verify `PartyChip` on `360×740` with 5 companions: glowing ready chip fires ult in manual mode, non-ready chip swaps Leader, and `[data-leader-cycle]` swaps Leader cleanly.

- [ ] **Step 2: Run full test, smoke & layout regression suites + Capacitor Android sync + dist verification**

Run:
- `npm test`
- `node scripts/ci-smoke.mjs tests/partyControlE2E.mjs tests/hudAndZoom.mjs tests/landscapeLayout.mjs tests/companionHud.mjs tests/newSkills.mjs`
- `npm run test:smoke`
- `npm run cap:sync`
- `npm run verify:dist`
Expected: ALL commands exit 0 with 0 failures and 0 console/page errors.

- [ ] **Step 3: Capture & visually inspect Playwright verification screenshots (scratch)**

Capture desktop (`1280×800`), mobile portrait (`360×740`), and short landscape (`800×360`) screenshots showing:
1. Companion Leader active (glowing Leader ring + Companion adaptive Skill Belt + `.party-controls` bar)
2. Dark-floor Search mode Incident Camera jump + `PartyAlertBanner` dialogue (proving illuminated surroundings & readable prompt)
3. Mobile `360×740` & Landscape `800×360` with `.party-controls` + `PartyAlertBanner` (zero overlaps!)
Inspect every screenshot via `read_file`.

- [ ] **Step 4: Commit**

```powershell
git add tests/partyControlE2E.mjs tests/hudAndZoom.mjs
git commit -m "test(party): add E2E Playwright coverage for role swapping, Follow/Search modes, and incident alerts"
```
