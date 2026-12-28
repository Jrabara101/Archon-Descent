# Stage 4C Champions, Alternates and Going Live: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native, chosen by the owner). Steps use checkboxes.

**Goal:** ten named champions, four alternate guardians, the deferred fixes, and the ten biomes open to everyone.
**Architecture:** champions are modules in `src/game/foes/champions.js` found by `foeOf`; alternates are modules in `src/game/guardians/` with `alt: true`, chosen by `pickGuardian(biome, roll)`. Fixes come first, going live last.
**Spec:** docs/superpowers/specs/2026-12-28-stage4c-champions-golive-design.md

## Global Constraints
- Every signature leaves a way out (`foeMark`, `allCanStep`). State is plain JSON.
- Until Task 6, the switch-off game keeps its Daily fingerprints except where fix 1, 2 or 9 changes a floor on purpose.
- No push, tag or deploy.

## Review Focus
- A champion or alternate killed, stunned, pushed or reloaded mid-move: no orphan mark, lava lane, bone pile or hidden guardian left behind.
- Leviathan under water: auto-target, companions, damage over time and Boss Rush all cope, and the fight always ends.
- An old save (classic order, or saved with `devNewBiomes`) loads and finishes after the switch is gone.
- Story: either Void guardian ends it, once.
- Two champions or a champion with 4B enemies marking at once: a safe step remains.

### Task 1: Fixes 1, 2, 9 (generation)
Files: `generation.js`, `terrainNew.js`, `floors/rails.js`; test `tests/genFixes.mjs`.
- [ ] Failing tests: 300 floors, no enemy shares a tile or stands in an object; the same Daily built 3 times in one page is identical; no random-comparator sorts left in generation; the stairs stay reachable with shrines solid.
- [ ] `settleEnemies()` after generation (nearest free floor tile, no random draws); seeded shuffle helper; shrine check. Tests pass. Commit.

### Task 2: Fixes 3-8
Files: `guardians/*`, `terrainNew.js`, `render.js`, `combat.js`; test `tests/guardianFixes.mjs`.
- [ ] One failing test per fix, then the fix. Commit.

### Task 3: Champions
Files: create `foes/champions.js`; modify `foes/index.js`, `generation.js`, `combat.js`, `data.js`, `render.js`; tests `tests/champions.mjs`, `foes.test.mjs`.
- `CHAMPIONS`, `championFor(biome)`; `spawnChampion(x, y)` uses it once per floor.
- [ ] Failing tests for spawning, drops and each of the ten moves with its counter; build; pass. Commit.

### Task 4: Alternate guardians
Files: create `guardians/bishop.js`, `anvil.js`, `leviathan.js`, `hollow.js`; modify `guardians/index.js`, `generation.js`, `combat.js`, `skills.js`, `meta.js`, `data.js`, `render.js`; test `tests/guardianAlts.mjs`.
- `pickGuardian(biome, roll)`; `player.lastSkill` set on every successful cast.
- [ ] Failing tests per guardian (move, counter, half health, stun, reload), selection and story end; build; pass. Commit.

### Task 5: Balance and random play
- [ ] `guardianBalance.mjs` covers alternates; `championBalance.mjs`; `foeFuzz.mjs` meets champions and alternates. Tune to the spec's limits. Commit.

### Task 6: Going live
Files: `meta.js`, `accessCodes.js`, every `newBiomesOn` user, guide, Codex, route screen, release notes, tests.
- [ ] Failing test: a fresh production-like game has the branching path and the code is unknown; an old save finishes classic. Remove the switch. Commit.

### Task 7: Verification
- [ ] Every suite, production build, screenshots at 1280x800 and 390x844, one fresh review, one fix pass.
