# Phase 5 — Polish, then Release v2.3.0: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every skill, passive and tier its own readable feedback, honour Reduce Motion in combat, finish the guide text, then ship v2.3.0.

**Architecture:**
- All new visuals sit on the existing SVG FX layer (`addWorldFX` and the `fx*` helpers in `skills.js`) and the canvas particles in `render.js`.
- A new mixin, `src/game/motion.js`, holds:
  - the shared motion rules: Reduce Motion, knockback presets, the tier FX scale
  - a small timeline runner
  - per-skill visual recipes, one function each, called by the skill actions after their damage is applied
- Gameplay stays synchronous. Visuals never decide damage.

**Tech Stack:** React 18 + Vite 6, a mixin engine on `window.game`, SVG and CSS animations (`src/styles/fx.css`), node:test, and playwright-core against the dev server on :5173.

**Spec:** `docs/superpowers/specs/2026-12-03-progression-skills-overhaul-design.md` (§5.11, §5.12 icons, §5.13; release §6 item 6)

## Global Constraints

- Timing budget: "a normal skill's timeline finishes in **600 ms or less**, an Ultimate in **900 ms or less**. Impact hit-stop is 50–110 ms."
- Reduce Motion: "no shake or hit-stop; dashes and leaps cut to a fade-out and fade-in; particle counts halved."
- Knockback: "light 3, medium 5, heavy 9 (current default 5)".
- Tier visuals: "II is brighter and 10% larger; III adds trails and afterimages; IV adds bigger particles and stronger shake and hit-stop; V adds the signature effect plus a gold border on the skill icon in the HUD and the hub."
- Enemy state icons: "❗ alert, ❓ searching, 💫 stunned, 🕸 cursed".
- Release (§6.6):
  - bump `package.json` and `package-lock.json` to 2.3.0
  - `android/app/build.gradle`: `versionCode 6`, `versionName "2.3.0"`
  - `GAME_VERSION`
  - rewrite `CHANGELOG_ENTRIES` in `data.js`, following the v2.2.0 release commit 0626980
- Commit locally on `Enhancement-advanced`. No push, no deploy, no Android build or upload. Never stage the owner's unrelated files (listed in the Phase 4 plan).
- The soul economy formula stays as Phase 4 shipped it, depth × 5. The owner has not ruled on ×8. Phase 5 does not change balance numbers.

## Review Focus

1. Reduce Motion on: no camera shake and no hit-stop from any skill, shot, kill or boss slam. Dash, blink and leap show a fade, not a slide. (Task 1 test)
2. A run that ends (death, stairs, quitting to title) while a skill's visuals are still playing leaves no orphan SVG nodes and no timers that fire into the next run. (Task 1 test)
3. Visual timers that read an enemy which has since died, or a player that is null after game over, must not throw. (Task 2 test: cast each skill, then end the run at once)
4. The HUD belt and hub cards at Tier V show the gold border, and a Tier I to IV skill doesn't. Changing the tier in the hub updates the hub immediately and the belt on the next run. (Task 3 test)
5. The release bump changes the four version sources consistently, and old saves still load under 2.3.0. (Task 6 test)

---

### Task 1: Motion foundation

**Files:** Create `src/game/motion.js` and register it in `core.js`. Modify `render.js` (`triggerCameraShake`), `core.js` (hit-stop tick), the places that call `generateLevel`, `handleGameOver` and quit-to-title (to cancel visuals), `src/pages/Settings.jsx` (hint), and `fx.css` (fade-dash). Test: `tests/motion.mjs` (new).

**Interfaces (produces):**
- `KNOCK = { light: 3, medium: 5, heavy: 9 }` (exported).
- `engine.calmMotion() -> boolean`: true when `settings.reduceMotion`.
- `engine.hitStop(ms)`: sets `hitStopTimer = clamp(ms, 50, 110)`, or does nothing when calm. Every existing `this.hitStopTimer = N` site goes through it. The level-transition and game-over freezes are exempt and stay as they are.
- `triggerCameraShake` returns early when calm.
- `engine.particleCount(n) -> number`: `Math.max(1, Math.round(n / 2))` when calm, otherwise `n`.
- `engine.playTimeline(steps)`, where `steps` is `[{ at: ms, run: fn }]`. Each step runs on a timer tracked in `this.fxTimers`. A step whose `run` throws is caught and logged once. Returns the total length in ms.
- `engine.cancelVisuals()`: clears every `fxTimers` timer and empties `fxWorld`. It is called from `generateLevel`, `handleGameOver`, `startGame`, `startBossRush`, `startTrial` and the quit-to-title path.
- `engine.fxDash(from, to, color, ms)`. Normally an eased line of afterimages, one per tile, with an `ease-out` CSS timing. When calm it is a fade-out at `from` and a fade-in at `to`.
- `engine.tierFx(tier) -> { scale, bright, trails, big, shakeMul }`:
  - Tier I: scale 1.
  - Tier II and up: scale 1.1, bright true.
  - Tier III and up: trails true.
  - Tier IV and up: big true, shakeMul 1.4.
- The Settings toggle hint becomes "Turns off menu animations, screen shake and hit-stop, and softens dashes."

- [ ] **Step 1: Write the failing tests.** `tests/motion.mjs`:
  - (a) With `reduceMotion` on, Whirlwind, a kill, and `hitStop(90)` all leave `cameraShake.intensity` at 0 and `hitStopTimer` at 0.
  - (b) With it off, `hitStop(500)` clamps to 110.
  - (c) `particleCount(8)` gives 4 when calm and 8 otherwise.
  - (d) `playTimeline([{ at: 0 }, { at: 400 }])` returns 400.
  - (e) Start a timeline with a step at 300 ms, call `cancelVisuals()`, wait 400 ms: the step never ran, and `fxWorld.childNodes.length === 0`.
  - (f) `startGame` during a running timeline also cancels it.
  - (g) `fxDash` when calm adds a node with class `fx-fade-dash` and no `fx-afterimage` nodes.
- [ ] **Step 2: Run** `node tests/motion.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the Interfaces above.
- [ ] **Step 4: Run** `node tests/motion.mjs`, `tests/ranger.mjs` (its shots already honour Reduce Motion) and `tests/critical.mjs`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(fx): motion foundation — Reduce Motion in combat, timelines, knockback presets`

### Task 2: Per-skill visuals and enemy state icons

**Files:** Modify `src/game/motion.js` (recipes), `skillActions.js` (call the recipes and use KNOCK presets), `render.js` (❗ alert icon, hero alpha in smoke, Divine Shield bubble, Bone Armor bones and shield bar) and `fx.css`. Test: `tests/skillFx.mjs` (new).

**Interfaces (produces):**
- `engine.skillFx(id, ctx, info) -> number`. It runs the recipe for skill `id` as a timeline and returns its length in ms. `info` carries the targets and tiles the action already computed (`{ from, to, targets }`).
- One recipe for each of the 12 new actives, following the §5.11 bullet list:
  - **Whirlwind:** crouch for 100 ms, then 2 circling arcs and a dust ring.
  - **Charge:** dust, an `fxDash` with afterimages, then a 90 ms hit-stop.
  - **Chain Lightning:** a jagged bolt, redrawn every 40 ms, 90 ms per jump, with a white flash on each hit.
  - **Blink:** blue motes, then a ring that pops in with overshoot.
  - **Fan of Knives:** 8 spinning knives that ease out.
  - **Smoke Bomb:** an arcing bomb, then the cloud.
  - **Consecration:** a slam, then a gold glyph spreading over the zone.
  - **Divine Shield:** a gold bubble.
  - **Curse of Weakness:** a purple sigil drawn under the target over 300 ms.
  - **Bone Armor:** 6 orbiting bones.
  - **Disengage:** an arcing leap that takes 260 ms.
  - **Multishot:** arrows released 40 ms apart.
- The 18 original actives and ultimates keep their current visuals, wrapped as recipes so the timing budget can be measured.
- Knockback presets per skill:
  - Heavy: Charge, Shield Slam, Titan's Wrath.
  - Medium: Whirlwind, Holy Strike, Meteor Storm, Divine Judgment.
  - Light: Multishot, Fan of Knives, Chain Lightning, Piercing Shot.
- Enemy alert: when `aware` turns from false to true, set `enemy.alertUntil = now + 900`. The renderer draws ❗ above the enemy until then. 💫, ❓ and 🕸 already exist.
- The hero is drawn at `globalAlpha 0.5` while `playerInSmoke()` is true.
- While `immuneTurns > 0`, a gold bubble that rotates slowly is drawn around the hero. A hit while immune adds a ripple.
- While `boneShield > 0`, 6 orbiting bone dots are drawn, plus a bone-white bar above the HP bar sized `boneShield / boneShieldMax`. Each absorbed hit spawns one falling bone particle (with gravity and bounce).

- [ ] **Step 1: Write the failing tests.** `tests/skillFx.mjs`, for each of the 30 actives and ultimates (set up like `tiers.mjs`, Tier I):
  - (a) Casting adds at least one fx node.
  - (b) `skillFx` returns ≤ 600 for actives and ≤ 900 for ultimates.
  - (c) Cast, then `handleGameOver()` straight away, then wait 1 s: no page errors.

  Also check:
  - (d) An enemy hit while unaware gets `alertUntil` in the future.
  - (e) In smoke, the render pass sets the hero's alpha to 0.5. Spy on `ctx.globalAlpha` or expose `heroAlpha()`.
  - (f) Charge's knockback strength is 9, and Multishot's is 3.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, using the game-feel skill (layered, brief, eased, back to rest).
- [ ] **Step 4: Run** `node tests/skillFx.mjs`, `newSkills.mjs`, `tiers.mjs` and `skills.mjs`. Expected: PASS. Then take screenshots of four skills mid-animation and look at them.
- [ ] **Step 5: Commit.** `feat(fx): per-skill visuals, enemy alert icon, shield and smoke states`

### Task 3: Tier visuals

**Files:** Modify `motion.js`, `skillActions.js` (pass `tierFx` into the recipes), `src/components/Hud.jsx` (slot class), `src/pages/Hub.jsx` (card class) and `fx.css`/`hud.css`/`pages.css`. Test: `tests/skillFx.mjs`.

**Interfaces (produces):**
- Recipes read `this.tierFx(ctx.tier)`:
  - The scale multiplies radii.
  - `bright` adds `fx--bright`, a brightness filter.
  - `trails` adds afterimages to dash and projectile recipes.
  - `big` multiplies particle size by 1.5 and shake by `shakeMul`. Hit-stop goes +20 ms, still clamped.
  - At Tier V, the recipe adds its signature extra:
    - stun stars on Whirlwind, Charge and Smoke Bomb
    - the second meteor ring
    - light pillars for Divine Judgment and Consecration
    - a gold crack for Shield Slam
    - Smoke Bomb V's stun stars
- HUD: a slot at Tier V gets the class `skill-slot--t5`, a gold border. The tier comes from the HUD state, `cooldowns[slot].tier`.
- Hub: a skill card at Tier V gets `skill-card--max`, which already exists. Its icon gets a gold border.

- [ ] **Step 1: Write the failing tests.**
  - `tierFx(1).scale === 1`.
  - `tierFx(2)` gives scale 1.1 and bright.
  - `tierFx(3).trails` is true.
  - `tierFx(4).big` is true.
  - The Whirlwind node count at Tier IV is greater than at Tier I.
  - A HUD slot holding a Tier V skill has `.skill-slot--t5`, and a Tier IV slot doesn't.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node tests/skillFx.mjs`, `slots.mjs` and `hubPage.mjs`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(fx): tier visuals and Tier V gold borders`

### Task 4: Passive signals

**Files:** Modify `src/game/passives.js` (`passiveSignal` gains an fx recipe per passive) and `fx.css`. Test: `tests/passives.mjs` (extended).

**Interfaces (produces):**
- `PASSIVE_FX[id] = { cls, color }`, one entry for each of the 18 passives, following §5.11:
  - shield glint (Bulwark), afterimage (Evasion), blue hex flicker (Mana Shield)
  - soul wisp (Soul Harvest), steel-grey aura (Unbreakable), gold halo (Aura of Light)
  - crosshair glow (Eagle Eye, Steady Aim), red pulse (Bloodrage), coin sparkle (Cutpurse)
  - and so on for the rest
- `passiveSignal(label, color)` becomes `passiveSignal(id, label)`. It pulses the slot and adds an fx node with class `fx-passive fx-passive--<id>` on the hero. Every caller passes its id.

- [ ] **Step 1: Write a failing test.** Trigger 8 passives using the existing `passives.mjs` setups (Bulwark block, Evasion dodge, Mana Shield, Soul Harvest kill, Unbreakable below 30%, Aura tick, Cutpurse proc, Arcane Flow refund). Each adds a `.fx-passive--<id>` node.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Auras that happen every turn (Aura of Light ticking, Unbreakable while it holds) signal at most once every 3 turns.
- [ ] **Step 4: Run** `node tests/passives.mjs`. Expected: PASS.
- [ ] **Step 5: Commit.** `feat(fx): a visible signal for every passive`

### Task 5: Guide text and regression

**Files:** Modify `src/game/guideData.js` (`CLASS_SKILL_GUIDES` plus a basic attack line and starter passive per class, and the hub note), `src/components/HowToPlayModal.jsx`, `src/pages/ClassSelect.jsx` (abilities list = starting kit with keys 1 / 4 / 5 and the passive) and `src/game/data.js` (`CLASS_INFO.abilities` stays as is). Test: `tests/guideData.test.mjs` and `tests/howToPlay.mjs`.

**Interfaces (produces):**
- `CLASS_BASIC_ATTACK[cls]`: the Ranger's is "Longbow — range 4, full ATK; 70% when adjacent"; the other classes' is "Melee — bump an adjacent enemy for full ATK".
- `CLASS_SKILL_GUIDES[cls]` gains a passive entry `{ slotIndex: 'passive', name, desc }` taken from `starterKit(cls).passive`.
- `GUIDE_HUB_NOTE = "More skills and passives — and their tiers — are bought with souls in the Archon Hub."`

- [ ] **Step 1: Write failing tests.**
  - `CLASS_BASIC_ATTACK.ranger` equals the exact text above.
  - Every class guide has exactly one passive entry, and it is that class's starter passive.
  - `GUIDE_HUB_NOTE` is present.
  - `howToPlay.mjs`: the skills page shows the basic attack line and the hub note.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the full regression.**
  - `npx vite build`
  - `node --test tests/*.test.mjs`
  - every Playwright suite: the Phase 4 list plus motion and skillFx
  - `node tests/playtest.mjs`

  Expected: everything passes except the known `low #26`.
- [ ] **Step 5: Commit.** `docs(guide): basic attack lines, starter passive, hub note`

### Task 6: Release v2.3.0

**Files:** `package.json`, `package-lock.json` (root `version` and `packages[""].version`), `android/app/build.gradle`, `GAME_VERSION` (find it with grep), and `src/game/data.js` (`CHANGELOG_ENTRIES`). Test: `tests/version.test.mjs` (new).

- [ ] **Step 1: Write a failing test.** `package.json` version, both versions in `package-lock.json`, `GAME_VERSION`, the `versionName` in build.gradle and the first `CHANGELOG_ENTRIES` version all equal "2.3.0". `versionCode` is 6.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, following the shape of commit 0626980. The changelog covers Phases 1–5 in player words:
  - new stats and damage
  - the Ranger's longbow
  - the skill belt with passives and 12 new skills
  - tiers
  - the Archon Hub shop
  - souls ×5
  - visuals and Reduce Motion
- [ ] **Step 4: Run** the version test, `npx vite build`, and `tests/saves.mjs` (old saves load). Expected: PASS.
- [ ] **Step 5: Commit.** `chore(release): v2.3.0`. Do not tag, push or build the APK. Remind the owner about CI, staging, production and the APK asset name.
