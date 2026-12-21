# Merchant Camp: per-companion gear rows with equipment slots (short design)

Date: 2026-12-21. Branch: `feat/merchant-shop-layout`, built on top of the sectioned layout (commits ddc4e32 to c1137d9). Builder: Antigravity.

## Intent and why

The owner unlocks companion weapons and armour in Hub → Menagerie with souls and expects to buy them at the Merchant Camp. Today the "Companion gear" section shows **3 random items pooled across the whole party**, so one companion's gear can crowd out another's, or nothing shows at all. The owner is testing all 90 companion items and needs every party companion to get its own fair, visible chance to be geared.

## Goals

1. The Companion gear section has **one row per party companion**, headed with its icon and name (e.g. "🐺 Spirit Wolf").
2. Each row offers **1 weapon + 1 armour** for **that companion only**, picked from the gear the owner has **unlocked in the Hub** (tier > 0). A companion never sees another companion's gear.
3. At the top of each row are **two big equipment slots** (Weapon, Armour). An equipped slot shows the item's **big icon with a small name below**, not a paragraph of text. An empty slot shows a faint outline with "Weapon" or "Armour" below.
4. Buying fills the slot immediately with a short glow (no glow under Reduce Motion).

## Non-goals

- No change to the Hub unlock: unlocked gear is still the only gear the merchant sells.
- No change to prices (`beastmasterPrice(tier)` = 60 + 30 × tier) or to buy → auto-equip behaviour.
- Big slots appear **only in the Merchant shop** for now. The HUD and companion panel are unchanged.
- No new dependencies.

## Anti-goals (a failure even if it "works")

- Showing gear the owner unlocked under the wrong companion.
- A party companion with unlocked gear getting **no** offer on a Merchant floor.
- An empty section with no explanation. If a companion has nothing unlocked, its row says: "Unlock gear for <name> in the Hub's Menagerie."

## Rules

- **Offer** (`buildShopOffer` in `src/game/items.js`): for each companion in the party, pick 1 weapon from that companion's unlocked weapons and 1 armour from its unlocked armours. Use the existing seeded RNG (`shopRng`, `pickSeeded`), never `Math.random`, so Daily runs stay deterministic. If a companion has no unlocked item for a slot, that slot has no offer.
- **Reroll** re-picks every companion's offers, as it does for the other shelves.
- **Save shape:** keep `offer.gear` as a flat array of gear ids, so existing run saves still load. Group by companion (`COMPANION_GEAR[id].companion`) when building `getShopStock()`. An old save with 3 pooled ids just shows those ids grouped under their owners.
- **Already worn:** if an offered item is the one the companion already wears at the same tier, its card shows "Worn" and is disabled (existing `equipped` flag).
- **Slot tooltip:** hover or long-press on a filled slot shows the full effect text (`title` plus an accessible label), so details stay available without cluttering the row.
- **Order:** rows follow party order.

## Sketch

```
Companion gear
🐺 Spirit Wolf
  [ ❄️ ]      [ ➕ ]        ← equipment slots (big icon)
  Frostfang   Armour
              (empty)
  For sale:  [🦴 Pack Leader Harness · Tier III · 150g]

🐉 Drake
  [ ➕ ]      [ ➕ ]
  Weapon      Armour
  For sale:  [🔥 … · 120g]  [🛡 … · 90g]

🗿 Bulwark Golem
  Unlock gear for Bulwark Golem in the Hub's Menagerie.
```

## Constraints

- Same rules as the sectioned layout: touch targets at least 44 px, no horizontal scroll at 360 px, hover changes colour or border only, respect `prefers-reduced-motion`, and GamepadNav reaches every enabled card. The slots are display only, not focus stops, unless they carry a tooltip that needs focus for accessibility.
- Keep the existing test hooks: `[data-shop-section="gear"]`, `.stock__item`, `[data-stock]`, `.stock__item--on`, `[role="status"]`.
- New hooks: `[data-gear-row="<cid>"]`, `[data-gear-slot="weapon|armor"]` with `data-gear-id` when filled, `[data-gear-empty]` on the "unlock in the Hub" line.

## Bug check first

The owner reports unlocking gear in the Hub and not seeing it at the merchant. Before building, reproduce it: unlock one item for a party companion, reach a Merchant floor and open the shop. If it doesn't appear, find and fix the cause first, test-first, as its own commit.

## Approaches considered

- **A. Build on Antigravity's finished layout, on the same branch (chosen).** The new layout already has a "Companion gear" section to fill, and its work is committed, so nothing collides.
- B. A mid-build add-on to Antigravity's first prompt: rejected, since changing a plan while it runs invites mistakes.
- C. A separate parallel branch: rejected, because both touch `Shop` and would conflict.

## Left to the builder

- Exact slot size (suggest about 64 px square icon area), the glow timing, and CSS class names (`.gear-row`, `.gear-slot`).
- Whether rows sit side by side on desktop or stack. Stacking is fine; follow the existing card grid for the "For sale" cards.
- Test-file split: extend `tests/merchantLayout.mjs`, or add `tests/merchantGearRows.mjs`.
