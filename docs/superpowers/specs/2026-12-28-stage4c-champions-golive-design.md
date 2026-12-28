# Stage 4C: champions, alternate guardians, fixes, going live

Status: design shown to the owner 2026-12-28 and approved ("Alright do the following 4C"). Champion names and moves below are the builder's calls within it.
Parents: `2026-12-22-new-floor-types-design.md` (stage 4), `2026-12-27-stage4a-biome-guardians-design.md`, `2026-12-28-stage4b-biome-enemies-design.md`.

## Intent
Finish the ten biomes and open them to every player. Repeat runs should differ (two possible guardians in the four old biomes), and each biome should have one memorable elite fight.

**Goals:** ten named champions; four alternate guardians; the deferred fixes; the hidden switch removed; guide and release notes ready.
**Non-goals:** companions and skill costs (stage 5); portraits (emoji until art exists; prompts are written here); publishing, version tags, APK (owner's call).

## Approaches
1. **Champions on the 4B enemy engine, alternates on the 4A guardian engine (picked).** Marks, escape checks, stun breaks, saves and haste rules come for free.
2. A new champion engine: more freedom, but a third set of warning rules to keep fair.
3. Champions as elites with a new affix: cheapest, but not named fights with their own move.

## Rules for all
- Every signature is marked first and leaves a way out for the hero and a leading companion.
- A stun or a push breaks a champion's move; a stun breaks a guardian's.
- State is plain JSON on the enemy and survives a reload.

## Champions
One per biome. Where a champion spawns today, the first on a floor is the biome's named champion; later ones on the same floor stay "Champion <enemy>". Same multipliers as today's champion (HP x2.5, DEF +4, XP x3) but attack x1.6-2.4, set per champion (they are never swift and give up turns to moves you can avoid), two random affixes, never `swift`. Drops: today's relic and item, with the item at least epic. Each has a Bestiary entry.

| Biome | Champion | Signature | Counter |
|---|---|---|---|
| Catacombs | Captain Osric | Spikes burst in a plus on you, reach 2 | Step diagonally |
| Forges | Gorrund the Slagmaster | Hurls slag: a 3x3 blast in two turns that burns | Walk out of it |
| Frostbound | Hrima Twice-Running | Charges down a line, leaves ice, then charges again | Sidestep twice |
| Drowned | Old Undertow | Drags everyone on a marked line to it and bites | Step off the line |
| Fungal | Bramblewife | Roots close on the eight tiles around you | Stand still |
| Hallowed | Sister Vesper | Eight rays of burning light from where she stands, reach 6 | Stand between the rays |
| Prism | The Shattered Twin | Bursts around itself, then reappears behind you; shots come back while it gathers | Step away, then turn round |
| Storm | Thunderjaw | Three bolts, each on the tile you stand on | Keep moving; after the third it is spent (stunned 1) |
| Flesh | The Glutton Prince | Gapes over the 3x3 in front of it; whoever it bites heals it 8% (24% at most over its life) | Get behind it |
| Void | Herald of Nothing | A ring two tiles from you, then the 3x3 inside it | Stay in, then step out |

## Alternate guardians
In Catacombs, Forges, Drowned and Void the guardian is the old one or the alternate, half and half: normal runs, Daily (seeded) and Boss Rush. Same health, attack and rewards as the old one. They open with the first signature after 3 turns and change at half health.

- **Bone Bishop** (Catacombs, `bone_bishop`): marks two bone piles near you (three below half). Three turns later each pile still standing raises a bound skeleton; at most four serve at once. Smash every marked pile first and the Bishop is exposed 3 turns. Piles are breakable objects he lays himself, never beside the stairs or in a way that shuts you in.
- **Anvil King** (Forges, `anvil_king`): marks lanes two wide, two turns ahead; they strike, burn and fill with lava for 3 turns while the lanes between stay cool. He is exposed for 2 turns after the flood. Below half a second flood fills the other lanes once the first has cooled.
- **Leviathan** (Drowned, `leviathan`): dives (nothing hurts it: poison, burns and bleeding wait until it surfaces; a dark shape shows where it is; it does not act), and ripples mark a 3x3 on you. Two turns later it surfaces there and strikes. If whoever the player steers gets clear, it is exposed for 2 turns, even if a companion is caught. Below half it dives twice in a row.
- **Hollow King** (Void, `hollow_king`): echoes the last skill you used, by kind. Bolt skills: a line through you. Blast skills: a 5x5 around him. Leap skills: he appears beside you and marks the 3x3. Summons: one bound wraith. Healing and guarding skills: the echo is empty and he is exposed 3 turns. With no skill used yet he echoes a bolt. Below half he echoes twice.
- Beating the Hollow King ends the story just as Void Archon Prime does. "All floor guardians" achievements accept either guardian of a biome.

## Fixes
1. No two enemies on one tile, none inside a crate or wall, on every floor type. The floor's random draws must not change.
2. The same Daily floor is the same every time it is built, in one page and across browsers (no random-comparator sorts in generation).
3. Snare traps trigger when a guardian slides or walks by its own move.
4. The Maw's pull marks look dangerous.
5. A row of puffcaps cannot hide Mother Mycelia once she has been seen (caps block sight).
6. The guardian heal cap is written once.
7. A beam hits one enemy at most once a turn.
8. "Champion ahead" waits until the champion is truly visible, not hidden in tall grass.
9. A shrine never stands in the only way to the stairs.

## Going live
- `newBiomesOn()`, the `devNewBiomes` flag and the `tenbiomes` code go away; the ten biomes are the game. Saves of runs without a path finish in the classic order.
- Guide, Codex, route screen and achievement texts match. The route screen names both guardians where there are two.
- Release notes and portrait prompts are written. Nothing is pushed, tagged or deployed.

## Testing
Test-first for each champion and guardian (fair, broken by stun, reload, counter works), a balance run for each alternate (0.8-1.6x turns, 0.7-1.5x HP lost against the old one) and for champions against today's champion (HP lost at least 0.4x, not 0.7x, from the third biome on: today's champion can take a full-health hero down in one turn there, and the named ones must not copy that; otherwise 0.7-1.8x turns, 0.7-1.5x HP lost), random play over all floors, then every suite.
