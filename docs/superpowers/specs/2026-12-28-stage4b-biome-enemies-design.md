# Stage 4B: 20 biome enemies

**Why:** the six new biomes borrow old enemies. Each should fight like itself before it goes live (stage 4C).
**Approved by the owner 2026-12-28** (the table of tricks and counters). Numbers below are the builder's calls.

## Goals
- 3 enemies per new biome (18) and 2 for the Forges, each with one trick and one clear counter.
- As strong as today's enemies at the same depth: weighted roster averages stay close to the tier's model.
- Any special attack that hits a place is marked one turn ahead, in the guardians' warning style.
- Hidden behind `newBiomesOn()`. With the switch off, the live game is unchanged, down to the random sequence.

**Non-goals:** champions, alternate guardians, portraits, going live (4C); new terrain; changes to old enemies.

## Approaches
- **A. One small module per enemy in a registry (picked):** same shape as the floors and guardians; testable alone.
- B. More branches in `runEnemyAction`: quick at first, but 20 more branches in the hottest function.
- C. Data-only traits (dash, aura, split) mixed freely: compact, but most tricks are one of a kind.

## The enemies
HP/ATK/DEF are base values before depth growth. Weight is the spawn share.

| Enemy (id) | ai | HP/ATK/DEF | Wt | Trick |
|---|---|---|---|---|
| Ice Runner `ice_runner` | melee | 48/12/0 | 50 | Marks a straight line up to 4 tiles (7 if it crosses ice), rams next turn for its full attack. Every 8 turns |
| Hail Slinger `hail_slinger` | ranged | 30/9/0 | 15 | Hits chill 2 turns (15%) |
| Shiver Wisp `shiver_wisp` | melee | 46/11/0 | 35 | Death: chills all within 1 for 1 turn, ices the open floor round it |
| Spore Shambler `spore_shambler` | melee | 72/17/5 | 40 | Death leaves a puffcap |
| Myconid Mender `myconid_mender` | support | 46/13/2 | 25 | Heals the most hurt foe within 4 for 25% max HP, every 3 turns. Never a guardian or another mender |
| Rootsnare `rootsnare` | melee | 62/17/4 | 35 | Marks its target's tile within 5: 1.4x and rooted 1 turn. Every 4 turns |
| Lantern Acolyte `lantern_acolyte` | support | 60/15/3 | 25 | Gives a foe within 5 a one-hit ward, every 3 turns. Never a guardian or another acolyte |
| Penitent `penitent` | melee | 78/19/3 | 40 | Attack grows with wounds, up to +125% |
| Censer Knight `censer_knight` | melee | 86/19/6 | 35 | Marks the five tiles in front and to the sides: 2.5x and burning 2 turns. Every 3 turns |
| Shardling `shardling` | melee | 62/15/3 | 40 | Death: two splinters with 35% of its HP and 60% attack; they don't split or drop loot |
| Mirror Wraith `mirror_wraith` | melee | 74/16/4 | 30 | Glints 2 turns in 5: attacks from 2+ tiles do nothing and return 30% to the hero, once a turn |
| Facet Archer `facet_archer` | ranged | 50/14/1 | 30 | Shots off crystals lose no power |
| Spark Hound `spark_hound` | melee | 56/17/2 | 40 | Marks a line of 5 through its target, dashes along it for 1.7x. Every 3 turns |
| Stormcaller `stormcaller` | support | 50/16/1 | 25 | Keeps its distance; marks its target's tile within 6: 2x. Every 3 turns |
| Rod Golem `rod_golem` | melee | 84/17/5 | 35 | Two turns' warning, then shocks everything within 2 tiles for 2.4x. Every 6 turns |
| Gorger `gorger` | melee | 70/16/0 | 55 | Regains a further 3% max HP a turn on flesh, 20% at most over its life |
| Tendril `tendril` | rooted | 56/17/0 | 25 | Never moves. Marks a line up to 4; next turn pulls in whoever stands on it, 0.9x. Every 3 turns |
| Bile Spitter `bile_spitter` | ranged | 46/13/0 | 20 | Hits leave acid on the tile for 3 turns: hazard damage to the party standing in it |
| Cinder Imp `cinder_imp` | ranged | 36/11/1 | 20* | Hits light oil, grass or webs under the target; 25% also burn 2 turns |
| Bellows Smith `bellows_smith` | support | 56/13/4 | 15* | Other foes within 3 hit 20% harder. Not stacking, not guardians |

*Forges share, taken from the two old enemies evenly.

## Rules
- A warning belongs to its enemy. Killing or stunning the enemy removes it. The blow lands when the mark
  comes due, never later, so haste cannot separate the two. Marks are saved with the run.
- An enemy only marks when the hero and a leading companion can still step clear, counting marks already down.
  Nobody marks a rooted hero.
- One enemy's attack hits each party member at most once.
- Death effects never land on the stairs or beside them, and change only open floor, so they cannot block a way.
- Natives resist their own ground: frost enemies ice, storm enemies charged tiles, the Forges pair lava.
- Iron Guardian and Hex Weaver variants lose the trick with the name, as today.
- Bestiary: 20 entries with lore, hidden while the switch is off unless met. Emoji art until 4C.

- The new archers never back away two turns running, so they can be cornered.
- A reflected blow is capped at 15% of the hero's max HP.

## Testing
Each trick and its counter; stun, death, haste and save mid-warning; companion as target; roster shares and
averages; switch off unchanged; fuzz over all biomes; balance against the old rosters.
