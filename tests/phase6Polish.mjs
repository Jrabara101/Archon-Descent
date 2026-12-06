// Phase 6: Balance pass, Bond Heart perks (1-5♥ + 5♥ rename), Armory deep scaling,
// 5 new achievements, expanded Codex (7 tabs), Guide & What's New. Dev server :5176.
import { chromium } from 'playwright-core';

const URL = process.argv[2] || 'http://localhost:5176/';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(URL);
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg).catch(e => ({ __err: e.message.split('\n')[0] }));

await run(() => {
    const g = window.game;
    g.settings.showHowToPlay = false;
    try { localStorage.setItem('archonDescent_lastSeenVersion', '2.3.0'); } catch (e) {}
});

// ================= 1. Bond Heart perks (1..5♥) & 5♥ rename =================
let r = await run(() => {
    const g = window.game;
    const setBond = (bondXp, nickname = '') => {
        g.meta.companions = { ...g.meta.companions, wolf: { unlocked: true, tier: 2, bondXp, ...(nickname ? { nickname } : {}) } };
        g.meta.partySlots = 1; g.meta.party = ['wolf'];
        g.saveMeta();
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        return g.companions()[0];
    };

    const w1 = setBond(0);
    const aff1 = w1.affection, atk1 = w1.atk, hp1 = w1.maxHp;
    w1.level = 10; g.refreshCompanionStats(w1); g.knockDownCompanion(w1, 'test');
    const rev1 = g.getRevives()[0].price;
    const renameDenied = g.renameCompanion('wolf', 'Fang');

    const w2 = setBond(25);
    const aff2 = w2.affection;

    const w3 = setBond(70);
    w3.level = 6; w3.gauge = 0; g.addGauge(w3, 10);
    const gauge3 = w3.gauge; // content (1.0) * 1.1 = 11
    g.level = 5; g.companionFloorStart();
    const memBarked = !!w3.memoryBarked;

    const w4 = setBond(130);
    const aff4 = w4.affection;
    w4.level = 10; g.refreshCompanionStats(w4); g.knockDownCompanion(w4, 'test');
    const rev4 = g.getRevives()[0].price;

    const w5 = setBond(210);
    const hp5 = w5.maxHp, atk5 = w5.atk;
    const renameOk = g.renameCompanion('wolf', 'Silverfang');
    const liveName = g.companions()[0].name;
    g.endRunCompanions();
    const savedNick = g.companionState('wolf').nickname;

    return { aff1, aff2, aff4, gauge3, memBarked, rev1, rev4, renameDenied, renameOk, liveName, savedNick, hp1, hp5, atk1, atk5 };
});
check('Bond 1♥..4♥ perks: affection 60->70->80, 3♥ +10% gauge & memory bark, 4♥ -15% revive',
    r.aff1 === 60 && r.aff2 === 70 && r.aff4 === 80 && r.gauge3 === 11 && r.memBarked && r.rev4 < r.rev1 && r.rev1 === 240 && r.rev4 === 204, JSON.stringify(r));
check('Bond 5♥ perk: +5% stats, rename gated on 5♥, updates live companion & survives endRunCompanions',
    r.renameDenied === false && r.renameOk === true && r.liveName === 'Silverfang' && r.savedNick === 'Silverfang' && r.hp5 > r.hp1 && r.atk5 > r.atk1, JSON.stringify(r));

// ================= 2. Armory deep-floor scaling =================
r = await run(() => {
    const g = window.game;
    g.meta.arsenal = { cinderjaw_greataxe: 3 };
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.player.gold = 5000;
    g.level = 4; g.shopOffer = { level: 4, gear: [], arsenal: ['cinderjaw_greataxe'] };
    g.buyShopItem('cinderjaw_greataxe');
    const b04 = g.inventory.find(i => i && i.arsenalId === 'cinderjaw_greataxe').statBonus;

    g.inventory = Array(12).fill(null);
    g.level = 20; g.shopOffer = { level: 20, gear: [], arsenal: ['cinderjaw_greataxe'] };
    const desc20 = g.getShopStock().arsenal[0].desc;
    g.buyShopItem('cinderjaw_greataxe');
    const b20 = g.inventory.find(i => i && i.arsenalId === 'cinderjaw_greataxe').statBonus;
    return { b04, b20, desc20 };
});
check('Armory deep scaling: B04 stays +18 ATK, B20 scales to +40 ATK and notes it on shelf',
    r.b04 === 18 && r.b20 === 40 && /\+40 ATK at B20/.test(r.desc20), JSON.stringify(r));

// ================= 3. Five new achievements + lore_keeper fix =================
r = await run(async () => {
    const g = window.game;
    const { LORE_DB } = await import('/src/game/data.js');
    g.meta.achievements = {};
    g.meta.stats = {};
    g.meta.lore = LORE_DB.map((_, i) => i);
    g.meta.companions = {
        wolf: { unlocked: true, tier: 1, bondXp: 210, nickname: 'Silverfang' },
        drake: { unlocked: true, tier: 1, bondXp: 0 },
        golem: { unlocked: true, tier: 1, bondXp: 0 }
    };
    g.meta.partySlots = 3;
    g.meta.party = ['wolf', 'drake', 'golem'];
    g.saveMeta();

    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.player.gold = 5000;
    g.checkAchievements(); // full_pack, lore_keeper, soulbound_friend

    // Trigger Shatter reaction
    g.enemies = [];
    const foe = { x: g.player.x + 1, y: g.player.y, visualX: g.player.x + 1, visualY: g.player.y, name: 'Dummy', hp: 500, maxHp: 500, atk: 1, def: 0, xpReward: 0, icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 500, ghostDelay: 0, dying: false, deathTimer: 0 };
    g.enemies.push(foe);
    g.applyStatus(foe, 'burn', 3);
    g.applyStatus(foe, 'chill', 3);

    // Upgrade weapon to +5
    for (let i = 0; i < 5; i++) g.upgradeWeapon();

    // Seal a Black Market pact
    g.blackMarketOffer = { level: g.level, items: ['blood_oath', 'shattered_crown', 'abyssal_ledger'] };
    g.buyBlackMarketItem('blood_oath');

    const ach = Object.keys(g.meta.achievements || {});
    return {
        ach,
        reactionsSeen: g.meta.stats.reactionsSeen || [],
        pactsSealed: g.meta.stats.pactsSealed || {}
    };
});
check('5 new achievements + lore_keeper unlock cleanly and populate Codex trackers',
    ['lore_keeper', 'full_pack', 'soulbound_friend', 'elemental_alchemist', 'master_smith', 'dark_bargain'].every(id => r.ach.includes(id)) &&
    r.reactionsSeen.includes('shatter') && r.pactsSealed.blood_oath === 1, JSON.stringify(r));

// ================= 4. Hub Menagerie 5♥ rename UI =================
await run(() => { const g = window.game; g.ui.closeAllModals(); g.ui.navigate('hub'); });
await page.waitForSelector('[data-companion="wolf"] [data-rename-companion]', { timeout: 5000 });
await page.click('[data-companion="wolf"] [data-rename-companion]');
await page.fill('[data-companion="wolf"] .companion-rename__input', 'Frostbite');
await page.click('[data-companion="wolf"] [data-rename-save]');
await page.waitForTimeout(150);
r = await run(() => ({
    nick: window.game.companionState('wolf').nickname,
    title: (document.querySelector('[data-companion="wolf"] .companion-card__name') || {}).textContent || '',
    perkText: (document.querySelector('[data-companion="wolf"] [data-bond-perk]') || {}).textContent || ''
}));
check('Hub Menagerie 5♥ rename form persists nickname and displays Bond Perk',
    r.nick === 'Frostbite' && r.title === 'Frostbite' && /Soulbound/.test(r.perkText), JSON.stringify(r));

// ================= 5. Expanded Codex (7 tabs + Arrow navigation) =================
await run(() => window.game.ui.navigate('codex', { tab: 'bestiary' }));
await page.waitForSelector('.codex-tabs', { timeout: 5000 });
r = await run(() => [...document.querySelectorAll('[data-codex-tab]')].map(b => b.getAttribute('data-codex-tab')));
check('Codex exposes all 7 tabs in order',
    JSON.stringify(r) === JSON.stringify(['bestiary', 'companions', 'arsenal', 'market', 'lore', 'achievements', 'history']), JSON.stringify(r));

// ArrowRight from Bestiary moves to Companions
await page.focus('[data-codex-tab="bestiary"]');
await page.keyboard.press('ArrowRight');
await page.waitForSelector('[data-codex-companion]', { timeout: 5000 });
r = await run(() => ({
    count: document.querySelectorAll('[data-codex-companion]').length,
    wolfText: (document.querySelector('[data-codex-companion="wolf"]') || {}).textContent || ''
}));
check('Codex Companions tab renders all 9 companions with custom nickname and Bond Perk',
    r.count === 9 && /Frostbite/.test(r.wolfText) && /Soulbound/.test(r.wolfText), JSON.stringify(r));

await page.click('[data-codex-tab="arsenal"]');
await page.waitForSelector('[data-codex-arsenal]', { timeout: 5000 });
r = await run(() => ({
    reactions: document.querySelectorAll('[data-codex-reaction]').length,
    shatterText: (document.querySelector('[data-codex-reaction="shatter"]') || {}).textContent || '',
    enchants: document.querySelectorAll('[data-codex-enchant]').length,
    arsenal: document.querySelectorAll('[data-codex-arsenal]').length,
    classes: document.querySelectorAll('[data-codex-class]').length
}));
check('Codex Arsenal & Forge tab renders 4 reactions (Shatter Triggered), 8 enchants, 30 items across 6 classes',
    r.reactions === 4 && /Triggered/.test(r.shatterText) && r.enchants === 8 && r.arsenal === 30 && r.classes === 6, JSON.stringify(r));

await page.click('[data-codex-tab="market"]');
await page.waitForSelector('[data-codex-pact]', { timeout: 5000 });
r = await run(() => ({
    pacts: document.querySelectorAll('[data-codex-pact]').length,
    bloodText: (document.querySelector('[data-codex-pact="blood_oath"]') || {}).textContent || '',
    collars: document.querySelectorAll('[data-codex-collar]').length,
    supplies: document.querySelectorAll('[data-codex-supply]').length
}));
check('Codex Black Market tab renders 6 pacts (Blood Oath Sealed 1x), 8 collars, 8 supplies',
    r.pacts === 6 && /Sealed 1×/.test(r.bloodText) && r.collars === 8 && r.supplies === 8, JSON.stringify(r));

await page.click('[data-codex-tab="achievements"]');
await page.waitForSelector('[data-achievement="soulbound_friend"]', { timeout: 5000 });
r = await run(() => ({
    total: document.querySelectorAll('[data-achievement]').length,
    doneNew: ['full_pack', 'elemental_alchemist', 'master_smith', 'dark_bargain', 'soulbound_friend']
        .every(id => document.querySelector(`[data-achievement="${id}"]`)?.classList.contains('achievement--done'))
}));
check('Codex Achievements lists all 31 achievements with new Phase 1-5 achievements marked done',
    r.total === 31 && r.doneNew, JSON.stringify(r));

// ================= 6. What's New & How-to-Play on Title =================
await run(() => window.game.ui.navigate('title'));
await page.waitForSelector('.title-page__foot', { timeout: 5000 });
await page.getByRole('button', { name: /What's new/i }).click();
await page.waitForSelector('.news-list', { timeout: 5000 });
r = await run(() => {
    const items = [...document.querySelectorAll('.news-list li')].map(li => li.textContent);
    const joined = items.join(' ');
    return { n: items.length, ok: /Companions/.test(joined) && /Arcane Anvil/.test(joined) && /Black Market/.test(joined) && /Codex/.test(joined) };
});
check("What's New modal renders 8 bullets covering Phases 1-6", r.n === 8 && r.ok, JSON.stringify(r));
await page.getByRole('button', { name: 'Got it' }).click();

// ================= 7. Mobile & Landscape layout checks (360x740 & 800x360) =================
for (const vp of [{ width: 360, height: 740, label: '360x740' }, { width: 800, height: 360, label: '800x360' }]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const tab of ['companions', 'arsenal', 'market']) {
        await run(t => window.game.ui.navigate('codex', { tab: t }), tab);
        await page.waitForTimeout(150);
        r = await run(() => {
            const noOverflow = document.documentElement.scrollWidth <= window.innerWidth + 1;
            const minTabH = Math.min(...[...document.querySelectorAll('.codex-tabs .tab')].map(b => b.getBoundingClientRect().height));
            return { noOverflow, scrollW: document.documentElement.scrollWidth, vw: window.innerWidth, minTabH: Math.round(minTabH) };
        });
        check(`${vp.label} Codex (${tab}): no horizontal overflow and >=44px tabs`, r.noOverflow && r.minTabH >= 44, JSON.stringify(r));
    }
    await run(() => window.game.ui.navigate('hub'));
    await page.waitForSelector('[data-companion="wolf"] [data-rename-companion]', { timeout: 5000 });
    await page.waitForTimeout(150);
    r = await run(() => {
        const noOverflow = document.documentElement.scrollWidth <= window.innerWidth + 1;
        const btn = document.querySelector('[data-companion="wolf"] [data-rename-companion]');
        return { noOverflow, scrollW: document.documentElement.scrollWidth, vw: window.innerWidth, btnH: btn ? Math.round(btn.getBoundingClientRect().height) : 0 };
    });
    check(`${vp.label} Hub Menagerie 5♥ rename: no horizontal overflow and >=44px tap target`, r.noOverflow && r.btnH >= 44, JSON.stringify(r));
}

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed === 0 ? 'ALL PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
