# Phase 5: Merchant Camp v2 & Wandering Black Market Implementation Plan

> **For agentic workers:** Execute task-by-task using TDD (RED → GREEN), committing after each logical task on branch `feat/phase5-merchant-v2`. Verify all unit tests, Playwright suites, and `npm run build` fresh before claiming completion.

**Goal:** Deliver Spec §11 (Merchant Camp v2 & Wandering Black Market): rotating seeded Supplies with Gold Reroll, carried combat consumables (Bomb, Teleport Scroll, Revive Token), Elixir of Luck, Companion Treats, Beastmaster Collars (interoperable with Phase 4 Anvil enchanting), and the rare Wandering Black Market event with 6 cursed bargains carrying real mechanical costs.

**Architecture:**
- New pure data module `src/game/merchantData.js` (zero DOM/engine coupling) containing seeded PRNG helpers, supply catalog, reroll cost curve, treat XP formula, 8 Beastmaster collars, Beastmaster stall items, and 6 Wandering Black Market cursed bargains.
- Engine integration across `src/game/items.js`, `src/game/combat.js`, `src/game/companions.js`, `src/game/companionKits.js`, `src/game/passives.js`, `src/game/skills.js`, `src/game/skillActions.js`, `src/game/generation.js`, `src/game/run.js`, `src/game/core.js`, `src/game/input.js`, `src/game/render.js`.
- UI updates in `src/components/Modals.jsx` (Merchant Camp v2 + `BlackMarket` modal), `src/components/Hud.jsx` (carried consumables pack strip, drawer Field Supplies & Cursed Pacts, Luck & No Healing vitals chips), `src/styles/components.css`, `src/styles/hud.css`, `src/game/guideData.js`, and `CHANGELOG.md`.

**Compatibility Contracts:**
- Keep `GAME_VERSION = '2.3.0'`.
- Preserve `tests/companionShops.mjs` contracts (`getShopStock().foods`, `stock.gear`, `stock.arsenal`, `stock.revives`, 5 Shop `<h3>` headings: `Supplies`, `Food`, `Beastmaster`, `Armory`, `Revive`, manual `g.shopOffer = { level, gear, arsenal }` resilience).
- Preserve `tests/landscapeLayout.mjs` and `tests/companionHud.mjs` HUD geometry when no consumables are owned (`pack-strip` renders only when at least one carried consumable has count > 0).
- Full backward compatibility with existing `archonDescent_autosave` saves (defaulting missing `runSeed`, `consumables`, `luckTurns`, `cursedItems`, `blackMarketOffer`).

---

## Task 1: Pure Merchant v2 & Black Market Data (`src/game/merchantData.js` + `tests/merchantData.test.mjs`)
- **TDD RED:** Create `tests/merchantData.test.mjs` covering:
  - Deterministic seeded supply & collar & Black Market picks for `(runSeed, level, rerollCount)`.
  - Supply shelf returns 6 slots (always `pot_hp` + `pot_mp` + 4 distinct rotating seeded items).
  - Reroll cost curve (`25, 50, 75, 100, 125, 150` capped at `150`).
  - `treatXp(avgLevel)` scales cleanly from Lv 1 through Lv 50 without returning `Infinity` or `NaN`.
  - All 8 Beastmaster collars have valid IDs, icons, positive prices, and either `stats`, `gaugePct`, or valid `enchant` in `ENCHANT_MAP`.
  - All 6 Wandering Black Market cursed items have distinct IDs, upside text, curse text, positive price, and `pickBlackMarket` excludes already-owned cursed IDs.
- **TDD GREEN:** Implement `src/game/merchantData.js`, run `node --test tests/*.test.mjs`.

## Task 2: Engine — Seeded Supplies, Gold Reroll, Consumables, Treats, Collars & Elixir of Luck
- Update `src/game/run.js`: initialize & persist `runSeed`, `player.consumables = { bomb: 0, teleport_scroll: 0, revive_token: 0 }`, `player.luckTurns = 0`, `cursedItems = []`, `blackMarketOffer = null` with safe resume defaults.
- Update `src/game/items.js`:
  - `getShopOffer()` uses deterministic `shopRng(runSeed, level, rerollCount)` to pick `supplies` (4 rotating), `gear` (up to 3), `collars` (2), `arsenal` (up to 2). Gracefully fills missing fields when tests set `this.shopOffer = { level, gear, arsenal }`.
  - `getShopStock()` returns `{ supplies, foods, gear, collars, beastmasterSupplies, arsenal, revives, rerollCost, rerollCount }`.
  - `rerollShop()` deducts `rerollCost(rerollCount)`, increments `rerollCount`, re-rolls rotating shelves deterministically, saves autosave.
  - `buyShopItem(id, targetCid)` handles `bomb`, `teleport_scroll`, `elixir_luck`, `treat`, `spiced_jerky`, `revive_token`, `beast_treat`, and Beastmaster collars (preserving existing Anvil enchant when equipping a stat collar, and updating `enchantCompanionCollar` to preserve Beastmaster collar stats!).
  - `useConsumable(id)` handles Bomb (radius-2 AoE + barrels/crates + turn), Teleport Scroll (safe random floor blink + pull companions + turn), Revive Token (field revive at 50% HP, free action).
  - Elixir of Luck hooks in `core.js` (`getCritChance` +15%), `items.js` (`dropGoldAt` +35%, `generateProceduralItem` upgraded rarity weights), `combat.js` (`postTurnSystems` decrements `luckTurns`).
- Update `src/game/companions.js`: include `c.gear.collar.stats` in `refreshCompanionStats`, `c.gear.collar.gaugePct` in `addGauge`, and `c.gear.collar.procBonus` in `companionAttack`.
- Update `src/game/input.js`: bind `KeyB` (Bomb), `KeyT` (Teleport Scroll), `KeyR` (Revive Token).

## Task 3: Engine — Wandering Black Market Rare Event & 6 Cursed Bargains
- Update `src/game/generation.js`: `maybeSpawnBlackMarket(rooms)` spawns `{ x, y, type: 'black_market', icon: '🎭' }` on 25% of Merchant Camp floors and 12% of depth ≥ 3 Dungeon/Cavern floors (never Boss/Endless/Trial).
- Update `src/game/render.js`: render `black_market` shrines in crimson (`#f43f5e`) on minimap.
- Update `src/game/items.js`: `hasCursedItem(id)`, `canPlayerHeal()`, `getBlackMarketOffer()`, `getBlackMarketStock()`, `openBlackMarket()`, `buyBlackMarketItem(id)`.
- Wire all 6 cursed bargains cleanly across `combat.js`, `core.js`, `passives.js`, `skills.js`, `skillActions.js`, `companions.js`, `companionKits.js`, `items.js`, `generation.js`, `run.js`:
  1. `blood_oath`: +50% ATK, cannot heal HP by any means (`canPlayerHeal()` enforced on every heal path).
  2. `shattered_crown`: +25% Crit (cap 85%) & 2.5× Crit damage, -35% Max HP.
  3. `abyssal_ledger`: +100% Gold drops & +15% ATK, +35% incoming damage.
  4. `void_hourglass`: -2 skill cooldowns (min 1) & +25% Max MP, casting a skill drains 8% Max HP (min 1 HP left).
  5. `alphas_bargain`: Companions +45% ATK & +25% Max HP, player ATK -25%.
  6. `plague_censer`: Basic hits inflict Poison & Bleed, double damage from traps/lava/hazards and DoTs.

## Task 4: UI — Merchant Camp v2, Wandering Black Market Modal & HUD Consumables
- Update `src/game/core.js`: include `consumables`, `luck`, `cursedItems`, and `noHealing` in `emitHud()`.
- Update `src/components/Modals.jsx`:
  - `Shop`: Reroll button (`data-shop-reroll`) with rising gold cost, rotating Supplies (6 slots), Beastmaster companion target selector + Collars + Revive Token + Beastmaster Treat, keeping all 5 headings (`Supplies`, `Food`, `Beastmaster`, `Armory`, `Revive`).
  - `BlackMarket` (`MODALS.blackMarket`): wide crimson-toned modal showing 3 cursed bargains with clear Upside and Curse blocks, gold readout, Claimed state, and status feedback.
  - `Anvil` Enchant tab: show Beastmaster collar name if equipped alongside enchant status.
- Update `src/components/Hud.jsx`:
  - Vitals chips for `🍀 Luck N` and `🩸 No Healing`.
  - Conditional `.pack-strip` above `.belt` when any carried consumable (`bomb`, `teleport_scroll`, `revive_token`) has count > 0.
  - Character Drawer: **Field Supplies** section (use buttons for Bomb, Teleport Scroll, Revive Token) and **Cursed Pacts** section when active.
- Update `src/styles/components.css` & `src/styles/hud.css` ensuring `>=44px` tap targets and zero overflow at `360x740` and `800x360`.

## Task 5: Guide, Changelog, Playwright E2E (`tests/merchantV2.mjs`), Full Verification & Fresh `pro` Review
- Update `src/game/guideData.js` (Controls for B/T/R, Merchant Camp v2 supplies/reroll/collars/Black Market) and `CHANGELOG.md` `[Unreleased]`.
- Write `tests/merchantV2.mjs` verifying:
  - Seeded supplies (6 slots, deterministic per floor/reroll), Gold Reroll cost escalation & shelf refresh.
  - Bomb AoE + barrel blast, Teleport Scroll blink + companion pull, Elixir of Luck crit/gold/rarity buff & tick-down, Treats companion XP scaling.
  - Beastmaster Collars (stat bonus + gauge bonus + pre-enchanted proc + Anvil enchant preservation), Revive Token field revive.
  - Wandering Black Market spawn/modal + all 6 cursed items (upside + real downside enforced, including Blood Oath blocking potions/skills/lifesteal/sanctuary/mending dust/purify HP/level-up HP).
  - Save/resume persistence for consumables, luck, shop reroll count, collars, and cursed pacts.
  - Mobile & landscape UI checks (`360x740`, `800x360`) for Shop, Black Market, and HUD with consumables (`>=44px` tap targets, zero horizontal overflow).
- Run syntax checks, `node --test tests/*.test.mjs`, `npm run build`, and full Playwright regression suite on port `5175`.
- Dispatch fresh `pro` whole-branch code reviewer, fix any Critical/Important findings via RED→GREEN, re-verify everything fresh, and clean up.
