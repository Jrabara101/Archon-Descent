// Companions Phase 1 Task 8: Hub Menagerie and Arsenal UI. Dev server :5173.
import { chromium } from 'playwright-core';

const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv.slice(2).find(a => a.startsWith('http')) || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);
const openHub = async () => {
    await run(() => { const g = window.game; g.settings.showHowToPlay = false; g.ui.closeAllModals(); g.ui.navigate('title'); g.ui.navigate('hub'); });
    await page.waitForSelector('.hub-menagerie', { timeout: 5000 }).catch(() => {});
};

await run(() => {
    const g = window.game;
    Object.assign(g.meta, { souls: 1000, companions: { wolf: { unlocked: true, tier: 1, bondXp: 0 } }, partySlots: 1, party: ['wolf'], companionGear: {}, arsenal: {} });
    g.saveMeta();
});
await openHub();

let r = await run(() => ({ cards: document.querySelectorAll('.hub-menagerie [data-companion]').length, drake: !!document.querySelector('[data-companion="drake"]') }));
check('Menagerie: a card per companion, drake present', r.cards === 2 && r.drake, JSON.stringify(r));
r = await run(() => (document.querySelector('.hub-menagerie .party-strip') || {}).textContent || '');
check('Party strip shows Party 1/2 (slots capped at the companion count) and the slot cost', /Party 1\/2/.test(r) && /150/.test(r), r);
r = await run(() => (document.querySelector('[data-companion="drake"]') || {}).textContent || '');
check('locked drake card shows its cost, role, stats, texts, food', /120/.test(r) && /Hoarding brawler/.test(r) && /\+15%|Hoard/.test(r) && /Charred Boar/.test(r) && /HP/.test(r) && /CRIT/.test(r), r);

await page.click('[data-companion="drake"] [data-unlock]');
r = await run(() => ({ souls: window.game.meta.souls, un: window.game.companionState('drake').unlocked }));
check('Unlock spends 120', r.souls === 880 && r.un, JSON.stringify(r));

await page.click('.party-strip [data-buy-slot]');
r = await run(() => ({ slots: window.game.meta.partySlots, souls: window.game.meta.souls }));
check('Buying slot 2 spends 150', r.slots === 2 && r.souls === 730, JSON.stringify(r));
await page.waitForTimeout(200);
r = await run(() => {
    const g = window.game;
    const strip = document.querySelector('.hub-menagerie .party-strip');
    const ok = g.buyPartySlot();
    return { button: !!strip.querySelector('[data-buy-slot]'), text: strip.textContent, ok, slots: g.meta.partySlots, souls: g.meta.souls };
});
check('FIX at 2 slots (= companion count) no buy button is shown', !r.button && /All slots open/.test(r.text), JSON.stringify(r));
check('FIX buyPartySlot fails at the cap and souls are unchanged', r.ok === false && r.slots === 2 && r.souls === 730, JSON.stringify(r));

await page.click('[data-companion="drake"] [data-party-toggle]');
r = await run(() => window.game.meta.party);
check('Toggling In party gives [wolf, drake]', JSON.stringify(r) === '["wolf","drake"]', JSON.stringify(r));

await page.click('[data-companion="drake"] [data-party-toggle]');
r = await run(() => window.game.meta.party);
check('Toggling again removes drake', JSON.stringify(r) === '["wolf"]', JSON.stringify(r));

await page.click('[data-companion="wolf"] [data-upgrade-companion]');
r = await run(() => window.game.companionState('wolf').tier);
check('Upgrade companion raises tier', r === 2, String(r));

await page.click('[data-companion="wolf"] summary');
r = await run(() => document.querySelectorAll('[data-companion="wolf"] [data-gear]').length);
check('Wolf Gear lists 10 items', r === 10, String(r));
await page.click('[data-companion="wolf"] [data-gear] [data-unlock-gear]');
r = await run(() => Object.values(window.game.meta.companionGear));
check('Unlocking a gear item sets tier 1', r.length === 1 && r[0] === 1, JSON.stringify(r));

r = await run(() => ({ items: document.querySelectorAll('.hub-arsenal [data-arsenal]').length, tabs: document.querySelectorAll('.hub-arsenal [role=tab]').length }));
check('Arsenal Warrior lists 5 items, 6 tabs', r.items === 5 && r.tabs === 6, JSON.stringify(r));
await page.click('.hub-arsenal [data-arsenal] [data-unlock-arsenal]');
r = await run(() => Object.values(window.game.meta.arsenal));
check('Unlocking an arsenal item sets tier 1', r.length === 1 && r[0] === 1, JSON.stringify(r));
await page.click('.hub-arsenal [role=tab][data-class="mage"]');
r = await run(() => ({ items: document.querySelectorAll('.hub-arsenal [data-arsenal]').length, txt: document.querySelector('.hub-arsenal').textContent }));
check('Other classes say Coming soon', r.items === 0 && /Coming soon/.test(r.txt), JSON.stringify(r));
await page.click('.hub-arsenal [role=tab][data-class="warrior"]');

check('buttons use aria-disabled, never disabled', await run(() => document.querySelectorAll('.hub-menagerie button[disabled], .hub-arsenal button[disabled]').length) === 0);

if (SHOTS) {
    await page.locator('.hub-menagerie').scrollIntoViewIfNeeded();
    await page.screenshot({ path: SHOTS + '/menagerie-desktop.png', fullPage: true });
}
await page.setViewportSize({ width: 360, height: 740 });
await openHub();
r = await run(() => document.documentElement.scrollWidth);
check('360 px wide: no horizontal overflow', r <= 360, String(r));
if (SHOTS) {
    await page.click('[data-companion="wolf"] summary').catch(() => {});
    await page.screenshot({ path: SHOTS + '/menagerie-phone.png', fullPage: true });
}

await openHub();
await page.goto('http://localhost:5173/').catch(() => {});
await page.waitForFunction(() => !!window.game);
await run(() => { const g = window.game; g.settings.showHowToPlay = false; g.ui.closeAllModals(); g.ui.navigate('title'); g.ui.navigate('settings'); });
await page.waitForSelector('#set-manual-ult', { timeout: 5000 }).catch(() => {});
await page.click('#set-manual-ult').catch(() => {});
r = await run(() => window.game.settings.manualCompanionUlt);
check('Settings toggle sets manualCompanionUlt', r === true, String(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
