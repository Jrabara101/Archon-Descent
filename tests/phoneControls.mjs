// The touch controls never cover each other, from small phones to tablets, leading as hero or companion.
// Usage: node tests/phoneControls.mjs [url] [folder for screenshots]
import { openGame } from './arenaKit.mjs';
const { page, check, done } = await openGame(process.argv[2] || undefined), dir = process.argv[3];
await page.evaluate(() => { const g = window.game; g.settings.showHowToPlay = false; g.meta.companions = { wolf: { unlocked: true, tier: 1, bondXp: 0 } }; g.meta.party = ['wolf']; g.updateSettings({ touchControls: 'on' }); });
for (const [w, h] of [[320, 568], [344, 882], [360, 640], [375, 667], [390, 844], [393, 852], [412, 915], [430, 932], [460, 900], [480, 900], [720, 1100], [667, 375]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => { const g = window.game; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; g.enemies = []; g.companions()[0].level = 12; g.player.consumables = { bomb: 1, teleport_scroll: 1, revive_token: 1 }; });
    for (const lead of ['hero', 'wolf']) {
        await page.evaluate(l => { const g = window.game; g.setLeader(l, { silent: true }); g.updateStatsUI(); g.emitHud(); }, lead); await page.waitForTimeout(250);
        const r = await page.evaluate(() => {
            const seen = s => [...document.querySelectorAll(s)].filter(e => e.offsetWidth > 0).map(e => { const b = e.getBoundingClientRect(); return { s, l: b.left, t: b.top, r: b.right, b: b.bottom }; });
            const pad = seen('.pad__btn'), rest = [...seen('.belt'), ...seen('.belt__energy'), ...seen('.pack-strip')], taps = [...pad, ...seen('.belt button'), ...seen('.pack-slot')];
            return { pad: pad.length, belt: seen('.belt').length, back: seen('[data-lead-hero]').length,
                rows: seen('.belt').concat(seen('.pack-strip'), seen('.belt__energy')).some((a, i, all) => all.some((b, j) => j > i && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1)),
                ctl: seen('.party-controls').some(a => [...seen('.pack-strip'), ...seen('.belt'), ...seen('.zoom-controls'), ...seen('.vitals'), ...seen('.stage__minimap')].some(b => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t)),
                over: rest.filter(a => pad.some(p => p.l < a.r && p.r > a.l && p.t < a.b && p.b > a.t)).map(a => a.s),
                off: taps.filter(a => a.l < 0 || a.t < 0 || a.r > innerWidth || a.b > innerHeight).length, small: taps.filter(a => a.r - a.l < 43.5 || a.b - a.t < 43.5).length };
        });
        check(`${w}x${h} ${lead}: pad and belt keep apart, on screen, big enough to tap`, r.pad === 9 && r.belt === 1 && !r.over.length && !r.rows && !r.ctl && !r.off && !r.small, JSON.stringify(r));
        if (lead === 'wolf') check(`${w}x${h}: there is a way back to the hero`, r.back > 0, JSON.stringify(r));
        if (dir && w < 400) await page.screenshot({ path: `${dir}/ctl-${w}-${lead}.png` });
    }
}
await done();
