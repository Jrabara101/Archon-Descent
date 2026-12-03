# Progression & Skills Overhaul — Design

Date: 2026-12-03 · Branch: `Enhancement-advanced` · Status: **approved 2026-12-03 (Approach C)**

## 1. Intent

Players should keep growing through a whole run and across runs. Today, leveling stalls around
level 13–15. The XP cost of each level grows 1.5× (`items.js:13`) while enemy XP grows linearly,
and enemies keep gaining +5 HP / +2 ATK / +1 DEF every floor (`generation.js:851`), so deep floors
outpace the player. The talent pool (8 per class) also runs dry at level 9.

This overhaul gives each class its own identity and growth, a 5-slot skill loadout chosen per run,
and a much larger Archon Hub where souls buy new skills, passives and five tiers of upgrades. Every
new skill gets its own animation and effects, so the power the player buys is something they can see.

## 2. Goals, non-goals, anti-goals

**Goals**
- Players reach high levels: cap 50, with a steady pace (§5.3).
- Each class grows differently, using the per-level numbers the owner set (§5.1).
- 5 skill slots: 1 passive, 3 skills and 1 Ultimate, picked from an owned pool before each run.
- Permanent progression in the hub: 8 stat upgrades, skill and passive purchases, 5 tiers per skill.
- The Ranger plays as a true ranged class.
- Every new skill, passive trigger and tier has a distinct visual.

**Non-goals (this project)**
- Ranged basic attacks for the Mage and Necromancer. This came up but was not decided; it's parked
  as a follow-up.
- Alternative Ultimates. Each class keeps its single Ultimate.
- New enemy types, biomes or bosses. Only their numbers get retuned.
- Porting to Godot or Unity. The Godot animation and physics ideas are applied to the existing
  canvas and SVG FX stack (§5.11).

**Anti-goals (a failure even if it works)**
- The player becomes immune to damage, or kills everything in one hit, at any depth. This is the
  failure the flat-subtraction formula produced with the new numbers.
- Hub purchases that don't visibly change play.
- Existing players lose souls, hub ranks or a run in progress when they update.
- A skill effect that delays the next turn noticeably. The game is turn-based; input must stay snappy.

## 3. Constraints

- Stack: React 18 + Vite, game engine in plain JS modules under `src/game/` (mixins on one engine
  object), canvas world rendering plus an SVG skill-FX layer (`initSkillFXLayer`, `addWorldFX`).
  Android ships via Capacitor and is locked to landscape.
- Saves live in localStorage: profile `archonDescent_meta` (migrated by `migrateMeta`) and run
  `archonDescent_autosave` (`serializeRun`, `v: 2`).
- History: the e515f9c split silently dropped ~41 methods. Any move of skill code must carry each
  method over verbatim and be verified (vite build plus a Playwright pass, per the existing workflow).
- The Reduce Motion setting (`settings.reduceMotion`) must be honoured by all new effects.
- Archon Trials are cosmetic-only and must not touch the soul economy (`run.js:318`).

## 4. Approaches

| | A. Data-driven effect engine | B. Extend the current if/else | **C. Skill registry + data tables (chosen)** |
|---|---|---|---|
| How | Each skill is pure data built from reusable "verbs" (area hit, projectile, dash, summon, status, shield) run by one generic executor | Add `useSkill3`, new branches per class, tier checks inline | Numbers (cost, cooldown, MP, power, unlock, tier bonuses) live in data tables; each skill keeps one hand-written function in a registry keyed by skill id: `(engine, tier) => …` |
| Gains | Fewest lines per new skill; trivial tuning | Fastest first commit | Tiers and balance in one place; unique behaviors stay easy to write; existing code moves almost verbatim |
| Costs | Big rewrite of all 18 existing skills; the generic executor fights unusual skills (Smoke Bomb, Bone Armor); highest regression risk | 48 skills × 5 tiers inline would push `skills.js` from 615 to ~3,000 lines, with tier logic duplicated everywhere | Some behavior code is repeated between similar skills |

**Recommendation: C.** It puts the numbers and tiers where they can be tuned, without forcing a
generic engine onto very different skills, and it moves existing skill bodies over almost unchanged,
which matters given the split regression. *Pending the owner's confirmation; A or B would change §5.6
and §7.*

## 5. Design

### 5.1 Stats model

Stats are **derived, never stored as truth**. A single function computes each stat from:
class base, level growth, hub ranks, equipped gear, the passive, and active effects. Order:
base → flat adds → percent bonuses (summed within a layer, not multiplied) → clamp.
Level-ups and hub upgrades stop writing into `baseAtk` and `maxHp` directly. Current HP and MP stay
stored as values. `getPlayerAttack()` and `getPlayerDefense()` become wrappers over the derived values.

**Starting stats (level 1, before gear)**

| Class | HP | MP | ATK | DEF | Starting gear | Total ATK / DEF |
|---|---|---|---|---|---|---|
| Warrior | 150 | 100 | 18 | 10 | Broadsword +4, Wooden Shield +3 | 22 / 13 |
| Mage | 80 | 100 | 15 | 0 | Apprentice Staff +6, **Magical Shield +10 DEF** (new off-hand item) | 21 / 10 |
| Rogue | 100 | 50 | 12 | 0 | Twin Daggers +5 (sight 8) | 17 / 0 |
| Paladin | 115 | 50 | 9 | 4 | Blessed Mace +5, Aegis of Dawn +3 | 14 / 7 |
| Necromancer | 75 | 110 | 13 | 0 | Bone Scepter +6 | 19 / 0 |
| Ranger | 100 | 50 | 13 | 0 | Recurve Bow +6 (sight 9) | 19 / 0 |

**Growth per level** (replaces the shared +10 / +10 / +2 / +1)

| Class | HP | MP | ATK | DEF |
|---|---|---|---|---|
| Warrior | +10 | +10 | +5 | +8 |
| Mage | +8 | +15 | +9 | +7 |
| Rogue | +5 | +10 | +15 | +7 |
| Paladin | +15 | +25 | +5 | +10 |
| Necromancer | +12 | +15 | +12 | +7 |
| Ranger | +8 | +15 | +15 | +4 |

Level-up still fully heals HP and MP and still grants a run talent pick (the existing talent draft
is unchanged; it runs alongside the permanent hub).

**Flat bonuses become multipliers.** At the new scale, fixed bonuses like "ATK+6" or Battle Cry's +4
become meaningless. Every flat bonus in existing skills becomes a multiplier that matches today's
value at level 1, for example ATK+6 → ATK×1.25 and Battle Cry → +25% ATK and DEF. Exact values go
in the skill data table.

**Gear, talents and relics scale too.** Found gear `statBonus` scales with depth, so a good find
stays worth about 20–30% of the player's stat at the pace level for that depth. Flat talent and relic
values (for example Titan Vitality's +30 HP) become percentages of the same size at level 1. Claude's
call: otherwise the new level growth would make all loot irrelevant.

### 5.2 Damage formula (both directions)

```
mitigation = min(0.75, DEF / (DEF + 100))
damage     = ATK × (1 − mitigation)
           × random(0.9, 1.1)
           × existing multipliers (crit ×2, sneak ×3 / ×4.5, momentum, relics, skill power)
rounded once at the end, minimum 1
```

This applies to the player hitting enemies (`combat.js:126` and every skill) and to enemies hitting
the player (`combat.js:508, 550` and every enemy ability). The existing crit and sneak multipliers
stay as they are. `K = 100` and the 75% cap are starting values to tune in §5.4.
Damage over time (burn, poison, Consecration ticks) and hazards (traps, barrels, lava) **ignore DEF**
and scale from the source's ATK or depth instead (Claude's call), so they stay a threat to tanks.

### 5.3 XP curve and level cap

- Cap **level 50**. At the cap, XP still fills the bar but nothing more happens.
- Pace targets for a competent player: **level ~10 at the depth-10 guardian, ~20 on reaching the Void
  (depth 16–20), then ~1 level per 2 floors** (about level 30 around depth 40).
- Replace the ×1.5 exponential curve with a polynomial one. Fit the exact constants with a
  simulation script (`scripts/sim-progression.mjs`) that models kills per floor and XP per enemy by
  depth, and prints level-by-depth for each class. Enemy XP rewards may be retuned in the same pass.

### 5.4 Enemy and boss growth

Enemy HP, ATK, DEF, XP and elite multipliers get retuned under the new formula, using the same
simulation. Targets at the pace level for each depth:

| Fight | Player hits to kill | Enemy hits to kill a 0-DEF class | …to kill the Warrior or Paladin |
|---|---|---|---|
| Normal enemy | 2–4 | 6–8 | 12–16 |
| Elite | 5–7 | 4–6 | 9–12 |
| Guardian boss | 15–25 | 3–5 | 7–10 |

These ranges are a starting point (Claude's call). Boss Rush, Endless and ascension scaling keep
their current structure on top of the new base numbers.

### 5.5 Ranger ranged basic attack

- Clicking or tapping a visible enemy **within 4 tiles with a clear line** (existing
  `hasClearLine`) shoots it for full ATK. It costs one turn, like a melee attack.
- Bumping or attacking an adjacent enemy is a **point-blank shot at 70% damage**.
- **F** (keyboard) and **LB** (gamepad) shoot the nearest valid target.
- For the Ranger only, clicking an enemy in range shoots instead of walking toward it. Enemies out of
  range still walk you there.
- Sneak, crit, momentum, Cleave and Ricochet apply to shots the same way as to melee hits.

### 5.6 Skill slots and loadout

| Slot | Unlocks | Holds | PC key | Gamepad |
|---|---|---|---|---|
| Passive | Lv 1 | 1 owned passive | — | — |
| Skill 1 | Lv 1 | any owned active | 1 | A |
| Skill 2 | Lv 1 | any owned active | 4 | Y |
| Skill 3 | **Lv 7** | any owned active | 6 | LT |
| Ultimate | Lv 10 | class Ultimate | 5 | RB |

- **Early Awakening** (hub) lowers the Skill 3 and Ultimate unlock levels by 1 per rank (max 3), so
  at max rank they unlock at levels 4 and 7.
- **Starting kit (free):** the class's 2 original actives, its Ultimate and its starter passive.
  With only 2 actives owned, Skill 3 stays empty until a third is bought.
- **Loadout step:** after Class Select, before the run starts. Pick 1 passive and up to 3 actives;
  it remembers the last loadout per class. It's shown again from the pre-run How to Play flow if
  that is open. Loadouts are locked for the duration of a run.
- **HUD:** five slots in the skill belt. Locked slots show a padlock and their unlock level. The
  passive slot shows the passive's icon, which pulses when it triggers.
- **Daily runs** use the player's loadout and hub, as today. **Archon Trials** use the starting kit
  at Tier I and ignore hub ranks, to keep them fair. **Boss Rush and Endless** use the player's
  loadout.

### 5.7 Skill catalogue

★ = starter passive (free). Other passives cost 150 souls, new actives 200. "T5" is the Tier V bonus.
Each class has 3 passives (equip 1), 4 actives (equip 3) and 1 Ultimate.

**Fixes to existing skills:** Mage Fireball and Frost Nova use full ATK (weapon included). Lay on
Hands heals **30% of max HP**. Skeleton ATK becomes **6 + 40% of the Necromancer's ATK**.

**Warrior**
- Passives:
  - ★ Unbreakable: +25% DEF below 30% HP. *T5: also +15% ATK.*
  - Bloodrage: +1% ATK per 2% HP missing. *T5: kills heal 5% max HP.*
  - Bulwark: 15% chance to fully block a melee hit. *T5: a block stuns the attacker 1 turn.*
- Actives:
  - Shield Slam. *T5: stun lasts 3 turns.*
  - Battle Cry. *T5: also heals 15% max HP.*
  - **Whirlwind** (cooldown 7, 15 MP): ATK×1.2 to all 8 adjacent tiles. *T5: 1-turn stun.*
  - **Charge** (cooldown 6, 10 MP): dash up to 3 tiles in a straight line to the nearest enemy,
    ATK×1.5 and heavy knockback. *T5: 2-turn stun.*
- Ultimate: Titan's Wrath. *T5: radius 3.*

**Mage**
- Passives:
  - ★ Mana Shield: 25% of damage taken is paid from MP. *T5: 40%.*
  - Elemental Attunement: burn and chill last 2 turns longer. *T5: burn always spreads.*
  - Arcane Flow: a spell kill refunds 50% of its MP. *T5: also −1 to all cooldowns.*
- Actives:
  - Fireball. *T5: splashes the 8 tiles around the target.*
  - Frost Nova. *T5: freeze, so enemies skip 1 turn.*
  - **Chain Lightning** (cooldown 5, 25 MP): ATK×1.3 to the nearest enemy, then jumps to 2 more
    within 3 tiles at ATK×0.8. *T5: 4 jumps.*
  - **Blink** (cooldown 6, 15 MP): teleport 3 tiles directly away from the nearest enemy, falling
    back to the farthest free tile on that line. *T5: next spell costs 0 MP.*
- Ultimate: Meteor Storm. *T5: a second meteor hits the next-nearest enemy.*

**Rogue**
- Passives:
  - ★ Opportunist: +20% damage to poisoned or stunned enemies. *T5: +35%.*
  - Evasion: 15% chance to dodge any attack. *T5: a dodge refunds 1 cooldown turn.*
  - Cutpurse: +25% gold; kills have a 10% chance to drop a potion. *T5: 20%.*
- Actives:
  - Shadowstep. *T5: next hit is a sneak attack.*
  - Poison Blade. *T5: poison spreads on death.*
  - **Fan of Knives** (cooldown 6, 15 MP): ATK×0.8 to all enemies within 2 tiles, plus 3 turns of
    poison. *T5: radius 3.*
  - **Smoke Bomb** (cooldown 9, 10 MP): enemies within 3 tiles become unaware and start searching
    (§5.12), so the next hits are sneak attacks. *T5: also a 1-turn stun.*
- Ultimate: Death Mark. *T5: cooldown resets if it kills.*

**Paladin**
- Passives:
  - ★ Aura of Light: regenerate 1% max HP per turn. *T5: 2%.*
  - Retribution: heals deal 50% of the amount to an adjacent enemy. *T5: all adjacent enemies.*
  - Devotion: skill MP costs −25%. *T5: −40%.*
- Actives:
  - Holy Strike. *T5: heals 50% of the damage.*
  - Lay on Hands. *T5: 3 turns of damage immunity.*
  - **Consecration** (cooldown 8, 25 MP): a 3×3 holy zone for 5 turns; enemies standing in it take
    ATK×0.5 per turn. *T5: 5×5.*
  - **Divine Shield** (cooldown 12, 30 MP): immune to damage for 2 turns. *T5: 3 turns.*
- Ultimate: Divine Judgment. *T5: 5×5 area.*

**Necromancer**
- Passives:
  - ★ Soul Harvest: each kill restores 5 MP. *T5: also 3% HP.*
  - Bone Lord: Raise Skeleton keeps +1 skeleton. *T5: +2.*
  - Corpse Blast: kills explode for 30% of the victim's max HP onto adjacent enemies. *T5: 50%.*
- Actives:
  - Raise Skeleton. *T5: skeletons don't expire.*
  - Drain Life. *T5: heals 70%.*
  - **Curse of Weakness** (cooldown 7, 15 MP): nearest enemy within 7 tiles deals −40% damage and
    takes +25% damage for 5 turns. *T5: also curses enemies within 2 tiles of it.*
  - **Bone Armor** (cooldown 10, 20 MP): a shield absorbing 20% max HP, +5% per living skeleton.
    *T5: explodes when it breaks.*
- Ultimate: Army of the Dead. *T5: 5 skeletons.*

**Ranger**
- Passives:
  - ★ Eagle Eye: basic shot range 5 instead of 4. *T5: 6.*
  - Kiting: after stepping away from an enemy, the next shot deals +30%. *T5: +50%.*
  - Steady Aim: +20% crit chance if you didn't move last turn. *T5: crits pierce.*
- Actives:
  - Piercing Shot. *T5: 2-turn stun on the first enemy hit.*
  - Snare Trap. *T5: places 2 traps.*
  - **Disengage** (cooldown 6, 10 MP): leap 3 tiles away from the nearest enemy and chill it for
    2 turns. *T5: next shot is free (doesn't use the turn).*
  - **Multishot** (cooldown 5, 15 MP): shoot the 3 nearest visible enemies in range for ATK×0.9
    each. *T5: 5 targets.*
- Ultimate: Rain of Arrows. *T5: chills everything hit.*

### 5.8 Tiers

| Tier | Effect | Cost (souls) |
|---|---|---|
| I | Base (owned or bought) | — |
| II | +20% power (damage, heal, duration or effect strength, per the skill's data) | 40 |
| III | −1 cooldown (passives: +20% more) | 75 |
| IV | +40% power in total | 125 |
| V | The skill's signature bonus (§5.7) | 200 |

The Ultimate and all existing actives are tiered too. Fully owning and upgrading one class costs
about 4,000 souls, roughly 25 runs.

### 5.9 Archon Hub

**Stat upgrades** (cost = base cost × (rank + 1), as today)

| Upgrade | Per rank | Max | Base cost |
|---|---|---|---|
| ❤️ Titan Physiology | +15 max HP (was +5) | 10 | 20 |
| 💪 Ancestral Strength | +3 ATK (was +1) | 10 | 25 |
| 🪙 Fortune's Favor | +5% gold | 10 | 20 |
| 🛡️ Iron Skin | +3 DEF | 10 | 25 |
| 🔮 Arcane Well | +10 max MP | 10 | 20 |
| 📜 Scholar's Insight | +5% XP | 10 | 30 |
| ⚡ Early Awakening | slot unlock levels −1 | 3 | 150 |
| 🧪 Provisioner | +1 starting HP potion | 3 | 60 |

Base costs for the new upgrades are Claude's call.

**Soul income:** `depth × 5` instead of `× 3` (`run.js:318`). Boss Rush rewards scale the same way.

**Hub page layout:** three sections. Stat Upgrades is a grid of cards, 2 columns on phones and
4 on desktop. Skills is a class picker, then that class's passives, actives and Ultimate, each card
showing owned/buy and a 5-pip tier track with an Upgrade button. A preview panel shows what the
next tier changes. The soul counter stays in the page aside.

### 5.10 Save data

**Profile (`meta`) new fields:** `ironSkin`, `arcaneWell`, `scholar`, `awakening`, `provisioner`,
`skills: { [skillId]: tier }` (0 = not owned), `lastLoadout: { [class]: { passive, actives[] } }`,
`metaVersion: 2`.
`migrateMeta` grants every class's starting kit at Tier I and keeps existing souls and the three
existing ranks. Existing Titan and Strength ranks keep their rank number, so their value grows
under the new per-rank amounts. That's intended: a free buff for existing players.

**Run autosave** moves to `v: 3` and stores the loadout. When a `v: 2` autosave is loaded, the run
resumes with the class starting kit as its loadout. The player's stats are recomputed from class
and level under the new rules, and XP within the current level resets to 0. The resumed run is
not lost.

### 5.11 Animation and effects

Built on the existing SVG FX helpers (`fxNova`, `fxBeam`, `fxSlash`, `fxImpact`, `fxUplift`,
`fxSkyfall`, `fxCastCircle`), canvas particles (gravity, bounce, friction), `triggerKnockback`,
`hitStopTimer` and `triggerCameraShake`.

**Godot ideas mapped onto this stack**

| Idea (Godot / guides) | Here |
|---|---|
| AnimationPlayer clip with call tracks | Each skill is a **timeline**: data with steps at set times (windup → release → travel → impact → settle). Damage is applied at the impact step through a callback. One small helper runs timelines and makes sure they finish even when the run ends mid-way. |
| Tween easing (back / out) | Eased hero motion for lunge, dash, blink and leap (CSS easing on the SVG layer; eased `visualX/Y` interpolation on canvas). |
| RigidBody impulse + damping | Knockback strength per skill: light 3, medium 5, heavy 9 (current default 5). Charge also moves the enemy 1 tile when that tile is free. |
| Area2D trigger | Consecration and Snare tiles are visible zones checked when enemies move. |
| RayCast | Line skills use `traceLine` / `blocksLine`, and their effects stop visibly at walls. |
| FSM state shown on screen (game-ai) | Enemy state icons: ❗ alert, ❓ searching, 💫 stunned, 🕸 cursed. |

**Timing budget:** a normal skill's timeline finishes in **600 ms or less**, an Ultimate in
**900 ms or less**. Impact hit-stop is 50–110 ms.
**Reduce Motion:** no shake or hit-stop; dashes and leaps cut to a fade-out and fade-in; particle
counts halved.

**Per-skill visuals**
- Ranger shot: lean back 2px (80 ms); a teal arrow streak at about 25 ms per tile with a fading
  trail; spark and light knockback on hit. Point-blank: a puff, no flight, dimmer damage number.
  Hovering or tapping shows a faint teal outline on tiles in range with a clear line, and a crosshair
  on enemies you can hit.
- Whirlwind: 100 ms crouch, a 360° spin with two circling slash arcs, medium knockback outward, a
  dust ring.
- Charge: pull back with dust, an eased dash with an afterimage each tile, a hard stop, heavy
  knockback, 90 ms hit-stop.
- Chain Lightning: cast circle, then a jagged bolt redrawn every 40 ms, 90 ms per jump, white flash
  at each hit.
- Blink: break into blue motes, reappear with a ring that pops in with overshoot.
- Fan of Knives: 8 spinning knife particles that slow as they fly; a slash and poison drips on each
  enemy hit.
- Smoke Bomb: the bomb arcs up and lands; a grey cloud lingers 2 turns; the hero is drawn
  half-transparent while hidden; enemies show ❓ and look left and right.
- Consecration: hop and hammer slam; a gold glyph spreads across the area and pulses each turn;
  sparks on enemies inside.
- Divine Shield: a gold bubble pops in and slowly rotates; it ripples and shows "IMMUNE" on each hit
  and shatters when it ends.
- Curse of Weakness: a purple sigil draws itself under the target (300 ms); the target is tinted
  and shows 🕸.
- Bone Armor: 6 orbiting bones and a bone-white shield bar over the HP bar; each absorbed hit knocks
  a bone off, and it falls and bounces.
- Disengage: an arcing leap back (260 ms) with the shadow shrinking at the top; frost burst on the
  chaser.
- Multishot: a fan of arrows released 40 ms apart.

Tier V bonuses each get a matching visual (stun stars, a second meteor, a ring of light pillars,
and so on).

**Passive signals:** the slot icon pulses, plus a small effect on the hero when the passive
triggers: shield glint and "BLOCK", afterimage and "DODGE", blue hex flicker, soul wisp, steel-grey
aura, gold halo, crosshair glow on the bow, and so on, one per passive.

**Tier visuals:** II is brighter and 10% larger; III adds trails and afterimages; IV adds bigger
particles and stronger shake and hit-stop; V adds the signature effect plus a gold border on the
skill icon in the HUD and the hub.

### 5.12 Enemy AI additions

- **Searching state** (Smoke Bomb): enemies are set to unaware, remember the player's last tile, walk
  there, wait 2 turns showing ❓, then go back to normal behavior. They become aware again through the
  existing rules: being hit, or seeing the player within range once the smoke clears. Built as one more
  explicit state next to the existing `aware` flag, with its transitions kept inside that state's
  code. Enemies should not end up with scattered flags.
- **Cursed** (Curse of Weakness): a status, like burn and chill, read by the damage formula.
- State icons are drawn above enemies (§5.11).

### 5.13 Guide and UI text

- `guideData.js` controls:
  - PC row "Shoot (Ranger) — Click Enemy / F".
  - Android row "Shoot (Ranger) — Tap Enemy".
  - Gamepad "Shoot nearest (Ranger) — LB" and "Skill 3 — LT".
  - The skill row becomes "1, 4, 6 and Ultimate 5".
  - The "Click to walk or act" note adds the Ranger exception.
- Combat tip: add "Rangers shoot from up to 4 tiles away instead."
- How to Play skills page: per class, show the basic attack line (Ranger: "Longbow — range 4, full
  ATK; 70% when adjacent"), the starter kit, and a short note that more skills and passives are
  bought in the Archon Hub.
- Class Select (`data.js:375`): Ranger blurb "Shoots from 4 tiles away. Sees furthest in the dark
  and pins whole corridors with a single arrow."; abilities list shows the starting kit.

## 6. Delivery phases

Each phase ships and is playable on its own.

1. **Core numbers.** Derived stats (§5.1), damage formula (§5.2), class stats and growth, Magical
   Shield, flat-bonus conversion, XP curve and cap (§5.3), enemy retune (§5.4) with the simulation
   script, existing-skill fixes, save migration for stats.
2. **Ranger.** Ranged basic attack (§5.5), its visuals and guide text.
3. **Skills.** Skill registry refactor (Approach C), 5-slot HUD, loadout step, passives, 12 new
   actives, tiers in data, searching and cursed AI (§5.12), save fields (§5.10).
4. **Hub.** New upgrades, skills shop, tier upgrades, hub layout, soul income (§5.9).
5. **Polish.** Full animation and effects pass (§5.11), passive signals, tier visuals, remaining
   guide text (§5.13).
6. **Release v2.3.0.** Bump `package.json` / `package-lock.json`, Android `versionCode 6` and
   `versionName "2.3.0"` (`android/app/build.gradle`), `GAME_VERSION`, and rewrite
   `CHANGELOG_ENTRIES` in `data.js` (shown as "What's new" on the Title screen), following the v2.2.0
   release commit (0626980). Minor bump: saves migrate forward, so nothing breaks for players.

## 7. Left to the builder

- The exact XP curve constants, enemy numbers and `K` / cap values, within the targets in §5.3–5.4.
- Exact multiplier values for converted flat bonuses (§5.1).
- What "power" means for each skill at Tiers II and IV (damage, heal, duration or radius).
- Skill registry file layout, and the timeline helper's shape.
- Icon art for new skills (`skillArt.js`, `iconArt.js`) following the existing style.
- Sound choices from the existing `sfx` set.

## 8. Calls Claude made (owner to check)

- Ranger growth +8 HP / +4 DEF (owner said "okay on the Ranger").
- Magical Shield is a separate off-hand item, Mage base DEF stays 0.
- Damage formula applies to enemies as well as the player; crit stays ×2.
- Max level 50 and the pace targets.
- Halved tier costs (about 25 runs per class).
- Soul income `depth × 5`; base costs for new hub upgrades.
- Hotkey 6 / LT for Skill 3; F / LB for the Ranger shot.
- Trials use the starting kit at Tier I with no hub ranks.
- Gear, talent and relic values scale to the new numbers; damage over time and hazards ignore DEF.
- Old autosaves resume with recomputed stats.
- Mage and Necromancer ranged basics parked.
