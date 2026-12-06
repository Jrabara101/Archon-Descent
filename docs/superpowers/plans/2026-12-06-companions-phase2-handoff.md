# Companions Phase 2 — Handoff (Tasks 6-8 and leftovers)

Date: 2026-12-06. Branch: `feat/companions-shops` (unmerged, unpushed). Last commit by Claude: `008a7e2`.
Plan: `docs/superpowers/plans/2026-12-06-companions-phase2.md`. Spec: `docs/superpowers/specs/2026-12-06-companions-shops-arsenal-design.md`.

The owner decided on 2026-12-06 that Tasks 6, 7 and 8 of the plan, plus the leftover small issues below, move to Antigravity. Claude finished Tasks 1-5, each reviewed and approved.

## State

| Task | Status | Commits |
|---|---|---|
| 1 Roster data, foods, Merchant food shelf | done, review clean | 0b41c22..015ab56 |
| 2 Shared mechanics (blind, marked, taunt, Titan Wall immunity, Sanctuary, risen allies, personalities) | done, review clean | 015ab56..6aec235 |
| 3 Golem, Wisp, Moth kits | done, review clean | 6aec235..8fc25c0 |
| 4 Nyx, Corvus kits | done, 1 fix round, clean | 8fc25c0..3b3119c |
| 5 Chompers, Sporeling kits | done, review clean | 3b3119c..008a7e2 |
| 6 Companion gear for the seven (70 items) | **to do** | — |
| 7 Hub and HUD for nine companions and five slots | **to do** | — |
| 8 Docs (guide, What's New, CHANGELOG), playtest harness, full regression | **to do** | — |

Tests at 008a7e2: `node --test tests/*.test.mjs` 51/51; `tests/companionKits.mjs` 84/84; companions, companionShops, saves, critical, high pass. `tests/low.mjs` #26 (Endless wave-1 toast) was failing before this branch.
How to run browser tests: `npx vite --port 5173`, then `node tests/<name>.mjs` (playwright-core + system Chrome, `window.game`).

## Carried into Tasks 6-8 (decisions already made)

- Task 6: gear ult mods must have an effect on every kit ultimate. Soulbloom (Wisp) ignores `mods` today (`companionKits.js` ultSoulbloom); Jackpot ignores `mods.extra` (no duration). Give each a real effect or document why not in the item text.
- Task 6: Chompers' spit chance now lives in data (`spitChance` / `t4SpitChance` on the passive).
- Task 7: replace the phase 1 compact rows with one chip per companion on phones (≤720 px, 3+ companions); party panel ≤34% of a 360×740 viewport. Titan Wall already shows in the HUD status list.
- Task 8: CHANGELOG [Unreleased] is extended here only.

## Rulings (decisions made on the owner's behalf)

- Ruling: damagePlayer hook order = Titan Wall immunity, then Stoneskin block, then Sanctuary floorOne clamp — immunity must not burn a Stoneskin charge — cost: none if wrong beyond a wasted block.
- Ruling: floor-long allies use `floorLong: true` (turnsLeft ignored, never decremented) instead of turnsLeft Infinity — Infinity becomes null in JSON saves — cost: none.
- Ruling: Task 5 implementer must make the bag UI render inventory.length slots (not a fixed 12) — Deep Pockets is useless otherwise — cost: small UI change in T5.
- Ruling: enemy statuses tick before the enemy acts, so N turns = N-1 actions; kit tasks (3-5) pass N+1 for blind/taunted/stun-like effects that the spec states as "N turns" of enemy behaviour — matches the spec's player-visible meaning — cost: effects one turn longer than intended if wrong.
- Ruling: "Tier V mushrooms last the floor" = floorLong, cleared on next floor (no generation change) — spec says "the floor" — cost: none.
- Ruling: CHANGELOG is extended in Task 8 only (plan puts it there) — cost: none.
- Ruling: Stoneskin must not be consumed by burn/poison/bleed ticks (spec: "blocks the first hit") — not fixed yet: see "Fix still owed" below — cost: one wasted charge per floor until then.

## Fix still owed (not yet done)

- **Stoneskin is consumed by burn/poison/bleed ticks.** The spec says it blocks the first *hit*. `stoneskinBlock` is called inside `damagePlayer`, which DoT ticks also call. Fix: only consume a charge for direct hits (pass a flag from the enemy melee/ranged paths, or skip when `lastAttacker` is a DoT).

## Small leftovers from the task reviews (none blocks play)

- T1: ult handler lookup duplicated (companions.js:271-275); golem 5-turn test thin + combined assert in companionShops.mjs; skill/ult desc numbers written by implementer — kit tasks must make code match the desc text; Chompers spit chance 10/20 not in data fields (resolved in Task 5).
- T2: Necromancer Army of the Dead removes owned risen allies + Bone Armor counts them (skillActions.js:388/651) (resolved in Task 5); Sanctuary heal bypasses healPlayer (undocumented choice); ranged/telegraph enemies ignore taunt (Intercept copy fixed in Task 3); sanctuary circle ignores fog (render.js:445); ally with no timer option silent; Titan Wall not on HUD (resolved in Task 3); launchRun reset test weak.
- T3: Soulbloom ignores ult mods (companionKits.js:345/371) -> carried to Task 6 (gear ult mods must have an effect on every kit ultimate); shockwave stuns unaware foes; Mending Dust skillMod test monkey-patched; revealed-wall render scan per frame; Flare floor-start cd reset uncommented.
- T4: Murder of Crows gauge reset (resolved in Task 4 fix round); nyx auto-ult test trivially true; peck/nine-shadows tests don't check nearest-first; double isBoss guard; frenzy kill reaping untraced.
- T4 fix: report's 66 PASS count looks stale (should be 67); no guard if mods.extra undefined.
- T5: Jackpot ranks boss above elite (design call to confirm); Jackpot ignores mods.extra (no duration — undocumented); fungal rise misses kills by another source's final poison tick; below-T5 mushroom floor-clear test passes trivially; Task 3 reflect test tolerance widened inside Task 5; greedy gold chase can drift from the player pile by pile.

## Interfaces as built (from the task reports)

### Task 2
#### Interfaces (exactly as produced, on the engine)
- `personalityOf(c) -> string`: `COMPANION_DB[c.cid].personality`, default `'steady'`.
- `huntRange(c) -> number`: `0` for guardian and skittish, otherwise `COMPANION_HUNT_RANGE` (2).
- `retreatAt(c) -> number`: `0.5` for skittish, otherwise `0.3`.
- `enemyBlindMiss(enemy) -> boolean`: true if the enemy has `'blind'`. Shows "MISS" and logs `"<name> swings blindly and misses."`. Called in the player melee path before `tryAvoidAttack`, and at the top of `enemyHitsCompanion`, so blind also stops hits on companions (taunt, near-companion and bodyguard hits). It does not cover ranged shots, which matches "melee attack misses".
- `markPct(enemy) -> number`: 0 if the enemy is not marked, otherwise the status's `pct`, defaulting to 10. Also exported as `MARK_DEFAULT_PCT = 10`. `applyDamageToEnemy` multiplies by `1 + pct/100` next to `cursed`. Apply it with `applyStatus(e, 'marked', turns, { pct })`.
- `tauntTarget(enemy) -> companion|null`: reads `'taunted'` with `{ by: cid }`. Returns that companion only if it is standing, Chebyshev 1 from the enemy, and `hasClearLine`, the same rules as `companionInReach`. In `runEnemyAction` it runs just before the `nearCompanion` line: if it returns a companion, the enemy calls `enemyHitsCompanion(enemy, taunter)` and returns. Otherwise the enemy acts normally, so a downed or missing Golem leaves no stuck AI.
- `isPlayerImmune() -> boolean`: `player.titanWall > 0`.
- `tickTitanWall()`: decrements `player.titanWall`. Called once per player turn in `tickFieldEffects` (end-of-turn tick, after the enemy phase), next to `immuneTurns`. `titanWall = N` therefore blocks N enemy phases. `launchRun` sets `player.titanWall = 0`. The field lives on `player`, so it round-trips through saves and keeps ticking across floor changes.
- `addSanctuary(x, y, turns, opts) -> zone`: pushes `{ x, y, r: 3, turns, sanctuary: true, healPct: opts.healPct ?? 10, floorOne: !!opts.floorOne, source? }` into `this.zones`. It saves through the existing `zones` serialization.
- `inSanctuary(o, floorOneOnly = false) -> boolean`: Chebyshev distance `<= r` from any live sanctuary zone. With `floorOneOnly`, only zones with `floorOne` count.
- `tickSanctuary(z)`: heals the player `ceil(maxHp * healPct/100)` if inside, and removes one debuff, checking in the order burn, poison, bleed, chill, stun, cursed. It also heals standing companions inside by the same percentage. `tickFieldEffects` calls it for `z.sanctuary` zones, decrements `turns`, and skips the enemy-damage loop, so sanctuaries never hurt enemies.
- `addRisenAlly({ x, y, name, icon, color, atk, turnsLeft, owner, floorLong = false }) -> ally|null`: returns `null` if `!isFreeSpawnTile(x, y)`. Otherwise it pushes `{ type: 'summon', risen: true, owner, name, icon, color, atk, x, y, visualX, visualY, hitFlash, knockX, knockY }` with either `turnsLeft` or `floorLong: true` (and no `turnsLeft`). The `updateAllies` summon branch now skips the countdown when `a.floorLong` is set. All summons are already dropped by `generateLevelInner`, which keeps only pets and companions, so floor-long allies die with the floor. (Ruling: Tier V mushrooms last only the current floor, so no change was needed.)
- `ownedSummons(cid) -> ally[]`: summons whose `owner === cid`.


### Task 3
#### Interface: auto-fire predicate
`companionAutoUlt(c) -> boolean` on the engine (switch on c.cid; default = aware foe in view within 4, i.e. the old rule for wolf/drake and later kits). companionTurn calls it when gauge is full and manual ults are off. Later tasks add a `case` for their cid.


### Task 5
#### Interfaces added (engine)
`applyDeepPockets()`, `standingWithPassive(pid)`, `companionKillKit(enemy)`, `companionFetchGold(c)`, `companionDevour(c)`, `ultJackpot(c, mods)`, `companionKnockedDownKit(c)`, `sporelingRoom()`, `companionBloom(c)`, `ultFungalBloom(c, mods)`, `companionFungalRise(enemy)`, `dropLootAt(x, y, forcedRarity = null)`. Run save: `bagBonus`. Companion fields (plain JSON): `devoured`, `devouredFloor`, `fungalTurns`, `fungalMult`.


### Task 4 notes
#### Notes
- Nine Shadows: companionAttack adds 10 gauge per hit, so the ultimate sets the gauge to 0 afterwards (T5: kills*10, capped at GAUGE_MAX). Taunted foes for Shadow Swap are the aware foes adjacent to the player before the swap.
- Murder of Crows has no strike, so gear `mult` > 1 adds a bonus peck (companionAttack with mult-1) per foe; nothing extra at mult 1. extra lengthens blind, statuses applied to affected foes.
- Frenzy: flag lives on the blind status; 50% per blind attack, hits a random adjacent enemy for enemyAttackPower via applyDamageToEnemy; with no neighbour it just misses. Applies to blind attacks on companions too.
- Tests were written alongside the implementation, not strictly before (no separate red run).

