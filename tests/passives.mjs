// Phase 3 Task 5: the 18 class passives (spec 5.7) with Tier III (+20%) and a Tier V check. Dev server :5173.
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
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

await run(() => {
    const g = window.game;
    g.settings.showHowToPlay = false;
    // Open lit 13x13 floor; the given passive equipped at the given tier
    window.__setup = (cls, passive, tier = 1) => {
        g.meta.lastLoadout = {}; g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.setStartingLevel(5);
        g.enemies = []; g.allies = []; g.talents = []; g.relics = []; g.momentumReady = false; g.telegraphs = [];
        g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = []; g.destructibles = []; g.activeMutators = [];
        g.loadout.passive = passive; if (passive) g.loadout.tiers[passive] = tier;
        g.refreshSkillCooldowns();
        const p = g.player;
        p.x = Math.min(Math.max(p.x, 8), g.mapWidth - 9); p.y = Math.min(Math.max(p.y, 8), g.mapHeight - 9);
        p.visualX = p.x; p.visualY = p.y; p.path = []; p.mp = p.maxMp; p.hp = p.maxHp;
        p.skillCooldown = 0; p.skillCooldown2 = 0; p.skillCooldown3 = 0; p.ultimateCooldown = 0;
        for (let y = p.y - 6; y <= p.y + 6; y++) for (let x = p.x - 6; x <= p.x + 6; x++) { g.map[y][x] = 1; g.fog[y][x] = 2; }
        if (g.stairs) { g.stairs.x = -5; g.stairs.y = -5; }
        return p;
    };
    window.__dummy = (dx, dy, extra = {}) => {
        const p = g.player, x = p.x + dx, y = p.y + dy;
        const e = Object.assign({ x, y, visualX: x, visualY: y, name: 'Dummy', hp: 100000, maxHp: 100, atk: 50, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 100000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 }, extra);
        g.enemies.push(e); return e;
    };
    window.__rand = (v, fn) => { const o = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = o; } };
    // Melee hit from an adjacent dummy; returns HP lost
    window.__meleeLoss = (v) => {
        const p = g.player; const e = window.__dummy(1, 0); const before = p.hp;
        window.__rand(v, () => g.runEnemyAction(e));
        g.enemies = g.enemies.filter(x => x !== e);
        return before - p.hp;
    };
});

// ---------- Warrior ----------
let r = await run(() => {
    const g = window.game; const p = window.__setup('warrior', 'unbreakable');
    const full = g.getPlayerDefense(), fullAtk = g.getPlayerAttack(); p.hp = Math.floor(p.maxHp * 0.25);
    const low = g.getPlayerDefense(), lowAtk = g.getPlayerAttack();
    window.__setup('warrior', 'unbreakable', 5); g.player.hp = Math.floor(g.player.maxHp * 0.25);
    return { full, low, fullAtk, lowAtk, t5Atk: g.getPlayerAttack() };
});
check('Unbreakable: +25% DEF below 30% HP', r.low > r.full && near(r.low, r.full * 1.25) && r.lowAtk === r.fullAtk, JSON.stringify(r));
check('Unbreakable Tier V: also +15% ATK', near(r.t5Atk, r.fullAtk * 1.15), JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('warrior', 'bloodrage');
    const full = g.getPlayerAttack(); p.hp = Math.floor(p.maxHp * 0.5);
    return { full, half: g.getPlayerAttack() };
});
check('Bloodrage: +1% ATK per 2% HP missing (50% missing = +25%)', near(r.half, r.full * 1.25), JSON.stringify(r));

r = await run(() => {
    window.__setup('warrior', 'bulwark');
    const blocked = window.__meleeLoss(0.1), hit = window.__meleeLoss(0.5);
    window.__setup('warrior', 'bulwark', 3);
    const t3Block = window.__meleeLoss(0.16), t3Hit = window.__meleeLoss(0.19);
    return { blocked, hit, t3Block, t3Hit };
});
check('Bulwark: 15% to fully block a melee hit', r.blocked === 0 && r.hit > 0, JSON.stringify(r));
check('Bulwark Tier III: 18% (0.16 blocks, 0.19 hits)', r.t3Block === 0 && r.t3Hit > 0, JSON.stringify(r));

// ---------- Mage ----------
r = await run(() => {
    const g = window.game; const p = window.__setup('mage', 'mana_shield');
    const hp = p.hp, mp = p.mp; g.damagePlayer(100);
    return { hpLost: hp - p.hp, mpLost: mp - p.mp };
});
check('Mana Shield: 25% of damage paid from MP', r.hpLost === 75 && r.mpLost === 25, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('mage', 'elemental_attunement');
    // separate targets: burn + chill on one enemy triggers the Anvil's Shatter reaction, which consumes the chill
    const a = window.__dummy(2, 0), b = window.__dummy(-2, 0);
    g.applyStatus(a, 'burn', 3); g.applyStatus(b, 'chill', 4);
    return [...a.statuses, ...b.statuses].map(s => `${s.type}:${s.turns}`).sort();
});
check('Elemental Attunement: burn and chill last 2 turns longer', JSON.stringify(r) === JSON.stringify(['burn:5', 'chill:6']), JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('mage', 'arcane_flow'); window.__dummy(1, 0, { hp: 1, maxHp: 1 });
    const mp = p.mp; window.__rand(0.5, () => g.useSkill2()); // Frost Nova, 15 MP
    return { spent: mp - p.mp };
});
check('Arcane Flow: a spell kill refunds 50% of its MP', r.spent === 8, JSON.stringify(r));

// ---------- Rogue ----------
r = await run(() => {
    const g = window.game; window.__setup('rogue', 'opportunist'); const e = window.__dummy(2, 0);
    const plain = window.__rand(0.5, () => g.applyDamageToEnemy(e, 100));
    g.applyStatus(e, 'poison', 3);
    const poisoned = window.__rand(0.5, () => g.applyDamageToEnemy(e, 100));
    return { plain, poisoned };
});
check('Opportunist: +20% vs poisoned or stunned', r.plain === 100 && r.poisoned === 120, JSON.stringify(r));

r = await run(() => {
    window.__setup('rogue', 'evasion');
    return { dodged: window.__meleeLoss(0.1), hit: window.__meleeLoss(0.5) };
});
check('Evasion: 15% to dodge an attack', r.dodged === 0 && r.hit > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('rogue', 'cutpurse');
    const gold = p.gold; g.itemsOnGround.push({ isGold: true, amount: 100, x: p.x, y: p.y }); g.pickupItem(g.itemsOnGround.length - 1);
    const pots = p.potions.hp + p.potions.mp;
    window.__dummy(2, 0, { hp: 0 }); window.__rand(0.05, () => g.checkEnemyDeaths());
    return { gold: p.gold - gold, potions: p.potions.hp + p.potions.mp - pots };
});
check('Cutpurse: +25% gold and a potion chance on kill', r.gold === 125 && r.potions === 1, JSON.stringify(r));

// ---------- Paladin ----------
r = await run(() => {
    const g = window.game; const p = window.__setup('paladin', 'aura_of_light'); p.hp = Math.floor(p.maxHp / 2);
    const hp = p.hp; g.postTurnSystems();
    return { gained: p.hp - hp, want: Math.max(1, Math.round(p.maxHp * 0.01)) };
});
check('Aura of Light: regenerate 1% max HP per turn', r.gained === r.want, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('paladin', 'retribution'); p.hp = 10;
    const e = window.__dummy(1, 0); const hp = p.hp; g.usePotion('hp');
    return { healed: p.hp - hp, lost: 100000 - e.hp };
});
check('Retribution: a heal deals 50% of the amount to an adjacent enemy', r.healed > 0 && r.lost === Math.floor(r.healed * 0.5), JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('paladin', 'devotion');
    return { lay: g.effectiveMpCost('lay_on_hands'), judg: g.effectiveMpCost('divine_judgment') };
});
check('Devotion: skill MP costs -25%', r.lay === 15 && r.judg === 23, JSON.stringify(r));

// ---------- Necromancer ----------
r = await run(() => {
    const g = window.game; const p = window.__setup('necromancer', 'soul_harvest'); p.mp = 0;
    window.__dummy(2, 0, { hp: 0 }); g.checkEnemyDeaths();
    return p.mp;
});
check('Soul Harvest: each kill restores 5 MP', r === 5, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('necromancer', 'bone_lord');
    g.useSkill(); g.player.skillCooldown = 0; g.player.mp = g.player.maxMp; g.useSkill();
    g.player.skillCooldown = 0; g.player.mp = g.player.maxMp; g.useSkill();
    return g.allies.filter(a => a.name === 'Raised Skeleton').length;
});
check('Bone Lord: Raise Skeleton keeps +1 skeleton (2 at once)', r === 2, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('necromancer', 'corpse_blast');
    window.__dummy(3, 0, { hp: 0, maxHp: 100 }); const b = window.__dummy(4, 0);
    window.__rand(0.5, () => g.checkEnemyDeaths());
    return 100000 - b.hp;
});
check("Corpse Blast: kills explode for 30% of the victim's max HP", r === 30, JSON.stringify(r));

// ---------- Ranger ----------
r = await run(() => {
    const g = window.game; window.__setup('ranger', 'eagle_eye'); const e5 = window.__dummy(5, 0);
    const with5 = g.canShootEnemy(e5);
    window.__setup('ranger', null); const f5 = window.__dummy(5, 0);
    return { with5, without5: g.canShootEnemy(f5), range: (window.__setup('ranger', 'eagle_eye', 5), g.getShotRange()) };
});
check('Eagle Eye: shot range 5 (Tier V: 6)', r.with5 === true && r.without5 === false && r.range === 6, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('ranger', 'kiting'); window.__dummy(2, 0);
    g.processAction(p.x - 1, p.y); // step away: distance 2 -> 3
    const ready = !!p.kiteReady;
    const e = g.enemies[0]; const pin = () => { e.x = p.x + 3; e.y = p.y; e.visualX = e.x; e.visualY = e.y; }; const lostKite = (() => { pin(); const h = e.hp; window.__rand(0.99, () => g.rangerShoot(e)); return h - e.hp; })();
    const lostPlain = (() => { pin(); const h = e.hp; window.__rand(0.99, () => g.rangerShoot(e)); return h - e.hp; })();
    return { ready, lostKite, lostPlain, consumed: !p.kiteReady };
});
check('Kiting: stepping away makes the next shot +30%', r.ready && r.consumed && near(r.lostKite, r.lostPlain * 1.3), JSON.stringify(r));

r = await run(() => {
    const g = window.game; const p = window.__setup('ranger', 'steady_aim');
    const still = g.getCritChance();
    g.processAction(p.x + 1, p.y);
    const moved = g.getCritChance();
    window.__setup('ranger', null);
    return { still, moved, base: g.getCritChance() };
});
check("Steady Aim: +20% crit if you didn't move last turn", r.still === r.base + 20 && r.moved === r.base, JSON.stringify(r));

// Passive triggers signal on the HUD
r = await run(() => {
    const g = window.game; window.__setup('warrior', 'bulwark');
    const before = (g.ui && window.__pulses) || 0; const labels = []; const o = g.spawnDamageNumber.bind(g);
    g.spawnDamageNumber = (x, y, t, c) => { labels.push(t); return o(x, y, t, c); };
    try { window.__meleeLoss(0.1); } finally { g.spawnDamageNumber = o; }
    return labels;
});
check('a passive trigger floats its label (BLOCK)', r.includes('BLOCK'), JSON.stringify(r));

// ---------- Phase 5 Task 4: a visible signal on the hero for every passive (spec 5.11) ----------
r = await run(async () => {
    const { PASSIVE_FX } = await import('/src/game/passives.js');
    const { SKILL_DB } = await import('/src/game/skillData.js');
    const want = Object.keys(SKILL_DB).filter(k => SKILL_DB[k].kind === 'passive');
    return { missing: want.filter(k => !(PASSIVE_FX && PASSIVE_FX[k] && PASSIVE_FX[k].color)), n: want.length };
});
check('PASSIVE_FX: a look and colour for all 18 passives', r.n === 18 && r.missing.length === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game, out = {};
    const shown = id => g.fxWorld.querySelectorAll(`.fx-passive.fx-passive--${id}`).length;
    const kill = (e, v = 0.99) => window.__rand(v, () => { e.hp = 0; g.checkEnemyDeaths(); });
    window.__setup('warrior', 'bulwark'); g.cancelVisuals(); window.__meleeLoss(0); out.bulwark = shown('bulwark');
    window.__setup('rogue', 'evasion'); g.cancelVisuals(); window.__meleeLoss(0); out.evasion = shown('evasion');
    window.__setup('mage', 'mana_shield'); g.cancelVisuals(); g.damagePlayer(20); out.mana_shield = shown('mana_shield');
    window.__setup('necromancer', 'soul_harvest'); g.cancelVisuals(); g.player.mp = 0; kill(window.__dummy(1, 0, { hp: 1 })); out.soul_harvest = shown('soul_harvest');
    window.__setup('warrior', 'unbreakable'); g.cancelVisuals(); g.player.hp = Math.floor(g.player.maxHp * 0.2); g.waitTurn(); out.unbreakable = shown('unbreakable');
    window.__setup('paladin', 'aura_of_light'); g.cancelVisuals(); g.player.hp = Math.floor(g.player.maxHp * 0.5); g.waitTurn(); out.aura_of_light = shown('aura_of_light');
    window.__setup('rogue', 'cutpurse'); g.cancelVisuals(); kill(window.__dummy(1, 0, { hp: 1 }), 0); out.cutpurse = shown('cutpurse');
    window.__setup('mage', 'arcane_flow'); g.cancelVisuals(); g.player.mp = 0; g.spellCast = { id: 'fireball', cost: 20, refunded: false }; kill(window.__dummy(1, 0, { hp: 1 })); g.spellCast = null; out.arcane_flow = shown('arcane_flow');
    return out;
});
check('8 passives each show their own effect on the hero when they trigger', Object.values(r).every(n => n >= 1), JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    window.__setup('paladin', 'aura_of_light'); g.cancelVisuals();
    let n = 0; const add = g.addWorldFX;
    g.addWorldFX = (m, l) => { if (m.includes('fx-passive--aura_of_light')) n++; return add.call(g, m, l); };
    const seq = [];
    for (let i = 0; i < 4; i++) { g.player.hp = Math.floor(g.player.maxHp * 0.5); g.waitTurn(); seq.push(n); }
    g.addWorldFX = add;
    return seq;
});
check('an always-on aura signals at most once every 3 turns', JSON.stringify(r) === '[1,1,1,2]', JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
