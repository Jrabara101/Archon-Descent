# Archon's Descent: bug-fix handoff

Paste this into a coding agent (Antigravity or similar) to continue the bug work.

## Project
- React + Vite roguelike at `C:\Users\Admin\Dungeon Crawler`.
- The game engine is `DungeonEngine` (`src/game/core.js`). Its methods are split across `src/game/*.js`: combat, items, run, input, skills, generation, render, meta, astar.
- The UI talks to the engine through `src/bridge/store.js` (`ui.openModal`, `hasModal`, `closeAllModals`, `isBlocking`).
- Tile IDs: 0 wall, 1 floor, 3 stairs, 4 crate/destructible, 5 spikes, 6 locked door, 7 lava, 8 web, 9 secret wall, 10 class wall, 11 chasm, 15 current.
- In dev builds, `window.game` exposes the engine for testing.

## Rules
1. **Branch `fix/critical-bugs`.** Never push or merge to `main`: pushing `main` deploys production (GitHub Pages).
2. **The working tree may hold the owner's uncommitted work.** As of this handoff it is in `combat.js`, `core.js`, `input.js`, `items.js`, `run.js`, `render.js`, `audio.js`, `meta.js`, `Hud.jsx`, `Settings.jsx` and `hud.css`: diagonal movement, boss bomb-death, player death animation, new sounds and HUD changes.
   - Do not commit it, revert it, or `git stash` it.
   - To commit only your own changes, stage a copy of each file built from `git show HEAD:<file>` plus your exact edits, written into the index with `git hash-object -w --stdin` and `git update-index --cacheinfo`.
   - Run `node --check` on the staged copies.
   - Do not use `git add -p` or partial `-U0` patches. They have misplaced lines in this repo before.
3. **Prove each bug before fixing it.** Write a failing test first, fix the root cause, then confirm the test passes and the old tests still pass.
4. **Never print or read credentials:** `~/.netrc` (Surge login), `.ssh`, `.claude`.
5. **Commit messages** end with a `Co-Authored-By:` line for the agent.

## How to test
- Build with `npx vite build`.
- Run the dev server with `npx vite --port 5173 --strictPort`.
- Tests are in `tests/`. They use `playwright-core` (already in `node_modules`) with system Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe`, and call `window.game` from `page.evaluate`. Each takes the URL as an optional argument; the default is `http://localhost:5173/`.

| Script | Covers | Result |
|---|---|---|
| `node tests/critical.mjs` | Fixes #1–5 | 8 PASS/FAIL checks |
| `node tests/pickup.mjs` | Fix #6 | 2 checks |
| `node tests/high.mjs` | Fixes #7–15 | 26 checks; `DIAG=0` skips the #15 diagonal checks when testing code without diagonal movement |
| `node tests/fuzz.mjs` | Random play, all 6 classes | Prints anomalies and page errors |
| `node tests/phase3.mjs`, `node tests/repro.mjs` | The original bug reproductions | Raw state dumps, no PASS/FAIL |

- Pattern: build a small test map (set every tile to wall, then carve floor), place the player, enemies and objects, call engine methods, and check the state.
- Wait for conditions (poll until X is true) rather than fixed sleeps. Animations such as the boss death vary in length.
- All suites must keep passing after every change.

## Staging deploy (only after committing)
1. Export the committed code: `git checkout-index -a -f --prefix=<tmp>/`.
2. Link `node_modules` into it with a junction.
3. Run `vite build` there.
4. Deploy: `npx --no-install surge <tmp>/dist archons-descent-staging.surge.sh`.
5. Smoke-test https://archons-descent-staging.surge.sh. A "What's new" popup appears first; click "Got it".

Never deploy the working tree: it would ship the owner's unfinished work.

---

## 🔴 CRITICAL: all fixed (commit a1f2564). Check only.
| # | Bug | Files |
|---|---|---|
| 1 | Gauntlet floors had no path to the stairs | `generation.js` (`generateGauntlet`) |
| 2 | Boss exit stayed sealed while helpers lived | `combat.js` (`checkEnemyDeaths`, stairs check in `processAction`) |
| 3 | Talent pick lost if the game closed during the choice | `items.js` (`checkLevelUp`, `openTalentDraft`, `pickTalent`), `run.js` (`resumeRun`) |
| 4 | New run could start on depth B02 | `run.js` (`initNewPlayer`, `resumeRun`, `togglePause`, `returnToTitle`) |
| 5 | Captive reward lost when the bag was full | `combat.js` (captive branch of `processAction`) |

## 🟠 HIGH: all fixed (commits 3c4eb4b and 4921833). Check only.
| # | Bug | Files |
|---|---|---|
| 6 | Only one item picked up per step | `items.js` (`pickupAllAt`), `combat.js` (`rideCurrent`, `processAction`) |
| 7 | Tap-to-walk walked past locked doors and chests | `astar.js` (`isBlocked` parameter), `input.js` (`blocksWalkThrough`), `core.js` (path stepping), `combat.js` (one-tile guard in `processAction`) |
| 8 | Shrines, shop, anvil and forge weren't saved | `combat.js` (shrine branch), `items.js` (`buyShopItem`, `craftUpgrade`, `enchantWeapon`, forge functions) |
| 9 | Old run's level-up leaked into a new run | `items.js` (owner check on the level-up timer) |
| 10 | Only one level per kill | `items.js` (`checkLevelUp` loop; `pickTalent` opens the next choice) |
| 11 | Shadowstep went through walls and vault doors | `skills.js` (rogue branch of `useSkill`), `combat.js` (`hasClearLine`, `traceLine`, `blocksLine`) |
| 12 | Piercing Shot missed off-line targets and went through doors | `skills.js` (ranger branch of `useSkill`) |
| 13 | Enemies spawned on the player | `combat.js` (`isFreeSpawnTile`; summoner and boss phase 2 in `runEnemyAction`) |
| 14 | Skeletons spawned on the player; Raise Skeleton wiped the Army | `skills.js` (necromancer `useSkill` and `useUltimate`) |
| 15 | Diagonal steps squeezed past doors and crates | `combat.js` (diagonal check in `processAction`). **Fixed only in the uncommitted working tree**, because diagonal movement is the owner's uncommitted work. Leave it uncommitted. |

## 🟡 MEDIUM: to do
| # | Bug | Fix | Files |
|---|---|---|---|
| 16 | The player can move diagonally but enemies can't, so the player can outrun them | Give enemies diagonal moves, applying the same corner rule as #15, or make diagonal steps cost more. **This depends on the owner's uncommitted diagonal work, so ask the owner before starting it.** | `astar.js` (4-direction neighbours), `combat.js` (`runEnemyAction`) |
| 17 | Burn and poison deaths credit the wrong killer | Store the source on the status effect and use it in `lastAttacker` and kill credit | `combat.js` (`applyStatus`, `processStatuses`, `spreadBurn`), `run.js` (killer text in `handleGameOver`) |
| 18 | Enemies can stack on allies, and the player can step onto an ally's tile | Count allies as blocking tiles for enemy movement; make the player swap places with an ally instead of overlapping | `combat.js` (`runEnemyAction` pathing, `processAction`, `updateAllies`) |
| 19 | Enemies outside the player's view stand idle, so boss helpers hide | Let boss-arena enemies (or every enemy that has noticed the player) act without being seen | `combat.js` (first line of `runEnemyAction`: the `dist <= 8 && fog === 2` gate) |
| 20 | Boss Rush intro says "three guardians" but there are 4 | Build the count from `this.bossRushOrder.length` | `run.js` (`startBossRush` intro message) |
| 21 | Resuming resets the Lucky crit counter and the Momentum charge | Add `luckyCounter` and `momentumReady` to the save and restore them on resume | `run.js` (`serializeRun`, `resumeRun`), `combat.js` (crit logic) |

## 🟢 LOW (performance and polish): to do
| # | Bug | Fix | Files |
|---|---|---|---|
| 22 | Pathfinding is slow: ~23 ms when the target is unreachable, ~44 ms per turn with 8 enemies | Use a binary-heap open list and a node map instead of `openSet.find`; cap how far the search goes | `astar.js` |
| 23 | Holding a movement key repeats at the keyboard's repeat rate | Add a fixed minimum delay between held steps | `input.js` (`onMoveKey`, the `e.repeat` branch; owner's uncommitted code) |
| 24 | Animations and stair transitions run faster on high-refresh screens | Base the easing on elapsed time (`dt`), not frame count | `core.js` (`gameLoop` lerps such as `visualX += ... * 0.22`), `render.js` |
| 25 | The chord timer isn't cleared when input is unbound | Store `pending.timer` on the engine and clear it in `unbindInput` | `input.js` |
| 26 | Endless mode has no "no exit, survive the waves" message | Show a notice at wave start | `generation.js` (endless wave setup) |
| 27 | Talent shuffle is slightly biased; Drain Life heals even when its target died before the bolt landed | Use a Fisher–Yates shuffle; check `target.hp > 0 && !target.dying` before healing | `items.js` (`openTalentDraft`), `skills.js` (Drain Life) |

## Not tested yet (optional bug hunt after the list)
- Endless, Boss Rush, Daily, Trials and mutators.
- Deep floors with real enemies.
- Every class's second skill and ultimate (only the Necromancer ultimate and the Mage's Fireball have tests).
- The settings, codex, meta-upgrade, death and victory screens.
- Touch input on a real phone and the Android (Capacitor) build.
- Gamepad and audio.

## Suggested order
#20 and #21 (quick) → #17 → #18 → #19 → #25 → #27 → #26 → #22 → #24 → #23 → #16 (ask the owner first).

Commit in small batches, add a test for each fix to `tests/`, redeploy staging, and report what you changed and how you checked it.
