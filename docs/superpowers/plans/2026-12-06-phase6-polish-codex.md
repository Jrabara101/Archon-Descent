# Phase 6: Balance Pass, Bond Heart Perks, Codex Entries, Guide & What's New

> **For agentic workers:** Execute task-by-task using TDD (RED → GREEN), committing after each logical task on branch `feat/phase6-polish-codex`. Verify all unit tests, Playwright suites, and `npm run build` fresh before claiming completion.

**Goal:** Deliver Spec §13 Phase 6 — final balance pass (deep-floor Class Arsenal stat scaling + companion/player DPS & survivability balance guard), Bond Heart perks (1–5♥ with 5♥ custom rename), expanded Codex tabs (Companions, Arsenal & Forge, Black Market), 5 new Phase 1–5 achievements (plus fixing legacy `lore_keeper` / `ascendant` checks), How-to-Play guide polish, and refreshed What's New entries.

**Compatibility Contracts:**
- Keep `GAME_VERSION = '2.3.0'` across all four version sources (`tests/version.test.mjs`).
- Keep `CHANGELOG_ENTRIES.length` between 5 and 8 and preserve all `tests/version.test.mjs` keyword assertions.
- Bond Heart 1♥ (`bondXp < 20`) preserves exact baseline affection (60), stats, gauge gain, and revive cost so zero existing tests regress.
- `arsenalStatAtDepth(base, depth, slot)` returns `base` unchanged for `depth <= 4` so early-floor stats and `tests/companionShops.mjs` remain unchanged.

---

## Task 1: Balance Pass, Bond Heart Perks & Achievements
- **TDD RED:** Create `tests/companionBalance.test.mjs` asserting:
  - Spec §2 anti-goal: no single companion out-DPSes a paced player across depths 1, 5, 10, 20, 30, 40, 50.
  - Survivability guard: no Tier III companion is one-shot (survives ≥3 normal hits) across depths 5–40.
  - `arsenalStatAtDepth(base, depth, slot)` preserves exact base at depth ≤ 4 and scales cleanly from B08 through B30.
  - `BOND_PERKS` / `bondPerkFor(hearts)` defines 1–5♥ perks (1♥ neutral baseline, 2♥ +10 starting affection, 3♥ +10% Bond Gauge & memory barks, 4♥ Devoted start 80 & -15% revive cost, 5♥ +5% stats & rename).
- **TDD GREEN:**
  - Add `arsenalStatAtDepth` to `src/game/arsenalData.js`; wire into `src/game/items.js` (`getShopStock`, `buyShopItem`).
  - Add `BOND_PERKS`, `bondPerkFor`, `COMPANION_MEMORY_BARKS` to `src/game/companionData.js`; wire into `src/game/companions.js` (`makeCompanion`, `refreshCompanionStats`, `addGauge`, `getRevives`, `reviveCompanion`, `companionFloorStart`), `src/game/meta.js` (`companionState` preserving `nickname`, `renameCompanion`, `endRunCompanions` preserving `nickname`), and `src/pages/HubMenagerie.jsx` (perk summary + 5♥ rename button).
  - Fix `lore_keeper` & `ascendant` checks in `src/game/data.js`, add 5 new achievements (`full_pack`, `elemental_alchemist`, `master_smith`, `dark_bargain`, `soulbound_friend`), and track `reactionsTriggered`, `reactionsSeen`, `maxWeaponUpgrade`, `blackMarketPacts`, `pactsSealed` in `combat.js`, `items.js`, and `meta.js`.

## Task 2: Expanded Codex Entries (`src/pages/Codex.jsx`, `src/styles/pages.css`)
- Add 3 new tabs to Codex (`Companions`, `Arsenal & Forge`, `Black Market`) alongside `Bestiary`, `Lore`, `Achievements`, and `Run history`.
- Companions tab: all 9 companions with unlock/tier/Bond Hearts/perk, base stats, personality, favourite food, passive/skill/ultimate, evolution, and gear unlocked progress (`X/10`).
- Arsenal & Forge tab: all 30 Class Arsenal items grouped by class with Hub tier progress (`X/30`), plus all 8 Arcane Anvil Enchants and 4 Element Reactions (marking triggered reactions).
- Black Market tab: all 6 Wandering Black Market cursed bargains (upside, curse, and times sealed), plus Beastmaster Collars (8) and Field Supplies reference.
- Responsive styling in `src/styles/pages.css` with wrapping/scrollable tabs, `>=44px` tap targets, and zero horizontal overflow on `360x740` and `800x360`.

## Task 3: How-to-Play Guide Polish & What's New (`src/game/guideData.js`, `src/game/data.js`, `CHANGELOG.md`)
- Update `GUIDE_CONTROLS` (PC `C / 7` & Android ready-chip manual companion ultimate controls), `GUIDE_INVENTORY` (Bond Hearts 1–5♥ perks & 5♥ rename), and `GUIDE_WIN` (Archon Hub Skills, Menagerie, Class Arsenals & stat upgrades).
- Update `CHANGELOG_ENTRIES` (8 tight bullets summarizing the full v2.3.0 + Phases 1–6 feature set while passing all `tests/version.test.mjs` checks) and extend `CHANGELOG.md` `[Unreleased]`.
- Extend `tests/guideData.test.mjs` with Phase 6 guide coverage assertions.

## Task 4: Playwright E2E (`tests/phase6Polish.mjs`), Full Verification & Fresh `pro` Code Review
- Write `tests/phase6Polish.mjs` covering:
  - Bond Hearts 1♥–5♥ runtime effects (starting affection, gauge boost, revive discount, 5♥ +5% stats, 5♥ nickname rename in Menagerie & in-run HUD/logs).
  - Deep-floor Class Arsenal stat scaling at B12/B20 vs unchanged B04.
  - All 5 new achievements triggering + `lore_keeper` fix.
  - All 7 Codex tabs rendering accurately (Companions, Arsenal & Forge, Black Market, Bestiary, Lore, Achievements, Run history) + `360x740` and `800x360` layout checks.
  - What's New modal & updated How-to-Play guide.
- Run syntax checks, `node --test tests/*.test.mjs`, `npm run build`, and full Playwright regression suite on an isolated Vite server.
- Dispatch fresh `pro` whole-branch code reviewer against `git diff main..HEAD`, address any Critical/Important findings via TDD RED→GREEN, and re-verify fresh.
