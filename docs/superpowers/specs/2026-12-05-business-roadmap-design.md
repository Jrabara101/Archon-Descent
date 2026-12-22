# Archon's Descent — 12-Month Business Roadmap (Design)

**Date:** 2026-12-05
**Branch:** `Enhancement-advanced`
**Status:** Draft for owner approval
**Builds on:** `docs/research/2026-12-03-wow-factor-research.md`, v2.3.0 (skills overhaul + Archon Hub + FX polish, local), `Ideas/parked_ideas.md`

---

## 1. Intent & why

Turn Archon's Descent from a finished hobby game into something that **pays the owner's bills**, growing a little every month, and that doubles as a **portfolio piece strong enough to get hired** if income grows slowly.

- **Primary goal:** recurring income, starting small *this month* and stacking new income streams each phase.
- **Secondary goal:** portfolio — a shipped, polished game with public player numbers, a devlog trail, and a case study.
- **Time budget:** 10–20 hours/week, solo (~40–80 h/month). Every phase below is sized for ~15 h/week; the 20 h weeks are slack for bugs and marketing.

## 2. Goals, non-goals, anti-goals

**Goals**
- First real revenue (any amount) by **2027-01-04**.
- A Steam store page live by **2027-02**, a demo in **Steam Next Fest, June 14–21 2027**, and **Early Access by July 2027**.
- A paid/supporter Android edition on Google Play by **2027-09/10**.
- Income from at least **4 independent streams** by month 12, so no single platform can zero it out.
- Public numbers (players, wishlists, retention) good enough to put on a CV and in a grant/publisher pitch.

**Non-goals**
- Venture capital / equity investors. Fundraising here means **non-dilutive** money only: grants, publisher advances, platform programs, community support.
- Hiring a team in year one.
- Porting to Unity/Godot (decided 2026-10-27; stay on React + Vite + canvas + Capacitor).
- Pay-to-win, energy timers, loot boxes.

**Anti-goals (failure even if it "works")**
- Breaking the "free, fair, offline, no energy, no pay-to-win" promise that the research found is the game's edge.
- Burnout: a plan that needs 30 h/week to stay on schedule.
- Spending months on content nobody sees — every enhancement must also produce a clip, a screenshot, or a store-page line.
- Leading the pitch with AI (research §2.5: 25–31% of players react badly; disclose if ever used).

## 3. Constraints

| Constraint | Effect on the plan |
|---|---|
| No backend; static site + offline APK | Month 1–6 features stay local-only. Leaderboards/ghosts wait until revenue can pay hosting (month 9+). |
| v2.3.0 is local, unpushed, no APK | Month 1 week 1 = ship it. APK must keep the asset name `archons-descent.apk` (printed QR cards). |
| No analytics today | Add privacy-friendly, cookieless page/run counters in month 1 — investors, publishers, grants and employers all ask "how many players?" |
| Steam Next Fest Feb 2027 **cancelled** by Valve | Target **June 14–21 2027** (registration deadline **April 25 2027**); next after that is October 2027. |
| Steam: $100 fee per app, recouped after $1,000 revenue; "coming soon" page public ≥ 2 weeks before release | Pay in month 2–3; page up early to collect wishlists. |
| Google Play: new personal accounts need a closed test with **≥12 testers opted in for 14 continuous days** before production | Recruit testers from Discord in month 5–6; budget 3–4 weeks for the gate. $25 one-time account fee. |
| Steam is desktop | Needs a desktop wrapper (Electron or Tauri) around the Vite build — month 3–4. |

## 4. Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| **A** | **Supporter income now → Steam as main target** | Small early money; keeps web free and the "fair" pitch intact; ends on the platform where paid roguelikes sell | **Chosen by owner** |
| B | Android-first, free + IAP unlock | 12-tester/14-day gate delays money to month 2+; Play discovery is hard; IAP fights the fairness pitch | Rejected as lead; Android becomes a later paid edition |
| C | Steam premium only | No money for 4–6+ months; misses "some revenue this month" | Rejected |

## 5. Revenue stack (adds a layer each phase)

| Layer | Platform | Cost to post | Starts | Notes |
|---|---|---|---|---|
| 1 | **itch.io** — pay-what-you-want (web build + APK + Windows zip) | Free | Month 1 | Seller sets itch's cut (default 10%, adjustable 0–100%); card fees separate. |
| 1 | **Ko-fi** tip link + memberships | Free | Month 1 | In-game title-screen + GitHub README + itch page link. |
| 1 | **GitHub Sponsors** | Free | Month 1 | Repo is public; also a portfolio signal. |
| 2 | **Supporter Pack** (cosmetic only: alt palettes/skins, soundtrack files, wallpapers, name in credits) | Free | Month 2 | Sold on itch + Ko-fi shop. Unlocked by an offline code — honour-system, no backend. Never gameplay power. |
| 2 | **Game Jolt** listing (marketplace + its ad/creator programs) | Free | Month 2 | Developer sets the platform share (under 10% per its marketplace page). Verify current terms on sign-up. |
| 2 | **Web game portals** (CrazyGames, GameDistribution, GamePix, Y8, Poki by application) | Free | Month 2–3 | Pay via ad revenue share (reported ranges: GameDistribution 33% to dev; Poki 100% of your own traffic / 50% of theirs; CrazyGames ~50–60%). **Requires their ad SDK** — see §10 open decision. |
| 3 | **Steam** Early Access (~$6.99, launch discount 10–20%) | $100 | Month 7 | The main earner. Free demo stays up permanently. |
| 3 | **Soundtrack DLC** on Steam / Bandcamp | Free on Bandcamp | Month 7–8 | Synth music already exists in-engine; export it. |
| 4 | **Google Play paid edition** (~$2.99, or free + one-time "Supporter" unlock) | $25 | Month 9–10 | Same honest-unlock model as the supporter pack. |
| 4 | Publisher / grant money | Free to apply | Month 6–12 | See §8. |

**Honest expectation:** month-1 income is likely tens of dollars, not hundreds. The plan is built to *stack* streams; the real step-change is Steam EA (month 7) if wishlists reach the thousands.

## 6. Phase plan

### 1 MONTH — "Ship and open the tip jar" (2026-12-05 → 2027-01-04)

**Enhancements (≈60% of hours)**
1. Push and release **v2.3.0** (tag, GitHub Release with `archons-descent.apk` marked Latest, Pages deploy). Run `cap:sync` before the APK build.
2. **"Support the Archon" button** on the title screen + game-over screen (links to Ko-fi/itch). Small, dismissible, never blocks play.
3. **Cookieless analytics** (e.g. GoatCounter or Plausible-style counter): page views, runs started, runs finished, depth reached. Opt-out toggle in Settings. Privacy note in About.
4. **Daily share code** (research §2.2): Wordle-style text result for the Daily Challenge — `Archon's Descent Daily #142 ⚔️ D14 💀 Lich 🕒 12:40` + link. Local only, no backend.
5. Clear the deferred minors list (memory `phase4_hub_done`) in one fix batch.

**Startup / admin**
- Payout setup: PayPal and/or Payoneer, linked to itch.io and Ko-fi. Fill the US tax form (W-8BEN for non-US individuals) on itch/Ko-fi.
- A simple income + hours spreadsheet (date, platform, amount, fees, hours worked). This is the source of truth for every later pitch.

**Finding users**
- Launch itch.io page (screenshots, GIFs, the "Free. Fair. No energy. No ads. Offline." line from research §2.4).
- Discord server (channels: announcements, bug reports, daily-results, feedback).
- Posts: r/roguelikes, r/WebGames, r/AndroidGaming, r/IndieGaming; r/roguelikedev **Sharing Saturday** weekly; **#ScreenshotSaturday** on X/Bluesky; one 15–30 s clip on TikTok/YouTube Shorts.
- IndieDB page.

**Events:** none hard. Optional: itch.io winter/holiday sale bundles if any open.

**Fundraising:** none yet — only build the numbers.

**Portfolio:** README rewrite with GIFs, feature list, tech stack, live links. First LinkedIn post: "Shipped v2.3.0 of my roguelike."

**Exit criteria:** v2.3.0 public; tip jar live on 3 platforms; analytics counting; first dollar (any) received.

---

### 3 MONTHS — "Feel it, show it, wishlist it" (→ 2027-03-05)

**Enhancements**
1. **Game-feel pass** (research §2.1 / engine-feel plan): hit-stop, damage-number tweens, torch lighting + fog glow, blood/spark/spell particles, Capacitor haptics. Respects Reduce Motion. This is what every clip and the Steam trailer will show.
2. **Supporter Pack** v1: 2–3 cosmetic palettes/skins, soundtrack export, wallpapers, credits entry; offline unlock code.
3. **Desktop build** (Electron or Tauri wrapper of the Vite build) — required for Steam; also ship it on itch as a Windows download.
4. **Shareable last-turns replay** (research §2.2): the engine is seeded and turn-based, so record inputs and replay the final N turns of a death/boss kill as a GIF/video export.

**Startup / admin**
- Register the business name / sole proprietorship where you live, and a separate bank or e-wallet account for game income.
- Pay **Steam Direct $100**; complete Steamworks tax/bank onboarding.
- Write a privacy policy page (needed by Steam, Google Play, and the analytics).

**Finding users**
- **Steam "Coming Soon" page live** (capsule art, 5+ screenshots, a 30–60 s trailer built from game-feel clips). Every post now ends with "Wishlist on Steam."
- Press kit page (presskit()-style: fact sheet, logo, screenshots, trailer).
- Monthly devlog (itch + Steam + Discord). Weekly clip cadence: 2 short videos/week.
- **7DRL Challenge** (roguelike 7-day jam, usually early March) — enter a small spin-off or side mode; it puts your name in the roguelike community.

**Monetization:** web portals go live if the ads decision (§10) is yes; Game Jolt listing; supporter pack on sale.

**Fundraising:** apply to **Indie Fund** (rolling, playable prototype needed) once the Steam page and trailer exist; watch the **GameDev.tv Indie Game Dev Fund** round.

**Portfolio:** "How I added game feel to a canvas roguelike" article (dev.to / Medium / LinkedIn) with before/after GIFs.

**Exit criteria:** Steam page live and collecting wishlists; game-feel pass shipped; supporter pack selling; at least 2 income streams paying.

---

### 6 MONTHS — "Demo ready for Next Fest" (→ 2027-06-05)

**Enhancements**
1. **Nemesis / grudge system** (research §2.3): the monster that killed you returns next run — named, promoted, carrying your lost item. The "this game remembers me" hook for word of mouth.
2. **Steam integration:** achievements (map the existing 20), cloud saves, Steam Deck check (gamepad support already exists).
3. **Steam demo build:** Normal Descent to the first guardian (B5) + Daily share; wishlist call-to-action on the death screen.
4. **Onboarding fixes** from the private AI playtest studio (spec 2026-11-26) or real Discord testers: first-10-minutes funnel.

**Startup / admin**
- Trademark search for "Archon's Descent" in your country; claim social handles everywhere.
- Quarterly review of the income spreadsheet: cost per hour, best stream, drop the worst one.

**Finding users**
- **Register for Steam Next Fest June 2027 by April 25 2027.** Demo must be live before June 14, 10 am PDT.
- Streamer/YouTuber outreach: list 50 small roguelike creators (1k–50k subs), send demo keys 2–3 weeks before Next Fest.
- Start recruiting **12+ Android testers** from Discord for the Google Play gate.
- Community event: a **Discord "Daily Challenge league"** using the share codes (manual leaderboard in a channel, no backend).

**Monetization:** Ko-fi memberships tier ("Archon's Circle": early devlogs, vote on next class/biome).

**Fundraising:** **publisher pitch deck** (10 slides: hook, clip, numbers — wishlists, players, retention, revenue to date — roadmap, ask). Send to 10–15 small roguelike-friendly publishers *only if* the terms keep your IP; a publisher is optional, not required.

**Portfolio:** case-study page on your site: problem → systems → numbers → what I learned.

**Exit criteria:** Steam demo live; Next Fest registration done; nemesis shipped; wishlist count tracked weekly.

---

### 12 MONTHS — "Paid on two stores, four streams" (→ 2027-12-05)

**Months 7–8 (June–Aug 2027)**
- **Steam Next Fest June 14–21 2027** — livestream the demo daily during the fest; post the Daily share each day.
- **Steam Early Access launch (July 2027)**, ~$6.99 with a launch discount. Soundtrack DLC alongside.
- Post-launch hotfix cadence: patch within 48 h of any crash report.

**Months 9–10 (Sept–Oct 2027)**
- **Google Play** closed test (12 testers × 14 days) → production. Paid edition or free + Supporter unlock.
- **Small backend** (only if revenue covers it): global Daily leaderboard + shared gravestones (research §4 last row). Free tiers (e.g. Supabase / Cloudflare Workers) first.
- One EA content update (new class or biome) — pick from parked ideas and Discord votes.
- **Steam Next Fest October 2027** is not available for an already-launched game; use Steam seasonal sales and a themed roguelike event instead if one is announced.

**Months 11–12 (Nov–Dec 2027)**
- Steam **Autumn/Winter sale** participation (first discount).
- **Roguelike Celebration** (October, community talks) — submit a talk or a devlog-style lightning talk for portfolio visibility.
- Decide: 1.0 release date (2028) vs. continue EA; publisher/port pitches (Switch via a publisher) using a full year of numbers.
- Year-in-review post with real numbers — the single best portfolio artifact.

**Fundraising at 12 months:** re-apply to grants with EA sales data; consider a **Kickstarter for 1.0 content/console port** only if Discord > ~1,000 members and wishlists/sales justify it.

**Exit criteria:** paid on Steam + Google Play; ≥ 4 income streams; a public case study with real numbers; a decision on year two (full-time indie vs. job with this as the flagship portfolio piece).

## 7. Free promotion channels (no revenue, all free to post)

r/roguelikes, r/roguelikedev (Sharing Saturday), r/WebGames, r/IndieGaming, r/AndroidGaming, r/SteamDeck (after Steam), IndieDB, TIGSource devlog, Discord, X/Bluesky (#ScreenshotSaturday, #indiedev), TikTok + YouTube Shorts, Hacker News "Show HN" (tech angle: canvas roguelike in React), Product Hunt (once, at Steam launch), LinkedIn (portfolio angle).

## 8. Fundraising (non-dilutive only)

| Source | When | Fit |
|---|---|---|
| Community (itch PWYW, Ko-fi, GitHub Sponsors, memberships) | Month 1+ | Always on |
| Indie Fund (rolling; typically $10k–50k; needs a playable build) | Month 3+ | Good |
| GameDev.tv Indie Game Dev Fund | When a round opens | Good |
| Small publishers (advance + marketing for a revenue share; keep the IP) | Month 6–12 | Optional |
| Kickstarter for 1.0 / console | Month 12+ | Only with a proven audience |
| Epic MegaGrants | — | **Not eligible** (Unreal Engine projects) |
| Country/city creative or tech grants | Any time | Owner to research locally |

## 9. Success metrics (targets, not predictions)

| Metric | M1 | M3 | M6 | M12 |
|---|---|---|---|---|
| Income streams paying | 1 | 2–3 | 3 | 4+ |
| Monthly runs started (analytics) | baseline | 2× M1 | 5× M1 | — |
| Discord members | 25 | 100 | 300 | 1,000 |
| Steam wishlists | — | 500 | 3,000 | (sales) |
| Devlogs / clips published | 1 / 4 | 3 / 24 | 6 / 50 | 12 / 100 |

## 10. Builder's notes and open decisions

**Settled as my calls (owner can override):** Steam EA price ~$6.99; Android ~$2.99; supporter pack is cosmetic-only via offline code; analytics is cookieless with opt-out; Electron vs Tauri left to the implementer (Tauri if bundle size matters).

**Open for the owner:**
1. **Ads on web portals.** CrazyGames/Poki/GameDistribution pay only through their ad SDK. Option: a separate portal build with ads **only between runs** (never mid-fight, never pay-to-skip), while the own-site web, itch, Steam and Android stay ad-free. Yes or no decides whether portals are in the revenue stack.

**Next step after approval:** an implementation plan for Month 1 only (writing-plans), then re-plan each phase as it starts.

## Sources
- itch.io open revenue sharing / payments: https://itch.io/updates/open-revenue-sharing, https://itch.io/docs/creators/payments
- Game Jolt marketplace: https://gamejolt.com/marketplace
- Web portal revenue shares (secondary sources, verify per portal): https://www.bountyboard.gg/blog/how-to-monetize-an-html5-game, https://portalready.world/portals/
- Steam Direct fee: https://partner.steamgames.com/doc/gettingstarted/appfee
- Steam Next Fest June 2027: https://partner.steamgames.com/doc/marketing/upcoming_events/nextfest/june_2027 ; Feb 2027 cancellation: https://www.ggrecon.com/articles/steam-next-fest-february-2027-cancelled/
- Google Play testing requirement: https://support.google.com/googleplay/android-developer/answer/14151465
- Grants: https://gamedevproducer.com/game-development-grants/, https://gamedev.tv/p/indie-game-dev-fund
