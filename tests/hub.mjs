// Phase 4: Archon Hub upgrades, soul income and the skill shop (spec 5.6, 5.8, 5.9). Dev server :5173.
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
    window.__ranks = (v) => { ['vitality', 'power', 'fortune', 'ironSkin', 'arcaneWell', 'scholar', 'awakening', 'provisioner'].forEach(k => { g.meta[k] = typeof v === 'number' ? v : (v[k] || 0); }); };
    window.__snap = () => {
        const p = g.player;
        g.itemsOnGround = []; g.dropGoldAt(p.x, p.y, 100);
        return { hp: p.maxHp, mp: p.maxMp, atk: g.getPlayerAttack(), def: g.getPlayerDefense(), potions: p.potions.hp, s3: g.getSlotUnlockLevel(2), ult: g.getSlotUnlockLevel('ult'), gold: g.itemsOnGround[0].amount };
    };
    window.__start = (cls = 'warrior') => { g.startGame(cls); g.ui.closeAllModals(); g.transition = null; return g.player; };
});

// ---------- Task 1: stat upgrades ----------
let r = await run(() => {
    const g = window.game;
    window.__ranks(0); window.__start(); const base = window.__snap();
    window.__ranks({ ironSkin: 2, arcaneWell: 3, provisioner: 2, awakening: 3 }); window.__start(); const up = window.__snap();
    return { base, up };
});
check('Iron Skin +3 DEF and Arcane Well +10 max MP per rank', r.up.def - r.base.def === 6 && r.up.mp - r.base.mp === 30, JSON.stringify(r));
check('Provisioner: +1 starting HP potion per rank', r.up.potions === r.base.potions + 2, JSON.stringify(r));
check('Early Awakening rank 3: slot 3 at Lv 4, Ultimate at Lv 7', r.up.s3 === 4 && r.up.ult === 7, JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    window.__ranks({ scholar: 4 }); window.__start();
    const before = g.player.xp; const granted = g.grantXp ? g.grantXp(100) : -1;
    return { granted, gained: g.player.xp - before };
});
check("Scholar's Insight: +5% XP per rank", r.granted === 120 && r.gained === 120, JSON.stringify(r));

r = await run(async () => {
    const g = window.game;
    const { TRIALS_DB } = await import('/src/game/data.js');
    const id = TRIALS_DB[0].id;
    const trial = (ranks) => { window.__ranks(ranks); g.startTrial(id); g.ui.closeAllModals(); g.transition = null; const s = window.__snap(); const b = g.player.xp; if (g.grantXp) g.grantXp(100); s.xp = g.player.xp - b; return s; };
    const zero = trial(0);
    const maxed = trial({ vitality: 10, power: 10, fortune: 10, ironSkin: 10, arcaneWell: 10, scholar: 10, awakening: 3, provisioner: 3 });
    g.trialMode = false; g.trialId = null;
    return { zero, maxed };
});
check('an Archon Trial ignores every hub rank', JSON.stringify(r.zero) === JSON.stringify(r.maxed), JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    ['ironSkin', 'arcaneWell', 'scholar', 'awakening', 'provisioner'].forEach(k => { delete g.meta[k]; });
    window.__start();
    const s = window.__snap();
    return { s, costs: g.getHubUpgradeCost ? ['ironSkin', 'arcaneWell', 'scholar', 'awakening', 'provisioner'].map(id => g.getHubUpgradeCost({ id, baseCost: 20 })) : [] };
});
check('a pre-Phase-4 profile (no new fields) gives finite stats and costs', Object.values(r.s).every(Number.isFinite) && r.costs.every(Number.isFinite), JSON.stringify(r));

// ---------- Task 2: soul income ----------
r = await run(() => {
    const g = window.game;
    if (!g.computeRunSouls) return { missing: true };
    g.trialMode = false;
    const normal = g.computeRunSouls({ depth: 10, lvl: 11, gold: 200, mutatorBonus: 1 });
    g.trialMode = true; const trial = g.computeRunSouls({ depth: 10, lvl: 11, gold: 200, mutatorBonus: 1 }); g.trialMode = false;
    return { normal, trial, rush0: g.computeBossRushSouls(10, 0), rush2: g.computeBossRushSouls(10, 2) };
});
check('souls: depth ×5 (+lvl ×2 + gold ×0.05)', r.normal === 82 && r.trial === 0, JSON.stringify(r));
check('Boss Rush souls: 60 + lvl ×5, ascension ×1.5 per tier', r.rush0 === 110 && r.rush2 === 220, JSON.stringify(r));

// ---------- Task 3: skill shop and tiers ----------
r = await run(() => {
    const g = window.game;
    if (!g.buySkill) return { missing: true };
    const m = g.meta; const tierOf = id => m.skills[id] || 0;
    const out = {};
    m.skills.whirlwind = 0; m.souls = 200;
    out.price = g.skillShopCost('whirlwind');
    out.bought = g.buySkill('whirlwind'); out.afterBuy = [m.souls, tierOf('whirlwind')];
    m.souls = 40; out.upCost = g.skillShopCost('whirlwind');
    out.upgraded = g.upgradeSkill('whirlwind'); out.afterUp = [m.souls, tierOf('whirlwind')];
    // refusals
    m.skills.charge = 0; m.souls = 199; out.poor = [g.buySkill('charge'), m.souls, tierOf('charge')];
    m.souls = 999; out.unowned = [g.upgradeSkill('charge'), m.souls, tierOf('charge')];
    m.skills.whirlwind = 5; out.maxed = [g.upgradeSkill('whirlwind'), m.souls, tierOf('whirlwind'), g.skillShopCost('whirlwind')];
    out.rebuy = [g.buySkill('shield_slam'), m.souls, tierOf('shield_slam')];
    out.badId = [g.buySkill('nope'), g.upgradeSkill('nope'), m.souls];
    return out;
});
check('buy a skill: costs its price, owned at Tier I', r.price === 200 && r.bought === true && r.afterBuy[0] === 0 && r.afterBuy[1] === 1, JSON.stringify(r));
check('upgrade a skill: Tier II costs 40', r.upCost === 40 && r.upgraded === true && r.afterUp[0] === 0 && r.afterUp[1] === 2, JSON.stringify(r));
check('refusals spend nothing: too poor, unowned, maxed, starter re-buy, unknown id',
    JSON.stringify(r.poor) === '[false,199,0]' && JSON.stringify(r.unowned) === '[false,999,0]' &&
    JSON.stringify(r.maxed) === '[false,999,5,null]' && JSON.stringify(r.rebuy) === '[false,999,1]' && JSON.stringify(r.badId) === '[false,false,999]', JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    if (!g.upgradeSkill) return { missing: true };
    g.meta.skills.shield_slam = 1; g.meta.lastLoadout = {}; window.__start('warrior');
    const before = g.loadout.tiers.shield_slam;
    g.meta.souls = 999; const ok = g.upgradeSkill('shield_slam');
    return { ok, before, during: g.loadout.tiers.shield_slam, owned: g.meta.skills.shield_slam };
});
check("upgrading in the hub doesn't change a run in progress", r.ok === true && r.before === 1 && r.during === 1 && r.owned === 2, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
