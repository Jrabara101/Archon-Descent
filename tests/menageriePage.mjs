// Companions Phase 1 Task 8: Hub Menagerie and Arsenal UI. Dev server :5173.
import { launchBrowser } from './browser.mjs';

const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const URL = process.argv.slice(2).find(a => a.startsWith('http')) || 'http://localhost:5173/';
await page.goto(URL);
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
    Object.assign(g.meta, { souls: 4000, companions: { wolf: { unlocked: true, tier: 1, bondXp: 0 } }, partySlots: 1, party: ['wolf'], companionGear: {}, arsenal: {} });
    g.saveMeta();
});
await openHub();

let r = await run(() => {
    const cards = [...document.querySelectorAll('.hub-menagerie [data-companion]')];
    const ids = cards.map(el => el.getAttribute('data-companion'));
    const complete = cards.every(el => {
        const stats = el.querySelectorAll('.companion-stats dt').length === 5;
        const ab = el.querySelectorAll('.companion-abilities li').length === 2 && el.querySelectorAll('[data-comp-skill] svg').length === 3;
        return stats && ab;
    });
    const gridCols = getComputedStyle(document.querySelector('.menagerie-grid')).gridTemplateColumns.split(' ').length;
    return { cards: cards.length, ids, complete, gridCols };
});
check('Menagerie: all 19 companion cards render with stats row and passive/skill/ultimate texts',
    r.cards === 19 && r.complete && ['wolf', 'drake', 'golem', 'wisp', 'nyx', 'moth', 'corvus', 'chompers', 'sporeling', 'rattles', 'cogwick', 'owl', 'turtle', 'toad', 'stag', 'quill', 'stormwing', 'sanguine', 'voidling'].every(id => r.ids.includes(id)), JSON.stringify(r));
check('Menagerie desktop (>1000px) uses 3-column responsive grid', r.gridCols === 3, JSON.stringify(r));

r = await run(() => (document.querySelector('.hub-menagerie .party-strip') || {}).textContent || '');
check('Party strip shows Party 1/5 and the slot 2 cost (150)', /Party 1\/5/.test(r) && /150/.test(r), r);
r = await run(() => (document.querySelector('[data-companion="drake"]') || {}).textContent || '');
check('locked drake card shows its cost, role, stats, texts, food', /120/.test(r) && /Hoarding brawler/.test(r) && /\+15%|Hoard/.test(r) && /Charred Boar/.test(r) && /HP/.test(r) && /CRIT/.test(r), r);

await page.click('[data-companion="drake"] [data-unlock]');
r = await run(() => ({ souls: window.game.meta.souls, un: window.game.companionState('drake').unlocked }));
check('Unlock spends 120', r.souls === 3880 && r.un, JSON.stringify(r));

// Buy slots 2, 3, 4, 5 (150 + 300 + 500 + 800 = 1750)
for (const wantSlot of [2, 3, 4, 5]) {
    await page.click('.party-strip [data-buy-slot]');
    await page.waitForTimeout(100);
}
r = await run(() => {
    const g = window.game;
    const strip = document.querySelector('.hub-menagerie .party-strip');
    const ok = g.buyPartySlot();
    return { button: !!strip.querySelector('[data-buy-slot]'), text: strip.textContent, ok, slots: g.meta.partySlots, souls: g.meta.souls };
});
check('Buying slots up to 5 works and shows All slots open at 5', r.slots === 5 && !r.button && /All slots open/.test(r.text) && r.souls === 2130, JSON.stringify(r));
check('buyPartySlot fails at cap 5 and souls are unchanged', r.ok === false && r.slots === 5 && r.souls === 2130, JSON.stringify(r));

// Unlock 3 more companions and set a party of 5
for (const cid of ['golem', 'wisp', 'nyx']) {
    await page.click(`[data-companion="${cid}"] [data-unlock]`);
    await page.waitForTimeout(80);
}
for (const cid of ['drake', 'golem', 'wisp', 'nyx']) {
    await page.click(`[data-companion="${cid}"] [data-party-toggle]`);
    await page.waitForTimeout(80);
}
r = await run(() => window.game.meta.party);
check('A party of 5 can be set', r.length === 5 && JSON.stringify(r) === '["wolf","drake","golem","wisp","nyx"]', JSON.stringify(r));

await page.click('[data-companion="drake"] [data-party-toggle]');
r = await run(() => window.game.meta.party);
check('Toggling removes drake from party', !r.includes('drake') && r.length === 4, JSON.stringify(r));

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
check('Mage Arsenal lists 5 items with no Coming soon', r.items === 5 && !/Coming soon/.test(r.txt), JSON.stringify(r));
await page.click('.hub-arsenal [data-arsenal="ashwood_staff"] [data-unlock-arsenal]');
r = await run(() => window.game.meta.arsenal.ashwood_staff);
check('Unlocking a Mage arsenal item sets tier 1', r === 1, String(r));
const allClassCounts = {};
for (const cls of ['warrior', 'paladin', 'mage', 'rogue', 'necromancer', 'ranger']) {
    await page.click(`.hub-arsenal [role=tab][data-class="${cls}"]`);
    allClassCounts[cls] = await run(() => ({
        n: document.querySelectorAll('.hub-arsenal [data-arsenal]').length,
        soon: /Coming soon/.test(document.querySelector('.hub-arsenal').textContent)
    }));
}
check('All 6 Arsenal tabs list 5 items each with zero Coming soon placeholders',
    Object.values(allClassCounts).every(x => x.n === 5 && !x.soon), JSON.stringify(allClassCounts));
await page.click('.hub-arsenal [role=tab][data-class="warrior"]');

check('buttons use aria-disabled, never disabled', await run(() => document.querySelectorAll('.hub-menagerie button[disabled], .hub-arsenal button[disabled]').length) === 0);

// Tablet 800px: 2 columns
{   // filters: All / Owned / Locked, with counts that follow a purchase
    const cards = () => page.locator('.hub-menagerie [data-companion]').count(), f = id => page.locator(`[data-menag-filter="${id}"]`);
    const owned = await run(() => ['wolf', 'drake', 'golem', 'wisp', 'nyx', 'moth', 'corvus', 'chompers', 'sporeling', 'rattles', 'cogwick', 'owl', 'turtle', 'toad', 'stag', 'quill', 'stormwing', 'sanguine', 'voidling'].filter(id => window.game.companionState(id).unlocked).length);
    const n = [await cards()]; await f('owned').click(); n.push(await cards()); await f('locked').click(); n.push(await cards());
    await run(() => { window.game.meta.souls = 5000; window.game.unlockCompanion('voidling'); }); await page.waitForTimeout(100); n.push(await cards());
    const text = await f('owned').innerText(), pressed = await f('locked').getAttribute('aria-pressed'); await f('all').click(); n.push(await cards());
    check('Menagerie filters show all, owned and locked companions', JSON.stringify(n) === JSON.stringify([19, owned, 19 - owned, 18 - owned, 19]) && text.includes(String(owned + 1)) && pressed === 'true', JSON.stringify([n, owned, text, pressed]));
}
await page.setViewportSize({ width: 800, height: 800 });
await page.waitForTimeout(150);
r = await run(() => getComputedStyle(document.querySelector('.menagerie-grid')).gridTemplateColumns.split(' ').length);
check('Menagerie tablet (800px) uses 2-column grid', r === 2, String(r));

await page.setViewportSize({ width: 1280, height: 800 });
if (SHOTS) {
    await page.locator('.hub-menagerie').scrollIntoViewIfNeeded();
    await page.screenshot({ path: SHOTS + '/menagerie-desktop.png', fullPage: true });
}
await page.setViewportSize({ width: 360, height: 740 });
await openHub();
r = await run(() => {
    const cards = [...document.querySelectorAll('.hub-menagerie [data-companion]')];
    const gridCols = getComputedStyle(document.querySelector('.menagerie-grid')).gridTemplateColumns.split(' ').length;
    const buttons = [...document.querySelectorAll('.hub-menagerie [data-companion] [data-unlock], .hub-menagerie [data-companion] [data-upgrade-companion]')];
    const allInViewportWidth = buttons.every(b => { const rect = b.getBoundingClientRect(); return rect.width > 0 && rect.left >= 0 && rect.right <= 360.5; });
    const allMaxLv50 = cards.length === 19 && cards.every(el => /Max Lv 50/.test(el.textContent));
    return { sw: document.documentElement.scrollWidth, gridCols, btnCount: buttons.length, allInViewportWidth, allMaxLv50 };
});
check('360 px wide: 1 column, no horizontal overflow, all 19 unlock/upgrade buttons reachable, Max Lv 50 shown',
    r.sw <= 360 && r.gridCols === 1 && r.btnCount === 19 && r.allInViewportWidth && r.allMaxLv50, JSON.stringify(r));
if (SHOTS) {
    await page.click('[data-companion="wolf"] summary').catch(() => {});
    await page.screenshot({ path: SHOTS + '/menagerie-phone.png', fullPage: true });
}

await openHub();
await page.goto(URL).catch(() => {});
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
