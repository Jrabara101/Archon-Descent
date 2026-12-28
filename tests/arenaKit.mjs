// Shared page helpers for the stage 3 terrain suites: a blank, fully visible arena and simple actors.
import { launchBrowser } from './browser.mjs';

export async function openGame(url) {
    const browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    await page.goto(url || 'http://localhost:5174/');
    await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
    let failed = 0;
    const check = (name, ok, detail = '') => {
        console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail))}`);
        if (!ok) failed++;
    };
    const done = async () => {
        check('no page errors', errors.length === 0, errors.join(' | '));
        await browser.close();
        console.log(failed ? `${failed} FAILED` : 'ALL PASS');
        process.exit(failed ? 1 : 0);
    };
    await page.evaluate(async () => {
        const g = window.game;
        window.__b = await import('/src/game/biomes.js');
        // Walls everywhere except `rows`: strings whose characters are tiles, placed at (ox, oy).
        // # wall, . floor, I ice, S stairs, L lava, X chasm, W web, C crate, G grass, ~ shallow, O oil,
        // K crystal, U puffcap, R rubble, B beam, Z charged, F flesh, P plate, > ladder; @ hero start on floor.
        const T = { '#': 0, '.': 1, '@': 1, S: 3, C: 4, K: 4, U: 4, L: 7, W: 8, X: 11, '>': 13, I: 19, G: 20, '~': 21, O: 22, R: 23, P: 24, B: 25, Z: 26, F: 27, V: 15 };
        window.__map = (rows, { ox = 10, oy = 10, cls = 'warrior' } = {}) => {
            g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
            g.level = 7; g.isBossArena = false; g.darknessFloor = false; g.unstableFloor = false; g.floorType = null; g.floorState = {};
            for (const k of ['enemies', 'allies', 'relics', 'talents', 'chests', 'shrines', 'destructibles', 'itemsOnGround', 'secretWalls', 'zones', 'playerTraps', 'captives', 'smokeClouds', 'telegraphs', 'pendingIgnites', 'ambushTriggers', 'hordeTriggers', 'torches']) g[k] = [];
            g.trapStates = {}; g.currents = {}; g.terrainClock = 0; g.activeBounty = null; g.activeMutators = [];
            g.terrainPlates = {};
            for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = 0; g.fog[y][x] = 2; }
            g.stairs = { x: -1, y: -1 };
            rows.forEach((row, j) => [...row].forEach((ch, i) => {
                const x = ox + i, y = oy + j;
                g.map[y][x] = T[ch] ?? 1;
                if (ch === 'S') g.stairs = { x, y };
                if (ch === 'C') g.destructibles.push({ x, y, hp: 1, type: 'crate' });
                if (ch === 'K') g.destructibles.push({ x, y, hp: 2, type: 'crystal' });
                if (ch === 'U') g.destructibles.push({ x, y, hp: 1, type: 'puffcap', flammable: true });
                if (ch === '@') { g.player.x = g.player.visualX = x; g.player.y = g.player.visualY = y; }
            }));
            g.player.hp = g.player.maxHp = 100000; g.player.path = []; g.player.statuses = []; g.player.diagDebt = 0; g.player.hasteTurns = 0;
            g.updateFOV = () => {};
            return g;
        };
        window.__foe = (x, y, extra = {}) => {
            const e = { x, y, visualX: x, visualY: y, name: 'Goblin', hp: 500, maxHp: 500, atk: 1, def: 0, xpReward: 1, icon: 'x', color: '#fff',
                codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0,
                ghostHp: 500, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0, ...extra };
            g.enemies.push(e); return e;
        };
        // A sturdy companion, standing at (x, y)
        window.__wolf = (x, y) => {
            g.spawnParty(); let c = g.companions()[0];
            g.allies = [c]; c.x = c.visualX = x; c.y = c.visualY = y; c.hp = c.maxHp = 100000; c.down = false; c.statuses = []; c.path = [];
            return c;
        };
        window.__rand = (v, fn) => { const r = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = r; } };
        window.__logs = fn => { const out = []; const o = g.logMessage; g.logMessage = function (m, c) { out.push(m); return o.call(this, m, c); }; try { fn(); } finally { g.logMessage = o; } return out; };
        window.__at = a => [a.x - 10, a.y - 10];
        // Did the new terrain cut the stairs off? (A shrine in a doorway sometimes does, with or without it.)
        window.__cutByTerrain = g => {
            const open = () => g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`);
            if (open()) return false;
            const map = g.map, objects = g.destructibles;
            const added = objects.filter(d => d.type === 'crystal' || d.type === 'puffcap');
            g.map = map.map((row, y) => row.map((t, x) => (t >= 19 || added.some(d => d.x === x && d.y === y) ? 1 : t)));
            g.destructibles = objects.filter(d => !added.includes(d));
            const was = open(); g.map = map; g.destructibles = objects;
            return was;
        };
        // A generated floor on a path through `id`
        window.__floorIn = (id, level, floorType = null) => {
            const { BIOMES, TIERS } = window.__b;
            delete g.updateFOV; g.meta.devNewBiomes = true; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
            g.biomePath = TIERS.map((t, i) => (i === BIOMES[id].tier ? id : t[0]));
            g.pendingFloorType = floorType; g.level = level; g.generateLevel(); g.ui.closeAllModals(); return g;
        };
        // The real arena of one guardian. An old biome rolls between two, so build until this one turns up.
        window.__arenaOf = m => {
            const level = [5, 10, 15, 20, 25, 30][window.__b.BIOMES[m.biome].tier];
            for (let i = 0; i < 60; i++) { window.__floorIn(m.biome, level); const b = g.enemies.find(e => e.isBoss); if (b && b.codexKey === m.id) return b; }
            throw new Error(`${m.id} never held its arena`);
        };
    });
    return { browser, page, check, done, errors };
}
