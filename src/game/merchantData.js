// ============================================================================
// --- MERCHANT CAMP V2 & WANDERING BLACK MARKET DATA (spec section 11) ---
// Seeded rotating supplies, Gold Reroll, Beastmaster collars/tokens/treats,
// and Wandering Black Market cursed bargains. Pure data & helpers.
// ============================================================================
import { companionXpToNext, COMPANION_LEVEL_CAP } from './companionData.js';

export const LUCK_DURATION = 30;
export const REROLL_BASE = 25;
export const REROLL_STEP = 25;
export const REROLL_CAP = 150;

export const STAPLE_SUPPLIES = [
    { id: 'pot_hp', name: 'Health Potion', desc: 'Restores 50 HP.', price: 20, icon: '🍎', kind: 'supply' },
    { id: 'pot_mp', name: 'Mana Potion', desc: 'Restores 50 MP.', price: 20, icon: '🧪', kind: 'supply' }
];

export const ROTATING_SUPPLIES = [
    { id: 'bomb', name: 'Alchemist Bomb', desc: 'Carry & throw (B): blasts enemies within 2 tiles and detonates barrels.', price: 35, icon: '💣', kind: 'supply', consumable: true },
    { id: 'teleport_scroll', name: 'Teleport Scroll', desc: 'Carry & read (T): blinks you and standing companions to a safe floor tile.', price: 40, icon: '📜', kind: 'supply', consumable: true },
    { id: 'elixir_luck', name: 'Elixir of Luck', desc: `Drink now: +15% Crit, +35% Gold & better loot rarity for ${LUCK_DURATION} turns.`, price: 45, icon: '🍀', kind: 'supply' },
    { id: 'treat', name: 'Star Treat', desc: 'Grants standing companions a burst of XP scaled to their level.', price: 30, icon: '🦴', kind: 'supply' },
    { id: 'spiced_jerky', name: 'Spiced Jerky', desc: 'Heals you 30% max HP and grants standing companions +20 affection.', price: 30, icon: '🍖', kind: 'supply' },
    { id: 'gear', name: 'Mystery Gear', desc: 'A random piece of equipment for your bag.', price: 100, icon: '💎', kind: 'supply' }
];

export const SUPPLY_MAP = Object.fromEntries([...STAPLE_SUPPLIES, ...ROTATING_SUPPLIES].map(s => [s.id, s]));

export const BEASTMASTER_SUPPLIES = [
    { id: 'revive_token', name: 'Revive Token', desc: 'Carry & use (R): revives a knocked-down companion on the spot at 50% HP.', price: 80, icon: '🕊️', kind: 'beast_supply', consumable: true },
    { id: 'beast_treat', name: 'Beastmaster Treat', desc: 'Grants standing companions heavy XP and +10 affection.', price: 35, icon: '🦴', kind: 'beast_supply' }
];

export const BEASTMASTER_SUPPLY_MAP = Object.fromEntries(BEASTMASTER_SUPPLIES.map(s => [s.id, s]));

export const COLLAR_ITEMS = [
    { id: 'spiked_collar', name: 'Spiked Collar', icon: '⛓️', price: 70, stats: { atk: 3, crit: 5 }, desc: '+3 ATK and +5% Crit for the wearer. Keeps any Anvil enchant.' },
    { id: 'warding_collar', name: 'Warding Collar', icon: '🛡️', price: 70, stats: { def: 3, hp: 20 }, desc: '+3 DEF and +20 Max HP for the wearer. Keeps any Anvil enchant.' },
    { id: 'quicksilver_collar', name: 'Quicksilver Collar', icon: '🪶', price: 75, stats: { spd: 15 }, desc: '+15 SPD for the wearer. Keeps any Anvil enchant.' },
    { id: 'heartbond_collar', name: 'Heartbond Collar', icon: '💛', price: 75, gaugePct: 25, desc: '+25% Bond Gauge charge for the wearer. Keeps any Anvil enchant.' },
    { id: 'runed_ember_collar', name: 'Runed Ember Collar', icon: '🔥', price: 85, enchant: 'fire', procBonus: 0.10, desc: 'Pre-enchanted with Ember (Burn) at 40% trigger chance.' },
    { id: 'runed_rime_collar', name: 'Runed Rime Collar', icon: '❄️', price: 85, enchant: 'frost', procBonus: 0.10, desc: 'Pre-enchanted with Rime (Chill) at 40% trigger chance.' },
    { id: 'runed_storm_collar', name: 'Runed Storm Collar', icon: '⚡', price: 95, enchant: 'storm', procBonus: 0.10, desc: 'Pre-enchanted with Storm (Lightning arc) at 40% trigger chance.' },
    { id: 'runed_void_collar', name: 'Runed Void Collar', icon: '🌑', price: 95, enchant: 'void', procBonus: 0.10, desc: 'Pre-enchanted with Void (Curse) at 40% trigger chance.' }
];

export const COLLAR_MAP = Object.fromEntries(COLLAR_ITEMS.map(c => [c.id, c]));

export const BLACK_MARKET_ITEMS = [
    {
        id: 'blood_oath',
        name: 'Blood Oath',
        icon: '🩸',
        price: 120,
        upside: '+50% ATK for the rest of the run.',
        curse: 'You cannot heal HP by any means.'
    },
    {
        id: 'shattered_crown',
        name: 'Crown of Glass',
        icon: '👑',
        price: 110,
        upside: '+25% Crit Chance (up to 85%) and critical hits deal 2.5× damage.',
        curse: '-35% Max HP.'
    },
    {
        id: 'abyssal_ledger',
        name: 'Abyssal Ledger',
        icon: '📖',
        price: 95,
        upside: '+100% Gold from all drops and +15% ATK.',
        curse: '+35% incoming damage taken.'
    },
    {
        id: 'void_hourglass',
        name: 'Void Hourglass',
        icon: '⏳',
        price: 115,
        upside: 'All skill cooldowns reduced by 2 turns (min 1) and +25% Max MP.',
        curse: 'Casting any skill drains 8% of your Max HP (leaves at least 1 HP).'
    },
    {
        id: 'alphas_bargain',
        name: "Alpha's Bargain",
        icon: '🐺',
        price: 110,
        upside: 'All companions gain +45% ATK and +25% Max HP.',
        curse: 'Your own ATK is reduced by 25%.'
    },
    {
        id: 'plague_censer',
        name: 'Plague Censer',
        icon: '☠️',
        price: 100,
        upside: 'Every weapon hit inflicts both Poison and Bleed.',
        curse: 'Take double damage from traps, lava, hazards and status DoTs.'
    }
];

export const BLACK_MARKET_MAP = Object.fromEntries(BLACK_MARKET_ITEMS.map(b => [b.id, b]));

export const BLACK_MARKET_BARKS = [
    'Power has teeth. Do not whine when they sink in.',
    'Everything on this cloth works. Everything on this cloth costs.',
    'The Merchant sells comfort. I sell leverage.',
    'Sign in gold, pay in blood. Fair enough?'
];

export function rerollCost(rerollCount = 0) {
    const n = Math.max(0, Math.floor(rerollCount || 0));
    return Math.min(REROLL_CAP, REROLL_BASE + REROLL_STEP * n);
}

export function treatXp(avgLevel = 1, ratio = 0.55) {
    const lv = Math.max(1, Math.min(COMPANION_LEVEL_CAP - 1, Math.round(avgLevel || 1)));
    return Math.max(40, Math.round(companionXpToNext(lv) * ratio));
}

function makeMulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function shopRng(runSeed = 1337, level = 1, rerollCount = 0, salt = 0) {
    let h = (Math.imul((runSeed | 0) || 1337, 2654435761) ^ Math.imul((level | 0) + 17, 2246822519)) >>> 0;
    h = (h ^ Math.imul((rerollCount | 0) + 1, 3266489917) ^ Math.imul((salt | 0) + 31, 668265263)) >>> 0;
    return makeMulberry32(h || 1);
}

export function pickSeeded(list, n, rng) {
    const pool = list.slice();
    const out = [];
    while (out.length < n && pool.length > 0) {
        const idx = Math.floor(rng() * pool.length);
        out.push(pool.splice(idx, 1)[0]);
    }
    return out;
}

export function pickSupplies(runSeed, level, rerollCount = 0, rotatingCount = 4) {
    const rng = shopRng(runSeed, level, rerollCount, 1);
    const chosen = pickSeeded(ROTATING_SUPPLIES.map(s => s.id), rotatingCount, rng);
    return [...STAPLE_SUPPLIES.map(s => s.id), ...chosen];
}

export function pickCollars(runSeed, level, rerollCount = 0, count = 2) {
    const rng = shopRng(runSeed, level, rerollCount, 2);
    return pickSeeded(COLLAR_ITEMS.map(c => c.id), count, rng);
}

export function pickBlackMarket(runSeed, level, ownedIds = [], count = 3) {
    const owned = new Set(ownedIds || []);
    const available = BLACK_MARKET_ITEMS.map(i => i.id).filter(id => !owned.has(id));
    if (available.length === 0) return [];
    const rng = shopRng(runSeed, level, 0, 99);
    return pickSeeded(available, count, rng);
}
