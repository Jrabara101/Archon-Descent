// Shared duel for the Stage 4A guardian suites: an open 21x21 room (tiles 10..30), one guardian, one hero.
import { openGame } from './arenaKit.mjs';

export async function openDuel(url) {
    const kit = await openGame(url);
    await kit.page.evaluate(() => {
        const g = window.game;
        window.__open = Array.from({ length: 21 }, () => '.'.repeat(21));
        // hero/boss are [x, y]; hp is out of 10000; cd 1 opens the signature on the first turn
        window.__duel = (id, { hero = [18, 20], boss = [28, 20], hp = 10000, phase = 1, cd = 1, rows = window.__open, cls = 'warrior', crates = [] } = {}) => {
            const m = g.guardianRegistry().find(k => k.id === id);
            g.meta.devNewBiomes = true; window.__map(rows, { cls }); g.isBossArena = true; g.level = 10; g.textures.setBiome?.(m.biome); g.textures.currentBiome = m.biome;
            g.player.x = g.player.visualX = hero[0]; g.player.y = g.player.visualY = hero[1];
            for (const [x, y, type] of crates) g.placeDestructible(x, y, type || 'crate');
            const b = window.__foe(boss[0], boss[1], { isBoss: true, phase, ai: 'telegraph', codexKey: id, name: m.name, hp, maxHp: 10000, atk: 100, gs: { cd, healed: 0, n: 0 } });
            return { g, b, m, p: g.player };
        };
        window.__turn = (n = 1, r = 0.99) => { for (let i = 0; i < n; i++) window.__rand(r, () => g.postTurnSystems()); };
        window.__tiles = t => { const out = []; g.map.forEach((row, y) => row.forEach((v, x) => { if (v === t) out.push([x, y]); })); return out; };
        window.__marks = () => g.telegraphs.filter(t => t.kind).map(t => [t.x, t.y]);
        window.__put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
        window.__stunLeft = b => (b.statuses.find(s => s.type === 'stun') || { turns: 0 }).turns;
        // Save, wipe, load. Returns the reloaded guardian.
        window.__reload = () => {
            localStorage.setItem('archonDescent_autosave', JSON.stringify(g.serializeRun()));
            g.telegraphs = []; g.enemies = []; g.zones = []; g.resumeRun(); g.ui.closeAllModals(); g.updateFOV = () => {}; g.allies = [];
            for (const row of g.fog) row.fill(2);
            return g.enemies.find(e => e.isBoss);
        };
    });
    return kit;
}
