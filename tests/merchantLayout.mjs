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
        g.meta.companionGear = { frostfang_bite: 2 };
        g.meta.arsenal = {};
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

    // ================= Task 2: Horizontal card grid, sections and sticky bar =================
    async function layoutAt(w, h) {
        await page.setViewportSize({ width: w, height: h });
        await openPlay(page, { party: ['wolf', 'golem'], level: 4, gold: 600 });
        await run(() => { window.game.openShop(); return true; });
        await page.waitForTimeout(350);
        return run(() => {
            const modal = document.querySelector('.modal');
            const bar = document.querySelector('[data-shop-bar]');
            const cards = [...document.querySelectorAll('[data-shop-section="supplies"] .stock__item')];
            const tops = cards.map(c => Math.round(c.getBoundingClientRect().top));
            const row = cards.filter(c => Math.abs(Math.round(c.getBoundingClientRect().top) - tops[0]) <= 1);
            const rowHeights = row.map(c => Math.round(c.getBoundingClientRect().height));
            const allBtns = [...modal.querySelectorAll('.stock__item, .shop-jump__chip, [data-shop-reroll], [data-collar-target]')].filter(b => b.offsetParent !== null);
            const firstDesc = document.querySelector('[data-shop-section="supplies"] .stock__desc');
            const descCs = firstDesc ? getComputedStyle(firstDesc) : null;
            const barH = Math.round(bar.getBoundingClientRect().height);
            const contentH = modal.scrollHeight;
            modal.scrollTop = modal.scrollHeight;
            const modalTop = modal.getBoundingClientRect().top;
            const barTopAfterScroll = bar.getBoundingClientRect().top;
            const stickyDelta = Math.abs(barTopAfterScroll - modalTop);
            modal.scrollTop = 0;
            return {
                perRow: row.length,
                sameHeight: rowHeights.length > 0 && (Math.max(...rowHeights) - Math.min(...rowHeights)) <= 1,
                minH: Math.min(...allBtns.map(b => b.getBoundingClientRect().height)),
                docOverflow: document.documentElement.scrollWidth > innerWidth,
                modalOverflowX: modal.scrollWidth > modal.clientWidth + 1,
                contentH,
                barH,
                viewH: innerHeight,
                stickyDelta: Math.round(stickyDelta * 10) / 10,
                descClamp: descCs ? descCs.webkitLineClamp : '',
            };
        });
    }

    const d1280 = await layoutAt(1280, 800);
    check(
        // Budget was 1100 px before the collar slots and the hero's Armory slots (2026-12-21); those rows add ~160 px by design.
        'css 1280x800: >=4 cards/row, equal height, <=1300px tall, 3-line clamp, sticky bar pinned, no overflow',
        d1280.perRow >= 4 && d1280.sameHeight && d1280.contentH <= 1300 && d1280.descClamp === '3' && d1280.stickyDelta <= 2 && !d1280.docOverflow && !d1280.modalOverflowX,
        JSON.stringify(d1280)
    );
    const p390 = await layoutAt(390, 844);
    check(
        'css 390x844: 2 cards/row, >=44px touch targets, no overflow',
        p390.perRow === 2 && p390.minH >= 44 && !p390.docOverflow && !p390.modalOverflowX,
        JSON.stringify(p390)
    );
    const p360 = await layoutAt(360, 740);
    check(
        'css 360x740: >=2 cards/row, >=44px touch targets, zero horizontal overflow',
        p360.perRow >= 2 && p360.minH >= 44 && !p360.docOverflow && !p360.modalOverflowX,
        JSON.stringify(p360)
    );
    const l740 = await layoutAt(740, 360);
    check(
        'css 740x360 landscape: sticky bar <= 1/3 viewport height, >=44px targets, no overflow',
        l740.barH <= l740.viewH / 3 && l740.minH >= 44 && !l740.docOverflow && !l740.modalOverflowX,
        JSON.stringify(l740)
    );
    await page.setViewportSize({ width: 1280, height: 800 });

    // ================= Task 3: Jump-chips, focus and motion =================
    await openPlay(page, { party: ['wolf', 'golem'], level: 4, gold: 600 });
    await run(() => {
        const g = window.game;
        g.meta.arsenal = { cinderjaw_greataxe: 2 };
        g.shopOffer = null;
        g.openShop();
        return true;
    });
    await page.waitForTimeout(300);

    await page.click('[data-shop-jump="armory"]');
    await page.waitForTimeout(500);
    r = await run(() => {
        const s = document.querySelector('[data-shop-section="armory"]').getBoundingClientRect();
        const bar = document.querySelector('[data-shop-bar]').getBoundingClientRect();
        return {
            top: Math.round(s.top),
            barBottom: Math.round(bar.bottom),
            vh: innerHeight,
            inArmory: document.activeElement?.closest('[data-shop-section="armory"]') !== null,
            activeTag: document.activeElement?.tagName,
            activeStock: document.activeElement?.getAttribute?.('data-stock') || null,
        };
    });
    check(
        'jump: Armory section header is visible below the sticky bar',
        r.top >= r.barBottom - 2 && r.top < r.vh,
        JSON.stringify(r)
    );
    check(
        'jump: focus moves to the first enabled card in Armory (or the section when none)',
        r.inArmory && !!r.activeStock,
        JSON.stringify(r)
    );

    // Reroll keeps focus on the Reroll button
    await page.click('[data-shop-reroll]');
    await page.waitForTimeout(200);
    r = await run(() => ({
        isReroll: !!(document.activeElement && document.activeElement.hasAttribute('data-shop-reroll')),
        active: document.activeElement?.tagName + ' ' + (document.activeElement?.className || ''),
    }));
    check('reroll keeps focus on the Reroll button', r.isReroll, JSON.stringify(r));

    // Reduced motion: no smooth scrolling under prefers-reduced-motion
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.click('[data-shop-jump="food"]');
    await page.waitForTimeout(100);
    r = await run(() => ({
        scrollBehavior: getComputedStyle(document.querySelector('.modal')).scrollBehavior,
        inFood: document.activeElement?.closest('[data-shop-section="food"]') !== null,
    }));
    check('jump: no smooth scrolling under reduced motion', r.scrollBehavior !== 'smooth' && r.inFood, JSON.stringify(r));
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Keyboard ArrowRight from first Supplies card lands on second card in the same row + GamepadNav reachability
    r = await run(() => {
        const cards = [...document.querySelectorAll('[data-shop-section="supplies"] .stock__item:not(:disabled)')];
        if (cards.length >= 2) cards[0].focus();
        return { first: cards[0]?.dataset.stock, second: cards[1]?.dataset.stock };
    });
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
    const arrowRes = await run((expected) => {
        const active = document.activeElement?.dataset?.stock || null;
        const modal = document.querySelector('.modal');
        const enabledCards = [...modal.querySelectorAll('.stock__item:not(:disabled)')];
        const focusable = [...modal.querySelectorAll('button:not([disabled]), [href], input:not([type="hidden"]), select, [tabindex]:not([tabindex="-1"])')]
            .filter(el => el.offsetParent !== null);
        const allReachable = enabledCards.every(c => focusable.includes(c));
        return { active, expected, allReachable, enabledCount: enabledCards.length };
    }, r.second);
    check(
        'arrow/gamepad: ArrowRight lands on second card in row and GamepadNav reaches every enabled card',
        arrowRes.active === arrowRes.expected && arrowRes.allReachable && arrowRes.enabledCount >= 4,
        JSON.stringify(arrowRes)
    );

    check('no page errors', errors.length === 0, errors.join('; '));
} finally {
    await browser.close();
}

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
