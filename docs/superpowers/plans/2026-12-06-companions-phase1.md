# Companions & Shops - Phase 1 (Vertical Slice) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Playable slice of the companion system: Spirit Wolf (rebuilt) and Ember Drake with stats, AI, levels, knockdown/revive, food/loyalty, Bond Gauge ultimates, 5+5 gear each, Hub Menagerie with party slots, Warrior Class Arsenal, and Merchant Beastmaster/Armory shelves.

**Architecture:** Content is data (`companionData.js`, `companionGearData.js`, `arsenalData.js`) with pure helper functions unit-tested under `node --test`. Behaviour lives in a new engine mixin `src/game/companions.js` (same pattern as `combatMethods`), hooked into the existing `allies[]` array with `type: 'companion'`. UI in React pages/components through `src/bridge/store.js`. Browser behaviour verified with Playwright scripts against the dev server (`window.game`).

**Tech Stack:** React 18 + Vite 6, plain JS engine mixins, `node:test`, `playwright-core` with system Chrome.

**Spec:** `docs/superpowers/specs/2026-12-06-companions-shops-arsenal-design.md` (phase 1 of section 13, approach A).

## Global Constraints

- Branch `feat/companions-shops`. Commit after every task; end commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- No real-money power. Companions never die permanently and never leave the party.
- Companions do not join Archon Trials (they ignore Hub power, like hub ranks). They join normal, Daily, Boss Rush and Endless runs.
- Reduce Motion (`this.calmMotion()`) skips the ultimate camera shake and banner animation.
- Old saves must load: meta defaults fill new keys via `migrateMeta`'s `Object.assign(metaDefaults(), raw)`; a run save holding the old `type: 'pet'` Spirit Wolf converts to a companion wolf.
- Tier costs reuse `TIER_COSTS` from `skillData.js` (`[0, 0, 20, 35, 55, 90]`).
- Use the Write/Edit tools (not Bash heredocs) for files with regex or escapes.
- Test servers: `npx vite --port 5173` (dev, exposes `window.game`). Kill vite when done.
- Playwright scripts follow `tests/hub.mjs`: `chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })`, a `check(name, ok, detail)` helper, exit code 1 when any check fails.

## Review Focus

1. **A run saved mid-floor with companions, then resumed** - companion level, HP, affection, gauge, down state and gear survive. Test in Task 4.
2. **An old run save containing the 2.3.0 Spirit Wolf pet** - it loads as a companion wolf, no crash, no duplicate wolf. Test in Task 4.
3. **All party companions knocked down while enemies remain** - enemies keep attacking the player, the game does not stall or throw. Test in Task 5.
4. **Leaving and reopening the Merchant Camp** - the Beastmaster/Armory offer does not reroll. Test in Task 7.
5. **Buying gear for a companion not in the current party, or with a full bag for arsenal items** - refused with a message, gold not taken. Test in Task 7.

---

### Task 1: Companion data and pure rules

**Files:**
- Create: `src/game/companionData.js`
- Test: `tests/companionData.test.mjs`

**Interfaces:**
- Produces:
  - `COMPANION_DB: { wolf, drake }`, each `{ id, name, evolvedName, icon, evolvedIcon, color, role, base: { hp, atk, def, spd, crit }, favouriteFood, unlockCost, passive: { id, name, desc, value, t4Value }, skill: { id, name, desc, cooldown }, ultimate: { id, name, desc, t5Desc }, barks: { boss, lowHp, legendary, down, revived, fed } }`
  - `FOOD_DB: { venison, charred_boar, trail_ration }`, each `{ id, name, icon, price }`
  - constants `COMPANION_LEVEL_CAP = 10`, `SKILL_UNLOCK_LEVEL = 3`, `ULT_UNLOCK_LEVEL = 6`, `GAUGE_MAX = 100`, `PARTY_SLOT_COSTS = [0, 0, 150, 300, 500, 800]` (index = slot number), `AFFECTION_START = 60`, `AFFECTION_DECAY = 5`, `FOOD_AFFECTION = 15`, `FAVOURITE_AFFECTION = 30`
  - `companionXpToNext(level: number): number` = `30 * level`
  - `companionStats(id, { level, tier, gearStats, loyalty }): { maxHp, atk, def, spd, crit }`
  - `loyaltyState(affection: number): 'devoted' | 'content' | 'sulking'`
  - `companionActions(spd: number, turnNo: number): 0 | 1 | 2`
  - `reviveCost(level: number): number` = `40 + 20 * level`
  - `bondHearts(bondXp: number): 1..5` with thresholds `[0, 20, 60, 120, 200]`
  - `isEvolved(tier) = tier >= 3`

Values (spec section 6): wolf base `{ hp: 60, atk: 8, def: 3, spd: 120, crit: 10 }`, food `venison`, unlockCost 0, passive Pack Instinct value 15 / t4Value 25 (% dmg on the player's last target), skill Pounce cooldown 6, ultimate Alpha Howl. Drake base `{ hp: 55, atk: 9, def: 2, spd: 100, crit: 8 }`, food `charred_boar`, unlockCost 120, passive Hoard value 10 / t4Value 20 (% gold), skill Cinder Breath cooldown 5, ultimate Wyrmfire. Evolved names: Dire Wolf, Drake (hatchling below Tier III is "Ember Hatchling", icon 🦎; evolved icon 🐉). Food prices: venison 15, charred_boar 15, trail_ration 10.

`companionStats` formula: `hp = base.hp * (1 + 0.10*(level-1)) * (1 + 0.08*(tier-1)) + gearStats.hp`; `atk` same with `0.08` per level; `def` with `0.05` per level; `spd` and `crit` = base + gear; then multiply hp/atk/def by `1.10` when `loyalty === 'devoted'`. Round hp/atk/def to integers.

`companionActions`: `Math.floor(turnNo*spd/100) - Math.floor((turnNo-1)*spd/100)` (150 SPD alternates 1/2; 70 SPD sometimes 0).

- [ ] **Step 1: Write the failing tests** in `tests/companionData.test.mjs`:
  - `wolf and drake carry the spec stats`: `assert.deepEqual(COMPANION_DB.wolf.base, { hp: 60, atk: 8, def: 3, spd: 120, crit: 10 })` and the drake equivalent; favourite foods exist in `FOOD_DB`.
  - `stats scale with level, tier, gear and loyalty`: `companionStats('wolf', { level: 1, tier: 1, gearStats: {}, loyalty: 'content' })` equals base; level 5 tier 3 hp `= Math.round(60*1.4*1.16) = 97`; devoted multiplies by 1.10; `gearStats: { atk: 4 }` adds 4 to atk after scaling.
  - `loyalty thresholds`: 80 → devoted, 79 → content, 40 → content, 39 → sulking.
  - `speed gives 0, 1 or 2 actions`: SPD 150 over turns 1..4 sums to 6; SPD 100 always 1; SPD 70 over 10 turns sums to 7.
  - `xp, revive and bond curves`: `companionXpToNext(3) === 90`, `reviveCost(5) === 140`, `bondHearts(0) === 1`, `bondHearts(120) === 4`, `bondHearts(999) === 5`.
- [ ] **Step 2: Run** `node --test tests/companionData.test.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `src/game/companionData.js` with the exports above. Barks: one short line per event per companion, in the game's voice (e.g. wolf boss: "The wolf's hackles rise."). Descriptions mirror spec section 6.
- [ ] **Step 4: Run** `node --test tests/companionData.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(companions): companion data and pure rules`.

### Task 2: Companion gear and Warrior arsenal data

**Files:**
- Create: `src/game/companionGearData.js`, `src/game/arsenalData.js`
- Test: `tests/gearData.test.mjs`

**Interfaces:**
- Produces:
  - `COMPANION_GEAR: { [itemId]: { id, companion: 'wolf'|'drake', slot: 'weapon'|'armor', name, icon, unlockCost, tiers: [t1..t5] } }` where each tier is `{ stats: { hp?, atk?, def?, crit? }, effects: Effect[], text }`
  - `Effect` kinds (the only ones phase 1 implements): `{ kind: 'onHitStatus', status: 'burn'|'chill'|'poison'|'stun'|'bleed'|'cursed', chance, turns }`, `{ kind: 'bonusVsStatus', status, pct }`, `{ kind: 'execute', belowPct }`, `{ kind: 'thorns', pct }`, `{ kind: 'dodge', chance }`, `{ kind: 'regen', hp, nearPlayer?: boolean }`, `{ kind: 'guardPlayer', pct }` (player takes pct less damage while adjacent), `{ kind: 'goldOnHit', amount }`, `{ kind: 'skillMod', dmgPct?, addStatus?: { type, turns } }`, `{ kind: 'ultMod', dmgPct?, extraTurns?, addStatus?, healPlayerPct? }`
  - `gearFor(companionId): item[]`, `gearTier(item, tier): tierObject`, `beastmasterPrice(tier) = 60 + 30*tier`
  - `ARSENAL_DB: { [itemId]: { id, cls: 'warrior', slot: 'weapon'|'shield', name, icon, unlockCost, tiers: [t1..t5] } }` with arsenal tier `{ statBonus, enchant?: 'fire'|'frost'|'poison', skillMod?: { skill, addStatus }, onKill?: { kind: 'explode', pct }, uniqueEffect?: 'thorns', text }`
  - `arsenalFor(cls): item[]`, `armoryPrice(tier) = 80 + 40*tier`

Content: the 10 wolf and 10 drake items named in spec section 9 table, 5 weapons + 5 armors each. Frostfang Bite and Pack Leader Harness use the spec's worked ladders exactly (Frostfang: atk 4/5/6/6/6, chill chance 15/25/25/25/25 %, III adds `bonusVsStatus chill 10`, IV `skillMod addStatus stun 1`, V `ultMod addStatus chill 2`; Harness: def 3/4/5/5/5, hp 20/30/30/30/30, II adds `guardPlayer 10`, III `regen 2 nearPlayer`, IV `skillMod` (Pounce shield → express as `guardPlayer` +10 for the skill turn is out of scope; use `skillMod dmgPct 15`), V `ultMod healPlayerPct 15`). All other items follow the spec tier pattern (I theme effect, II stronger, III second effect, IV `skillMod`, V `ultMod`), stats rising 25% per tier from tier I, expressed only with the Effect kinds above (map themes: fear → stun, phase → dodge, self-revive/stealth → dodge or regen). Unlock costs 40-80 Souls (weapons 60-80, armors 40-60).

Warrior arsenal (spec section 8): Cinderjaw Greataxe, Oathbreaker Sword, Quake Maul (weapons), Bastion Tower Shield, Spiked Buckler (shields). Cinderjaw uses the spec ladder: atk 12/18/18/18/18, III `enchant: 'fire'`, IV `skillMod: { skill: 'shield_slam', addStatus: { type: 'burn', turns: 3 } }`, V `onKill: { kind: 'explode', pct: 50 }`. Unlock costs 100-150 Souls. `statBonus` uses the same keys `generateProceduralItem` writes for weapons/shields (read `items.js:420-440`).

Add `'bleed'` to the DoT branch of `processStatuses` (`combat.js:103`), damage like poison, colour `#dc2626`.

- [ ] **Step 1: Write the failing tests** in `tests/gearData.test.mjs`:
  - `each companion has 5 weapons and 5 armors with 5 tiers`: for wolf and drake, `gearFor(id).filter(i => i.slot === 'weapon').length === 5` and armors 5; every item `tiers.length === 5`, every tier has `text`.
  - `effects use only known kinds`: every effect `kind` is in the list above.
  - `tier IV has a skillMod and tier V an ultMod`: for every item.
  - `Frostfang Bite matches the spec ladder`: tier 1 atk 4 and chill chance 0.15; tier 4 has `skillMod` with `addStatus.type === 'stun'`.
  - `warrior arsenal has 3 weapons and 2 shields`: `arsenalFor('warrior')`; Cinderjaw tier 3 `enchant === 'fire'`, tier 5 `onKill.kind === 'explode'`.
  - `prices`: `beastmasterPrice(3) === 150`, `armoryPrice(2) === 160`.
- [ ] **Step 2: Run** `node --test tests/gearData.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** both data modules and the `bleed` status.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs`. Expected: all PASS.
- [ ] **Step 5: Commit** `feat(companions): wolf/drake gear and warrior arsenal data`.

### Task 3: Menagerie meta state and Hub purchases

**Files:**
- Modify: `src/game/meta.js` (`metaDefaults`, new methods after `upgradeSkill`)
- Test: `tests/menagerie.mjs` (Playwright, engine level)

**Interfaces:**
- Consumes: Task 1 and 2 data.
- Produces (engine methods, each returns `boolean`, calls `saveMeta()` and `sfx.playLevelUp()` on success, `sfx.playHurt()` on failure, like `buySkill`):
  - meta keys: `companions: { wolf: { unlocked: true, tier: 1, bondXp: 0 } }`, `partySlots: 1`, `party: ['wolf']`, `companionGear: {}` (itemId → tier), `arsenal: {}` (itemId → tier), plus setting `manualCompanionUlt: false` in settings defaults (`meta.js:124`).
  - `companionState(id): { unlocked, tier, bondXp }` (missing → `{ unlocked: id === 'wolf', tier: id === 'wolf' ? 1 : 0, bondXp: 0 }`)
  - `unlockCompanion(id)`, `upgradeCompanion(id)` (tier+1 up to 5, cost `TIER_COSTS[tier+1]`)
  - `buyPartySlot()` (next slot up to 5, cost `PARTY_SLOT_COSTS[slot]`)
  - `setParty(ids: string[])` (keeps only unlocked ids, max `partySlots`, no duplicates; always returns true)
  - `unlockGear(itemId)`, `upgradeGear(itemId)`; `unlockArsenal(itemId)`, `upgradeArsenal(itemId)` (unlock = tier 1 for `unlockCost`, then `TIER_COSTS`)

- [ ] **Step 1: Write the failing test** `tests/menagerie.mjs` checks:
  - fresh meta: wolf unlocked tier 1, drake locked, `partySlots === 1`, `party` is `['wolf']`.
  - with 0 souls `unlockCompanion('drake')` is false and souls unchanged; with 500 souls it is true and souls drop by 120.
  - `upgradeCompanion('wolf')` tier 1→2 costs 20; at tier 5 returns false.
  - `buyPartySlot()` costs 150 and sets `partySlots` 2; `setParty(['wolf','drake','drake','ghost'])` stores `['wolf','drake']`.
  - `unlockGear` then `upgradeGear` on `frostfang_bite`; `unlockArsenal('cinderjaw_greataxe')`.
  - an old meta object without the new keys (`delete meta.companions` etc. then `migrateMeta` via reload: set localStorage `archonDescent_meta` to a JSON without the keys and call `g.meta = g.loadMeta()`) yields the defaults.
- [ ] **Step 2: Run** `node tests/menagerie.mjs` with the dev server up. Expected: FAIL.
- [ ] **Step 3: Implement** the defaults and methods.
- [ ] **Step 4: Run** `node tests/menagerie.mjs`, `node tests/hub.mjs`, `node tests/saves.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(hub): menagerie, party slots, gear and arsenal purchases`.

### Task 4: Companions join the run, persist across floors and saves

**Files:**
- Create: `src/game/companions.js` (export `companionMethods`), register it in `src/game/core.js` next to `combatMethods`
- Modify: `src/game/run.js` (`launchRun` or the end of `initNewPlayer` path: spawn party; `resumeRun`: old-pet migration), `src/game/generation.js:57` and `:127` (keep and reposition `type === 'companion'` too), `src/game/items.js` (remove the Spirit Wolf `pet` stock item and its `buyShopItem` branch)
- Test: `tests/companions.mjs` (Playwright)

**Interfaces:**
- Produces:
  - `companionsAllowed(): boolean` = `!this.trialMode`
  - `companions(): ally[]` = `this.allies.filter(a => a.type === 'companion')`
  - `makeCompanion(id, level = 1): ally` with fields `{ type: 'companion', cid, name, icon, color, x, y, visualX, visualY, level, xp, hp, maxHp, atk, def, spd, crit, affection: AFFECTION_START, gauge: 0, down: false, skillCd: 0, statuses: [], gear: { weapon: null, armor: null }, barked: {}, hitFlash: 0, knockX: 0, knockY: 0 }`; `gear` slots hold `{ id, tier }`.
  - `refreshCompanionStats(c)` (recomputes from `companionStats` with tier from meta, gear stats from `gearTier`, loyalty from affection; keeps HP ratio)
  - `spawnParty()` (places each `meta.party` companion on a free tile next to the player)
  - `companionFloorStart()` (repositions, `affection -= AFFECTION_DECAY` floored at 0, resets `barked`)
  - `migrateLegacyPet()` (in `resumeRun`: an ally with `type === 'pet'` becomes `makeCompanion('wolf', clamp(floor(player.lvl/2),1,10))` at its tile, unless a wolf companion already exists, in which case the pet is dropped)

- [ ] **Step 1: Write the failing test** `tests/companions.mjs` section "Task 4":
  - start a warrior run with `meta.party = ['wolf','drake']`, `partySlots = 2`, drake unlocked: `g.companions().length === 2`, each adjacent to the player, wolf `maxHp === 60`.
  - `g.trialMode = true` start path via `g.startTrial(TRIALS_DB[0].id)`: zero companions.
  - after `g.level++; g.generateLevel()` both companions exist next to the player and affection dropped by 5.
  - set wolf `hp = 30, level = 4, affection = 70, gauge = 40, down = false`, `g.saveAutosave()`, `g.resumeRun()`: same values come back.
  - **Review Focus 2:** craft an autosave whose `allies` holds `{ type: 'pet', name: 'Spirit Wolf', icon: '🐺', x, y, atk: 6 }`; load it: exactly one wolf companion, no `pet` allies, no page errors.
  - merchant stock no longer contains id `pet`.
- [ ] **Step 2: Run** `node tests/companions.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the mixin methods and hooks above.
- [ ] **Step 4: Run** `node tests/companions.mjs`, `node tests/saves.mjs`, `node tests/critical.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(companions): party joins runs, survives floors and saves`.

### Task 5: Companion combat - AI, stats, knockdown, levels, skills, passives, gear effects

**Files:**
- Modify: `src/game/companions.js`, `src/game/combat.js` (`updateAllies` delegates `type === 'companion'` to `companionTurn`; `runEnemyAction` melee branch at `combat.js:719`; `combatRound` records `this.lastPlayerTarget = enemy`; `grantXp` callers on kill also call `grantCompanionXp`), `src/game/items.js` (`dropGoldAt`: Hoard multiplier)
- Test: `tests/companions.mjs` section "Task 5"

**Interfaces:**
- Consumes: Task 4 methods; Effect kinds from Task 2.
- Produces:
  - `companionTurn(c)` - per turn: if `down`, follow the player only; else run `companionActions(c.spd, player.turnNo)` actions. Each action: sulking → 25% skip; if `hp < 30% maxHp` and an enemy is adjacent, step away toward the player; else use skill if `level >= SKILL_UNLOCK_LEVEL`, `skillCd === 0`, loyalty not sulking and a target is valid; else attack an adjacent enemy (prefer `this.lastPlayerTarget`); else path toward the nearest aware enemy within 6 tiles in view, else follow the player (existing A* call). Tick `skillCd`, regen effects, statuses (`processStatuses(c)`; stun skips).
  - `companionAttack(c, enemy, mult = 1)` - dmg `applyDamageToEnemy(enemy, c.atk * mult)`, crit roll `c.crit`% for ×1.5, Pack Instinct (`+passive value%`, `t4Value` at Tier IV+) when `enemy === this.lastPlayerTarget`, gear `onHitStatus`/`bonusVsStatus`/`execute`/`goldOnHit`; adds gauge (Task 6 hook `addGauge(c, 10)`); spawns the damage number in `c.color`.
  - `damageCompanion(c, raw, sourceName)` - `dodge` roll, DEF via `computeHit(raw, c.def)`, `thorns` back to the attacker, at `hp <= 0`: `down = true`, `hp = 0`, `gauge = 0`, statuses cleared, log + bark `down`.
  - `grantCompanionXp(amount)` - every non-down companion gains `amount`, levels up to `COMPANION_LEVEL_CAP` via `companionXpToNext`, refreshes stats, heals 20% maxHp, logs "`<name>` reached level N".
  - Skills: Pounce - nearest enemy within 3 tiles with `hasClearLine`, move to a free adjacent tile, `companionAttack(c, e, 1.5)`, stun 1, plus gear `skillMod`; cooldown 6. Cinder Breath - pick the nearest enemy within 3; hit every enemy within 3 tiles whose direction from the drake has cosine ≥ 0.7 to the target direction, `companionAttack(c, e, 1.0)` and burn 3, plus `skillMod`; cooldown 5.
  - Hoard: `dropGoldAt` amount × `(1 + value/100)` (t4Value at Tier IV+) while a non-down drake is in the party.
  - Enemies hit companions: in the melee branch, before attacking the player, if a non-down companion is adjacent to the enemy and (`dist > 1.5` or `Math.random() < 0.3`), call `damageCompanion` and return. Devoted companion adjacent to the player: 15% chance to take the player's melee hit instead. `guardPlayer` gear: player damage × `(1 - pct/100)` while that companion is adjacent and not down.
- [ ] **Step 1: Write the failing test** checks (spawn a controlled enemy with `g.enemies.push({...})` adjacent to a companion, like `tests/damage.mjs` does):
  - wolf attacks an adjacent enemy within one `g.waitTurn()`; enemy HP drops.
  - an enemy adjacent only to the wolf damages the wolf, not the player.
  - wolf at 1 HP hit → `down === true`, gauge 0; a downed wolf never attacks.
  - **Review Focus 3:** both companions down, an enemy adjacent to the player: 5 `waitTurn()` calls hurt the player and raise no page error.
  - `grantCompanionXp(30)` levels a level-1 wolf to 2 and raises `maxHp`.
  - level-3 wolf with an enemy 3 tiles away in line uses Pounce: enemy stunned, `skillCd === 6`.
  - drake in party: `dropGoldAt` of 100 drops 110.
  - wolf with `frostfang_bite` tier 1 and `Math.random` stubbed to 0: hit applies `chill`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/companions.mjs`, `node tests/damage.mjs`, `node tests/fuzz.mjs`, `node tests/high.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(companions): combat AI, knockdown, levels, skills and gear effects`.

### Task 6: Bond Gauge, ultimates, barks

**Files:**
- Modify: `src/game/companions.js`, `src/game/combat.js` (player hits in `combatRound` call `addGaugeFromPlayerHit(enemy)`), `src/game/input.js` (key `C` and `7` → `fireCompanionUltimate()` only when `settings.manualCompanionUlt`; confirm neither is a movement key in the keymap at the top of `input.js`), `src/game/meta.js` (`endRun`/game-over path: bond XP)
- Test: `tests/companions.mjs` section "Task 6"

**Interfaces:**
- Produces:
  - `addGauge(c, n)` - × 1.25 when devoted; clamps to `GAUGE_MAX`; no gain while down or below `ULT_UNLOCK_LEVEL`.
  - `addGaugeFromPlayerHit(enemy)` - +8 to every companion, +10 more to one whose last target is `enemy`.
  - `fireCompanionUltimate(c?)` - fires `c` or the first companion with a full gauge; returns boolean. Auto-fire at the end of `companionTurn` when gauge is full, an aware enemy is within 4 tiles in view, and `!settings.manualCompanionUlt`.
  - Alpha Howl: push 3 allies `{ type: 'summon', name: 'Spectral Wolf', icon: '🐺', color: '#93c5fd', turnsLeft: 8, atk: round(wolf.atk*0.6) }` on free tiles; stun 1 every aware enemy in view. Tier V: 5 wolves, and each kill by a spectral wolf adds 1 turn to all of them. Gear `ultMod` applies.
  - Wyrmfire: every enemy within 4 tiles in view takes `companionAttack(c, e, 1.5)` and burn 3; the drake gets `wyrmTurns = 3` (+30% atk, evolved icon). Tier V: place burning floor via the existing `placeLavaPatch` on hit tiles for 5 turns (`placeLavaPatch(x, y)` takes no duration; use it as is).
  - `companionBark(c, event)` - at most once per event per floor (`c.barked[event]`): `showLoreToast(`${icon} ${name}: "${line}"`)`. Events fired: boss seen (where `checkChampionTelegraph` runs for bosses), player HP below 30%, legendary drop (`addItemToInventory` with rarity legendary), down, revived, fed.
  - Ultimate presentation: `ui.toast` (or `showLoreToast`) banner `"<NAME> - <ULTIMATE>!"` + `triggerCameraShake(10, 250)` + particles; with `calmMotion()` no shake.
  - `endRunCompanions()` - called where the run ends (game over and victory paths): for each party companion `meta.companions[id].bondXp += floor(affection/10) + floor(this.level/2)`; `saveMeta()`.
- [ ] **Step 1: Write the failing test:** level-6 wolf with gauge 100 and two aware enemies within 4 tiles: after `waitTurn()` three `Spectral Wolf` summons exist and the enemies are stunned, gauge 0. Same with `manualCompanionUlt = true`: no fire until `g.fireCompanionUltimate()`. Level-5 wolf gains no gauge. `endRunCompanions()` with affection 60 at depth 6 adds 9 bondXp.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/companions.mjs`, `node tests/skills.mjs`, `node tests/medium.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(companions): bond gauge, ultimates and barks`.

### Task 7: Food, revive, Merchant shelves, Anvil revive, arsenal items

**Files:**
- Modify: `src/game/items.js` (`getShopStock`, `buyShopItem`, new methods), `src/game/companions.js`, `src/game/run.js` (`serializeRun`/`resumeRun`: `shopOffer`), `src/game/combat.js` (arsenal `skillMod` in Shield Slam; `onKill explode` in `checkEnemyDeaths`), `src/game/skillActions.js` (Shield Slam: apply `this.equipped.weapon.arsenalSkillMod` when its `skill` matches), `src/components/Modals.jsx` (`Shop` sections; `Anvil` revive section)
- Test: `tests/companionShops.mjs` (Playwright)

**Interfaces:**
- Produces:
  - `feedParty(foodId)` - every non-down party companion: `+FAVOURITE_AFFECTION` if it is their favourite, else `+FOOD_AFFECTION`, cap 100; bark `fed` for favourites; refresh stats.
  - `reviveCompanion(cid): { ok, message }` - only when that companion is down; costs `reviveCost(level)` gold; restores 50% HP; bark `revived`.
  - `getShopOffer(): { gear: itemId[], arsenal: itemId[] }` - created once per floor (`this.shopOffer = { level, gear, arsenal }`), saved in the run save; gear: up to 3 Hub-unlocked items for party companions; arsenal: up to 2 Hub-unlocked items for the player's class.
  - `getShopStock()` returns `{ supplies, foods, gear, arsenal, revives }`; each entry `{ id, name, desc, price, icon, kind }`. Supplies keep potions and Mystery Gear.
  - `buyShopItem(id)` handles kinds `supply`, `food` (→ `feedParty`), `gear` (equips on its companion at the Hub tier, replacing the slot; refused if that companion is not in the party), `arsenal` (adds an item built from `ARSENAL_DB` at the Hub tier via `addItemToInventory`; fields: `type`, `rarity: 'epic'`, `statBonus`, `icon`, `enchant`, `uniqueEffect`, `arsenalId`, `arsenalTier`, `arsenalSkillMod`, `arsenalOnKill`; refused with a full bag), `revive` (→ `reviveCompanion`). Gold is taken only on success.
  - Anvil modal: a "Revive companions" list of downed companions with cost buttons (same `reviveCompanion`).
  - `onKill explode`: when an enemy killed by the player's melee hit while wielding such an item, every enemy adjacent to it takes `pct`% of the killing hit.
- Shop UI: sections "Supplies", "Food" ("Feeds your whole party. Favourites count double."), "Beastmaster", "Armory", "Revive" (hidden when empty), keeping the existing `stock__item` markup and gold line.
- [ ] **Step 1: Write the failing test** `tests/companionShops.mjs`:
  - buying `venison` with 100 gold: wolf affection +30, drake +15, gold −15.
  - downed wolf level 5: revive costs 140 at the shop and at the Anvil (`g.reviveCompanion('wolf')`), HP = 50%.
  - **Review Focus 4:** `openShop()` twice on the same floor: identical `gear` and `arsenal` ids; next floor may differ; survives `saveAutosave`/`resumeRun`.
  - **Review Focus 5:** buying drake gear when the drake is not in the party → `ok: false`, gold unchanged; buying an arsenal item with a full bag → `ok: false`, gold unchanged.
  - buying `cinderjaw_greataxe` at Hub tier 3 puts an item with `enchant === 'fire'` in the bag; equipped at tier 4, Shield Slam burns its target.
  - the Shop modal renders the five section headings (query the DOM after `openShop()`).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/companionShops.mjs`, `node tests/companions.mjs`, `node tests/low.mjs`, `node tests/saves.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(shops): food, revives, beastmaster and armory shelves`.

### Task 8: Hub UI - Menagerie and Arsenal

**Files:**
- Create: `src/pages/HubMenagerie.jsx`, `src/pages/HubArsenal.jsx`
- Modify: `src/pages/Hub.jsx` (render both after `SkillShop`), `src/styles/pages.css` (Menagerie/Arsenal styles following the `.upgrade`/`.skill-card` patterns), Settings page/component holding `reduceMotion` (add "Let me call companion ultimates" toggle bound to `settings.manualCompanionUlt`)
- Test: `tests/menageriePage.mjs` (Playwright, UI level, like `tests/hubPage.mjs`)

**Interfaces:**
- Consumes: Task 3 engine methods; Task 1/2 data.
- UI:
  - Menagerie: party-slot strip ("Party 1/5", buy-next-slot button with cost); one companion card per `COMPANION_DB` entry showing icon (evolved icon at Tier III+), name (evolved name), role, Tier pips (`Pips`, `ROMAN`), Bond hearts, HP/ATK/DEF/SPD/CRIT at level 1 from `companionStats`, passive / skill / ultimate text, favourite food, and buttons Unlock / Upgrade / "In party" toggle (`setParty`). Locked companions show cost.
  - Each card has a "Gear" disclosure listing its 10 items: name, slot, tier pips, current tier text, next tier text, Unlock/Upgrade button.
  - Arsenal: class tabs reusing the skill-shop tab pattern (only Warrior has items in phase 1; other tabs say "Coming soon"), 5 item rows with tier ladder text and Unlock/Upgrade buttons.
  - All buttons use `aria-disabled` (not `disabled`), as `SkillCard` does.
- [ ] **Step 1: Write the failing test:** with 1,000 souls the Hub shows a `[data-companion="drake"]` card; clicking its Unlock spends 120; buying slot 2 then toggling "In party" makes `meta.party` `['wolf','drake']`; opening the wolf's Gear lists 10 items; Arsenal Warrior lists 5 items; no page errors; screenshots at 1280×800 and 360×740 saved to the scratchpad.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/menageriePage.mjs`, `node tests/hubPage.mjs`, `node tests/landscapeLayout.mjs`; look at the screenshots.
- [ ] **Step 5: Commit** `feat(hub): menagerie and arsenal pages`.

### Task 9: HUD and in-world presentation

**Files:**
- Modify: `src/game/core.js:422` (HUD payload), `src/components/Hud.jsx:304` (companion rows), `src/game/render.js:305` (HP bar, downed look), `src/styles/*.css` as needed
- Test: `tests/companionHud.mjs` (Playwright)

**Interfaces:**
- HUD payload per ally adds `{ type, cid, level, hp, maxHp, gauge, down, loyalty }` (`loyalty` from `loyaltyState`).
- Hud: companion rows show icon, name, `Lv N`, HP bar, gauge bar (glows when full; when `manualCompanionUlt` is on, the full gauge is a button calling `fireCompanionUltimate(c)`, with label "Ultimate ready (C)"), loyalty word, "Knocked down" state. Other ally types keep the current row.
- Canvas: 20px HP bar under each companion sprite; downed companions drawn at 40% alpha in grey with a 💤 glyph; evolved icon at Tier III+ and during `wyrmTurns`.
- [ ] **Step 1: Write the failing test:** in a run with the wolf, `.hud` shows the wolf's HP text; after `damageCompanion` to 0 it shows "Knocked down"; with `manualCompanionUlt` and a full gauge at level 6 the ultimate button exists and clicking it fires; screenshot of the play screen at 1280×800 and 360×740.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/companionHud.mjs`, `node tests/motion.mjs`; look at the screenshots.
- [ ] **Step 5: Commit** `feat(hud): companion bars, gauge and downed state`.

### Task 10: Guide, Codex, What's New, full regression

**Files:**
- Modify: `src/game/guideData.js` (replace the Merchant Camp Spirit Wolf line; add a "Companions" section: party, food/loyalty, knockdown/revive, Bond Gauge, Hub Menagerie), `src/game/data.js` (What's New entries), `CHANGELOG.md` (Unreleased section)
- Test: existing suites

- [ ] **Step 1:** Update the texts. Keep `tests/guideData.test.mjs` passing (run it).
- [ ] **Step 2: Run the full suite** with the dev server up: `node --test tests/*.test.mjs`, then every `tests/*.mjs` browser script. Expected: all PASS. Then `npx vite build`. Expected: build succeeds.
- [ ] **Step 3: Playtest** `node tests/playtest.mjs` (warrior with wolf+drake): report companion levels reached, how often each was knocked down, and whether the player's kill share stays above 50% (anti-goal: companions out-fighting the player).
- [ ] **Step 4: Commit** `docs(guide): companions, food and revives`.

## Deviations from the spec (Claude's calls for phase 1)

- Party is picked in the Hub Menagerie ("In party" toggle), not on Class Select. Class Select picking can come in a later phase.
- The ultimate's "zoom" is a banner + camera shake; a real canvas zoom is left for the engine-feel work.
- Bond hearts are earned and shown; the rewards they unlock (rename, extra barks, cosmetic, memories) come in a later phase.
- Ranged and telegraphed enemy attacks still target only the player in phase 1.
