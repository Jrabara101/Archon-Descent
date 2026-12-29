# Stage 5B Biome Companions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native), task by task.

**Goal:** ten companions, one per biome, five at a time.
**Architecture:** roster data in `companionRoster.js`, merged into `COMPANION_DB` by `companionData.js`; behaviour in one mixin, `companionWilds.js`, which also exports the id -> method maps; one-line hooks elsewhere.
**Spec:** `docs/superpowers/specs/2026-12-29-stage5b-biome-companions-design.md` (its numbers bind every task)

## Global Constraints
- Today's nine play and measure as before; old saves load; `applyStatus` turns are N+1 when N enemy turns are meant.
- `under`, `dying` and walled-off foes are never targets. Never move guardians or `ai: 'rooted'`.

## Review Focus
- A foe pulled or banished with no free tile: skill does nothing or only hurts, never stacks two actors on a tile.
- Save and reload in the middle of a turret, shield, held foe or storm.
- The companion that owns a machine, mine or held foe is knocked down.
- Leading with a new companion and with two of them together.
- A floor change while a buff runs.

## Tasks
- [ ] **1. First five** (rattles, cogwick, owl, turtle, toad). Tests first: `tests/companionWilds.mjs` (browser, one check per skill, passive, ultimate, from the spec row) and data counts in the unit tests. Then roster, mixin, hooks (`damagePlayer` shield, `enemyAttackPower`, `updateAllies` machines, trap mines, `knockDownCompanion`), 25 icons, 20 gear pieces. Balance run. Commit.
- [ ] **2. Second five** (stag, quill, stormwing, sanguine, voidling), same shape: hooks in `applyDamageToEnemy`, `tryAvoidAttack`, `damageCompanion`, `companionAttack`, `companionBasicAttack`; 25 icons, 20 gear. Balance run. Commit.
- [ ] **3. Menagerie filters**, Codex and guide counts, news, CHANGELOG. `tests/menageriePage.mjs`, `tests/companionSkillsPage.mjs`. Phone and PC screenshots. Commit.
- [ ] **4. All suites, build, final review by a fresh reviewer, one fix pass.**
