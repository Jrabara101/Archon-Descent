// Companions Phase 1. Task 7: food, revive, Merchant shelves, Anvil revive, arsenal items. Dev server :5173.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);

await run(() => {
    const g = window.game;
    g.settings.showHowToPlay = false;
    window.__setup = (party) => {
        g.meta.companions = { ...g.meta.companions, drake: { unlocked: true, tier: 1, bondXp: 0 } };
        g.meta.partySlots = 2; g.meta.party = party;
        g.meta.companionGear = { frostfang_bite: 2, bloodmoon_claws: 1, cinder_talons: 3, magma_fang: 1 };
        g.meta.arsenal = { cinderjaw_greataxe: 3, oathbreaker_sword: 1, quake_maul: 2 };
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 4; g.shopOffer = null;
        g.player.gold = 1000;
    };
    window.__foe = (x, y) => {
        const e = { x, y, visualX: x, visualY: y, name: 'Dummy', hp: 1000, maxHp: 1000, atk: 1, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 1000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 };
        g.enemies.push(e); return e;
    };
});

// ---------- food ----------
let r = await run(() => {
    const g = window.game; window.__setup(['wolf', 'drake']);
    g.player.gold = 100;
    const [w, d] = [g.companions().find(c => c.cid === 'wolf'), g.companions().find(c => c.cid === 'drake')];
    w.affection = 50; d.affection = 50;
    const res = g.buyShopItem('venison');
    return { res, w: w.affection, d: d.affection, gold: g.player.gold };
});
check('venison: wolf +30, drake +15, gold -15', r.res.ok && r.w === 80 && r.d === 65 && r.gold === 85, JSON.stringify(r));

// ---------- revive ----------
r = await run(() => {
    const g = window.game; window.__setup(['wolf']);
    const w = g.companions()[0]; w.level = 5; g.refreshCompanionStats(w);
    g.knockDownCompanion(w, 'test');
    const stock = g.getShopStock();
    const price = stock.revives.length && stock.revives[0].price;
    const res = g.buyShopItem('revive_wolf');
    const shop = { price, ok: res.ok, gold: g.player.gold, down: w.down, hp: w.hp, half: Math.ceil(w.maxHp * 0.5) };
    g.player.gold = 1000; g.knockDownCompanion(w, 'test');
    const res2 = g.reviveCompanion('wolf');
    const anvil = { ok: res2.ok, gold: g.player.gold, hp: w.hp };
    const again = g.reviveCompanion('wolf');
    return { shop, anvil, again };
});
check('revive at shop costs 140, 50% HP', r.shop.price === 140 && r.shop.ok && r.shop.gold === 860 && !r.shop.down && r.shop.hp === r.shop.half, JSON.stringify(r.shop));
check('revive at anvil costs 140, 50% HP', r.anvil.ok && r.anvil.gold === 860 && r.anvil.hp === r.shop.half, JSON.stringify(r.anvil));
check('reviving a standing companion is refused', !r.again.ok, JSON.stringify(r.again));

// ---------- offer determinism ----------
r = await run(() => {
    const g = window.game; window.__setup(['wolf', 'drake']);
    g.openShop(); const a = JSON.stringify(g.getShopOffer()); g.ui.closeAllModals();
    g.openShop(); const b = JSON.stringify(g.getShopOffer()); g.ui.closeAllModals();
    const offer = JSON.parse(a);
    g.saveAutosave(); g.resumeRun();
    const c = JSON.stringify(g.getShopOffer());
    g.level = 8; const next = g.getShopOffer();
    const stock = g.getShopStock();
    return { same: a === b, resumed: a === c, nextLevel: next.level, gear: offer.gear.length, arsenal: offer.arsenal.length, stockGear: stock.gear.length, stockArsenal: stock.arsenal.length };
});
check('same floor: openShop twice gives identical offer', r.same, JSON.stringify(r));
check('offer survives saveAutosave/resumeRun', r.resumed, JSON.stringify(r));
check('next floor makes a new offer', r.nextLevel === 8, JSON.stringify(r));
check('offer has up to 3 gear and 2 arsenal, all in stock', r.gear === 3 && r.arsenal === 2 && r.stockGear === 3 && r.stockArsenal === 2, JSON.stringify(r));

// ---------- refusals ----------
r = await run(() => {
    const g = window.game; window.__setup(['wolf']);
    g.shopOffer = { level: g.level, gear: ['cinder_talons'], arsenal: ['cinderjaw_greataxe'] };
    const gold = g.player.gold;
    const gearRes = g.buyShopItem('cinder_talons');
    const goldAfterGear = g.player.gold;
    g.inventory = g.inventory.map(() => ({ id: 'x', name: 'Junk', type: 'accessory', rarity: 'common', statBonus: 1, icon: '?' }));
    const arsRes = g.buyShopItem('cinderjaw_greataxe');
    return { gearOk: gearRes.ok, gold, goldAfterGear, arsOk: arsRes.ok, goldAfterArs: g.player.gold };
});
check('drake gear refused when drake not in party, gold unchanged', !r.gearOk && r.goldAfterGear === r.gold, JSON.stringify(r));
check('arsenal refused with a full bag, gold unchanged', !r.arsOk && r.goldAfterArs === r.gold, JSON.stringify(r));

// ---------- gear equips at hub tier ----------
r = await run(() => {
    const g = window.game; window.__setup(['wolf']);
    g.shopOffer = { level: g.level, gear: ['frostfang_bite'], arsenal: [] };
    const w = g.companions()[0]; const atk0 = w.atk;
    const res = g.buyShopItem('frostfang_bite');
    return { ok: res.ok, gear: w.gear.weapon, gold: g.player.gold, grew: w.atk > atk0 };
});
check('beastmaster gear equips at hub tier 2 for 120', r.ok && r.gear && r.gear.id === 'frostfang_bite' && r.gear.tier === 2 && r.gold === 880 && r.grew, JSON.stringify(r));

// ---------- arsenal item + Shield Slam ----------
r = await run(async () => {
    const g = window.game; window.__setup(['wolf']);
    g.shopOffer = { level: g.level, gear: [], arsenal: ['cinderjaw_greataxe'] };
    const res = g.buyShopItem('cinderjaw_greataxe');
    const idx = g.inventory.findIndex(i => i && i.arsenalId === 'cinderjaw_greataxe');
    const it3 = g.inventory[idx];
    const t3 = { ok: res.ok, enchant: it3 && it3.enchant, type: it3 && it3.type, rarity: it3 && it3.rarity, tier: it3 && it3.arsenalTier, mod: it3 && it3.arsenalSkillMod, price: 1000 - g.player.gold };
    g.inventory[idx] = null;
    g.meta.arsenal.cinderjaw_greataxe = 4;
    g.buyShopItem('cinderjaw_greataxe');
    const idx4 = g.inventory.findIndex(i => i && i.arsenalId === 'cinderjaw_greataxe');
    g.equipItem(idx4);
    const e = window.__foe(g.player.x + 1, g.player.y);
    g.player.facing = 'right';
    const { SKILL_ACTIONS } = await import('/src/game/skillActions.js');
    const fired = SKILL_ACTIONS.shield_slam.call(g, { power: 1, t5: false });
    return { t3, fired, burning: g.hasStatus(e, 'burn'), equipped: g.equipped.weapon && g.equipped.weapon.arsenalTier };
});
check('cinderjaw tier 3: fire enchant epic weapon in bag', r.t3.ok && r.t3.enchant === 'fire' && r.t3.type === 'weapon' && r.t3.rarity === 'epic' && r.t3.tier === 3 && !r.t3.mod && r.t3.price === 200, JSON.stringify(r.t3));
check('tier 4 Shield Slam burns its target', r.fired && r.burning && r.equipped === 4, JSON.stringify(r));

// ---------- on-kill explode ----------
r = await run(() => {
    const g = window.game; window.__setup(['wolf']);
    g.meta.arsenal.cinderjaw_greataxe = 5;
    g.shopOffer = { level: g.level, gear: [], arsenal: ['cinderjaw_greataxe'] };
    g.buyShopItem('cinderjaw_greataxe');
    g.equipItem(g.inventory.findIndex(i => i && i.arsenalId));
    g.enemies = [];
    const victim = window.__foe(g.player.x + 1, g.player.y); victim.hp = 1; victim.maxHp = 1;
    const neighbour = window.__foe(g.player.x + 2, g.player.y);
    g.combatRound(0, false, {});
    return { lost: neighbour.maxHp - neighbour.hp };
});
check('tier 5 kill explodes onto the adjacent enemy', r.lost > 0, JSON.stringify(r));

// ---------- UI ----------
r = await run(async () => {
    const g = window.game; window.__setup(['wolf']);
    g.knockDownCompanion(g.companions()[0], 'test');
    g.openShop();
    await new Promise(res => setTimeout(res, 400));
    const shop = [...document.querySelectorAll('h3')].map(h => h.textContent.trim());
    const items = document.querySelectorAll('.stock__item').length;
    g.ui.closeAllModals();
    g.openAnvil();
    await new Promise(res => setTimeout(res, 400));
    const anvil = [...document.querySelectorAll('h3')].map(h => h.textContent.trim());
    g.ui.closeAllModals();
    return { shop, items, anvil };
});
check('shop renders five section headings', ['Supplies', 'Food', 'Beastmaster', 'Armory', 'Revive'].every(t => r.shop.includes(t)) && r.items > 5, JSON.stringify(r));
check('anvil lists Revive companions', r.anvil.includes('Revive companions'), JSON.stringify(r));

// ---------- Final review fixes ----------
r = await run(async () => {
    const g = window.game; window.__setup(['wolf']);
    g.shopOffer = { level: g.level, gear: ['frostfang_bite'], arsenal: [] };
    g.buyShopItem('frostfang_bite');
    const gold1 = g.player.gold;
    const row = g.getShopStock().gear.find(x => x.id === 'frostfang_bite');
    const again = g.buyShopItem('frostfang_bite');
    g.openShop();
    await new Promise(res => setTimeout(res, 400));
    const el = document.querySelector('[data-stock="frostfang_bite"]');
    const ui = el ? { text: el.textContent, disabled: el.disabled } : null;
    g.ui.closeAllModals();
    return { equipped: row.equipped, again, gold1, gold2: g.player.gold, ui };
});
check('FIX rebuying worn gear is refused (Already equipped), no gold taken', r.equipped === true && !r.again.ok && /Already equipped/.test(r.again.message) && r.gold2 === r.gold1, JSON.stringify(r));
check('FIX shop row shows Equipped instead of the price', r.ui && /Equipped/.test(r.ui.text) && !/120/.test(r.ui.text) && r.ui.disabled, JSON.stringify(r.ui));

r = await run(() => {
    const g = window.game; window.__setup(['wolf']);
    const epic = (n) => ({ id: 'e' + n, name: 'Epic ' + n, type: 'ring', rarity: 'epic', statBonus: {}, icon: 'x' });
    const ars = { id: 'ars', name: 'Cinderjaw', type: 'weapon', rarity: 'epic', statBonus: {}, icon: 'x', arsenalId: 'cinderjaw_greataxe', arsenalTier: 3 };
    g.inventory = g.inventory.map(() => null);
    g.inventory[0] = epic(1); g.inventory[1] = ars; g.inventory[2] = epic(2);
    const twoPlus = g.getAnvilOptions().fuse;
    g.craftUpgrade('epic', 'legendary');
    const untouched = g.inventory.filter(Boolean).map(i => i.id);
    g.inventory[3] = epic(3);
    const threePlus = g.getAnvilOptions().fuse;
    g.craftUpgrade('epic', 'legendary');
    const after = g.inventory.filter(Boolean).map(i => ({ id: i.id, rarity: i.rarity }));
    g.ui.closeAllModals();
    return { twoPlus, untouched, threePlus, after };
});
check('FIX 2 epics + 1 arsenal item: no fuse offered, nothing consumed', r.twoPlus === null && r.untouched.length === 3, JSON.stringify(r));
check('FIX 3 epics + 1 arsenal item: fuse removes only the plain epics', r.threePlus && r.threePlus.from === 'epic' && r.after.some(i => i.id === 'ars') && !r.after.some(i => /^e\d$/.test(i.id)) && r.after.some(i => i.rarity === 'legendary'), JSON.stringify(r));

// ---------- phase 2 task 1: food shelf, eats-anything, data-only companions ----------
r = await run(() => {
    const g = window.game;
    g.meta.companions = { ...g.meta.companions, golem: { unlocked: true, tier: 1, bondXp: 0 }, nyx: { unlocked: true, tier: 1, bondXp: 0 }, chompers: { unlocked: true, tier: 1, bondXp: 0 } };
    window.__setup(['golem', 'nyx']);
    const foods = g.getShopStock().foods.map(f => f.id);
    window.__setup(['wolf']);
    const solo = g.getShopStock().foods.map(f => f.id);
    window.__setup(['chompers']);
    const c = g.companions()[0];
    c.affection = 10; g.player.gold = 100;
    g.feedParty('venison'); const afterVenison = c.affection;
    c.affection = 10; g.buyShopItem('gold_coins'); const afterCoins = c.affection;
    return { foods, solo, afterVenison, afterCoins };
});
check('party [golem, nyx]: shop foods are trail_ration, iron_ore, moonfish', JSON.stringify(r.foods) === JSON.stringify(['trail_ration', 'iron_ore', 'moonfish']), JSON.stringify(r));
check('party [wolf]: trail_ration + venison only', JSON.stringify(r.solo) === JSON.stringify(['trail_ration', 'venison']), JSON.stringify(r));
check('Chompers: Venison gives FAVOURITE_AFFECTION (30), Gold Coins 45', r.afterVenison === 40 && r.afterCoins === 55, JSON.stringify(r));

r = await run(async () => {
    const g = window.game;
    // the exact module instance the app loaded (Vite may add a ?t= query after an edit)
    const url = performance.getEntriesByType('resource').map(e => e.name).filter(n => /\/src\/game\/companionData\.js/.test(n)).pop() || '/src/game/companionData.js';
    const { COMPANION_DB } = await import(url);
    g.meta.companions = { ...g.meta.companions, chompers: { unlocked: true, tier: 1, bondXp: 0 } };
    window.__setup(['chompers']);
    const c = g.companions()[0];
    c.level = 6; c.gauge = 100; c.skillCd = 0; g.refreshCompanionStats(c);
    const e = window.__foe(g.player.x + 2, g.player.y); e.aware = true;
    const def = COMPANION_DB.chompers;
    const skillId = def.skill.id, ultId = def.ultimate.id;
    def.skill.id = 'made_up_skill'; def.ultimate.id = 'made_up_ult';
    const bag = g.inventory.length;
    try {
        for (let i = 0; i < 5; i++) { g.waitTurn(); }
        c.gauge = 100; c.skillCd = 0;
        const used = g.useCompanionSkill(c);
        const fired = g.fireCompanionUltimate(c);
        return { used, fired, gauge: c.gauge, cd: c.skillCd, bag: g.inventory.length === bag };
    } catch (x) { return { err: String(x) }; } finally { def.skill.id = skillId; def.ultimate.id = ultId; }
});
check('a made-up skill / ultimate id fires nothing and spends nothing (gauge, cooldown)', !r.err && r.used === false && r.fired === false && r.gauge === 100 && r.cd === 0 && r.bag, JSON.stringify(r));

// ---------- phase 2 task 6: Beastmaster offers unlocked Moth item and buying equips it ----------
r = await run(async () => {
    const g = window.game;
    const { beastmasterPrice } = await import('/src/game/companionGearData.js');
    g.meta.companions = { ...g.meta.companions, moth: { unlocked: true, tier: 1, bondXp: 0 } };
    g.meta.partySlots = 1; g.meta.party = ['moth'];
    g.meta.companionGear = { sunpollen: 3 };
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.level = 4; g.shopOffer = null; g.player.gold = 500;
    const stock = g.getShopStock();
    const row = stock.gear.find(x => x.id === 'sunpollen');
    const wantPrice = beastmasterPrice(3);
    const m = g.companions()[0]; const atk0 = m.atk;
    const res = row ? g.buyShopItem('sunpollen') : { ok: false };
    return { found: !!row, price: row && row.price, wantPrice, ok: res.ok, equipped: m.gear.weapon, gold: g.player.gold, grew: m.atk > atk0 };
});
check('T6 beastmaster with [moth] offers unlocked Moth item at beastmasterPrice(3) and buying equips it',
    r.found && r.price === r.wantPrice && r.ok && r.equipped && r.equipped.id === 'sunpollen' && r.equipped.tier === 3 && r.gold === 500 - r.wantPrice && r.grew, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
