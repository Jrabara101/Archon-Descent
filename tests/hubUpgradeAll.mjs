// Hub "Upgrade all": a button beside each owned item's Upgrade, a confirmation dialog,
// and one purchase that buys every tier the souls cover.
// Usage: node tests/hubUpgradeAll.mjs [url]   (dev server, exposes window.game)
import { launchBrowser } from './browser.mjs';

const URL = process.argv[2] || 'http://localhost:5173/';
const SHOTS = process.env.SHOTS || '';
const browser = await launchBrowser();
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
    if (!ok) failed++;
};

async function openHub(page, meta) {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!(window.game && window.game.settings && window.game.meta), null, { timeout: 30000 });
    await page.evaluate(meta => {
        const g = window.game;
        g.settings.reduceMotion = true;
        g.applySettings();
        Object.assign(g.meta, meta);
        g.saveMeta();
        g.ui.closeAllModals();
        g.ui.navigate('hub');
    }, meta);
    await page.waitForSelector('[data-upgrade="vitality"]');
}

const state = page => page.evaluate(() => {
    const g = window.game, saved = JSON.parse(localStorage.getItem('archonDescent_meta'));
    return { souls: g.meta.souls, saved: saved.souls, vit: g.meta.vitality, savedVit: saved.vitality, wolf: g.meta.companions.wolf };
});

try {
    for (const [w, h, tag] of [[1280, 800, 'desk'], [360, 740, 'phone']]) {
        const page = await browser.newPage({ viewport: { width: w, height: h } });
        page.on('pageerror', e => errors.push(`${tag}: ${e.message}`));

        await openHub(page, {
            souls: 5000, vitality: 3, power: 9,
            skills: { shield_slam: 1 },
            companions: { wolf: { unlocked: true, tier: 2, bondXp: 40, nickname: 'Rex' } },
        });

        // ---- where the button shows ----
        const r = await page.evaluate(() => ({
            vit: document.querySelector('[data-upgrade-all="stat:vitality"]')?.textContent,
            power: !!document.querySelector('[data-upgrade-all="stat:power"]'),           // one rank left: Upgrade alone
            slam: document.querySelector('[data-upgrade-all="skill:shield_slam"]')?.textContent,
            unowned: !!document.querySelector('[data-upgrade-all="skill:unbreakable"]'),  // not owned: Buy first
            wolf: document.querySelector('[data-upgrade-all="companion:wolf"]')?.textContent,
        }));
        // vitality ranks 4..10 at 20 each step: 20*(4+5+...+10) = 980
        check(`${tag}: stat row shows Upgrade all with the full price`, r.vit === 'Upgrade all · 980', r);
        check(`${tag}: no Upgrade all with one rank left`, r.power === false, r);
        check(`${tag}: owned skill shows Upgrade all`, r.slam === 'Upgrade all · 200', r);
        check(`${tag}: unowned skill has no Upgrade all`, r.unowned === false, r);
        check(`${tag}: companion shows Upgrade all`, r.wolf === 'Upgrade all · 180', r);

        // ---- the buttons sit inside the card, no sideways overflow ----
        const lay = await page.evaluate(() => {
            const b = document.querySelector('[data-upgrade-all="stat:vitality"]').getBoundingClientRect();
            const card = document.querySelector('[data-upgrade="vitality"]').getBoundingClientRect();
            return { inside: b.left >= card.left - 1 && b.right <= card.right + 1, h: b.height, scrollW: document.documentElement.scrollWidth, vw: innerWidth };
        });
        check(`${tag}: button fits inside its card and is a full touch target`, lay.inside && lay.h >= 44 && lay.scrollW <= lay.vw, lay);

        // ---- Cancel and Escape change nothing ----
        await page.click('[data-upgrade-all="stat:vitality"]');
        await page.waitForSelector('[data-upgrade-all-dialog] [role="dialog"]');
        const dlg = await page.evaluate(() => ({
            text: document.querySelector('[data-upgrade-all-dialog]').innerText,
            focus: document.activeElement?.hasAttribute('data-upgrade-all-cancel'),
            role: document.querySelector('[data-upgrade-all-dialog] [role="dialog"]')?.getAttribute('aria-modal'),
        }));
        check(`${tag}: dialog names the item, the ranks, the cost and what is left`,
            /Titan Physiology/.test(dlg.text) && /rank 3/.test(dlg.text) && /rank 10/.test(dlg.text) && /980/.test(dlg.text) && /4,020/.test(dlg.text), dlg.text);
        check(`${tag}: dialog is modal and focus starts on Cancel`, dlg.role === 'true' && dlg.focus, dlg);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/upgrade-all-dialog-${tag}.png` });
        await page.keyboard.press('Escape');
        await page.waitForSelector('[data-upgrade-all-dialog]', { state: 'detached' });
        const afterEsc = await state(page);
        const stillHub = await page.evaluate(() => !!document.querySelector('[data-upgrade="vitality"]'));
        check(`${tag}: Escape closes the dialog, stays in the Hub, spends nothing`, stillHub && afterEsc.souls === 5000 && afterEsc.vit === 3, { stillHub, afterEsc });

        await page.click('[data-upgrade-all="stat:vitality"]');
        await page.click('[data-upgrade-all-cancel]');
        const afterCancel = await state(page);
        check(`${tag}: Cancel spends nothing`, afterCancel.souls === 5000 && afterCancel.vit === 3, afterCancel);

        // ---- confirm buys all ranks in one purchase ----
        await page.click('[data-upgrade-all="stat:vitality"]');
        await page.click('[data-upgrade-all-confirm]');
        await page.waitForSelector('[data-upgrade-all-dialog]', { state: 'detached' });
        const bought = await state(page);
        const row = await page.evaluate(() => ({
            all: !!document.querySelector('[data-upgrade-all="stat:vitality"]'),
            btn: document.querySelector('[data-upgrade="vitality"] .btn').textContent,
            shown: document.querySelector('.soul-count__n').textContent,
            toast: [...document.querySelectorAll('.toast, [class*="toast"]')].map(t => t.textContent).join(' | '),
            focus: document.activeElement?.closest('[data-upgrade="vitality"]') ? 'row' : document.activeElement?.tagName,
        }));
        check(`${tag}: Upgrade all takes vitality to rank 10 for 980 and saves`,
            bought.vit === 10 && bought.souls === 4020 && bought.saved === 4020 && bought.savedVit === 10, bought);
        check(`${tag}: row shows Maxed, the counter updates, a toast confirms`,
            !row.all && row.btn === 'Maxed' && row.shown === '4020' && /Titan Physiology upgraded to rank 10/.test(row.toast), row);
        check(`${tag}: focus returns to the row`, row.focus === 'row', row);

        // ---- companion keeps bond and nickname ----
        await page.click('[data-upgrade-all="companion:wolf"]');
        await page.click('[data-upgrade-all-confirm]');
        const w2 = await state(page);
        check(`${tag}: companion reaches Tier V and keeps bond and nickname`,
            w2.wolf.tier === 5 && w2.wolf.bondXp === 40 && w2.wolf.nickname === 'Rex' && w2.souls === 4020 - 180, w2);

        // ---- short on souls: goes as far as it can and says so ----
        await page.evaluate(() => { const g = window.game; g.meta.souls = 100; g.meta.skills = { ...g.meta.skills, shield_slam: 1 }; g.saveMeta(); });
        await page.waitForFunction(() => document.querySelector('[data-upgrade-all="skill:shield_slam"]')?.textContent === 'Up to Tier III · 55');
        await page.click('[data-upgrade-all="skill:shield_slam"]');
        const pdlg = await page.evaluate(() => document.querySelector('[data-upgrade-all-dialog]').innerText);
        check(`${tag}: partial plan says how far the souls go`, /Tier III/.test(pdlg) && /Tier V needs another 145/.test(pdlg), pdlg);
        await page.click('[data-upgrade-all-confirm]');
        const p2 = await page.evaluate(() => ({ t: window.game.meta.skills.shield_slam, s: window.game.meta.souls }));
        check(`${tag}: partial purchase stops at Tier III`, p2.t === 3 && p2.s === 45, p2);

        // ---- too poor for two tiers: button is disabled and opens nothing ----
        await page.evaluate(() => { const g = window.game; g.meta.souls = 30; g.saveMeta(); });
        await page.waitForFunction(() => document.querySelector('[data-upgrade-all="skill:shield_slam"]')?.getAttribute('aria-disabled') === 'true');
        await page.click('[data-upgrade-all="skill:shield_slam"]', { force: true });
        const none = await page.evaluate(() => ({ open: !!document.querySelector('[data-upgrade-all-dialog]'), t: window.game.meta.skills.shield_slam }));
        check(`${tag}: disabled Upgrade all opens nothing`, !none.open && none.t === 3, none);

        if (SHOTS) {
            await page.evaluate(() => { const g = window.game; g.meta.souls = 5000; g.meta.vitality = 2; g.meta.companions = { ...g.meta.companions, wolf: { ...g.meta.companions.wolf, tier: 2 } }; g.saveMeta(); });
            await page.locator('[data-upgrade="vitality"]').scrollIntoViewIfNeeded();
            await page.screenshot({ path: `${SHOTS}/upgrade-all-stats-${tag}.png` });
            await page.locator('[data-skill="shield_slam"]').scrollIntoViewIfNeeded();
            await page.screenshot({ path: `${SHOTS}/upgrade-all-skills-${tag}.png` });
            await page.locator('[data-upgrade-all="companion:wolf"], [data-upgrade-companion]').first().scrollIntoViewIfNeeded();
            await page.screenshot({ path: `${SHOTS}/upgrade-all-companion-${tag}.png` });
        }
        await page.close();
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
