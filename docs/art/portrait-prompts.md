# Bestiary portrait prompts: guardians and champions

The Bestiary shows a portrait where one exists and the creature's emoji where it does not. None of these 24 has a portrait yet.

**How to use:** paste the style block, then one line from the tables. Make one square image per creature, 1024x1024 or larger. Name the file after its key (for example `foe-rime_warden.png`). To show one in the game it needs an entry in `scripts/optimize-art.mjs` and in `FOE_ART` (`src/components/ui.jsx`). Attach `public/art/foe-lava_orc.webp` as a style reference if your tool accepts one.

## Style block

> Pixel-art character portrait for a dark dungeon crawler with a faint cyberpunk edge. One creature, full body, facing the viewer at a slight angle, centred, filling about 75% of a square frame. Crisp visible pixels, no smooth gradients. A thin glowing teal outline around the whole figure. Dark, moody background showing its home, out of focus and much darker than the figure. Strong light from the creature's own glowing parts. Must stay readable when shrunk to 96 pixels. No text, no border, no watermark, no other characters.

## Guardians

| Key | Prompt line |
|---|---|
| `foe-bone_colossus` | A towering giant built from hundreds of fused human skeletons, skulls set in its shoulders and chest, fists of packed bone. Pale bone, cold blue light in the ribcage. Background: a stone catacomb stair. |
| `foe-bone_bishop` | A tall skeleton in a torn bishop's mitre and rotten ivory vestments, one hand raised in blessing, the other holding an open black book. Small bone piles stirring at its feet. Background: a candlelit crypt. |
| `foe-molten_behemoth` | A four-legged beast of cracked black rock with magma running through every seam and a furnace for a mouth. Orange and red. Background: a forge hall with rivers of lava. |
| `foe-anvil_king` | A broad smith-king in black iron plate with a crown of nails, lifting a huge hammer over a glowing crucible, an anvil fused to his forearm. Background: two lanes of lava with cool dark stone between them. |
| `foe-rime_warden` | A heavy armoured sentinel of clear blue ice, head lowered to charge, a tower shield frozen to one arm, mist rolling off it. Background: a frozen vault with a polished ice floor. |
| `foe-tidemother` | A vast octopus-like mother of the deep with a pale calm face, many arms, barnacles and drowned jewellery. Deep teal. Background: a flooded hall. |
| `foe-leviathan` | A scarred whale-like monster bursting up through shallow water, mouth open, glowing blue markings down its throat, water pouring off it. Background: ripples and broken pillars. |
| `foe-mother_mycelia` | A matronly giant grown from fungus, a wide glowing mushroom cap for a head, skirts of roots, small round caps budding around her. Lime green and violet. Background: a wet cave. |
| `foe-fallen_saint` | A cracked marble saint with a broken halo and bandaged eyes, arms spread, four beams of golden light turning out from its chest. Background: a ruined cathedral. |
| `foe-prism_tyrant` | A cruel floating king of violet crystal with a faceted mirror for a face and shards orbiting it, a thin beam of light bouncing between them. Background: a cave of tall crystals. |
| `foe-storm_herald` | A robed giant with a brass horn for a mouth and arms wrapped in copper wire, lightning running from its fingertips to runes on the floor. Yellow and slate blue. Background: an iron spire in a storm. |
| `foe-the_maw` | A huge round mouth in a wall of living flesh, rings of teeth, small eyes around the rim, tendrils reaching forward. Raw pink and dark red. Background: a pit of flesh. |
| `foe-void_archon_prime` | A crowned dragon-like warden made of black glass and purple starlight, wings of torn night. Background: starless dark with floating stone. |
| `foe-hollow_king` | An empty suit of royal armour with no body inside, a crown hovering over nothing, faint violet copies of a sword, a flame and a skull drifting around its hands. Background: an empty throne in the dark. |

## Champions

| Key | Prompt line |
|---|---|
| `foe-captain_osric` | A dead expedition captain in a dented helmet and tattered officer's coat, driving a spear into the floor as stone spikes rise in a cross. Background: catacombs. |
| `foe-gorrund` | A squat ogre foreman in a leather apron, burned and grinning, swinging a long ladle of molten slag. Background: a crucible. |
| `foe-hrima` | A great white stag-woman with frosted antlers, mid-turn after a charge, a trail of ice behind her. Background: a frozen hall. |
| `foe-old_undertow` | An ancient, moss-covered squid resting in shallow water, one long arm uncoiling toward the viewer. Background: a sunken corridor. |
| `foe-bramblewife` | A patient old woman woven from thorns and dead roses, hands folded, roots curling up in a ring. Background: a fungal grove. |
| `foe-sister_vesper` | A veiled nun with wax running down her sleeves, lifting one candle that throws eight thin rays of light. Background: a roofless chapel. |
| `foe-shattered_twin` | A slim humanoid of broken mirror with half its face missing, a second reflection standing just behind it. Background: violet crystals. |
| `foe-thunderjaw` | A massive crocodile with copper rods along its back, jaws open, lightning gathering in its throat. Background: wet iron floor. |
| `foe-glutton_prince` | A bloated boar prince in a stained ruff and tiny crown, mouth stretched impossibly wide. Background: a table of flesh. |
| `foe-herald_nothing` | A thin hooded messenger with a perfect black hole where its chest should be, one finger drawing a glowing circle in the air. Background: starless dark. |
