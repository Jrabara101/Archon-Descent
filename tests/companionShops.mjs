// Companions Phase 1. Task 7: food, revive, Merchant shelves, Anvil revive, arsenal items. Dev server :5173.
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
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
check('offer has 1 weapon per companion (2 total) and 2 arsenal, all in stock', r.gear === 2 && r.arsenal === 2 && r.stockGear === 2 && r.stockArsenal === 2, JSON.stringify(r));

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
    await new Promise(res => setTimeout(res, 250));
    const revTab = document.querySelector('[data-anvil-tab="revive"]');
    if (revTab) { revTab.click(); await new Promise(res => setTimeout(res, 150)); }
    const anvil = [...document.querySelectorAll('h3')].map(h => h.textContent.trim());
    g.ui.closeAllModals();
    return { shop, items, anvil };
});
check('shop renders sectioned headings', ['Supplies', 'Food', 'Companion gear', 'Armory', 'Revive'].every(t => r.shop.includes(t)) && r.items > 5, JSON.stringify(r));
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
check('made-up ids: 5 turns of play with them raise no error', !r.err, JSON.stringify(r));
check('made-up skill id: the skill does not fire and the cooldown is not spent', r.used === false && r.cd === 0, JSON.stringify(r));
check('made-up ultimate id: the ultimate does not fire and the gauge stays full', r.fired === false && r.gauge === 100, JSON.stringify(r));
check('made-up ids: the bag is untouched', r.bag === true, JSON.stringify(r));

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

// ---------- Phase 3: Remaining 5 Class Arsenals & runtime hooks ----------
r = await run(() => {
    const g = window.game;
    g.meta.arsenal = { cinderjaw_greataxe: 3, ashwood_staff: 3 };
    g.startGame('mage'); g.ui.closeAllModals(); g.transition = null;
    g.level = 4; g.shopOffer = null;
    const ids = g.getShopStock().arsenal.map(x => x.id);
    return { ids };
});
check('P3 cross-class Armory isolation: Mage is offered only Mage arsenal items', r.ids.length === 1 && r.ids[0] === 'ashwood_staff', JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    g.meta.arsenal = { stormglass_wand: 3, tome_of_embers: 3, reliquary_shield: 3 };
    g.startGame('mage'); g.ui.closeAllModals(); g.transition = null;
    g.player.gold = 2000; g.relics = []; g.talents = [];
    const baseCrit = g.getCritChance();
    g.shopOffer = { level: g.level, gear: [], arsenal: ['stormglass_wand', 'tome_of_embers'] };
    g.buyShopItem('stormglass_wand');
    g.buyShopItem('tome_of_embers');
    g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === 'stormglass_wand'));
    g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === 'tome_of_embers'));
    const boostedCrit = g.getCritChance();
    g.enemies = []; g.player.mp = 10;
    const foe = window.__foe(g.player.x + 1, g.player.y); foe.hp = 0;
    g.checkEnemyDeaths();
    const mpAfterKill = g.player.mp;

    g.startGame('paladin'); g.ui.closeAllModals(); g.transition = null;
    g.player.gold = 2000; g.relics = []; g.talents = [];
    g.shopOffer = { level: g.level, gear: [], arsenal: ['reliquary_shield'] };
    g.buyShopItem('reliquary_shield');
    g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === 'reliquary_shield'));
    g.enemies = []; g.player.hp = 40;
    const foe2 = window.__foe(g.player.x + 1, g.player.y); foe2.hp = 0;
    g.checkEnemyDeaths();
    return { baseCrit, boostedCrit, mpAfterKill, hpAfterKill: g.player.hp, wantHp: 40 + Math.ceil(g.player.maxHp * 0.05) };
});
check('P3 Tier III effects: crit_bonus (+10), mana_on_kill (+6 MP), shield soul_heal (+5% HP)',
    r.boostedCrit === r.baseCrit + 10 && r.mpAfterKill === 16 && r.hpAfterKill === r.wantHp, JSON.stringify(r));

r = await run(async () => {
    const g = window.game;
    const { SKILL_ACTIONS } = await import('/src/game/skillActions.js');
    const equipArsenal = (cls, id, tier) => {
        g.meta.arsenal = { [id]: tier };
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.player.gold = 2000; g.player.mp = g.player.maxMp; g.enemies = [];
        g.shopOffer = { level: g.level, gear: [], arsenal: [id] };
        g.buyShopItem(id);
        g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === id));
    };

    // Paladin Dawnhammer T4 -> Holy Strike burns
    equipArsenal('paladin', 'dawnhammer', 4);
    const ePal = window.__foe(g.player.x + 1, g.player.y);
    SKILL_ACTIONS.holy_strike.call(g, { power: 1, t5: false });
    const palBurn = g.hasStatus(ePal, 'burn');

    // Mage Frostspire Rod T4 -> Frost Nova stuns
    equipArsenal('mage', 'frostspire_rod', 4);
    const eMag = window.__foe(g.player.x + 1, g.player.y);
    SKILL_ACTIONS.frost_nova.call(g, { power: 1, t5: false });
    const magStun = g.hasStatus(eMag, 'stun');

    // Necromancer Gravecaller Scythe T4 -> Drain Life projectile callback curses
    equipArsenal('necromancer', 'gravecaller_scythe', 4);
    const eNec = window.__foe(g.player.x + 2, g.player.y);
    g.fog[eNec.y][eNec.x] = 2;
    g.particles = [];
    SKILL_ACTIONS.drain_life.call(g, { power: 1, t5: false });
    const proj = g.particles.find(p => p.type === 'projectile' && p.cb);
    if (proj) proj.cb();
    const necCurse = g.hasStatus(eNec, 'cursed');

    // Ranger Thornbow T4 -> Piercing Shot poisons
    equipArsenal('ranger', 'thornbow', 4);
    const eRng = window.__foe(g.player.x + 2, g.player.y);
    g.fog[eRng.y][eRng.x] = 2;
    SKILL_ACTIONS.piercing_shot.call(g, { power: 1, t5: false });
    const rngPoison = g.hasStatus(eRng, 'poison');

    return { palBurn, magStun, necCurse, rngPoison };
});
check('P3 Tier IV addStatus mods fire for Paladin, Mage, Necromancer (projectile), and Ranger',
    r.palBurn && r.magStun && r.necCurse && r.rngPoison, JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    const rnd = Math.random; Math.random = () => 0.5;
    try {
        // Mage Ashwood Staff T4 -> Fireball +25% bonusPowerPct via useSlot
        g.meta.arsenal = { ashwood_staff: 4, orb_of_stillness: 4 };
        g.startGame('mage'); g.ui.closeAllModals(); g.transition = null;
        g.player.gold = 2000; g.player.mp = g.player.maxMp; g.enemies = [];
        g.loadout.actives[0] = 'fireball'; g.loadout.actives[1] = 'blink'; g.refreshSkillCooldowns();
        const e1 = window.__foe(g.player.x + 2, g.player.y, { def: 0 });
        g.fog[e1.y][e1.x] = 2; g.particles = [];
        g.useSlot(0);
        const p1 = g.particles.find(p => p.type === 'projectile' && p.cb); if (p1) p1.cb();
        const plainDmg = 1000 - e1.hp;

        // Equip Ashwood Staff T4 and compare (same base ATK so only bonusPowerPct is measured)
        g.shopOffer = { level: g.level, gear: [], arsenal: ['ashwood_staff', 'orb_of_stillness'] };
        g.buyShopItem('ashwood_staff');
        g.buyShopItem('orb_of_stillness');
        const staffIdx = g.inventory.findIndex(i => i && i.arsenalId === 'ashwood_staff');
        const orbIdx = g.inventory.findIndex(i => i && i.arsenalId === 'orb_of_stillness');
        const baseWeaponBonus = (g.equipped.weapon && g.equipped.weapon.statBonus) || 0;
        const baseAtk = g.getPlayerAttack();
        g.equipItem(staffIdx);
        g.equipped.weapon.statBonus = baseWeaponBonus; // isolate bonusPowerPct from flat ATK
        g.refreshPlayerStats();
        g.player.skillCooldown = 0; g.player.mp = g.player.maxMp; g.enemies = [];
        const e2 = window.__foe(g.player.x + 2, g.player.y, { def: 0 });
        g.fog[e2.y][e2.x] = 2; g.particles = [];
        g.useSlot(0);
        const p2 = g.particles.find(p => p.type === 'projectile' && p.cb); if (p2) p2.cb();
        const modDmg = 1000 - e2.hp;

        // Orb of Stillness T4 -> Blink bonusMp: 12 only when fired, NOT when refused
        g.equipItem(orbIdx);
        g.enemies = []; g.player.skillCooldown2 = 0; g.player.mp = 40;
        const refused = g.useSlot(1);
        const mpAfterRefused = g.player.mp;
        const e3 = window.__foe(g.player.x + 1, g.player.y); g.fog[e3.y][e3.x] = 2;
        g.player.skillCooldown2 = 0; g.player.mp = 40;
        const firedBlink = g.useSlot(1); // costs 15 MP, refunds +12 MP -> net 37 MP
        const mpAfterBlink = g.player.mp;

        // Paladin Sunward Aegis T4 -> Divine Shield bonusHealPct: 15
        g.meta.arsenal = { sunward_aegis: 4 };
        g.startGame('paladin'); g.ui.closeAllModals(); g.transition = null;
        g.player.gold = 2000; g.player.mp = g.player.maxMp;
        g.loadout.actives[0] = 'divine_shield'; g.refreshSkillCooldowns();
        g.shopOffer = { level: g.level, gear: [], arsenal: ['sunward_aegis'] };
        g.buyShopItem('sunward_aegis');
        g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === 'sunward_aegis'));
        g.player.hp = 50;
        const firedShield = g.useSlot(0);
        const hpAfterShield = g.player.hp;
        const wantShieldHp = 50 + Math.max(1, Math.round(g.player.maxHp * 0.15));

        return { baseAtk, plainDmg, modDmg, refused, mpAfterRefused, firedBlink, mpAfterBlink, firedShield, hpAfterShield, wantShieldHp };
    } finally { Math.random = rnd; }
});
check('P3 Tier IV bonusPowerPct, bonusMp (guarded on refuse), and bonusHealPct work via useSlot',
    r.modDmg > r.plainDmg && !r.refused && r.mpAfterRefused === 40 && r.firedBlink && r.mpAfterBlink === 37 && r.firedShield && r.hpAfterShield >= r.wantShieldHp, JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    // Ranger Hunter's Crossbow T5 -> ranged shot kill explodes 1-hop onto n, NOT 2-hop onto m
    g.meta.arsenal = { hunters_crossbow: 5 };
    g.startGame('ranger'); g.ui.closeAllModals(); g.transition = null;
    g.player.gold = 2000; g.enemies = [];
    g.shopOffer = { level: g.level, gear: [], arsenal: ['hunters_crossbow'] };
    g.buyShopItem('hunters_crossbow');
    g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === 'hunters_crossbow'));
    const v = window.__foe(g.player.x + 3, g.player.y); v.hp = 1; v.maxHp = 1;
    const n = window.__foe(g.player.x + 4, g.player.y); n.hp = 1; n.maxHp = 1;
    const m = window.__foe(g.player.x + 5, g.player.y); m.hp = 100; m.maxHp = 100;
    g.fog[v.y][v.x] = 2; g.fog[n.y][n.x] = 2; g.fog[m.y][m.x] = 2;
    g.combatRound(0, false, { shot: 'ranged' });
    const rangerOneHopOk = v.dying && n.dying && !m.dying && m.hp === 100;

    // Rogue Twinfang Daggers T5 -> synchronous useSlot kill (poison_blade) reduces its OWN cooldown too, clamped at 0
    g.meta.arsenal = { twinfang_daggers: 5 };
    g.startGame('rogue'); g.ui.closeAllModals(); g.transition = null;
    g.player.gold = 2000; g.enemies = []; g.relics = []; g.talents = [];
    g.loadout.actives[0] = 'poison_blade'; g.refreshSkillCooldowns();
    g.shopOffer = { level: g.level, gear: [], arsenal: ['twinfang_daggers'] };
    g.buyShopItem('twinfang_daggers');
    g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === 'twinfang_daggers'));
    g.player.skillCooldown = 0; g.player.skillCooldown2 = 0; g.player.skillCooldown3 = 3; g.player.ultimateCooldown = 5;
    const maxCd0 = g.player.maxSkillCooldown;
    const rv = window.__foe(g.player.x + 1, g.player.y); rv.hp = 1; rv.maxHp = 1;
    g.useSlot(0);
    // Expected after useSlot + postTurnSystems: slot 0 = maxCd0 - 1 (refund) - 1 (turn tick), slot 1 = 0, slot 2 = 3 - 1 - 1 = 1, ult = 5 - 1 - 1 = 3
    const cds = [g.player.skillCooldown, g.player.skillCooldown2, g.player.skillCooldown3, g.player.ultimateCooldown];
    const wantCds = [Math.max(0, maxCd0 - 2), 0, 1, 3];

    // Paladin Dawnhammer T5 -> healHp (8%) on kill; Mage Frostspire Rod T5 -> real useSlot frost_nova kill restores +10 MP
    g.meta.arsenal = { dawnhammer: 5 };
    g.startGame('paladin'); g.ui.closeAllModals(); g.transition = null;
    g.player.gold = 2000; g.enemies = []; g.relics = []; g.talents = [];
    g.shopOffer = { level: g.level, gear: [], arsenal: ['dawnhammer'] };
    g.buyShopItem('dawnhammer');
    g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === 'dawnhammer'));
    g.player.hp = 50;
    const pv = window.__foe(g.player.x + 1, g.player.y); pv.hp = 1; pv.maxHp = 1;
    g.combatRound(0, false, {});
    const palHp = g.player.hp, wantPalHp = 50 + Math.max(1, Math.round(g.player.maxHp * 0.08));

    g.meta.arsenal = { frostspire_rod: 5 };
    g.startGame('mage'); g.ui.closeAllModals(); g.transition = null;
    g.player.gold = 2000; g.enemies = []; g.relics = []; g.talents = [];
    g.loadout.actives[0] = 'frost_nova'; g.refreshSkillCooldowns();
    g.shopOffer = { level: g.level, gear: [], arsenal: ['frostspire_rod'] };
    g.buyShopItem('frostspire_rod');
    g.equipItem(g.inventory.findIndex(i => i && i.arsenalId === 'frostspire_rod'));
    g.player.mp = 40; // frost_nova costs 15 MP -> 25 MP, then Frostspire Rod V healMp +10 -> 35 MP (+1 regen in postTurnSystems = 36)
    const mv = window.__foe(g.player.x + 1, g.player.y); mv.hp = 1; mv.maxHp = 1;
    g.useSlot(0);
    const magMp = g.player.mp;

    return { rangerOneHopOk, cds, wantCds, palHp, wantPalHp, magMp };
});
check('P3 Tier V onKill (1-hop ranged explode, sync useSlot cdRefund clamped, healHp, real spell healMp)',
    r.rangerOneHopOk && JSON.stringify(r.cds) === JSON.stringify(r.wantCds) && r.palHp === r.wantPalHp && r.magMp >= 35, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
