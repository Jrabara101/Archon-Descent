# Stage 5A Companion Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (Native).

**Goal:** two skill slots, Energy, 18 skills and 27 SVG icons for the nine companions.
**Architecture:** pure data and rules in `companionData.js`; new handlers in `companionSkills.js`; engine hooks stay one-line; loadout lives in `meta.companions[id].{ownedSkills,loadout}` and is copied to `c.skills` when a run starts.
**Tech Stack:** JS modules, React, Playwright, node --test.
**Spec:** docs/superpowers/specs/2026-12-28-stage5a-companion-skills-design.md

## Global Constraints
Values exactly as in the spec tables. Daily floors unchanged (`biomePath`). Run browser suites two at a time.

## Review Focus
- Old meta and old runs without the new fields load and play.
- Renaming, upgrading or finishing a run keeps bought skills.
- A foe under water, dying or behind a wall is never a target.
- A skill with no target spends nothing and costs no turn.
- Belt fits 390 px.

### Task 1: data, rules, purchases
**Files:** companionData.js, meta.js, companions.js (endRun); tests/companionSkills.test.mjs
**Produces:** `COMPANION_SKILLS`, `companionSkillIds(cid)`, `companionLoadout(cid, st) -> {owned, slots}`, `buyCompanionSkill(cid, sid)`, `setCompanionSkill(cid, slot, sid)`
- [ ] Failing tests for data invariants, loadout repair, purchases, persistence; implement; commit
### Task 2: Energy, slots, 18 handlers
**Files:** companionSkills.js, companions.js, companionKits.js, partyControl.js, input.js; tests/companionSkills.mjs
**Produces:** `useCompanionSkill(c, {slot, manual})`, `companionAutoSkill(c)`, `useActiveLeaderSkill(slot)`
- [ ] One failing check per skill (steered and AI), Energy, keys; implement; commit
### Task 3: icons and screens
**Files:** companionSkillArt.js, Hud.jsx, HubMenagerie.jsx, Codex.jsx, css, guideData.js
- [ ] Failing art test for 45 ids and UI checks; implement; screenshots at both sizes; commit
### Task 4: balance, changelog, all suites, build, final review
