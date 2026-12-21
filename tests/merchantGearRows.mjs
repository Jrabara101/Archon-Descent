// Per-companion gear rows & equipment slots tests (Tasks 0-3). Dev server: http://localhost:5173/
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

try {
    // ================= Task 0: Bug check =================
    // Set meta.companionGear for one gear item of a party companion (tier 1),
    // start a run with that companion, go to Merchant floor (level 4), open shop.
    let r = await run(() => {
        const g = window.game;
        g.settings.showHowToPlay = false;
        g.meta.companions.wolf = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.partySlots = 1;
        g.meta.party = ['wolf'];
        g.meta.companionGear = { frostfang_bite: 1 };
        g.meta.arsenal = {};
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = 4;
        g.shopOffer = null;
        g.player.gold = 600;
        g.enemies = [];
        g.emitHud();
        g.openShop();
        const stock = g.getShopStock();
        return {
            stockGearIds: stock.gear.map(x => x.id),
            offerGearIds: (g.shopOffer && g.shopOffer.gear) || [],
        };
    });
    await page.waitForTimeout(300);
    const domCheck = await run(() => {
        const card = document.querySelector('[data-shop-section="gear"] [data-stock="frostfang_bite"]');
        return { hasCard: !!card, text: card ? card.textContent.trim() : null };
    });
    check(
        'task0: unlocked tier-1 gear for party companion is offered at level 4 merchant',
        r.stockGearIds?.includes('frostfang_bite') && domCheck.hasCard,
        JSON.stringify({ r, domCheck })
    );

    // Also test unlocking via engine.unlockGear() in Hub before starting a run (realistic player flow)
    r = await run(() => {
        const g = window.game;
        g.meta.souls = 500;
        g.meta.companions.wolf = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.partySlots = 1;
        g.meta.party = ['wolf'];
        g.meta.companionGear = {};
        const unlocked = g.unlockGear('pack_leader_harness');
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = 4;
        g.shopOffer = null;
        g.player.gold = 600;
        g.emitHud();
        g.openShop();
        return {
            unlocked,
            metaTier: g.meta.companionGear.pack_leader_harness,
            stockGearIds: g.getShopStock().gear.map(x => x.id),
        };
    });
    await page.waitForTimeout(300);
    const domCheck2 = await run(() => !!document.querySelector('[data-shop-section="gear"] [data-stock="pack_leader_harness"]'));
    check(
        'task0: gear unlocked via engine.unlockGear() is offered at level 4 merchant',
        r.unlocked && r.metaTier === 1 && r.stockGearIds?.includes('pack_leader_harness') && domCheck2,
        JSON.stringify({ r, domCheck2 })
    );

    // ================= Task 1: Per-companion offer logic =================
    // 1. Party ['wolf', 'drake'] with multiple weapons & armors unlocked for both
    r = await run(() => {
        const g = window.game;
        g.meta.companions.wolf = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.companions.drake = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.partySlots = 2;
        g.meta.party = ['wolf', 'drake'];
        g.meta.companionGear = {
            frostfang_bite: 2, bloodmoon_claws: 1, howling_fangs: 1,
            pack_leader_harness: 2, winterhide_coat: 1, spiritweave_vest: 1,
            cinder_talons: 2, magma_fang: 1, ashstorm_wings: 1,
            scaleplate_of_embers: 2, obsidian_hide: 1, smoulder_cloak: 1,
        };
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = 4;
        g.runSeed = 42;
        g.shopOffer = null;
        g.player.gold = 2000;
        const offer1 = g.getShopOffer();
        const stock1 = g.getShopStock();
        // Same seed determinism check
        g.shopOffer = null;
        const offerSame = g.getShopOffer();

        // Reroll changes picks when >1 is unlocked (check across up to 4 rerolls)
        const initialKey = JSON.stringify(offer1.gear);
        let changed = false;
        let rerollValid = true;
        for (let i = 0; i < 4; i++) {
            g.rerollShop();
            const o = g.getShopOffer();
            if (JSON.stringify(o.gear) !== initialKey) changed = true;
            const st = g.getShopStock();
            const rows = st.gearByCompanion || [];
            if (rows.length !== 2) rerollValid = false;
            for (const row of rows) {
                const ws = row.offers.filter(x => x.slot === 'weapon');
                const as = row.offers.filter(x => x.slot === 'armor');
                if (ws.length !== 1 || as.length !== 1) rerollValid = false;
                if (row.offers.some(x => x.companion !== row.cid)) rerollValid = false;
            }
        }
        return {
            flatIds: Array.isArray(offer1.gear) && offer1.gear.every(id => typeof id === 'string'),
            offer1Gear: offer1.gear,
            deterministic: JSON.stringify(offer1.gear) === JSON.stringify(offerSame.gear),
            hasRows: Array.isArray(stock1.gearByCompanion),
            rowOrder: (stock1.gearByCompanion || []).map(x => x.cid),
            rowsSummary: (stock1.gearByCompanion || []).map(x => ({
                cid: x.cid,
                hasUnlocked: x.hasUnlocked,
                weapons: x.offers.filter(o => o.slot === 'weapon').map(o => o.id),
                armors: x.offers.filter(o => o.slot === 'armor').map(o => o.id),
                foreign: x.offers.filter(o => o.companion !== x.cid).length,
            })),
            changed,
            rerollValid,
        };
    });
    check(
        'task1: offer.gear is a flat array of ids and deterministic for same seed',
        r.flatIds && r.deterministic && r.offer1Gear?.length === 4,
        JSON.stringify(r)
    );
    check(
        'task1: each companion gets <=1 weapon + <=1 armor belonging only to itself, in party order',
        r.hasRows
            && JSON.stringify(r.rowOrder) === JSON.stringify(['wolf', 'drake'])
            && r.rowsSummary.every(x => x.weapons.length === 1 && x.armors.length === 1 && x.foreign === 0 && x.hasUnlocked),
        JSON.stringify(r.rowsSummary)
    );
    check(
        'task1: reroll re-picks every companion row when >1 unlocked',
        r.changed && r.rerollValid,
        JSON.stringify({ changed: r.changed, rerollValid: r.rerollValid })
    );

    // 2. Companion with none unlocked gets no offers & hasUnlocked=false
    r = await run(() => {
        const g = window.game;
        g.meta.companions.wolf = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.companions.golem = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.partySlots = 2;
        g.meta.party = ['wolf', 'golem'];
        g.meta.companionGear = { frostfang_bite: 1 };
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = 4;
        g.runSeed = 42;
        g.shopOffer = null;
        const rows = g.getShopStock().gearByCompanion || [];
        return rows.map(x => ({ cid: x.cid, hasUnlocked: x.hasUnlocked, offers: x.offers.map(o => o.id) }));
    });
    check(
        'task1: companion with no unlocked gear gets empty offers and hasUnlocked=false',
        r.length === 2
            && r[0].cid === 'wolf' && r[0].hasUnlocked === true && JSON.stringify(r[0].offers) === JSON.stringify(['frostfang_bite'])
            && r[1].cid === 'golem' && r[1].hasUnlocked === false && r[1].offers.length === 0,
        JSON.stringify(r)
    );

    // 3. Old saved offer with 3 pooled ids still renders grouped by owner
    r = await run(() => {
        const g = window.game;
        g.meta.companions.wolf = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.companions.drake = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.partySlots = 2;
        g.meta.party = ['wolf', 'drake'];
        g.meta.companionGear = { frostfang_bite: 2, bloodmoon_claws: 1, cinder_talons: 3 };
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = 4;
        g.shopOffer = { level: 4, rerollCount: 0, gear: ['frostfang_bite', 'bloodmoon_claws', 'cinder_talons'], arsenal: [] };
        const rows = g.getShopStock().gearByCompanion || [];
        return rows.map(x => ({ cid: x.cid, offers: x.offers.map(o => o.id) }));
    });
    check(
        'task1: legacy saved offer with 3 pooled ids groups cleanly by owner',
        r.length === 2
            && JSON.stringify(r[0].offers) === JSON.stringify(['frostfang_bite', 'bloodmoon_claws'])
            && JSON.stringify(r[1].offers) === JSON.stringify(['cinder_talons']),
        JSON.stringify(r)
    );

    // ================= Task 2: Companion gear rows & equipment slots UI =================
    await run(() => {
        const g = window.game;
        g.meta.companions.wolf = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.companions.golem = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.partySlots = 2;
        g.meta.party = ['wolf', 'golem'];
        g.meta.companionGear = { frostfang_bite: 2, pack_leader_harness: 2 };
        g.meta.arsenal = {};
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = 4;
        g.runSeed = 31;
        g.shopOffer = null;
        g.player.gold = 800;
        g.enemies = [];
        g.emitHud();
        g.openShop();
    });
    await page.waitForTimeout(350);

    r = await run(() => {
        const sec = document.querySelector('[data-shop-section="gear"]');
        const rows = [...sec.querySelectorAll('[data-gear-row]')].map(el => el.getAttribute('data-gear-row'));
        const wolfRow = sec.querySelector('[data-gear-row="wolf"]');
        const golemRow = sec.querySelector('[data-gear-row="golem"]');
        const wSlot = wolfRow?.querySelector('[data-gear-slot="weapon"]');
        const aSlot = wolfRow?.querySelector('[data-gear-slot="armor"]');
        const golemEmpty = golemRow?.querySelector('[data-gear-empty]');
        const wolfOffers = wolfRow ? [...wolfRow.querySelectorAll('.stock__item[data-stock]')].map(b => b.dataset.stock) : [];
        return {
            rows,
            wolfTitle: wolfRow?.querySelector('.shop-gear-row__name')?.textContent?.trim() || wolfRow?.textContent?.slice(0, 40) || '',
            hasWeaponSlot: !!wSlot,
            hasArmorSlot: !!aSlot,
            weaponEmpty: wSlot ? !wSlot.hasAttribute('data-gear-id') && /Weapon/i.test(wSlot.textContent) : false,
            armorEmpty: aSlot ? !aSlot.hasAttribute('data-gear-id') && /Armou?r/i.test(aSlot.textContent) : false,
            wolfOffers,
            golemEmptyText: golemEmpty?.textContent?.trim() || '',
        };
    });
    check(
        'task2: gear rows match party in party order',
        JSON.stringify(r.rows) === JSON.stringify(['wolf', 'golem']) && /Spirit Wolf/.test(r.wolfTitle),
        JSON.stringify(r)
    );
    check(
        'task2: empty equipment slots show outline label Weapon & Armour and offers sit inside row',
        r.hasWeaponSlot && r.hasArmorSlot && r.weaponEmpty && r.armorEmpty
            && r.wolfOffers.includes('frostfang_bite') && r.wolfOffers.includes('pack_leader_harness'),
        JSON.stringify(r)
    );
    check(
        'task2: companion with no unlocked gear shows Hub Menagerie message',
        r.golemEmptyText === "Unlock gear for Bulwark Golem in the Hub's Menagerie.",
        JSON.stringify(r)
    );

    // Purchase weapon -> slot fills immediately with icon, name, tooltip + status stays in sticky bar
    await page.click('[data-gear-row="wolf"] [data-stock="frostfang_bite"]');
    await page.waitForTimeout(200);
    r = await run(() => {
        const wSlot = document.querySelector('[data-gear-row="wolf"] [data-gear-slot="weapon"]');
        const aSlot = document.querySelector('[data-gear-row="wolf"] [data-gear-slot="armor"]');
        const card = document.querySelector('[data-gear-row="wolf"] [data-stock="frostfang_bite"]');
        const status = document.querySelector('[data-shop-bar] [role="status"]');
        return {
            gearId: wSlot?.getAttribute('data-gear-id') || null,
            slotText: wSlot?.textContent?.trim() || '',
            slotTitle: wSlot?.getAttribute('title') || '',
            slotAria: wSlot?.getAttribute('aria-label') || '',
            armorStillEmpty: aSlot ? !aSlot.hasAttribute('data-gear-id') : false,
            cardDisabled: !!card?.disabled,
            cardOn: !!card?.classList.contains('stock__item--on'),
            statusText: status?.textContent?.trim() || '',
        };
    });
    check(
        'task2: buying fills weapon slot with name & tooltip, marks card worn/disabled, keeps status in sticky bar',
        r.gearId === 'frostfang_bite'
            && /Frostfang Bite/.test(r.slotText)
            && /chill/i.test(r.slotTitle)
            && /chill/i.test(r.slotAria)
            && r.armorStillEmpty
            && r.cardDisabled
            && r.cardOn
            && /Frostfang Bite/.test(r.statusText),
        JSON.stringify(r)
    );

    // ================= Task 3: Fill glow, reduced motion, mobile sizing, hover & GamepadNav =================
    // Buy armor under normal motion -> short glow animates on the filled slot box and settles back to rest
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.click('[data-gear-row="wolf"] [data-stock="pack_leader_harness"]');
    await page.waitForTimeout(80);
    const glowActive = await run(() => {
        const slot = document.querySelector('[data-gear-row="wolf"] [data-gear-slot="armor"]');
        const box = slot?.querySelector('.shop-gear-slot__box');
        const cs = box ? getComputedStyle(box) : null;
        return {
            hasClass: !!slot?.classList.contains('shop-gear-slot--glow'),
            animName: cs ? cs.animationName : 'none',
            boxShadow: cs ? cs.boxShadow : 'none',
            gearId: slot?.getAttribute('data-gear-id') || null,
        };
    });
    await page.waitForTimeout(750);
    const glowRest = await run(() => {
        const slot = document.querySelector('[data-gear-row="wolf"] [data-gear-slot="armor"]');
        return { hasClass: !!slot?.classList.contains('shop-gear-slot--glow') };
    });
    check(
        'task3: buying triggers transient slot fill glow that returns to rest',
        glowActive.gearId === 'pack_leader_harness'
            && glowActive.hasClass
            && glowActive.animName !== 'none'
            && !glowRest.hasClass,
        JSON.stringify({ glowActive, glowRest })
    );

    // Reduced motion: no glow class or animation when buying under prefers-reduced-motion: reduce
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await run(() => {
        const g = window.game;
        g.meta.companions.drake = { unlocked: true, tier: 1, bondXp: 0 };
        g.meta.partySlots = 2;
        g.meta.party = ['wolf', 'drake'];
        g.meta.companionGear = { frostfang_bite: 2, cinder_talons: 2 };
        g.startGame('warrior');
        g.ui.closeAllModals();
        g.transition = null;
        g.level = 4;
        g.runSeed = 31;
        g.shopOffer = null;
        g.player.gold = 800;
        g.enemies = [];
        g.emitHud();
        g.openShop();
    });
    await page.waitForTimeout(450);
    await page.click('[data-gear-row="drake"] [data-stock="cinder_talons"]');
    await page.waitForTimeout(80);
    const glowReduced = await run(() => {
        const slot = document.querySelector('[data-gear-row="drake"] [data-gear-slot="weapon"]');
        const box = slot?.querySelector('.shop-gear-slot__box');
        const cs = box ? getComputedStyle(box) : null;
        return {
            gearId: slot?.getAttribute('data-gear-id') || null,
            hasClass: !!slot?.classList.contains('shop-gear-slot--glow'),
            animName: cs ? cs.animationName : 'none',
        };
    });
    check(
        'task3: slot fill glow is disabled under prefers-reduced-motion',
        glowReduced.gearId === 'cinder_talons' && !glowReduced.hasClass && glowReduced.animName === 'none',
        JSON.stringify(glowReduced)
    );
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Hover changes border/colour only (no scale), GamepadNav reaches every enabled gear card, slots are not focus stops
    await page.hover('[data-gear-row="wolf"] [data-stock="frostfang_bite"]');
    await page.waitForTimeout(100);
    const navHover = await run(() => {
        const modal = document.querySelector('.modal');
        const card = modal.querySelector('[data-gear-row="wolf"] [data-stock="frostfang_bite"]');
        const transform = card ? getComputedStyle(card).transform : '';
        const focusable = [...modal.querySelectorAll('button:not([disabled]), [href], input:not([type="hidden"]), select, [tabindex]:not([tabindex="-1"])')]
            .filter(el => el.offsetParent !== null);
        const enabledGear = [...modal.querySelectorAll('[data-shop-section="gear"] .stock__item:not(:disabled)')];
        const slots = [...modal.querySelectorAll('[data-gear-slot]')];
        return {
            transform,
            enabledCount: enabledGear.length,
            allReachable: enabledGear.every(el => focusable.includes(el)),
            slotsNotFocusStops: slots.length > 0 && slots.every(s => !focusable.includes(s)),
        };
    });
    check(
        'task3: hover never scales, GamepadNav reaches all enabled gear cards, slots are display-only',
        navHover.transform === 'none' && navHover.enabledCount >= 1 && navHover.allReachable && navHover.slotsNotFocusStops,
        JSON.stringify(navHover)
    );

    // Mobile 360x740 & landscape 740x360: >=44px touch targets and zero horizontal overflow
    for (const [w, h] of [[360, 740], [390, 844], [740, 360]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(550);
        const mob = await run(() => {
            const modal = document.querySelector('.modal');
            const btns = [...modal.querySelectorAll('[data-shop-section="gear"] .stock__item')].filter(b => b.offsetParent !== null);
            return {
                docOverflow: document.documentElement.scrollWidth > innerWidth,
                modalOverflowX: modal.scrollWidth > modal.clientWidth + 1,
                minBtnH: btns.length ? Math.min(...btns.map(b => b.getBoundingClientRect().height)) : 0,
            };
        });
        check(
            `task3 ${w}x${h}: gear section has >=44px touch targets and zero horizontal overflow`,
            !mob.docOverflow && !mob.modalOverflowX && mob.minBtnH >= 44,
            JSON.stringify(mob)
        );
    }

    check('no page errors', errors.length === 0, errors.join('; '));
} finally {
    await browser.close();
}

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
