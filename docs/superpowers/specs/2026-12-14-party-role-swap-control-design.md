# Party Role Swapping, Follow/Search Modes & Smart Incident Alerts — Design Spec

**Date:** 2026-12-14
**Status:** Ready for user approval (builder-checked)
**Branch:** `feat/party-role-swap-control` (forked off `feat/hud-collapse-camera-focus`)

---

## 1. Intent & Why

Companions in Archon's Descent currently act strictly as autonomous followers leashed within 1–2 tiles of the Hero (`this.player`), and players can never directly move them, pilot their individual active skills on demand, or send squad members out to scout and clear rooms independently.

This feature turns the party into an interactive tactical squad:
1. **Role Swapping & Direct Companion Control:** Switch active **Leader** anytime between your **Hero** and any standing **Companion** (up to 5 companions + Hero = 6 playable leaders), moving directly with WASD/tap-to-walk/D-pad and casting the active Leader's skills from an adaptive skill belt.
2. **Party-Wide Follow vs. Search Mode (Option A):** One global toggle switches all non-leader party members (including the Hero whenever a Companion leads) between **Follow Leader** (tight leashing with dark-dungeon catch-up) and **Search Dungeon** (independent floor exploration and enemy combat).
3. **Smart Incident Camera & Switch-Leader Dialogue (Option 1):** While in Search mode, whenever an off-lead Hero or Companion first comes under attack in a fight, drops to critical HP (≤ 35%), steps on a hazard/trap/ambush, or discovers a key point of interest (stairs, chest, shrine, captive), the camera jumps directly onto that member (illuminating their tile even on dark floors) and displays an incident dialogue so the player can immediately **Switch Leader** to take control and use their skills, **Keep leading**, or **Call everyone back (Follow)**.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Instant, zero-friction Leader swapping (`activeLeaderId`: `'hero'` or companion `cid`) via HUD party switcher, clicking a standing companion row/chip, Incident Dialogue, or hotkey **`V`**.
- One party-wide **Follow / Search** toggle (`partyMode`: `'follow'` | `'search'`) via HUD button or hotkey **`G`**, visible even when the Health Hub is collapsed.
- Reliable **Follow Leader** behavior across normal and **darkness floors** (`darknessFloor`), with A* pathing and an automatic catch-up warp if a follower gets separated or pinched behind terrain.
- Authentic **Search Dungeon** behavior where non-leader companions AND an off-lead Hero explore unexplored rooms, uncover shared fog-of-war, wake and fight enemies, and avoid suicidal trap paths where avoidable.
- **Smart Incident Alerts** (Option 1) that snap the camera cleanly onto the incident with local lighting and present **Switch to [Name]**, **Keep leading**, and **Follow me** without spamming every turn of the same fight.
- **Direct Companion Leader Playability:** All 9 companions' active skills (`1`), ultimates (`5`), melee attacks, ally tile-swaps, and shared-inventory interactions (chests, loot, gold, shrines, captives, locked doors, switches, shaft ladders, stairs) work directly under player control.
- Full Web + Capacitor Android parity across Desktop (`1280×800`, `1920×1080`), Mobile Portrait (`360×740`), and Short Landscape (`800×360`, `667×375`) with `>= 44×44 px` touch targets and zero HUD overlaps.
- 100% backward compatibility with existing v3 saves, Trials mode (no companions), Boss Rush, Endless, and all 126 existing unit tests + 9 CI smoke suites.

### Non-Goals
- **Per-member Follow/Search toggles:** Explicitly ruled out by Option A (single party-wide mode).
- **Full Hero-style companion RPG sheets:** Companions keep their existing stat scaling, companion gear, active skill cooldown, and bond gauge (no MP bar, 4-slot Hero equipment, or talent tree).
- **Simultaneous multi-unit input:** Game remains strict turn-based (1 Leader action advances 1 world turn: enemy AI + non-leader party AI).
- **Trials mode party UI:** Trials disallow companions (`companionsAllowed() === false`), so party controls remain hidden there.

### Anti-Goals (Failure Conditions)
- **Turn-by-turn alert spam:** Declining to switch on turn 1 of a fight MUST NOT re-open the dialogue on turns 2, 3, 4 of that same fight (only re-alerts on critical HP ≤ 35%, a new hazard, or a new encounter).
- **Pitch-black incident camera on dark floors:** Jumping the camera to an off-lead roamer in a darkness floor MUST render their surroundings clearly via shared party lighting/FOV.
- **Silent off-lead Hero death or burned consumables:** AI Hero must never auto-consume Hero potions, consumables, or ultimates, and Hero danger alerts always take highest priority over companion alerts.
- **Regression when Hero leads in Follow mode:** Default state (`activeLeaderId === 'hero'`, `partyMode === 'follow'`) must preserve classic gameplay and keep all existing tests passing.

---

## 3. Approaches Considered

| Approach | Summary | Trade-Offs | Decision |
|---|---|---|---|
| **Approach 1 — Active Leader Layer + Dedicated Party Control Module** | Keep `this.player` as permanent Hero; add `activeLeaderId`, `partyMode`, `partyAlert` + `src/game/partyControl.js`; extend FOV/lighting/enemy targeting for multi-member parties; adapt bottom skill belt for Companion Leader. | Preserves v3 saves & all 126 tests with minimal blast radius; cleanly extends Focus/Unfocus camera; requires deliberate updates to enemy targeting & multi-source FOV/lighting. | **Selected** (approved by user) |
| **Approach 2 — Unified `actors[]` Engine Refactor** | Merge `this.player` and `companions` into one generic `actors[]` array across 15+ engine modules. | High regression risk across combat, relics, skills, Merchant v2, Anvil, Boss Rush; breaks v3 save format without migration; no extra gameplay benefit today. | Rejected |

---

## 4. Detailed Design

### 4.1 Core Engine State & Save Compatibility (`src/game/core.js`, `src/game/run.js`, `src/game/partyControl.js`)
Add fields on `DungeonEngine`:
- `this.activeLeaderId = 'hero'` — `'hero'` or a standing companion's `cid` (`'wolf'`, `'drake'`, `'golem'`, `'wisp'`, `'nyx'`, `'moth'`, `'corvus'`, `'chompers'`, `'sporeling'`).
- `this.partyMode = 'follow'` — `'follow' | 'search'`.
- `this.partyAlert = null` — active incident alert object (or `null`), with `this.partyAlertQueue = []` and `this._preAlertCamera = null`.
- `this._alertMemory = {}` — ephemeral per-floor map `{ [memberId]: { inCombat: boolean, calmTurns: number, critAlerted: boolean, lastHazardTurn: number } }` plus `this._alertedPois = new Set()` (`"stairs:x,y"`, `"chest:x,y"`, `"shrine:x,y"`, `"captive:x,y"`).

**Helper accessors:**
- `getActiveLeader()` — returns `this.player` when `activeLeaderId === 'hero'`, else the standing (`!c.down`) companion matching `activeLeaderId`; if missing or knocked down, silently normalizes `this.activeLeaderId = 'hero'` and returns `this.player`.
- `isCompanionLeading()` — `this.activeLeaderId !== 'hero'` and a standing companion is resolved.
- `getStandingParty()` — returns `[this.player, ...this.companions().filter(c => !c.down)]` (filtering out dead Hero).

**Lifecycle & Save Rules:**
- **Autosave (`serializeRun` / `resumeRun`):** Save `activeLeaderId` and `partyMode` as optional fields on the existing v3 save object (no version bump needed). On `resumeRun`, restore `partyMode` (`'search'` or `'follow'`), restore `activeLeaderId` only if `'hero'` or a standing companion in `this.allies` (else `'hero'`), and clear `partyAlert` / `_alertMemory`.
- **New run (`initNewPlayer`), `returnToTitle`:** Reset `activeLeaderId = 'hero'`, `partyMode = 'follow'`, clear `partyAlert`, `partyAlertQueue`, `_alertMemory`, `_alertedPois`.
- **Floor descent (`generateLevel` / `companionFloorStart`):** Reset `partyMode = 'follow'` (prevents the squad from immediately scattering into an unseen floor or Boss Arena), clear `partyAlert`, `partyAlertQueue`, `_alertMemory`, `_alertedPois`, and keep `activeLeaderId` if that companion is standing (else `'hero'`).
- **Companion Knockdown (`knockDownCompanion`):** If `c.cid === this.activeLeaderId`, immediately switch `this.activeLeaderId = 'hero'`, clear `c.path`, cancel active alert if referencing `c`, snap Focus camera onto Hero (`focusCamera({ immediate: true })`), log `"${c.name} fell — control returned to your Hero!"`, and emit HUD.
- **Hero Death:** `this.player.hp <= 0` still triggers `handleGameOver()` regardless of who is leading (dismissing any open `partyAlert`).

### 4.2 Role Swapping & Direct Companion Leader Actions (`src/game/partyControl.js`, `src/game/input.js`, `src/game/combat.js`)
- **`setLeader(memberId, { immediate = false } = {})`:**
  - Validates target is `'hero'` or a standing companion (`!c.down`). No-ops if blocked by modal/transition or invalid.
  - Clears `this.player.path` and any companion `.path`, sets `this.activeLeaderId = memberId`, clears any `partyAlert` for `memberId`, focuses camera on the new Leader (`focusCamera({ immediate })`), calls `updateFOV()` + `emitHud()` + `drawMinimap()`, and plays a light UI cue (`sfx.playStep()`).
- **`cycleLeader()` (hotkey `V` or HUD cycle button):**
  - Cycles through `['hero', ...standingCompanions.map(c => c.cid)]` in party order; no-op when no standing companions exist.
- **`setPartyMode(mode)` / `togglePartyMode()` (hotkey `G` or HUD mode button):**
  - Toggles between `'follow'` and `'search'` (only when at least 1 standing companion exists; disabled/hidden in Boss Arena? **My call:** Allowed on regular floors AND Boss/Endless arenas — players may still send companions to engage freely in arenas, while Follow keeps everyone clustered!).
  - Switching to `'follow'` clears any pending `partyAlert` / `partyAlertQueue` and resets roam targets so everyone immediately regroups to the Leader.
- **Direct Movement & Tap-to-Walk for Companion Leader:**
  - `executeTurn(dx, dy)` checks `isCompanionLeading()`:
    - When Hero leads: calls existing `processAction(player.x + dx, player.y + dy)`.
    - When Companion `c` leads: clears `c.path`, calls `processCompanionAction(c, c.x + dx, c.y + dy)`.
  - `input.js` `handleTapMove(clientX, clientY)` paths from `leader = this.getActiveLeader()` (skipping Ranger bow tap-to-shoot when a Companion leads!), bumping adjacent tiles via `executeTurn(dx, dy)` or assigning `leader.path` for A* auto-walk (processed in `core.js` game loop identically to `player.path`!).
  - `waitTurn()` works for both Hero Leader and Companion Leader (clears `leader.path`, logs `"${leader.name} holds ground."` when companion leads, runs `postTurnSystems()`).
- **`processCompanionAction(c, targetX, targetY)` (1-tile turn action):**
  - Bounds & 1-tile Chebyshev check; blocks solid wall (`0`), unrevealed secret wall (`9`), and closed locked door (`6`) unless Hero has `keys > 0` (unlocks using shared key!).
  - **Class-locked wall (`10`):** Logs `"Only your Hero can break through this class seal — switch to Hero (V)."` and returns `false` (no turn spent).
  - **Chasm (`11`):** Triggers floor descent transition for the whole party (same as Hero).
  - **Destructible (`4`):** Breaks crate/barrel using existing destructible reward/trap logic at `(targetX, targetY)`.
  - **Enemy on tile:** Calls `companionAttack(c, enemy)` (plus checks enemy deaths, charges bond gauge, sets `this.lastPlayerTarget = enemy`), runs `postTurnSystems()`, returns `true`.
  - **Closed Chest / Shrine / Captive:** Uses shared Hero gold/bag/relics/rescued-ally logic (`openChestAt` / shrine interaction / captive rescue — refactored cleanly from `combat.js` into reusable helpers so zero code is duplicated!).
    - *Builder-resolved shrine rule (my call):* Shared/modal shrines (`merchant`, `black_market`, `anvil`, `gamble`, `well`) work directly for Companion Leaders using shared gold/bag. `purify` heals & cleanses the **active Leader** (full HP + debuff cleanse on the leading Companion, or HP/MP/debuff cleanse on Hero). Hero-stat altars (`blood`, `curse`, `haste`, `forge`) remain Hero-only — bumping as a Companion logs `"Only your Hero can commune with this altar — switch to Hero (V)."` and returns `false` without spending a turn or consuming the shrine.
  - **Stairs (`this.stairs`):** Respects Boss Arena seal (`guardian` check), offers Route modal if applicable, else descends the whole party to `level + 1`.
  - **Swap with Hero or another Ally on tile:** Cleanly swaps coordinates `(c.x, c.y)` ↔ `(other.x, other.y)` (updating `visualX/Y` lerp naturally) and logs `"${c.name} swaps places with ${other.name}."`.
  - **Step onto floor / pickup / tile effects:** Moves `c` to `(targetX, targetY)`, picks up ground gold/items into shared Hero inventory (`pickupAllAt(targetX, targetY)`), checks **Vault Switch (`12`)**, **Currents (`15`)**, **Shaft Ladder (`13`/`14` -> teleports `c` and re-focuses camera)**, **Ambush/Horde triggers**, and **Hazards** (`spikes` `5`, `lava` `7`, `web` `8` -> calls `damageCompanion` / `applyStatus(c, 'chill', 2)` instead of `damagePlayer`).
  - **Turn advancement:** Calls `postTurnSystems()` (with diagonal debt tracked on `c.diagDebt` using the exact same `+4 / 10` catch-up rule as Hero!).
- **Manual Companion Active Skill (key `1` / Belt slot 1) & Ultimate (key `5` / Belt slot Ult):**
  - `useActiveLeaderSkill()` (called by key `1` and Belt slot 1):
    - Hero leads -> existing `this.useSkill()`.
    - Companion `c` leads -> checks `c.level >= SKILL_UNLOCK_LEVEL` (3) and `c.skillCd === 0`; invokes `useCompanionSkill(c, { manual: true })`.
    - When `manual === true`, utility skills drop AI-only hesitation thresholds:
      - `companionIntercept(c, { manual })`: taunts all aware enemies within `3 + extraRadius` of `c` (no requirement that a foe be adjacent to `this.player`).
      - `companionMendingDust(c, { manual })`: heals the most injured standing party member below 100% HP (preferring Hero if injured and `canPlayerHeal()`, else `c` or lowest-HP companion).
      - `companionShadowSwap(c, { manual })`: swaps places with Hero within 6 tiles with clear LOS (no `< 40% HP` or `>= 2 foes` gate) and taunts foes adjacent to Hero's old spot.
      - `companionFlare(c, { manual })`: casts flare around `c` even if nearby tiles are already explored (re-illuminates, reveals secret walls, applies gear statuses & MP bonus).
      - `companionBloom(c, { manual })`: splits minis whenever `sporelingRoom() > 0` (no enemy-within-2 gate).
      - `companionPounce`, `companionCinderBreath`, `companionPeck`, `companionDevour`: cast on valid target / common bag item; if no target exists, log a clear hint (e.g., `"No enemy in range for Pounce."`) and return `false` without spending a turn or cooldown!
    - On `used === true`: sets `c.skillCd = sk.cooldown`, triggers belt pulse, and advances 1 turn via `postTurnSystems()`.
  - `useActiveLeaderUltimate()` (called by key `5` and Belt Ult slot):
    - Hero leads -> existing `this.useUltimate()`.
    - Companion `c` leads -> calls `fireCompanionUltimate(c)` (requires `c.level >= 6` and `c.gauge >= 100`; logs clear status if locked/charging).
    - *Builder-resolved Hero-anchored ultimates (my call):* When Seraph Moth leads, `ultSanctuary` centers the Sanctuary zone on `(c.x, c.y)` (instead of an off-screen Hero). When Bulwark Golem leads, `ultTitanWall` shields **both** Hero (`this.player.titanWall`) and Golem (`c.titanWall`, checked in `damageCompanion()` to block damage with `'IMMUNE'`).
  - **Potions (`usePotion(type)`) & Field Supplies (`B` Bomb, `T` Teleport Scroll, `R` Revive Token):**
    - `type === 'hp'`: heals `leader = this.getActiveLeader()` (`this.player` with existing `canPlayerHeal()` check if Hero leads, or `c.hp = Math.min(c.maxHp, c.hp + heal)` if Companion `c` leads!), consuming 1 shared Health Potion and failing `no_potion` bounty as before.
    - `type === 'mp'`: always restores Hero MP (since companions do not have MP).
    - *Builder-resolved field supplies (my call):* When a Companion leads, **Alchemist Bomb (`B`)** blasts around `leader` (`c.x, c.y`) using `getPlayerAttack()`, **Teleport Scroll (`T`)** blinks `leader` to a safe tile (pulling standing party members near `leader` only when `partyMode === 'follow'`, so Search roamers keep exploring!) and snaps Focus camera onto `leader`, and **Revive Token (`R`)** places the revived companion adjacent to `leader`.
  - **Hero-only keys (`4`, `6`, `F` Ranger shoot):** No-op with no turn spent when a Companion leads (belt hides slots 2 & 3 so the player never expects them).

### 4.3 Follow Leader vs. Search Dungeon AI (`src/game/partyControl.js`, `src/game/companions.js`, `src/game/combat.js`)
During `postTurnSystems()` -> `updateAllies()`:
- **Skip the active Leader** (they just took their player-controlled turn!).
  - Note: When a Companion `c` is Leader, `c`'s per-turn status tick, `skillCd--`, `tickCompanionKit(c)`, `wyrmTurns`, and gear regen still tick **once per turn** in `postTurnSystems()` (inside `tickActiveCompanionLeader(c)`), never double-ticked!
  - Conversely, when a Companion leads, the off-lead **Hero** runs `heroAiTurn()` inside `updateAllies()` (status tick already ran on `this.player` at the top of `postTurnSystems()`).
- **Mode `'follow'` (Follow Leader — works reliably in dark dungeons):**
  - Target anchor is `leader = this.getActiveLeader()`.
  - Non-leader companions:
    - Existing personality-aware combat within `huntRange(c)` of `leader` (using `leader` instead of hard-coded `this.player`!).
    - Follow pathing (`followTarget(actor, leader)`): runs A* toward `leader` ignoring fog/darkness (`fog` never blocks ally pathing!).
    - **Dark-dungeon & corridor catch-up leash:** If `cheb(actor, leader) > 12` (e.g., stuck behind a pinched door, shaft ladder, or sprint in darkness), teleport `actor` onto the nearest free tile adjacent to `leader` (`catchUpToLeader(actor, leader)`) so followers never get abandoned in dark dungeons!
  - Non-leader Hero (`heroAiTurn` in `'follow'`):
    - Attacks an adjacent aware enemy (melee, or Ranger bow against an aware enemy within range 4 with clear LOS).
    - Otherwise steps toward `leader` via A* (with the same `> 12` tile catch-up leash!). Never triggers traps intentionally, never spends potions/consumables/ultimates.
- **Mode `'search'` (Free Roam / Search the Dungeon):**
  - Both off-lead companions AND off-lead Hero run `stepPartyRoamer(actor, { isHero })`:
    1. **Immediate combat:** If adjacent to any living enemy (waking unaware enemies within 3 tiles on LOS!), attack it (`companionAttack` or Hero basic attack / Ranger bow; companions may also fire their Lv 3 active skill if ready and not sulking; off-lead Hero only uses basic attack / Ranger bow to conserve MP/cooldowns for player control!).
    2. **Engage nearby enemy:** If a living enemy is within 6 tiles (visible in `fog === 2` or clear LOS), step toward it via A* to battle!
    3. **Explore frontier:** Maintain `actor.roamTarget = { x, y }`. Pick a reachable tile that is still `fog === 0` (or adjacent to `fog === 0`), preferring tiles NOT already claimed as another roamer's `roamTarget` within 6 tiles (so a 5-companion party naturally fans out across different corridors/rooms!).
    4. **Step safely (roamer tile & loot bounds — my call):** Path with A* avoiding walls (`0`), locked doors (`6`), class walls (`10`), chasms (`11`), shaft ladders (`13`, `14` — preventing AI roamers from trapping themselves in disconnected 7×7 shaft rooms), and currents (`15`), while strongly penalizing visible spikes/lava (`5`, `7`) unless unavoidable. Off-lead roamers do **not** auto-trigger vault switches or auto-loot ground gear/relics/keys (Chompers' existing `companionFetchGold` still works); if an unavoidable step lands on a hazard (`5`, `7`, `8`) or ambush/horde trigger, apply the effect AND emit a **`hazard` Incident Alert**!
    5. **POI Discovery:** After moving, scan within 2 tiles (clear LOS) for `stairs`, unopened `chest`, unused `shrine`, or unrescued `captive` not yet in `_alertedPois` -> add to `_alertedPois` and emit a **`poi` Incident Alert**!
    6. **Floor-cleared fallback:** When zero reachable unexplored tiles and zero nearby enemies remain, smoothly regroup back toward `getActiveLeader()`.

### 4.4 Enemy Awareness, Targeting & Multi-Source FOV / Lighting (`src/game/combat.js`, `src/game/render.js`)
- **`updateEnemyAwareness(enemy)`:**
  - **In `'follow'` mode:** Checks ONLY `leader = getActiveLeader()` (respecting `enemy.search && this.playerInSmoke()` when Hero leads) — preserving classic Rogue/Ranger Sneak Attacks (`3×`/`4.5×`) and `Smoke Bomb` stealth so leashed followers never wake sleeping enemies!
  - **In `'search'` mode:** Checks every standing party member `m` in `getStandingParty()` (skipping `this.player` when `this.playerInSmoke()`). If `Math.hypot(m.x - enemy.x, m.y - enemy.y) <= detectRadius` AND `this.hasClearLine(enemy.x, enemy.y, m.x, m.y)`: sets `enemy.aware = true`, deletes `enemy.search`, logs `"${enemy.name} notices ${m === this.player ? 'you' : m.name}!"`.
- **`runEnemyAction(enemy)`:**
  - Selects `target = this.pickEnemyTarget(enemy)`:
    1. `tauntTarget(enemy)` if active.
    2. Else nearest standing party member in `getStandingParty()` (with `inView || arenaActive || dist <= 16` aggro check measured against `target`, NOT only `this.player`!).
  - Melee, ranged projectiles, trappers, and boss/enemy telegraphs target `target`:
    - If `target === this.player`: uses existing Hero hit/avoid/bodyguard/thorns/damagePlayer pipeline (and records a Search-mode Incident Alert if `activeLeaderId !== 'hero'`).
    - If `target` is a companion: resolves melee via `enemyHitsCompanion(enemy, target)`, ranged projectiles via a companion projectile callback calling `damageCompanion`, and telegraphs in `postTurnSystems()` hit BOTH `this.player` AND every standing companion in the blast zone!
- **Shared Party FOV (`updateFOV` in `src/game/combat.js`):**
  - Demotes all `fog === 2` tiles to `1`.
  - Casts full `getFovRadius()` raycast from `leader = getActiveLeader()`.
  - Casts secondary raycast (radius `Math.max(3, Math.min(5, getFovRadius()))`) from every other standing party member when `partyMode === 'search'` OR `cheb(member, leader) > 2`, plus from `this.partyAlert` coordinates if an alert is active!
  - Result: Roamers uncover the dungeon & minimap in real time, enemies near them are visible, and jumping camera to an incident ALWAYS shows visible `fog === 2` tiles!
- **Multi-Source Lighting (`renderLightingOverlay` in `src/game/render.js`):**
  - Draws primary radial light (`getFovRadius() * tileSize`) centered on `leader` (`leader.visualX`, `leader.visualY`).
  - Draws secondary soft radial lights (`Math.max(3, Math.min(5, getFovRadius())) * tileSize`) around every other standing party member separated by `> 2` tiles from `leader` (and around `partyAlert` if open), keeping dark floors moody near empty corridors while ensuring separated roamers and incident cameras are crystal clear!
- **Canvas Leader Visual Ring (`render.js`):**
  - Renders a subtle glowing **cyan/gold Leader ring** beneath `getActiveLeader()` (whether Hero or Companion!) so you can tell at a single glance who you are currently piloting on the map!

### 4.5 Smart Incident Alert System — Option 1 (`src/game/partyControl.js`, `src/components/Hud.jsx`, `src/styles/hud.css`)
- **Pure priority & throttling logic** (unit-tested in `tests/partyControl.test.mjs`):
  - Only queues alerts when `this.partyMode === 'search'`, `memberId !== this.activeLeaderId`, and no game-over/transition is active.
  - Severity ranks:
    - Hero `critical` (≤ 35% HP): `110`
    - Companion `critical` (≤ 35% HP): `100`
    - Hero `attacked` (first hit of encounter): `90`
    - Hero `hazard` (trap/lava/web/ambush/telegraph): `85`
    - Companion `attacked` (first hit of encounter): `80`
    - Companion `hazard`: `75`
    - `poi` discovery (stairs > captive > shrine > chest): `40–45`
  - **Anti-spam rules (Option 1):**
    - `inCombat` flag per member: set `true` on first `attacked` alert; clears back to `false` after 2 consecutive calm turns with no living enemy within 5 tiles. Subsequent hits during the same fight do NOT re-alert unless `hp / maxHp <= 0.35 && !critAlerted` (which sets `critAlerted = true`, resetting once healed above 50% HP).
    - `lastHazardTurn`: suppresses duplicate hazard alerts for the same member within 2 turns (unless critical HP triggers).
    - `_alertedPois`: records a POI coordinate (`kind:x,y`) **only when that POI alert is actually surfaced** (or deduplicated in the queue), so a lower-priority queued POI dropped during dismissal is never permanently suppressed.
    - Deduplicates multiple triggers for the same member in a single turn (keeps highest severity).
- **Camera Jump & Dialogue Flow:**
  - At end of `postTurnSystems()`, if `!this.partyAlert && this.partyAlertQueue.length > 0 && !this.ui.isBlocking()`:
    - Sort queue by priority desc, pop top alert -> `this.partyAlert`.
    - Clear active leader's auto-walk `.path`.
    - Save `this._preAlertCamera = { focused: this.cameraFocused, camX: this.camX, camY: this.camY }`.
    - Focus camera immediately onto the alert tile: set `cameraFocused = false` and center `freeCamX/freeCamY` on `(alert.x + 0.5 - viewWidth/2, alert.y + 0.5 - viewHeight/2)` (clamped cleanly via `clampFreeCamera`), snapping immediately!
    - Emit HUD (`hud.partyAlert`).
  - **User choices on Incident Dialogue (`PartyAlertBanner` in `Hud.jsx`):**
    1. **`Switch to [Name]`** (`[data-alert-switch]`): calls `engine.acceptPartyAlert()` -> `setLeader(alert.memberId, { immediate: true })` + `focusCamera({ immediate: true })` + clears `partyAlert` and any remaining alerts for that member!
    2. **`Keep leading`** (`[data-alert-dismiss]`): calls `engine.dismissPartyAlert()` -> clears `partyAlert`; filters `partyAlertQueue` to retain all remaining **danger alerts** (`critical`, `attacked`, `hazard`, priority ≥ 75) while dropping unshown `poi` alerts (leaving their coordinates unrecorded in `_alertedPois`). If a queued danger alert remains, immediately surfaces the highest-priority one; otherwise restores `_preAlertCamera` (re-locking `focusCamera({ immediate: true })` onto current Leader if previously focused!).
    3. **`Follow me`** (`[data-alert-follow]`): calls `engine.recallPartyFromAlert()` -> sets `partyMode = 'follow'`, clears `partyAlert` + `partyAlertQueue`, restores `_preAlertCamera` onto current Leader!
  - **Input & Timer behavior while `partyAlert` is open (my call):**
    - `canAct()` returns `false` (blocks movement, skills, potions, consumables, tap-to-walk) and `runStats.activeMs` pauses while `this.partyAlert` is open (matching decision modals so reading an incident never penalizes speedruns).
    - **Zoom & Free-Pan remain active** (`+`/`-`/`0`/wheel/pinch/drag) so players can inspect the room around the incident.
    - **`Enter`** calls `acceptPartyAlert()`; **`Esc`** is intercepted **first** in `handleEscape()` (before Pause!) and calls `dismissPartyAlert()`; **`G` / `[data-party-mode]`** calls `recallPartyFromAlert()`; **`V` / `[data-leader-cycle]`** or clicking a party member clears `partyAlert` and switches Leader directly; **`Z` / `[data-camera-focus]`** dismisses `partyAlert` and re-focuses the current Leader; **`P` / `I`** (Pause / Character Drawer) remain accessible cleanly above the banner.

### 4.6 HUD, Party Controls & Responsive Layout (`src/components/Hud.jsx`, `src/styles/hud.css`, `src/game/guideData.js`, `src/pages/Settings.jsx`)
- **`.party-controls` Cluster (only rendered when `party.length > 0`):**
  - Anchored directly below `.zoom-controls` (`top` offset on desktop & portrait; compact row tucked below `.zoom-controls` at `y = 112..156px` on short landscape `800×360` / `667×375`, clear of `.vitals`, `.stage__minimap`, `.pack-strip`, and `.belt`).
  - Contains 2 crisp buttons (`>= 44×44 px` under `.hud--touch`):
    1. **Cycle Leader (`[data-leader-cycle]`):** Shows active Leader icon + swap glyph (`title="Switch active leader (V)"`), cycles Hero ↔ standing companions even when Health Hub is collapsed!
    2. **Follow / Search (`[data-party-mode]`):** Shows `Follow` (Footprints/Users icon) or active amber/cyan `Search` (Compass/Search icon) with `aria-pressed={partyMode === 'search'}` (`title="Toggle Follow Leader / Search Dungeon (G)"`).
- **Expanded Health Hub (`Vitals`) Role-Swap Integration:**
  - When a Companion leads:
    - The Hero HP/MP header stays visible (with a subtle `"Hero"` / `"Tap V to lead"` indicator or small crown when Hero leads — keeping `[data-vitals-toggle]` collapse/expand untouched, and adding a small compact **`Lead`** pill button on the Hero header ONLY when a Companion is currently leading, so clicking Hero returns control without breaking collapse!).
    - Each standing `PartyRow` / `PartyChip` gets a subtle **Leader highlight ring** (`--leader`) when leading. On `PartyRow` (desktop & 1–2 companions on mobile), clicking the companion's header/name button (separate from `.party__ult`) swaps Leader directly to that companion. On compact `PartyChip` (mobile 3–5 companions, single `44×44 px` tap target — *my call*): when `manualCompanionUlt` is enabled and `c.ultReady` is glowing gold, tapping the chip preserves existing behavior and fires its ultimate (keeping `tests/companionHud.mjs` green); tapping any non-ready standing chip swaps Leader straight to that companion, and the dedicated `[data-leader-cycle]` button under `.zoom-controls` always cycles Leader regardless of gauge state.
- **Adaptive Skill Belt (`Belt`):**
  - Hero leading: unchanged (Passive + 3 Actives + Ult + HP/MP Potions).
  - Companion `c` leading (`data-belt-leader={c.cid}`):
    - Companion Passive tile (`P`, tooltip shows passive name & desc)
    - Companion Active Skill button (`1`, shows cooldown ring or `Lv 3` lock, fires `useActiveLeaderSkill()`)
    - Companion Ultimate button (`5`, shows bond gauge `%` / ready glow or `Lv 6` lock, fires `useActiveLeaderUltimate()`)
    - Shared HP Potion (`2`, heals active Companion Leader) + MP Potion (`3`, restores Hero MP)
    - Quick **Hero** return button (`V`, switches back to Hero in 1 tap on touch!)
- **Incident Dialogue Card (`.party-alert`):**
  - Positioned cleanly centered above `.belt` on desktop and upper-center (below topbar, clear of D-pad/belt/zoom) on mobile portrait & short landscape; `role="alertdialog" aria-modal="false"`, dark elevated card with color-coded left accent border (`red` critical/attacked, `amber` hazard, `cyan` POI), member icon + name + HP fraction + event message, and 3 `>= 44 px` touch buttons (`Switch to [Name]`, `Keep leading`, `Follow`).
- **Controls Documentation:** Update `GUIDE_CONTROLS` (`pc` & `android`) in `src/game/guideData.js` and `CONTROLS` in `src/pages/Settings.jsx` with `V` (Switch Leader) and `G` (Follow / Search).

---

## 5. What's Left to the Builder
- Exact CSS spacing/icon selection (`lucide-react` icons such as `Users`, `Compass`, `ArrowLeftRight`, `Crown`) within the viewport clearance budgets.
- Internal helper decomposition inside `src/game/partyControl.js` (keeping pure decision functions like `pickRoamTarget`, `evaluatePartyIncident`, `prioritizeAlerts`, `nextLeaderId` decoupled from DOM/canvas for fast Node unit testing).
- Extracting shared chest/shrine/captive interaction helpers out of `combat.js` so `processAction` and `processCompanionAction` share one single source of truth.
- Updating `tests/hudAndZoom.mjs` / adding `tests/partyControl.test.mjs` and `tests/partyControlE2E.mjs` covering every viewport (`1280×800`, `360×740`, `800×360`, `667×375`) and every Review Focus scenario.
