// Phase 5: Merchant Camp v2 & Wandering Black Market. Dev server (default :5175).
import { chromium } from 'playwright-core';

const URL = process.argv[2] || 'http://localhost:5175/';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(URL);
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);

await run(() => {
    const g = window.game;
    g.settings.showHowToPlay = false;
    window.__setup = (party = ['wolf'], level = 4) => {
        g.meta.companions = { ...g.meta.companions, drake: { unlocked: true, tier: 1, bondXp: 0 } };
        g.meta.partySlots = Math.max(1, party.length); g.meta.party = party;
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = level; g.shopOffer = null; g.blackMarketOffer = null;
        g.player.gold = 5000;
        g.enemies = [];
    };
    window.__foe = (x, y, hp = 1000) => {
        const e = { x, y, visualX: x, visualY: y, name: 'Dummy', hp, maxHp: hp, atk: 1, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: hp, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 };
        g.enemies.push(e); return e;
    };
    // Open floor tiles around the player so placement-dependent checks are stable
    window.__clearAround = (r = 3) => {
        const p = g.player;
        for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) {
            if (y > 0 && x > 0 && y < g.mapHeight - 1 && x < g.mapWidth - 1) g.map[y][x] = 1;
        }
        g.destructibles = []; g.chests = []; g.shrines = [];
    };
});

// ================= Task 2: seeded supplies & reroll =================
let r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 4);
    g.runSeed = 4242;
    const a = g.getShopStock();
    g.shopOffer = null;
    const b = g.getShopStock();
    return { n: a.supplies.length, ids: a.supplies.map(s => s.id), same: JSON.stringify(a.supplies.map(s => s.id)) === JSON.stringify(b.supplies.map(s => s.id)), cost: a.rerollCost, collars: a.collars.length, keys: Object.keys(a) };
});
check('supplies: 6 slots incl. potions, deterministic per seed+floor', r.n === 6 && r.ids[0] === 'pot_hp' && r.ids[1] === 'pot_mp' && new Set(r.ids).size === 6 && r.same, JSON.stringify(r));
check('stock exposes collars, beastmasterSupplies, rerollCost 25', r.collars === 2 && r.keys.includes('beastmasterSupplies') && r.cost === 25, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 4);
    g.runSeed = 777; g.player.gold = 1000;
    const costs = [];
    const shelves = [JSON.stringify(g.getShopStock().supplies.map(s => s.id))];
    for (let i = 0; i < 7; i++) { costs.push(g.getShopStock().rerollCost); g.rerollShop(); shelves.push(JSON.stringify(g.getShopStock().supplies.map(s => s.id))); }
    const gold = g.player.gold;
    g.player.gold = 10; const poor = g.rerollShop();
    return { costs, gold, poor: poor.ok, changed: new Set(shelves).size, count: g.shopOffer.rerollCount };
});
check('reroll cost curve 25..150 capped', JSON.stringify(r.costs) === JSON.stringify([25, 50, 75, 100, 125, 150, 150]), JSON.stringify(r));
check('reroll deducts gold, refuses when poor, reshuffles shelves', r.gold === 1000 - 675 && r.poor === false && r.changed > 1 && r.count === 7, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 4);
    g.shopOffer = { level: 4, gear: [], arsenal: [] }; // legacy/manual offer missing new shelves
    const s = g.getShopStock();
    return { supplies: s.supplies.length, collars: s.collars.length };
});
check('legacy shopOffer without supplies/collars still fills shelves', r.supplies === 6 && r.collars === 2, JSON.stringify(r));

// ================= Task 2: consumables =================
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    window.__clearAround(4);
    g.shopOffer = { level: 3, rerollCount: 0, supplies: ['pot_hp', 'pot_mp', 'bomb', 'teleport_scroll', 'elixir_luck', 'treat'], gear: [], collars: [], arsenal: [] };
    const buy = g.buyShopItem('bomb');
    const p = g.player;
    const near = window.__foe(p.x + 2, p.y, 5000), far = window.__foe(p.x + 4, p.y, 5000);
    g.map[p.y + 1][p.x + 1] = 99; g.destructibles = [{ x: p.x + 1, y: p.y + 1, type: 'crate' }];
    const turn = p.turnNo || 0;
    const used = g.useConsumable('bomb');
    const again = g.useConsumable('bomb');
    return { buy: buy.ok, used, again, near: near.hp, far: far.hp, crates: g.destructibles.length, turnAdv: (p.turnNo || 0) > turn, left: p.consumables.bomb };
});
check('bomb: bought into pack, hits radius 2 only, breaks crate, takes a turn', r.buy && r.used && !r.again && r.near < 5000 && r.far === 5000 && r.crates === 0 && r.turnAdv && r.left === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    g.player.consumables.teleport_scroll = 1;
    const p = g.player; const from = { x: p.x, y: p.y };
    const ok = g.useConsumable('teleport_scroll');
    const w = g.companions()[0];
    return { ok, moved: p.x !== from.x || p.y !== from.y, floor: g.map[p.y][p.x] === 1, petNear: Math.max(Math.abs(w.x - p.x), Math.abs(w.y - p.y)) <= 3, left: p.consumables.teleport_scroll };
});
check('teleport scroll: blinks to floor tile, pulls companion, consumed', r.ok && r.moved && r.floor && r.petNear && r.left === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    const w = g.companions()[0];
    g.player.consumables.revive_token = 1;
    const none = g.useConsumable('revive_token');
    g.knockDownCompanion(w, 'test');
    const turn = g.player.turnNo || 0;
    const ok = g.useConsumable('revive_token');
    return { none, ok, down: w.down, hp: w.hp, half: Math.ceil(w.maxHp * 0.5), free: (g.player.turnNo || 0) === turn, left: g.player.consumables.revive_token };
});
check('revive token: refuses with no downed pet, revives at 50% as free action', r.none === false && r.ok && !r.down && r.hp === r.half && r.free && r.left === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    g.shopOffer = { level: 3, rerollCount: 0, supplies: ['pot_hp', 'pot_mp', 'bomb', 'teleport_scroll', 'elixir_luck', 'treat'], gear: [], collars: [], arsenal: [] };
    const base = g.getCritChance();
    g.buyShopItem('elixir_luck');
    const lucky = g.getCritChance(), turns = g.player.luckTurns;
    g.itemsOnGround = []; g.dropGoldAt(1, 1, 100); const luckGold = g.itemsOnGround[0].amount;
    g.player.luckTurns = 0; g.itemsOnGround = []; g.dropGoldAt(1, 1, 100); const plainGold = g.itemsOnGround[0].amount;
    g.player.luckTurns = 2; g.postTurnSystems(); g.postTurnSystems(); const ticked = g.player.luckTurns;
    let leg = 0; g.player.luckTurns = 999; for (let i = 0; i < 2000; i++) if (g.generateProceduralItem().rarity === 'legendary') leg++;
    return { base, lucky, turns, luckGold, plainGold, after: ticked, leg };
});
check('elixir of luck: +15 crit, 30 turns, +35% gold, ticks down', r.lucky === Math.min(60, r.base + 15) && r.turns === 30 && r.luckGold > r.plainGold && r.after === 0, JSON.stringify(r));
check('elixir of luck: better rarity (legendary ~9%)', r.leg > 100, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    const w = g.companions()[0];
    g.shopOffer = { level: 3, rerollCount: 0, supplies: ['pot_hp', 'pot_mp', 'bomb', 'teleport_scroll', 'elixir_luck', 'treat'], gear: [], collars: [], arsenal: [] };
    const lv = w.level, xp = w.xp || 0;
    const res = g.buyShopItem('treat');
    const aff = w.affection;
    const res2 = g.buyShopItem('beast_treat');
    return { ok: res.ok && res2.ok, grew: w.level > lv || (w.xp || 0) > xp, aff: w.affection - aff };
});
check('treats grant companion XP; beastmaster treat +10 affection', r.ok && r.grew && r.aff === 10, JSON.stringify(r));

// ================= Task 2: collars =================
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    const w = g.companions()[0];
    g.shopOffer = { level: 3, rerollCount: 0, supplies: ['pot_hp', 'pot_mp', 'bomb', 'teleport_scroll', 'elixir_luck', 'treat'], gear: [], collars: ['spiked_collar', 'heartbond_collar'], arsenal: [] };
    const atk0 = w.atk;
    g.enchantCompanionCollar && g.enchantCompanionCollar('wolf', 'fire');
    const enc = w.gear.collar && w.gear.collar.enchant;
    const res = g.buyShopItem('spiked_collar', 'wolf');
    const keptEnchant = w.gear.collar.enchant;
    const atk1 = w.atk;
    g.enchantCompanionCollar && g.enchantCompanionCollar('wolf', 'frost');
    const afterReEnchant = { id: w.gear.collar.id, enchant: w.gear.collar.enchant, atk: w.atk };
    // gauge bonus
    g.shopOffer.collars = ['heartbond_collar']; g.buyShopItem('heartbond_collar', 'wolf');
    w.level = Math.max(w.level, 10); w.gauge = 0; g.addGauge(w, 20);
    return { res: res.ok, enc, keptEnchant, atk0, atk1, afterReEnchant, gauge: w.gauge };
});
check('stat collar: +ATK, keeps existing Anvil enchant', r.res && r.atk1 > r.atk0 && r.keptEnchant === r.enc && !!r.enc, JSON.stringify(r));
check('anvil re-enchant keeps Beastmaster collar stats', r.afterReEnchant.id === 'spiked_collar' && r.afterReEnchant.enchant === 'frost' && r.afterReEnchant.atk === r.atk1, JSON.stringify(r));
check('heartbond collar: +25% gauge charge', r.gauge === 25, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    const w = g.companions()[0];
    g.shopOffer = { level: 3, rerollCount: 0, supplies: [], gear: [], collars: ['runed_storm_collar'], arsenal: [] };
    const res = g.buyShopItem('runed_storm_collar', 'wolf');
    return { ok: res.ok, enchant: w.gear.collar.enchant, proc: w.gear.collar.procBonus };
});
check('runed collar comes pre-enchanted with proc bonus', r.ok && r.enchant === 'storm' && r.proc === 0.1, JSON.stringify(r));

// ================= Persistence =================
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    g.player.consumables = { bomb: 2, teleport_scroll: 1, revive_token: 3 };
    g.player.luckTurns = 12; g.runSeed = 9001; g.cursedItems = ['blood_oath'];
    g.shopOffer = null; g.getShopOffer(); g.rerollShop();
    g.saveAutosave();
    const raw = JSON.parse(localStorage.getItem('archonDescent_autosave'));
    g.player.consumables = { bomb: 0, teleport_scroll: 0, revive_token: 0 }; g.player.luckTurns = 0; g.cursedItems = []; g.shopOffer = null; g.runSeed = 1;
    g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    return { cons: g.player.consumables, luck: g.player.luckTurns, seed: g.runSeed, cursed: g.cursedItems, rr: g.shopOffer && g.shopOffer.rerollCount, savedSeed: raw && raw.runSeed };
});
check('save/resume keeps consumables, luck, seed, reroll count, pacts', r.cons.bomb === 2 && r.cons.revive_token === 3 && r.luck === 12 && r.seed === 9001 && r.cursed.includes('blood_oath') && r.rr === 1, JSON.stringify(r));

// __TASK3__

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
