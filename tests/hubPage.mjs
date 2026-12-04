// Phase 4 Task 4: the Archon Hub page (spec 5.9 layout). Dev server :5173.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv.slice(2).find(a => a.startsWith('http')) || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);
const cols = sel => run(s => { const el = document.querySelector(s); return el ? getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length : 0; }, sel);

const openHub = async () => {
    await run(() => { const g = window.game; g.settings.showHowToPlay = false; g.ui.closeAllModals(); g.ui.navigate('title'); g.ui.navigate('hub'); });
    await page.waitForSelector('.hub-stats', { timeout: 5000 }).catch(() => {});
};
await run(() => { const g = window.game; g.meta.souls = 200; g.meta.skills.chain_lightning = 0; g.meta.skills.blink = 0; g.saveMeta(); });
await openHub();

let r = await run(() => document.querySelectorAll('.hub-stats .upgrade[data-upgrade]').length);
check('Stat Upgrades: 8 cards', r === 8, String(r));
check('Stat grid: 4 columns on desktop', await cols('.hub-stats .upgrade-list') === 4, String(await cols('.hub-stats .upgrade-list')));

const hasTab = await page.$('.hub-skills [role=tab][data-class="mage"]');
if (hasTab) await page.click('.hub-skills [role=tab][data-class="mage"]');
r = await run(() => {
    const kinds = k => document.querySelectorAll(`.hub-skills .skill-card[data-kind="${k}"]`).length;
    return { passive: kinds('passive'), active: kinds('active'), ultimate: kinds('ultimate'), tabs: document.querySelectorAll('.hub-skills [role=tab]').length };
});
check('Skills: 6 class tabs; Mage shows 3 passives, 4 actives, 1 ultimate', r.tabs === 6 && r.passive === 3 && r.active === 4 && r.ultimate === 1, JSON.stringify(r));

if (await page.$('.skill-card[data-skill="blink"]')) await page.hover('.skill-card[data-skill="blink"]');
r = await run(() => (document.querySelector('.hub-preview') || {}).textContent || '');
check('preview shows what the next tier changes', /Unlock: Teleport 3 tiles/.test(r), r);

const buy = await page.$('.skill-card[data-skill="chain_lightning"] [data-buy]');
if (buy) await buy.click();
r = await run(() => {
    const c = document.querySelector('.skill-card[data-skill="chain_lightning"]');
    return { tier: window.game.meta.skills.chain_lightning, souls: window.game.meta.souls,
        upgrade: !!(c && c.querySelector('[data-upgrade-skill]')), pips: c ? c.querySelectorAll('.pip--on').length : -1 };
});
check('Buy unlocks the skill: button becomes Upgrade, 1 pip lit', r.tier === 1 && r.souls === 0 && r.upgrade && r.pips === 1, JSON.stringify(r));

r = await run(() => {
    const c = document.querySelector('.skill-card[data-skill="fireball"]');
    return c ? { text: c.textContent, pips: c.querySelectorAll('.pip--on').length } : null;
});
check('a starter skill shows as owned at its tier', !!r && r.pips >= 1 && !/Buy/.test(r.text), JSON.stringify(r));

// Keyboard: Tab reaches a Buy button
await run(() => { window.game.meta.souls = 500; window.game.saveMeta(); });
await page.focus('body');
let reached = false;
for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await run(() => !!(document.activeElement && document.activeElement.matches('[data-buy], [data-upgrade-skill]')));
}
check('keyboard: Tab reaches a skill Buy/Upgrade button', reached);

// Phone
await page.setViewportSize({ width: 360, height: 740 });
await openHub();
r = await run(() => ({ sw: document.documentElement.scrollWidth }));
check('360 px wide: no horizontal overflow', r.sw <= 360, JSON.stringify(r));
check('Stat grid: 2 columns on phones', await cols('.hub-stats .upgrade-list') === 2, String(await cols('.hub-stats .upgrade-list')));
if (process.argv.includes('--shots')) {
    await page.screenshot({ path: process.argv[process.argv.indexOf('--shots') + 1] + '/hub-phone.png', fullPage: true });
    await page.setViewportSize({ width: 1280, height: 800 }); await openHub();
    await page.screenshot({ path: process.argv[process.argv.indexOf('--shots') + 1] + '/hub-desktop.png', fullPage: true });
}

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
