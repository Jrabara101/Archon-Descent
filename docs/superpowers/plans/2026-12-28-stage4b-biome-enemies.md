# Stage 4B: Biome Enemies Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** 20 enemies with one trick each for the six new biomes and the Forges, behind the switch.
**Architecture:** a registry in `src/game/foes/` with one file per biome. The engine (`foes/index.js`) runs turns,
owned warnings, and hooks for shots, deaths and power. `spawnEnemy` picks from it for a new biome.
**Tech Stack:** existing ES modules; `node --test`; Playwright suites.
**Spec:** `docs/superpowers/specs/2026-12-28-stage4b-biome-enemies-design.md`

## Global Constraints
- Switch off: same enemies and same random draws as before.
- State on `enemy.fs` and marks on `telegraphs` is plain JSON.
- E2E suites at most two at a time, `high` alone; restart the dev server after editing `biomes.js`.

## Review Focus
- Haste, stun, death or reload between a mark and its blow: no unmarked hit, no orphan mark (Task 1).
- Several enemies marking at once: a safe step remains (Task 1).
- A death effect beside stairs, in a corridor or doorway: nothing cut off (Tasks 2, 3).
- Support enemies alone, with nobody to help: they still fight (Task 3).
- A mage or ranger against a glinting wraith: no infinite loop, no reflected hit from traps or companions (Task 4).

## Interfaces
Module: `{ id, biome, weight, base: {name, icon, color, ai, hp, atk, def, xp}, lore, every?, turn?(g, e, target, dist) => bool,
land?(g, e, hits), onShot?(g, e, victim), onDeath?(g, e), onTick?(g, e), power?(g, e) => mult }`.
Engine methods: `foeTurn(e, target)`, `foeTick(e)`, `foeMark(e, tiles, opts) => bool`, `breakFoeMove(e)`, `foeShot(e, victim)`,
`foeFell(e)`, `foePower(e)`. Exports: `FOES`, `foeOf(enemy)`, `foesFor(biome)`, `pickFoe(biome, roll)`.

### Task 1: Engine, rosters, Bestiary
Files: create `foes/index.js`, `foes/shared.js`, seven biome files (stats and lore); modify `generation.js`, `combat.js`,
`guardians/index.js`, `run.js`, `data.js`, `terrain.js`; test `foes.test.mjs`, `foeKit.mjs`.
- [ ] Failing tests: registry shape, weights sum to 100, averages within 15% of the model, rosters, switch off draws the same; mark lands once, dies with its owner, breaks on stun, lands under haste, survives a reload, refuses when no step is safe
- [ ] Implement; run; commit
### Task 2: Frostbound and Forges
- [ ] Failing `foeFrost.mjs` (runner line/length/blocked/dodge, slinger chill, wisp ice and stairs/corridor, imp burn and oil, smith aura) → implement → commit
### Task 3: Fungal and Hallowed
- [ ] Failing `foeFungal.mjs` (shambler cap, mender, rootsnare root rules, acolyte ward, penitent, censer arc and behind) → implement → commit
### Task 4: Prism and Storm
- [ ] Failing `foePrism.mjs` (split, glint, facet bounce, hound, stormcaller, golem) → implement → commit
### Task 5: Flesh
- [ ] Failing `foeFlesh.mjs` (gorger, tendril, spitter acid) → implement → commit
### Task 6: Cues
- [ ] Glint, ward and acid drawn and inspectable; reduced motion respected; screenshots at 1280 and 390 → commit
### Task 7: Balance and whole-game checks
- [ ] `foeBalance.mjs` against the old roster (turns 0.7–1.5x, HP lost 0.7–1.5x per biome); fuzz; full suites; build → commit
