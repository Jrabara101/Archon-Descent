# Merchant Camp Sectioned Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Merchant Camp modal as a wide window with one framed section per purchase category. Each section holds item cards in rows that wrap, under a sticky header with the gold readout and section jump-chips.

**Architecture:** This is a UI-only change. The `Shop` component in `src/components/Modals.jsx` is split into a small `ShopSection` wrapper and a vertical `StockCard`. Section order and visibility are derived from `engine.getShopStock()`, which keeps its current shape. Styling lives in `src/styles/hud.css`, next to the existing `.stock` rules. No game logic changes.

**Tech Stack:** React 18 and Vite, plain CSS with the existing design tokens, and Playwright (`playwright-core` with system Chrome) for browser tests against the dev server at `http://localhost:5173/`.

**Spec:** `docs/superpowers/specs/2026-12-18-merchant-shop-layout-design.md`

## Global Constraints

- Game rules are untouched: `getShopStock`, `buyShopItem`, `rerollShop`, prices and stock stay as they are.
- The wide modal is `Modal wide` (46 rem), the same as the Black Market.
- These test hooks must keep working: `.stock__item`, `[data-stock]`, `[data-shop-reroll]`, `[data-collar-target]`, `.stock__owned`, `.stock__item--on`, and `[role="status"]` for the purchase message.
- Touch targets are at least 44 px. Text is no smaller than `--fs-xs`. There is no horizontal page scroll at 360 px width.
- Hover changes only colour or border, never scale. Respect `prefers-reduced-motion`.
- Add no new dependencies. Use only existing tokens (`--surface-2`, `--line`, `--gold-soft`, `--space-*`, `--fs-*`, `--r-control`, `--green`, `--red`, `--violet`).
- `GamepadNav` (spatial, rect-based) must reach every enabled card.

## Review Focus

1. **Long names or descriptions.** For example, the Teleport Scroll text spans 2 lines today. Cards in one row must keep the same height, and the price row must stay at the bottom. The description is clamped to 3 lines, with the full text in `title`. Test in Task 2.
2. **The purchase message is easy to miss.** After buying a card at the bottom of the shop, the `[role="status"]` message must be visible without scrolling, so it lives in the sticky bar. Test in Task 1.
3. **Phone landscape (740×360).** The sticky bar must not take more than about a third of the visible window height. Test in Task 2.
4. **Reroll keeps focus.** After a reroll the shelf contents change, and focus must stay on the Reroll button rather than dropping to `<body>`. Test in Task 3.
5. **Sections appear and vanish.** Collars appear only with a party, and Revive only when someone is down. The jump-chips must match the sections that are shown, with no chip pointing at a missing section. Test in Task 1.

---

### Task 1: Section structure, cards and sticky bar (markup)

**Files:**
- Modify: `src/components/Modals.jsx` (`StockButton` → `StockCard`, plus a new `ShopSection` and a rewritten `Shop`)
- Create: `tests/merchantLayout.mjs`
- Modify: `tests/merchantV2.mjs` (heading check at about line 439)

**Interfaces:**
- Produces:
  - `ShopSection({ id, title, hint, tone, actions, children })`. It renders `<section className={`shop-sec shop-sec--${tone}`} data-shop-section={id} id={`shop-sec-${id}`} aria-labelledby=…>`, with an `<h3 className="shop-sec__title">` whose text is exactly `title`. `hint` is a `<p className="shop-sec__hint">`. `actions` sits on the right of the header.
  - `StockCard({ it, gold, onBuy, owned, worn, forName })`. It renders one `<button className="stock__item …" data-stock={it.id} title={it.desc}>` containing `.stock__icon`, `.stock__owned` (only when `owned > 0`, text `×N carried`), `.stock__name`, `.stock__desc`, and `.stock__price`. It adds the class `stock__item--poor` when `gold < it.price` and the item is not locked. Worn keeps `stock__item--on`.
  - Section ids, in order: `supplies`, `food`, `treats`, `collars`, `gear`, `armory`, `revive`.
  - Titles (exact): `Supplies`, `Food`, `Beastmaster treats`, `Collars`, `Companion gear`, `Armory`, `Revive`.
  - A sticky bar: `<div className="shop-bar" data-shop-bar>` holding `.modal__gold`, the purchase status `<p role="status">`, and `<nav className="shop-jump" aria-label="Shop sections">` with one `<button data-shop-jump={id}>` per shown section.

- [x] **Step 1: Write the failing test** `tests/merchantLayout.mjs`. Reuse the `openPlay` setup pattern from `tests/merchantV2.mjs`, with party `['wolf','golem']`, level 4 and gold 600. Then:

```js
// after window.game.openShop()
r = await run(() => ({
  ids: [...document.querySelectorAll('[data-shop-section]')].map(s => s.dataset.shopSection),
  titles: [...document.querySelectorAll('.shop-sec__title')].map(h => h.textContent.trim()),
  chips: [...document.querySelectorAll('[data-shop-jump]')].map(b => b.dataset.shopJump),
  wide: document.querySelector('.modal').classList.contains('modal--wide'),
  bar: !!document.querySelector('[data-shop-bar] .modal__gold'),
  reroll: !!document.querySelector('[data-shop-section="supplies"] [data-shop-reroll]'),
  collarPickerInCollars: !!document.querySelector('[data-shop-section="collars"] [data-collar-target]'),
}));
check('layout: sections in spec order, only shown ones', JSON.stringify(r.ids) === JSON.stringify(['supplies','food','treats','collars','gear','armory'].filter(id => r.ids.includes(id))) && r.ids[0] === 'supplies' && r.ids.includes('armory'));
check('layout: chips match shown sections exactly', JSON.stringify(r.chips) === JSON.stringify(r.ids));
check('layout: wide modal, gold in sticky bar, reroll in Supplies header, collar picker in Collars', r.wide && r.bar && r.reroll && r.collarPickerInCollars);
// Revive appears only when a companion is down
await run(() => { const g = window.game; g.ui.closeAllModals(); g.knockDownCompanion(g.companions()[0], 'test'); g.openShop(); });
check('layout: revive section + chip appear when a companion is down', await run(() => !!document.querySelector('[data-shop-section="revive"]') && !!document.querySelector('[data-shop-jump="revive"]')));
// purchase message lives in the sticky bar
await page.click('[data-stock="pot_hp"]');
check('layout: purchase status is inside the sticky bar', await run(() => !!document.querySelector('[data-shop-bar] [role="status"]')));
// card anatomy + poor state
r = await run(() => { const g = window.game; g.player.gold = 0; g.emitHud(); return null; });
await page.waitForTimeout(150);
check('layout: unaffordable cards get stock__item--poor and stay disabled', await run(() => { const c = document.querySelector('[data-stock="pot_hp"]'); return c.classList.contains('stock__item--poor') && c.disabled; }));
```

- [x] **Step 2: Run it and confirm it fails**

Run: `node tests/merchantLayout.mjs http://localhost:5173/`. Expected: FAIL on `layout: sections in spec order` (no `[data-shop-section]` yet).

- [x] **Step 3: Implement `ShopSection`, `StockCard` and the new `Shop` in `src/components/Modals.jsx`**

- Section visibility:
  - `supplies`: always shown.
  - `food`: always shown, with the empty text "Nothing on offer this floor.".
  - `treats`: shown when `beastmasterSupplies.length`.
  - `collars`: shown when `collars.length && party.length`.
  - `gear`: always shown, with the empty text "No companion gear on offer this floor.".
  - `armory`: always shown, with the empty text "Nothing on offer this floor.".
  - `revive`: shown when `revives.length`.
- Hints: copy the current muted lines verbatim (Supplies, Food). For the others: Treats "Snacks and boosts for your companions.", Collars "Pick who wears it, then buy.", Companion gear "Weapons and armour for your party.", Armory "Arsenal gear for your class.", Revive "Bring a fallen companion back.".
- Tones: `supplies` cyan, `food` green, `treats`/`collars`/`gear` violet, `armory` gold, `revive` red.
- The bark `<p className="modal__lede">` stays above the bar.
- Remove the old `StockButton`. It is used only by `Shop`; check with `grep -rn StockButton src`.

- [x] **Step 4: Update the `merchantV2.mjs` heading check** (around line 439):
  - It reads `.shop-sec__title`, not `h3`.
  - The expected titles are `['Supplies','Food','Companion gear','Armory']`.
  - The supplies shelf selector becomes `[data-shop-section="supplies"] .stock`.

- [x] **Step 5: Run the tests and confirm they pass**

Run: `node tests/merchantLayout.mjs http://localhost:5173/`, `node tests/merchantV2.mjs http://localhost:5173/` and `node tests/companionShops.mjs http://localhost:5173/`. Expected: all exit 0, with no FAIL lines.

- [x] **Step 6: Commit**

```bash
git add src/components/Modals.jsx tests/merchantLayout.mjs tests/merchantV2.mjs
git commit -m "feat(merchant): sectioned Merchant Camp markup with cards, sticky bar and jump-chips"
```

### Task 2: Horizontal card grid and section styling (CSS)

**Files:**
- Modify: `src/styles/hud.css` (`.stock`, `.stock__*` and the new `.shop-*` rules, around line 419)
- Modify: `src/styles/components.css` (`.shop__head` / `.shop__reroll`, lines 529-532: remove or rename to `.shop-sec__*`)
- Test: `tests/merchantLayout.mjs`

**Interfaces:**
- Consumes: the class names and `data-*` hooks from Task 1.
- Produces: CSS only.

- [x] **Step 1: Add the failing layout checks to `tests/merchantLayout.mjs`.** Define a helper `layoutAt(w, h)` that resizes the page, reopens the shop and returns the measurements below.

```js
const m = (w, h) => /* page.setViewportSize({width:w,height:h}); reopen shop; */ run(() => {
  const cards = [...document.querySelectorAll('[data-shop-section="supplies"] .stock__item')];
  const tops = cards.map(c => Math.round(c.getBoundingClientRect().top));
  const perRow = tops.filter(t => t === tops[0]).length;
  const modal = document.querySelector('.modal');
  const row = cards.filter(c => Math.round(c.getBoundingClientRect().top) === tops[0]);
  return {
    perRow,
    sameHeight: new Set(row.map(c => Math.round(c.getBoundingClientRect().height))).size === 1,
    minH: Math.min(...cards.map(c => c.getBoundingClientRect().height)),
    docOverflow: document.documentElement.scrollWidth > innerWidth,
    modalOverflowX: modal.scrollWidth > modal.clientWidth,
    contentH: modal.scrollHeight,
    barH: document.querySelector('[data-shop-bar]').getBoundingClientRect().height,
    viewH: innerHeight,
  };
});
// 1280x800: perRow >= 4, sameHeight, contentH <= 1100 (spec: down from ~1,740)
// 390x844: perRow === 2, minH >= 44
// 360x740: perRow >= 2, !docOverflow, !modalOverflowX
// 740x360 (phone landscape): barH <= viewH / 3, !docOverflow
// sticky: scroll .modal to bottom, the [data-shop-bar] top is within 2 px of the .modal top
```

- [x] **Step 2: Run it and confirm it fails**

Run: `node tests/merchantLayout.mjs http://localhost:5173/`. Expected: FAIL on `perRow >= 4` at 1280, because cards are still single-column rows.

- [x] **Step 3: Write the CSS in `src/styles/hud.css`**

- `.stock`: `display:grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: var(--space-2)`.
- `.stock__item`: a vertical flex column, `min-height: 44px`, `height: 100%`. The price row gets `margin-top: auto`. `.stock__desc` is clamped with `-webkit-line-clamp: 3`.
- `.stock__item--poor .stock__price`: muted red.
- `.shop-sec`: a framed panel (`--surface-2` background, `--line` border, `--r-control` radius, with a 3 px left border in the section tone).
- `.shop-bar`: `position: sticky; top: calc(-1 * var(--space-5)); z-index: 2`. The value offsets `.modal` padding so the bar sits flush. Give it a solid background so cards don't show through.
- `.shop-jump`: a horizontal flex of chip buttons, each `min-height: 44px`, wrapping. Use `overflow-x: auto` only below 420 px.
- Under 420 px, use `minmax(8.5rem, 1fr)` so 2 cards fit per row at 360–390 px.
- Hover changes `border-color` only.
- Remove or rename the dead `.shop__head` and `.shop__reroll` rules in `components.css`, keeping the 44 px reroll height in the new rule.

- [x] **Step 4: Run the tests and confirm they pass**

Run: `node tests/merchantLayout.mjs http://localhost:5173/` and `node tests/landscapeLayout.mjs http://localhost:5173/`. Expected: both exit 0.

- [x] **Step 5: Commit**

```bash
git add src/styles/hud.css src/styles/components.css tests/merchantLayout.mjs
git commit -m "style(merchant): wrapping card grid, framed sections and sticky shop bar"
```

### Task 3: Jump-chips, focus and motion

**Files:**
- Modify: `src/components/Modals.jsx` (`Shop`)
- Test: `tests/merchantLayout.mjs`

**Interfaces:**
- Consumes: `[data-shop-jump]` buttons and `#shop-sec-${id}` from Task 1.
- Produces: `jumpTo(id: string): void` inside `Shop`.

- [x] **Step 1: Add the failing checks**

```js
// at 1280x800, gold 600
await page.click('[data-shop-jump="armory"]'); await page.waitForTimeout(500);
check('jump: Armory section header is visible below the sticky bar', await run(() => {
  const s = document.querySelector('[data-shop-section="armory"]').getBoundingClientRect();
  const bar = document.querySelector('[data-shop-bar]').getBoundingClientRect();
  return s.top >= bar.bottom - 2 && s.top < innerHeight;
}));
check('jump: focus moves to the first enabled card in Armory (or the section when none)', await run(() =>
  document.activeElement.closest('[data-shop-section="armory"]') !== null));
await page.click('[data-shop-reroll]'); await page.waitForTimeout(200);
check('reroll keeps focus on the Reroll button', await run(() => document.activeElement && document.activeElement.hasAttribute('data-shop-reroll')));
// reduced motion: emulate and confirm scroll-behavior is instant
await page.emulateMedia({ reducedMotion: 'reduce' });
check('jump: no smooth scrolling under reduced motion', await run(() => getComputedStyle(document.querySelector('.modal')).scrollBehavior !== 'smooth'));
// gamepad/arrow: ArrowRight from the first Supplies card lands on the second card in the same row
```

- [x] **Step 2: Run it and confirm it fails**

Run: `node tests/merchantLayout.mjs http://localhost:5173/`. Expected: FAIL on `jump: Armory section header is visible`.

- [x] **Step 3: Implement `jumpTo`**

- `jumpTo` sets `scroll-margin-top` to the bar height and calls `el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })`, where `reduced = matchMedia('(prefers-reduced-motion: reduce)').matches`.
- It then focuses the first `.stock__item:not(:disabled)` in the section. If there is none, it focuses the section itself (`tabIndex={-1}`).
- After `reroll()`, refocus the Reroll button through a ref, because the re-render replaces the shelf contents.

- [x] **Step 4: Run the tests and confirm they pass**

Run: `node tests/merchantLayout.mjs http://localhost:5173/`. Expected: exit 0.

- [x] **Step 5: Commit**

```bash
git add src/components/Modals.jsx tests/merchantLayout.mjs
git commit -m "feat(merchant): section jump-chips with focus handoff, reroll focus retention, reduced-motion scrolling"
```

### Task 4: Regression, screenshots and changelog

**Files:**
- Modify: `CHANGELOG.md` (`[Unreleased]` → `### Changed`)
- Modify: `scripts/ci-smoke.mjs` only if it lists browser suites (add `merchantLayout`).

- [ ] **Step 1: Run the full regression**

Run: `npm test`, `npx vite build`, and each of `merchantLayout`, `merchantV2`, `companionShops`, `companionKits`, `companions`, `companionHud`, `landscapeLayout`, `phase6Polish`, `critical`, `high`, `medium`, `low`, `passives`, `partyControlE2E` and `anvilRework` via `node tests/<name>.mjs http://localhost:5173/`. Expected: every one exits 0.

- [ ] **Step 2: Take screenshots** of the shop at 1280×800, 390×844 and 740×360. Save them in the session scratchpad and show them to the owner. Check visually:
  - cards line up in rows, and the sections are clearly framed;
  - the gold readout and chips stay pinned while scrolling;
  - nothing overlaps the achievement toasts.

- [ ] **Step 3: Add the changelog line** under `[Unreleased]`, `### Changed`: "**Merchant Camp** is now a wide window with a framed section for every kind of purchase (Supplies, Food, Beastmaster treats, Collars, Companion gear, Armory, Revive). Items sit side by side in cards, and a pinned bar keeps your gold and section shortcuts in view."

- [ ] **Step 4: Commit**

```bash
git add CHANGELOG.md
git commit -m "docs(changelog): Merchant Camp sectioned layout"
```
