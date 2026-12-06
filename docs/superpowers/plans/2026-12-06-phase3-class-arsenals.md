# Phase 3: Remaining 5 Class Arsenals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the remaining 25 Class Arsenal items (Paladin, Mage, Rogue, Necromancer, Ranger — 3 main-hand + 2 off-hand each, Tiers I–V) so all 6 classes have a complete 5-item Hub Arsenal and Merchant Armory shelf, with every Tier III effect, Tier IV class-skill modifier, and Tier V on-kill signature active across melee, ranged, and spell kills.

**Architecture:** All 30 Class Arsenal items live in `src/game/arsenalData.js`. Shared runtime hooks live in `src/game/core.js` (`crit_bonus`), `src/game/combat.js` (`soul_heal` on off-hand, `mana_on_kill`, and generalized `triggerArsenalOnKill` in `checkEnemyDeaths` for `explode`/`healHp`/`healMp`/`cdRefund` across melee, ranged, and spell kills), `src/game/skills.js` (`bonusPowerPct`, `bonusHealPct`, `bonusMp` in `useSlot`), and `src/game/skillActions.js` (shared `applyArsenalSkillStatus` helper). `HubArsenal.jsx` already renders `arsenalFor(cls)` per tab, automatically replacing all five `"Coming soon"` placeholders.

**Tech Stack:** Vanilla ES modules (`src/game/`), React 18 + Vite 6 (`src/pages/`), Node `node:test` (`tests/*.test.mjs`), Playwright browser scripts (`tests/*.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-06-companions-shops-arsenal-design.md` (Section 8 & Section 13 Phase 3)

## Global Constraints

- Exact 30 item names from Spec §8 across all 6 classes (`warrior`, `paladin`, `mage`, `rogue`, `necromancer`, `ranger`), 3 `'weapon'` + 2 `'shield'` each, Tiers I–V.
- Unlock costs in `[100, 150]` Souls; Tiers II–V reuse `TIER_COSTS`; Merchant Armory prices reuse `armoryPrice(tier)`.
- Every Tier IV `skillMod.skill` must reference a real skill in `SKILL_DB` belonging to that item's exact class.
- Arsenal items remain excluded from Anvil Fuse (`!it.arsenalId`) and Chompers' Devour (`!it.arsenalId`).
- Do not bump `GAME_VERSION` (`2.3.0`); extend `CHANGELOG.md` under `[Unreleased]` only.
- Never stage `.claude/settings.json` or pre-existing untracked docs/images.

## Review Focus

1. **Ranged (Ranger) and spell (Mage/Necro/Paladin/Rogue) kills triggering Tier V `onKill`:** Moving `arsenalOnKill` into `checkEnemyDeaths` must trigger `explode`, `healHp`, `healMp`, and `cdRefund` on melee, ranged shot, and skill kills without recursing infinitely when `explode` kills a neighbouring enemy (tested in Task 2).
2. **`arsenalOnKill` `cdRefund` clamping:** Reducing cooldowns across `skillCooldown`, `skillCooldown2`, `skillCooldown3`, and `ultimateCooldown` must never go below `0` and must leave ready (`0`) slots at `0` (tested in Task 2).
3. **`bonusPowerPct` / `bonusHealPct` / `bonusMp` on refused skills:** When a skill returns `false` (no target in range / blocked), `useSlot` must NOT apply `bonusHealPct` or `bonusMp` (tested in Task 2).
4. **Deferred projectile skills (`fireball`, `drain_life`):** `applyArsenalSkillStatus` must fire inside the projectile impact callback when the bolt hits, and `bonusPowerPct` must scale `ctx.power` inside the callback (tested in Task 2).
5. **Cross-class Armory isolation:** A Mage opening the Merchant must only be offered unlocked Mage arsenal items (never Warrior/Paladin items), and all 6 Hub Arsenal tabs must show 5 items with zero `"Coming soon"` placeholders (tested in Tasks 2 & 3).

---

### Task 1: All 30 Class Arsenal Definitions in `src/game/arsenalData.js`

**Files:**
- Modify: `src/game/arsenalData.js`
- Test: `tests/gearData.test.mjs`

**Interfaces:**
- Consumes: `SKILL_DB` (verified in tests) and existing `armoryPrice`, `arsenalFor` exports.
- Produces: `ARSENAL_DB` with 30 items (6 classes × 5 items: 3 `weapon`, 2 `shield`), each with `tiers[0..4]`, Tier III `enchant` or `uniqueEffect` (`fire|frost|poison` or `thorns|lifesteal|soul_heal|mana_on_kill|crit_bonus`), Tier IV `skillMod` (`{ skill, addStatus? | bonusPowerPct? | bonusHealPct? | bonusMp? }`), Tier V `onKill` (`{ kind: 'explode'|'healHp'|'healMp'|'cdRefund', pct?|amount?|turns? }`).

- [ ] **Step 1: Write failing unit tests in `tests/gearData.test.mjs`**

Expand the arsenal test to assert:
- All 6 classes (`warrior`, `paladin`, `mage`, `rogue`, `necromancer`, `ranger`) have exactly 5 items (`3` weapons, `2` shields) = 30 total unique ids.
- Every item name matches Spec §8 verbatim for all 6 classes.
- Every item has 5 tiers with monotonic `statBonus`, `unlockCost` in `[100, 150]`, Tier III has a valid `enchant` (`fire|frost|poison`) or `uniqueEffect` (`thorns|lifesteal|soul_heal|mana_on_kill|crit_bonus`), Tier IV has `skillMod` whose `skill` exists in `SKILL_DB` and belongs to `it.cls` with at least one valid modifier key (`addStatus`, `bonusPowerPct`, `bonusHealPct`, `bonusMp`), and Tier V has `onKill` with a valid `kind` (`explode|healHp|healMp|cdRefund`).

- [ ] **Step 2: Run `node --test tests/gearData.test.mjs` to verify it fails**

Run: `node --test tests/gearData.test.mjs`
Expected: FAIL because only Warrior's 5 items exist (25 missing).

- [ ] **Step 3: Add the 25 Paladin, Mage, Rogue, Necromancer, and Ranger items to `src/game/arsenalData.js`**

Generalize `mk(cls, slot, name, icon, unlockCost, tiers)` and add all 25 items matching Spec §8 names and real `SKILL_DB` skills for each class.

- [ ] **Step 4: Run `node --test tests/*.test.mjs` to verify pass**

Run: `node --test tests/*.test.mjs`
Expected: ALL PASS.

- [ ] **Step 5: Commit Task 1**

```bash
git add src/game/arsenalData.js tests/gearData.test.mjs
git commit -m "feat(arsenal): add 25 class arsenal items for Paladin, Mage, Rogue, Necromancer and Ranger"
```

---

### Task 2: Generalized Arsenal Runtime Hooks (`core.js`, `combat.js`, `skills.js`, `skillActions.js`)

**Files:**
- Modify: `src/game/core.js:373-381`
- Modify: `src/game/combat.js:55-85,290-360`
- Modify: `src/game/skills.js:76-94`
- Modify: `src/game/skillActions.js:15-55` + target hit loops (`holy_strike`, `fireball`, `frost_nova`, `chain_lightning`, `poison_blade`, `fan_of_knives`, `drain_life`, `curse_of_weakness`, `piercing_shot`, `multishot`, `rain_of_arrows`)
- Test: `tests/companionShops.mjs`

**Interfaces:**
- Consumes: `ARSENAL_DB` tier properties copied onto equipped items by `items.js` (`enchant`, `uniqueEffect`, `arsenalSkillMod`, `arsenalOnKill`).
- Produces:
  - `getCritChance()` adds `+10` per equipped `weapon`/`shield` with `uniqueEffect === 'crit_bonus'` (within existing `Math.min(60, crit)` cap).
  - `triggerArsenalOnKill(enemy)` called in `checkEnemyDeaths()` handling `explode` (guarded against cascade overflow via `enemy._lastHitDmg`), `healHp`, `healMp`, and `cdRefund` (clamped at `>= 0`).
  - `checkEnemyDeaths()` also honors `uniqueEffect === 'soul_heal'` on `equipped.shield` and `uniqueEffect === 'mana_on_kill'` on `equipped.weapon`/`equipped.shield` (+6 MP).
  - `useSlot(slot)` multiplies `power` by equipped `arsenalSkillMod.bonusPowerPct` before invoking action, and applies `bonusHealPct`/`bonusMp` only when `fired === true`.
  - `applyArsenalSkillStatus(g, skillId, enemy)` in `skillActions.js` applies `addStatus` for every equipped item matching `skillId`.

- [ ] **Step 1: Write failing Playwright tests in `tests/companionShops.mjs`**

Add checks testing real gameplay across the 5 new classes:
- **Cross-class Armory isolation (Review Focus #5):** As Mage with `ashwood_staff` (Mage) and `cinderjaw_greataxe` (Warrior) both unlocked, Merchant Armory offers only `ashwood_staff`.
- **Tier III off-hand `uniqueEffect`s:** `crit_bonus` raises `getCritChance()` by +10 (Stormglass Wand / Endless Quiver); `mana_on_kill` restores +6 MP on kill (Tome of Embers); `soul_heal` on `equipped.shield` restores 5% HP on kill (Reliquary Shield).
- **Tier IV `skillMod` across all 4 shapes (Review Focus #3 & #4):**
  - `addStatus`: Paladin `Dawnhammer` IV makes `holy_strike` apply `burn`; Mage `Frostspire Rod` IV makes `frost_nova` apply `stun`; Necro `Gravecaller Scythe` IV makes `drain_life` (projectile callback) apply `cursed`; Ranger `Thornbow` IV makes `piercing_shot` apply `poison`.
  - `bonusPowerPct`: Mage `Ashwood Staff` IV boosts `fireball` damage via `useSlot`.
  - `bonusHealPct` & `bonusMp` (and refused-skill guard): Mage `Orb of Stillness` IV restores +12 MP when `blink` fires, and grants 0 MP when `blink` returns `false` (no visible enemy); Paladin `Sunward Aegis` IV heals 15% HP when `divine_shield` fires.
- **Tier V `onKill` across ranged & spell kills (Review Focus #1 & #2):**
  - Ranger `Hunter's Crossbow` V ranged shot kill triggers `explode` onto adjacent enemy (no infinite loop when neighbour also dies!).
  - Rogue `Twinfang Daggers` V kill triggers `cdRefund` reducing active cooldowns by 1 (clamped at 0, ready slots stay 0).
  - Paladin `Dawnhammer` V kill triggers `healHp` (+8% max HP); Mage `Frostspire Rod` V spell kill triggers `healMp` (+10 MP).

- [ ] **Step 2: Run `node tests/companionShops.mjs` to verify new checks fail**

Run: `node tests/companionShops.mjs http://localhost:5175/`
Expected: Existing checks pass; new Phase 3 checks FAIL.

- [ ] **Step 3: Implement generalized Arsenal hooks in `core.js`, `combat.js`, `skills.js`, and `skillActions.js`**

1. `src/game/core.js`: In `getCritChance()`, add `for (const it of [this.equipped.weapon, this.equipped.shield]) if (it && it.uniqueEffect === 'crit_bonus') crit += 10;`.
2. `src/game/combat.js`:
   - In `applyDamageToEnemy`: record `enemy._lastHitDmg = dmg;` before returning `dmg`.
   - Remove the melee-only `if (!shot && enemy.hp <= 0 && dmg > 0)` `arsenalOnKill` block from `combatRound` and add `triggerArsenalOnKill(enemy)` called in `checkEnemyDeaths()` (with re-entrancy guard `if (this._arsenalSplash) return;` around `explode` splash only, so chain deaths can't cascade infinitely, while `healHp`/`healMp`/`cdRefund` run cleanly on any kill).
   - In `checkEnemyDeaths()`: extend `soul_heal` to also check `this.equipped.shield`, and add `mana_on_kill` (+6 MP) check for `[this.equipped.weapon, this.equipped.shield]`.
3. `src/game/skills.js`:
   - In `useSlot(slot)`: compute `arsenalPowerMult` from equipped `[weapon, shield]` `arsenalSkillMod` matching `id` (`bonusPowerPct`), pass `power: tierPower(tier) * arsenalPowerMult` into `action.call(...)`, and right after `if (!fired)` apply `bonusHealPct` and `bonusMp` from matching equipped `arsenalSkillMod`s.
4. `src/game/skillActions.js`:
   - Add helper `function applyArsenalSkillStatus(g, skillId, enemy)` checking `[g.equipped.weapon, g.equipped.shield]` for `mod && mod.skill === skillId && mod.addStatus`.
   - Call it in `shield_slam` (replacing inline loop), `holy_strike`, `fireball` (inside `cb`), `frost_nova`, `chain_lightning`, `poison_blade`, `fan_of_knives`, `drain_life` (inside `cb`), `curse_of_weakness`, `piercing_shot`, `multishot`, and `rain_of_arrows`.

- [ ] **Step 4: Run `companionShops.mjs`, `companions.mjs`, `skills.mjs`, `newSkills.mjs`, `ranger.mjs` to verify pass**

Run Playwright suites against `http://localhost:5175/`
Expected: ALL PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/game/core.js src/game/combat.js src/game/skills.js src/game/skillActions.js tests/companionShops.mjs
git commit -m "feat(arsenal): wire Tier III-V effects across melee, ranged shots and all class skills"
```

---

### Task 3: Hub Arsenal UI Verification, Guide/Changelog/What's New Copy & Full Suite

**Files:**
- Modify: `src/game/guideData.js:166-184`
- Modify: `src/game/data.js:12-16`
- Modify: `CHANGELOG.md:5-16`
- Test: `tests/menageriePage.mjs`, `tests/guideData.test.mjs`, `tests/version.test.mjs`

**Interfaces:**
- Consumes: All 30 items from `ARSENAL_DB` rendered automatically by `HubArsenal.jsx`.
- Produces: All 6 Hub Arsenal tabs verified with 5 items each (zero `"Coming soon"`), updated Guide/What's New/Changelog copy, and full green verification + build.

- [ ] **Step 1: Update tests in `tests/menageriePage.mjs` and `tests/guideData.test.mjs`**

- `tests/menageriePage.mjs`: Replace `Other classes say Coming soon` with a check cycling through all 6 class tabs (`warrior`, `paladin`, `mage`, `rogue`, `necromancer`, `ranger`), verifying every tab renders **5** `.hub-arsenal [data-arsenal]` items, zero `"Coming soon"` text, and unlocking a non-Warrior item (e.g., Mage `ashwood_staff`) sets Tier 1.
- `tests/guideData.test.mjs`: Assert the Companions / Merchant guide text reflects **all six classes** (not Warrior-only) for the Armory shelf.

- [ ] **Step 2: Run `guideData.test.mjs` and `menageriePage.mjs` to verify Guide test fails (RED)**

Run: `node --test tests/guideData.test.mjs`, `node tests/menageriePage.mjs http://localhost:5175/`
Expected: `guideData.test.mjs` FAILS on Warrior-only copy; `menageriePage.mjs` PASSES on all 6 tabs.

- [ ] **Step 3: Update Guide, What's New, and Changelog copy**

- `src/game/guideData.js`: Update Merchant Camp and Companions Armory points from "Warrior class gear" to "class Arsenal gear (five items per class across all six classes)".
- `src/game/data.js`: Update `CHANGELOG_ENTRIES` companion/armory line from "Warrior Armory shelf" to "a class Armory shelf for all six classes (30 items)" (keep `CHANGELOG_ENTRIES.length === 8`).
- `CHANGELOG.md`: Update `[Unreleased]` bullet to document all 30 Class Arsenal items across all 6 classes.

- [ ] **Step 4: Run full verification suite & production build**

1. Engine syntax checks (`src/game/*.js`)
2. All unit tests (`node --test tests/*.test.mjs`)
3. Playwright suites: `companionShops.mjs`, `menageriePage.mjs`, `companions.mjs`, `companionKits.mjs`, `companionHud.mjs`, `skills.mjs`, `newSkills.mjs`, `ranger.mjs`, `saves.mjs`, `critical.mjs`
4. Production build (`npm run build`)

- [ ] **Step 5: Commit Task 3**

```bash
git add src/game/guideData.js src/game/data.js CHANGELOG.md tests/menageriePage.mjs tests/guideData.test.mjs
git commit -m "docs(arsenal): update Hub tests, Guide, What's New and Changelog for all six class arsenals"
```
