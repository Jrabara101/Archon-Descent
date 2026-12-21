// Collar slots per companion, hero Armory slots with auto-equip, and the dev Hub access code.
// Usage: node tests/merchantSlots.mjs [url]   (dev server, exposes window.game)
import { launchBrowser } from './browser.mjs';

const URL = process.argv[2] || 'http://localhost:5173/';
const browser = await launchBrowser();
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
    if (!ok) failed++;
};

async function openShop(page, { arsenal = {}, party = ['wolf', 'drake'], gold = 2000 } = {}) {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!(window.game && window.game.settings && window.game.meta), null, { timeout: 30000 });
    await page.evaluate(({ arsenal, party, gold }) => {
        const g = window.game;
        g.settings.showHowToPlay = false;
        g.settings.reduceMotion = true;
        g.applySettings();
        for (const id of party) g.meta.companions[id] = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.partySlots = Math.max(1, party.length);
        g.meta.party = party;
        g.meta.companionGear = {};
        g.meta.arsenal = arsenal;
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = 4;
        g.shopOffer = null;
        g.player.gold = gold;
        g.enemies = [];
        g.emitHud();
        g.openShop();
    }, { arsenal, party, gold });
    await page.waitForSelector('[data-shop-bar]', { timeout: 5000 });
    await page.waitForTimeout(200);
}
const run = (page, fn, arg) => page.evaluate(fn, arg).catch(e => ({ __err: e.message.split('\n')[0] }));

try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

    // ================= Collars =================
    await openShop(page);
    let r = await run(page, () => {
        const sec = document.querySelector('[data-shop-section="collars"]');
        const rows = [...(sec?.querySelectorAll('[data-collar-row]') || [])].map(el => ({
            cid: el.dataset.collarRow,
            slot: !!el.querySelector('[data-gear-slot="collar"]'),
            empty: !!el.querySelector('[data-gear-slot="collar"].shop-gear-slot--empty'),
            pick: !!el.querySelector('[data-collar-target]'),
        }));
        return { rows, cards: sec ? sec.querySelectorAll('.stock__item').length : 0 };
    });
    check('collars: one row per party companion, in party order', JSON.stringify(r.rows.map(x => x.cid)) === '["wolf","drake"]', r);
    check('collars: each row has an empty collar slot and a wearer picker', r.rows.every(x => x.slot && x.empty && x.pick), r);
    check('collars: collar cards are still on sale', r.cards >= 1, r);

    // pick the drake, buy the first collar card: it fills the drake slot, not the wolf's
    await page.click('[data-collar-row="drake"] [data-collar-target]');
    r = await run(page, () => document.querySelector('[data-collar-row="drake"] [data-collar-target]').getAttribute('aria-pressed'));
    check('collars: picking a row marks it pressed', r === 'true', r);
    const collarId = await run(page, () => document.querySelector('[data-shop-section="collars"] .stock__item:not(:disabled)')?.dataset.stock);
    await page.click(`[data-shop-section="collars"] [data-stock="${collarId}"]`);
    await page.waitForTimeout(150);
    r = await run(page, (collarId) => ({
        drake: document.querySelector('[data-collar-row="drake"] [data-gear-slot="collar"]')?.dataset.gearId || null,
        wolf: document.querySelector('[data-collar-row="wolf"] [data-gear-slot="collar"]')?.dataset.gearId || null,
        label: document.querySelector('[data-collar-row="drake"] [data-gear-slot="collar"] .shop-gear-slot__label')?.textContent.trim(),
        status: document.querySelector('[data-shop-bar] [role="status"]')?.textContent || '',
        engine: window.game.companions().find(c => c.cid === 'drake').gear.collar?.id,
        want: collarId,
    }), collarId);
    check('collars: bought collar fills the picked companion slot only', r.drake === r.want && r.engine === r.want && !r.wolf, r);
    check('collars: filled slot shows the collar name, purchase status in sticky bar', !!r.label && /equips/.test(r.status), r);

    // ================= Armory: empty, nothing unlocked =================
    r = await run(page, () => {
        const sec = document.querySelector('[data-shop-section="armory"]');
        const row = sec?.querySelector('[data-hero-row]');
        return {
            row: !!row,
            weapon: !!row?.querySelector('[data-gear-slot="weapon"]'),
            shield: !!row?.querySelector('[data-gear-slot="shield"]'),
            empty: sec?.querySelector('[data-armory-empty]')?.textContent.trim() || '',
            name: row?.querySelector('.shop-gear-row__name')?.textContent.trim(),
        };
    });
    check('armory: hero row with Weapon and Off-hand slots shows even with nothing on offer', r.row && r.weapon && r.shield, r);
    check('armory: nothing unlocked points to the Hub Arsenal', /Unlock arsenal gear for Warrior in the Hub/.test(r.empty) && r.name === 'Warrior', r);

    // ================= Armory: unlocked, buy auto-equips =================
    await openShop(page, { arsenal: { cinderjaw_greataxe: 1, oathbreaker_sword: 1, quake_maul: 1, bastion_tower_shield: 1, spiked_buckler: 1 } });
    r = await run(page, () => {
        const g = window.game;
        const before = g.equipped.weapon ? g.equipped.weapon.name : null;
        const card = [...document.querySelectorAll('[data-shop-section="armory"] .stock__item')].map(b => b.dataset.stock);
        return { before, card, filledWeapon: document.querySelector('[data-hero-row] [data-gear-slot="weapon"]')?.dataset.gearId || null };
    });
    check('armory: unlocked arsenal gear is offered', r.card.length >= 1, r);
    const buyId = r.card[0];
    const pre = await run(page, (id) => {
        const g = window.game;
        const slot = g.getShopStock().arsenal.find(a => a.id === id).slot;
        return { slot, old: g.equipped[slot] ? g.equipped[slot].name : null, bag: g.inventory.filter(Boolean).map(i => i.name) };
    }, buyId);
    await page.click(`[data-shop-section="armory"] [data-stock="${buyId}"]`);
    await page.waitForTimeout(150);
    r = await run(page, ({ id, slot }) => {
        const g = window.game;
        const eq = g.equipped[slot];
        return {
            arsenalId: eq && eq.arsenalId,
            slotId: document.querySelector(`[data-hero-row] [data-gear-slot="${slot}"]`)?.dataset.gearId || null,
            bag: g.inventory.filter(Boolean).map(i => i.name),
            worn: document.querySelector(`[data-shop-section="armory"] [data-stock="${id}"]`)?.disabled,
            status: document.querySelector('[data-shop-bar] [role="status"]')?.textContent || '',
        };
    }, { id: buyId, slot: pre.slot });
    check('armory: purchase equips on the hero and fills the slot', r.arsenalId === buyId && r.slotId === buyId, { pre, r });
    check('armory: previous item goes to the bag, never lost', !pre.old || r.bag.includes(pre.old), { pre, r });
    check('armory: worn item card is disabled', r.worn === true, r);
    check('armory: status says equipped', /equip/i.test(r.status), r);

    // full bag + an item already in that slot: refused, nothing changes
    r = await run(page, () => {
        const g = window.game;
        const stock = g.getShopStock();
        const other = stock.arsenal.find(a => !a.equipped);
        if (!other) return { skip: true };
        const filler = { id: 'x', name: 'Rock', type: 'weapon', rarity: 'common', statBonus: 1, icon: '🪨' };
        for (let i = 0; i < g.inventory.length; i++) if (!g.inventory[i]) g.inventory[i] = { ...filler, id: 'x' + i };
        if (!g.equipped[other.slot]) g.equipped[other.slot] = { ...filler, id: 'held', name: 'Held', type: other.slot };
        const before = g.equipped[other.slot].name;
        const res = g.buyShopItem(other.id);
        return { res, kept: g.equipped[other.slot].name === before };
    });
    check('armory: full bag refuses the swap and keeps the current item', r.skip || (!r.res.ok && /bag is full/i.test(r.res.message) && r.kept), r);

    // ================= Mobile: no horizontal scroll =================
    const phone = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const pp = await phone.newPage();
    await openShop(pp);
    r = await run(pp, () => ({
        doc: document.documentElement.scrollWidth > innerWidth,
        modal: (() => { const m = document.querySelector('.modal'); return m.scrollWidth > m.clientWidth; })(),
        pickH: Math.min(...[...document.querySelectorAll('[data-collar-target]')].map(b => b.getBoundingClientRect().height)),
    }));
    check('mobile 360: no horizontal scroll, collar pickers at least 44 px tall', !r.doc && !r.modal && r.pickH >= 44, r);
    await phone.close();

    // ================= Hub access code (dev build) =================
    await page.evaluate(() => { const g = window.game; g.ui.closeAllModals(); g.meta.souls = 10; g.saveMeta(); g.ui.navigate('hub'); });
    await page.waitForSelector('[data-access-code] input', { timeout: 5000 }).catch(() => {});
    r = await run(page, () => {
        const f = document.querySelector('[data-access-code]');
        const input = f?.querySelector('input');
        const label = input && (input.labels?.[0]?.textContent || input.getAttribute('aria-label'));
        return { form: !!f, label };
    });
    check('hub: access code field with a label', r.form && /access code/i.test(r.label || ''), r);
    if (r.form) {
        await page.fill('[data-access-code] input', 'nope');
        await page.click('[data-access-code] button[type="submit"]');
        await page.waitForTimeout(100);
        r = await run(page, () => ({ souls: window.game.meta.souls, msg: document.querySelector('[data-access-code] [role="status"]')?.textContent || '' }));
        check('hub: wrong code changes nothing and says so', r.souls === 10 && /unknown code/i.test(r.msg), r);
        await page.fill('[data-access-code] input', '  allin ');
        await page.press('[data-access-code] input', 'Enter');
        await page.waitForTimeout(150);
        r = await run(page, () => ({
            souls: window.game.meta.souls,
            saved: JSON.parse(localStorage.getItem('archonDescent_meta') || '{}').souls,
            msg: document.querySelector('[data-access-code] [role="status"]')?.textContent || '',
            shown: document.querySelector('.soul-count__n')?.textContent,
            input: document.querySelector('[data-access-code] input').value,
        }));
        check('hub: AllIn adds 9,999 souls, saves and updates the counter', r.souls === 10009 && r.saved === 10009 && r.shown === '10009', r);
        check('hub: success message and cleared input', /9,999 souls/.test(r.msg) && r.input === '', r);
    }

    check('no page errors', errors.length === 0, errors);
} catch (e) {
    console.log('FAIL crashed :: ' + (e && e.stack || e));
    failed++;
} finally {
    await browser.close();
}
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
