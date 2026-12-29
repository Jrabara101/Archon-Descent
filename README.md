# Archon's Descent

**A dark, turn-based retro roguelike dungeon crawler built for Web and Android.**

> **Free. Fair. No energy. No ads. Works offline.**

**[Play in Browser (GitHub Pages)](https://jrabara101.github.io/Archon-Descent/)** · **[Download Android APK (`archons-descent.apk`)](https://github.com/Jrabara101/Archon-Descent/releases/latest/download/archons-descent.apk)** · **[Changelog](./CHANGELOG.md)**

---

## Screenshots (`v2.4.1`)

| Title Screen | Combat, Transparent HUD & Companions |
| :---: | :---: |
| ![Archon's Descent Title Screen](docs/screenshots/title.png) | ![Live Combat with Transparent Vitals HUD and Companions](docs/screenshots/combat-hud.png) |

| Whole-Floor Dungeon Zoom | Archon Hub (Meta-Progression & Menagerie) |
| :---: | :---: |
| ![Whole-Floor Dungeon Zoom](docs/screenshots/floor-zoom.png) | ![Archon Hub Upgrades and Skill Shop](docs/screenshots/archon-hub.png) |

---

## What's Inside

- **6 Playable Classes & Custom Skill Loadouts:** Warrior, Paladin, Mage, Rogue, Necromancer, and true ranged Ranger — each with 5-slot loadouts (1 passive, 3 active skills, 1 ultimate) unlocked and upgraded across **Tiers I–V** in the Archon Hub.
- **10 Biomes & a Forking Road (B01–B30+):** Start in the **Catacombs**, choose one of two biomes after each guardian (**Forges** or **Frostbound Vaults**, **Drowned Depths** or **Fungal Hollows**, **Hallowed Ruin** or **Prism Deep**, **Storm Spire** or the **Flesh Pits**), and end in the **Void**. Each biome has its own terrain, enemies and named Champion, and 14 guardians share the arenas, with Story Mode narrative beats and an optional endless delve afterward.
- **19 Evolving Companions & Party Menagerie:** Spirit Wolf joins free on your first run; unlock up to 19 distinct companions across 5 party slots, each with personalities, Lv 50 scaling, favourite foods, Bond Gauge ultimates, Tier III evolutions, 1–5♥ Bond Heart perks (with custom 5♥ nicknames), and **130 tiered Beastmaster gear items**.
- **30 Class Arsenals, Arcane Anvil & Element Reactions:** Unlock tiered main-hand and off-hand class weapons in the Hub, upgrade weapons `+1` to `+5`, enchant weapons or companion collars across **8 elements**, swap skills mid-run, and trigger **4 cross-character Element Reactions** (*Shatter*, *Superconduct*, *Toxic Flare*, *Hemorrhage*).
- **Merchant Camp v2 & Wandering Black Market:** Rotating seeded Supplies with Gold Reroll, carried combat consumables — Alchemist Bomb (`B`), Teleport Scroll (`T`), Revive Token (`R`) — Elixir of Luck, Treats, Beastmaster Collars, and rare Black Market cursed pacts with enforced downsides.
- **Transparent Click-Through HUD & Whole-Floor Zoom:** Slim floating HP/MP/XP bars that pass clicks straight through to dungeon tiles, plus smooth camera zoom from full-floor overview up to `2.0×` close-up via pinch-to-zoom, mouse wheel, `+`/`-`/`0`, or minimap zoom buttons.
- **Multiple Modes & Daily Share Code:** Normal Descent (with stackable Mutators), seeded **Daily Challenge** with one-tap Wordle-style text sharing, **Boss Rush** with Ascension tiers, **Endless Mode**, and **Archon Trials**.
- **Offline-First & Accessible:** Full mid-run autosave/resume, portable JSON save export/import, keyboard + mouse + gamepad + mobile touch controls, colorblind-safe rarity palette, UI scale slider, and **Reduce Motion** mode.

---

## Tech Stack

- **Frontend & UI:** React 18, Vite 6, Hash routing, Lucide icons, custom CSS design tokens
- **Game Engine:** Modular vanilla ES modules (`src/game/`) driving an HTML5 Canvas 2D renderer, SVG skill FX layer, procedural pixel-art & WebP art pipeline (`scripts/optimize-art.mjs`), Web Audio synth SFX + adaptive biome music
- **Mobile:** Capacitor 8 Android wrapper (`android/`) with automated APK release builds via GitHub Actions
- **Testing & CI/CD:** Node built-in test runner (`node:test`), headless Chrome Playwright smoke & layout suites (`scripts/ci-smoke.mjs`), production sub-path bundle & live URL verifier (`scripts/verify-live.mjs`)

---

## Local Development

```bash
# Install dependencies
npm install

# Run dev server (exposes window.game in DEV mode only)
npm run dev

# Syntax-check engine modules + run all Node unit tests
npm test

# Run headless Chrome Playwright smoke suites against an isolated Vite server
npm run test:smoke

# Production web build + verify sub-path bundle (/Archon-Descent/)
npm run build
npm run verify:dist

# Build web bundle and sync into Capacitor Android project
npm run cap:sync
```

### Configuring Optional Support & Cookieless Analytics Links
External support links (`Ko-fi`, `itch.io`, `GitHub Sponsors`), `Discord`, and optional cookieless `GoatCounter` analytics are centralized in [`src/game/siteConfig.js`](src/game/siteConfig.js) (or injected via `VITE_KOFI_URL`, `VITE_ITCH_URL`, `VITE_SPONSORS_URL`, `VITE_DISCORD_URL`, and `VITE_GOATCOUNTER_SITE` at build time). Unconfigured links stay hidden and analytics remains completely inactive offline, on `localhost`, in Android builds, or when opted out under **Settings → About & privacy**.

---

## License

ISC
