# Phase 3 — Skills: Registry, 5 Slots, Loadout, Passives, New Actives, Tiers

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every class gets 1 passive + 3 active slots + an Ultimate, chosen per run from owned skills; 18 passives and 12 new actives exist with their Tier I–V behaviour; skills live in a data table plus a registry of hand-written functions (Approach C).

**Architecture:** Numbers live in `src/game/skillData.js` (`SKILL_DB`). Each active/ultimate keeps one function in `src/game/skillActions.js` (`SKILL_ACTIONS[id](ctx)`, called with the engine as `this`), moved almost verbatim from today's `skills.js` if/else. A slot dispatcher (`useSlot`) owns MP, cooldown, icon pulse and tier context; `useSkill` / `useSkill2` / `useSkill3` / `useUltimate` stay as thin wrappers so existing callers and tests keep working. Passives are checked at fixed hook points through `hasPassive(id)`. The run's loadout and tiers are snapshotted at run start (`this.loadout`) and saved with the autosave.

**Tech Stack:** React 18 + Vite 6, canvas engine mixins, `node:test`, Playwright (playwright-core + system Chrome) on the dev server :5173.

**Spec:** `docs/superpowers/specs/2026-12-03-progression-skills-overhaul-design.md` — §4 (Approach C), §5.6 slots/loadout, §5.7 catalogue, §5.8 tiers, §5.10 save data (skills/loadout fields), §5.12 enemy AI, §5.13 key rows.

## Global Constraints

- Slots (§5.6): Passive Lv1; Skill 1 Lv1 key **1** / **A**; Skill 2 Lv1 key **4** / **Y**; Skill 3 **Lv 7** key **6** / **LT** (button 6); Ultimate Lv 10 key **5** / **RB**.
- `getSlotUnlockLevel`: Skill 3 = 7 − awakening, Ultimate = 10 − awakening, awakening = `meta.awakening || 0` capped at 3 (hub rank arrives in Phase 4).
- Starting kit (free, Tier I): the class's 2 original actives, its Ultimate, its ★ passive. With 2 actives owned, Skill 3 stays empty.
- Loadout step after Class Select, before the run: 1 passive + up to 3 actives; remembers `meta.lastLoadout[class]`; locked for the run. Daily, Boss Rush, Endless use the player's loadout; **Archon Trials use the starting kit at Tier I**.
- Prices (§5.7): passives 150 souls, new actives 200 (data only; buying is Phase 4). Tier costs (§5.8): II 40, III 75, IV 125, V 200.
- Tiers (§5.8): II = +20% power; III = −1 cooldown (passives: +20% more effect); IV = +40% power total; V = signature bonus. Ultimate and existing actives are tiered too.
- New active numbers exactly as §5.7 (cooldown, MP, multipliers, radii, turns).
- Meta (§5.10): `skills: { [skillId]: tier }` (0/absent = not owned), `lastLoadout: { [class]: { passive, actives[] } }`, `metaVersion: 2`; migration grants every class's starting kit at Tier I and keeps souls and ranks. (Hub rank fields are Phase 4.)
- Autosave v3 stores the loadout; a save without one resumes with the class starting kit.
- §5.12: Searching is one explicit enemy state (`enemy.search`), transitions inside its own code; Cursed is a status read by the damage formula.
- Visuals in this phase reuse the existing FX helpers (`fxNova`, `fxBeam`, `fxSlash`, `fxImpact`, `fxCastCircle`, particles); the full §5.11 animation pass is Phase 5.
- Version stays 2.2.2. Never stage `.claude/settings.json` or `android/*.gradle`.

## Review Focus

1. A save made before Phase 3 (no `loadout`) or a meta with no `skills` must load into a working run with the starting kit — no undefined slot, no crash on key 6. (Task 2 test)
2. Pressing a slot key for an empty or locked slot does nothing and spends no turn. (Task 3 test)
3. Battle Rhythm relic and Tier III must both shorten cooldowns without going below 1, and survive resume. (Task 3 test)
4. Damage immunity (Divine Shield, Lay on Hands T5) and Bone Armor must also stop hazard, burn/poison and telegraph damage, since all go through `damagePlayer`. (Task 7 test)
5. Searching enemies must not be stuck forever when their remembered tile is unreachable — they give up after their wait. (Task 6 test)

---

### Task 1: Skill data table

**Files:**
- Create: `src/game/skillData.js`
- Test: `tests/skillData.test.mjs` (node:test)

**Interfaces — Produces:**
- `SKILL_DB: { [id]: { id, cls, kind: 'passive'|'active'|'ultimate', name, desc, t5, cooldown?, mp?, starter?: bool, price } }` — 48 entries, ids snake_case. Existing actives/ultimates (cooldown / MP from today's code): warrior `shield_slam` 5/0, `battle_cry` 10/0, ult `titans_wrath` 20/0; mage `fireball` 3/20, `frost_nova` 6/15, `meteor_storm` 20/35; rogue `shadowstep` 4/0, `poison_blade` 7/0, `death_mark` 20/0; paladin `holy_strike` 4/0, `lay_on_hands` 9/20, `divine_judgment` 20/30; necromancer `raise_skeleton` 6/25, `drain_life` 4/20, `army_of_the_dead` 20/40; ranger `piercing_shot` 4/0, `snare_trap` 6/0, `rain_of_arrows` 20/0. New actives and passives per §5.7 with their cooldown/MP. Starter passives: `unbreakable`, `mana_shield`, `opportunist`, `aura_of_light`, `soul_harvest`, `eagle_eye`.
- `TIER_COSTS = [0, 0, 40, 75, 125, 200]` (index = tier).
- `tierPower(tier) -> 1 | 1.2 | 1.4` (I → 1, II–III → 1.2, IV–V → 1.4); `tierCooldownCut(tier) -> 0 | 1` (≥ III → 1); `passiveScale(tier) -> 1 | 1.2` (≥ III → 1.2).
- `skillsForClass(cls, kind?) -> entry[]`; `starterKit(cls) -> { passive, actives: [a, b, null], ultimate }`.
- `sanitizeLoadout(cls, loadout, owned) -> { passive, actives: [id|null ×3], ultimate }` — drops ids not owned / wrong class / wrong kind / duplicates, falls back to the starter passive, keeps the class ultimate.
- `ownedTier(meta, id) -> number` (0 when not owned).

- [ ] **Step 1: Write the failing test** `tests/skillData.test.mjs`: 48 entries, 8 per class (3 passive, 4 active, 1 ultimate); exactly one starter passive per class; the 12 new actives match §5.7 (e.g. `whirlwind` cooldown 7 MP 15, `chain_lightning` 5/25, `divine_shield` 12/30, `multishot` 5/15); `tierPower` table; `starterKit('ranger')` = `{ passive: 'eagle_eye', actives: ['piercing_shot','snare_trap',null], ultimate: 'rain_of_arrows' }`; `sanitizeLoadout` drops an unowned id, a foreign-class id, a duplicate, and a passive in an active slot.
- [ ] **Step 2: Run** `node --test tests/skillData.test.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `skillData.js`.
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `feat(skills): skill data table, tiers and loadout rules`

### Task 2: Meta v2, run loadout, saves, trials

**Files:**
- Modify: `src/game/meta.js` (`metaDefaults`, `migrateMeta`, new `getOwnedSkills(cls)`, `setLastLoadout(cls, loadout)`), `src/game/run.js` (`initNewPlayer` / start functions apply `this.loadout`, `serializeRun` / `resumeRun`, `startTrial`)
- Test: `tests/loadout.mjs` (Playwright, new)

**Interfaces:**
- Consumes: Task 1 exports.
- Produces: `this.loadout = { passive, actives: [..3], ultimate, tiers: { [id]: tier } }` set by `applyRunLoadout()` at every run start (normal, daily, boss rush, endless: `sanitizeLoadout(meta.lastLoadout[cls] || starterKit)`; trials: `starterKit` with all tiers 1). `skillTier(id) -> number` reads `this.loadout.tiers`. `serializeRun` adds `loadout`; `resumeRun` restores it or rebuilds the starter kit.
- `migrateMeta`: when `metaVersion !== 2`, add every class's starter kit at tier 1 to `meta.skills` (keep existing entries), `lastLoadout` default `{}`, set `metaVersion = 2`.

- [ ] **Step 1: Write the failing test** `tests/loadout.mjs`: (a) a meta without `skills` reloads (`localStorage` + `g.meta = g.loadMeta()`) with every starter id at tier 1 and `metaVersion === 2`; (b) `startGame('mage')` with no lastLoadout → `g.loadout` is the mage starter kit; (c) lastLoadout with an unowned active → dropped; (d) a v3 autosave without `loadout` resumes with the starter kit; (e) the loadout round-trips through `saveAutosave`/`resumeRun`; (f) a trial run uses the starter kit with tiers all 1 even when `meta.skills.fireball = 4`.
- [ ] **Step 2: Run** `node tests/loadout.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/loadout.mjs`, `node tests/saves.mjs`. Expected: ALL PASS.
- [ ] **Step 5: Commit** `feat(skills): owned skills in meta and per-run loadout`

### Task 3: Registry refactor and slot dispatcher

**Files:**
- Create: `src/game/skillActions.js`
- Modify: `src/game/skills.js` (replace the three if/else entry points; keep FX helpers), `src/game/run.js` (cooldown fields), `src/game/combat.js` (`postTurnSystems` ticks `skillCooldown3`), `src/game/items.js` (Battle Rhythm calls `refreshSkillCooldowns`), `src/game/input.js` (key `6`, gamepad button 6)
- Test: `tests/slots.mjs` (Playwright, new) + existing `tests/skills.mjs`, `critical`, `high`, `medium`

**Interfaces:**
- Consumes: `this.loadout`, `skillTier`, `SKILL_DB`, `tierPower`, `tierCooldownCut`.
- Produces:
  - `SKILL_ACTIONS[id] = function (ctx) -> boolean` (fired?). `ctx = { tier, power, t5, slot }`. Bodies are today's code with the MP deduction, cooldown assignment and `pulseSkillIcon` lines removed (the dispatcher does those); damage and heal amounts multiply by `ctx.power`.
  - `SLOT_KEYS = ['ability-1', 'ability-2', 'ability-3', 'ability-ult']`; `player.skillCooldown3` / `maxSkillCooldown3` added.
  - `getSlotSkill(slot) -> id|null`; `getSlotUnlockLevel(slot)`; `isSlotLocked(slot)`.
  - `useSlot(slot) -> boolean`: refuses (no turn, no MP) when locked, empty, cooling, blocked by the same guards as today (`transition`, `paused`, menu overlay), or MP < `effectiveMpCost(id)`; otherwise calls the action; on `true` deducts MP, sets the slot cooldown to its max, pulses the slot icon.
  - `refreshSkillCooldowns()`: each slot max = `max(1, SKILL_DB.cooldown − tierCooldownCut(tier) − (battle_rhythm ? 1 : 0))`; ultimate unaffected by Battle Rhythm as today.
  - Wrappers: `useSkill() = useSlot(0)`, `useSkill2() = useSlot(1)`, `useSkill3() = useSlot(2)`, `useUltimate() = useSlot('ult')`.
  - `effectiveMpCost(id)` = data MP (Devotion hooks in Task 5).

- [ ] **Step 1: Write the failing test** `tests/slots.mjs`: (a) `useSkill3` exists; for a Warrior at level 6 key `6` does nothing (locked) and spends no turn; at level 7 with `meta.skills.whirlwind = 1` and loadout actives `[shield_slam, battle_cry, whirlwind]`, slot 3 is unlocked (skip firing until Task 6 — assert `isSlotLocked(2) === false` and `getSlotSkill(2) === 'whirlwind'`); (b) with the starter kit slot 3 is empty: key `6` spends no turn; (c) Battle Rhythm: `maxSkillCooldown` for Shield Slam = 4; with Shield Slam at tier 3 + Battle Rhythm = 3; after `saveAutosave`/`resumeRun` still 3; (d) Fireball at tier 2 deals `round(ATK × 2 × 1.2)` (Math.random 0.5, def 0); (e) Mage with 10 MP: Fireball refused, MP unchanged, no turn.
- [ ] **Step 2: Run** `node tests/slots.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** — move the 18 bodies, build the dispatcher and wrappers, key 6 / LT.
- [ ] **Step 4: Run** `node tests/slots.mjs`, `node tests/skills.mjs`, `node tests/critical.mjs`, `node tests/high.mjs`, `node tests/medium.mjs`. Expected: ALL PASS (behaviour of all 18 existing skills unchanged at tier 1).
- [ ] **Step 5: Commit** `refactor(skills): skill registry and slot dispatcher (Approach C)`

### Task 4: Five-slot HUD and loadout step

**Files:**
- Modify: `src/components/Hud.jsx` (`Belt`), `src/game/core.js` (`emitHud`: four cooldown entries + `passive` + per-slot skill id, name and unlock level), `src/game/skillArt.js` (`skillArtFor(id)`), `src/pages/ClassSelect.jsx` (loadout step), new `src/components/LoadoutStep.jsx`, CSS next to the belt styles
- Test: `tests/loadout.mjs` (extend), `tests/landscapeLayout.mjs`, `tests/howToPlay.mjs`

**Interfaces:**
- Consumes: `getSlotSkill`, `getSlotUnlockLevel`, `isSlotLocked`, `getOwnedSkills`, `setLastLoadout`, `starterKit`.
- Produces:
  - HUD order: passive, 1, 4, 6, 5. Passive slot is not a button; it shows the passive's icon and pulses on `pulseSkillIcon('passive')`. Locked slots show a padlock glyph and `Lv N`; an empty slot shows a dashed outline and "Empty".
  - `skillArtFor(id) -> { name, motion, svg }`: existing ids map to today's class icons; new ids get simple SVG icons in the same style (a small shared motif set is fine — bespoke art is Phase 5).
  - Loadout step: after choosing a class (any mode except Trials), a panel lists owned passives (pick 1) and owned actives (pick up to 3, in slot order 1/4/6), with "Begin" and "Back"; keyboard and gamepad reachable; Begin calls `setLastLoadout` then the existing start call.

- [ ] **Step 1: Extend the test**: (a) HUD shows 5 `.belt-slot` skill entries (`[data-slot]` = passive, ability-1, ability-2, ability-3, ability-ult) before the potions; at level 1 slot 3 shows "Lv 7" and the ultimate "Lv 10"; (b) the loadout step appears after clicking a class's start button, lists the 2 starter actives and 1 passive for a fresh profile, and Begin starts the run with that loadout; (c) choosing a different owned passive (grant `meta.skills.bulwark = 1`) persists to `meta.lastLoadout.warrior.passive` and to `g.loadout.passive`.
- [ ] **Step 2: Run** `node tests/loadout.mjs`. Expected: FAIL on the new checks.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/loadout.mjs`, `node tests/landscapeLayout.mjs`, `node tests/howToPlay.mjs`; screenshot the belt and the loadout step (OS temp folder) and look at both. Expected: ALL PASS, belt readable at 1280×800 and in the landscape phone layout.
- [ ] **Step 5: Commit** `feat(skills): five-slot belt and pre-run loadout step`

### Task 5: Passives (18) with Tier III/V

**Files:**
- Create: `src/game/passives.js` (engine mixin: `hasPassive(id)`, `passiveTier(id)`, `passiveSignal(id, label)` + small helpers)
- Modify: hook points — `items.js` `getDerivedStats` (Unbreakable DEF, Bloodrage ATK), `combat.js` enemy melee hit (Bulwark, Evasion), `damagePlayer` (Mana Shield), `applyStatus` (Elemental Attunement), `checkEnemyDeaths` (Arcane Flow, Cutpurse potion, Soul Harvest, Corpse Blast, Bloodrage T5), `applyDamageToEnemy` (Opportunist), gold pickup (Cutpurse), `postTurnSystems` (Aura of Light), heal sites (Retribution via a `healPlayer(amount, color)` helper), `effectiveMpCost` (Devotion), skeleton cap (Bone Lord), `canShootEnemy` range (Eagle Eye), shot damage (Kiting), crit chance (Steady Aim). Register the mixin in `core.js`.
- Test: `tests/passives.mjs` (Playwright, new)

**Interfaces:**
- Effects exactly as §5.7; "passives: +20% more" at Tier III multiplies each passive's number by 1.2 (chances and percentages), Tier V adds the §5.7 bonus. Spell kill (Arcane Flow) = kill during a `useSlot` call by a skill with MP cost > 0. Kiting = the player's last move increased Chebyshev distance to the nearest enemy; consumed by the next shot. Steady Aim = no move on the previous turn.
- Each trigger calls `passiveSignal(id, label)` → pulses the passive slot and floats the label (BLOCK, DODGE, …).

- [ ] **Step 1: Write the failing test** `tests/passives.mjs`, one check per passive (18), each with the passive equipped via `g.loadout` and the dependent condition staged; plus Tier III on Bulwark (chance 18%) by stubbing `Math.random` at 0.16 (blocks) vs 0.19 (doesn't), and one Tier V check (Unbreakable T5 also +15% ATK).
- [ ] **Step 2: Run** `node tests/passives.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/passives.mjs`, `node tests/critical.mjs`, `node tests/damage.mjs`, `node tests/ranger.mjs`. Expected: ALL PASS.
- [ ] **Step 5: Commit** `feat(skills): 18 class passives`

### Task 6: New actives — Warrior, Mage, Rogue + Searching state

**Files:**
- Modify: `src/game/skillActions.js` (`whirlwind`, `charge`, `chain_lightning`, `blink`, `fan_of_knives`, `smoke_bomb`), `src/game/combat.js` (`updateEnemyAwareness` gains the searching state; `smokeClouds` list ticked in `postTurnSystems` and blocking detection while the player stands inside), `src/game/render.js` (❓ above searching enemies, grey cloud tiles)
- Test: `tests/newSkills.mjs` (Playwright, new)

**Interfaces:**
- Numbers per §5.7. Charge: straight line toward the nearest visible enemy within 3 tiles in one of 8 directions; stops on the tile before it; knockback 9 and pushes the enemy 1 tile if free. Blink: 3 tiles directly away from the nearest enemy, else the farthest free tile on that line; T5 sets `player.freeSpell = true` (next MP cost 0). Smoke Bomb: enemies within 3 → `aware = false`, `search = { x, y, wait: 2 }` (player's tile), cloud on the player's tile radius 1 for 2 turns.
- Searching (in `updateEnemyAwareness`): step toward `search.x/y` (A*; if no path, skip walking); when there or no path, `wait--`; at 0 delete `search`; while `search` exists, normal detection is blocked if the player stands in a cloud; being hit (`triggerHitFlash`) sets `aware = true` and deletes `search`.

- [ ] **Step 1: Write the failing test**: per skill, damage/area/position checks at tier 1 with Math.random 0.5 (e.g. Whirlwind hits 8 adjacent dummies for `round(ATK×1.2)` each; Chain Lightning hits 3 dummies `[1.3, 0.8, 0.8]×ATK`; Fan of Knives radius 2 + poison 3; Blink lands 3 tiles away; Charge ends adjacent and the target takes `round(ATK×1.5)`); Smoke Bomb makes 2 aware dummies unaware with `search`, the next hit on one is a sneak (×3); a searching dummy whose remembered tile is walled off clears `search` after 2 turns.
- [ ] **Step 2: Run** `node tests/newSkills.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/newSkills.mjs`, `node tests/high.mjs`. Expected: ALL PASS.
- [ ] **Step 5: Commit** `feat(skills): Whirlwind, Charge, Chain Lightning, Blink, Fan of Knives, Smoke Bomb`

### Task 7: New actives — Paladin, Necromancer, Ranger + Cursed, immunity, shield, zones

**Files:**
- Modify: `src/game/skillActions.js` (`consecration`, `divine_shield`, `curse_of_weakness`, `bone_armor`, `disengage`, `multishot`), `src/game/combat.js` (`damagePlayer`: `player.immuneTurns` → 0 damage + "IMMUNE"; `player.boneShield` absorbs first, T5 explodes for the absorbed total around the player when it breaks; enemy attacks ×0.6 when the attacker is `cursed`; `applyDamageToEnemy` ×1.25 vs `cursed`; `zones` list ticked in `postTurnSystems` — consecration deals ATK×0.5 to each enemy inside per turn), `src/game/render.js` (zone tiles, shield bar, 🕸 on cursed enemies)
- Test: `tests/newSkills.mjs` (extend)

**Interfaces:**
- Numbers per §5.7. Disengage: leap 3 tiles directly away from the nearest enemy (fallback: farthest free tile on the line), chill it 2 turns; T5 sets `player.freeShot = true` (the next `rangerShoot` skips `postTurnSystems`). Multishot: `getShootTargets()` first 3 (T5: 5), ATK×0.9 each, one turn. Curse: nearest visible enemy within 7, status `cursed` 5 turns (T5: also enemies within 2 of it).
- `immuneTurns`, `boneShield` tick/clear in `postTurnSystems`; both saved inside `player`.

- [ ] **Step 1: Extend the test**: Consecration places a 3×3 zone that hits a dummy inside for `round(ATK×0.5)` on each of the next turns and expires after 5; Divine Shield → telegraph, spike hazard and burn tick all deal 0 for 2 turns; Curse → cursed dummy's melee hit is ×0.6 (DEF 0, Math.random 0.5) and it takes ×1.25 from a basic attack; Bone Armor absorbs `round(maxHp×0.2)` (+5% per living skeleton) before HP drops; Disengage moves 3 away and chills; Multishot hits exactly the 3 nearest of 4 in-range dummies.
- [ ] **Step 2: Run** `node tests/newSkills.mjs`. Expected: FAIL on the new checks.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/newSkills.mjs`, `node tests/critical.mjs`, `node tests/damage.mjs`. Expected: ALL PASS.
- [ ] **Step 5: Commit** `feat(skills): Consecration, Divine Shield, Curse, Bone Armor, Disengage, Multishot`

### Task 8: Tier V signature bonuses (actives and ultimates)

**Files:**
- Modify: `src/game/skillActions.js` (all 30 actives/ultimates read `ctx.t5`)
- Test: `tests/tiers.mjs` (Playwright, new)

**Interfaces:** each `t5` effect exactly as §5.7 (e.g. Shield Slam stun 3; Battle Cry heals 15% max HP; Titan's Wrath radius 3; Fireball splashes the 8 tiles around the target; Frost Nova stuns 1 (freeze); Meteor second meteor on the next-nearest enemy; Shadowstep next hit sneak; Poison Blade poison spreads on death; Death Mark cooldown resets on kill; Holy Strike heals 50%; Lay on Hands 3 immune turns; Divine Judgment 5×5; Raise Skeleton no expiry; Drain Life heals 70%; Army 5 skeletons; Piercing Shot 2-turn stun on first hit; Snare 2 traps; Rain chills all hit; plus the 12 new actives' T5).

- [ ] **Step 1: Write the failing test**: one check per T5 (30), each setting `g.loadout.tiers[id] = 5`; plus Tier II/IV power (Whirlwind ×1.2 / ×1.4) and Tier III cooldown −1 on one skill.
- [ ] **Step 2: Run** `node tests/tiers.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/tiers.mjs`, `node tests/skills.mjs`. Expected: ALL PASS.
- [ ] **Step 5: Commit** `feat(skills): Tier V signature bonuses`

### Task 9: Key rows and regression

**Files:**
- Modify: `src/game/guideData.js` (PC "Class skills" keys `['1', '4', '6', '5']` note "Key 6 unlocks at Lv 7, key 5 is your Lv 10 Ultimate"; Android note "slots 1, 4, 6 and Ultimate 5"; gamepad row "Skills (1 / 4 / 6 / Ult)" keys `['A', 'Y', 'LT', 'RB']`), `tests/guideData.test.mjs`
- [ ] **Step 1:** Failing guide test for the three rows; implement; pass.
- [ ] **Step 2:** `npx vite build`; `node --test tests/*.test.mjs`; every Playwright suite (critical high medium low fuzz pickup howToPlay landscapeLayout phase3 stats damage scaling skills saves ranger loadout slots passives newSkills tiers). Expected: all pass except the known `low #26`.
- [ ] **Step 3:** `node tests/playtest.mjs`; report.
- [ ] **Step 4: Commit** `docs(guide): skill keys 1/4/6/5 and LT`
