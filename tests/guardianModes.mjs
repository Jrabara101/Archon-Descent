// Stage 4A Task 8: Codex, story, Boss Rush, and fights with everything stripped away.
// Usage: node tests/guardianModes.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);

const count = async on => {
    await page.evaluate(v => { const g = window.game; g.meta.devNewBiomes = v; g.meta.bestiary = {}; g.saveMeta(); g.ui.closeAllModals(); g.ui.navigate('title'); }, on);
    await page.evaluate(() => window.game.ui.navigate('codex', { tab: 'bestiary' }));
    await page.waitForSelector('.codex__progress');
    return { text: await page.locator('.codex__progress').first().innerText(), cards: await page.locator('.beast').count() };
};
const off = await count(false), on = await count(true);
check('the Codex shows 40 more creatures with the switch on, and today\'s count with it off', off.cards === 21 && on.cards === 61 && off.text.includes('0 of 21') && on.text.includes('0 of 61'), { off, on });
await page.evaluate(() => window.game.ui.navigate('title'));

const rush = await page.evaluate(() => {
    const g = window.game, out = []; g.meta.devNewBiomes = true; g.checkLevelUp = () => {};
    for (const pick of [0, 1]) {
        g.meta.stats = { ...g.meta.stats, bossRushUnlocked: true }; const un = g.isBossRushUnlocked; g.isBossRushUnlocked = () => true; g.startBossRush('warrior'); g.isBossRushUnlocked = un; g.ui.closeAllModals();
        g.bossRushOrder = window.__b.TIERS.map(t => t[pick] || t[0]); g.transition = null; g.bossRushIndex = 0; g.generateLevel(); let finished = 0; const fin = g.finishBossRush; g.finishBossRush = () => { finished++; };
        const seen = [];
        for (let i = 0; i < 6; i++) {
            const b = g.enemies.find(e => e.isBoss); const clean = g.telegraphs.length === 0 && g.enemies.filter(e => e.gs || e.exposed).every(e => e === b && !e.exposed && !(e.gs && e.gs.move));
            g.player.x = b.x; g.player.y = b.y + 4; for (let t = 0; t < 9; t++) { g.player.hp = g.player.maxHp = 1e6; g.player.statuses = []; g.postTurnSystems(); }
            b.hp = 0; g.checkEnemyDeaths(); seen.push({ key: b.codexKey, clean, left: g.telegraphs.filter(t => t.kind).length }); g.transition = null; g.advanceBossRush(); g.ui.closeAllModals(); g.transition = null;
        }
        delete g.finishBossRush; out.push({ seen, finished });
    }
    g.bossRushMode = false; return out;
});
const BONE = ['bone_colossus', 'bone_bishop'], FORGE = ['molten_behemoth', 'anvil_king'], TIDE = ['tidemother', 'leviathan'], VOID = ['void_archon_prime', 'hollow_king'];
const names = rush.map(r => r.seen.map(s => s.key));
check('Boss Rush meets the path\'s own six guardians, in both roads', [[BONE, FORGE, TIDE, ['fallen_saint'], ['storm_herald'], VOID], [BONE, ['rime_warden'], ['mother_mycelia'], ['prism_tyrant'], ['the_maw'], VOID]].every((road, i) => names[i].length === 6 && road.every((who, k) => who.includes(names[i][k]))), names);
check('nothing carries over from one guardian to the next, and the rush ends once', rush.every(r => r.finished === 1 && r.seen.every(s => s.clean && s.left === 0)), rush);

const story = await page.evaluate(async () => {
    const { BOSS_ACT_LORE } = await import('/src/game/data.js');
    const g = window.game, toasts = []; let epilogues = 0; g.showLoreToast = t => toasts.push(t); g.openEpilogue = () => { epilogues++; };
    g.updateSettings({ storyMode: true }); const out = [];
    for (const m of g.guardianRegistry()) {
        g.meta.stats.bossesDefeated = []; toasts.length = 0; window.__arenaOf(m); g.recordBossKill(m.id); g.recordBossKill(m.id); const said = k => toasts.filter(t => t === BOSS_ACT_LORE[m.id][k]).length; out.push({ id: m.id, pre: said('pre'), post: said('post') });
    }
    await new Promise(r => setTimeout(r, 2700)); // the epilogue waits for the death to play out
    delete g.showLoreToast; delete g.openEpilogue; return { out, epilogues };
});
check('each guardian tells its two story lines once; only the Void\'s leaves the last word to the epilogue', story.epilogues === 1 && story.out.length === 10 && story.out.every(s => s.pre === 1 && s.post === (s.id === 'hollow_king' ? 0 : 1)), story);

const bare = await page.evaluate(() => {
    const g = window.game, out = [];
    for (const m of g.guardianRegistry()) {
        const b = window.__arenaOf(m); g.allies = []; g.checkLevelUp = () => {};
        const strip = () => { g.destructibles.forEach(d => { g.map[d.y][d.x] = 1; }); g.destructibles = []; g.map.forEach((row, y) => row.forEach((t, x) => { if (t >= 19) row[x] = 1; })); };
        let acted = 0, move = null;
        for (let t = 0; t < 60; t++) { strip(); g.player.hp = g.player.maxHp = 1e6; g.player.statuses = []; const was = `${b.x},${b.y},${b.gs.n}`; g.postTurnSystems(); if (`${b.x},${b.y},${b.gs.n}` !== was || g.telegraphs.length) acted++; }
        const n = b.gs.n; b.hp = 0; g.checkEnemyDeaths(); out.push({ id: m.id, n, acted, dead: b.dying });
    }
    return out;
});
check('with its crates, crystals, barrels, flesh and caps all gone, every guardian still acts and dies', bare.every(b => b.n >= 4 && b.acted >= 10 && b.dead), bare);
await done();
