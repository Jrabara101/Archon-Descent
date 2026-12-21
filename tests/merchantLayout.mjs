// Merchant Camp sectioned layout tests (Tasks 1-3). Dev server: http://localhost:5173/
import { launchBrowser } from './browser.mjs';

const URL = process.argv[2] || 'http://localhost:5173/';
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });

let failed = 0;
const check = (name, ok, detail = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`);
    if (!ok) failed++;
};
const run = (fn, arg) => page.evaluate(fn, arg).catch(e => ({ __err: e.message.split('\n')[0] }));

async function openPlay(pg, { party = ['wolf', 'golem'], level = 4, gold = 600 } = {}) {
    await pg.evaluate(({ party, level, gold }) => {
        const g = window.game;
        g.settings.showHowToPlay = false;
        for (const id of party) {
            g.meta.companions[id] = { unlocked: true, tier: 1, bondXp: 0 };
        }
        g.meta.partySlots = Math.max(1, party.length);
        g.meta.party = party;
        g.meta.companionGear = { ...g.meta.companionGear, frostfang_bite: 2, bloodmoon_claws: 1 };
        g.meta.arsenal = { ...g.meta.arsenal, cinderjaw_greataxe: 2, oathbreaker_sword: 1 };
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = level;
        g.runSeed = 31;
        g.shopOffer = null;
        g.player.gold = gold;
        g.enemies = [];
        g.ui.navigate && g.ui.navigate('play');
        g.emitHud();
    }, { party, level, gold });
    await pg.waitForTimeout(250);
}

try {
    // ================= Task 1: Section structure, cards and sticky bar =================
    await openPlay(page, { party: ['wolf', 'golem'], level: 4, gold: 600 });
    await run(() => { window.game.openShop(); return true; });
    await page.waitForTimeout(300);

    let r = await run(() => ({
        ids: [...document.querySelectorAll('[data-shop-section]')].map(s => s.dataset.shopSection),
        titles: [...document.querySelectorAll('.shop-sec__title')].map(h => h.textContent.trim()),
        chips: [...document.querySelectorAll('[data-shop-jump]')].map(b => b.dataset.shopJump),
        wide: !!document.querySelector('.modal')?.classList.contains('modal--wide'),
        bar: !!document.querySelector('[data-shop-bar] .modal__gold'),
        reroll: !!document.querySelector('[data-shop-section="supplies"] [data-shop-reroll]'),
        collarPickerInCollars: !!document.querySelector('[data-shop-section="collars"] [data-collar-target]'),
        cardTitleAttr: document.querySelector('[data-stock="pot_hp"]')?.getAttribute('title') || '',
    }));
    const expectedOrder = ['supplies', 'food', 'treats', 'collars', 'gear', 'armory'];
    check(
        'layout: sections in spec order, only shown ones',
        Array.isArray(r.ids) &&
            JSON.stringify(r.ids) === JSON.stringify(expectedOrder.filter(id => r.ids.includes(id))) &&
            r.ids[0] === 'supplies' &&
            r.ids.includes('armory'),
        JSON.stringify(r)
    );
    check('layout: chips match shown sections exactly', JSON.stringify(r.chips) === JSON.stringify(r.ids), JSON.stringify(r));
    check(
        'layout: wide modal, gold in sticky bar, reroll in Supplies header, collar picker in Collars',
        r.wide && r.bar && r.reroll && r.collarPickerInCollars && r.cardTitleAttr.length > 0,
        JSON.stringify(r)
    );

    // Collars section & chip vanish when there is no party
    await openPlay(page, { party: [], level: 4, gold: 600 });
    await run(() => { window.game.openShop(); return true; });
    await page.waitForTimeout(250);
    r = await run(() => ({
        ids: [...document.querySelectorAll('[data-shop-section]')].map(s => s.dataset.shopSection),
        chips: [...document.querySelectorAll('[data-shop-jump]')].map(b => b.dataset.shopJump),
    }));
    check(
        'layout: collars section and chip hidden when no party',
        !r.ids.includes('collars') && !r.chips.includes('collars') && JSON.stringify(r.chips) === JSON.stringify(r.ids),
        JSON.stringify(r)
    );

    // Revive appears only when a companion is down
    await openPlay(page, { party: ['wolf', 'golem'], level: 4, gold: 600 });
    await run(() => {
        const g = window.game;
        g.ui.closeAllModals();
        g.knockDownCompanion(g.companions()[0], 'test');
        g.openShop();
        return true;
    });
    await page.waitForTimeout(250);
    r = await run(() => ({
        hasReviveSec: !!document.querySelector('[data-shop-section="revive"]'),
        hasReviveChip: !!document.querySelector('[data-shop-jump="revive"]'),
        reviveTitle: document.querySelector('[data-shop-section="revive"] .shop-sec__title')?.textContent?.trim(),
        ids: [...document.querySelectorAll('[data-shop-section]')].map(s => s.dataset.shopSection),
        chips: [...document.querySelectorAll('[data-shop-jump]')].map(b => b.dataset.shopJump),
    }));
    check(
        'layout: revive section + chip appear when a companion is down',
        r.hasReviveSec && r.hasReviveChip && r.reviveTitle === 'Revive' && JSON.stringify(r.chips) === JSON.stringify(r.ids),
        JSON.stringify(r)
    );

    // Purchase message lives in the sticky bar
    await page.click('[data-stock="pot_hp"]');
    await page.waitForTimeout(200);
    check(
        'layout: purchase status is inside the sticky bar',
        await run(() => !!document.querySelector('[data-shop-bar] [role="status"]'))
    );

    // Card anatomy + poor state
    await run(() => { const g = window.game; g.player.gold = 0; g.emitHud(); return null; });
    await page.waitForTimeout(150);
    r = await run(() => {
        const c = document.querySelector('[data-stock="pot_hp"]');
        return { poor: !!c?.classList.contains('stock__item--poor'), disabled: !!c?.disabled };
    });
    check('layout: unaffordable cards get stock__item--poor and stay disabled', r.poor && r.disabled, JSON.stringify(r));

    check('no page errors', errors.length === 0, errors.join('; '));
} finally {
    await browser.close();
}

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
