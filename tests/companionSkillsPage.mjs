// Stage 5A screens: skill icons, buying and choosing in the Menagerie, the two-skill belt with Energy, the Codex.
// Usage: node tests/companionSkillsPage.mjs [url] [folder for screenshots]
import { openGame } from './arenaKit.mjs';
const kit = await openGame(process.argv[2] || undefined), { page, check, done } = kit, dir = process.argv[3];
const shot = n => dir && page.screenshot({ path: `${dir}/5a-${n}.png` }), wait = ms => page.waitForTimeout(ms);
const over = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
await page.evaluate(() => { const g = window.game; g.settings.showHowToPlay = false; g.meta.souls = 200; g.meta.companions = { wolf: { unlocked: true, tier: 1, bondXp: 0 } }; g.meta.party = ['wolf']; g.saveMeta(); g.ui.navigate('hub', { tab: 'menagerie' }); });
await wait(500);
if (!await page.locator('[data-companion="wolf"]').count()) { await page.getByRole('tab', { name: /menagerie/i }).first().click(); await wait(400); }
const wolf = page.locator('[data-companion="wolf"]'), sk = id => wolf.locator(`[data-comp-skill="${id}"]`), n = l => l.count();
check('each card shows five drawn icons', await n(wolf.locator('.companion-abilities svg.skill-svg')) === 2 && await n(wolf.locator('[data-comp-skill] svg.skill-svg')) === 3);
check('all nineteen companions show theirs', await n(page.locator('[data-comp-skill] svg.skill-svg')) === 57);
check('Energy, wait time and price are shown', /35 Energy/.test(await sk('rend').innerText()) && /5 turns/.test(await sk('rend').innerText()) && /60/.test(await sk('rend').innerText()), await sk('rend').innerText());
check('a locked companion sells no skills', await n(page.locator('[data-companion="nyx"] [data-buy-comp-skill]')) === 0);
await sk('rend').locator('[data-buy-comp-skill]').click(); await wait(200);
const st = () => page.evaluate(() => { const c = window.game.meta.companions.wolf; return JSON.stringify([window.game.meta.souls, c.ownedSkills, c.loadout]); });
check('buying puts it in slot 2', await st() === '[140,["rend"],["pounce","rend"]]', await st());
check('focus moves to the new slot buttons after buying', await page.evaluate(() => document.activeElement.getAttribute('aria-label')) === 'Rend in slot 2', await page.evaluate(() => document.activeElement.outerHTML.slice(0, 160)));
check('a slot button with nothing to do says so', await sk('pounce').locator('[data-comp-slot="1"]').getAttribute('aria-disabled') === 'true' && await sk('rend').locator('[data-comp-slot="1"]').getAttribute('aria-disabled') !== 'true');
const pressed = (id, s) => sk(id).locator(`[data-comp-slot="${s}"]`).getAttribute('aria-pressed');
check('the slots show what is chosen', await pressed('pounce', 1) === 'true' && await pressed('rend', 2) === 'true' && await pressed('rend', 1) === 'false');
await sk('rend').locator('[data-comp-slot="1"]').click(); await wait(200); check('choosing slot 1 swaps them', /\["rend","pounce"\]/.test(await st()), await st());
await sk('pounce').locator('[data-comp-slot="2"]').click(); await wait(200); check('pressing slot 2 again empties it', /\["rend",null\]/.test(await st()), await st());
await sk('pounce').locator('[data-comp-slot="2"]').click(); await wait(200);
await sk('blood_scent').locator('[data-buy-comp-skill]').click(); await wait(200); check('a third skill waits its turn', /\["rend","pounce"\]/.test(await st()), await st());
await wolf.scrollIntoViewIfNeeded(); await shot('menagerie-pc'); check('Menagerie fits the desktop', !await over());
await page.setViewportSize({ width: 390, height: 844 }); await wait(300); await sk('pounce').scrollIntoViewIfNeeded(); await shot('menagerie-phone'); check('Menagerie fits a phone', !await over());
const small = await wolf.locator('[data-comp-slot], [data-buy-comp-skill]').evaluateAll(bs => bs.map(b => b.getBoundingClientRect()).filter(b => b.height < 43.5).length); check('buttons are big enough to tap', small === 0, String(small));
// ---- the belt while steering
for (const [tag, w, h, touch] of [['pc', 1280, 800], ['phone', 390, 844, true], ['small', 360, 740, true], ['landscape', 667, 375, true]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(({ touch }) => { const g = window.game; g.updateSettings && g.updateSettings({ touchControls: touch ? 'on' : 'off' }); g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; g.enemies = []; const c = g.companions()[0]; c.level = 12; c.energy = 30; c.skill2Cd = 3; g.setLeader('wolf', { silent: true }); g.player.consumables = { bomb: 1, teleport_scroll: 1, revive_token: 1 }; g.updateStatsUI(); g.emitHud(); }, { touch: !!touch });
    await wait(500);
    const b = await page.evaluate(() => { const q = s => document.querySelector('[data-belt-leader="wolf"] ' + s), belt = document.querySelector('[data-belt-leader="wolf"]'); if (!belt) return null; const box = belt.getBoundingClientRect(), e = belt.querySelector('.belt__energy'), eb = e && e.getBoundingClientRect(), lab = s => q(s) && q(s).getAttribute('aria-label'); return { art: ['passive', 'ability-1', 'ability-2', 'ability-ult'].map(s => !!q(`[data-slot="${s}"] svg.skill-svg`)).join(), one: lab('[data-slot="ability-1"]'), two: lab('[data-slot="ability-2"]'), energy: e && e.getAttribute('aria-valuenow'), clear: (() => { const p = document.querySelector('.pad'); if (!p || !eb) return !!eb; const r = p.getBoundingClientRect(); return !r.width || eb.left >= r.right || eb.top >= r.bottom || eb.bottom <= r.top; })(), strip: (() => { const p = document.querySelector('.pack-strip'); if (!p || !eb) return false; const r = p.getBoundingClientRect(), x = s => { const n = document.querySelector(s); if (!n) return false; const o = n.getBoundingClientRect(); return o.width > 0 && o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top; }; return !x('.belt__energy') && !x('.belt'); })(), fits: [...belt.children].every(k => { const r = k.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.top >= 0; }) }; });
    check(`${tag}: belt has a passive, two skills and the ultimate, all drawn`, b && b.art === 'true,true,true,true', JSON.stringify(b));
    check(`${tag}: Energy bar reads 30`, b && b.energy === '30', JSON.stringify(b)); check(`${tag}: everything on the belt is on screen`, b && b.fits, JSON.stringify(b));
    check(`${tag}: the Energy bar covers no move button`, b && b.clear, JSON.stringify(b));
    check(`${tag}: carried supplies stay clear of the Energy bar`, b && b.strip, JSON.stringify(b));
    check(`${tag}: a skill without the Energy for it says so`, b && /needs 35 Energy/.test(b.one) && /ready in 3 turns/.test(b.two), JSON.stringify(b)); await shot('belt-' + tag);
}
const states = await page.evaluate(async () => { const g = window.game, c = g.companions()[0], w = () => new Promise(r => setTimeout(r, 200)), l = () => document.querySelector('[data-slot="ability-2"]').getAttribute('aria-label'); c.level = 5; g.emitHud(); await w(); const locked = l(); c.level = 12; c.skills = ['rend', null]; g.emitHud(); await w(); return [locked, l()]; });
check('slot 2 says it opens at level 10, or that it is empty', /level 10/.test(states[0]) && /empty/i.test(states[1]), JSON.stringify(states));
await page.setViewportSize({ width: 1280, height: 800 }); await page.evaluate(() => { window.game.ui.navigate('codex', { tab: 'companions' }); }); await wait(600);
if (!await page.locator('.codex-card').count()) { await page.getByRole('tab', { name: /companions/i }).first().click(); await wait(400); }
const codex = await page.locator('main').innerText(); check('the Codex lists every skill with its icon', /Blood Scent/.test(codex) && /Nutrient Spores/.test(codex) && await page.locator('main svg.skill-svg').count() === 95, String(await page.locator('main svg.skill-svg').count())); await shot('codex');
await done();
