# Archon's Descent — "Wow Factor" Research

**Date:** 2026-12-03
**Question:** What should the next enhancement timeline focus on so Archon's Descent clearly stands apart from other dungeon / roguelike games, for both clients and players?
**Status:** Research only. Direction not chosen yet (see "Open question" at the end).

---

## 1. Where the game stands today

Archon's Descent already ships more content than most indie roguelikes (see `Ideas/parked_ideas.md` → Shipped):

- 6 classes with 3 skills each plus an ultimate; 4 biomes (B1–B20) with a guardian boss per biome
- Relics, talents, named uniques, enchanting, curse altars, shrines, mimics, secret walls
- Modes: Normal Descent, Daily Challenge, Boss Rush + Ascension, Endless, Archon Trials, mutator cards
- Meta progression (Archon Hub), Codex, achievements, run history, bounty board, companions
- Android APK (Capacitor) + web (GitHub Pages), gamepad, touch controls, autosave/resume

**Conclusion:** more *content* is not where the wow is going to come from. The gaps are in **feel**, **shareability**, **memory/persistence**, and **positioning**.

---

## 2. What the research found

### 2.1 Game feel is the first impression
- The October 2026 "engine-feel" plan (memory: `engine_feel_enhancement_plan`) was never built: hit-stop, screen shake/knockback, damage-number tweens, torch lighting and fog glow, spell/blood/spark particles, frame-based sprite animation (idle/attack/hurt), Capacitor haptics.
- Feel is what decides the first 10 seconds of play, every screenshot, and every clip. Today the game *plays* deep but *looks* simple.

### 2.2 Shareable moments drive growth in this genre
- Balatro (5M+ copies by July 2025) and Luck Be a Landlord grew through streamers and video; the common thread is big, escalating, instantly readable moments. ([GamesRadar](https://www.gamesradar.com/astonishingly-balatros-creator-had-never-even-played-slay-the-spire-and-intentionally-cut-myself-off-from-roguelikes-to-create-the-best-game-possible/), [Luck Be a Landlord](https://en.wikipedia.org/wiki/Luck_Be_a_Landlord))
- Daily seeds work as a "Wordle-style shared puzzle": everyone gets the same dungeon, so results can be compared. ([Game Developer – daily runs](https://gamedeveloper.com/design/the-24-hour-ticket-examining-daily-runs-), [Slay the Spire Daily Climb](https://saschb2b.github.io/game-mechanics/games/slay-the-spire/daily-climb))
- **Opportunity:** the game is turn-based and seeded, so it can replay the final turns of a death or boss kill as a shareable clip, and post a Wordle-style daily result. Today only a build-card PNG export exists.

### 2.3 A world that remembers you is rare
- Nemesis-style systems (the monster that killed you returns next run, promoted, named, carrying your loot) are almost absent from roguelikes; the only clear indie example found is Star Renegades. ([Game Developer – Star Renegades](https://gamedeveloper.com/design/how-the-nemesis-system-got-an-indie-makeover-in-i-star-renegades-i-))
- **Opportunity:** the game already tracks "who keeps killing you" (death screen), so half the data exists. Works fully offline.

### 2.4 Fairness is a selling point on mobile
- Top mobile dungeon-crawler complaints: energy/stamina timers, slow grind, pay-to-progress, combat delays. ([Mobile Dungeon reviews – Google Play](https://play.google.com/store/apps/details?id=com.playagames.mobile.dungeon.team.battle.rpg))
- Shattered Pixel Dungeon is loved for being free, ad-free, fair, and touch-friendly. ([Flathub](https://flathub.org/apps/com.shatteredpixel.shatteredpixeldungeon))
- **Opportunity:** Archon's Descent is already free, no energy, no ads, offline. The pitch (store text, business card, title screen) doesn't say so.

### 2.5 Caution: AI-generated content
- 25–31% of players react negatively to generative AI in games; only ~8% refuse outright, but disclosure matters. Games disclosing AI use got ~52.6% fewer Steam reviews (correlation, not proven cause). ([GamesRadar – Steam survey](https://www.gamesradar.com/games/survey-finds-only-31-percent-of-steam-users-have-a-problem-with-ai-in-games-with-43-percent-totally-fine-with-it/), [Digital Citizen](https://www.digitalcitizen.life/steam-games-that-disclose-ai-use-may-sell-far-less-new-study-finds/))
- AI dungeon masters are criticised for forgetting earlier events and being too permissive. ([Utrecht thesis](https://studenttheses.uu.nl/server/api/core/bitstreams/dcb3568b-64a8-4bec-97e3-02f99f0486d0/content))
- **Recommendation:** keep AI out of the main pitch; if used at all, keep it optional and disclosed.

### 2.6 Retention context
- Day-1 retention across gaming apps was ~27% in 2025; studios are shifting focus to retention. ([PocketGamer.biz](https://www.pocketgamer.biz/tags/retention/))
- No hard data was found isolating how much daily seeds or ghost runs lift retention; evidence is developer anecdote.

---

## 3. Constraints

- **No backend.** The game is a static site (GitHub Pages) + offline APK. Global leaderboards, ghost runs from other players, or shared gravestones need a small backend: new infrastructure, cost, privacy and moderation work.
- **Stack stays.** React + Vite + canvas + Capacitor (per the October decision not to port to Unity/Godot).
- **APK distribution** goes through GitHub Releases as `archons-descent.apk`; printed QR codes depend on that name.

---

## 4. Candidate pillars (not yet prioritised)

| Pillar | Wow for | Needs backend? | Builds on |
|---|---|---|---|
| Game-feel pass (hit-stop, lighting, particles, animation, haptics) | Demos, screenshots, first 10 seconds | No | Skill FX module, sprite cache |
| Shareable replays + daily share code | Social spread, streamers | No (local) | Seeded engine, build-card export, Daily Challenge |
| Nemesis / grudge system | Long-term players, word of mouth | No | "Who keeps killing you" tracking, named uniques |
| Fair-play positioning | Store page, first-time users | No | Title, What's new, business card |
| Global daily leaderboard / ghosts | Competitive players | **Yes** | Daily Challenge |

---

## 5. Open question (to the user)

"Clients and users": who are the clients, and what would a wow moment look like for them?

- A studio/portfolio demo where someone watches for 30 seconds → lead with the **game-feel pass**.
- Players you want returning → lead with **Nemesis** and **shareable replays**.

The answer sets the order of the timeline.
