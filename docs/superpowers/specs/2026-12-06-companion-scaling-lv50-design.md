# Companion Lv 50 Scaling & Endless Viability — Design

Date: 2026-12-06 | Branch: `feat/companion-lv50-scaling` | Game: Archon's Descent (React + Vite)

## 1. Intent & Why

Companions currently cap at **Level 10** (`COMPANION_LEVEL_CAP = 10`) with linear XP (`30 × level`), modest HP/ATK/DEF-only growth, no scaling on CRIT/SPD/armor penetration, and zero healing or revival between Endless Mode waves. Meanwhile, players scale to **Level 50** (`MAX_LEVEL = 50`) and Endless enemies scale indefinitely (`depth = 3 + wave × 2`). Past Depth 12 or Endless Wave 5, companions hit for negligible damage, get knocked down in 2–3 hits, and stay down permanently in Endless.

This change raises companions to **Level 50** so they remain meaningful partners deep into the dungeon and Endless Arena while preserving the tested **Floors 1–12** balance where the player stays the hero.

## 2. Goals, Non-Goals, Anti-Goals

**Goals**
- Raise `COMPANION_LEVEL_CAP` from `10` to `50` (matching player `MAX_LEVEL`).
- Preserve Lv 1–10 leveling speed (Skill at Lv 3, Ultimate at Lv 6) and Lv 1–10 stats so Floors 1–12 balance is untouched.
- Ramp Lv 11–50 growth across **HP, ATK, DEF, CRIT, SPD**, plus **Armor Pierce%** and **Blind Resist%**, while keeping 100% baseline attack hit rate (no accuracy/miss RNG).
- Gently scale equipped companion gear stats past Lv 10 so Hub/Beastmaster gear stays impactful at high levels.
- Keep companions alive in **Endless Mode** via wave-breather healing, periodic revives, and per-wave kit refresh (`Stoneskin`).
- Soft-cap `reviveCost(level)` so deep-dungeon revives stay affordable.

**Non-Goals**
- No global Accuracy vs. Evasion combat overhaul (normal attacks stay 100% hit unless blinded or dodged).
- No new companion tiers above Tier V, no new gear items, no changes to player/enemy scaling curves.

**Anti-Goals**
- Companions out-fighting the player on normal floors 1–12 (player must stay above 50% kill share).
- Unkillable companions in Endless Wave 25+ (damage dealers stay mortal at ~4–8 hits to knock down; tanks at ~15–20 hits).
- Companions out-leveling the player 2-to-1 due to linear XP.

## 3. Constraints

- Backward-compatible with existing run autosaves and meta saves (no save schema break: `pierce` and `blindResist` are derived on `refreshCompanionStats`, which already runs on resume).
- All 9 companions use the shared `companionStats()` formula in `src/game/companionData.js`.
- Existing Lv 1–10 expectations in `tests/companionData.test.mjs`, `tests/companions.mjs`, and `tests/companionKits.mjs` stay consistent (updated only where new fields/caps are asserted).

## 4. Approaches Considered

| | Approach | Trade-off |
|---|---|---|
| **A** | **Two-phase curve: preserve Lv 1–10, ramp Lv 11–50** *(Picked)* | Slightly piecewise (`<=10` vs `>10`), but **zero regression** to Floors 1–12 balance while solving deep-floor and Endless falloff smoothly. |
| B | Single smooth curve from Lv 1 to Lv 50 | Simplest formula, but alters early-game skill/ult unlock pacing or risks companions overshadowing the player on Floors 1–12. |
| C | Lv 50 scaling + milestone stat bursts every 10 levels | Dramatic breakpoints, but steppy growth and requires extra milestone UI/log plumbing. |

**Owner pick:** **Approach A** (with mild Lv 11–50 gear-stat scaling folded in).

## 5. Design Specification

### 5.1 Level Cap & Two-Phase XP Curve (`src/game/companionData.js`)
- `COMPANION_LEVEL_CAP = 50` (matches `MAX_LEVEL` in `src/game/progression.js`).
- `companionXpToNext(level)`:
  - `level >= 50`: `Infinity`
  - `level < 10`: `30 * level` *(unchanged — hits Lv 3 by Depth 1, Lv 6 by Depth 2, Lv 10 by Depth 3–4)*
  - `level >= 10`: `xpToNext(level)` (`Math.round(50 * level ** 1.5)`) *(matches player pace: Depth 15 → Player 15 / Comp 16; Depth 30 → 25 / 26; Depth 50 → 35 / 35)*
- `companionStartLevel(playerLevel)`:
  - `Math.min(COMPANION_LEVEL_CAP, Math.max(1, Math.round((playerLevel || 1) * 0.8)))`
  - Depth 1 (player Lv 1) → Comp Lv 1; Endless start (player Lv 6) → Comp Lv 5; Boss Rush start (player Lv 10) → Comp Lv 8; deep resumes scale proportionally up to Lv 50.

### 5.2 Two-Phase Stat Formula (`companionStats` in `src/game/companionData.js`)
Let `lo = Math.min(level - 1, 9)` (0..9) and `hi = Math.max(0, level - 10)` (0..40), `tm = 1 + 0.08 * (tier - 1)`, `loy = loyalty === 'devoted' ? 1.10 : 1`, and gear level multiplier `gScale = 1 + 0.025 * hi` (`1.0×` at Lv 1–10 → `2.0×` at Lv 50):

| Stat | Formula | Lv 1–10 Behavior | Lv 50 Gain (over Lv 10, Tier I) |
|---|---|---|---|
| **maxHp** | `round((base.hp * (1 + 0.10*lo + 0.15*hi) * tm + (g.hp||0)*gScale) * loy)` | Unchanged (`+10%/lvl`) | `+600%` of base (Wolf 114 → 474; Golem 209 → 869) |
| **atk** | `round((base.atk * (1 + 0.08*lo + 0.22*hi) * tm + (g.atk||0)*gScale) * loy)` | Unchanged (`+8%/lvl`) | `+880%` of base (Wolf 14 → 84; Golem 9 → 53) |
| **def** | `round(((base.def * (1 + 0.05*lo + 0.14*hi) + hi * 0.75) * tm + (g.def||0)*gScale) * loy)` | Unchanged (`+5%/lvl`) | `+560%` of base + `30` flat (Wolf 4 → 51; Wisp 1 → 37; Golem 15 → 101) |
| **spd** | `Math.min(200, base.spd + hi * 1 + (g.spd || 0))` | Unchanged | `+40 SPD`, capped at `200` (max 2 actions/turn) |
| **crit** | `Math.min(65, Math.round(base.crit + hi * 0.5 + (g.crit || 0)))` | Unchanged | `+20% CRIT`, capped at `65%` |
| **pierce** | `Math.min(40, hi * 1)` | `0%` | `40%` enemy DEF ignored on companion attacks |
| **blindResist** | `Math.min(60, Math.round(hi * 1.5))` | `0%` | `60%` chance to resist blind application or strike through blind |

**Modeled Checkpoints (Tier I, no gear vs. scaled enemies & Lv-matched Warrior):**
- **D10 / Lv 10:** Wolf `114 HP / 14 ATK / 4 DEF` (4.4 hits to drop); Wisp `67 HP` (2.5 hits); Golem `209 HP` (8.7 hits). *Unchanged.*
- **D20 (Endless W9) / Lv 20:** Wolf `204 HP / 31 ATK / 16 DEF / 130 SPD / 15% CRIT / 10% PRC` (4.7 hits); Wisp (2.6 hits); Golem (10.1 hits).
- **D50 (Endless W24) / Lv 50:** Wolf `474 HP / 84 ATK / 51 DEF / 160 SPD / 30% CRIT / 40% PRC` (hits for ~66 vs Warrior ~232; 8.8 hits to drop); Wisp `277 HP` (4.7 hits); Nyx `356 HP / 190 SPD / 38% CRIT` (6.2 hits); Golem `869 HP / 101 DEF` (21.2 hits).
- **Endless W30 / Lv 50:** Wolf 7.5 hits, Nyx 5.4 hits, Wisp 4.0 hits, Golem 18.5 hits.

### 5.3 Armor Pierce & Blind Resist Hooks (`src/game/combat.js`, `src/game/companions.js`)
- `applyDamageToEnemy(enemy, rawDmg, opts = {})`: supports `opts.pierce` (0–75%). Computes `const effDef = Math.max(0, (enemy.def || 0) * (1 - Math.min(75, Math.max(0, opts.pierce || 0)) / 100));` before `computeHit(rawDmg, effDef, { mult })`.
- `refreshCompanionStats(c)`: assigns `pierce` and `blindResist` onto `c` alongside `maxHp/atk/def/spd/crit`.
- `companionAttack(c, enemy, mult, opts)`:
  - If `this.hasStatus(c, 'blind')` and `Math.random() >= (c.blindResist || 0) / 100`: attack misses (`MISS` floating text, returns `0`).
  - Passes `{ pierce: c.pierce || 0 }` to `applyDamageToEnemy`.
- `applyStatus(entity, type, turns, opts)`: if `entity && entity.type === 'companion' && type === 'blind' && (entity.blindResist || 0) > 0 && Math.random() < entity.blindResist / 100`, resists the blind (`RESIST` floating text, returns early).

### 5.4 Revive Cost Soft Cap (`src/game/companionData.js`)
- `reviveCost(level)`:
  - `level <= 10`: `40 + 20 * level` *(unchanged: 60g at Lv 1 → 240g at Lv 10)*
  - `level > 10`: `Math.min(400, 240 + 5 * (level - 10))` *(290g at Lv 20, 340g at Lv 30, capped at 400g from Lv 42–50)*

### 5.5 Endless Mode Wave-Breather Recovery (`src/game/generation.js`, `src/game/companions.js`)
Inside `startEndlessBreather()`:
- **Standing companions:** Heal `25%` of `maxHp` (green `+N` floating text) and refresh per-floor kit charges via `companionKitFloorStart(c)` (so Golem's `Stoneskin` refreshes each wave, Wisp's `Flare` cools down, etc. — without decaying affection).
- **Downed companions (every 3rd wave cleared, `this.endlessWave % 3 === 0`):** Automatically revive at `50%` of `maxHp` (`down = false`, `statuses = []`, log message + `revived` bark, placed near player).

### 5.6 UI & Docs Updates
- [HubMenagerie.jsx](file:///c:/Users/Admin/Dungeon%20Crawler/src/pages/HubMenagerie.jsx): Note `Lv 1–50` cap in the Menagerie companion card header or level label (my call: compact muted `· Max Lv 50` badge next to role so cards stay clean on mobile).
- [guideData.js](file:///c:/Users/Admin/Dungeon%20Crawler/src/game/guideData.js) & [CHANGELOG.md](file:///c:/Users/Admin/Dungeon%20Crawler/CHANGELOG.md): Document Lv 50 companion cap, Lv 11+ CRIT/SPD/Armor Pierce/Blind Resist growth, soft revive cap, and Endless wave-breather recovery.

## 6. Left to the Builder
- Exact unit test updates in `tests/companionData.test.mjs` and new regression tests in `tests/companions.mjs` (Lv 10→50 XP/stats/pierce/blindResist, soft revive cap, Endless wave-breather heal/3rd-wave revive, and 360px HUD `Lv 50` layout fit).
- Re-running the depth 1–12 balance check (confirming Floors 1–12 unchanged) plus a quick Endless Wave 1–20 sanity verification.
