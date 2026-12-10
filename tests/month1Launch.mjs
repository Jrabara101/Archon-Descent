// E2E verification for Month 1 Launch Foundations (v2.4.1).
// Usage: node tests/month1Launch.mjs [url]  (or via: node scripts/ci-smoke.mjs tests/month1Launch.mjs)
import { launchBrowser } from './browser.mjs';

const url = process.argv[2] || 'http://localhost:5173/';
const browser = await launchBrowser();
const errors = [];
const goatRequests = [];
let failed = 0;

const check = (name, ok, detail = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${ok ? '' : ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
    if (!ok) failed++;
};

function attachMonitors(page, label) {
    page.on('pageerror', e => errors.push(`${label} pageerror: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${label} console: ${m.text()}`); });
    page.on('request', req => {
        if (/goatcounter\.com/i.test(req.url())) goatRequests.push(`${label}: ${req.url()}`);
    });
}

async function dismissNewsIfShown(page) {
    const gotIt = page.locator('button', { hasText: 'Got it' });
    await gotIt.waitFor({ state: 'visible', timeout: 1200 }).catch(() => {});
    if (await gotIt.isVisible().catch(() => false)) {
        await gotIt.click();
        await gotIt.waitFor({ state: 'hidden', timeout: 5000 });
    }
}

try {
    // ---- 1. Default config on Title: pitch visible, version visible, Support hidden ----
    {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await ctx.newPage();
        attachMonitors(page, 'default-title');

        await page.goto(url);
        await page.waitForSelector('h1.wordmark', { timeout: 20000 });
        await dismissNewsIfShown(page);

        const info = await page.evaluate(() => ({
            pitch: document.querySelector('.title-page__pitch')?.textContent?.trim() || '',
            foot: document.querySelector('.title-page__foot')?.textContent || '',
            supportCount: document.querySelectorAll('[data-support-prompt]').length,
        }));
        check('Title displays fair-play tagline', info.pitch === 'Free. Fair. No energy. No ads. Works offline.', info);
        check('Title footer preserves What\'s new version text', /What's new in v\d+\.\d+\.\d+/.test(info.foot), info.foot);
        check('Support prompt stays hidden when support URLs are blank', info.supportCount === 0, info);
        await ctx.close();
    }

    // ---- 2. Support prompt (2 links -> modal + Escape + dismiss persistence) & Settings About/Privacy ----
    {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.addInitScript(() => {
            window.__SITE_CONFIG_OVERRIDE__ = {
                support: {
                    kofi: 'https://ko-fi.com/example',
                    itch: 'https://example.itch.io/archons-descent',
                    githubSponsors: '',
                },
                community: { discord: 'https://discord.gg/example' },
                goatcounterSite: 'archons-descent', // even configured, localhost must stay silent
            };
        });
        const page = await ctx.newPage();
        attachMonitors(page, 'support-multi');

        await page.goto(url);
        await page.waitForSelector('h1.wordmark', { timeout: 20000 });
        await dismissNewsIfShown(page);

        check('Support prompt renders on Title when configured', await page.locator('[data-support-prompt="title"]').isVisible());
        await page.locator('[data-support-prompt="title"] .support-prompt__action').click();
        await page.waitForSelector('[data-support-modal]', { timeout: 5000 });

        const modalLinks = await page.evaluate(() => [...document.querySelectorAll('[data-support-modal] a')].map(a => ({
            href: a.getAttribute('href'),
            target: a.getAttribute('target'),
            rel: a.getAttribute('rel'),
            text: a.textContent.trim(),
        })));
        check('Support modal lists both configured platforms safely',
            modalLinks.length === 2
            && modalLinks[0].href === 'https://ko-fi.com/example'
            && modalLinks[1].href === 'https://example.itch.io/archons-descent'
            && modalLinks.every(l => l.target === '_blank' && /noopener/.test(l.rel || '')),
            modalLinks);

        await page.keyboard.press('Escape');
        await page.waitForSelector('[data-support-modal]', { state: 'detached', timeout: 5000 });
        check('Escape closes Support modal cleanly', (await page.locator('[data-support-modal]').count()) === 0);

        await page.locator('[data-support-prompt="title"] [data-support-dismiss]').click();
        check('Dismiss hides Support prompt immediately', (await page.locator('[data-support-prompt]').count()) === 0);
        await page.reload();
        await page.waitForSelector('h1.wordmark', { timeout: 15000 });
        await dismissNewsIfShown(page);
        check('Support dismissal persists across reload', (await page.locator('[data-support-prompt]').count()) === 0);

        // Settings About & Privacy
        await page.goto(`${url}#/settings`);
        await page.waitForSelector('[data-about-panel]', { timeout: 10000 });
        const aboutText = await page.locator('[data-about-panel]').innerText();
        check('Settings About & privacy displays fair-play pitch and zero-cookie note',
            aboutText.includes('Free. Fair. No energy. No ads. Works offline.') && /zero cookies/i.test(aboutText),
            aboutText);
        check('Analytics toggle defaults checked', await page.locator('#set-analytics').isChecked());
        await page.locator('#set-analytics').click();
        check('Analytics toggle unchecks on click', !(await page.locator('#set-analytics').isChecked()));
        await page.reload();
        await page.waitForFunction(() => !!window.game, null, { timeout: 15000 });
        await page.goto(`${url}#/settings`);
        await page.waitForSelector('#set-analytics', { timeout: 10000 });
        check('Analytics opt-out persists across reload', !(await page.locator('#set-analytics').isChecked()));

        await ctx.close();
    }

    // ---- 3. Support prompt single link renders direct external <a> ----
    {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.addInitScript(() => {
            window.__SITE_CONFIG_OVERRIDE__ = {
                support: { kofi: 'https://ko-fi.com/solo', itch: '', githubSponsors: '' },
            };
        });
        const page = await ctx.newPage();
        attachMonitors(page, 'support-single');

        await page.goto(url);
        await page.waitForSelector('h1.wordmark', { timeout: 20000 });
        await dismissNewsIfShown(page);

        const link = await page.evaluate(() => {
            const a = document.querySelector('[data-support-prompt="title"] a.support-prompt__action');
            return a ? { href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') } : null;
        });
        check('Single support link renders as direct external anchor',
            !!link && link.href === 'https://ko-fi.com/solo' && link.target === '_blank' && /noopener/.test(link.rel || ''),
            link);
        await ctx.close();
    }

    // ---- 4. Daily Share (Death modal + Modes card + legacy dailyBest) + Deferred Minors ----
    {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        await ctx.addInitScript(() => {
            window.__COPIED__ = '';
            window.__SITE_CONFIG_OVERRIDE__ = {
                support: { kofi: 'https://ko-fi.com/example', itch: 'https://example.itch.io/archon', githubSponsors: '' },
            };
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: {
                    writeText: async text => { window.__COPIED__ = String(text); },
                },
            });
        });
        const page = await ctx.newPage();
        attachMonitors(page, 'daily-and-minors');

        await page.goto(url);
        await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
        await dismissNewsIfShown(page);

        // 4a. Daily Death share + Support prompt on Death
        const dailyMeta = await page.evaluate(() => {
            const g = window.game;
            g.settings.showHowToPlay = false;
            g.settings.reduceMotion = true;
            g.applySettings();
            g.startDailyChallenge();
            g.ui.closeAllModals();
            g.level = 3;
            g.player.lvl = 4;
            g.runStats.activeMs = 125000;
            g.lastAttacker = 'Lich';
            g.player.hp = 0;
            g.handleGameOver();
            // Open death modal immediately without waiting for dissolve timer
            if (g.playerDeathAnim && g.playerDeathAnim.payload) {
                const payload = g.playerDeathAnim.payload;
                g.playerDeathAnim = null;
                g.ui.openModal('death', payload);
            }
            return { key: g.dailyKey, cls: g.player.classType };
        });

        await page.waitForSelector('[data-copy-daily]', { timeout: 5000 });
        await page.locator('[data-copy-daily]').click();
        const deathCopy = await page.evaluate(() => ({
            text: window.__COPIED__,
            btnLabel: document.querySelector('[data-copy-daily]')?.textContent?.trim() || '',
            hasDeathSupport: !!document.querySelector('[data-support-prompt="death"]'),
        }));
        check('Death modal copies formatted Wordle-style Daily result',
            new RegExp(`^Archon's Descent Daily #\\d+ \\(${dailyMeta.key}\\)\\n⚔️ .+ Lv4 · B03 · 💀 Lich · 🕒 2:05\\nhttps://jrabara101\\.github\\.io/Archon-Descent/$`).test(deathCopy.text),
            deathCopy);
        check('Death Copy button confirms with Copied!', deathCopy.btnLabel.includes('Copied!'), deathCopy.btnLabel);
        check('Death modal shows dismissible Support prompt when configured', deathCopy.hasDeathSupport, deathCopy);

        // 4a-ii. Death -> SupportModal portal, unique dialog IDs, non-nested aria-modal, focus restore, tight pill
        const deathPillMetrics = await page.evaluate(() => {
            const modal = document.querySelector('.modal');
            const pill = document.querySelector('[data-support-prompt="death"]');
            const action = pill?.querySelector('.support-prompt__action');
            const dismiss = pill?.querySelector('.support-prompt__dismiss');
            const mr = modal?.getBoundingClientRect();
            const pr = pill?.getBoundingClientRect();
            const ar = action?.getBoundingClientRect();
            const dr = dismiss?.getBoundingClientRect();
            return {
                modalW: mr ? Math.round(mr.width) : 0,
                pillW: pr ? Math.round(pr.width) : 0,
                actionH: ar ? Math.round(ar.height) : 0,
                dismissW: dr ? Math.round(dr.width) : 0,
                dismissH: dr ? Math.round(dr.height) : 0,
            };
        });
        check('Death SupportPrompt pill fits its content (not stretched across modal) with >=44px targets',
            deathPillMetrics.pillW > 0 && deathPillMetrics.pillW < deathPillMetrics.modalW - 40
            && deathPillMetrics.actionH >= 44 && deathPillMetrics.dismissW >= 44 && deathPillMetrics.dismissH >= 44,
            deathPillMetrics);

        await page.locator('[data-support-prompt="death"] .support-prompt__action').click();
        await page.waitForSelector('[data-support-modal]', { timeout: 5000 });
        const portalCheck = await page.evaluate(() => {
            const supportBody = document.querySelector('[data-support-modal]');
            const supportDialog = supportBody?.closest('[role="dialog"]');
            const outerDialog = supportDialog?.parentElement?.closest('[role="dialog"]');
            const dialogs = [...document.querySelectorAll('.modal-backdrop .modal')];
            const topDialog = dialogs[dialogs.length - 1];
            const titleIds = [...document.querySelectorAll('[role="dialog"] h2[id]')].map(h => h.id);
            return {
                nestedInDialog: !!outerDialog,
                uniqueTitleIds: new Set(titleIds).size === titleIds.length && titleIds.length >= 2,
                topIsSupport: !!(topDialog && topDialog.querySelector('[data-support-modal]')),
                titleIds,
            };
        });
        check('Death -> SupportModal renders via portal (not nested aria-modal), unique title IDs, topmost modal',
            !portalCheck.nestedInDialog && portalCheck.uniqueTitleIds && portalCheck.topIsSupport,
            portalCheck);

        await page.keyboard.press('Escape');
        await page.waitForSelector('[data-support-modal]', { state: 'detached', timeout: 5000 });
        const afterEsc = await page.evaluate(() => ({
            deathStillOpen: !!document.querySelector('[data-copy-daily]'),
            focusRestoredToTrigger: document.activeElement === document.querySelector('[data-support-prompt="death"] .support-prompt__action'),
        }));
        check('Closing SupportModal from Death keeps Death open and restores focus to trigger',
            afterEsc.deathStillOpen && afterEsc.focusRestoredToTrigger,
            afterEsc);

        // 4b. Modes page Copy today's best
        await page.goto(`${url}#/modes`);
        await page.waitForSelector('[data-copy-daily-best]', { timeout: 10000 });
        await page.evaluate(() => { window.__COPIED__ = ''; });
        await page.locator('[data-copy-daily-best]').click();
        const modesCopy = await page.evaluate(() => window.__COPIED__);
        check('Modes card copies today\'s Daily best',
            modesCopy.includes(`(${dailyMeta.key})`) && modesCopy.includes('B03') && modesCopy.includes('💀 Lich'),
            modesCopy);

        // 4c. Legacy dailyBest (missing cls/lvl/killer, ms=0) renders clean copy
        await page.evaluate(key => {
            const g = window.game;
            g.meta.dailyBest = { date: key, depth: 5, ms: 0 };
            g.saveMeta();
            window.__COPIED__ = '';
        }, dailyMeta.key);
        await page.reload();
        await page.waitForFunction(() => !!window.game, null, { timeout: 15000 });
        await page.goto(`${url}#/modes`);
        await page.waitForSelector('[data-copy-daily-best]', { timeout: 10000 });
        await page.locator('[data-copy-daily-best]').click();
        const legacyCopy = await page.evaluate(() => window.__COPIED__);
        check('Legacy dailyBest copies cleanly with B05 and zero undefined',
            legacyCopy.includes('B05') && !/undefined|null|NaN/i.test(legacyCopy),
            legacyCopy);

        // 4d. Deferred minors: Scholar bounty XP log + Continue refreshPlayerStats without healing
        await page.evaluate(() => {
            const g = window.game;
            g.meta.scholar = 6; // +30% XP
            g.meta.vitality = 0;
            g.saveMeta();
            g.startGame('warrior');
            g.ui.closeAllModals();
            g.level = 4;
            g.activeBounty = { id: 'no_potion', failed: false };
            g.resolveBounty();
        });
        await page.waitForSelector('.logline', { timeout: 5000 });
        const bountyLog = await page.evaluate(() => {
            const lines = [...document.querySelectorAll('.logline')].map(el => el.textContent);
            return lines.find(l => l.includes('Bounty complete')) || '';
        });
        check('Bounty completion logs Scholar-scaled XP (+35 XP)', bountyLog.includes('+35 XP.'), bountyLog);

        const resumeResults = await page.evaluate(() => {
            const g = window.game;
            const baseMaxHp = g.player.maxHp;
            g.player.hp = 40;
            g.saveAutosave();
            g.returnToTitle();
            g.meta.vitality = 2; // +30 Max HP
            g.saveMeta();
            g.resumeRun();
            g.ui.closeAllModals();
            const out = { baseMaxHp, resumedMaxHp: g.player.maxHp, resumedHp: g.player.hp };
            g.returnToTitle();
            return out;
        });
        check('Continue refreshes Hub maxHp without healing damaged HP',
            resumeResults.resumedMaxHp === resumeResults.baseMaxHp + 30 && resumeResults.resumedHp === 40,
            resumeResults);

        // 4e. Hub tier scaling + Home/End tab keyboard navigation
        await page.goto(`${url}#/hub`);
        await page.waitForSelector('#hub-tab-warrior', { timeout: 10000 });
        const hubTiers = await page.evaluate(() => {
            const g = window.game;
            g.meta.vitality = 10; g.meta.power = 7; g.meta.fortune = 0; g.meta.ironSkin = 0;
            g.meta.arcaneWell = 0; g.meta.scholar = 0; g.meta.awakening = 0; g.meta.provisioner = 0;
            g.saveMeta();
            const t17 = g.getHubTier();
            g.meta.power = 8;
            g.saveMeta();
            const t18 = g.getHubTier();
            return { t17, t18 };
        });
        check('Hub tier transitions at rank 18 (not 8)', hubTiers.t17.tier === 0 && hubTiers.t18.tier === 1, hubTiers);

        await page.locator('#hub-tab-warrior').focus();
        await page.keyboard.press('End');
        const endState = await page.evaluate(() => ({
            activeId: document.activeElement?.id || '',
            rangerSelected: document.querySelector('#hub-tab-ranger')?.getAttribute('aria-selected'),
        }));
        check('Hub Skill Shop End key jumps to Ranger tab', endState.activeId === 'hub-tab-ranger' && endState.rangerSelected === 'true', endState);

        await page.keyboard.press('Home');
        const homeState = await page.evaluate(() => ({
            activeId: document.activeElement?.id || '',
            warriorSelected: document.querySelector('#hub-tab-warrior')?.getAttribute('aria-selected'),
        }));
        check('Hub Skill Shop Home key jumps back to Warrior tab', homeState.activeId === 'hub-tab-warrior' && homeState.warriorSelected === 'true', homeState);

        await ctx.close();
    }

    // ---- 5. Responsive layout & touch target checks (360x740 portrait, 667x375 & 800x360 short landscape) ----
    for (const vp of [
        { name: 'portrait-360x740', width: 360, height: 740, checkLandscapeFit: false, checkTitleTouch: true },
        { name: 'landscape-667x375', width: 667, height: 375, checkLandscapeFit: true, checkTitleTouch: false },
        { name: 'landscape-800x360', width: 800, height: 360, checkLandscapeFit: true, checkTitleTouch: false },
    ]) {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true });
        await ctx.addInitScript(() => {
            window.__SITE_CONFIG_OVERRIDE__ = {
                support: { kofi: 'https://ko-fi.com/example', itch: 'https://example.itch.io/archon', githubSponsors: '' },
            };
        });
        const page = await ctx.newPage();
        attachMonitors(page, vp.name);

        await page.goto(url);
        await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
        await dismissNewsIfShown(page);

        // Seed a saved run (Continue button present — worst-case Title menu) + today's dailyBest for Modes check
        await page.evaluate(() => {
            const g = window.game;
            g.settings.showHowToPlay = false;
            g.settings.reduceMotion = true;
            g.applySettings();
            g.startDailyChallenge();
            g.ui.closeAllModals();
            g.saveAutosave();
            g.returnToTitle();
            const info = g.getDailyInfo();
            g.meta.dailyBest = { date: info.key, depth: 4, ms: 90000, cls: info.cls, lvl: 3, killer: 'Goblin' };
            g.saveMeta();
        });
        await page.waitForSelector('h1.wordmark', { timeout: 10000 });
        await page.waitForTimeout(150);

        const layout = await page.evaluate(() => {
            const menu = document.querySelector('.menu')?.getBoundingClientRect();
            const foot = document.querySelector('.title-page__foot')?.getBoundingClientRect();
            const tag = document.querySelector('.title-page__tag')?.getBoundingClientRect();
            const spAct = document.querySelector('[data-support-prompt="title"] .support-prompt__action')?.getBoundingClientRect();
            const spDis = document.querySelector('[data-support-prompt="title"] .support-prompt__dismiss')?.getBoundingClientRect();
            const overlap = (a, b) => a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            return {
                overflowX: document.documentElement.scrollWidth - window.innerWidth,
                menuBottom: menu ? Math.round(menu.bottom) : 0,
                footBottom: foot ? Math.round(foot.bottom) : 0,
                footMenuOverlap: overlap(foot, menu),
                tagMenuOverlap: overlap(tag, menu),
                spActH: spAct ? Math.round(spAct.height) : 0,
                spDisW: spDis ? Math.round(spDis.width) : 0,
                spDisH: spDis ? Math.round(spDis.height) : 0,
                vh: window.innerHeight,
            };
        });
        check(`${vp.name}: zero horizontal overflow on Title (with Continue + Support)`, layout.overflowX <= 1, layout);
        if (vp.checkLandscapeFit) {
            check(`${vp.name}: landscape Title keeps menu & footer inside viewport with zero overlap`,
                layout.menuBottom <= layout.vh + 2 && layout.footBottom <= layout.vh + 2 && !layout.footMenuOverlap && !layout.tagMenuOverlap,
                layout);
        }
        if (vp.checkTitleTouch) {
            check(`${vp.name}: Title SupportPrompt controls meet >=44x44px touch target`,
                layout.spActH >= 44 && layout.spDisW >= 44 && layout.spDisH >= 44,
                layout);
        }

        // Modes page check: zero overflow and >=44px Copy today's best button
        await page.goto(`${url}#/modes`);
        await page.waitForSelector('[data-copy-daily-best]', { timeout: 10000 });
        const modesLayout = await page.evaluate(() => {
            const btn = document.querySelector('[data-copy-daily-best]')?.getBoundingClientRect();
            return {
                overflowX: document.documentElement.scrollWidth - window.innerWidth,
                btnH: btn ? Math.round(btn.height) : 0,
            };
        });
        check(`${vp.name}: Modes page has zero overflow and >=44px Copy today's best button`,
            modesLayout.overflowX <= 1 && modesLayout.btnH >= 44,
            modesLayout);

        // Death modal check: zero overflow, >=44px Copy daily & SupportPrompt buttons, non-stretched pill
        await page.evaluate(() => {
            const g = window.game;
            g.startDailyChallenge();
            g.ui.closeAllModals();
            g.level = 3; g.player.lvl = 4; g.runStats.activeMs = 65000; g.lastAttacker = 'Lich';
            g.player.hp = 0; g.handleGameOver();
            if (g.playerDeathAnim && g.playerDeathAnim.payload) {
                const payload = g.playerDeathAnim.payload;
                g.playerDeathAnim = null;
                g.ui.openModal('death', payload);
            }
        });
        await page.waitForSelector('[data-copy-daily]', { timeout: 5000 });
        const deathLayout = await page.evaluate(() => {
            const copy = document.querySelector('[data-copy-daily]')?.getBoundingClientRect();
            const pill = document.querySelector('[data-support-prompt="death"]')?.getBoundingClientRect();
            const modal = document.querySelector('.modal')?.getBoundingClientRect();
            const act = document.querySelector('[data-support-prompt="death"] .support-prompt__action')?.getBoundingClientRect();
            const dis = document.querySelector('[data-support-prompt="death"] .support-prompt__dismiss')?.getBoundingClientRect();
            return {
                overflowX: document.documentElement.scrollWidth - window.innerWidth,
                copyH: copy ? Math.round(copy.height) : 0,
                pillW: pill ? Math.round(pill.width) : 0,
                modalW: modal ? Math.round(modal.width) : 0,
                actH: act ? Math.round(act.height) : 0,
                disW: dis ? Math.round(dis.width) : 0,
                disH: dis ? Math.round(dis.height) : 0,
            };
        });
        check(`${vp.name}: Death modal has zero overflow, >=44px Copy & Support targets, tight pill`,
            deathLayout.overflowX <= 1 && deathLayout.copyH >= 44
            && deathLayout.actH >= 44 && deathLayout.disW >= 44 && deathLayout.disH >= 44
            && deathLayout.pillW > 0 && deathLayout.pillW < deathLayout.modalW - 32,
            deathLayout);

        await ctx.close();
    }

    check('Zero GoatCounter network pings emitted on localhost', goatRequests.length === 0, goatRequests);
    check('Zero page or console errors across all Month 1 E2E checks', errors.length === 0, errors);
} finally {
    await browser.close();
}

if (failed > 0) {
    console.error(`\nFAILED: ${failed} check(s) failed.`);
    process.exit(1);
}
console.log('\nALL MONTH 1 LAUNCH CHECKS PASSED.');
