// Companions phase 1, Task 3: menagerie meta state and Hub purchases. Dev server :5173.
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

// Fresh meta defaults
let r = await run(() => {
    const g = window.game;
    localStorage.removeItem('archonDescent_meta');
    g.meta = g.loadMeta();
    return { wolf: g.companionState && g.companionState('wolf'), drake: g.companionState && g.companionState('drake'), slots: g.meta.partySlots, party: g.meta.party, gear: g.meta.companionGear, arsenal: g.meta.arsenal, ult: g.settings.manualCompanionUlt };
});
check('fresh meta: wolf unlocked tier 1', r.wolf && r.wolf.unlocked && r.wolf.tier === 1, JSON.stringify(r));
check('fresh meta: drake locked', r.drake && !r.drake.unlocked && r.drake.tier === 0, JSON.stringify(r));
check('fresh meta: 1 slot, party [wolf]', r.slots === 1 && JSON.stringify(r.party) === '["wolf"]', JSON.stringify(r));
check('fresh meta: empty gear/arsenal, manualCompanionUlt false', JSON.stringify(r.gear) === '{}' && JSON.stringify(r.arsenal) === '{}' && r.ult === false, JSON.stringify(r));

// Companion purchases
r = await run(() => {
    const g = window.game;
    g.meta.souls = 0;
    const poor = g.unlockCompanion('drake');
    const poorSouls = g.meta.souls;
    g.meta.souls = 500;
    const ok = g.unlockCompanion('drake');
    return { poor, poorSouls, ok, souls: g.meta.souls, drake: g.companionState('drake') };
});
check('unlockCompanion fails with 0 souls', r.poor === false && r.poorSouls === 0, JSON.stringify(r));
check('unlockCompanion drake costs 120', r.ok === true && r.souls === 380 && r.drake.unlocked && r.drake.tier === 1, JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    g.meta.souls = 1000;
    const a = g.upgradeCompanion('wolf');
    const t2 = g.companionState('wolf').tier; const s2 = g.meta.souls;
    g.upgradeCompanion('wolf'); g.upgradeCompanion('wolf'); g.upgradeCompanion('wolf');
    const t5 = g.companionState('wolf').tier;
    const s5 = g.meta.souls;
    const over = g.upgradeCompanion('wolf');
    return { a, t2, s2, t5, s5, over, after: g.meta.souls };
});
check('upgradeCompanion wolf tier 1->2 costs 20', r.a && r.t2 === 2 && r.s2 === 980, JSON.stringify(r));
check('upgradeCompanion caps at tier 5', r.t5 === 5 && r.over === false && r.after === r.s5, JSON.stringify(r));

// Party slots
r = await run(() => {
    const g = window.game;
    g.meta.souls = 1000;
    const ok = g.buyPartySlot();
    const res = g.setParty(['wolf', 'drake', 'drake', 'ghost']);
    return { ok, souls: g.meta.souls, slots: g.meta.partySlots, res, party: g.meta.party };
});
check('buyPartySlot costs 150 -> 2 slots', r.ok && r.souls === 850 && r.slots === 2, JSON.stringify(r));
check('setParty dedupes and drops unknown', r.res === true && JSON.stringify(r.party) === '["wolf","drake"]', JSON.stringify(r));

// Gear and arsenal
r = await run(() => {
    const g = window.game;
    g.meta.souls = 2000;
    const u = g.unlockGear('frostfang_bite');
    const t1 = g.meta.companionGear.frostfang_bite;
    const up = g.upgradeGear('frostfang_bite');
    const t2 = g.meta.companionGear.frostfang_bite;
    const a = g.unlockArsenal('cinderjaw_greataxe');
    const at = g.meta.arsenal.cinderjaw_greataxe;
    const au = g.upgradeArsenal('cinderjaw_greataxe');
    const bad = g.unlockGear('nope');
    return { u, t1, up, t2, a, at, au, at2: g.meta.arsenal.cinderjaw_greataxe, bad };
});
check('unlockGear then upgradeGear', r.u && r.t1 === 1 && r.up && r.t2 === 2, JSON.stringify(r));
check('unlockArsenal then upgradeArsenal', r.a && r.at === 1 && r.au && r.at2 === 2, JSON.stringify(r));
check('unknown gear id rejected', r.bad === false, JSON.stringify(r));

// Migration of an old meta
r = await run(() => {
    const g = window.game;
    localStorage.setItem('archonDescent_meta', JSON.stringify({ metaVersion: 2, souls: 7 }));
    g.meta = g.loadMeta();
    const a = g.meta;
    g.meta.companions.drake = { unlocked: true };
    const b = g.loadMeta();
    return { souls: a.souls, companions: a.companions, slots: a.partySlots, party: a.party, gear: a.companionGear, arsenal: a.arsenal, fresh: !b.companions.drake };
});
check('old meta migrates to defaults', r.souls === 7 && r.companions.wolf.unlocked && r.slots === 1 && JSON.stringify(r.party) === '["wolf"]' && JSON.stringify(r.gear) === '{}' && JSON.stringify(r.arsenal) === '{}', JSON.stringify(r));
check('defaults are fresh objects per load', r.fresh, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('; '));
await run(() => localStorage.removeItem('archonDescent_meta'));
await browser.close();
process.exit(failed ? 1 : 0);
