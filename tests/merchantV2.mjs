// Phase 5: Merchant Camp v2 & Wandering Black Market. Dev server (default :5175).
import { launchBrowser } from './browser.mjs';

const URL = process.argv[2] || 'http://localhost:5175/';
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(URL);
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg).catch(e => ({ __err: e.message.split('\n')[0] }));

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

// ================= Task 3: Wandering Black Market =================
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 4);
    const out = {};
    // Camp floor: ~25% of seeds, Dungeon depth>=3: ~12%, boss floor never
    let camp = 0, deep = 0, boss = 0, shallow = 0;
    for (let s = 1; s <= 400; s++) {
        g.runSeed = s;
        g.shrines = []; g.level = 8; g.maybeSpawnBlackMarket({ isCamp: true }); if (g.shrines.some(x => x.type === 'black_market')) camp++;
        g.shrines = []; g.level = 7; g.maybeSpawnBlackMarket({ isCamp: false }); if (g.shrines.some(x => x.type === 'black_market')) deep++;
        g.shrines = []; g.level = 2; g.maybeSpawnBlackMarket({ isCamp: false }); if (g.shrines.some(x => x.type === 'black_market')) shallow++;
        g.shrines = []; g.level = 10; g.maybeSpawnBlackMarket({ isCamp: false, isBossFloor: true }); if (g.shrines.some(x => x.type === 'black_market')) boss++;
    }
    g.runSeed = 1; g.shrines = []; g.level = 8;
    let found = null;
    for (let s = 1; s < 400 && !found; s++) { g.runSeed = s; g.shrines = []; g.maybeSpawnBlackMarket({ isCamp: true }); found = g.shrines.find(x => x.type === 'black_market'); }
    out.tile = found && g.map[found.y][found.x];
    out.notOnPlayer = found && !(found.x === g.player.x && found.y === g.player.y);
    g.endlessMode = true; g.shrines = []; let endless = 0;
    for (let s = 1; s <= 100; s++) { g.runSeed = s; g.shrines = []; g.maybeSpawnBlackMarket({ isCamp: true }); if (g.shrines.length) endless++; }
    g.endlessMode = false;
    return { camp, deep, boss, shallow, endless, ...out, icon: found && found.icon };
});
check('black market spawn rates: camp ~25%, deep ~12%, none shallow/boss/endless', r.camp > 60 && r.camp < 140 && r.deep > 20 && r.deep < 80 && r.boss === 0 && r.shallow === 0 && r.endless === 0, JSON.stringify(r));
check('black market sits on a floor tile, not on the player', r.tile === 1 && r.notOnPlayer && r.icon === '🎭', JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    g.runSeed = 55; g.player.gold = 2000;
    const stock = g.getBlackMarketStock();
    const first = stock[0];
    const res = g.buyBlackMarketItem(first.id);
    const again = g.buyBlackMarketItem(first.id);
    g.blackMarketOffer = null; const next = g.getBlackMarketStock().map(s => s.id);
    // opening through a shrine bump
    g.shrines = [{ x: g.player.x + 1, y: g.player.y, type: 'black_market', icon: '🎭' }];
    g.map[g.player.y][g.player.x + 1] = 1;
    g.blackMarketOpened = false;
    const origOpen = g.ui.openModal; let opened = null; g.ui.openModal = (name, d) => { opened = name; };
    g.executeTurn(1, 0);
    g.ui.openModal = origOpen;
    return { n: stock.length, distinct: new Set(stock.map(s => s.id)).size, res: res.ok, again: again.ok, excludes: !next.includes(first.id), opened, gold: g.player.gold };
});
check('black market offers 3 distinct bargains, buy once, excluded after', r.n === 3 && r.distinct === 3 && r.res && !r.again && r.excludes, JSON.stringify(r));
check('bumping the black market shrine opens its modal', r.opened === 'blackMarket', JSON.stringify(r));


// 1. Blood Oath
r = await run(async () => {
    const g = window.game; window.__setup(['wolf'], 7);
    window.__clearAround(3);
    const atk0 = g.getPlayerAttack();
    g.blackMarketOffer = { level: g.level, items: ['blood_oath'] }; g.buyBlackMarketItem('blood_oath');
    const atk1 = g.getPlayerAttack();
    const p = g.player; const hurt = () => { p.hp = Math.floor(p.maxHp / 2); return p.hp; };
    const res = {};
    let h = hurt(); p.potions.hp = 2; g.usePotion('hp'); res.potion = p.hp === h; res.potionKept = p.potions.hp === 2;
    h = hurt(); res.healPlayer = g.healPlayer(30) === 0 && p.hp === h;
    h = hurt(); p.xp = p.xpNeeded; g.checkLevelUp(); res.levelUp = p.hp <= h;
    h = hurt(); g.talents.push('vampiric'); const foe = window.__foe(p.x + 1, p.y, 5000); g.combatRound(g.enemies.indexOf(foe)); res.lifesteal = p.hp <= h;
    h = hurt(); g.auraTick && (g.hasPassive = () => true, g.passiveT5 = () => true, g.auraTick()); delete g.hasPassive; delete g.passiveT5; res.aura = p.hp <= h;
    h = hurt(); g.tickSanctuary({ x: p.x, y: p.y, r: 2, healPct: 10 }); res.sanctuary = p.hp <= h;
    h = hurt(); const w = g.companions()[0]; g.companionMendingDust(w); res.mending = p.hp <= h;
    h = hurt(); g.shrines = [{ x: p.x, y: p.y - 1, type: 'purify', icon: '✨' }]; g.map[p.y - 1][p.x] = 1; p.mp = 1;
    g.executeTurn(0, -1); res.purify = p.hp <= h && p.mp === p.maxMp;
    return { atk0, atk1, ...res };
});
check('blood oath: +50% ATK', r.atk1 >= Math.round(r.atk0 * 1.5) - 1, JSON.stringify(r));
check('blood oath: blocks potion (not consumed), healPlayer, level-up, lifesteal, aura', r.potion && r.potionKept && r.healPlayer && r.levelUp && r.lifesteal && r.aura, JSON.stringify(r));
check('blood oath: blocks sanctuary, mending dust, purify HP (MP still restored)', r.sanctuary && r.mending && r.purify, JSON.stringify(r));

// 2. Crown of Glass
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    window.__clearAround(3);
    const hp0 = g.player.maxHp, crit0 = g.getCritChance();
    g.blackMarketOffer = { level: g.level, items: ['shattered_crown'] }; g.buyBlackMarketItem('shattered_crown');
    const hp1 = g.player.maxHp, crit1 = g.getCritChance();
    g.player.luckTurns = 50; g.talents.push('piercing_focus'); g.player.lvl = 50; const critCap = g.getCritChance(); g.player.luckTurns = 0;
    const foe = window.__foe(g.player.x + 1, g.player.y, 100000);
    const atk = g.getPlayerAttack();
    const rnd = Math.random; Math.random = () => 0; // force crit, max spread low end
    (g.combatRound(g.enemies.indexOf(foe)));
    Math.random = rnd;
    return { hp0, hp1, crit0, crit1, critCap, dealt: 100000 - foe.hp, atk };
});
check('crown of glass: -35% max HP, +25 crit, cap 85', r.hp1 === Math.round(r.hp0 * 0.65) || Math.abs(r.hp1 - r.hp0 * 0.65) <= 1, JSON.stringify(r));
check('crown of glass: crit chance', r.crit1 === Math.min(85, r.crit0 + 25) && r.critCap === 85, JSON.stringify(r));
check('crown of glass: crits deal ~2.5x', r.dealt >= r.atk * 2.2, JSON.stringify(r));

// 3. Abyssal Ledger
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    g.itemsOnGround = []; g.dropGoldAt(1, 1, 100); const gold0 = g.itemsOnGround[0].amount;
    const atk0 = g.getPlayerAttack();
    const p = g.player; p.hp = p.maxHp; const d0 = g.damagePlayer(100); p.hp = p.maxHp;
    g.blackMarketOffer = { level: g.level, items: ['abyssal_ledger'] }; g.buyBlackMarketItem('abyssal_ledger');
    g.itemsOnGround = []; g.dropGoldAt(1, 1, 100); const gold1 = g.itemsOnGround[0].amount;
    const d1 = g.damagePlayer(100);
    return { gold0, gold1, atk0, atk1: g.getPlayerAttack(), d0, d1 };
});
check('abyssal ledger: x2 gold, +15% ATK, +35% damage taken', r.gold1 >= r.gold0 * 2 - 1 && r.atk1 > r.atk0 && Math.abs(r.d1 - r.d0 * 1.35) <= 2, JSON.stringify(r));

// 4. Void Hourglass
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    window.__clearAround(3);
    g.refreshSkillCooldowns(); const p = g.player;
    const cd0 = p.maxSkillCooldown, mp0 = p.maxMp;
    g.blackMarketOffer = { level: g.level, items: ['void_hourglass'] }; g.buyBlackMarketItem('void_hourglass');
    const cd1 = p.maxSkillCooldown, mp1 = p.maxMp;
    window.__foe(p.x + 1, p.y, 5000);
    p.mp = p.maxMp; p.skillCooldown = 0; p.hp = p.maxHp;
    const fired = g.useSkill();
    const drained = p.maxHp - p.hp;
    p.hp = 2; p.mp = p.maxMp; p.skillCooldown = 0; const fired2 = g.useSkill();
    return { cd0, cd1, mp0, mp1, fired, drained, expect: Math.ceil(p.maxHp * 0.08), fired2, hpLow: p.hp };
});
check('void hourglass: -2 cooldowns (min 1), +25% max MP', r.cd1 === Math.max(1, r.cd0 - 2) && r.mp1 >= Math.round(r.mp0 * 1.25) - 1, JSON.stringify(r));
check('void hourglass: casting drains 8% max HP, never below 1', r.fired && r.drained >= r.expect && (!r.fired2 || r.hpLow >= 1), JSON.stringify(r));

// 5. Alpha's Bargain
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    const w = g.companions()[0]; const watk = w.atk, whp = w.maxHp, patk = g.getPlayerAttack();
    g.blackMarketOffer = { level: g.level, items: ['alphas_bargain'] }; g.buyBlackMarketItem('alphas_bargain');
    return { watk, whp, patk, watk1: w.atk, whp1: w.maxHp, patk1: g.getPlayerAttack() };
});
check("alpha's bargain: companions +45% ATK/+25% HP, player -25% ATK", Math.abs(r.watk1 - r.watk * 1.45) <= 1 && Math.abs(r.whp1 - r.whp * 1.25) <= 1 && Math.abs(r.patk1 - r.patk * 0.75) <= 1, JSON.stringify(r));

// 6. Plague Censer
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    window.__clearAround(3);
    const h0 = g.hazardDamage(10);
    const p = g.player; p.hp = p.maxHp; const dot0 = g.damagePlayer(10, { dot: true }); p.hp = p.maxHp;
    g.blackMarketOffer = { level: g.level, items: ['plague_censer'] }; g.buyBlackMarketItem('plague_censer');
    const h1 = g.hazardDamage(10);
    const dot1 = g.damagePlayer(10, { dot: true }); p.hp = p.maxHp;
    const foe = window.__foe(p.x + 1, p.y, 100000);
    (g.combatRound(g.enemies.indexOf(foe)));
    const st = foe.statuses.map(s => s.type);
    return { h0, h1, dot0, dot1, poison: st.includes('poison'), bleed: st.includes('bleed') };
});
check('plague censer: hits inflict poison + bleed', r.poison && r.bleed, JSON.stringify(r));
check('plague censer: double hazard and DoT damage', r.h1 === r.h0 * 2 && r.dot1 >= r.dot0 * 2 - 1, JSON.stringify(r));

// HUD fields
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    let hud = null; const orig = g.ui.hud; g.ui.hud = h => { hud = h; orig.call(g.ui, h); };
    g.cursedItems = ['blood_oath']; g.player.luckTurns = 9; g.player.consumables.bomb = 2;
    g.emitHud(); g.ui.hud = orig;
    return { cons: hud && hud.consumables, luck: hud && hud.luck, cursed: hud && hud.cursedItems, noHealing: hud && hud.noHealing };
});
check('emitHud exposes consumables, luck, cursed pacts, noHealing', r.cons && r.cons.bomb === 2 && r.luck === 9 && Array.isArray(r.cursed) && r.cursed.length === 1 && r.noHealing === true, JSON.stringify(r));

// ================= Final review fixes =================
await run(() => {
    const g = window.game;
    // Two 7x7 rooms joined by a 1-wide corridor, plus a sealed 3x3 vault behind a locked door (6)
    window.__corridorMap = () => {
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) g.map[y][x] = 0;
        const room = (x0, y0) => { for (let y = y0; y < y0 + 7; y++) for (let x = x0; x < x0 + 7; x++) g.map[y][x] = 1; };
        room(2, 2); room(20, 2);
        for (let x = 9; x < 20; x++) g.map[5][x] = 1; // corridor
        for (let y = 12; y <= 14; y++) for (let x = 4; x <= 6; x++) g.map[y][x] = 1; // vault
        g.map[11][5] = 6; g.map[10][5] = 0;
        g.player.x = 3; g.player.y = 3; g.player.visualX = 3; g.player.visualY = 3;
        g.stairs = { x: 25, y: 5 }; g.map[5][25] = 3;
        g.shrines = []; g.chests = []; g.enemies = []; g.destructibles = []; g.itemsOnGround = []; g.allies = g.allies.filter(a => a.type === 'companion');
    };
    window.__reachStairs = (block) => {
        const seen = new Set([`${g.player.x},${g.player.y}`]); const q = [[g.player.x, g.player.y]];
        while (q.length) {
            const [x, y] = q.shift();
            if (x === g.stairs.x && y === g.stairs.y) return true;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
                if (seen.has(k) || !g.map[ny] || [0, 4, 6, 9, 10].includes(g.map[ny][nx]) || (block && block.x === nx && block.y === ny)) continue;
                seen.add(k); q.push([nx, ny]);
            }
        }
        return false;
    };
});
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    let spawned = 0, blocking = 0, inVault = 0;
    for (let s = 1; s <= 300; s++) {
        window.__corridorMap(); g.runSeed = s;
        g.maybeSpawnBlackMarket({ isCamp: false });
        const bm = g.shrines.find(x => x.type === 'black_market');
        if (!bm) continue;
        spawned++;
        if (!window.__reachStairs(bm)) blocking++;
        if (bm.y >= 12) inVault++;
    }
    return { spawned, blocking, inVault };
});
check('review #1: black market never blocks the path to the stairs or sits in a vault', r.spawned > 10 && r.blocking === 0 && r.inVault === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    let vault = 0, onAlly = 0;
    for (let i = 0; i < 200; i++) {
        window.__corridorMap();
        g.allies.push({ type: 'summon', x: 22, y: 3, name: 'Skel' });
        g.player.consumables.teleport_scroll = 1;
        g.useConsumable('teleport_scroll');
        if (g.player.y >= 12) vault++;
        if (g.player.x === 22 && g.player.y === 3) onAlly++;
        g.allies = g.allies.filter(a => a.type === 'companion');
    }
    return { vault, onAlly };
});
check('review #2: teleport scroll never lands in a sealed vault or on an ally', r.vault === 0 && r.onAlly === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    const w = g.companions()[0]; g.knockDownCompanion(w, 'test');
    g.player.consumables = { bomb: 3, teleport_scroll: 0, revive_token: 1 };
    const fire = (code, extra) => document.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.slice(3).toLowerCase(), bubbles: true, ...extra }));
    fire('KeyR', { ctrlKey: true });
    const afterCtrl = g.player.consumables.revive_token;
    fire('KeyB', { repeat: true });
    const afterRepeat = g.player.consumables.bomb;
    fire('KeyB', {});
    return { afterCtrl, afterRepeat, afterPress: g.player.consumables.bomb };
});
check('review #3/#4: Ctrl+R and key auto-repeat do not use consumables; plain B does', r.afterCtrl === 1 && r.afterRepeat === 3 && r.afterPress === 2, JSON.stringify(r));

// ================= Task 4: UI =================
const openPlay = async (pg) => {
    await pg.evaluate(() => {
        const g = window.game; window.__setup(['wolf', 'drake'], 4);
        g.runSeed = 31; g.player.gold = 5000;
        g.meta.companionGear = { frostfang_bite: 2 };
        g.ui.navigate && g.ui.navigate('play');
        g.emitHud();
    });
    await pg.waitForTimeout(300);
};
await openPlay(page);
r = await run(() => { window.game.openShop(); return true; });
await page.waitForTimeout(300);
r = await run(() => ({
    heads: [...document.querySelectorAll('.shop-sec__title')].map(h => h.textContent.trim()),
    reroll: document.querySelector('[data-shop-reroll]') && document.querySelector('[data-shop-reroll]').textContent,
    supplies: [...document.querySelectorAll('.stock__item')].length,
    collarTargets: document.querySelectorAll('[data-collar-target]').length,
    revToken: !!document.querySelector('[data-stock="revive_token"]'),
}));
check('shop v2: sectioned headings, reroll button, collar targets, revive token', ['Supplies', 'Food', 'Companion gear', 'Armory'].every(t => r.heads.includes(t)) && /25g/.test(r.reroll || '') && r.collarTargets === 2 && r.revToken && r.supplies >= 10, JSON.stringify(r));
const shelf = () => run(() => document.querySelector('[data-shop-section="supplies"] .stock').textContent);
const before = await shelf();
await page.click('[data-shop-reroll]');
await page.waitForTimeout(200);
r = await run(() => ({ reroll: document.querySelector('[data-shop-reroll]').textContent, status: (document.querySelector('[role="status"]') || {}).textContent }));
const after = await shelf();
check('reroll button charges and restocks via UI', /50g/.test(r.reroll) && /restock/i.test(r.status || '') && before !== after, JSON.stringify({ ...r, same: before === after }));
r = await run(() => {
    const g = window.game;
    const btn = document.querySelector('[data-stock="bomb"], [data-stock="teleport_scroll"]');
    if (!btn) { g.shopOffer.supplies = ['pot_hp', 'pot_mp', 'bomb', 'teleport_scroll', 'treat', 'gear']; }
    return true;
});
await page.evaluate(() => { window.game.ui.closeAllModals(); window.game.openShop(); });
await page.waitForTimeout(200);
await page.click('[data-stock="revive_token"]');
await page.waitForTimeout(200);
r = await run(() => ({ owned: (document.querySelector('[data-stock="revive_token"] .stock__owned') || {}).textContent, cons: window.game.player.consumables.revive_token }));
check('buying a Revive Token in the shop stows it (shown as carried)', r.cons === 1 && /×1/.test(r.owned || ''), JSON.stringify(r));
await page.evaluate(() => window.game.ui.closeAllModals());

await page.evaluate(() => { const g = window.game; g.blackMarketOffer = null; g.cursedItems = []; g.openBlackMarket(); });
await page.waitForTimeout(250);
r = await run(() => ({ pacts: document.querySelectorAll('[data-pact]').length, crimson: !!document.querySelector('.modal--crimson'), upside: document.querySelectorAll('.pact__upside').length, curse: document.querySelectorAll('.pact__curse').length }));
check('black market modal: 3 pacts with upside and curse blocks', r.pacts === 3 && r.crimson && r.upside === 3 && r.curse === 3, JSON.stringify(r));
const firstPact = await run(() => document.querySelector('[data-pact-buy]').getAttribute('data-pact-buy'));
await page.click(`[data-pact-buy="${firstPact}"]`);
await page.waitForTimeout(200);
r = await run((id) => ({ label: document.querySelector(`[data-pact-buy="${id}"]`).textContent, disabled: document.querySelector(`[data-pact-buy="${id}"]`).disabled, owned: window.game.cursedItems.includes(id) }), firstPact);
check('sealing a pact shows Claimed and records it', r.owned && r.disabled && /Claimed/.test(r.label), JSON.stringify(r));
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
r = await run(() => window.game.ui.isBlocking ? document.querySelectorAll('.modal').length : -1);
check('Escape closes the black market', r === 0, String(r));

// HUD pack strip & chips
r = await run(() => { const g = window.game; g.player.consumables = { bomb: 0, teleport_scroll: 0, revive_token: 0 }; g.emitHud(); return !!document.querySelector('.pack-strip'); });
await page.waitForTimeout(100);
r = await run(() => !!document.querySelector('.pack-strip'));
check('pack strip hidden with no carried supplies', r === false, String(r));
await page.evaluate(() => { const g = window.game; g.player.consumables = { bomb: 2, teleport_scroll: 1, revive_token: 0 }; g.player.luckTurns = 5; g.cursedItems = ['blood_oath']; g.emitHud(); });
await page.waitForTimeout(150);
r = await run(() => ({ slots: document.querySelectorAll('[data-pack]').length, luck: !!document.querySelector('[data-chip="luck"]'), noHeal: !!document.querySelector('[data-chip="no-healing"]') }));
check('pack strip shows carried supplies; luck & no-healing chips', r.slots === 2 && r.luck && r.noHeal, JSON.stringify(r));
r = await run(() => { const g = window.game; window.__clearAround(4); g.enemies = []; window.__foe(g.player.x + 1, g.player.y, 5000); return g.player.consumables.bomb; });
await page.click('[data-pack="bomb"]');
await page.waitForTimeout(150);
r = await run(() => ({ bomb: window.game.player.consumables.bomb, foe: window.game.enemies[0] && window.game.enemies[0].hp }));
check('tapping the bomb slot throws a bomb', r.bomb === 1 && r.foe < 5000, JSON.stringify(r));
await page.keyboard.press('KeyT');
await page.waitForTimeout(100);
r = await run(() => window.game.player.consumables.teleport_scroll);
check('T key reads the teleport scroll', r === 0, String(r));

// Mobile & landscape geometry
for (const [w, h] of [[360, 740], [800, 360]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => errors.push(`${w}x${h} pageerror: ` + e.message));
    await pg.goto(URL);
    await pg.waitForFunction(() => !!window.game, null, { timeout: 30000 });
    await pg.evaluate(() => {
        const g = window.game; g.settings.showHowToPlay = false;
        g.meta.partySlots = 2; g.meta.party = ['wolf', 'drake'];
        g.meta.companions = { ...g.meta.companions, drake: { unlocked: true, tier: 1, bondXp: 0 } };
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 4; g.player.gold = 5000; g.runSeed = 31; g.shopOffer = null;
        g.player.consumables = { bomb: 1, teleport_scroll: 1, revive_token: 1 }; g.player.luckTurns = 3; g.cursedItems = ['blood_oath'];
        g.emitHud();
    });
    await pg.waitForTimeout(500);
    const geo = await pg.evaluate(() => {
        const rect = el => el && el.getBoundingClientRect();
        const strip = rect(document.querySelector('.pack-strip')), belt = rect(document.querySelector('.belt'));
        const overlap = (a, b) => a && b && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
        const others = ['.vitals', '.touchpad, .dpad, [aria-label*="Movement"]'].map(s => rect(document.querySelector(s))).filter(Boolean);
        const slots = [...document.querySelectorAll('[data-pack]')].map(b => rect(b));
        return {
            strip: !!strip, inView: strip && strip.left >= 0 && strip.right <= innerWidth && strip.top >= 0 && strip.bottom <= innerHeight,
            beltOverlap: overlap(strip, belt), otherOverlap: others.some(o => overlap(strip, o)),
            tap: slots.every(s => s.width >= 44 && s.height >= 44), overflow: document.documentElement.scrollWidth > innerWidth,
        };
    });
    check(`${w}x${h}: pack strip in view, no overlap, 44px taps, no overflow`, geo.strip && geo.inView && !geo.beltOverlap && !geo.otherOverlap && geo.tap && !geo.overflow, JSON.stringify(geo));
    await pg.screenshot({ path: `.superpowers/sdd/2026-12-06-phase5-merchant-v2/hud_${w}x${h}.png` });
    for (const [name, open] of [['shop', 'openShop'], ['blackMarket', 'openBlackMarket']]) {
        await pg.evaluate((o) => { window.game.ui.closeAllModals(); window.game[o](); }, open);
        await pg.waitForTimeout(350);
        const m = await pg.evaluate(() => {
            const modal = document.querySelector('.modal'); const r = modal.getBoundingClientRect();
            const btns = [...modal.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect());
            const small = btns.filter(b => b.height < 44).length;
            return { fits: r.left >= 0 && r.right <= innerWidth + 0.5, small, overflow: document.documentElement.scrollWidth > innerWidth, inner: modal.scrollWidth <= modal.clientWidth + 1 };
        });
        check(`${w}x${h}: ${name} fits, no horizontal overflow, buttons >=44px`, m.fits && !m.overflow && m.inner && m.small === 0, JSON.stringify(m));
        await pg.screenshot({ path: `.superpowers/sdd/2026-12-06-phase5-merchant-v2/${name}_${w}x${h}.png` });
    }
    await ctx.close();
}

// ================= Phase 5 bugfix regressions (7 bugs) =================
// 1. Bomb clears spellCast & freeShot so bomb kills never trigger Arcane Flow MP refund
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    window.__clearAround(4);
    g.startGame('mage'); g.ui.closeAllModals(); g.transition = null;
    window.__clearAround(4); g.enemies = [];
    g.loadout.passive = 'arcane_flow'; g.loadout.tiers.arcane_flow = 1;
    g.player.mp = 20; g.player.maxMp = 100;
    g.spellCast = { id: 'frost_nova', cost: 20, refunded: false };
    g.player.freeShot = true;
    g.player.consumables.bomb = 1;
    window.__foe(g.player.x + 1, g.player.y, 1);
    g.useConsumable('bomb');
    return { mp: g.player.mp, spellCast: g.spellCast, freeShot: g.player.freeShot };
});
check('bug #1: bomb clears spellCast/freeShot and does not trigger Arcane Flow MP refund', r.mp === 20 && r.spellCast === null && r.freeShot === false, JSON.stringify(r));

// 2. Bomb respects line of sight (blocked by solid walls for both enemies and destructibles)
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    window.__clearAround(4);
    const p = g.player;
    g.map[p.y][p.x + 1] = 0; // wall east
    g.map[p.y][p.x - 1] = 0; // wall west
    const hiddenFoe = window.__foe(p.x + 2, p.y, 5000);
    const openFoe = window.__foe(p.x, p.y + 2, 5000);
    g.map[p.y][p.x - 2] = 4;
    g.map[p.y - 1][p.x] = 4;
    g.destructibles = [
        { x: p.x - 2, y: p.y, type: 'crate' }, // behind west wall
        { x: p.x, y: p.y - 1, type: 'crate' }, // clear north
    ];
    g.player.consumables.bomb = 1;
    g.useConsumable('bomb');
    return {
        hiddenHp: hiddenFoe.hp,
        openHp: openFoe.hp,
        hiddenCrateKept: g.destructibles.some(d => d.x === p.x - 2 && d.y === p.y),
        openCrateBroken: !g.destructibles.some(d => d.x === p.x && d.y === p.y - 1),
    };
});
check('bug #2: bomb respects line of sight for enemies and destructibles', r.hiddenHp === 5000 && r.openHp < 5000 && r.hiddenCrateKept && r.openCrateBroken, JSON.stringify(r));

// 3. Shop collar "Worn" state respects Runed collar enchant after Anvil re-enchant
await page.evaluate(() => {
    const g = window.game; window.__setup(['wolf'], 4);
    g.shopOffer = { level: 4, rerollCount: 0, supplies: ['pot_hp', 'pot_mp'], gear: [], collars: ['runed_ember_collar'], arsenal: [] };
    g.buyShopItem('runed_ember_collar', 'wolf');
    g.openShop();
});
await page.waitForTimeout(150);
const wornSameEnchant = await run(() => {
    const btn = document.querySelector('[data-stock="runed_ember_collar"]');
    return { disabled: !!(btn && btn.disabled), text: btn ? btn.textContent : '' };
});
await page.evaluate(() => {
    const g = window.game; g.ui.closeAllModals();
    g.enchantCompanionCollar('wolf', 'frost');
    g.openShop();
});
await page.waitForTimeout(150);
const wornChangedEnchant = await run(() => {
    const btn = document.querySelector('[data-stock="runed_ember_collar"]');
    const beforeDisabled = !!(btn && btn.disabled);
    const res = window.game.buyShopItem('runed_ember_collar'); // also check auto-target without targetCid
    const w = window.game.companions()[0];
    window.game.ui.closeAllModals();
    return { beforeDisabled, ok: res.ok, enchantAfter: w.gear.collar && w.gear.collar.enchant };
});
check('bug #3: shop marks Runed collar Worn only when enchant still matches (re-buyable after Anvil re-enchant)',
    wornSameEnchant.disabled && /Worn/.test(wornSameEnchant.text) && !wornChangedEnchant.beforeDisabled && wornChangedEnchant.ok && wornChangedEnchant.enchantAfter === 'fire',
    JSON.stringify({ wornSameEnchant, wornChangedEnchant }));

// 4. Blood Oath leftovers: Drain Life no +0/uplift, Sigil+Siphon no RESTORED, shop blocks pot_hp
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 7);
    g.startGame('necromancer'); g.ui.closeAllModals(); g.transition = null;
    window.__clearAround(4); g.enemies = [];
    g.cursedItems = ['blood_oath'];
    const p = g.player; p.hp = Math.floor(p.maxHp / 2); p.mp = p.maxMp; p.skillCooldown2 = 0;
    const foe = window.__foe(p.x + 2, p.y, 5000);
    const nums = [], uplifts = [];
    const origNum = g.spawnDamageNumber.bind(g), origUp = g.fxUplift.bind(g);
    g.spawnDamageNumber = (x, y, txt, col) => { nums.push({ x, y, txt, col }); return origNum(x, y, txt, col); };
    g.fxUplift = (...a) => { uplifts.push(a); return origUp(...a); };
    try {
        g.useSkill2();
        for (const pt of g.particles) if (pt.type === 'projectile' && pt.cb) pt.cb();
        g.particles = [];
    } finally { g.spawnDamageNumber = origNum; g.fxUplift = origUp; }
    const drainNoZero = !nums.some(n => n.txt === '+0') && uplifts.length === 0 && foe.hp < 5000;

    // Sigil + Siphon synergy under Blood Oath
    g.relics = ['soul_siphon', 'vampire_sigil'];
    p.hp = 20; p.mp = 5;
    const nums2 = [];
    const origNum2 = g.spawnDamageNumber.bind(g);
    g.spawnDamageNumber = (x, y, txt, col) => { nums2.push({ txt, col }); return origNum2(x, y, txt, col); };
    try {
        const weak = window.__foe(p.x + 1, p.y, 0);
        g.checkEnemyDeaths();
    } finally { g.spawnDamageNumber = origNum2; }
    const sigilOk = p.hp === 20 && p.mp === p.maxMp && !nums2.some(n => n.txt === 'RESTORED') && nums2.some(n => n.txt === 'MP FULL');

    // Shop Health Potion blocked under Blood Oath
    p.gold = 500; p.potions.hp = 1;
    g.shopOffer = { level: 7, rerollCount: 0, supplies: ['pot_hp', 'pot_mp'], gear: [], collars: [], arsenal: [] };
    const buyHp = g.buyShopItem('pot_hp');
    const stockHp = g.getShopStock().supplies.find(s => s.id === 'pot_hp');
    return { drainNoZero, nums, uplifts: uplifts.length, sigilOk, nums2, buyHpOk: buyHp.ok, gold: p.gold, pots: p.potions.hp, stockDisabled: !!(stockHp && stockHp.disabled) };
});
await page.evaluate(() => { window.game.openShop(); });
await page.waitForTimeout(150);
const shopHpUi = await run(() => {
    const btn = document.querySelector('[data-stock="pot_hp"]');
    window.game.ui.closeAllModals();
    return { disabled: !!(btn && btn.disabled), text: btn ? btn.textContent : '' };
});
check('bug #4a: Blood Oath Drain Life omits +0 and green uplift FX', r.drainNoZero, JSON.stringify({ nums: r.nums, uplifts: r.uplifts }));
check('bug #4b: Blood Oath Sigil+Siphon pops MP FULL instead of RESTORED', r.sigilOk, JSON.stringify(r.nums2));
check('bug #4c: Blood Oath disables and refuses Health Potions in shop', !r.buyHpOk && r.gold === 500 && r.pots === 1 && r.stockDisabled && shopHpUi.disabled, JSON.stringify({ ...r, shopHpUi }));

// 5. Treats refuse and cost 0 gold when every standing companion is at the Lv 50 cap
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 4);
    const w = g.companions()[0];
    w.level = 50; w.affection = 50; g.player.gold = 500;
    g.shopOffer = { level: 4, rerollCount: 0, supplies: ['pot_hp', 'pot_mp', 'treat'], gear: [], collars: [], arsenal: [] };
    const starAtCap = g.buyShopItem('treat');
    const goldAfterStar = g.player.gold;
    const stockTreat = g.getShopStock().supplies.find(s => s.id === 'treat');
    // Beastmaster Treat still works if affection < 100, then refuses once affection === 100 too
    const beastAffOnly = g.buyShopItem('beast_treat');
    const affAfter = w.affection;
    w.affection = 100;
    const goldBeforeMax = g.player.gold;
    const beastAtMax = g.buyShopItem('beast_treat');
    const stockBeast = g.getShopStock().beastmasterSupplies.find(s => s.id === 'beast_treat');
    return {
        starOk: starAtCap.ok, goldAfterStar, treatDisabled: !!(stockTreat && stockTreat.disabled),
        beastAffOk: beastAffOnly.ok, affAfter, beastAffMsg: beastAffOnly.message,
        beastMaxOk: beastAtMax.ok, goldAfterMax: g.player.gold, goldBeforeMax, beastDisabled: !!(stockBeast && stockBeast.disabled),
    };
});
check('bug #5: treats refuse (0 gold spent) when standing companions are capped',
    !r.starOk && r.goldAfterStar === 500 && r.treatDisabled && r.beastAffOk && r.affAfter === 60 && !/XP/i.test(r.beastAffMsg) && !r.beastMaxOk && r.goldAfterMax === r.goldBeforeMax && r.beastDisabled,
    JSON.stringify(r));

// 6. Pre-Phase-5 saves without runSeed do not all resume with 1337 (daily saves keep dailySeed)
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    g.dailyMode = false; g.saveAutosave();
    const raw = JSON.parse(localStorage.getItem('archonDescent_autosave'));
    delete raw.runSeed;
    localStorage.setItem('archonDescent_autosave', JSON.stringify(raw));
    const seeds = [];
    for (let i = 0; i < 6; i++) {
        g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
        seeds.push(g.runSeed);
    }
    raw.dailyMode = true; raw.dailySeed = 20261206;
    localStorage.setItem('archonDescent_autosave', JSON.stringify(raw));
    g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    return { seeds, unique: new Set(seeds).size, allNot1337: seeds.every(s => s !== 1337), dailySeed: g.runSeed };
});
check('bug #6: pre-Phase-5 non-daily saves roll fresh random runSeeds instead of 1337',
    r.unique >= 2 && r.allNot1337 && r.dailySeed === 20261206, JSON.stringify(r));

// 7. Empty B/T/R logs in neutral log-system, not red log-combat-enemy
r = await run(() => {
    const g = window.game; window.__setup(['wolf'], 3);
    g.player.consumables = { bomb: 0, teleport_scroll: 0, revive_token: 0 };
    const classes = [];
    const origLog = g.logMessage.bind(g);
    g.logMessage = (msg, cls) => { classes.push({ msg, cls }); return origLog(msg, cls); };
    try {
        g.useConsumable('bomb');
        g.useConsumable('teleport_scroll');
        g.useConsumable('revive_token');
    } finally { g.logMessage = origLog; }
    return classes;
});
check('bug #7: using empty B/T/R logs with log-system (not red log-combat-enemy)',
    r.length === 3 && r.every(x => x.cls === 'log-system'), JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
