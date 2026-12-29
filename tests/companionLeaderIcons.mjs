// E2E: when a companion leads, the belt shows that companion's own skill and ultimate icons
// (SVG art from companionSkillArt.js), not the old generic ✦ / ★ glyphs.
// Usage: node tests/companionLeaderIcons.mjs [url]
import { launchBrowser } from './browser.mjs';

const url = process.argv[2] || 'http://localhost:5173/';
const browser = await launchBrowser();
const errors = [];
let failed = 0;
const check = (name, ok, detail = '') => {
    console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${ok ? '' : ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
    if (!ok) failed++;
};

const GROUPS = [['wolf', 'drake', 'golem'], ['wisp', 'nyx', 'moth'], ['corvus', 'chompers', 'sporeling'],
    ['rattles', 'cogwick', 'owl'], ['turtle', 'toad', 'stag'], ['quill', 'stormwing'], ['sanguine', 'voidling']];

try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

    for (const group of GROUPS) {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!(window.game && window.game.settings && window.game.meta), null, { timeout: 20000 });
        await page.evaluate((companions) => {
            const g = window.game;
            g.settings.showHowToPlay = false;
            g.settings.touchControls = 'off';
            g.settings.reduceMotion = true;
            g.applySettings();
            for (const id of companions) g.meta.companions[id] = { unlocked: true, tier: 1, bondXp: 0 };
            g.meta.partySlots = companions.length;
            g.meta.party = companions;
            g.startGame('warrior');
            g.ui.closeAllModals();
            g.transition = null;
            g.companions().forEach(c => { c.level = 6; g.refreshCompanionStats(c); c.hp = c.maxHp; c.gauge = 100; c.skillCd = 0; });
            g.updateStatsUI();
        }, group);
        await page.waitForSelector('.hud', { timeout: 10000 });

        for (const cid of group) {
            await page.evaluate((cid) => { window.game.setLeader(cid, { immediate: true }); window.game.updateStatsUI(); }, cid);
            await page.waitForSelector(`[data-belt-leader="${cid}"]`, { timeout: 3000 }).catch(() => {});
            const r = await page.evaluate((cid) => {
                const belt = document.querySelector(`[data-belt-leader="${cid}"]`);
                if (!belt) return { belt: false };
                const g = window.game;
                const kit = g.buildLeaderKitHud();
                const slot = (s) => belt.querySelector(`[data-slot="${s}"]`);
                const sk = slot('ability-1'), ult = slot('ability-ult');
                return {
                    belt: true,
                    skillArt: !!sk?.querySelector('svg.skill-svg .skill-art'),
                    ultArt: !!ult?.querySelector('svg.skill-svg .skill-art'),
                    skillId: sk?.getAttribute('data-art'),
                    ultId: ult?.getAttribute('data-art'),
                    wantSkill: kit.skill.id,
                    wantUlt: kit.ultimate.id,
                    placeholder: /[✦★]/.test((sk?.textContent || '') + (ult?.textContent || '')),
                    tags: [/\d+/.test(sk?.querySelector('.comp-slot__tag')?.textContent || ''), ult?.textContent.includes('ULT')],
                };
            }, cid);
            check(`${cid}: leader belt mounts`, r.belt, r);
            if (!r.belt) continue;
            check(`${cid}: skill slot draws ${r.wantSkill} art`, r.skillArt && r.skillId === r.wantSkill, r);
            check(`${cid}: ultimate slot draws ${r.wantUlt} art`, r.ultArt && r.ultId === r.wantUlt, r);
            check(`${cid}: no generic ✦/★ placeholder left`, !r.placeholder, r);
            check(`${cid}: Energy cost / ULT tags shown`, r.tags[0] && r.tags[1], r);
        }
    }
    check('no page errors', errors.length === 0, errors);
} catch (e) {
    console.log('FAIL | crashed :: ' + (e && e.stack || e));
    failed++;
} finally {
    await browser.close();
}
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
