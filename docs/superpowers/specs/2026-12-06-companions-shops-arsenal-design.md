# Companions, Shops and Class Arsenal - Design

Date: 2026-12-06 | Status: DRAFT, awaiting owner approval | Game: Archon's Descent (React + Vite)

## 1. Intent

Make companions characters, not stat sticks: they grow, think for themselves, react, and earn loyalty. Turn the two in-run stops (Merchant Camp, Arcane Anvil) into real shops, and give every class its own tiered arsenal in the Archon Hub.

Why now: the business roadmap (2026-12-05) needs clip-worthy moments for the Steam page and Next Fest (June 2027). Evolving companions, companion ultimates and element reactions are built to be filmed.

## 2. Goals, non-goals, anti-goals

**Goals**
- 9 companions (Spirit Wolf rebuilt + 8 new), each with stats, passive, skill, ultimate, evolution and Tiers I-V.
- Party of up to 5 companions, unlocked slot by slot in the Archon Hub (start with 1).
- Companions level up in a run, get knocked down, are revived at the Anvil or Merchant Camp, and are fed for affection and loyalty.
- Anvil reworked into the "upgrade" shop: weapon +1 to +5, 8 enchants with element reactions, fuse, skill swap, revive.
- Merchant Camp v2 as the "buy" shop: supplies, food, Beastmaster stall, and the class Armory shelf.
- Class Arsenal: 5 items per class (30 total), unlocked and tiered in the Hub, bought in runs.
- Companion Gear: 5 weapons + 5 armors per companion (90 total), Tiers I-V with a new effect every upgrade, bought at the Beastmaster.

**Non-goals**
- No real-money gameplay power. Only cosmetic companion skins may ever join the supporter pack.
- No new player classes, no multiplayer, no backend.

**Anti-goals (failure even if it works)**
- Companions out-fight the player. The player must stay the hero.
- Losing a companion you have built up. Companions never die permanently and never leave.
- A cluttered screen in early runs.
- Two shops selling the same thing.

## 3. Constraints

- Solo developer, 10-20 h/week. Work must ship in playable slices.
- Turn-based, seeded engine. Companion AI runs inside the existing turn loop.
- Saves must migrate: bump the meta version and migrate old saves (see past split regression).
- Reduce Motion must skip new cinematic beats, as it already skips the hero slide.
- Controls on keyboard, gamepad (GamepadNav) and touch.

## 4. Approaches

| | Approach | Trade-off |
|---|---|---|
| A | **Vertical slice first** (recommended): companion core + Wolf + Ember Drake + Hub slots 1-2 + food + Anvil revive + Warrior arsenal, playable together. Then expand. | Only 2 companions for a while; balance problems surface early and cheaply; clips available after phase 1. |
| B | Systems first, content last | Cleanest architecture, but weeks with no visible change; balance problems arrive all at once. |
| C | Shops and Arsenal first, companions after | Fast small win, but the "wow" comes last and shops need rework once companion items exist. |

Owner pick: **pending (A recommended)**. Party size: owner picked **C** - start with 1 active, Hub unlocks slots 2-5.

## 5. Companion core

**Three growth layers**

| Layer | Scope | Effect |
|---|---|---|
| Level 1-10 | Per run | XP from kills alongside the player. +HP/ATK/DEF per level. Skill at Lv 3, ultimate at Lv 6. |
| Tier I-V | Permanent, Hub, Souls | I base, II stats, III evolution (new look + skill upgrade), IV passive upgrade, V ultimate upgrade. |
| Bond 1-5 hearts | Permanent | Grows from loyalty across runs. Unlocks barks, rename, cosmetic look, memories. |

**Stats:** HP (bar on HUD and over the sprite), ATK, DEF, SPD, CRIT. SPD in a turn-based game: 100 = one action per turn; every +50 above 100 grants a bonus action every second turn. Shown on the Hub companion card and the HUD.

**Own understanding (AI):** each companion picks targets, uses its skill, retreats when below 30% HP, and fires its ultimate when the Bond Gauge is full and a good target exists. Hub setting "Let me call ultimates" hands the ultimate to the player (new key, gamepad button, touch button). Personalities per companion: aggressive, guardian, skittish, greedy (Chompers chases gold).

**Bond Gauge:** fills when player or companion hits; faster when both hit the same target. Short cinematic on fire: zoom, signature line, effect. Reduce Motion skips the zoom.

**Knocked down:** at 0 HP the companion falls, then follows as a downed spirit with no actions, gauge empty. Revived only at the Anvil or a Merchant Camp for gold (cost scales with companion level), or on the spot with a Revive Token. Never permanent death.

**Food, affection, loyalty:** affection 0-100 per companion, decays a little each floor. Food raises it; each companion has a favourite food worth double plus a happy reaction.
- Devoted (80+): +10% stats, gauge charges 25% faster, may take a hit for the player.
- Content (40-79): normal.
- Sulking (below 40): sometimes skips turns, refuses its skill. Never leaves.
- Average loyalty at run end feeds permanent Bond.

**Feels alive:** barks on boss sighted, player low HP, legendary found, knocked down, revived, fed. Memories of past runs ("Nyx hisses. The Lich on floor 9 took us both last time."). Rests at camps. Visible evolution at Tier III.

## 6. Roster

Base stats at level 1, Tier I. Player Warrior for scale: 150 HP / 18 ATK / 10 DEF.

| Companion | Role | HP | ATK | DEF | SPD | CRIT | Favourite food |
|---|---|---|---|---|---|---|---|
| Spirit Wolf | Hunter | 60 | 8 | 3 | 120 | 10% | Raw Venison |
| Ember Drake | Burn | 55 | 9 | 2 | 100 | 8% | Charred Boar |
| Bulwark Golem | Tank | 110 | 5 | 10 | 70 | 3% | Iron Ore |
| Lantern Wisp | Scout | 35 | 4 | 1 | 130 | 5% | Candle Wax |
| Nyx the Shade Cat | Trickster | 45 | 8 | 2 | 150 | 18% | Moonfish |
| Seraph Moth | Healer | 40 | 3 | 2 | 110 | 5% | Nectar |
| Corvus the Grave Raven | Debuffer | 40 | 6 | 1 | 140 | 12% | Grave Beetles |
| Chompers the Mimic | Wildcard | 80 | 7 | 6 | 80 | 8% | Anything (gold coins best) |
| Sporeling | Swarm | 50 | 5 | 3 | 90 | 5% | Rotten Log |

| Companion | Passive | Skill (Lv 3) | Ultimate (Lv 6) | Tier III evolution | Tier V |
|---|---|---|---|---|---|
| Spirit Wolf | Pack Instinct: +15% dmg on the player's target | Pounce: leap 3 tiles, stun 1 | Alpha Howl: 3 spectral wolves for 8 turns, enemies in view terrified 1 turn | Dire Wolf | 5 wolves; kills extend duration |
| Ember Drake | Hoard: +10% gold | Cinder Breath: 3-tile cone, burn | Wyrmfire: full Wyrm 3 turns, burns a whole room | Drake (wings, bigger cone) | Floor keeps burning 5 turns |
| Bulwark Golem | Stoneskin: blocks first hit on the player each floor | Intercept: taunts for 2 turns | Titan Wall: player immune 3 turns, Golem reflects 50% | Moss-iron plating | Ends with stun shockwave |
| Lantern Wisp | Glimmer: +1 MP every 3 turns | Flare: reveals traps and secrets in radius | Soulbloom: reveal floor, restore 50% MP | Blue flame, bigger light | Also reveals treasure, stuns in view 1 turn |
| Nyx | Pilfer: 15% extra loot drop | Shadow Swap: trade places with the player | Nine Shadows: 9 chaining crit strikes | Two-tailed shadow | Kills refund gauge |
| Seraph Moth | Purify: remove 1 debuff every 5 turns | Mending Dust: heal player 20% HP | Sanctuary: 3-tile zone, 10% heal/turn, no debuffs, 5 turns | Halo wings | Cannot fall below 1 HP inside zone |
| Corvus | Omen: warns of elites next room; marked enemies take +10% | Peck: blind, 2 misses | Murder of Crows: blind all in view, 4-turn DoT | Bone feathers | Blinded enemies hit each other |
| Chompers | Deep Pockets: +2 bag slots, spits gold sometimes | Devour: eat a bag item, gain its stats for the run | Jackpot: swallow an elite (or boss HP chunk), spit loot | Gold-trimmed chest | Small unique chance |
| Sporeling | Rot Cloud: poison where it dies | Bloom: split into 3 minis for 10 turns | Fungal Bloom: room spores poison and slow; dead foes rise as allied mushrooms | Myconid | Mushrooms last the floor |

Growth per level (builder may tune): +10% base HP, +8% base ATK, +5% base DEF.

## 7. Archon Hub: Menagerie

- Companion unlocks: Spirit Wolf free; one starter of choice free; others 120-250 Souls.
- Tiers II-V reuse skill TIER_COSTS (20 / 35 / 55 / 90 Souls).
- Party slots: slot 1 free; slots 2-5 cost 150 / 300 / 500 / 800 Souls.
- Companion card: portrait, level cap, tier, Bond hearts, HP/ATK/DEF/SPD/CRIT, loyalty state, favourite food, ultimate text.
- Hub visibly fills with unlocked creatures, like the existing banners.
- Companion Gear tab per companion: unlock and tier its 5 weapons and 5 armors (unlock 40-80 Souls, tiers reuse TIER_COSTS).
- Pre-run: pick the party (up to unlocked slots) on Class Select.

## 8. Class Arsenal (Hub + Merchant Armory)

5 items per class: 3 main-hand + 2 off-hand (uses the existing shield slot). Each item has Tiers I-V bought with Souls:
I base stats - II more damage - III adds an effect - IV powers up one class skill - V signature effect and new look.

| Class | Main-hand (3) | Off-hand (2) |
|---|---|---|
| Warrior | Cinderjaw Greataxe, Oathbreaker Sword, Quake Maul | Bastion Tower Shield, Spiked Buckler |
| Paladin | Dawnhammer, Vow Blade, Censer Flail | Sunward Aegis, Reliquary Shield |
| Mage | Ashwood Staff, Frostspire Rod, Stormglass Wand | Tome of Embers, Orb of Stillness |
| Rogue | Twinfang Daggers, Nightneedle, Gutter Kris | Parrying Dirk, Smoke Charm |
| Necromancer | Gravecaller Scythe, Bone Sceptre, Wailing Staff | Black Phylactery, Lantern of Souls |
| Ranger | Thornbow, Galecaller Longbow, Hunter's Crossbow | Endless Quiver, Falconer's Glove |

Worked example - Cinderjaw Greataxe: I +12 ATK; II +18 ATK; III hits burn; IV Shield Slam also ignites; V kills explode in embers, axe glows. The builder designs the other 29 on the same pattern, each Tier IV tied to a real skill of that class.

In a run, the Merchant Camp Armory shelf offers 2 of the class's unlocked items per visit, at the Hub tier owned, priced in gold. Random drops are unchanged.

## 9. Companion Gear (Hub + Beastmaster)

Every companion gets its own gear: **5 weapons + 5 armors** (90 items across 9 companions), each with **Tiers I-V**. Unlocked and tiered in the Hub Menagerie with Souls; bought in runs at the Beastmaster stall with gold, at the tier owned.

**Slots per companion:** Weapon, Armor, Collar (the collar holds an Anvil enchant, section 10).

**Every tier upgrade adds an effect, not only stats:**

| Tier | Stats | Added effect |
|---|---|---|
| I | Base | Item theme effect (e.g. burn chance, thorns) |
| II | +25% | Theme effect stronger (chance or duration up) |
| III | +50% | Second effect + matches the Tier III evolution look |
| IV | +75% | Empowers the companion's skill |
| V | +100% | Empowers the companion's ultimate + glowing look |

**Worked example - Spirit Wolf, Frostfang Bite (weapon):** I +4 ATK, 15% chill; II +5 ATK, 25% chill; III +6 ATK, chilled targets take +10% from the player; IV Pounce freezes for 1 turn; V Alpha Howl wolves are frost wolves and leave ice trails.

**Worked example - Spirit Wolf, Pack Leader Harness (armor):** I +3 DEF, +20 HP; II +4 DEF, +30 HP, 10% damage reduction near the player; III +5 DEF, regenerate 2 HP/turn while next to the player; IV Pounce grants 1-turn shield; V Alpha Howl also heals the player 15%.

Each weapon has one theme; each armor has one defensive theme. Names and themes:

| Companion | Weapons (theme) | Armors (theme) |
|---|---|---|
| Spirit Wolf | Frostfang Bite (chill); Bloodmoon Claws (bleed); Howling Fangs (fear); Ghostpaw Talons (phase through enemies); Alpha's Maw (execute below 20% HP) | Pack Leader Harness (guard player); Winterhide Coat (cold resist, slow attackers); Spiritweave Vest (dodge); Ironbark Barding (thorns); Moonlit Mantle (stealth at night floors) |
| Ember Drake | Cinder Talons (burn); Magma Fang (armor melt); Ashstorm Wings (AoE knockback); Phoenix Spur (self-revive once); Inferno Crown (cone +1 tile) | Scaleplate of Embers (burn attackers); Obsidian Hide (block); Smoulder Cloak (fire immunity); Hoardguard Mail (+gold on hit taken); Wyrmheart Aegis (HP regen while burning) |
| Bulwark Golem | Quake Fists (stun); Boulder Hurl (ranged); Spiked Knuckles (thorns on attack); Magnetite Grip (pull enemies); Runehammer Arms (shockwave) | Granite Shell (DEF); Mirror Plating (reflect); Moss Mantle (regen); Rune Core (spell resist); Fortress Frame (taunt radius +1) |
| Lantern Wisp | Spark Mote (shock); Sunbeam Lens (blind); Will-o-Fire (burn trail); Starshard (crit); Echo Flame (attack twice) | Glass Shell (mana shield); Shimmer Veil (dodge); Candle Ward (light radius +2); Prism Coat (reflect magic); Beacon Halo (allies +5% crit) |
| Nyx | Shadow Claws (crit); Venom Whiskers (poison); Silent Talons (stealth strike x2); Moonlit Fang (lifesteal); Nine-Lives Bell (gauge on crit) | Shade Silk (dodge); Velvet Cloak (stealth after kill); Thief's Harness (+loot); Midnight Fur (night-floor buff); Twin-Tail Ward (block 1 hit per room) |
| Seraph Moth | Dust Stinger (blind); Sunpollen (heal on hit); Glimmer Proboscis (MP drain); Radiant Barb (holy dmg); Nectar Lance (cleanse on hit) | Halo Silk (heal power); Cocoon Shell (shield on low HP); Dawnwing Veil (dodge); Pollen Mantle (regen aura); Sanctum Robe (Sanctuary radius +1) |
| Corvus | Grave Beak (bleed); Omen Talon (mark); Eye-Plucker (blind); Hex Feather (curse); Carrion Hook (heal on kill) | Bone Mantle (DEF); Shadow Plume (dodge); Crypt Shroud (undead resist); Raven's Cowl (vision +2); Flockward (crows absorb 1 hit) |
| Chompers | Gold Teeth (+gold on hit); Iron Jaw (armor break); Hungry Tongue (pull + bite); Gemstone Fangs (crit); Bottomless Bite (Devour gives +20% stats) | Reinforced Lid (block); Velvet Lining (+1 bag slot); Gilded Hull (+gold on hit taken); False Bottom (dodge); Treasure Vault (+loot rarity) |
| Sporeling | Spore Spit (poison); Root Lash (root); Mold Spike (decay DEF); Puffball Burst (AoE confuse); Lifebloom Tendril (heal player) | Bark Cap (DEF); Mycelium Mesh (split minis inherit armor); Rot Shell (poison attackers); Glowcap Veil (light + regen); Ancient Stump (HP) |

The builder writes the Tier I-V ladders for the other 88 items on the two worked examples' pattern.

## 10. Anvil rework ("upgrade" shop)

| Tab | Function | Currency |
|---|---|---|
| Upgrade | Weapon +1 to +5, rising cost, glow and name suffix | Gold |
| Enchant | 8 elements, on weapon or companion collar | Gold (75 base) |
| Fuse | 3 same rarity to 1 of next rarity (unchanged) | Free |
| Skill Swap | Change equipped owned skills for player and companions; fee rises per swap in a run | Gold |
| Revive | Revive knocked-down companions | Gold |

The Anvil sells no weapons: the Merchant sells, the Anvil upgrades.

**Enchants (3 existing + 5 new)**

| Enchant | On hit | Status |
|---|---|---|
| Ember | Burn | existing |
| Rime | Chill (slow) | existing |
| Venom | Poison | existing |
| Storm | Lightning arcs to 1 nearby enemy (+1 per upgrade level) | new: shock |
| Bloodletter | Bleed, worse while the target moves | new: bleed |
| Radiant | Small heal to player; double vs undead | new |
| Void | Curse: target takes +15% from all sources | reuses cursed |
| Gale | Knockback 1; wall slam stuns | reuses stun |

**Element reactions** (second element on an affected enemy): Ember + Rime = Shatter (burst, clears chill); Storm + Rime = Superconduct (stun); Venom + Ember = Toxic Flare (small AoE); Bloodletter + Void = Hemorrhage (bleed doubles). Companion collar enchants can trigger reactions with the player's hits.

## 11. Merchant Camp v2 ("buy" shop)

- Supplies: 5-6 rotating seeded slots - potions, bombs, teleport scroll, elixir of luck, foods, Treats (companion XP). Gold reroll.
- Armory shelf: class arsenal items (section 8).
- Beastmaster stall: companion weapons and armors (section 9, 2-3 per visit for your party), collars, Revive Token, Treats.
- Companion revive (also available here).
- Rare event, Wandering Black Market: cursed items with a big upside and a real cost (e.g. +50% ATK, no healing).

## 12. Data and save

- New `src/game/companionData.js` (data-driven like `skillData.js`): stats, growth, passive, skill, ultimate, tiers, food, barks.
- New `src/game/arsenalData.js` for the 30 class items.
- New `src/game/companionGearData.js` for the 90 companion weapons and armors.
- Companions run on the existing allies system with type `companion`; party persists across floors.
- Meta save: companion unlocks, tiers, bond, party slots, arsenal tiers, companion gear unlocks and tiers. Run save: companion level, HP, affection, knocked-down state, equipped weapon/armor/collar. Version bump + migration for both.

## 13. Build phases (if approach A)

1. Companion core + Spirit Wolf rebuilt + Ember Drake + Hub slots 1-2 + food/loyalty + Anvil revive tab + Warrior arsenal + Merchant Armory shelf + Wolf and Drake gear (5+5 each) at the Beastmaster.
2. Remaining 7 companions with their gear (two batches) + slots 3-5.
3. Remaining 5 class arsenals.
4. Anvil Upgrade/Enchant/Skill Swap + 5 new enchants + reactions.
5. Merchant v2 supplies, Beastmaster, Black Market.
6. Balance pass, How-to-Play guide, Codex entries, What's New.

## 14. Calls made by Claude (owner may override)

Unlock and tier prices; base stats and growth; SPD rule; loyalty thresholds; AI fires ultimates by default; 3+2 arsenal split and item names; 5 weapons + 5 armors per companion, gear names, themes and tier pattern; Anvil sells no weapons; enchant and reaction list. Soul economy decision is still open and all prices depend on it.

## 15. Left to the builder

Exact AI targeting rules, bark text, sprite/visual work for evolutions, the 29 remaining arsenal tier ladders, the 88 remaining companion gear ladders, numeric balance after playtests.
