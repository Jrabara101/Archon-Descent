# Phase 1 — Core Numbers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Archon's Descent's stat, damage, XP and enemy-scaling math with the approved
class-specific, ratio-mitigated, level-50 system so players keep pace with deep floors.

**Architecture:** All formulas move into one pure, engine-free module `src/game/progression.js`,
unit-tested with `node:test` and tuned by a balance test that simulates a run. The engine (mixins
in `src/game/*.js`) stops mutating `baseAtk` / `maxHp` and instead derives stats from class, level,
hub ranks, gear, run modifiers and buffs on demand. Engine behavior is verified with Playwright
scripts against the dev server (`window.game`).

**Tech Stack:** plain ES modules, React 18 + Vite 6, `node:test`, `playwright-core` driving system
Chrome.

**Spec:** `docs/superpowers/specs/2026-12-03-progression-skills-overhaul-design.md` (§5.1–5.4,
§5.7 fixes, §5.9 rescale of the two existing hub upgrades, §5.10 autosave). Phases 2–5 and the
v2.3.0 release get their own plans.

## Global Constraints

- **Commits:** the owner asked for no commits yet. Every "Commit" step below means *stage and
  describe the commit in the task report*; run `git commit` only after the owner says so.
- **Verification:**
  - `node --check src/game/<file>.js` on every engine file touched.
  - `npx vite build` must succeed.
  - `node --test tests/*.test.mjs` must pass.
  - Playwright scripts run against `npx vite --port 5173`, using `executablePath:
    'C:/Program Files/Google/Chrome/Application/chrome.exe'`, in the style of `tests/critical.mjs`.
  - Kill vite servers afterwards.
- **Test floors:** floors where `level % 4 === 0` are merchant camps and `level % 5 === 0` are
  guardian arenas; avoid them when testing normal floors.
- **Writing JS:** files containing regex or escaped quotes are written with the Write/Edit tools,
  never Bash heredocs.
- **Moving code:** carry existing logic over verbatim. The e515f9c split silently dropped methods,
  so grep that no method disappears.
- **Starting stats (verbatim from spec):**

  | Class | HP | MP | ATK | DEF |
  |---|---|---|---|---|
  | warrior | 150 | 100 | 18 | 10 |
  | mage | 80 | 100 | 15 | 0 |
  | rogue | 100 | 50 | 12 | 0 |
  | paladin | 115 | 50 | 9 | 4 |
  | necromancer | 75 | 110 | 13 | 0 |
  | ranger | 100 | 50 | 13 | 0 |

- **Growth per level:**

  | Class | HP | MP | ATK | DEF |
  |---|---|---|---|---|
  | warrior | +10 | +10 | +5 | +8 |
  | mage | +8 | +15 | +9 | +7 |
  | rogue | +5 | +10 | +15 | +7 |
  | paladin | +15 | +25 | +5 | +10 |
  | necromancer | +12 | +15 | +12 | +7 |
  | ranger | +8 | +15 | +15 | +4 |

- **Mage** starts with an off-hand `{ id: 's3', name: 'Magical Shield', type: 'shield', rarity:
  'common', statBonus: 10, icon: '🔮' }`.
- **Damage formula:** `mitigation = min(0.75, DEF / (DEF + 100))`; the hit is
  `ATK × (1 − mitigation) × multipliers × random(0.9, 1.1)`, rounded once, minimum 1. Crit stays ×2,
  sneak stays ×3 / ×4.5.
- **Max level:** 50.
- **Hub per rank:** Titan Physiology +15 max HP, Ancestral Strength +3 ATK.
- **Pace targets:** level 9–11 at depth 10; level 18–22 at depth 20; level 28–32 at depth 40.
- **Hits-to-kill targets** (at the pace level for each depth):

  | Fight | Player hits to kill | Enemy hits to kill a glass class (mage, rogue, necromancer, ranger) | …to kill a tank (warrior, paladin) |
  |---|---|---|---|
  | Normal enemy | 2–4 | 6–8 | 12–16 |
  | Elite | 5–7 | 4–6 | 9–12 |
  | Guardian | 15–25 | 3–5 | 7–10 |

- **No status effects in the damage formula:** burn, poison and hazards ignore DEF.

## Review Focus

1. **Resuming a v2.2.2 autosave mid-run.** Expect the run to continue at the same level with stats
   recomputed under the new rules, no `NaN`, and HP/MP clamped to the new maximums. Pinned in
   Task 7.
2. **A max-HP loss** (Curse shrine, Bloodlust mutator) when current HP exceeds the new maximum.
   Expect HP clamped and never negative or `NaN`. Pinned in Task 3.
3. **One huge XP gain** (guardian kill) at level 48–49. Expect leveling to stop at 50 with no
   infinite loop, `pendingTalents` counting only real level-ups, and the XP bar showing full at the
   cap. Pinned in Tasks 1 and 3.
4. **Enemy DEF of 0 vs very high** (armored affix + tank guard), and warded enemies. Expect at least
   1 damage and wards still returning 0. Pinned in Task 4.
5. **The Mage's new Magical Shield** being unequipped, sold, enchanted at the Anvil or fused. Expect
   it to behave like any other shield and DEF to drop when it's removed. Pinned in Task 3.

---

### Task 1: Pure progression module (stats, XP, damage)

**Files:**
- Create: `src/game/progression.js`
- Test: `tests/progression.test.mjs`

**Interfaces:**
- Produces:
  - `CLASS_BASE_STATS: Record<string, {hp, mp, atk, def}>` and
    `CLASS_GROWTH: Record<string, {hp, mp, atk, def}>`, with values from Global Constraints.
  - `MAX_LEVEL = 50`
  - `xpToNext(level: number): number`. Returns `Infinity` at `level >= MAX_LEVEL`. The curve
    constants are placeholders until Task 2 fits them.
  - `levelStats(classType: string, level: number): {maxHp, maxMp, atk, def}`. Returns base +
    growth × (level − 1); `level` is clamped to `[1, MAX_LEVEL]`.
  - `DEF_K = 100`, `MITIGATION_CAP = 0.75`, `mitigation(def: number): number`.
  - `computeHit(atk: number, def: number, opts?: { mult?: number, rng?: () => number, variance?:
    boolean }): number`. Integer, at least 1. Variance is `0.9 + rng() * 0.2` when
    `variance !== false`.
  - `HUB_PER_RANK = { vitality: { stat: 'maxHp', value: 15 }, power: { stat: 'atk', value: 3 } }`
  - `sumModifiers(mods: Array<{id, stat, type: 'flat'|'pct', value}>, stat: string): {flat:
    number, pct: number}`
  - `derivePlayerStats({ classType, level, hub: {vitality, power}, gear: {atk, def}, modifiers,
    buffs: {atkPct, defPct} }): {maxHp, maxMp, atk, def}`. Order: level stats → + hub flat → + gear
    flat → + modifier flat → × (1 + summed pct / 100) → round → clamp at ≥ 1 (≥ 0 for def).

- [ ] **Step 1: Write the failing tests** in `tests/progression.test.mjs`:
  - `levelStats matches the spec tables`:
    - `levelStats('warrior', 1)` deep-equals `{maxHp:150, maxMp:100, atk:18, def:10}`.
    - `levelStats('ranger', 10)` deep-equals `{maxHp:172, maxMp:185, atk:148, def:36}`.
    - `levelStats('rogue', 99)` equals `levelStats('rogue', 50)`.
  - `mitigation is ratio-based and capped`:
    - `mitigation(0) === 0`
    - `mitigation(100) === 0.5`
    - `mitigation(10000) === 0.75`
  - `computeHit floors at 1 and applies variance once`:
    - `computeHit(100, 100, {variance:false}) === 50`
    - `computeHit(1, 10000, {variance:false}) === 1`
    - `computeHit(100, 0, {rng:() => 0}) === 90`
    - `computeHit(100, 0, {rng:() => 0.999999}) === 110`
    - `computeHit(100, 0, {mult:2, variance:false}) === 200`
  - `xpToNext grows and stops at the cap`:
    - strictly increasing for levels 1–49
    - `xpToNext(50) === Infinity`
  - `derivePlayerStats layers flat then pct`:
    - Mage level 1, hub `{vitality:2, power:1}`, gear `{atk:6, def:10}`, modifiers
      `[{id:'t',stat:'maxHp',type:'pct',value:20}]`, buffs `{atkPct:25, defPct:0}`.
    - `maxHp === Math.round((80 + 30) * 1.2) === 132`
    - `atk === Math.round((15 + 3 + 6) * 1.25) === 30`
    - `def === 10`
  - `sumModifiers adds percents, never multiplies`: two `+20` pct maxHp mods give `{flat:0,
    pct:40}`.

- [ ] **Step 2: Run `node --test tests/progression.test.mjs`.** Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/game/progression.js`** with the interfaces above.
  - Pick a polynomial curve, `xpToNext(level) = Math.round(XP_A * level ** XP_P)`, starting with
    `XP_A = 60` and `XP_P = 1.6`; Task 2 refits both.
  - Import nothing from engine modules, so the file stays testable in Node.

- [ ] **Step 4: Run `node --test tests/progression.test.mjs`.** Expected: all PASS.

- [ ] **Step 5: Commit** (staged, per Global Constraints): `feat(progression): pure stat, XP and damage module`

### Task 2: Balance simulation, enemy growth, gear and hazard scaling

**Files:**
- Modify: `src/game/progression.js`
- Create: `scripts/sim-progression.mjs` (prints tables), `tests/progression.balance.test.mjs`,
  `tests/measureFloors.mjs` (Playwright measurement)

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:
  - `ENEMY_GROWTH = { hp, atk, def, xp }`: per-depth additive growth on each enemy type's base stats.
  - `scaleEnemy(base: {hp, atk, def, xp}, depth: number): {hp, atk, def, xp}`: integers.
  - `ELITE_MULT = { hp: 1.7, atk: 1.35, xp: 2.2 }`
  - `BOSS_MULT = { hp, atk, def, xp }`
  - `gearStatBonus(depth: number, rarityMult: number): number`: integer. Starting gear is not
    scaled.
  - `hazardScale(depth: number): number`: multiplier on hazard base damage, `hazardScale(1) === 1`.
  - `FLOOR_MODEL = { enemiesPerFloor, avgBaseXp, avgBase: {hp, atk, def}, eliteChance(depth) }`:
    measured values.
  - `paceLevelAtDepth(depth: number, opts?: { xpBonusPct?: number }): number`: simulated level.

- [ ] **Step 1: Measure real floors.** Write `tests/measureFloors.mjs`:
  - On the dev server, `startGame('warrior')`.
  - For depths `[2,3,6,7,9,11,13,14,17,18,22,23]`, call `generateLevel()` with `game.level` set,
    10 times each.
  - Print the mean enemy count, mean of each enemy's pre-depth base HP / ATK / DEF / XP, and the
    elite share.
  - Get pre-depth bases by temporarily setting `game.level = 0` while spawning, the same trick
    `spawnNextEndlessWave` uses (`generation.js:773`).

  Run it and copy the numbers into `FLOOR_MODEL`.

- [ ] **Step 2: Write the failing balance tests** in `tests/progression.balance.test.mjs`, using
  `computeHit(..., {variance:false})`. The player's ATK/DEF is `levelStats` + `gearStatBonus(depth,
  1.5)` for weapon and armor at the pace level. Assertions:
  - `paceLevelAtDepth(10)` is in `[9, 11]`, `paceLevelAtDepth(20)` in `[18, 22]`,
    `paceLevelAtDepth(40)` in `[28, 32]`.
  - At depths `[5, 10, 20, 30, 40]`, for every class:
    - Player hits to kill a normal enemy, an elite and a guardian are inside the target table
      ranges. Use the median across classes for the "player hits" row.
    - Enemy hits to kill the player are inside the glass or tank range for that class.
  - Anti-goal guards, every class and depth:
    - A normal enemy's hit is at least 3% of the player's max HP (nobody is immune).
    - A normal enemy needs at least 3 hits to kill the player (no one-shots).

- [ ] **Step 3: Run `node --test tests/progression.balance.test.mjs`.** Expected: FAIL.

- [ ] **Step 4: Fit the constants.** Implement `scaleEnemy`, `gearStatBonus`, `hazardScale` and
  `paceLevelAtDepth`, then tune `XP_A`, `XP_P`, `ENEMY_GROWTH`, `BOSS_MULT`, and if necessary
  `DEF_K` / `MITIGATION_CAP`, until the tests pass.
  - `scripts/sim-progression.mjs` prints level-by-depth and the hits-to-kill tables for each class,
    to guide tuning: `node scripts/sim-progression.mjs`.
  - If one class cannot hit its range without breaking the others, stop and report that class and
    the numbers. Do not change class growth; it is owner-set.

- [ ] **Step 5: Run `node --test tests/*.test.mjs`.** Expected: all PASS. Paste the final
  `sim-progression` table into the task report.

- [ ] **Step 6: Commit** (staged): `feat(progression): fitted XP curve and enemy/gear/hazard scaling`

### Task 3: Derived player stats in the engine

**Files:**
- Modify:
  - `src/game/run.js:49-103` (player init, class setup, hub ranks; `applyMutatorEffects` around
    lines 156–162)
  - `src/game/items.js:5-30` (`checkLevelUp`), `items.js:88-93` (stat talents),
    `items.js:483-497` (`getPlayerAttack` / `getPlayerDefense`), plus the equip/unequip paths
  - `src/game/combat.js:932-935` (Blood Altar), `combat.js:1009-1012` (Curse shrine)
  - `src/game/core.js:367-371` (`getCritChance` stays level-based; leave it as is)
  - `src/game/data.js:375` (`CLASS_INFO` stats for the Warrior)
- Test: `tests/stats.mjs` (Playwright)

**Interfaces:**
- Consumes: `derivePlayerStats`, `levelStats`, `xpToNext`, `MAX_LEVEL`, `CLASS_BASE_STATS`,
  `HUB_PER_RANK` (Task 1).
- Produces (engine methods other phases will call):
  - `player.modifiers: Array<{id: string, stat: 'maxHp'|'maxMp'|'atk'|'def', type: 'flat'|'pct',
    value: number}>`
  - `addPlayerModifier(mod)`: a duplicate id replaces the old entry, unless the id ends in `#n`,
    which allows stacking (Blood Altar uses `blood_altar#<count>`).
  - `removePlayerModifier(id)`
  - `getDerivedStats(): {maxHp, maxMp, atk, def}`
  - `refreshPlayerStats()`: writes `player.maxHp` / `player.maxMp` from the derived stats and clamps
    `hp`/`mp` into `[0, max]`.
  - `getPlayerAttack()` and `getPlayerDefense()` keep their names and return the derived values;
    relic and mutator multipliers stay inside `getPlayerAttack`.
- Battle Cry feeds `buffs.atkPct` / `buffs.defPct` (value set in Task 6). The forge bonus and other
  existing multipliers stay where they are.

- [ ] **Step 1: Write the failing Playwright test** `tests/stats.mjs`, with these assertions:
  - For each class, after `startGame(cls)` with hub ranks 0:
    - `getDerivedStats()` matches `levelStats(cls,1)` plus starting gear.
    - The Mage's `getPlayerDefense() === 10`, and `equipped.shield.name === 'Magical Shield'`.
  - Hub `vitality:2, power:1`: the Warrior's `maxHp === 180` and `getPlayerAttack() === 25`.
  - Set `player.xp = 10**9` and call `checkLevelUp()`: `player.lvl === 50` and
    `player.pendingTalents === 49`. The HUD's `xpNeeded` is finite and `xp` equals it.
  - Pick the `vitality` talent on a level-1 Warrior: `maxHp === 180` (+20%).
  - Use the Curse shrine twice at full HP: `maxHp` is −40%, and `hp <= maxHp` with `hp > 0`.
  - Unequip the Mage's shield: `getPlayerDefense() === 0`. Re-equip it: back to 10.
  - Grep check: `grep -n "player\.\(baseAtk\|baseDef\)" src` returns nothing, and
    `grep -n "player.maxHp\s*[+-]=" src` returns nothing.

- [ ] **Step 2: Run** `node tests/stats.mjs` against the dev server. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - **Player init:** sets `lvl:1, xp:0, xpNeeded: xpToNext(1), modifiers: []` and drops
    `baseAtk`/`baseDef`. The class `if` chain keeps only gear, cooldowns and `baseFov`. Add the
    Mage shield. Call `refreshPlayerStats()` and fill HP/MP.
  - **Level-up:** loops while `xp >= xpNeeded && lvl < MAX_LEVEL`, sets `xpNeeded = xpToNext(lvl)`,
    calls `refreshPlayerStats()`, and refills HP/MP. At the cap, set `xp = xpNeeded` so the bar
    reads full and the loop can't repeat.
  - **Stat talents become modifiers:** `vitality` → `+20` pct maxHp, `focus` → `+30` pct maxMp,
    `strength` → `+25` pct atk.
  - **Blood Altar** → `+10` pct atk (stacking id).
  - **Curse shrine and Bloodlust** → `-20` pct maxHp each (stacking ids).
  - **Equip/unequip** call `refreshPlayerStats()`.
  - **`CLASS_INFO.warrior`** becomes `hp:150, mp:100, atk:18, def:10`.

- [ ] **Step 4: Run** `node tests/stats.mjs`, `node --check` on the touched files, and `npx vite
  build`. Expected: PASS and a clean build.

- [ ] **Step 5: Commit** (staged): `feat(stats): derive player stats from class, level, hub, gear and modifiers`

### Task 4: Ratio damage formula in both directions

**Files:**
- Modify:
  - `src/game/combat.js:38-54` (`applyDamageToEnemy`)
  - `combat.js:126` (basic attack drops `- enemy.def`)
  - `combat.js:508` and `combat.js:550` (enemy hits)
  - the hazard `damagePlayer` calls at `combat.js:266, 321, 1125, 1136, 1226`
- Test: `tests/damage.mjs` (Playwright)

**Interfaces:**
- Consumes: `computeHit`, `hazardScale` (Tasks 1–2).
- Produces:
  - `applyDamageToEnemy(enemy, rawDmg)` now mitigates by `enemy.def` through `computeHit(rawDmg,
    enemy.def, { mult })`, where `mult` folds in the armored ×0.6, tank-guard ×0.7 and forge
    multipliers. The ward check still returns 0 first. Every skill inherits this unchanged.
  - Enemy-to-player hit: `damagePlayer(computeHit(enemy.atk, this.getPlayerDefense()))`.
    `damagePlayer` keeps its relic/mutator logic. Remove its `stoneheart` flat −2 and use ×0.9
    instead, since a flat value is meaningless at the new scale.
  - Hazards: `damagePlayer(Math.round(<existing base> * hazardScale(this.level)))`. Status ticks in
    `processStatuses` stay as they are, since they're already %-of-max-HP and ignore DEF.

- [ ] **Step 1: Write the failing test** `tests/damage.mjs`. Stub `Math.random = () => 0.5` (no
  variance, no crit) for the deterministic checks. Assertions:
  - An enemy with `def:100` hit by a basic attack with player ATK 100 loses exactly 50 HP.
  - The same enemy with the `armored` affix loses 30.
  - A warded enemy loses 0 and its ward is consumed.
  - An enemy with `def:0` and an attack of ATK 1 loses at least 1.
  - An enemy with `atk:200` hitting a player with DEF 100 deals exactly 100.
  - At depth 20 a trap deals `Math.round(base * hazardScale(20))`.
  - With `Math.random` restored, 200 basic hits on a `def:0` enemy at ATK 100 all land within
    `[90, 110]` (non-crit) or `[180, 220]` (crit).

- [ ] **Step 2: Run** `node tests/damage.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement** the changes listed in Interfaces.

- [ ] **Step 4: Run** `node tests/damage.mjs`, then the existing `tests/critical.mjs` and
  `tests/high.mjs`. Expected: all PASS.

- [ ] **Step 5: Commit** (staged): `feat(combat): ratio mitigation for player and enemy hits, depth-scaled hazards`

### Task 5: Wire enemy, boss and loot scaling into generation

**Files:**
- Modify:
  - `src/game/generation.js:851-860` (`spawnEnemy`)
  - `generation.js:691-720` (`spawnBoss`)
  - `generation.js:887-900` (`spawnChampion`)
  - `src/game/items.js:245` (Mimic)
  - `items.js:195`, `items.js:410`, `items.js:423` (item `statBonus`)
  - `src/game/combat.js:425` (boss minions), `combat.js:531` (Void Spawn)
- Test: `tests/scaling.mjs` (Playwright)

**Interfaces:**
- Consumes: `scaleEnemy`, `ELITE_MULT`, `BOSS_MULT`, `gearStatBonus` (Task 2).
- Each spawn site keeps its per-type base numbers and replaces its own `+ this.level * k` lines with
  one `scaleEnemy(base, this.level)` call. The elite and boss multipliers apply after it, followed by
  the existing ascension and early-guardian adjustments, in their current order.
- Items: `statBonus = gearStatBonus(this.level, <the item's existing rarity mult>)`. Unique
  legendaries use `u.statBonus + gearStatBonus(this.level, 1)`.

- [ ] **Step 1: Write the failing test** `tests/scaling.mjs`. Assertions:
  - At depth 17, every non-elite enemy's `maxHp/atk/def/xpReward` equals `scaleEnemy(<its type
    base>, 17)`. Expose the type bases via a `ENEMY_TYPE_BASES` table in `generation.js` so the test
    can read them through `window.game`.
  - The guardian at depth 20 equals `scaleEnemy` × `BOSS_MULT` for its biome base.
  - A generated rare weapon at depth 20 has `statBonus === gearStatBonus(20, <rare mult>)`.
  - The boss-rush, endless and ascension paths still spawn without errors (run `tests/medium.mjs`).

- [ ] **Step 2: Run** `node tests/scaling.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement** the wiring and extract `ENEMY_TYPE_BASES` (the numbers currently inline
  in `spawnEnemy`, moved verbatim).

- [ ] **Step 4: Run** `node tests/scaling.mjs` and `node tests/medium.mjs`. Expected: PASS.

- [ ] **Step 5: Commit** (staged): `feat(generation): enemies, guardians and loot scale through progression.js`

### Task 6: Existing-skill fixes and flat-bonus conversion

**Files:**
- Modify:
  - `src/game/skills.js` (the eight call sites listed below)
  - `src/game/items.js:485, 495` (Battle Cry, now a buff in `derivePlayerStats`)
  - `src/game/guideData.js:` `CLASS_SKILL_GUIDES` descriptions
- Create: `SKILL_TUNING` export in `src/game/data.js`. Phase 3 folds it into the skill registry.
- Test: extend `tests/guideData.test.mjs`; create `tests/skills.mjs` (Playwright)

**Interfaces:**
- Produces: `SKILL_TUNING`, with these exact values:

| Key | Value | Replaces |
|---|---|---|
| `battleCryPct` | 25 (ATK and DEF %) | +4 / +4 |
| `fireballMult` | 2 × **full ATK** | 2 × base ATK |
| `frostNovaMult` | 0.8 × **full ATK** | 0.8 × base ATK |
| `holyStrikeMult` | 1.4 | ATK + 6 |
| `layOnHandsPct` | 30 (% max HP; Sacred Vigor 45) | flat 35 / 53 |
| `poisonBladeMult` | 1.3 | ATK + 5 |
| `drainLifeMult` | 1.5 | ATK + 10 |
| `piercingShotMult` | 1.3 | ATK + 6 |
| `snareTrapMult` | 1.4 | ATK + 8 |
| `deathMarkMult` | 3.3 | (ATK + 15) × 3 |
| `skeletonAtk` | `6 + 0.4 × getPlayerAttack()` | 6 + level |

- [ ] **Step 1: Write the failing tests.**
  - `tests/guideData.test.mjs`: Lay on Hands' description contains `30% of max HP`; no description
    contains `ATK+`.
  - `tests/skills.mjs`, with `Math.random = () => 0.5`:
    - The Mage's Fireball on a `def:0` dummy deals `Math.round(getPlayerAttack() * 2)`.
    - Lay on Hands heals `Math.round(maxHp * 0.30)`.
    - Battle Cry raises `getPlayerAttack()` by 25%.
    - A raised skeleton's `atk === Math.round(6 + 0.4 * getPlayerAttack())`.

- [ ] **Step 2: Run both tests.** Expected: FAIL.

- [ ] **Step 3: Implement.**
  - Replace each listed expression with its `SKILL_TUNING` value.
  - Update the matching `CLASS_SKILL_GUIDES` description text, for example "ATK×1.4" in place of
    "ATK+6".

- [ ] **Step 4: Run** `node --test tests/*.test.mjs` and `node tests/skills.mjs`. Expected: PASS.

- [ ] **Step 5: Commit** (staged): `fix(skills): weapon-aware mage spells, %-based heals, multiplier skill bonuses`

### Task 7: Autosave v3 and old-save resume

**Files:**
- Modify: `src/game/run.js:431-447` (`serializeRun`), `run.js:473+` (`resumeRun`)
- Test: `tests/saves.mjs` (Playwright)

**Interfaces:**
- Consumes: `refreshPlayerStats`, `addPlayerModifier`, `xpToNext` (Tasks 1 and 3).
- `serializeRun` writes `v: 3`; `player.modifiers` already travels inside `player`.
- `resumeRun` on `v === 2`:
  1. Delete `player.baseAtk` and `player.baseDef`.
  2. Set `player.modifiers = []`.
  3. Re-add stat-talent modifiers from `talents`, as in Task 3.
  4. Set `xp = 0` and `xpNeeded = xpToNext(lvl)`, with `lvl` clamped to 50.
  5. Call `refreshPlayerStats()`, then clamp `hp`/`mp`.
  6. Log once to the message log: "Your saved run was updated to the new stat system."

  Blood Altar and Curse effects from v2 runs are not reconstructed (their effect was already folded
  into the old numbers); this is accepted.

- [ ] **Step 1: Write the failing test** `tests/saves.mjs`.
  - Inject a captured v2 autosave JSON: Warrior, `lvl 12`, `baseAtk 32`, `maxHp 230`, `hp 50`,
    talents `['vitality']`. Then call `resumeRun()`. Assertions:
    - `player.lvl === 12`
    - `player.xp === 0`
    - `player.maxHp === Math.round(levelStats('warrior',12).maxHp * 1.2)`
    - `0 < player.hp <= player.maxHp`
    - `'baseAtk' in player === false`
    - no page errors
  - A save written after the change reloads with `v === 3` and identical derived stats.

- [ ] **Step 2: Run** `node tests/saves.mjs`. Expected: FAIL.

- [ ] **Step 3: Implement** the migration described in Interfaces.

- [ ] **Step 4: Run** `node tests/saves.mjs`. Expected: PASS.

- [ ] **Step 5: Commit** (staged): `feat(saves): autosave v3 with v2 stat migration`

### Task 8: Full regression and playtest pass

**Files:**
- No new code. Fix anything found in the task that owns it.

- [ ] **Step 1: Run the full suite.**
  - `npx vite build`
  - `node --test tests/*.test.mjs`
  - Each Playwright suite against the dev server: `critical`, `high`, `medium`, `low`, `fuzz`,
    `pickup`, `howToPlay`, `landscapeLayout`, `phase3`, plus the new `stats`, `damage`, `scaling`,
    `skills`, `saves`.

  Expected: all PASS with no page errors.

- [ ] **Step 2: Scripted playtest.**
  - For each class, play depths 1–12 using `window.game` helpers: auto-walk, fight, descend.
  - Record level at depths 5 and 10, damage taken per normal hit, and hits to kill.
  - Compare against the pace and hits-to-kill targets, and screenshot the HUD at depth 10.

  Expected: inside targets, or the deviations listed in the report.

- [ ] **Step 3: Report.** Include the sim table, playtest numbers, test results, and the list of
  staged commits waiting for the owner's go-ahead.
