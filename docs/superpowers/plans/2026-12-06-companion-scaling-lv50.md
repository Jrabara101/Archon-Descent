# Companion Lv 50 Scaling & Endless Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Raise companion levels from Lv 10 to Lv 50 with a two-phase XP and stat curve (HP, ATK, DEF, CRIT, SPD, Armor Pierce, Blind Resist, and Lv 11+ gear scaling), a soft revive-cost cap, and Endless Mode wave-breather recovery while keeping Floors 1–12 balance unchanged.

**Architecture:** All pure scaling curves live in `src/game/companionData.js` (reusing `xpToNext` from `src/game/progression.js`). Runtime combat hooks (`applyDamageToEnemy` pierce, companion blind resist, `refreshCompanionStats` hydration on resume, and `companionEndlessBreather`) plug into `src/game/combat.js`, `src/game/companions.js`, `src/game/run.js`, and `src/game/generation.js`. UI copy updates touch `src/pages/HubMenagerie.jsx`, `src/game/guideData.js`, and `CHANGELOG.md`.

**Tech Stack:** Vanilla ES modules (`src/game/`), React 18 + Vite 6 (`src/pages/`, `src/components/`), Node `node:test` (`tests/*.test.mjs`), Playwright browser scripts (`tests/*.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-06-companion-scaling-lv50-design.md`

## Global Constraints

- `COMPANION_LEVEL_CAP = 50` (matches `MAX_LEVEL = 50` in `src/game/progression.js`).
- Normal attacks keep 100% baseline hit rate; no global accuracy/evasion RNG added.
- Lv 1–10 stats (`maxHp`, `atk`, `def`, `spd`, `crit`) and Lv 1–9 XP (`30 * level`) stay identical to Phase 2 so Floors 1–12 balance does not regress.
- Backward-compatible with existing run autosaves and meta saves (no version bump needed; `pierce` and `blindResist` hydrate via `refreshCompanionStats`).
- Do not bump the game version (`2.3.0`); extend `CHANGELOG.md` under `[Unreleased]` only.
- Never stage `.claude/settings.json` or pre-existing untracked docs/images.

## Review Focus

1. **Legacy run save missing `pierce`/`blindResist` (including downed companions):** Resuming must hydrate both fields via `refreshCompanionStats` without reviving downed companions or altering living HP ratio (tested in Task 2).
2. **Huge XP burst at or near Lv 50 (e.g., Endless boss kill):** `grantCompanionXp` must level cleanly up to `50`, reset `xp` to `0`, and never loop infinitely (`companionXpToNext(50) === Infinity`) or exceed `50` (tested in Tasks 1 & 2).
3. **High-base SPD/CRIT companions wearing SPD/CRIT gear at Lv 50:** `Nyx` (`150 SPD`, `18% CRIT`) + gear must still clamp at `spd <= 200` and `crit <= 65` (tested in Task 1).
4. **Endless breather with mixed party (injured + full HP + downed) across Waves 1, 2, 3:** Waves 1–2 heal standing companions `25%` and refresh `Stoneskin` without reviving downed allies or decaying affection; Wave 3 revives downed companions at `50%` HP near the player (tested in Task 2).
5. **Two-digit `Lv 50` / `Max Lv 50` on 360px phone viewports:** Menagerie cards and phone HUD party rows/chips must render `Lv 50` with zero horizontal overflow and `.vitals` within budget (tested in Task 3).

---

### Task 1: Pure Lv 50 Curves, Stats, Gear Scaling & Revive Soft Cap

**Files:**
- Modify: `src/game/companionData.js:1-15,193-215`
- Test: `tests/companionData.test.mjs`

**Interfaces:**
- Consumes: `xpToNext` from `src/game/progression.js`.
- Produces (exported from `src/game/companionData.js`):
  - `COMPANION_LEVEL_CAP = 50`
  - `companionStartLevel(playerLevel: number) -> number` (`1..50`, `round(playerLevel * 0.8)`)
  - `companionXpToNext(level: number) -> number` (`30 * level` for `< 10`, `xpToNext(level)` for `10..49`, `Infinity` for `>= 50`)
  - `reviveCost(level: number) -> number` (`40 + 20 * level` for `<= 10`, `Math.min(400, 240 + 5 * (level - 10))` for `> 10`)
  - `companionStats(id, { level, tier, gearStats, loyalty }) -> { maxHp, atk, def, spd, crit, pierce, blindResist }`

- [ ] **Step 1: Write failing unit tests in `tests/companionData.test.mjs`**

Update the existing `stats scale with level, tier, gear and loyalty` assertion to include `pierce: 0, blindResist: 0`, and add new tests pinning:
- `COMPANION_LEVEL_CAP === 50`.
- `companionXpToNext`: `companionXpToNext(3) === 90`, `companionXpToNext(9) === 270`, `companionXpToNext(10) === xpToNext(10)` (`1581`), `companionXpToNext(49) === xpToNext(49)`, `companionXpToNext(50) === Infinity`.
- `companionStartLevel`: `1 -> 1`, `6 -> 5`, `10 -> 8`, `50 -> 40`, `80 -> 50`.
- `reviveCost`: `1 -> 60`, `5 -> 140`, `10 -> 240`, `20 -> 290`, `42 -> 400`, `50 -> 400`.
- `companionStats` Lv 1–10 preservation: Wolf at Lv 10 Tier I = `{ maxHp: 114, atk: 14, def: 4, spd: 120, crit: 10, pierce: 0, blindResist: 0 }`.
- `companionStats` Lv 11–50 ramp:
  - Wolf at Lv 20 Tier I = `{ maxHp: 204, atk: 31, def: 16, spd: 130, crit: 15, pierce: 10, blindResist: 15 }`.
  - Wolf at Lv 50 Tier I = `{ maxHp: 474, atk: 84, def: 51, spd: 160, crit: 30, pierce: 40, blindResist: 60 }`.
  - Golem at Lv 50 Tier I: `maxHp === 869`, `def === 101`, `spd === 110`, `crit === 23`, `pierce === 40`, `blindResist === 60`.
  - Wisp at Lv 50 Tier I: `def === 37` (confirms `+0.75/lvl` flat DEF lifts low-DEF scouts).
  - Gear scaling: Wolf at Lv 50 with `{ atk: 10, hp: 40, def: 6 }` gains `+20` ATK, `+80` HP, `+12` DEF (`gScale = 2.0×`) vs Lv 10 (`1.0×`).
  - Clamping (Review Focus #2 & #3): `level: 99` equals `level: 50`; `level: 0` equals `level: 1`; Nyx at Lv 50 with `{ spd: 30, crit: 40 }` clamps `spd === 200`, `crit === 65`, `pierce === 40`, `blindResist === 60`.

- [ ] **Step 2: Run unit tests to verify they fail**

Run: `node --test tests/companionData.test.mjs`
Expected: FAIL on `COMPANION_LEVEL_CAP`, Lv 11–50 stats, `pierce`/`blindResist`, `companionXpToNext(10)`, `reviveCost(50)`, and `companionStartLevel`.

- [ ] **Step 3: Implement Lv 50 curves and stat formula in `src/game/companionData.js`**

Import `{ xpToNext }` from `./progression.js`. Update:
- `export const COMPANION_LEVEL_CAP = 50;`
- `companionStartLevel(playerLevel)`: clamp `Math.round((playerLevel || 1) * 0.8)` to `[1, COMPANION_LEVEL_CAP]`.
- `companionXpToNext(level)`: return `Infinity` if `level >= COMPANION_LEVEL_CAP`, `30 * level` if `level < 10`, else `xpToNext(level)`.
- `reviveCost(level)`: `level <= 10 ? 40 + 20 * level : Math.min(400, 240 + 5 * (level - 10))`.
- `companionStats(id, { level = 1, tier = 1, gearStats = {}, loyalty = 'content' } = {})`:
  - Clamp `lvl = Math.min(COMPANION_LEVEL_CAP, Math.max(1, Math.floor(level || 1)))`.
  - `lo = Math.min(lvl - 1, 9)`, `hi = Math.max(0, lvl - 10)`, `tm = 1 + 0.08 * (tier - 1)`, `loy = loyalty === 'devoted' ? 1.10 : 1`, `gScale = 1 + 0.025 * hi`.
  - Apply exact spec Section 5.2 formulas and caps (`spd <= 200`, `crit <= 65`, `pierce <= 40`, `blindResist <= 60`).

- [ ] **Step 4: Run all unit tests to verify pass**

Run: `node --test tests/*.test.mjs`
Expected: All unit tests pass (0 fail).

- [ ] **Step 5: Commit Task 1**

```bash
git add src/game/companionData.js tests/companionData.test.mjs
git commit -m "feat(companions): Lv 50 two-phase scaling, gear scaling and soft revive cap"
```

---

### Task 2: Combat Armor Pierce, Blind Resist, Save Hydration & Endless Breather Recovery

**Files:**
- Modify: `src/game/combat.js:55-97`
- Modify: `src/game/companions.js:34-49,212-257,540-588`
- Modify: `src/game/run.js:555-560`
- Modify: `src/game/generation.js:839-846`
- Test: `tests/companions.mjs`

**Interfaces:**
- Consumes: `companionStats` returning `{ maxHp, atk, def, spd, crit, pierce, blindResist }`, `COMPANION_LEVEL_CAP`, `companionXpToNext`, `companionStartLevel` from Task 1.
- Produces:
  - `engine.applyDamageToEnemy(enemy, rawDmg, opts = {})` honoring `opts.pierce` (0..75% DEF reduction).
  - `engine.companionEndlessBreather()` invoked by `engine.startEndlessBreather()` on every Endless wave cleared.
  - `c.pierce` and `c.blindResist` always present on live and resumed companions.

- [ ] **Step 1: Write failing Playwright tests in `tests/companions.mjs`**

Add tests at the end of `tests/companions.mjs` (and update the existing `companionStartLevel` check description string to reflect `round(lvl * 0.8)`):
- **Lv 50 cap & huge XP burst (Review Focus #2):** Grant `1_000_000` XP to a Lv 1 Wolf; assert `w.level === 50`, `w.xp === 0`, `w.pierce === 40`, `w.blindResist === 60`, `w.spd === 160`, `w.crit === 30`.
- **Armor Pierce in combat:** Against a `def: 100` foe with deterministic `Math.random = () => 0.5`, compare `companionAttack` with `w.pierce = 0` vs `w.pierce = 40` (same `w.atk`); assert pierced hit deals strictly more damage (`effDef = 60` vs `100`).
- **Blind Resist in `applyStatus` & `companionAttack`:**
  - With `w.blindResist = 60` and `Math.random = () => 0.2`, `applyStatus(w, 'blind', 3)` is resisted (`!hasStatus(w, 'blind')`).
  - With `Math.random = () => 0.9`, `applyStatus(w, 'blind', 3)` lands; then `companionAttack(w, e)` misses (`dmg === 0`) when `rng = 0.9`, and strikes through (`dmg > 0`) when `rng = 0.2`.
- **Legacy autosave hydration (Review Focus #1):** Save a run with two companions (one standing Lv 25 at half HP, one downed Lv 25), delete `pierce` and `blindResist` from the serialized JSON in `localStorage`, call `resumeRun()`, and assert both have `pierce === 15`, `blindResist === 23`, the standing one keeps ~half HP (not healed to full), and the downed one stays `down === true, hp === 0`.
- **Endless wave-breather recovery (Review Focus #4):** Start Endless Mode with `[golem, wolf]`; set `golem` to half HP with `stoneskin = 0` and `affection = 60`, set `wolf` to `down = true, hp = 0`.
  - On `endlessWave = 1`, call `startEndlessBreather()`: assert `golem.hp` increased by `ceil(maxHp * 0.25)`, `golem.stoneskin >= 1`, `golem.affection === 60`, and `wolf.down === true`.
  - On `endlessWave = 2`, call `startEndlessBreather()`: assert `wolf.down === true`.
  - On `endlessWave = 3`, call `startEndlessBreather()`: assert `wolf.down === false`, `wolf.hp === Math.max(1, Math.ceil(wolf.maxHp * 0.5))`, `wolf.statuses.length === 0`.

- [ ] **Step 2: Run `tests/companions.mjs` to verify the new checks fail**

Run: `node tests/companions.mjs` (against `npm run dev` on port 5173)
Expected: Existing checks pass; all 5 new checks FAIL.

- [ ] **Step 3: Implement combat, save hydration, and Endless breather logic**

1. `src/game/combat.js`:
   - In `applyDamageToEnemy(enemy, rawDmg, opts = {})`: compute `const pierce = Math.min(75, Math.max(0, opts.pierce || 0)); const effDef = Math.max(0, (enemy.def || 0) * (1 - pierce / 100));` and pass `effDef` to `computeHit(rawDmg, effDef, { mult })`.
   - In `applyStatus(entity, type, turns, opts = {})`: before pushing/updating, if `entity && entity.type === 'companion' && type === 'blind' && (entity.blindResist || 0) > 0 && Math.random() < entity.blindResist / 100`, spawn `RESIST` damage number (`#7dd3fc`) and return early.
2. `src/game/companions.js`:
   - In `refreshCompanionStats(c)`: include `pierce: st.pierce, blindResist: st.blindResist` in `Object.assign(c, ...)`.
   - In `companionAttack(c, enemy, mult = 1, opts = {})`: at the top, if `this.hasStatus(c, 'blind') && Math.random() >= (c.blindResist || 0) / 100`, spawn `MISS` damage number (`#94a3b8`) and `return 0;`. Change `this.applyDamageToEnemy(enemy, raw)` to `this.applyDamageToEnemy(enemy, raw, { pierce: c.pierce || 0 })`.
   - Add `companionEndlessBreather()`:
     - For each standing companion `c`: heal `Math.min(c.maxHp - c.hp, Math.ceil(c.maxHp * 0.25))` (spawn green `+heal` number if `heal > 0`) and call `this.companionKitFloorStart(c)`.
     - If `this.endlessWave > 0 && this.endlessWave % 3 === 0`: collect all downed companions; for each, call `this.refreshCompanionStats(c)` then set `c.down = false; c.hp = Math.max(1, Math.ceil(c.maxHp * 0.5)); c.gauge = 0; c.statuses = [];`, log `${c.name} rallies for the next wave!`, call `this.companionBark(c, 'revived')`, and `this.companionKitFloorStart(c)`; call `this.placeCompanionsNearPlayer(revived)` if any revived.
3. `src/game/run.js`:
   - In `resumeRun`, right after `this.migrateLegacyPet();`, add `for (const c of this.companions()) this.refreshCompanionStats(c);`.
4. `src/game/generation.js`:
   - In `startEndlessBreather()`, call `this.companionEndlessBreather();` right before `this.updateStatsUI();`.

- [ ] **Step 4: Run Playwright tests (`companions.mjs`, `companionKits.mjs`, `saves.mjs`) to verify pass**

Run: `node tests/companions.mjs`, `node tests/companionKits.mjs`, `node tests/saves.mjs`
Expected: ALL PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add src/game/combat.js src/game/companions.js src/game/run.js src/game/generation.js tests/companions.mjs
git commit -m "feat(companions): armor pierce, blind resist, save hydration and Endless recovery"
```

---

### Task 3: Menagerie Cap Badge, Guide/Changelog Copy & Final Verification

**Files:**
- Modify: `src/pages/HubMenagerie.jsx:1-5,70-76`
- Modify: `src/game/guideData.js:173-183`
- Modify: `CHANGELOG.md:5-16`
- Test: `tests/guideData.test.mjs`, `tests/menageriePage.mjs`, `tests/companionHud.mjs`

**Interfaces:**
- Consumes: `COMPANION_LEVEL_CAP` from `src/game/companionData.js`.
- Produces: Visible `Max Lv 50` label on every Menagerie card, updated Guide and Changelog copy, and verified 360px phone layout with `Lv 50`.

- [ ] **Step 1: Write failing tests in `tests/guideData.test.mjs`, `tests/menageriePage.mjs`, and `tests/companionHud.mjs`**

- `tests/guideData.test.mjs`: extend the `Companions guide` test to assert `/level 50|Lv 50/i` and `/endless/i` appear in the Companions guide card.
- `tests/menageriePage.mjs`: assert every `.companion-card` displays `Max Lv 50` and that `360px` viewport still has zero horizontal overflow (`scrollWidth <= clientWidth`).
- `tests/companionHud.mjs` (Review Focus #5): set 5 companions to `level = 50` on both desktop and `360x740` phone viewports and assert `Lv 50` renders cleanly with no overflow and `.vitals` height remains `<= 34%` of viewport height.

- [ ] **Step 2: Run the three test files to verify failures**

Run: `node --test tests/guideData.test.mjs`, `node tests/menageriePage.mjs`, `node tests/companionHud.mjs`
Expected: FAIL on missing `Max Lv 50` and guide text.

- [ ] **Step 3: Update UI copy and docs**

- `src/pages/HubMenagerie.jsx`: import `COMPANION_LEVEL_CAP` from `../game/companionData.js`; render `<p className="muted">{c.role} · Max Lv {COMPANION_LEVEL_CAP}</p>` in `CompanionCard` header.
- `src/game/guideData.js`: update the `Companions` card to add/update points covering leveling up to **Level 50** (gaining CRIT, SPD, and armor pierce past Lv 10) and Endless wave-breather healing + automatic revive every 3rd wave cleared.
- `CHANGELOG.md`: add an `[Unreleased]` bullet noting the Lv 50 companion cap, Lv 11–50 stat & gear scaling (HP, ATK, DEF, CRIT, SPD, Armor Pierce, Blind Resist), soft revive cap (`400g`), and Endless Mode wave-breather recovery.

- [ ] **Step 4: Run full verification suite & production build**

1. Syntax check: `Get-ChildItem src\game\*.js | ForEach-Object { node --check $_.FullName }`
2. Unit tests: `node --test tests/*.test.mjs` — Expected: ALL PASS.
3. Playwright suites: `companions.mjs`, `companionKits.mjs`, `companionHud.mjs`, `menageriePage.mjs`, `companionShops.mjs`, `saves.mjs`, `landscapeLayout.mjs`, `critical.mjs` — Expected: ALL PASS.
4. Production build: `npm run build` — Expected: exit 0.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/pages/HubMenagerie.jsx src/game/guideData.js CHANGELOG.md tests/guideData.test.mjs tests/menageriePage.mjs tests/companionHud.mjs
git commit -m "docs(companions): Menagerie Lv 50 label, Guide and Changelog updates"
```
