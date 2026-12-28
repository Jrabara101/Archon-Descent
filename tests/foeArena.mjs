// Shared arena for the Stage 4B enemy suites: an open 21x21 room (tiles 10..30) with named foes.
import { openGame } from './arenaKit.mjs';

export async function openFoes(url) {
    const kit = await openGame(url);
    await kit.page.evaluate(() => {
        const g = window.game;
        window.__open = Array.from({ length: 21 }, () => '.'.repeat(21));
        window.__room = ({ hero = [20, 20], rows = window.__open, cls = 'warrior', biome = 'storm' } = {}) => {
            delete g.pickEnemyTarget; g.meta.devNewBiomes = true; window.__map(rows, { cls }); g.textures.currentBiome = biome;
            g.flyShot = (a, b, via, color, cb) => cb(); // shots land at once
            window.__put(g.player, ...hero); g.player.turnNo = 0;
            return g;
        };
        window.__new = (id, x, y, extra = {}) => {
            const m = g.foeRegistry().find(k => k.id === id);
            return window.__foe(x, y, { codexKey: id, nativeKey: id, name: m.base.name, icon: m.base.icon, ai: m.base.ai, hp: 1000, maxHp: 1000, atk: 100, ...extra });
        };
        window.__turn = (n = 1, r = 0.99) => { for (let i = 0; i < n; i++) window.__rand(r, () => g.postTurnSystems()); };
        window.__marks = () => g.telegraphs.filter(t => t.kind).map(t => [t.x, t.y]);
        window.__put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
        window.__tiles = t => { const out = []; g.map.forEach((row, y) => row.forEach((v, x) => { if (v === t) out.push([x, y]); })); return out; };
        window.__kill = e => { e.hp = 0; g.checkEnemyDeaths(); };
        window.__has = (a, s) => g.hasStatus(a, s);
        window.__reload = () => {
            localStorage.setItem('archonDescent_autosave', JSON.stringify(g.serializeRun()));
            g.telegraphs = []; g.enemies = []; g.zones = []; g.resumeRun(); g.ui.closeAllModals(); g.updateFOV = () => {}; g.allies = [];
            for (const row of g.fog) row.fill(2);
            return g.enemies[0];
        };
    });
    return kit;
}
