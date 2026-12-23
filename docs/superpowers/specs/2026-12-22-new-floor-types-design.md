# New floor types and branching biome paths — design

Date: 2026-12-22, updated 2026-12-23 · Status: approved by owner 2026-12-23 · Visual version: https://claude.ai/artifact/PbExxVq8WRycL17kaEhPno
Scope: 10 floor types, the floor choice on route-choice floors, and the 10-biome branching path. Bosses, enemies, champions and companions are later stages and get their own designs.

## Intent

Runs feel samey between the fixed floors. Today only three random layouts exist (standard rooms ~63%, caverns ~27%, gauntlet 10%) and every one plays the same way: walk, fight, find the stairs. The world is also one fixed line of four biomes. This serves the Steam Next Fest demo (June 2027): early variety, player choice, clip-worthy moments, and a reason to replay.

Each new floor adds **one rule that changes how you fight or move**, not just a new shape. Each new biome gives its tier a second, different-feeling option.

## Owner decisions (2026-12-22)

- New floor types go into the random pool (not deeper-only content).
- Route-choice floors offer new floor types, so players meet them early and by choice.
- Add 6 new biomes (10 in total) on **branching paths**: Catacombs first, Void last, and after each guardian the player picks one of two biomes.

## Goals

- 10 new floor types, each with its own rule, layout, enemy behaviour, reward and HUD feedback.
- Every floor works in all 10 biomes, with a biome skin (colours, hazard flavour).
- Players meet new floors before the second guardian: B03, B06, B09 by choice, plus random rolls.
- 6 new biomes on a branching path; a run passes through 6 of the 10.
- A first-visit intro card and a Codex "Floor Atlas" entry for each floor.

## Non-goals

- New enemies, bosses, champions, companions in this design (stages 4 and 5). Floors use the existing enemy roster with behaviour tweaks.
- Changing B01, bosses (every 5th) or camps (every 4th).

## Anti-goals (a failure even if it works)

- A floor that is only a reskin of an existing layout.
- Death without warning: every lethal rule is telegraphed at least 2 turns ahead.
- A floor a class cannot answer (every rule has a counter any class can use).
- Timers that are only tight because of mobile input speed (the game is turn-based; timers count turns, never seconds).

## Constraints

- Turn-based grid, 60×60 maps, React+Vite canvas renderer, Capacitor Android.
- Daily Challenge is seeded through `Math.random` during `generateLevel`; new floors must only use `Math.random` in generation so Dailies stay deterministic.
- Mid-run autosave must store each floor's live state (tide level, collapse front, hunter position…).
- Reuse existing tiles and systems where possible: chasm (11), switch (12), shaft links (13/14), currents (15), lava (7), webs (8), destructibles (4), smoke clouds / zones, telegraphs, darkness FOV, torches.

## The ten floors

Min depth and weight drive the random roll (see Scheduling). "Reuses" lists existing systems; "New" lists what must be built.

### 1. Sundered Span — chasm bridges (B02+, weight 12)
- **Layout:** 5-8 rock islands over an open chasm, linked by 1-wide bridges (some 2-wide). Stairs on the far island.
- **Rule:** anything pushed off an edge falls. Enemies that fall die (XP, no drop). Knockback skills and barrel blasts push. Some bridges are cracked and break after two crossings.
- **Enemies (AI):** melee foes avoid edge tiles unless adjacent to their target; archers hold the far end of a bridge as a choke point.
- **Reward:** a vault island reachable only by a cracked bridge.
- **Biome skin:** bone bridges · chains over a lava glow · waterfall abyss · starfield.
- **HUD:** chip "Cracked bridges: 2". Cracked bridge tiles show hairline cracks.
- **Reuses:** chasm tile and fall-to-next-floor. **New:** island generator, cracked-bridge counter, push-off-edge rule.

### 2. The Collapse — outrun the floor (B03+, weight 8)
- **Layout:** a long chain of rooms along one axis (gauntlet-style) with side pockets holding loot.
- **Rule:** from turn 6 the floor crumbles from the entry side toward the stairs. Tiles crack (2-turn telegraph) then become chasm. Falling = 20% max HP and you land on the next floor.
- **Enemies (AI):** foes within 3 tiles of the front flee forward; flying foes ignore it.
- **Reward:** side pockets with chests: detour time versus safety.
- **HUD:** chip "Collapse in 4" then "Front: 6 tiles behind". Light screen shake per advance (respects the shake setting).
- **Reuses:** chasm, telegraphs, gauntlet generator. **New:** crack tile, front advance per turn.

### 3. Lantern Labyrinth — the Watcher (B03+, weight 10)
- **Layout:** a true maze (2-tile cells, recursive backtracker) with 3-5 small chambers. Light radius 3.
- **Rule:** 6-10 unlit braziers. Bump one to light it: permanent radius-5 light and that area shows on the minimap. One **Watcher** stalks the maze: it only moves when you cannot see it and it is not on a lit tile. It hits hard.
- **Enemies (AI):** Watcher is a small state machine: Frozen (seen or lit) → Stalk (A* toward you while unseen) → Strike (adjacent). Normal foes behave as usual.
- **Reward:** two dead-end chests; stairs at the farthest cell.
- **HUD:** chip "Braziers 2/8". An eye marker at the screen edge when the Watcher is within 6 tiles, with a heartbeat sound.
- **Reuses:** darkness FOV, torches, A*. **New:** maze generator, brazier object, Watcher behaviour (uses the biome's existing enemy art with an eye aura until the enemy batch gives it a portrait).

### 4. Rising Tide — high ground (B07+, weight 8)
- **Layout:** caverns with three height tiers (low, mid, high), shaded so you can read them. Stairs on high ground.
- **Rule:** every 10 turns the flood rises one tier. The tiles about to flood shimmer 2 turns before. Flooded tiles cost an extra turn to cross; the deepest tier also deals damage.
- **Biome skin:** water (Catacombs, Drowned) · magma that burns (Forges) · void ooze that chills (Void).
- **Enemies (AI):** aquatic foes (Siren, Tide Leech…) move freely in water; land foes route around flooded tiles when another path exists.
- **HUD:** tide meter chip "Rises in 6".
- **Reuses:** caverns generator, currents, burn and chill. **New:** height map, flood overlay, extra-turn movement cost.

### 5. Sentry Keep — stealth (B03+, weight 10)
- **Layout:** a walled fort: outer yard, gate, inner halls, 2-3 alarm bells.
- **Rule:** foes start asleep or on fixed patrol loops. Sentries show their sight as tinted tiles. A sentry that sees you runs to the nearest bell (about 3 turns); a rung bell wakes the whole floor and calls a reinforcement wave. Bells can be smashed. Sleeping foes take double damage from the first hit.
- **Enemies (AI):** Sleep → Patrol → Suspicious ("?", one turn) → Run to bell → Alert ("!").
- **Reward:** the keep vault holds a guaranteed epic if no bell rang ("Unseen").
- **HUD:** "?" and "!" over heads, sight tiles, chip "Unseen".
- **Reuses:** destructibles, ambush wave spawning. **New:** patrol routes, sight tiles, bell objects, sleep state.

### 6. Rift Isles — teleport pads (B06+, weight 8)
- **Layout:** 6-9 sealed rooms with no corridors, linked by paired rift pads.
- **Rule:** step on a pad to arrive at its pair. One pair is unstable and reshuffles its destination every 12 turns. Foes chase you through pads.
- **Enemies (AI):** ranged foes hold pad exits; melee foes follow through.
- **Reward:** a one-way pad leads to an isle with a relic shrine.
- **HUD:** pad pairs marked by colour **and** shape (diamond, circle, triangle…), colour-blind safe. The minimap shows found links as dotted lines.
- **Reuses:** shaft-link teleport logic. **New:** pad tile, pair generator, unstable reshuffle.

### 7. Old Mine Rails — ore carts (B03+, weight 8)
- **Layout:** mining tunnels with rail lines, 3-5 ore carts, junction switches.
- **Rule:** bump a cart from behind and it rolls until it hits something, hurting everyone in its path (you and companions too). It stops at a wall or track end; a barrel in its path explodes. Switches flip junctions. Ore veins give gold after 3 bumps.
- **Enemies (AI):** foes step off the rails when a cart rolls toward them; some push carts at you.
- **HUD:** a rolling cart's path is drawn as a telegraph line.
- **Reuses:** switches, telegraphs, destructibles. **New:** rail tiles, cart objects, roll resolution.

### 8. The Hunt — something is tracking you (B07+, weight 6, at most once per biome)
- **Layout:** standard rooms plus three Hunter's Seals.
- **Rule:** a horn sounds on arrival; after 15 turns the Hunter enters. It is very tough but killable. Touching a seal weakens it (−25% HP and attack); after all three it is easy prey. Killing it gives a guaranteed legendary. The stairs are always open; running is a valid answer.
- **Enemies (AI):** the Hunter follows your scent (your last 30 tiles) when it cannot see you, chases by A* when it can, breaks crates, ignores darkness, and telegraphs a lunge.
- **Biome skin:** Bone Huntsman · Forge Ravager · Drowned Stalker · Void Hound.
- **HUD:** horn countdown, then "Hunter: 12 tiles" pulsing.
- **New:** scent trail, Hunter behaviour, seals. Uses a tinted, scaled-down guardian sprite until the enemy batch delivers its own portrait.

### 9. Spore Garden — chain reactions (B03+, weight 10)
- **Layout:** overgrown caverns.
- **Rule:** Puffcaps burst into a 3×3 poison cloud (3 turns) when anything steps next to them. Thornvines block paths until cut (2 hits) or burned. Bloodblooms heal 20% when picked (3 per floor). Fire spreads along plants: one burn skill can clear a whole patch.
- **Enemies (AI):** foes avoid Puffcaps unless enraged; clouds hurt them too, so luring works. The Sporeling companion is immune to the clouds and heals in them.
- **Biome skin:** grave moss · ash ferns · kelp · glowcaps.
- **Reuses:** smoke clouds and zones, burn, poison. **New:** plant objects, fire spread.

### 10. Sealed Sanctum — break the wards (B06+, weight 8)
- **Layout:** a central sanctum with four ward pillars in surrounding rooms.
- **Rule:** the stairs are sealed until all four pillars break (3-4 hits each). Each pillar shields foes within 3 tiles (the Warded affix). Breaking a pillar releases a small wave or gives the others +10% attack, so the order is your choice.
- **Enemies (AI):** Wardens stay within 3 tiles of their pillar and return if lured too far.
- **Reward:** a sanctum chest (rare or better) when the seal opens.
- **HUD:** chip "Seals 1/4". Lines link each pillar to the foes it shields.
- **Reuses:** destructibles, Warded affix, waves. **New:** sealed stairs, pillar links.

## Branching biome paths

Six tiers of five floors. Catacombs first, Void last; tiers 2-5 each offer two biomes. After each guardian the player sees two biome cards (name, look, hazard, guardian) and picks one. The skipped biome is there next run. A run is 30 floors; the Void continues past B30, endless as today.

| Tier | Depths | Biome A | Biome B (new) |
|---|---|---|---|
| 1 | B01–05 | Catacombs | — |
| 2 | B06–10 | Forges | **Frostbound Vaults**: pale ice; slick ice makes you slide until you hit something; guardian Rime Warden |
| 3 | B11–15 | Drowned | **Fungal Hollows**: glowing mushrooms; spore puffs poison; guardian Mother Mycelia |
| 4 | B16–20 | **Hallowed Ruin**: broken cathedral; light beams burn whoever stands in them; guardian The Fallen Saint | **Prism Deep**: crystal caves; crystals bounce projectiles and spells; guardian Prism Tyrant |
| 5 | B21–25 | **Storm Spire**: iron and lightning; charged tiles arc every few turns (telegraphed); guardian Storm Herald | **Flesh Pits**: living walls; pulsing flesh heals enemies on it; guardian The Maw |
| 6 | B26+ | Void | — |

- Each biome's look is 5 colours in `TextureCache` plus a music config in `audio.js`: cheap. Each new biome hazard is a new tile rule.
- Each biome doubles the weight of its favourite floor types: Catacombs: Labyrinth · Forges: Rails, Collapse · Frostbound: Span · Drowned: Tide · Fungal: Spore Garden · Hallowed: Sanctum, Keep · Prism: Rift Isles · Storm: Collapse, Rails · Flesh: Hunt · Void: Rift Isles, Hunt.
- Both biomes in a tier are equally hard (enemy strength scales with depth).
- Daily Challenge: the seed fixes the path. Trials keep their fixed biome. Boss Rush: a random path of 6 guardians. Endless: waves cycle through all 10 biomes.
- The chosen path is saved with the run. A mid-run save from before the update has no path and continues on the classic path (Catacombs, Forges, Drowned, then Void).
- `biomeForDepth(level)` becomes a lookup into the run's path. Its other users (`generation.js`, `guideData.js`, Endless) move to the path or to the full biome list.
- New biomes stay behind a developer switch until stage 4 gives them enemies and a guardian.

How the later stages map onto the biomes: 6 of the 10 new bosses guard the new biomes, and 4 become alternate guardians for Catacombs, Forges, Drowned and Void. The 20 new enemies are about 3 per new biome plus 2 for the Forges. There's one named champion per biome.

## Scheduling

- B01, bosses and camps are unchanged.
- **Route-choice floors** (B03, B06, B09, B18, B21, B27; every 3rd floor that isn't a boss or camp) offer **two new floor types plus one standard path** (Vault, Shrine or Gauntlet, picked at random). The two floor types are rolled by weight from those available at that depth. After a guardian, the biome choice and this floor choice share one screen, in two steps. Not offered in the Daily Challenge (it rolls instead).
- **Other random floors:** **40%** chance of a new floor type, 60% on B02. Pick by weight among types whose min depth is reached.
- Min depths: Sundered Span B02; Collapse, Labyrinth, Keep, Rails, Spore Garden B03; Sanctum, Rift Isles B06; Rising Tide, The Hunt B07.
- No type repeats within the last three new floors. The Hunt at most once per biome.
- Dark and Unstable modifiers no longer stack on new floor types (each already has its own rule); they still roll on standard and caverns floors.
- Daily Challenge: included (seeded). Trials, Boss Rush, Endless: excluded.
- Black Market stalls are not placed on The Collapse or The Hunt.

Expected result: new floors at B03, B06 and B09 by choice, plus about 0.6 + 0.4 from B02 and B07, before the second guardian. The 40% rate is a single tuning value.

## UI

- **First-visit intro card:** floor name, its one rule in a sentence, the counter ("Light braziers to freeze it"). Shown once per floor type, then a short banner. Dismiss with any key, tap or gamepad A; focus starts on the dismiss button.
- **HUD chip:** one chip under the depth label with the floor's live counter. Updates from game events, not every frame.
- **Depth label:** `DEPTH B07 - FORGES · RISING TIDE`.
- **Codex:** new "Floor Atlas" section, unlocked on first visit.
- Every warning uses shape or text, not colour alone.

## Approaches (how it gets built)

- **A. Floor registry (picked).** One module per floor under `src/game/floors/`, each exporting `{ id, name, minDepth, weight, generate, onTurn, hud, save, load }`. Generation picks from the registry. Keeps `generation.js` (1,300 lines) from growing, makes save/resume uniform, and lets each floor be tested alone.
- **B. More branches in `generateLevelInner`.** Fastest for the first floor, but ten more branches plus per-turn hooks scattered across combat and turn code would be hard to save and test.
- **C. Hand-made room templates stitched together.** Strong art direction, but less variety per visit and a lot of authoring.

The owner handed over the how; A is Claude's call.

## Terrain

### Today's gap

Hazard tiles only affect the player: spikes, lava, webs and currents are checked only in the player's step (`combat.js`, `steppedTile`). Enemies and companions ignore them and enemy pathing never avoids them. Several floors (Spore Garden lures, Rising Tide, Sundered Span pushes) depend on terrain affecting everyone, so this is fixed first.

### Existing terrain

Floor, wall, spike trap (5), lava (7), web (8), water current (15), chasm (11), crate/barrel (4), secret wall (9), class-locked wall (10), vault door (6) + floor switch (12), ladders (13/14), plus area effects (burning floor, smoke clouds, Sanctuary zone).

### Stage 0 polish (owner approved 2026-12-23)

1. **Hazards affect everyone.** One shared "enter tile" effect for player, companions and enemies. Pathing (A*) gives hazard tiles a high cost so enemies and companions avoid them unless chasing an adjacent target. Some enemies resist their own biome's hazard (e.g. Lava Orc and Fire Elemental ignore lava, Void foes ignore webs) to keep balance.
2. **Terrain reactions (element system).** Fire spreads along webs (and later grass, plants, oil); explosions break crates, cracked tiles and secret walls; currents carry enemies too. Built as one small rule table so later terrains plug in: fire spreads on flammables, water douses fire into steam (blocks sight), lightning arcs through connected water, lava melts ice into water, explosions break breakables.
3. **Inspect any tile.** Tap-and-hold or hover shows a tile's name and effect. Spikes show a one-turn warning before they rise. A terrain page in the Codex.
4. **Juice:** lava glow that lights the room, ember / web-strand / water particles, chasm depth, crate debris, footstep sound per terrain, phone vibration on hazard hits (respects settings).
5. **Minimap:** hazards get their own colours and shapes.

Items 1-3 are Stage 0. Items 4-5 ship with Stage 0 if time allows, otherwise with Stage 1.

### New terrain

- **With the floors (stages 1-2):** cracked tile, flood levels (water / magma / ooze), rails and ore veins, rift pads, plants (Puffcap, Thornvine, Bloodbloom), braziers.
- **With the biomes (stage 3):** slick ice, spore puff, light beam, crystal, charged tile, flesh.
- **General, any biome (stage 3):**
  - Tall grass: hides whoever stands in it; burns.
  - Shallow water: puts out burning; conducts lightning.
  - Oil slick: flammable; ignite for a fire burst.
  - Rubble: costs an extra turn to cross; breaks with explosions.
  - Arrow plate: hidden pressure plate that fires a bolt across the room; enemies can trigger it.

## Build order

0. **Terrain groundwork:** hazards affect everyone, enemy and companion pathing avoids hazards, biome hazard resistances, the reaction rule table (fire on webs, explosions, currents), tile inspect and spike warning, Codex terrain page. Juice and minimap if time allows.
1. **Floor choice and floors batch 1 (mostly reuse):** route-choice floors offer floor types; Sundered Span, Spore Garden, Sealed Sanctum, Rift Isles, Lantern Labyrinth.
2. **Floors batch 2 (new systems):** Sentry Keep, Old Mine Rails, Rising Tide, The Collapse, The Hunt.
3. **Branching path:** biome choice screen, 6 biome looks, music and hazards, the 5 general terrains, path in saves and the Daily seed. Hidden behind a developer switch.
4. **Guardians, enemies, champions** (own design): 10 bosses with skills, 20 enemies, 10 champions. New biomes go live.
5. **Companions** (own design): 10 new companions, extra skill slots, skill costs.

Each stage is playable before the next starts.

## Testing

- For every floor and biome: generated maps keep the stairs reachable from the start (pads and bridges counted).
- Same Daily seed gives the same floors and the same biome path.
- An old mid-run save (no path stored) resumes on the classic path.
- Save and resume mid-floor restores the floor's live state.
- Playwright check of the intro card, HUD chip and Codex entry.

## Calls Claude made (owner to check)

- The six biome themes, their tier pairings, hazards, guardian names and favourite floors.
- Route-choice floors: two floor types plus one standard path; 40% on other random floors, 60% on B02; weights and min depths as listed.
- Biome choice and floor choice share one screen after a guardian.
- Old mid-run saves continue on the classic path.
- Falling (Span, Collapse) drops you to the next floor with 20% max-HP loss, matching the existing chasm.
- Watcher and Hunter reuse existing art until stage 4.
- Dark and Unstable no longer stack on new floor types.
- Boss Rush uses a random path of 6 guardians; Endless cycles all 10 biomes.

## Left to the builder

Exact tile codes, tuning numbers inside the stated ranges, sound choices, and the minimap styling of new tiles.
