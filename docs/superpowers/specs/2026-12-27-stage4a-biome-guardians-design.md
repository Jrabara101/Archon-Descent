# Stage 4A: Six Biome Guardians

Date: 2026-12-27. Approved in conversation by the owner ("the table sounds right, run with it").
Parent: `2026-12-22-new-floor-types-design.md`, stage 4. 4B (20 enemies) and 4C (champions, four alternate guardians, going live) get their own designs.

## Why

A second run should feel different from the first, for the Steam demo. Today the six new biomes borrow old guardians, and all four old guardians fight nearly the same way: a slam, a 3-tile charge, two summoned minions at half health.

## The fights

Each guardian is built around its biome's hazard, with one signature move the player learns to beat.

| Guardian | Signature move | How you beat it |
|---|---|---|
| Rime Warden | Freezes the floor, then charges down the ice | Make it slide into a pillar, which stuns it |
| Mother Mycelia | Grows puffcaps that heal her | Burst them before she feeds |
| The Fallen Saint | Sweeps beams across the room | Move through the gaps as they turn |
| Prism Tyrant | Bounces shots off its crystals | Break the crystals, or bounce shots back |
| Storm Herald | Charges the floor in a pattern | Stand on the safe tiles, strike after the discharge |
| The Maw | Pulls you in and heals on flesh | Burn the flesh away |

- **Fair:** every big move shows a warning at least one turn ahead, and there is always a safe step.
- **Halfway:** at half health the signature move gets harder. These six summon no minions.
- **Strength:** health and damage stay at today's level. Difficulty comes from the moves.

## Goals and limits

- Every class can beat every guardian, including classes with no fire and no ranged attack.
- No fight can stall: healing has a lifetime cap, and terrain the guardian makes has a cap.
- Hidden with the biomes until 4C. With the switch off nothing changes, including the Codex count and the "Record every creature" achievement.
- Not in 4A: changes to the four old guardians, new enemies, champions, portraits. The new guardians are drawn as emoji, like the old four; art is an open item for 4C.

## Approaches

1. **One module per guardian in a registry, like the floor types (chosen).** Each fight reads as one file and can be tested alone. Costs a small set of shared hooks.
2. More branches in `runEnemyAction`. No new structure, but that function is already long, and six fights would tangle.
3. One data-driven move list. Compact, but these six moves share little, so the data format would become its own language.

The owner approved the fights; the choice of approach 1 is the builder's call.

## Builder's calls, for the owner to check

- Moves run on a visible countdown, not chance, so they can be learned.
- A guardian that is beaten at its own trick is stunned or **exposed** (takes 25% more damage) for a short time.
- The first time a move is used in a fight, the log says what it does in one line.
- Warnings are saved in these arenas, so closing the game mid-warning doesn't cancel the hit.
- The Maw's arena has four barrels, so every class can start a fire. The Rime Warden is also stunned, for less time, by the arena wall, so it can be beaten after every pillar is gone.
