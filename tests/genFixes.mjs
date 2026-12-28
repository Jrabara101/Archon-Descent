// Stage 4C Task 1: what the floor generator must never do. Usage: node tests/genFixes.mjs [url] [seconds per part, default 18]
import { readFileSync, readdirSync } from 'node:fs';
import { openGame } from './arenaKit.mjs';
const MS = (Number(process.argv[3]) || 18) * 1000;
const kits = await Promise.all([0, 1].map(() => openGame(process.argv[2])));
const { check, done } = kits[0];
const src = d => readdirSync(d, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? src(`${d}/${f.name}`) : f.name.endsWith('.js') ? [`${d}/${f.name}`] : []));
const bad = src('src/game').filter(f => /sort\(\(\) =>/.test(readFileSync(f, 'utf8')));
check('no shuffle by random comparator is left', bad.length === 0, bad);

const setup = kit => kit.page.evaluate(() => {
    const g = window.game; for (const k of ['drawMinimap', 'saveMeta', 'updateStatsUI', 'updateInventoryUI']) g[k] = () => {};
    window.__build = (seed, L) => { g.meta.devNewBiomes = true; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; g.dailyMode = true; g.dailySeed = seed; g.runSeed = seed; g.recentFloors = []; g.floorLog = []; g.level = L; g.allies = [{ type: 'companion', id: 'x', x: 30, y: 30, visualX: 30, visualY: 30, hp: 9, maxHp: 9, statuses: [], down: false }]; g.companionFloorStart = () => {}; if (window.__away) for (const a of [g.player, ...g.allies]) [a.x, a.y] = window.__away; g.generateLevel(); g.ui.closeAllModals(); return g; };
    window.__sig = g => JSON.stringify([g.map, g.stairs, g.enemies.map(e => [e.x, e.y, e.name, e.maxHp]), g.destructibles.map(d => [d.x, d.y, d.type]), g.chests, g.shrines, g.trapStates]);
});
await Promise.all(kits.map(setup));
const [same, sound] = await Promise.all([
    kits[0].page.evaluate(ms => { const t0 = Date.now(), bad = []; let n = 0; for (let s = 1; Date.now() - t0 < ms; s++) for (const L of [2, 7, 11, 13, 17, 22]) { n++; const a = window.__sig(window.__build(s, L)); window.__away = [n * 7 % 58 + 1, n * 13 % 58 + 1]; const b = window.__sig(window.__build(s, L)); window.__away = null; if (a !== b) bad.push([s, L, window.game.floorType]); } return { n, bad }; }, MS),
    kits[1].page.evaluate(ms => {
        const t0 = Date.now(), out = { floors: 0, stacked: [], buried: [], shut: [], types: {} };
        for (let s = 5000; Date.now() - t0 < ms; s++) for (const L of [2, 3, 6, 7, 11, 13, 17, 22, 27]) {
            const g = window.__build(s, L), seen = new Set(); out.floors++; const id = [s, L, g.floorType]; out.types[g.floorType] = 1;
            for (const e of g.enemies) { const k = `${e.x},${e.y}`; if (seen.has(k) || (g.player.x === e.x && g.player.y === e.y)) out.stacked.push([...id, e.name]); seen.add(k); if ([0, 3, 4, 6, 9, 10].includes(g.map[e.y][e.x])) out.buried.push([...id, e.name, g.map[e.y][e.x]]); }
            // Walk with only shrines, walls and locked ground in the way: crates can be broken
            const shut = new Set(g.shrines.map(o => `${o.x},${o.y}`)), walk = block => { const q = [[g.player.x, g.player.y]], was = new Set([q[0].join()]); while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${y + dy}`, t = g.map[y + dy] && g.map[y + dy][x + dx]; if (t === undefined || t === 0 || t === 6 || t === 9 || t === 10 || was.has(k) || (block && shut.has(k))) continue; was.add(k); q.push([x + dx, y + dy]); } } return was.has(`${g.stairs.x},${g.stairs.y}`); };
            if (walk(false) && !walk(true)) out.shut.push(id);
        }
        return out;
    }, MS)]);
console.log(`  ${same.n} pairs, ${sound.floors} floors: ${sound.stacked.length} stacked, ${sound.buried.length} buried, ${sound.shut.length} shut off; types ${Object.keys(sound.types).length}`);
check('the same Daily floor is the same every time', same.bad.length === 0, same.bad.slice(0, 6));
check('no two enemies share a tile', sound.stacked.length === 0, sound.stacked.slice(0, 6));
check('no enemy starts inside a crate, wall or stair', sound.buried.length === 0, sound.buried.slice(0, 6));
check('no shrine shuts off the stairs', sound.shut.length === 0, sound.shut.slice(0, 6));
await kits[1].browser.close();
await done();
