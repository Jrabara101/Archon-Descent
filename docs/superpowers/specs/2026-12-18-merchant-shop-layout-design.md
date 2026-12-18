# Merchant Camp layout: sectioned, horizontal rows

Date: 2026-12-18. Status: approved by the owner ("continue to our build", given in reply to the proposed design B).

## Intent

Today the Merchant Camp is a narrow 30 rem window (480 px) with every item stacked in one column. Its content is about 1,740 px tall on desktop and about 1,940 px on a phone, more than two screens of scrolling. The section labels are small grey headings, and "Beastmaster" covers three different things: treats, collars and companion gear.

The owner wants each kind of purchase in its own clear section, with items laid out side by side in horizontal rows. The goal is to see the shop at a glance and go straight to the shelf you came for.

## Goals

- One framed section per purchase category, each with a header: an icon, a name and a one-line hint.
- The items in a section sit side by side as cards and wrap onto the next row (option B).
- A wide window: the same `wide` modal (46 rem) as the Black Market.
- Gold and Reroll stay visible while you scroll, in a sticky shop header.
- A row of section jump-chips under the header. A tap scrolls that section into view.
- Much less scrolling: the desktop content height should fall from about 1,740 px to roughly one screen with a typical stock.

## Non-goals

- No changes to shop rules, prices, stock generation or reroll behaviour (the `items.js` getShopStock / buyShopItem / rerollShop flow).
- The Black Market and the Arcane Anvil are not redesigned.
- No new item art. Cards keep the existing `GameIcon` glyphs.

## Anti-goals (a failure even if it works)

- Losing keyboard or gamepad reachability, or the visible focus ring, on any purchasable card.
- Touch targets under 44 px, or text under the current `--fs-xs` on phones.
- Horizontal page scroll on a 360 px wide phone.
- Breaking the existing test hooks (`.stock__item`, `[data-stock]`, `[data-shop-reroll]`, `[data-collar-target]`, `.stock__owned`, the purchase status message).

## Sections, in order

1. **Supplies**: the potions plus the four rotating shelves. Its hint says the shelves change every floor (and the reroll count). The section header holds the Reroll button as well as the sticky shop header.
2. **Food**: hint "Feeds your whole party. Favourites count double." Empty state: "Nothing on offer this floor."
3. **Beastmaster treats**: `beastmasterSupplies`. Hidden when empty.
4. **Collars**: the wearer picker (the existing `data-collar-target` buttons) sits inside this section, above its cards. Shown only when there are collars and a party.
5. **Companion gear**: `stock.gear`. Empty state: "No companion gear on offer this floor."
6. **Armory**: `stock.arsenal`. Empty state: "Nothing on offer this floor."
7. **Revive**: shown only when `stock.revives` is non-empty, given emphasis (a red or rose tone) because a companion is down.

Jump-chips list only the sections that are shown.

## Card (vertical; replaces the 3-column list row)

```
┌────────────────────┐
│ [icon]   ×2 carried│
│ Health Potion      │
│ Restores 50 HP.    │
│ ───────────────    │
│ ● 20      [Equipped]│
└────────────────────┘
```

- The whole card stays one `<button class="stock__item" data-stock=…>`, as today. Its parts are an icon, a name, a description clamped to 3 lines with the full text available as the accessible name or title, the owned count (`stock__owned`), and a price row.
- States:
  - Can't afford: dimmed, with the price shown in red or muted. This replaces today's plain disabled look.
  - Equipped or Worn: a green tag in place of the price. Worn keeps `stock__item--on`.
  - Blocked: shows its `disabledLabel`.
- Grid: `repeat(auto-fill, minmax(~10rem, 1fr))`. That gives about 4 per row in the wide modal and 2 per row on a 360–390 px phone.
- Hover changes only the colour or border, never the scale, so nothing shifts layout. The existing focus ring stays, and `prefers-reduced-motion` is respected.

## Header (sticky inside the scrolling modal)

- The merchant's bark line scrolls away normally.
- A sticky bar holds the gold readout and the jump-chips. `.modal` is already the scroll container (`overflow: auto`), so `position: sticky; top: 0` works.

## Constraints

- React + Vite, with plain CSS in `src/styles/*.css`. Use the existing tokens (`--surface-2`, `--line`, `--gold-soft`, `--space-*`, `--fs-*`, `--r-control`) and add no new dependencies.
- The keyboard, gamepad and focus behaviour of the existing `Modal` / `GamepadNav` must keep working.
- Phone landscape: the existing landscape and narrow layouts (see `landscapeLayout.mjs`) must not overflow.

## Approaches considered

- **A. Scrolling shelves** (one sideways-scrolling row per section): the most compact, but items sit off-screen and are easy to miss. Not chosen.
- **B. Wrapping rows** (cards wrap within each section): everything stays visible, and a long section only grows taller. **Chosen.**
- **C. Tabs per category**: the least scrolling, but you can't see the whole shop at a glance, which is what the owner asked for. Not chosen.

## Left to the builder

- The exact card minimum width, section icons (from the existing `GameIcon` / lucide set) and tone colours, within the tokens.
- How the jump-chips scroll (`scrollIntoView` with smooth behaviour, instant under reduced motion).
- New or updated Playwright checks:
  - every section renders with its `data-shop-section` hook;
  - cards sit 2 or more per row at 390 px and 4 at desktop width;
  - no horizontal overflow at 360 px;
  - jump-chips scroll to their sections;
  - the existing `merchantV2.mjs` and `companionShops.mjs` suites still pass.
