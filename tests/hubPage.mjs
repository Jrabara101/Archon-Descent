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

// ---------- Final review fixes ----------
// I1: Class Select bars show the real level-1 stats including every hub rank
await page.setViewportSize({ width: 1280, height: 800 });
await run(() => { const g = window.game; Object.assign(g.meta, { vitality: 2, power: 3, ironSkin: 3, arcaneWell: 2 }); g.trialMode = false; g.saveMeta(); g.ui.closeAllModals(); g.ui.navigate('classes'); });
await page.waitForSelector('.class-detail__stats', { timeout: 5000 });
await page.click('.slab[aria-label^="Warrior"]').catch(() => {});
r = await run(async () => {
    const { derivePlayerStats } = await import('/src/game/progression.js');
    const want = derivePlayerStats({ classType: 'warrior', level: 1, hub: { vitality: 2, power: 3, ironSkin: 3, arcaneWell: 2 } });
    const bars = Object.fromEntries([...document.querySelectorAll('.class-detail__stats .statbar')].map(b => [b.querySelector('.statbar__label').textContent, Number(b.querySelector('.statbar__val').textContent)]));
    return { bars, want: { HP: want.maxHp, MP: want.maxMp, ATK: want.atk, DEF: want.def } };
});
check('Class Select bars match derived level-1 stats with hub ranks', JSON.stringify(r.bars) === JSON.stringify(r.want), JSON.stringify(r));
r = await run(async () => {
    const m = await import('/src/game/skillData.js');
    const kit = m.starterKit('warrior');
    const items = [...document.querySelectorAll('.class-detail .ability-list li')].map(li => li.textContent);
    return { items, passive: m.SKILL_DB[kit.passive].name };
});
check('Class Select abilities show the starting kit, passive included (spec 5.13)', r.items.some(t => t.includes(r.passive)) && r.items.length === 4, JSON.stringify(r));
await run(() => { const g = window.game; Object.assign(g.meta, { vitality: 0, power: 0, ironSkin: 0, arcaneWell: 0 }); g.saveMeta(); });

// I2: keyboard reaches an unaffordable skill and the preview follows; focus survives a purchase
await run(() => { const g = window.game; g.meta.souls = 0; g.meta.skills.blink = 0; g.meta.skills.charge = 0; g.saveMeta(); });
await openHub();
await page.click('.hub-skills [role=tab][data-class="mage"]');
await page.mouse.move(1, 1); // keep the pointer off the cards so hover doesn't steer the preview
await page.focus('.hub-skills [role=tab][data-class="mage"]');
let seen = false;
for (let i = 0; i < 40 && !seen; i++) {
    await page.keyboard.press('Tab');
    seen = await run(() => { const a = document.activeElement; return !!(a && a.closest && a.closest('.skill-card[data-skill="blink"]')); });
}
r = await run(() => (document.querySelector('.hub-preview') || {}).textContent || '');
check('keyboard: Tab reaches an unaffordable skill and the preview shows it', seen && /Unlock: Teleport 3 tiles/.test(r), JSON.stringify({ seen, r }));

await run(() => { const g = window.game; g.meta.souls = 200; g.saveMeta(); });
await page.click('.hub-skills [role=tab][data-class="warrior"]');
await page.focus('.skill-card[data-skill="charge"] [data-buy]');
await page.keyboard.press('Enter');
r = await run(() => { const a = document.activeElement; return { owned: window.game.meta.skills.charge, onBody: a === document.body, inCard: !!(a && a.closest && a.closest('.skill-card[data-skill="charge"]')) }; });
check('focus stays on the card after a purchase leaves you short', r.owned === 1 && !r.onBody && r.inCard, JSON.stringify(r));

// I3: the preview is not a live region; each action button describes its next tier
r = await run(() => {
    const live = document.querySelector('.hub-preview').getAttribute('aria-live');
    const btn = document.querySelector('.skill-card[data-skill="whirlwind"] .btn');
    const ids = (btn.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    return { live, desc: ids.map(id => (document.getElementById(id) || {}).textContent || '').join(' ') };
});
check('preview is not aria-live; buttons carry a short next-tier description', !r.live && /Unlock|Tier/.test(r.desc), JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
