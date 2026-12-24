// ============================================================================
// --- HOW TO PLAY GUIDE DATA & PLATFORM DETECTION ---
// Engine-accurate reference for both PC (web) and Android (touch) players.
// ============================================================================
import { BIOME_INFO, BIOME_ORDER, ALL_CLASSES } from './data.js';
import { ALL_BIOMES, BIOMES, TIERS, TIER_FLOORS } from './biomes.js';
import { SKILL_DB, starterKit } from './skillData.js';

export function detectDefaultGuidePlatform({ isNative = false, touchControls = 'auto', coarsePointer = false } = {}) {
    if (isNative) return 'android';
    if (touchControls === 'on') return 'android';
    if (touchControls === 'off') return 'pc';
    return coarsePointer ? 'android' : 'pc';
}

export const GUIDE_TABS = [
    { id: 'controls', label: 'Controls & Skills' },
    { id: 'enemies', label: 'Enemies' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'win', label: 'How to Win' },
];

export const GUIDE_CONTROLS = {
    pc: [
        { action: 'Move / Bump to attack', keys: ['WASD', 'Arrows', 'Numpad'], note: 'Hold to keep walking' },
        { action: 'Move diagonally', keys: ['W+D', 'Numpad 7 9 1 3'], note: 'Press two cardinal keys together' },
        { action: 'Click to walk or act', keys: ['Left Click'], note: 'Click any visible tile to path there, or an adjacent tile to attack/open (Rangers shoot enemies in range instead)' },
        { action: 'Shoot (Ranger)', keys: ['Click Enemy', 'F'], note: 'Shoots a visible enemy up to 4 tiles away with a clear line; F picks the nearest' },
        { action: 'Wait one turn', keys: ['Space', '.'], note: 'Lets enemies step closer and ticks cooldowns' },
        { action: 'Class skills', keys: ['1', '4', '6', '5'], note: 'Key 6 unlocks at Lv 7, key 5 is your Lv 10 Ultimate' },
        { action: 'Health / Mana potion', keys: ['2 / Q', '3 / E'], note: 'Free action — does not end your turn' },
        { action: 'Carried supplies', keys: ['B', 'T', 'R'], note: 'Bomb and Teleport Scroll take a turn; Revive Token is a free action' },
        { action: 'Companion ultimate (manual)', keys: ['C', '7'], note: 'When "Let me call companion ultimates" is on in Settings' },
        { action: 'Switch active leader', keys: ['V', 'Click Party'], note: 'Swap direct control between your Hero and any standing companion; skill belt adapts automatically' },
        { action: 'Follow / Search mode', keys: ['G'], note: 'Toggle between Follow leader (even in dark floors) and Search dungeon with automatic danger camera alerts (Enter to switch, Esc to keep leading)' },
        { action: 'Inventory & stats', keys: ['I', 'Tab'], note: 'Also click the Backpack button (top-right)' },
        { action: 'Camera focus / pan', keys: ['Z', 'Drag'], note: 'Z toggles Focus (hero centered) and Unfocus; drag the dungeon to pan while unfocused' },
        { action: 'Zoom & collapse HUD', keys: ['+', '-', '0', 'Wheel'], note: 'Zoom in/out anytime, click % for full-floor view, or click HP/MP to collapse the health hub' },
        { action: 'Pause menu', keys: ['Esc', 'P'], note: 'Closes open menus or pauses the run' },
    ],
    android: [
        { action: 'Move / Bump to attack', keys: ['8-Way Pad'], note: 'Bottom-left pad; hold any arrow or diagonal to keep walking' },
        { action: 'Tap-to-walk or interact', keys: ['Tap Tile'], note: 'Tap a visible floor tile to auto-walk; tap an adjacent enemy, chest or shrine to act' },
        { action: 'Shoot (Ranger)', keys: ['Tap Enemy'], note: 'Tap a visible enemy up to 4 tiles away to shoot it' },
        { action: 'Wait one turn', keys: ['Hourglass'], note: 'Center button on the movement pad; baits enemies and ticks cooldowns' },
        { action: 'Class skills', keys: ['Top Belt Row'], note: 'Bottom-right skill buttons (slots 1, 4, 6 and Ultimate 5)' },
        { action: 'Health / Mana potion', keys: ['🍎 / 🧪'], note: 'Bottom-right potion buttons — free action, does not cost your turn' },
        { action: 'Carried supplies', keys: ['💣 📜 🕊️'], note: 'Strip above the belt appears once you carry a Bomb, Teleport Scroll or Revive Token' },
        { action: 'Companion ultimate (manual)', keys: ['Tap Ready Chip'], note: 'Tap a glowing companion row/chip when manual companion ultimates are enabled' },
        { action: 'Switch active leader', keys: ['Swap Button', 'Tap Party'], note: 'Tap the Switch button under zoom or tap a companion row/chip to pilot them directly and use their skills' },
        { action: 'Follow / Search mode', keys: ['Follow / Search'], note: 'Toggle Follow (party sticks to leader even on dark floors) vs Search (party explores, fights, and alerts you with a switch prompt)' },
        { action: 'Inventory & gear', keys: ['Backpack'], note: 'Top-right Backpack button opens equipped gear, bag, relics & talents' },
        { action: 'Camera focus & pan', keys: ['Focus Button', 'Drag'], note: 'Tap Focus next to zoom to unfocus, then drag with one finger to pan the dungeon' },
        { action: 'Zoom & collapse HUD', keys: ['Pinch', 'Tap HP/MP'], note: 'Pinch the dungeon to zoom; tap your HP/MP bars to collapse or expand the health hub' },
        { action: 'Pause & settings', keys: ['Pause'], note: 'Top-right Pause button pauses the run, opens settings, or returns to title' },
    ],
    gamepad: [
        { action: 'Move', keys: ['D-Pad / Left Stick'] },
        { action: 'Skills (1 / 4 / 6 / Ult)', keys: ['A', 'Y', 'LT', 'RB'] },
        { action: 'HP / MP Potion', keys: ['B', 'X'] },
        { action: 'Shoot nearest (Ranger)', keys: ['LB'] },
        { action: 'Pause', keys: ['Start'] },
    ],
};

// Basic attack line shown above each class's skills in How to Play (spec 5.13)
export const CLASS_BASIC_ATTACKS = {
    ranger: 'Longbow — range 4, full ATK; 70% when adjacent',
    default: 'Melee — bump an adjacent enemy for full ATK',
};

// The passive each class starts with (spec 5.13: the skills page shows the whole starting kit)
export const CLASS_STARTER_PASSIVE = Object.fromEntries(ALL_CLASSES.map(cls => {
    const id = starterKit(cls).passive;
    return [cls, { id, name: SKILL_DB[id].name, desc: SKILL_DB[id].desc }];
}));

export const GUIDE_HUB_NOTE = 'More skills and passives — and their tiers — are bought with souls in the Archon Hub.';

export const GUIDE_POTIONS = [
    { hotkey: '2 / Q', touchLabel: '🍎', icon: '🍎', name: 'Health Potion', desc: 'Restores 50 HP (+25 with Alchemist\'s Stone). Free action — enemies do not move.' },
    { hotkey: '3 / E', touchLabel: '🧪', icon: '🧪', name: 'Mana Potion', desc: 'Restores 50 MP (+25 with Alchemist\'s Stone). Free action — enemies do not move.' },
];

export const CLASS_SKILL_GUIDES = {
    warrior: [
        { slotIndex: 0, hotkey: '1', name: 'Shield Slam', mpCost: 0, cooldown: 5, desc: 'Strikes and stuns all orthogonally adjacent enemies for 2 turns.' },
        { slotIndex: 1, hotkey: '4', name: 'Battle Cry', mpCost: 0, cooldown: 10, desc: 'Bolsters ATK and DEF by 25% for 8 turns.' },
        { slotIndex: 2, hotkey: '5', name: "Titan's Wrath", mpCost: 0, cooldown: 20, unlockLevel: 10, desc: 'Crushes all foes within 2 tiles for 2× ATK, stuns for 2 turns, and triggers Battle Cry.' },
    ],
    mage: [
        { slotIndex: 0, hotkey: '1', name: 'Fireball', mpCost: 20, cooldown: 3, desc: 'Launches a bolt at the nearest visible foe (up to 7 tiles) for 2× ATK and a 3-turn Burn.' },
        { slotIndex: 1, hotkey: '4', name: 'Frost Nova', mpCost: 15, cooldown: 6, desc: 'Damages and chills all 8 surrounding tiles for 4 turns, slowing enemies.' },
        { slotIndex: 2, hotkey: '5', name: 'Meteor Storm', mpCost: 35, cooldown: 20, unlockLevel: 10, desc: 'Blasts the nearest visible foe and everyone within 2 tiles for 2.5× ATK and a 4-turn Burn.' },
    ],
    rogue: [
        { slotIndex: 0, hotkey: '1', name: 'Shadowstep', mpCost: 0, cooldown: 4, desc: 'Blinks up to 3 tiles to a clear visible floor tile and grabs loot there.' },
        { slotIndex: 1, hotkey: '4', name: 'Poison Blade', mpCost: 0, cooldown: 7, desc: 'Strikes an adjacent foe for 1.3× ATK and inflicts 5 turns of Poison.' },
        { slotIndex: 2, hotkey: '5', name: 'Death Mark', mpCost: 0, cooldown: 20, unlockLevel: 10, desc: 'Teleports beside the lowest-HP visible foe (up to 10 tiles) for a 3.3× ATK strike.' },
    ],
    paladin: [
        { slotIndex: 0, hotkey: '1', name: 'Holy Strike', mpCost: 0, cooldown: 4, desc: 'Smites an adjacent foe for 1.4× ATK and heals you for 30% of the damage dealt.' },
        { slotIndex: 1, hotkey: '4', name: 'Lay on Hands', mpCost: 20, cooldown: 9, desc: 'Restores 30% of max HP (45% with Sacred Vigor) and cleanses all status ailments.' },
        { slotIndex: 2, hotkey: '5', name: 'Divine Judgment', mpCost: 30, cooldown: 20, unlockLevel: 10, desc: 'Heals 50% Max HP, lifts curses, and smites all adjacent foes for 1.8× ATK.' },
    ],
    necromancer: [
        { slotIndex: 0, hotkey: '1', name: 'Raise Skeleton', mpCost: 25, cooldown: 6, desc: 'Summons a skeletal companion that fights beside you for 60 turns.' },
        { slotIndex: 1, hotkey: '4', name: 'Drain Life', mpCost: 20, cooldown: 4, desc: 'Ranged bolt (up to 7 tiles) dealing 1.5× ATK and healing you for 40% of damage dealt.' },
        { slotIndex: 2, hotkey: '5', name: 'Army of the Dead', mpCost: 40, cooldown: 20, unlockLevel: 10, desc: 'Raises up to 3 skeleton companions at once to overwhelm the room for 60 turns.' },
    ],
    ranger: [
        { slotIndex: 0, hotkey: '1', name: 'Piercing Shot', mpCost: 0, cooldown: 4, desc: 'Fires across your sightline, piercing every enemy in a line for 1.3× ATK.' },
        { slotIndex: 1, hotkey: '4', name: 'Snare Trap', mpCost: 0, cooldown: 6, desc: 'Plants a floor trap underfoot that deals 1.4× ATK and stuns the enemy that steps on it.' },
        { slotIndex: 2, hotkey: '5', name: 'Rain of Arrows', mpCost: 0, cooldown: 20, unlockLevel: 10, desc: 'Rains arrows on every visible enemy in range for 1.4× ATK.' },
    ],
};

export const GUIDE_ENEMIES = [
    {
        title: 'Turn-based combat & positioning',
        icon: '⚔️',
        points: [
            'Everything moves on your rhythm: take a step, bump into an enemy to attack, or Wait (Space / Hourglass) to let enemies walk into your reach. Rangers shoot from up to 4 tiles away instead.',
            'Sneak Attacks: striking an unaware enemy deals a guaranteed 3× damage hit (4.5× with Rogue\'s Shadow Step).',
            'Swap with companions by walking into them, and break crates or red barrels — barrels explode and hurt nearby foes too.',
        ],
    },
    {
        title: 'Dodge red telegraphs & hazards',
        icon: '⚠️',
        points: [
            'Glowing red floor tiles warn of a heavy boss or Void Archon blast landing next turn — step off them immediately.',
            'Watch the floor: rhythmic spikes, scorching lava, chilling webs, and Drowned Depths currents that push you downstream.',
            'Fire Elementals burst on death, damaging adjacent tiles — finish them at range or brace your HP.',
            'Hazards hurt your foes too: lure them through lava and spikes. Hover or long-press a tile to see what it does.',
        ],
    },
    {
        title: 'Enemy roles & Mimics',
        icon: '😈',
        points: [
            'Archers & Sirens kite away if you get close; corner them or hit them with ranged skills.',
            'Iron Guardians reduce damage taken by nearby allies — pull enemies away or take the Guardian down first.',
            'Void Summoners spawn minions and Hex Weavers drop traps; prioritize them early. Rare chests are Mimics that bite back when opened.',
        ],
    },
    {
        title: 'Elites, Champions & affixes',
        icon: '👑',
        points: [
            'Named Elites and Champions carry special affixes and drop stronger loot or Relics:',
            'Warded absorbs one hit on a rechargeable shield · Armored cuts damage by 40% · Vampiric heals on hit.',
            'Swift acts twice per turn · Frenzied speeds up after 6 turns · Volatile scars the floor with a hazard on death.',
        ],
    },
];

export const GUIDE_INVENTORY = [
    {
        title: 'Opening & managing your Bag',
        icon: '🎒',
        points: [
            'Open the Character & Inventory drawer anytime with I / Tab on PC or the Backpack icon (top-right) on Android.',
            'You have 4 Equipped slots (Weapon, Armor, Shield, Accessory) and a 12-slot Bag. Walk over dropped items to pick them up automatically.',
            'Tap or click any item to compare stats against your equipped gear, then Equip, Drop (on the floor), or Destroy to free space.',
        ],
    },
    {
        title: 'Weapons, Traits & Rarity',
        icon: '🗡️',
        points: [
            'Weapons raise ATK, Armor & Shields raise DEF, and Accessories boost stats plus vision radius.',
            'Rare+ weapons can roll Cleave (basic attacks splash to adjacent foes) or Ricochet (chance to chain to a nearby enemy).',
            'Named Legendary Uniques (like Voidfang lifesteal or Cinderheart burn) grant signature passives.',
        ],
    },
    {
        title: 'Arcane Anvil & Merchant Camps',
        icon: '⚒️',
        points: [
            'Merchant Camps always stock Health/Mana potions plus four rotating Supplies per floor (Bomb, Teleport Scroll, Elixir of Luck, Star Treat, Spiced Jerky, Mystery Gear). Reroll the shelves for gold (25g, rising by 25g to a 150g cap).',
            'Carry a Bomb (B, blasts foes within 2 tiles and sets off barrels), Teleport Scroll (T, blinks you and your party to a safe tile) or Revive Token (R, stands a downed companion back up at half HP). An Elixir of Luck grants +15% Crit, +35% Gold and better loot for 30 turns.',
            'The Beastmaster shelf also sells Collars (stat, Bond Gauge or pre-enchanted Runed collars that keep any Anvil enchant), Revive Tokens and Beastmaster Treats for companion XP and affection. Food, companion gear (Beastmaster) and class Arsenal gear (Armory) are still on sale.',
            'Rarely a Wandering Black Market (🎭) appears at a camp or deep floor. It sells cursed pacts that last the whole run: real power (+50% ATK, 2.5x crits, double gold, faster skills, stronger companions, poison-and-bleed hits) paired with a real cost (no healing, less max HP, more damage taken, HP drain on casting, weaker ATK, double hazard damage).',
            'Arcane Anvils offer five services: Upgrade weapons from +1 to +5 (+3 ATK each), Enchant your weapon or a companion collar with 8 elements (Ember, Rime, Venom, Storm, Bloodletter, Radiant, Void, Gale), Fuse 3 plain items of the same rarity for free, Skill Swap owned skills mid-run, and Revive downed companions.',
            'Combining elements triggers Element Reactions across your hits and companion collars: Ember + Rime = Shatter, Storm + Rime = Superconduct, Venom + Ember = Toxic Flare, and Bloodletter + Void = Hemorrhage.',
        ],
    },
    {
        title: 'Companions',
        icon: '🐺',
        points: [
            'The Spirit Wolf is free and joins your first run. Unlock up to nine companions and five party slots in the Hub Menagerie.',
            'Companions level alongside you up to Level 50: fast through Level 10 (Skill at Lv 3, Ultimate at Lv 6), then gaining boosted HP, ATK, DEF, CRIT, SPD, armor pierce, blind resist, and scaling gear bonuses through Level 50.',
            'Each companion has a personality: guardians stay at your side, skittish ones back off early, and greedy ones fetch nearby gold out of combat.',
            'Food feeds your whole party (favourites count double). Loyalty shows as Devoted, Content or Sulking; a sulking companion fights half-heartedly but never leaves you.',
            'A companion at 0 HP is knocked down, not lost. Revive it for gold at a Merchant Camp or the Anvil (capped at 400g). In Endless Mode, standing companions heal 25% between waves and downed companions auto-revive every 3rd wave cleared.',
            'Companions fill the Bond Gauge as they fight and unleash their ultimate automatically by default. Turn on "Let me call companion ultimates" in Settings to fire them yourself with C or 7.',
            'Finishing runs builds permanent Bond Hearts (1–5♥): 2♥ starts runs at 70 affection, 3♥ adds +10% Bond Gauge charge and memory barks, 4♥ starts Devoted (80) with -15% revive cost, and 5♥ Soulbound grants +5% stats plus custom companion nicknames in the Menagerie.',
            'The Beastmaster shelf sells companion gear (five weapons and five armors per companion). The Armory shelf sells class Arsenal gear across all six classes (five items per class, unlocked in the Hub Arsenal, with stats scaling past B04).',
        ],
    },
    {
        title: 'Relics, Talents & Shrines',
        icon: '✨',
        points: [
            'Leveling up fully restores HP & MP and lets you draft 1 of 3 Talents; Bosses, Champions, vaults and shrines drop passive Relics (some pair into synergies).',
            'Keys (🗝️) unlock sealed vault doors for guaranteed Rare+ chests. Cracked secret walls crumble when bumped.',
            'Shrines offer trades — Purify heals for gold, Forge swaps an Epic trait blade +20% damage, while Blood & Curse altars trade HP for power.',
        ],
    },
];

export const GUIDE_WIN = {
    summary: 'Fight your way down through 4 biomes to Depth B20 and defeat the Void Archon Prime — or keep descending as deep as your build can survive.',
    biomes: BIOME_ORDER.map(id => ({ id, ...BIOME_INFO[id] })),
    loops: [
        {
            title: 'Stairs, Guardians & Winning',
            icon: '🪜',
            points: [
                'Explore each floor to find the stairs down (marked on your top-right minimap).',
                'Every 5th depth (B05, B10, B15, B20) is a sealed Floor Guardian arena — slay the Guardian to unseal the stairs and claim a Legendary drop + Relic.',
                'Defeating Void Archon Prime at B20 completes the Descent epilogue; you can keep delving infinitely afterward.',
            ],
        },
        {
            title: 'Routes, Bounties & Permanent Hub Power',
            icon: '🏛️',
            points: [
                'Watch the top bar for optional floor Bounties (extra gold & XP) and pick between Vault, Shrine, Shortcut, or Elite Gauntlet routes when paths fork.',
                'Death is never wasted: every run awards Archon Souls based on depth, level, gold, and active Mutators.',
                'Spend Souls in the Archon Hub (from the Title screen) on Stat Upgrades, Skills, the Menagerie (9 companions, 5 party slots, 90 companion gear items), and Class Arsenals (30 items across all 6 classes).',
            ],
        },
    ],
};

// The "How to win" page. With the new biomes on: all 10, in tiers, and the deeper road to the Void.
const pad = n => `B${String(n).padStart(2, '0')}`;
const tierDepths = tier => (tier === TIERS.length - 1 ? `${pad(tier * TIER_FLOORS + 1)}+` : `${pad(tier * TIER_FLOORS + 1)}–${pad((tier + 1) * TIER_FLOORS)}`);

const GUIDE_WIN_NEW = {
    summary: 'Fight your way down through 6 biomes to Depth B30 and defeat the Void Archon Prime — or keep descending as deep as your build can survive.',
    biomes: ALL_BIOMES.map(id => ({ id, name: BIOMES[id].name, guardian: BIOMES[id].guardian, step: BIOMES[id].tier + 1, depths: tierDepths(BIOMES[id].tier) })),
    loops: GUIDE_WIN.loops.map((card, i) => (i > 0 ? card : {
        ...card,
        points: [
            card.points[0],
            'Every 5th depth is a sealed Floor Guardian arena — slay the Guardian to unseal the stairs and claim a Legendary drop + Relic.',
            'After a Guardian the road forks: pick one of two biomes for the next five floors. Every road ends in the Void.',
            'Defeating Void Archon Prime at B30 completes the Descent epilogue; you can keep delving infinitely afterward.',
        ],
    })),
};

export function guideWin(newBiomes = false) {
    return newBiomes ? GUIDE_WIN_NEW : GUIDE_WIN;
}
