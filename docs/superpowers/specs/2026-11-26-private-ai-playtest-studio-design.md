# Private AI Playtest Studio for Archon's Descent — Design Specification

**Date:** 2026-11-26  
**Branch:** `Enhancement-advanced`  
**Status:** Ready for approval (builder-checked)

---

## 1. Intent & Why

Before releasing **Archon's Descent** (a React + Vite + Capacitor Android roguelike with 6 classes and 4 biomes) publicly, we need realistic, brutally honest player feedback on gameplay balance, difficulty spikes, first-time UX/onboarding, mobile vs. desktop controls, and Day-1 retention—strictly privately, without exposing the build to public testers.

Text-only swarm simulators (like MiroFish) excel at simulating community debate over text documents, but their agents **never play the game**: they theorize opinions from pitch docs instead of hitting real combat walls, misclicking cramped mobile buttons, or burning through potions on Floor 7. Conversely, simple random-walk fuzzers (like [tests/fuzz.mjs](file:///c:/Users/Admin/Dungeon%20Crawler/tests/fuzz.mjs)) catch crashes but tell us nothing about balance fairness, UX confusion, or whether a human would keep playing.

This project builds a **Local Playtest Studio** that bridges both gaps: real automated gameplay telemetry + live blind UX playtesting + a blind multi-persona review panel with cross-critique debate and MiroFish-style post-run persona interviews.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Quantitative balance truth:** Measure survival depth, 4-biome clear rate, floor-by-floor death cliffs, top killers, potion/gold/MP economy, and skill/talent/relic usage across all **6 classes** (`warrior`, `mage`, `rogue`, `paladin`, `necromancer`, `ranger`) and **4 biomes (B1–B20)** using realistic playstyle bots—supporting both clean zero-meta runs and upgraded Archon Hub presets (`none` / `mid` / `max`).
- **Qualitative Desktop & Mobile UX truth:** Capture both automated DOM/touch-target audits and **live blind AI playtests** through the first-time funnel (Title → What's New → Class Select + Quiz → Gameplay → Level-Up/Inventory/Shop/Shrine → Death → Archon Hub) on Desktop (`1280×800`) and Mobile Touch (`390×844`).
- **Evidence-grounded multi-persona critique & interviews:** Run 5 sharply contrasting blind personas through independent critique + 1 cross-critique debate round, producing a prioritized P0–P3 action report and saved persona memory so the user can interview any persona afterward.
- **Repeatable build-over-build tracking:** Diff any two playtest runs (before/after balance or UX edits) on telemetry, layout audits, and persona scores, with clear warnings for mismatched run configurations or small sample sizes.
- **Zero-cost local startup:** Run end-to-end today using the existing Node + `playwright-core` + Chrome setup and Antigravity orchestration—no external API keys, Docker, Neo4j, or Ollama required.

### Non-Goals (v1)
- **Secondary game modes:** Daily Challenge, Boss Rush, Endless, Archon Trials, Codex deep inspection, and Sprite Forge are out of scope for v1 (focus is the first-time funnel + Normal Descent B1–B20).
- **Physical Android device runner:** Mobile testing targets Playwright's touch-enabled phone viewport (`390×844`), not physical Capacitor APKs via ADB/ARTEMIS.
- **Standalone CLI LLM API adapter (`api-panel.mjs`):** Deferred to v2. Prompts, persona profiles, and JSON schemas are structured cleanly under `playtest/` so plugging in an OpenAI/Gemini REST runner later requires zero prompt or schema rewrites.
- **In-game analytics or `src/` instrumentation:** Zero edits to production game code in `src/`.
- **Full MiroFish/Neo4j stack:** No Dockerized graph database or 1,000-agent social feed simulation.

### Anti-Goals (Failure Modes to Actively Prevent)
- **Fake-positive / sycophantic AI praise:** Any persona emitting polite generic compliments or advice unsupported by concrete telemetry, screenshots, or UX logs is a design failure.
- **Dumb-bot noise:** Bots dying because they ignore potions, refuse to equip upgrades, walk into loops, or skip projectile animation resolution produce worthless balance data.
- **Source-code contamination:** If blind UX testers or persona reviewers rely on `src/`, `docs/`, or `tests/`, their feedback becomes code review rather than real player reaction.
- **Accidental public leakage:** Private run outputs (screenshots, telemetry, harsh critiques, interview transcripts) must never be committed to GitHub.

---

## 3. Constraints & Privacy Boundaries

| Constraint | Requirement |
|---|---|
| **Engine Isolation** | Zero edits to `src/` production game logic. All Stage 1 instrumentation observes and drives `window.game` and the real DOM externally via Playwright. |
| **Dev-Server Requirement `[Design Call]`** | `src/components/GameStage.jsx` exposes `window.game = engine` only when `import.meta.env.DEV` is true. Because `src/` stays untouched, Stage 1 (`bots.mjs` and `tour.mjs`) targets the Vite **dev** server and fails fast if `--url` points to a built `vite preview` / prod bundle lacking `window.game`. |
| **Git & Privacy Hygiene** | Reusable playtest harness (`playtest/` scripts, prompts, persona profiles, schemas, `package.json` scripts) is committed on `Enhancement-advanced`. Generated run folders (`playtest/runs/`) are added to `.gitignore` and stay strictly local. |
| **Runtime Dependencies** | Uses existing Node.js (`type: "module"`), `playwright-core` (`^1.56.1`), local Chrome (`CHROME_PATH` env override defaulting to `C:/Program Files/Google/Chrome/Application/chrome.exe` with Playwright fallback), Python 3 for Antigravity `run_workflow`. No new heavy services (no Docker/Neo4j/Ollama) and no external LLM API keys required in v1. |

---

## 4. Approaches Considered & Selection

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **A. Playwright Evidence Engine + Antigravity Multi-Agent Panel ("Local Playtest Studio")** | Real headless Chrome bots + Desktop/Mobile funnel tour (`playwright-core`) → Antigravity `browser` blind UX sessions → Antigravity `run_workflow` 5-persona multimodal panel + saved interview memory. Prompts/schemas stay API-ready for a v2 CLI adapter. | Zero extra infra/keys; 100% real browser physics & mobile CSS; multimodal screenshot vision; deep bot sweeps take a few minutes in headless Chrome. | **Selected** |
| **B. Mocked Node-Headless Sim Split** | Stub Canvas/DOM/rAF to run `DungeonEngine` directly in Node for 1,000+ fast runs; keep Playwright only for screenshots/UX. | Faster raw sim speed, but fragile maintenance—`DungeonEngine` depends tightly on `CanvasRenderingContext2D`, `requestAnimationFrame` projectile callbacks (e.g., Mage Fireball), `localStorage`, and React modal timing. | Rejected |
| **C. Playwright Capture + Dockerized MiroFish Bridge** | Export Stage 1–2 outputs as text seed docs into local Dockerized MiroFish + Neo4j for Stage 3 social simulation. | Native GraphRAG UI, but heavy local infra (Docker + Neo4j + Ollama or paid LLM key) and text-first GraphRAG cannot directly inspect Desktop/Mobile PNG screenshots. | Rejected |

---

## 5. System Architecture & Directory Layout

```mermaid
flowchart TD
    S1A["Stage 1A: playtest/bots.mjs\n(4 Playstyles x 6 Classes, B1-B20,\n--with-meta none|mid|max)"] --> RUN["playtest/runs/<run-id>/\n(gitignored local evidence bundle)"]
    S1B["Stage 1B: playtest/tour.mjs\n(Desktop + Mobile Funnel & DOM Audit)"] --> RUN
    S2["Stage 2 (Optional): Live Blind UX\n(Antigravity browser subagents,\nDesktop + Mobile, zero fs tools)"] -.-> RUN
    RUN --> S3["Stage 3: Blind 5-Persona Panel\n(playtest/panel_workflow.py)"]
    S3 --> R1["Round 1: 5 Parallel Blind Critiques"]
    R1 --> R2["Round 2: Cross-Critique Debate"]
    R2 --> SYN["Synthesizer -> report.md, scores.json,\npersonas/<id>.json"]
    SYN --> INT["Post-Run Persona Interviews\n(read-only subagent loaded with memory)"]
    RUN --> CMP["playtest/compare.mjs\n(Build-over-Build Diff)"]
```

### Repository Layout (Committed)
```text
playtest/
  lib/
    server.mjs           # Starts/reuses Vite dev server & manages clean shutdown
    browser.mjs          # Chrome launch helper (CHROME_PATH + Desktop/Mobile viewports)
    bot-brain.mjs        # 4 playstyle policies + A* pathing + gear/skill/modal logic
    telemetry-agg.mjs    # Aggregates raw run logs into telemetry-summary.json
    dom-audit.mjs        # Mobile/Desktop touch target, overlap, overflow & error checks
    manifest.mjs         # Reads/updates manifest.json (stagesCompleted, metaPreset, files)
  bots.mjs               # Stage 1A CLI: playstyle balance simulation + friction captures
  tour.mjs               # Stage 1B CLI: clean-save Desktop & Mobile funnel capture + audit
  capture.mjs            # Convenience runner: executes Stage 1A + 1B into one shared run-id
  compare.mjs            # Build-over-build diff CLI (telemetry + audit + persona scores)
  panel_workflow.py      # Stage 3 Antigravity run_workflow orchestrator (R1 -> R2 -> Synthesis)
  schemas/
    persona-round1.json  # JSON Schema for Round 1 persona finish payload (v2 API-ready)
    persona-round2.json  # JSON Schema for Round 2 cross-critique payload (v2 API-ready)
    synthesizer.json     # JSON Schema for final report & scores payload (v2 API-ready)
  personas/
    roguelike-purist.md
    mobile-commuter.md
    first-time-casual.md
    balance-minmaxer.md
    cynical-reviewer.md
  prompts/
    blind-ux-session.md  # Stage 2 live blind browser session prompt (Desktop / Mobile)
    panel-round1.md      # Round 1 evidence-cited critique prompt & rubric
    panel-round2.md      # Round 2 cross-critique debate prompt
    panel-synthesizer.md # Executive report & prioritized backlog synthesis prompt
    interview-persona.md # Post-run MiroFish-style persona interview prompt
  README.md              # Quick-start commands, Stage 2/3 playbook & interview instructions
```

### Local Run Artifact Layout (`playtest/runs/<run-id>/`, Gitignored)
```text
playtest/runs/2026-11-26_153000_<git-sha>/
  manifest.json            # git sha, branch, preset, metaPreset, stagesCompleted[], files
  telemetry.json           # Per-run raw bot records (all runs)
  telemetry-summary.json   # Compact LLM-ready aggregates (class/style/floor/economy/anomalies)
  ux-audit.json            # Desktop + Mobile DOM/CSS touch-target, overlap & console error audit
  ux-desktop.md            # Stage 2 blind live UX transcript (Desktop 1280x800, optional)
  ux-mobile.md             # Stage 2 blind live UX transcript (Mobile 390x844, optional)
  screenshots/
    desktop-01-title.png ... desktop-08-hub.png
    mobile-01-title.png  ... mobile-08-hub.png
    bot-friction-*.png     # Captured critical-HP, boss, and death snapshots
  personas/
    roguelike-purist.json  # Saved R1 + R2 findings, ratings, stance & cited evidence
    mobile-commuter.json
    first-time-casual.json
    balance-minmaxer.json
    cynical-reviewer.json
  scores.json              # Machine-readable persona scores, stagesCompleted & issue counts
  report.md                # Final executive report, debate highlights & prioritized P0-P3 backlog
```

---

## 6. Stage 1: Standalone Playwright Evidence Engine

### 6.1 Shared Dev-Server & Run Lifecycle (`playtest/lib/server.mjs`, `playtest/lib/manifest.mjs`)
- **`[Design Call]` Dev-server only:** Accepts `--url <http://...>` to reuse an already-running Vite dev server, OR auto-spawns `vite` (dev mode) on a free local port and tears it down reliably in a `finally` block. Fails fast with a clear message if `window.game` is missing on the target URL (e.g., if pointed at a production/preview bundle).
- Accepts `--run-id <id>` (defaults to `YYYY-MM-DD_HHMMSS_<short-sha>`) so `bots.mjs`, `tour.mjs`, and `capture.mjs` write into the same run folder and update `manifest.json` (`stagesCompleted`, `metaPreset`, `preset`, `gitSha`, `branch`, file paths).

### 6.2 Stage 1A: Smart Playstyle Telemetry Bots (`playtest/bots.mjs`)

#### Engine Fidelity Requirements (Zero `src/` Edits)
Because `DungeonEngine` uses real browser timers and `requestAnimationFrame` loops, the bot harness MUST preserve true gameplay semantics:
1. **Projectile & Particle Resolution:** Ranged abilities like Mage Fireball push a particle onto `g.particles` whose `cb()` deals damage upon expiry (`src/game/skills.js`). After triggering skills or turns with active projectile callbacks, the bot stepper must let projectile particles resolve before deciding the next turn—never skipping damage!
2. **Boss Death Seal & Deferred Level-Ups:** On boss arenas (`g.isBossArena`), stepping onto stairs is sealed while the guardian is alive or `dying` (`deathTimer > 0`), and `levelUpDeferred` delays talent drafts until boss death finishes. Bots must wait/tick through `deathTimer` cleanly.
3. **Transition Handling:** When `g.transition` is active (descending stairs), step/complete the transition cleanly without skipping `generateLevel()` or `resolveBounty()`.
4. **Blocking Modal Resolution:** Bots must inspect `g.ui.topModal()` and resolve every gameplay modal realistically instead of blind `closeAllModals()`:
   - `talent`: pick the highest-scoring choice for the bot's archetype via `g.pickTalent(id)` (also flush `pendingTalents` if the 900ms `setTimeout` hasn't fired yet).
   - `route`: call `g.chooseRoute(type)` based on archetype risk preference.
   - `shop`: buy HP/MP potions or gear upgrades via `g.buyShopItem(id)` when gold & archetype rules allow, then close.
   - `anvil`: fuse 3 matching rarities or enchant weapon if affordable, then close.
   - `forge`: compare `offer.statBonus` vs. current weapon (factoring +20% `forgeDamageBonus`) and call `acceptForgeSwap()` or `declineForgeSwap()`.
   - `lore` / `epilogue` / `gameOver`: record event and close/terminate run cleanly.
5. **Movement Rules:** Respect wall tiles (`0`, `6`, `11`), locked doors (open if `player.keys > 0`), diagonal corner-pinch rules (matching `src/game/combat.js`), traps/lava avoidance (for non-novice bots), and interactive entities (chests, shrines, captives, stairs).

#### Meta-Progression Presets (`--with-meta`)
To test both fresh-player B1–B10 onboarding balance and upgraded-player B11–B20 late-biome balance without breaking parallel workers, `bots.mjs` supports `--with-meta none|mid|max` (default: `none`):
- `none`: clean `localStorage` (`vitality: 0, power: 0, fortune: 0`)
- `mid`: injected via `page.addInitScript` into `archonDescent_meta` (`vitality: 5, power: 5, fortune: 5` → +25 Max HP, +5 Base ATK, +25% Gold)
- `max`: injected via `page.addInitScript` into `archonDescent_meta` (`vitality: 10, power: 10, fortune: 10` → +50 Max HP, +10 Base ATK, +50% Gold)

`manifest.json` records `metaPreset` so `compare.mjs` prevents silent apples-to-oranges comparisons.

#### Four Realistic Playstyle Archetypes (`playtest/lib/bot-brain.mjs`)
Each bot plays **Normal Descent** up to a **4-biome clear** (`level >= 21`, i.e., defeating B5 Catacombs, B10 Forges, B15 Drowned Depths, and B20 Void Guardians) or until death / stuck-turn cap (e.g., 600 turns per floor or 6,000 turns per run):

| Archetype | Behavior Profile | What It Tests |
|---|---|---|
| `aggressive` | Charges nearest visible enemy, opens every chest/shrine, takes offensive talents/forge swaps, drinks HP potion late (<30% HP), rushes stairs once room is clear. | Burst damage fairness, frontline survivability, punishability of reckless play. |
| `tactical` | Prioritizes positioning/kiting (especially Mage/Ranger/Necromancer), avoids lava/traps, opens shops for potions, equips strictly superior gear, uses defensive/synergy talents, drinks HP potion early (<50% HP), rescues captives. | Intended "skilled player" balance curve & B20 clearability per class. |
| `skill_heavy` | Aggressively fires `useSkill()`, `useSkill2()`, and `useUltimate()` whenever targets are valid, prioritizes MP potions & Focus/cooldown talents, tests ability cooldown/mana loops. | MP economy, skill reliability, class identity & ultimate payoff. |
| `novice` | Suboptimal human-like mistakes: forgets to equip upgrades ~50% of the time, drinks potions reactively (<25% HP), occasionally steps on hazards, picks random talents, skips shops/anvils. | Early-floor (B1–B5) forgiveness and onboarding difficulty cliff. |

#### Presets, Parallelism & Unseeded Execution `[Design Call]`
- **`[Design Call]` Strictly unseeded runs:** Normal Descent uses unseeded `Math.random()` shared with `gameLoop()` animation particles (`src/game/core.js`). To preserve zero `src/` edits and avoid fragile RNG monkey-patching that desynchronizes on frame timing, `bots.mjs` runs strictly unseeded.
- `--preset quick` (default): **48 runs** — 6 classes × 4 playstyles × 2 runs across parallel pages (`--workers 4`; target ~1–2 minutes; intended for rapid iteration and UX/smoke checks).
- `--preset deep`: **144 runs** — 6 classes × 4 playstyles × 6 runs (target ~4–7 minutes; recommended for statistically meaningful before/after balance diffs in `compare.mjs`).
- Override flags: `--classes warrior,mage`, `--styles tactical,novice`, `--runs-per-pair N`, `--max-floor 20`, `--workers 4`, `--with-meta none|mid|max`.
- **Friction Screenshot Captures:** Captures up to ~12 representative PNGs per sweep at notable tension/failure moments (first HP < 25%, first boss arena entry, and death screen) into `screenshots/bot-friction-*.png`.

#### Telemetry Output Schema
- `telemetry.json`: full array of individual run records (class, style, `metaPreset`, outcome `cleared|died|stuck_cap`, final floor, biome reached, player level, killer/cause, turns taken, skills/ultimates/potions used, gear swaps, gold earned/spent, talents/relics picked, floor-by-floor HP/damage-taken summary, console/page errors).
- `telemetry-summary.json`: compact structured rollup designed to fit cleanly in LLM prompts:
  - Run metadata (`totalRuns`, `runsPerPair`, `metaPreset`, `preset`)
  - Per-class table (avg/median/max depth, B5/B10/B15/B20 reach %, clear %, avg level at death)
  - Per-playstyle table (Novice vs. Tactical survival gap — detects both "too easy" and "unfair cliff")
  - Floor-by-floor death histogram (B1–B20) + top 10 killers & status-effect deaths
  - Economy & kit utilization (potions leftover at death, unspent gold at death, skills/ultimates fired per floor, zero-pick or dead talents/abilities)
  - Anomalies (stuck loops, console/page errors, zero-damage skill casts)

### 6.3 Stage 1B: First-Time Funnel & Mobile/Desktop Audit (`playtest/tour.mjs`)
Executes a clean-save walkthrough on **both** viewports:
- **Desktop:** `1280×800`, `hasTouch: false`
- **Mobile Phone:** `390×844`, `deviceScaleFactor: 2`, `isMobile: true`, `hasTouch: true`

**`[Design Call]` Real UI input + minimal read-only `window.game` assist:** All navigation, modal dismissals, class selection, quiz answers, movement, skill triggers, inventory inspection, and Hub visits MUST execute via real DOM clicks, keyboard events, or touch taps (never calling `window.game` methods to skip UI flows). Read-only `window.game` inspection is permitted solely to locate a Floor 1 enemy on the `<canvas>` so Step 4 engages real combat deterministically, plus a single post-HUD XP grant (`player.xp = player.xpNeeded; checkLevelUp()`) for Step 6's Talent Draft modal capture.

Captured steps (each produces a numbered PNG + DOM audit entry):
1. Title screen (with fresh "What's New" modal open, then dismissed)
2. Class Select screen + Class Recommendation Quiz flow (open quiz → answer 2 questions → match result)
3. Start Normal Descent (Warrior on Desktop, Ranger or Mage on Mobile — configurable) → Floor 1 initial HUD & canvas
4. Real movement + combat engagement + ability trigger + combat log populated
5. Inventory / Character drawer opened
6. Talent Draft modal
7. Death / Game Over screen
8. Archon Hub screen (after earning souls from death)

At every step, `playtest/lib/dom-audit.mjs` records into `ux-audit.json`:
- Visible interactive elements (`button`, `[role="button"]`, `a`, `input`) with bounding boxes smaller than `44×44px` on Mobile (touch-target violations)
- Overlapping clickable controls or HUD panels obscuring the canvas beyond a threshold
- Horizontal viewport overflow (`scrollWidth > innerWidth`) or clipped text (`scrollHeight > clientHeight` on non-scrollable labels)
- Console errors, uncaught page errors, and failed network/asset requests

---

## 7. Stage 2: Live Blind UX Playtest Protocol

Automated scripts cannot feel *confusion*—knowing whether a new player understands what an icon does, misses the class quiz, or struggles with touch D-pad vs. tap-to-path requires an AI playing **live and blind**.

- **Architectural Blindness:** Stage 2 uses Antigravity's built-in `browser` subagent, which has **no filesystem or shell tools**. It physically cannot read `src/`, `docs/`, or `tests/`.
- **`[Design Call]` Coordinator-driven playbook (optional for Stage 3):** Stage 2 is orchestrated by the main Antigravity session following `playtest/README.md` (start Vite dev server → dispatch Desktop & Mobile `browser` subagents with `playtest/prompts/blind-ux-session.md` → save `ux-desktop.md` and `ux-mobile.md` into the active run folder and mark `"stage2"` in `manifest.json` → stop Vite → invoke `panel_workflow.py`). Keeping Vite lifecycle outside background `run_workflow` scripts avoids orphaned dev-server processes on cancellation.
- **Two Separate Fresh Sessions:**
  1. **Desktop Blind Session** (`1280×800`): Mouse & keyboard as a fresh player seeing the game for the first time.
  2. **Mobile Blind Session** (`390×844` touch emulation via DevTools `emulate` / `resize_page`): Touch/taps as an impatient mobile player.
- **Blind Framing (`playtest/prompts/blind-ux-session.md`):**
  - Framed strictly as *"You are beta-testing an unknown third-party indie roguelike web/mobile build at `http://localhost:<port>` for an independent usability lab. Do NOT inspect page source or devtools JS. Clear `localStorage` first if a save exists."*
  - Task: Go from Title → choose a class → play through the first 2–3 floors (or until first death) → inspect Inventory, Pause/Settings, and Archon Hub after dying.
  - Required think-aloud output saved to `ux-desktop.md` and `ux-mobile.md`:
    - First-5-second impression & visual clarity
    - Every moment of hesitation ("I didn't know what X icon meant", "I expected Y to happen when I clicked Z")
    - Control friction (keyboard chording/diagonals on desktop; D-pad vs. tap-to-path & thumb ergonomics on mobile)
    - Exact moment(s) a real player would quit or close the tab
    - Unprompted highlights (what genuinely felt satisfying)

---

## 8. Stage 3: Blind 5-Persona Panel, Cross-Critique Debate & Interviews

### 8.1 The 5 Personas (`playtest/personas/*.md`)
Each persona profile defines background, gaming taste, patience budget, explicit biases, scoring rubric (1–10 scales), and strict blind-review rules:

1. **Hardcore Roguelike Purist (`roguelike-purist`)** — Plays Brogue, DCSS, Shattered Pixel Dungeon. Scrutinizes tactical depth, fair telegraphs, diagonal/turn math, RNG spikes, boss readability, and whether skills create real decisions.
2. **Impatient Mobile Commuter (`mobile-commuter`)** — Plays 5-minute sessions one-handed on a phone. Ruthlessly flags tiny buttons, crowded mobile HUDs, awkward D-pad/tap-to-path conflicts, excessive text modals, and slow time-to-fun.
3. **First-Time Casual Player (`first-time-casual`)** — New to turn-based roguelikes. Focuses on onboarding clarity, What's New / Class Select overwhelm, unexplained icons/statuses/hotkeys, and whether Floor 1–3 deaths feel learnable or punishing.
4. **Build Min-Maxer / Balance Breaker (`balance-minmaxer`)** — Dives straight into `telemetry-summary.json`. Hunts dominant vs. underpowered classes, B5/B10/B15/B20 balance cliffs, dead skills/talents, unused gold/potions, and broken tactical vs. aggressive spreads.
5. **Cynical Store Reviewer (`cynical-reviewer`)** — Evaluates like a tough Steam / Google Play buyer deciding in 15 minutes whether to keep playing or uninstall with a 2-star review. Judges visual polish, readability, perceived value, loop hook, and Day-1 retention.

### 8.2 Blindness, Graceful Degradation & Anti-Sycophancy Rules
- **No ownership framing:** Every prompt describes an *"anonymous unreleased indie dungeon crawler build under private pre-launch audit."*
- **`[Design Call]` Prompt-enforced blindness + Python write isolation in Stage 3:** In Antigravity, `type_name="research"` agents are read-only with workspace file access (not filesystem-jailed), so Stage 3 enforces blindness through three safeguards:
  1. `panel_workflow.py` pre-inlines `telemetry-summary.json`, `ux-audit.json`, and available Stage 2 transcripts directly into the prompt and passes an explicit allowed-file manifest limited **strictly** to `playtest/runs/<run-id>/screenshots/*.png`.
  2. Prompts explicitly forbid reading or referencing `src/`, `docs/`, `tests/`, or git history.
  3. All output files (`report.md`, `personas/<id>.json`, `scores.json`) are written by Python from the agents' structured `finish` payloads, and Python runs a post-hoc citation check flagging any response that mentions forbidden repo paths or omits concrete evidence artifacts.
- **`[Design Call]` Graceful degradation without Stage 2:** If `ux-desktop.md` or `ux-mobile.md` are absent (e.g., running rapid Stage 1 + Stage 3 balance cycles), `panel_workflow.py` runs cleanly on Stage 1 evidence alone, injects a clear notice into prompts forbidding personas from fabricating live-play anecdotes, and records `stagesCompleted` accurately in `manifest.json` and `scores.json`.
- **Mandatory Evidence Citation Gate:** Every finding in the structured JSON schema (`playtest/schemas/persona-round1.json`) MUST include an `evidence` array citing at least one concrete artifact (`telemetry-summary.json`, `ux-audit.json`, a screenshot filename, or a Stage 2 transcript quote). Findings without concrete evidence are dropped/flagged during synthesis.
- **No filler praise:** Personas lead with top quit-triggers and concrete friction; positive remarks are capped and must also cite evidence.

### 8.3 Orchestration via Antigravity `run_workflow` (`playtest/panel_workflow.py`)
Runs inside Antigravity using `run_workflow(ScriptPath=..., Args={"run_dir": "..."})`:
- **Phase 1 — Independent Round 1 (`parallel`):** Instantiates 5 stateful persona agents (`a = agent(..., type_name="research")`) and runs Turn 1 in parallel against `schemas/persona-round1.json`. Each inspects its allowed screenshots + inlined telemetry/UX bundle and returns structured JSON (`scores`, `keep_playing_pct`, `findings[]`, `top_quit_trigger`, `evidence_highlights`).
- **Phase 2 — Cross-Critique Debate (`parallel` on same stateful agents):** Feeds each persona an anonymized digest of the other 4 personas' Round 1 findings. Each persona runs Turn 2 keeping its Round 1 context against `schemas/persona-round2.json`, returning:
  - `agreements`: issues corroborated by multiple angles
  - `challenges`: places where another persona is wrong, overreacting, or proposing a fix that harms *this* persona's experience
  - `revised_scores` and `final_verdict`
- **Phase 3 — Synthesis & Persistence:** A synthesizer agent distills Round 1 + Round 2 + raw telemetry against `schemas/synthesizer.json`, and Python writes:
  - `report.md`: Executive Verdict, Retention & UX Scorecards (Desktop vs. Mobile), Class & Biome Balance Diagnosis, Cross-Persona Debate Highlights (Consensus vs. Design Tensions), and a **Prioritized P0–P3 Action Backlog** with exact evidence citations.
  - `personas/<id>.json`: Full persisted memory per persona (profile, R1 output, R2 debate output, evidence index).
  - `scores.json`: Flat machine-readable summary (`stagesCompleted`, `metaPreset`, per-persona scores & `keep_playing_pct`, P0–P3 issue counts) for `compare.mjs`.
  - Updates `manifest.json` with `"stage3"` in `stagesCompleted`.

### 8.4 MiroFish-Style Post-Run Persona Interviews
Because `run_workflow` agents terminate when the workflow completes, `personas/<id>.json` preserves each persona's exact observations, ratings, and arguments. Afterward, the user can ask to interview any persona (e.g., *"Interview the Impatient Mobile Commuter about moving potions above the D-pad"*):
- Spawns a dedicated `research` subagent using `playtest/prompts/interview-persona.md`, seeded strictly with `personas/<id>.json` + that run's allowed evidence files (still blind to `src/`).
- The persona answers in character, grounded strictly in what it observed during that run, explaining whether a proposed change solves its friction or introduces a new problem.

---

## 9. Build-Over-Build Comparison (`playtest/compare.mjs`)

Usage: `node playtest/compare.mjs [runA] [runB]` (defaults to comparing the two most recent folders in `playtest/runs/`).

Outputs a Markdown/terminal diff showing:
- **Comparability Guardrails:** Prints loud warnings if `runA` and `runB` differ in `metaPreset` (`none` vs. `mid`/`max`) or `stagesCompleted` (e.g., Stage 1+3 vs. Stage 1+2+3), and flags a **low-sample-size variance caveat** whenever either run has fewer than 6 runs per `(class, style)` pair (i.e. `--preset quick`).
- **Balance Deltas:** Per-class average depth, B5/B10/B15/B20 reach %, clear rate %, and top killer shifts.
- **UX Audit Deltas:** Mobile touch-target violations, overlap count, console/page error count.
- **Persona Score Deltas:** Before → After scores and `keep_playing_pct` for each of the 5 personas (when both runs completed Stage 3).
- **Regression Flags:** Highlights any class or metric that regressed beyond a configurable threshold.

---

## 10. Workflow Ergonomics (`package.json` Scripts & Usage)

Recommended npm scripts added to `package.json`:
- `playtest:bots` — Run Stage 1A (`node playtest/bots.mjs --preset quick`)
- `playtest:bots:deep` — Run Stage 1A (`node playtest/bots.mjs --preset deep`)
- `playtest:tour` — Run Stage 1B (`node playtest/tour.mjs`)
- `playtest:capture` — Run Stage 1A + 1B into a single shared `<run-id>` folder (`node playtest/capture.mjs`)
- `playtest:compare` — Run `node playtest/compare.mjs` on the latest two runs

Full end-to-end private playtest cadence:
1. Run `npm run playtest:capture` (standalone CLI, ~1–2 min quick / ~5 min deep; pass `-- --with-meta mid` or `-- --preset deep` when testing late-biome balance).
2. *(Optional for quick balance checks; recommended for UX checks)* Ask Antigravity to run **Stage 2 (Blind Desktop + Mobile UX)** into that run folder.
3. Ask Antigravity to run **Stage 3 (`playtest/panel_workflow.py`)** on that run folder.
4. Read `report.md`, optionally interview individual personas on design trade-offs, apply fixes to `src/` on `Enhancement-advanced`, re-run, and inspect `npm run playtest:compare`.

---

## 11. What's Left to the Builder

The builder has full freedom to decide:
- Exact numerical heuristic weights inside each of the 4 bot playstyles (`aggressive`, `tactical`, `skill_heavy`, `novice`) as long as bots reliably equip upgrades, use class skills/ultimates/potions, resolve all blocking modals, and respect engine rules.
- Exact mechanism for stepping projectile/boss timers cleanly in Playwright (e.g., short `requestAnimationFrame` waits vs. calling engine particle/update ticks directly via `page.evaluate`) — verified by testing that Mage Fireball deals damage and bosses unseal stairs cleanly.
- Internal helper decomposition and CLI arg parsing (vanilla `process.argv` vs. `node:util` `parseArgs`).
- Exact formatting/layout of `report.md` and `compare.mjs` terminal tables.
- Exact schema property details beyond the core required fields listed in Sections 6, 8, and 9, keeping producer scripts, `playtest/schemas/*.json`, `panel_workflow.py`, and `compare.mjs` aligned.
