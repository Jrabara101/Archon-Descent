# Phase 4: Arcane Anvil Rework & Element Reactions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rework the Arcane Anvil into the five-tab "upgrade" shop (Upgrade +1..+5, 8 Enchants on player weapon or companion collar, Fuse, Skill Swap, Revive) and wire all 4 cross-character Element Reactions (Shatter, Superconduct, Toxic Flare, Hemorrhage).

**Architecture:** Pure Anvil tables, costs, and reaction lookup rules live in a new zero-dependency module `src/game/anvilData.js`. Combat execution of the 5 new enchants, companion collar procs, bleed-on-move, and the 4 element reactions live in `src/game/combat.js` and `src/game/companions.js`. Shop/Anvil state mutations (`upgradeWeapon`, `enchantWeapon`, `enchantCompanionCollar`, `anvilSwapSkill`, `getAnvilOptions`) live in `src/game/items.js` with save persistence in `src/game/run.js`. The five-tab modal UI lives in `src/components/Modals.jsx` (and upgrade glow/suffix badge in `src/components/Hud.jsx`).

**Tech Stack:** Vanilla ES modules (`src/game/`), React 18 + Vite 6 (`src/components/`, `src/styles/`), Node `node:test` (`tests/*.test.mjs`), Playwright browser scripts (`tests/*.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-06-companions-shops-arsenal-design.md` (Section 10 & Section 13 Phase 4)

## Global Constraints

- Five Anvil tabs matching Spec §10: **Upgrade**, **Enchant**, **Fuse**, **Skill Swap**, **Revive**. The Anvil sells no weapons.
- Weapon upgrades go from `+1` to `+5`, rising gold cost, name suffix (`+1`..`+5`), visual glow, and increase Storm enchant arc count (`1 + upgradeLevel`).
- All 8 enchants (`fire` Ember, `frost` Rime, `poison` Venom, `storm` Storm, `bloodletter` Bloodletter, `radiant` Radiant, `void` Void, `gale` Gale) work on both the player's equipped weapon and any party companion's collar (`c.gear.collar`).
- All 4 Element Reactions (`Ember+Rime → Shatter`, `Storm+Rime → Superconduct`, `Venom+Ember → Toxic Flare`, `Bloodletter+Void → Hemorrhage`) trigger regardless of element order and work across player + companion hits.
- Arsenal items remain excluded from Anvil Fuse (`!it.arsenalId`), while Arsenal weapons CAN be upgraded `+1..+5` and enchanted.
- Full keyboard, GamepadNav, and touch (`>=44px` tap targets, zero horizontal overflow at `360x740` and `800x360`) support.
- Backward-compatible with existing run autosaves (missing `skillSwapCount`, `upgradeLevel`, or `c.gear.collar` default cleanly to `0` / `null`).
- Do not bump `GAME_VERSION` (`2.3.0`); extend `CHANGELOG.md` under `[Unreleased]` only.

## Review Focus

1. **Element reaction re-entrancy (e.g., Toxic Flare applying `burn` onto a poisoned neighbour):** `checkElementReaction` must guard against infinite mutual recursion (`_inReaction` / per-enemy reaction guard) while still allowing a reaction kill to trigger `checkEnemyDeaths()` cleanly (tested in Task 2).
2. **Gale wall-slam stun vs. Bosses and open tiles:** Gale knockback must shove non-bosses 1 tile away when free, stun 1 turn when blocked by a wall/solid tile, and never shove a boss into a wall or out of bounds (tested in Task 2).
3. **Bloodletter bleed-on-move lethality:** When a bleeding enemy dies from its extra movement bleed tick in `processEnemyAI`, it must not attack after dying and must be reaped cleanly by `checkEnemyDeaths()` (tested in Task 2).
4. **Companion collar enchant save/resume & downed guard:** A companion's `c.gear.collar` must survive `saveAutosave()` / `resumeRun()`, trigger on companion attacks (and combo into player reactions), and never fire while the companion is knocked down (tested in Task 2).
5. **Skill Swap validation & cooldown safety:** `anvilSwapSkill` must refuse unowned skills, wrong-class skills, duplicate active skills across slots, or insufficient gold; swapping a slot updates `loadout`, increments `skillSwapCount`, refreshes max cooldowns, and saves cleanly without leaving stale cooldowns above the new slot max (tested in Task 3).

---

### Task 1: Pure Anvil Data, Upgrade Curve, 8 Enchants & 4 Element Reactions (`src/game/anvilData.js`)

**Files:**
- Create: `src/game/anvilData.js`
- Test: `tests/anvilData.test.mjs`

**Interfaces:**
- Consumes: nothing (zero-dependency pure module).
- Produces (exported from `src/game/anvilData.js`):
  - `MAX_WEAPON_UPGRADE = 5`
  - `UPGRADE_ATK_STEP = 3`
  - `upgradeCost(currentLevel: number) -> number | null` (`[50, 90, 140, 200, 275]` for `0..4`, `null` at `>= 5`)
  - `weaponDisplayName(name: string, level: number) -> string` (strips trailing ` +\d+`, appends ` +${level}` when `level > 0`)
  - `ENCHANTS`: ordered array of 8 `{ id, name, icon, status, cost, effect }` (`fire`, `frost`, `poison`, `storm`, `bloodletter`, `radiant`, `void`, `gale`; base `75g` for first 3, `90g` for new 5)
  - `ENCHANT_MAP`: `Object.fromEntries(ENCHANTS.map(e => [e.id, e]))`
  - `UNDEAD_KEYS`: `Set(['skeleton_archer', 'bound_wraith', 'bone_colossus', 'drowned_husk'])`
  - `REACTIONS`: 4 reaction specs (`shatter`, `superconduct`, `toxic_flare`, `hemorrhage`) + `findReaction(existingStatuses: string[], incomingType: string) -> reaction | null` (order-independent)
  - `skillSwapCost(swapCount: number) -> number` (`60 + 40 * Math.max(0, swapCount)`)

- [ ] **Step 1: Write failing unit tests in `tests/anvilData.test.mjs`**

Assert:
- `MAX_WEAPON_UPGRADE === 5`, `upgradeCost(0..4)` strictly rises (`50, 90, 140, 200, 275`) and `upgradeCost(5) === null`.
- `weaponDisplayName('Iron Blade', 0) === 'Iron Blade'`, `weaponDisplayName('Iron Blade', 2) === 'Iron Blade +2'`, `weaponDisplayName('Iron Blade +2', 3) === 'Iron Blade +3'`.
- `ENCHANTS` has exactly 8 unique entries matching Spec §10 (`Ember`, `Rime`, `Venom`, `Storm`, `Bloodletter`, `Radiant`, `Void`, `Gale`).
- `findReaction` resolves all 4 pairs in BOTH orders (`['burn'] + 'chill'` and `['chill'] + 'burn'` → `shatter`; `shock+chill` → `superconduct`; `poison+burn` → `toxic_flare`; `bleed+cursed` → `hemorrhage`) and returns `null` for non-pairs.
- `skillSwapCost(0) === 60`, `skillSwapCost(1) === 100`, `skillSwapCost(3) === 180`.

- [ ] **Step 2: Run `node --test tests/anvilData.test.mjs` to verify failure**

Run: `node --test tests/anvilData.test.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/game/anvilData.js`**

Export all constants and pure helpers cleanly.

- [ ] **Step 4: Run `node --test tests/*.test.mjs` to verify pass**

Run: `node --test tests/*.test.mjs`
Expected: ALL PASS.

- [ ] **Step 5: Commit Task 1**

```bash
git add src/game/anvilData.js tests/anvilData.test.mjs
git commit -m "feat(anvil): add pure data for weapon upgrades, 8 enchants, reactions and skill swaps"
```

---

### Task 2: Weapon Upgrades (+1..+5), 8 Enchants, Companion Collars & Element Reactions in Combat

**Files:**
- Modify: `src/game/combat.js:85-160,240-250,650-760`
- Modify: `src/game/companions.js:20-35,235-256`
- Modify: `src/game/items.js:205-260`
- Modify: `src/game/run.js:50-90,500-595`
- Test: `tests/anvilRework.mjs`

**Interfaces:**
- Consumes: `anvilData.js` (`ENCHANTS`, `ENCHANT_MAP`, `UNDEAD_KEYS`, `findReaction`, `MAX_WEAPON_UPGRADE`, `UPGRADE_ATK_STEP`, `upgradeCost`, `weaponDisplayName`).
- Produces:
  - `engine.upgradeWeapon()` -> `{ ok, message }`
  - `engine.enchantWeapon(type, cost)` -> `{ ok, message }` (supports all 8 enchants)
  - `engine.enchantCompanionCollar(cid, type, cost)` -> `{ ok, message }` (sets `c.gear.collar = { enchant: type }`)
  - `engine.triggerEnchantHit(enemy, enchantId, { upgradeLevel, sourceName, attackerPos })`
  - `engine.triggerElementReaction(enemy, reaction, sourcePower)`

- [ ] **Step 1: Write failing Playwright tests in `tests/anvilRework.mjs`**

Cover:
- **Weapon `+1..+5` upgrade:** Upgrading increases `statBonus` by `+3` per step, appends `+1..+5` suffix, spends rising gold, refuses at `+5`, and persists across `saveAutosave()` / `resumeRun()`.
- **All 5 new enchants:**
  - `storm`: applies `shock` and arcs lightning to `1 + upgradeLevel` nearby enemies (1 at `+0`, 3 at `+2`).
  - `bloodletter`: applies `bleed`; bleeding enemy stepping to a new tile takes extra movement bleed damage (and dies cleanly without attacking if lethal — Review Focus #3).
  - `radiant`: heals player `4%` max HP on normal enemy and `8%` max HP on undead (`skeleton_archer` / `bone_colossus`).
  - `void`: applies `cursed` (+25% damage taken).
  - `gale`: knocks non-boss back 1 tile on open floor, stuns 1 turn on wall slam, and does not shove a boss (Review Focus #2).
- **Companion collar enchants & cross-character Element Reactions (Review Focus #1 & #4):**
  - `enchantCompanionCollar('wolf', 'frost', 75)` equips collar, survives save/resume, and procs on Wolf's `companionAttack` (never when Wolf is downed).
  - All 4 reactions trigger in both orders: `Shatter` (burst + clears `chill`), `Superconduct` (stuns 1 turn + AoE arc + clears `shock`), `Toxic Flare` (AoE burst + burns neighbours without infinite recursion + clears `poison`), `Hemorrhage` (doubles bleed turns + immediate burst + clears `cursed`).
  - Player (`Ember` weapon) + Wolf (`Rime` collar) cross-trigger `Shatter` on the same foe.

- [ ] **Step 2: Run `node tests/anvilRework.mjs` to verify failure (RED)**

Run: `node tests/anvilRework.mjs http://localhost:5175/`
Expected: FAIL on missing methods (`upgradeWeapon`, `enchantCompanionCollar`, new enchants, reactions).

- [ ] **Step 3: Implement weapon upgrades, 8 enchants, companion collars, bleed-on-move, and 4 reactions**

1. `src/game/items.js`: Implement `upgradeWeapon()`, update `enchantWeapon(type, cost)` to use `ENCHANT_MAP` and return `{ ok, message }`, add `enchantCompanionCollar(cid, type, cost)` setting `c.gear = { ...c.gear, collar: { enchant: type } }`.
2. `src/game/combat.js`:
   - Add `triggerEnchantHit(enemy, enchantId, { upgradeLevel = 0, sourceName = '', attackerPos = this.player })` handling all 8 enchants (`fire`, `frost`, `poison`, `storm`, `bloodletter`, `radiant`, `void`, `gale`).
   - Replace the 3-enchant inline map in `combatRound` with `this.triggerEnchantHit(...)`.
   - In `applyStatus(entity, type, turns, opts)`: after applying status to a living non-player enemy, check `findReaction(...)`; if matched and `!this._inReaction`, invoke `this.triggerElementReaction(entity, reaction)` inside `try { this._inReaction = true; ... } finally { this._inReaction = false; }`.
   - In `processEnemyAI`: when an enemy with `hasStatus(enemy, 'bleed')` moves (`enemy.x !== oldX || enemy.y !== oldY`), deal `Math.max(1, Math.ceil(enemy.maxHp * 0.04))` bleed damage; if `enemy.hp <= 0`, skip its attack and let `checkEnemyDeaths()` reap it.
3. `src/game/companions.js`:
   - Initialize `gear: { weapon: null, armor: null, collar: null }` in `makeCompanion`.
   - In `companionAttack`, when `dmg > 0 && enemy.hp > 0 && c.gear && c.gear.collar && c.gear.collar.enchant && Math.random() < 0.3`, call `this.triggerEnchantHit(enemy, c.gear.collar.enchant, { upgradeLevel: 0, sourceName: `${c.name}'s collar`, attackerPos: c })`.
4. `src/game/run.js`:
   - Reset `this.skillSwapCount = 0` in `initNewPlayer` and serialize/restore `skillSwapCount` in `serializeRun` / `resumeRun`.

- [ ] **Step 4: Run `anvilRework.mjs`, `companions.mjs`, `companionKits.mjs`, `saves.mjs` to verify pass**

Expected: ALL PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/game/combat.js src/game/companions.js src/game/items.js src/game/run.js tests/anvilRework.mjs
git commit -m "feat(anvil): weapon +1..+5 upgrades, 8 enchants, companion collars and 4 element reactions"
```

---

### Task 3: Anvil Skill Swap Engine & Extended `getAnvilOptions`

**Files:**
- Modify: `src/game/items.js:206-265`
- Test: `tests/anvilRework.mjs`

**Interfaces:**
- Consumes: `SKILL_DB`, `skillsForClass`, `ownedTier` from `src/game/skillData.js`; `skillSwapCost`, `upgradeCost`, `ENCHANTS` from `src/game/anvilData.js`.
- Produces:
  - `engine.getAnvilOptions()` -> `{ fuse, upgrade, enchants, weapon, collars, skillSwap, revives }`
  - `engine.anvilSwapSkill(slot, newSkillId)` -> `{ ok, message }` (`slot`: `'passive' | 0 | 1 | 2`)

- [ ] **Step 1: Add failing Skill Swap tests to `tests/anvilRework.mjs` (Review Focus #5)**

Assert:
- `getAnvilOptions().skillSwap` lists current passive & unlocked active slots, owned candidate skills for the player's class, and current rising `cost` (`60`, then `100` after 1 swap).
- `anvilSwapSkill(0, 'whirlwind')` succeeds when owned and affordable: deducts `60g`, updates `loadout.actives[0]`, increments `skillSwapCount` to `1`, clamps cooldowns via `refreshSkillCooldowns()`, and survives `saveAutosave()` / `resumeRun()`.
- `anvilSwapSkill('passive', 'bloodrage')` swaps passive and updates derived stats.
- Refuses unowned skill, wrong-class skill (`fireball` on Warrior), duplicate active already in another slot, locked slot (`slot 2` below unlock level), and insufficient gold — leaving gold and loadout unchanged.

- [ ] **Step 2: Run `node tests/anvilRework.mjs` to verify Skill Swap checks fail (RED)**

Expected: FAIL (`anvilSwapSkill` undefined).

- [ ] **Step 3: Implement `anvilSwapSkill` and full `getAnvilOptions` in `src/game/items.js`**

Validate ownership, class match, kind match, slot unlock (`!this.isSlotLocked(slot)` for actives), non-duplicate active, and gold (`skillSwapCost(this.skillSwapCount || 0)`). Spend gold, increment `this.skillSwapCount`, update `this.loadout`, call `this.refreshSkillCooldowns()`, `this.refreshPlayerStats()`, `this.emitHud()`, `this.saveAutosave()`.

- [ ] **Step 4: Run `anvilRework.mjs` and `companionShops.mjs` to verify pass**

Expected: ALL PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/game/items.js tests/anvilRework.mjs
git commit -m "feat(anvil): add mid-run Skill Swap with rising gold fee and full Anvil options"
```

---

### Task 4: Five-Tab Arcane Anvil Modal UI & Upgraded Weapon Glow

**Files:**
- Modify: `src/components/Modals.jsx:65-115`
- Modify: `src/components/Hud.jsx` (upgraded weapon badge/glow in equipment/bag detail)
- Modify: `src/styles/components.css`
- Test: `tests/anvilRework.mjs`, `tests/companionShops.mjs`

**Interfaces:**
- Consumes: `engine.getAnvilOptions()`, `engine.upgradeWeapon()`, `engine.enchantWeapon()`, `engine.enchantCompanionCollar()`, `engine.craftUpgrade()`, `engine.anvilSwapSkill()`, `engine.reviveCompanion()`.
- Produces: Five accessible WAI-ARIA tabs inside the Arcane Anvil modal (`Upgrade`, `Enchant`, `Fuse`, `Skill Swap`, `Revive`), Enchant target selector (`Weapon` + each party companion's `Collar`), inline status message feedback, and responsive layout on `360x740` and `800x360`.

- [ ] **Step 1: Add failing UI assertions to `tests/anvilRework.mjs` (and check compatibility with `tests/companionShops.mjs`)**

Assert:
- Opening Anvil renders all 5 tabs (`Upgrade`, `Enchant`, `Fuse`, `Skill Swap`, `Revive`); clicking each tab switches panels cleanly.
- Upgrade tab shows weapon `+N → +(N+1)` and clicking upgrades it.
- Enchant tab switches between Weapon and Wolf Collar and shows all 8 enchants.
- Skill Swap tab swaps an owned active skill via button click.
- Revive tab lists knocked-down companions (keep existing `companionShops.mjs` check green — either keep `Revive companions` heading or tab accessible!).
- On `360x740` and `800x360`, Anvil modal has zero horizontal overflow (`scrollWidth <= clientWidth`) and all tab/action buttons meet `>=44px` tap target height.

- [ ] **Step 2: Run `anvilRework.mjs` and `companionShops.mjs` to verify UI assertions fail (RED)**

Expected: FAIL on missing tabs in `Modals.jsx`.

- [ ] **Step 3: Implement the five-tab `Anvil()` modal in `src/components/Modals.jsx`, styles in `src/styles/components.css`, and upgrade glow indicator in `src/components/Hud.jsx`**

- Keep a `role="tablist"` with keyboard arrow support (`Upgrade`, `Enchant`, `Fuse`, `Skill Swap`, `Revive`), default tab `'upgrade'`, status banner (`role="status"`), and clear `<h3>` section heading inside each panel.

- [ ] **Step 4: Run `anvilRework.mjs`, `companionShops.mjs`, `landscapeLayout.mjs`, `companionHud.mjs` to verify pass**

Expected: ALL PASS.

- [ ] **Step 5: Commit Task 4**

```bash
git add src/components/Modals.jsx src/components/Hud.jsx src/styles/components.css tests/anvilRework.mjs tests/companionShops.mjs
git commit -m "feat(ui): five-tab Arcane Anvil modal with weapon upgrade glow and collar enchanting"
```

---

### Task 5: Guide Copy, Changelog & Full Verification Suite

**Files:**
- Modify: `src/game/guideData.js:163-172`
- Modify: `CHANGELOG.md:5-18`
- Test: `tests/guideData.test.mjs` + full regression suite

- [ ] **Step 1: Add failing Guide assertion in `tests/guideData.test.mjs`**

Assert the `Arcane Anvil & Merchant Camps` guide card mentions weapon upgrades (`+1` to `+5`), all 8 enchants / companion collars, Element Reactions (`Shatter` / `Superconduct` / `Toxic Flare` / `Hemorrhage`), and `Skill Swap`.

- [ ] **Step 2: Run `node --test tests/guideData.test.mjs` to verify failure (RED)**

Expected: FAIL on outdated 3-enchant copy.

- [ ] **Step 3: Update `src/game/guideData.js` and `CHANGELOG.md`**

Update the Arcane Anvil card in `src/game/guideData.js` and add a Phase 4 `[Unreleased]` bullet in `CHANGELOG.md` (keep `GAME_VERSION` at `2.3.0`).

- [ ] **Step 4: Run full verification suite & production build**

1. Engine syntax checks (`src/game/*.js`)
2. All unit tests (`node --test tests/*.test.mjs`)
3. Playwright suites: `anvilRework.mjs`, `companionShops.mjs`, `companions.mjs`, `companionKits.mjs`, `companionHud.mjs`, `menageriePage.mjs`, `skills.mjs`, `newSkills.mjs`, `slots.mjs`, `saves.mjs`, `landscapeLayout.mjs`, `critical.mjs`
4. Production build (`npm run build`)

- [ ] **Step 5: Commit Task 5**

```bash
git add src/game/guideData.js CHANGELOG.md tests/guideData.test.mjs
git commit -m "docs(anvil): document Anvil rework, 8 enchants, element reactions and Skill Swap"
```
