# Companions Phase 2 (the other 7 companions) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the remaining seven companions (Bulwark Golem, Lantern Wisp, Nyx the Shade Cat, Seraph Moth, Corvus the Grave Raven, Chompers the Mimic, Sporeling), with their passives, skills, ultimates, Tier III/V upgrades, food and 5 weapons + 5 armors each. Party slots 3-5 open.

**Architecture:** Phase 1 built the whole companion system: `companionData.js` (data and pure rules), the `companions.js` mixin (behaviour), `companionGearData.js` (gear ladders), the Hub Menagerie and HUD. Phase 2 mostly adds data and one behaviour per companion.
- The behaviour for the new companions goes in a new mixin file, `src/game/companionKits.js`, so `companions.js` (550 lines) does not double.
- The shared mechanics the kits need go in that file too, wired into `combat.js` by small hooks: three new statuses, taunt targeting, player immunity, the Sanctuary zone and risen allies.

**Tech Stack:** React 18 + Vite 6, plain ES-module engine mixins, `node:test` for pure data, Playwright (`playwright-core` + system Chrome) browser scripts against `npx vite --port 5173` with `window.game`.

**Spec:** `docs/superpowers/specs/2026-12-06-companions-shops-arsenal-design.md` (sections 5, 6, 7, 9, 12, 13 phase 2). Phase 1 plan for conventions: `docs/superpowers/plans/2026-12-06-companions-phase1.md`.

## Global Constraints

- Branch `feat/companions-shops` (phase 1 is unmerged on it). Work in the main checkout. Stage only your own files: never `git add -A`, never `.claude/settings.json`, `docs/research/`, the untracked specs, PDFs or PNGs.
- Commit messages end with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Anti-goal (spec 2): companions never out-fight the player. Keep `COMPANION_DAMAGE_TAKEN = 0.5` and `COMPANION_HUNT_RANGE = 2`. No companion kit may deal player-scale damage every turn.
- Never permanent death: knocked down, revived for gold at a Camp or the Anvil (phase 1 code, unchanged).
- Base stats, favourite foods, passives, skills (Lv 3), ultimates (Lv 6), Tier III evolutions and Tier V upgrades come verbatim from spec section 6. The exact numbers this plan adds are in Task 1 and in each kit task.
- Growth per level, tiers, loyalty, gauge, SPD rule, revive cost: unchanged phase 1 rules (`companionStats`, `companionActions`, `reviveCost`).
- Reduce Motion (`this.calmMotion()`) skips shakes and zooms in every new ultimate.
- Trials exclude companions (phase 1 rule, unchanged).
- Saves: every new per-companion field is plain JSON on the companion object, so it round-trips through `serializeRun` / `resumeRun` without new code. `lastTarget` stays stripped. No run-save version bump; meta keys only grow through `metaDefaults()`.
- Copy uses the spec names: "Bulwark Golem", "Lantern Wisp", "Nyx", "Seraph Moth", "Corvus", "Chompers", "Sporeling".
- Version is not bumped; `CHANGELOG.md` [Unreleased] is extended.

## Review Focus

1. **Five companions on a phone.** At 360 px wide, with 5 companions and manual ultimates on, the HUD party panel takes no more than about a third of the screen height (the phase 1 deferred finding). Test in Task 7.
2. **Chompers eating the player's items.** Devour may only eat a Common, unequipped, non-arsenal bag item, at most once per floor, and never in combat. A player must never lose a Rare+ or arsenal item to it. Test in Task 5.
3. **Taunt and immunity leaks.** A taunted enemy whose Golem is down or gone attacks normally (no stuck AI). Titan Wall immunity ends after its turns, including across a floor change and a resume. Tests in Tasks 2 and 3.
4. **Summon floods.** Sporeling's minis plus risen mushrooms are capped (6 Sporeling summons alive at once). They die with the floor unless Tier V, and they never block stairs or the player's path forever. Test in Task 5.
5. **Bag size with Chompers.** The two extra bag slots appear once per run, survive a resume, and are not added again on every floor. If Chompers is not in the party at run start, the bag stays at 12. Test in Task 5.

---

### Task 1: Roster data, foods, Merchant food shelf

**Files:**
- Modify: `src/game/companionData.js` (7 entries in `COMPANION_DB`, 7 foods in `FOOD_DB`, a `personality` field on all 9)
- Modify: `src/game/items.js` (`getShopStock` foods)
- Modify: `src/game/companions.js` (`useCompanionSkill` / `fireCompanionUltimate` dispatch: unknown ids return false and fire nothing, so data-only companions never crash)
- Test: `tests/companionData.test.mjs`, `tests/companionShops.mjs`

**Interfaces:**
- Produces: `COMPANION_DB.<id>` for `golem`, `wisp`, `nyx`, `moth`, `corvus`, `chompers`, `sporeling`, each with the phase 1 shape (`id, name, evolvedName, icon, evolvedIcon, color, role, base, favouriteFood, unlockCost, passive{id,name,desc,value,t4Value}, skill{id,name,desc,cooldown}, ultimate{id,name,desc,t5Desc}, barks{boss,lowHp,legendary,down,revived,fed}`) plus `personality: 'aggressive'|'guardian'|'skittish'|'greedy'|'steady'`.
- Produces: `MAX_PARTY_SLOTS` is now 5 automatically (no code change; assert it).

Values (base stats are spec section 6, verbatim):

| id | name / evolvedName | icon / evolved | personality | unlockCost | food id (name, icon) |
|---|---|---|---|---|---|
| golem | Bulwark Golem / Moss-Iron Golem | 🗿 / 🗿 | guardian | 150 | iron_ore (Iron Ore, 🪨) |
| wisp | Lantern Wisp / Bluefire Wisp | 🏮 / 🔵 | skittish | 120 | candle_wax (Candle Wax, 🕯️) |
| nyx | Nyx / Twin-Tail Nyx | 🐈‍⬛ / 🐈‍⬛ | aggressive | 200 | moonfish (Moonfish, 🐟) |
| moth | Seraph Moth / Haloed Moth | 🦋 / 🦋 | skittish | 180 | nectar (Nectar, 🍯) |
| corvus | Corvus / Bone-Feather Corvus | 🐦‍⬛ / 🐦‍⬛ | steady | 160 | grave_beetles (Grave Beetles, 🪲) |
| chompers | Chompers / Gilded Chompers | 🧰 / 💰 | greedy | 250 | gold_coins (Gold Coins, 🪙) |
| sporeling | Sporeling / Myconid | 🍄 / 🍄 | steady | 140 | rotten_log (Rotten Log, 🪵) |

Wolf and drake get `personality: 'aggressive'` and `'steady'`. All new foods cost 15 gold.

Passive / skill / ultimate ids, values and cooldowns (texts state the numbers):

| id | passive (value / t4Value) | skill (cooldown) | ultimate |
|---|---|---|---|
| golem | `stoneskin`: blocks the first 1 / 2 hits on the player each floor | `intercept` (6) | `titan_wall` |
| wisp | `glimmer`: +1 MP every 3 / 2 turns | `flare` (8) | `soulbloom` |
| nyx | `pilfer`: 15 / 25 % chance of an extra loot drop on a kill | `shadow_swap` (7) | `nine_shadows` |
| moth | `purify`: removes 1 debuff from the player every 5 / 3 turns | `mending_dust` (6) | `sanctuary` |
| corvus | `omen`: its hits mark (marked foes take +10 / 20 %); warns of elites on floor start | `peck` (4) | `murder_of_crows` |
| chompers | `deep_pockets`: +2 / 3 bag slots for the run; 10 / 20 % chance to spit 5+depth gold on a nearby kill | `devour` (20) | `jackpot` |
| sporeling | `rot_cloud`: when knocked down, poisons foes within 1 / 2 tiles for 3 turns | `bloom` (12) | `fungal_bloom` |

Chompers' favourite is Gold Coins. Every other food also counts as a favourite for Chompers ("Anything"). Implement this as `favouriteFood: 'gold_coins', eatsAnything: true`. In `feedParty`, `eatsAnything` gives favourite affection for any food, and Gold Coins give that amount ×1.5, rounded.

- [ ] **Step 1: Write the failing tests** in `tests/companionData.test.mjs`:
  - `roster has all nine`: `Object.keys(COMPANION_DB).length === 9`; `MAX_PARTY_SLOTS === 5`.
  - `spec base stats`: deep-equal the `base` of each of the 7 new ids to spec section 6 (e.g. golem `{hp:110, atk:5, def:10, spd:70, crit:3}`, nyx `{hp:45, atk:8, def:2, spd:150, crit:18}`).
  - `every companion is complete`: for all 9, `favouriteFood in FOOD_DB`, the skill has a cooldown > 0, the passive has `t4Value`, all 6 barks are non-empty, and `personality` is in the enum.
  - `chompers eats anything`: `COMPANION_DB.chompers.eatsAnything === true`.
- [ ] **Step 2: Run** `node --test tests/companionData.test.mjs`. Expected: FAIL (roster has 2).
- [ ] **Step 3: Add the data above.** Write the barks in the companion's voice, one line each, like the wolf and drake.
- [ ] **Step 4: Change the Merchant food shelf.** `getShopStock().foods` lists `trail_ration` plus the favourite food of each companion in the current party, deduplicated, in party order. Remove the line that lists all foods (10 rows would flood the shop).
- [ ] **Step 5: Change the dispatch.** `useCompanionSkill` and the ultimate dispatch use a lookup table `{ pounce: 'companionPounce', … }`. An id with no handler returns false: no gauge spent, no cooldown set.
- [ ] **Step 6: Add browser tests** to `tests/companionShops.mjs`:
  - With party `[golem, nyx]`, the shop foods are exactly `trail_ration, iron_ore, moonfish`.
  - Feeding Chompers Venison gives `FAVOURITE_AFFECTION`.
  - A run with party `[golem]` plays 5 turns next to an aware enemy without errors (skill and ultimate not built yet).
- [ ] **Step 7: Run** `node --test tests/*.test.mjs`, `node tests/companionShops.mjs`, `node tests/companions.mjs`. Expected: all pass.
- [ ] **Step 8: Commit** `feat(companions): roster data for the other seven companions and their foods`.

### Task 2: Shared mechanics: personalities, new statuses, taunt, immunity, zones, risen allies

**Files:**
- Create: `src/game/companionKits.js` (`companionKitMethods`, registered in `src/game/core.js` next to `companionMethods`)
- Modify: `src/game/combat.js` (small hooks only), `src/game/companions.js` (`companionAct` reads personality), `src/game/render.js` (status icons)
- Test: `tests/companionKits.mjs` (new Playwright script, same harness style as `tests/companions.mjs`)

**Interfaces:**
- Produces, on the engine:
  - `personalityOf(c) -> string`
  - `huntRange(c) -> number`: aggressive and steady use `COMPANION_HUNT_RANGE`; guardian and skittish 0 (they fight only what is adjacent); greedy uses `COMPANION_HUNT_RANGE`.
  - `retreatAt(c) -> number`: 0.5 for skittish, otherwise 0.3.
  - New statuses through the existing `applyStatus`:
    - `'blind'`: while it lasts, the enemy's melee attack misses. Log "X swings blindly and misses." No damage.
    - `'marked'`: the enemy takes `+markPct` % damage from every source. `markPct` comes from the Corvus who marked it (store `{ pct }` in the status opts). Default 10.
    - `'taunted'`: opts `{ by: <companion cid> }`. While it lasts, if that companion is standing and in reach (`companionInReach` rules), the enemy hits it instead of the player. If not, the enemy acts normally.
  - `isPlayerImmune() -> boolean`: true while `this.player.titanWall > 0`. `damagePlayer` returns 0 and shows "Immune" when true. `titanWall` is decremented once per player turn in the end-of-turn tick and cleared on `launchRun`.
  - `addSanctuary(x, y, turns, opts)`: a zone `{ x, y, r: 3, turns, sanctuary: true, healPct: 10, floorOne: bool }` in `this.zones`. Each player turn, if the player is within `r` (Chebyshev), heal `healPct` % of maxHp and remove one debuff (burn, poison, bleed, chill, stun, cursed). Standing companions inside also heal `healPct` %. While `floorOne` is true and the player is inside, `damagePlayer` never takes the player below 1 HP.
  - `addRisenAlly({ x, y, name, icon, color, atk, turnsLeft, owner })`: pushes a `type: 'summon'` ally like the spectral wolves, with `owner` set, `turnsLeft` counting down (existing summon tick), and `turnsLeft: Infinity` allowed for floor-long allies. Returns the ally or null when `x, y` is not free.
  - `ownedSummons(cid) -> ally[]`.
- Consumes: phase 1 `applyStatus`, `hasStatus`, `companionInReach(enemy)`, `enemyHitsCompanion(enemy, c)`, `zones` + `tickFieldEffects`, the summon branch of `updateAllies`.

- [ ] **Step 1: Write failing tests** in `tests/companionKits.mjs`. Each test builds a run through `window.game` the way `tests/companions.mjs` does.
  - `blind enemy misses`: a blinded adjacent aware enemy attacks 5 times and the player's HP is unchanged. After the status expires, it can hit again.
  - `marked takes more`: the same hit with a fixed RNG (stub `Math.random = () => 0.5`) deals ≥10% more to a marked enemy.
  - `taunt redirects`: a taunted enemy adjacent to both the player and the golem hits the golem on 10 of 10 turns. With the golem knocked down, it hits the player.
  - `titan wall`: `player.titanWall = 3` gives 3 turns of 0 damage, then damage again. The value is 0 after `launchRun`.
  - `sanctuary heals and floors`: a player at 50% inside a sanctuary heals 10% per turn and loses a poison status. With `floorOne`, a lethal hit leaves 1 HP. Outside the zone, the hit kills.
  - `risen ally lifecycle`: `addRisenAlly` with `turnsLeft: 2` is gone after 2 turns. An `Infinity` ally is cleared by the next floor's generation.
  - `personalities`: a guardian companion with an aware foe 2 tiles from the player and not adjacent to the companion does not move toward it. A skittish one at 45% HP with a foe adjacent steps away.
- [ ] **Step 2: Run** `node tests/companionKits.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the methods above in `companionKits.js`. Add the combat hooks:
  - blind in the enemy melee path, before `tryAvoidAttack`;
  - taunt just before the phase 1 `nearCompanion` line;
  - `marked` in the enemy-damage multiplier next to `cursed`;
  - `isPlayerImmune` and `floorOne` at the top of `damagePlayer`.
  In `companionAct`, replace the literal `0.3` and `COMPANION_HUNT_RANGE` with `retreatAt(c)` and `huntRange(c)`. Render: canvas status icons 🌫️ blind, 🎯 marked, 😤 taunted. The sanctuary zone is drawn as a soft gold circle like the burning floor.
- [ ] **Step 4: Run** `node tests/companionKits.mjs`, `node tests/companions.mjs`, `node tests/critical.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(companions): shared kit mechanics (blind, mark, taunt, immunity, sanctuary, risen allies)`.

### Task 3: Batch A kits: Bulwark Golem, Lantern Wisp, Seraph Moth

**Files:** Modify `src/game/companionKits.js` (kit methods), `src/game/companions.js` (dispatch table entries, floor-start hook). Test: `tests/companionKits.mjs`.

**Interfaces:** Consumes Task 2. Each skill method has the shape `(c) -> boolean` (true = used, cooldown set by the dispatcher). Each ultimate method has the shape `(c, mods)` (phase 1 `ultimateMods`).

Golem:
- **Stoneskin:** `companionFloorStart` sets `c.stoneskin = passiveAmount(c)` (1, or 2 at Tier IV). In `damagePlayer`, if a standing golem has `stoneskin > 0`, the hit is blocked (0 damage, "Stoneskin!") and the count is reduced by 1.
- **Intercept:** used when ≥1 aware foe is adjacent to the player. Every aware foe within 3 tiles of the golem gets `taunted {by:'golem'}` for 2 turns. Skill mods add to it.
- **Titan Wall:** `player.titanWall = 3 + mods.extra`. For the same turns, `c.reflect = 50`: when hit, the golem returns 50% of the damage taken to the attacker. Tier V: when titanWall reaches 0, every foe within 2 tiles of the golem is stunned 1 turn ("shockwave"). The ultimate fires automatically only when the player is below 50% HP and an aware foe is within 2 tiles of the player.

Wisp:
- **Glimmer:** every 3 player turns (2 at Tier IV), +1 MP, capped at maxMp. A standing wisp only.
- **Flare:** used when it has not been used this floor or the cooldown is ready, and the wisp is in an unexplored area: any tile within 6 still at fog 0 is set to explored. Every `secretWalls` entry within 6 gets `revealed: true`, and render draws a crack mark on revealed secret walls. Log "The wisp's flare shows a hidden passage." when one is found.
- **Soulbloom:** set every fog 0 tile on the floor to explored. Restore 50% of maxMp. Tier V: also stun every aware foe in view for 1 turn. It fires automatically only when fewer than 60% of floor tiles are explored or the player is below 30% MP.

Moth:
- **Purify:** every 5 turns (3 at Tier IV), remove the player's oldest debuff of burn, poison, bleed, chill, stun or cursed.
- **Mending Dust:** used when the player is below 60% HP. Heal `ceil(20% of player maxHp)`, plus skill-mod `dmgPct` read as extra heal %.
- **Sanctuary:** `addSanctuary(player.x, player.y, 5 + mods.extra, { floorOne: tier >= 5 })`. It fires automatically only when the player is below 50% HP.

- [ ] **Step 1: Write failing tests**, one per bullet above, named `golem stoneskin`, `golem intercept`, `golem titan wall + T5 shockwave`, `wisp glimmer`, `wisp flare reveals secret`, `wisp soulbloom`, `moth purify`, `moth mending dust`, `moth sanctuary T5 floor`. Set the companion's level and tier directly; fix the RNG where a chance is involved.
  - Also add `titan wall survives resume`: `serializeRun` then `resumeRun` mid-wall keeps the remaining turns.
  - Also add `taunt with golem down`: the enemy hits the player.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement** the three kits and register the ids in the dispatch tables.
- [ ] **Step 4: Run** `node tests/companionKits.mjs`, `node tests/companions.mjs`. Expected: pass.
- [ ] **Step 5: Commit** `feat(companions): Bulwark Golem, Lantern Wisp and Seraph Moth kits`.

### Task 4: Batch B kits: Nyx, Corvus

**Files / interfaces:** as Task 3.

Nyx:
- **Pilfer:** on any enemy kill while Nyx is standing, roll `passiveAmount(c)` % for an extra `dropLootAt(x, y)`. Bosses are excluded (their loot is fixed).
- **Shadow Swap:** used when the player is below 40% HP and ≥2 aware foes are adjacent to the player, and Nyx is within 4 tiles with a clear line. Nyx and the player trade tiles, and the player's adjacent foes get `taunted {by:'nyx'}` for 1 turn. Log it.
- **Nine Shadows:** 9 strikes. Each picks the nearest aware foe in view from the last struck foe (the first from Nyx) and deals `companionAttack(c, e, 0.8 * mods.mult)` as a guaranteed crit (pass a `forceCrit` flag through `companionAttack`). Stop early when no foe is left. Tier V: each kill refunds 10 gauge, after the ultimate has reset the gauge to 0.

Corvus:
- **Omen:** every hit Corvus lands applies `marked {pct: passiveAmount}` for 3 turns. On floor start, if the floor has an elite, show the lore toast "Corvus caws: something strong waits on this floor." once.
- **Peck:** the nearest aware foe within 3 with a clear line gets `blind` for 2 turns and a 1× hit.
- **Murder of Crows:** every aware foe in view gets `blind` for 3 turns and `bleed` for 4. Tier V: for the ultimate's duration, a blinded foe that would attack instead hits a random adjacent enemy for its normal damage, 50% of the time. Store `blindFrenzy: true` in the blind opts; the hook goes in Task 2's blind check.

- [ ] **Step 1: Write failing tests** `nyx pilfer`, `nyx pilfer skips bosses`, `nyx shadow swap`, `nyx nine shadows chains and stops`, `nyx T5 refund`, `corvus marks on hit`, `corvus omen toast once`, `corvus peck`, `corvus murder + T5 frenzy`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** both kits.
- [ ] **Step 4: Run** `node tests/companionKits.mjs`, `node tests/companions.mjs`. Expected: pass.
- [ ] **Step 5: Commit** `feat(companions): Nyx and Corvus kits`.

### Task 5: Batch B kits: Chompers, Sporeling

**Files / interfaces:** as Task 3, plus `src/game/run.js` (run-start bag size).

Chompers:
- **Deep Pockets:**
  - At run start, if Chompers is in the party (after `spawnParty` in `launchRun`), push `passiveAmount` `null` slots onto `this.inventory` and set `this.bagBonus = n`. `bagBonus` goes in the run save so a resume never adds slots again.
  - Floor changes do not touch the bag.
  - On an enemy kill within 3 tiles of a standing Chompers, roll 10 / 20 % to drop `5 + level` gold with the existing gold-drop function. Log "Chompers spits out a coin!".
- **Greedy:** with no aware foe in view, a gold pile within 4 tiles of Chompers is collected for the player when Chompers steps onto it. Chompers steps toward the nearest pile. Find the gold pickup in `items.js`.
- **Devour:**
  - Used only when no aware foe is in view, at most once per floor (`c.devouredFloor === this.level` blocks it).
  - It picks the lowest-value bag item that is `rarity === 'common'`, has no `arsenalId`, and is not equipped.
  - The item is removed. `c.devoured` (`{atk, def, hp}`) grows by 25% of the item's stat bonuses, rounded up, with at least +1 to its main stat. `refreshCompanionStats` adds `c.devoured` to the gear stats.
  - Log "Chompers devours <item> (+X)." If no item qualifies, it returns false.
- **Jackpot:** the target is the strongest aware foe in view within 4: an elite first, then a normal enemy.
  - A non-boss is killed outright, credited to Chompers, and `dropLootAt` its tile.
  - A boss takes 20% of its maxHp instead.
  - Tier V: the dropped item gets one extra rarity roll (`legendary` 10% chance). Use the existing loot-roll function's rarity input if it has one; otherwise reroll once and keep the rarer result.

Sporeling:
- **Rot Cloud:** in `knockDownCompanion`, a Sporeling poisons every foe within 1 tile (2 at Tier IV) for 3 turns.
- **Bloom:** spawn up to 3 `Sporeling Mini` risen allies on free adjacent tiles, `atk = round(c.atk * 0.4)`, `turnsLeft 10`, `owner 'sporeling'`. Used when ≥1 aware foe is within 2.
- **Fungal Bloom:**
  - Every aware foe within 5 in view gets `poison` for 4 turns and `chill` for 2.
  - For the next 6 turns (`c.fungalTurns`), a foe that dies while poisoned rises as a `Mushroom` risen ally on its tile: `atk = round(c.atk * 0.5)`, `turnsLeft 10`, or `Infinity` at Tier V.
- **Cap:** `ownedSummons('sporeling').length` never exceeds 6 across minis and mushrooms. Extra spawns are skipped silently.

- [ ] **Step 1: Write failing tests:**
  - `chompers bag +2 once`: the bag is 14 at run start. After `nextLevel()` it is still 14. After `serializeRun` + `resumeRun` it is still 14. Party `[wolf]` gives 12.
  - `chompers devour rules`: given a bag of [legendary, rare, arsenal epic, equipped-and-common, common], Devour eats only the common one. A second Devour on the same floor returns false. With an aware foe in view it returns false.
  - `chompers spit gold`: stub the RNG.
  - `chompers jackpot elite and boss`.
  - `sporeling rot cloud`.
  - `sporeling bloom 3 minis`.
  - `sporeling fungal rise`.
  - `sporeling summon cap 6`: with 5 alive, a Bloom adds only 1.
  - `risen mushrooms die with floor below T5`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** both kits, plus `bagBonus` in the run save.
- [ ] **Step 4: Run** `node tests/companionKits.mjs`, `node tests/companions.mjs`, `node tests/saves.mjs`. Expected: pass.
- [ ] **Step 5: Commit** `feat(companions): Chompers and Sporeling kits`.

### Task 6: Companion gear for the seven (70 items)

**Files:** Modify `src/game/companionGearData.js`, `src/game/companions.js` (any new effect kind's hook). Test: `tests/gearData.test.mjs`, `tests/companionShops.mjs`.

**Interfaces:** Consumes the phase 1 `W(...)` / `A(...)` generic ladder builders and the effect kinds `onHitStatus, bonusVsStatus, dodge, thorns, regen, guardPlayer, execute, goldOnHit, skillMod, ultMod`. Produces 3 new effect kinds, each with a hook:
- `lifesteal {pct}`: the companion heals `pct` % of the damage it deals.
- `healPlayerOnHit {hp}`: the player heals `hp` when the companion hits.
- `mpOnHit {mp}`: the player gains `mp` MP when the companion hits.
Statuses `blind` and `marked` are allowed in `onHitStatus`.

- [ ] **Step 1: Write failing tests** in `tests/gearData.test.mjs`:
  - `every companion has 5 weapons and 5 armors`: all 9 ids; 90 items in total; item ids are unique.
  - `names match the spec`: assert the exact 10 names per companion from spec section 9.
  - `ladders are valid`: 5 tiers; stats rise monotonically; Tier IV text names the companion's skill; Tier V text names its ultimate. The existing assertion is extended to all 9.
  - `effect kinds are known`: every effect kind is in the allowed set (the 10 phase 1 kinds plus the 3 new ones).
- [ ] **Step 2: Run** `node --test tests/gearData.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Write the 70 items** with the generic builders, using the spec section 9 names and themes. Map each theme to an existing kind where one fits, and write the theme into the label as in phase 1 (e.g. "Root Lash … (root as chill)").
  - Use the new kinds for Moonlit Fang (`lifesteal`), Sunpollen and Lifebloom Tendril (`healPlayerOnHit`), and Glimmer Proboscis (`mpOnHit`).
  - Unlock costs are 40-80 Souls (spec 7), weapons 45-80 and armors 40-70, rising with item power.
  - Theme-to-mechanic mappings that cannot be literal (Velvet Lining "+1 bag slot", Fortress Frame "taunt radius +1", Sanctum Robe "Sanctuary radius +1", Mycelium Mesh, Bottomless Bite "Devour +20%") get a real hook only if it is one line in the kit (`skillMod`/`ultMod` read by the kit). Otherwise they map to the nearest existing kind, with the label saying so. Each mapping is listed in the report.
- [ ] **Step 4: Implement** the 3 new effect hooks in `companionAttack`.
- [ ] **Step 5: Add a browser test** to `tests/companionShops.mjs`: the Beastmaster with party `[moth]` and one unlocked Moth item offers it at `beastmasterPrice(tier)`, and buying it equips it.
- [ ] **Step 6: Run** `node --test tests/*.test.mjs`, `node tests/companionShops.mjs`. Expected: pass.
- [ ] **Step 7: Commit** `feat(companions): weapons and armors for the other seven companions`.

### Task 7: Hub and HUD for nine companions and five slots

**Files:** Modify `src/pages/HubMenagerie.jsx`, `src/components/Hud.jsx`, CSS next to them, `src/game/render.js` (evolved icons and summon looks), `src/game/core.js` (HUD payload if needed). Test: `tests/menageriePage.mjs`, `tests/companionHud.mjs`.

- [ ] **Step 1: Write failing tests:**
  - Menagerie: 9 cards render, each with its stats row and passive, skill and ultimate texts. At 360 px wide, every card's unlock button is reachable by scrolling, with no horizontal overflow. Buying slots up to 5 works and shows "All slots open" at 5. A party of 5 can be set.
  - HUD: with 5 companions, all at full gauge and manual ultimates on:
    - at 360×740 the party panel's height is ≤ 34% of the viewport;
    - at 1280×800 every row shows HP, gauge and name;
    - the "(C)" label sits only on the row C fires;
    - a sulking row still shows its marker.
- [ ] **Step 2: Run** `node tests/menageriePage.mjs`, `node tests/companionHud.mjs`. Expected: FAIL (9 cards, panel height).
- [ ] **Step 3: Implement.**
  - Menagerie: a responsive card grid (1 column under 560 px, 2 up to 1000 px, 3 above).
  - HUD at ≤720 px with 3+ companions: one chip per companion in a single wrapping row, showing icon, an HP bar under it and a gauge ring or bar. Tapping a chip with a ready ultimate in manual mode fires it.
  - Desktop keeps rows.
  - Canvas: risen allies use their icon with a green tint; minis are drawn at 0.7 scale.
- [ ] **Step 4: Run** the two tests plus `node tests/hub.mjs`. Expected: pass.
- [ ] **Step 5: Commit** `feat(hud): nine-companion Menagerie and compact party chips on phones`.

### Task 8: Docs, balance check, full regression

**Files:** Modify `src/game/guideData.js`, `src/game/data.js` (What's New), `CHANGELOG.md`. Scratch harness: `C:/Users/Admin/AppData/Local/Temp/claude/s/422592276439/scratchpad/ptcomp.mjs` (copy into `tests/` to run, then delete it).

- [ ] **Step 1: Update the copy.**
  - Guide Companions card: nine companions, five party slots, one line on personalities (guardians stay at your side, skittish ones back off early).
  - What's New: one plain sentence entry.
  - CHANGELOG [Unreleased]: add the seven companions and their gear.
- [ ] **Step 2: Run** `node --test tests/*.test.mjs` and every browser script in `tests/*.mjs`. Expected: all pass except the known pre-existing `low.mjs` #26.
- [ ] **Step 3: Run the playtest harness** (no free revives, 4-6 aware foes per floor, depths 1-12), 3 runs each, with parties `[golem, moth]`, `[nyx, corvus]`, `[chompers, sporeling]` and `[wolf, drake, golem, wisp, nyx]` (Tier I, levels from play).
  - Report per party: player kill share, companion kill share (summons credited to their owner), knockdowns, and player deaths.
  - Targets: player share above 50% for every party; no party lowers player deaths compared with `[wolf, drake]` by more than half (that would mean the party is carrying the player).
  - Report misses as concerns. Do not retune in this task.
- [ ] **Step 4: Run** `npx vite build`. Expected: success.
- [ ] **Step 5: Commit** `docs(guide): the other seven companions`.
