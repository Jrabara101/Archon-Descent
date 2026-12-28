// Stage 4A Task 9: a scripted hero fights each new guardian as every class, against the old-style fight
// (slam, charge, summons) with the same health and attack in the same arena.
// Usage: node tests/guardianBalance.mjs [url] [fights per class, default 20] [share of warnings missed, default 0] [ids, comma separated]
import { openDuel } from './guardianArena.mjs';

const N = Number(process.argv[3]) || 20, MISS = Number(process.argv[4]) || 0, IDS = (process.argv[5] || '').split(',').filter(Boolean);
const kits = await Promise.all([0, 1].map(() => openDuel(process.argv[2])));
const { check, done } = kits[0];

const sim = ({ page }, classes) => page.evaluate(async ({ classes, N, MISS, IDS }) => {
    const { AStar } = await import('/src/game/astar.js');
    const { gearStatBonus, paceLevelAtDepth } = await import('/src/game/progression.js');
    const g = window.game, rows = []; g.updateSettings({ storyMode: false, showHowToPlay: false });
    for (const k of ['drawMinimap', 'saveAutosave', 'updateStatsUI', 'checkLevelUp', 'saveMeta', 'updateInventoryUI']) g[k] = () => {};
    const LV = { 0: 5, 5: 30, 1: 10, 2: 15, 3: 20, 4: 25 };
    const start = (m, cls, old) => {
        const lv = LV[window.__b.BIOMES[m.biome].tier], sg = g.startGame; g.startGame = function () { return sg.call(this, cls); };
        try { window.__floorIn(m.biome, lv); } finally { delete g.startGame; }
        g.setStartingLevel(paceLevelAtDepth(lv)); g.allies = []; g.relics = []; g.talents = []; g.transition = null;
        const got = {}; for (let i = 0; i < 200 && Object.keys(got).length < 3; i++) { const it = g.generateProceduralItem('rare'); if (['weapon', 'shield', 'armor', 'accessory'].includes(it.type) && !got[it.type]) got[it.type] = { ...it, uniqueEffect: null, affix: null, element: null, statBonus: gearStatBonus(lv, 1.1) }; }
        Object.assign(g.equipped, got); g.refreshPlayerStats(); g.player.hp = g.player.maxHp;
        const at = g.enemies.find(e => e.isBoss); g.enemies = []; g.spawnBoss(at.x, at.y, old && m.alt ? null : m); const b = g.enemies[0]; if (old && !m.alt) { b.codexKey = 'bone_colossus'; delete b.gs; }
        return b;
    };
    const solid = (x, y) => { const t = g.map[y] && g.map[y][x]; return t === undefined || [0, 3, 4, 6, 9, 10].includes(t); };
    const fight = b => {
        const p = g.player; let turns = 0, lost = 0;
        while (b.hp > 0 && !b.dying && turns < 200) {
            const danger = new Set(); for (const t of g.telegraphs) { if (t.turnsLeft > 1) continue; const r = t.thin ? 0 : 1; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) danger.add(`${t.x + x},${t.y + y}`); }
            const dist = Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y));
            const free = (x, y) => !solid(x, y) && !g.enemies.some(e => !e.dying && e.x === x && e.y === y);
            const hp = p.hp, turn = p.turnNo || 0; let went = false;
            if (danger.has(`${p.x},${p.y}`) && Math.random() >= MISS) {
                const outs = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && free(p.x + dx, p.y + dy) && !danger.has(`${p.x + dx},${p.y + dy}`)) outs.push([dx, dy, Math.max(Math.abs(b.x - p.x - dx), Math.abs(b.y - p.y - dy))]);
                outs.sort((a, c) => a[2] - c[2]); if (outs.length) { g.executeTurn(outs[0][0], outs[0][1]); went = true; }
            }
            if (!went && p.classType === 'ranger' && dist > 1 && g.canShootEnemy(b)) { g.rangerShoot(b); went = true; }
            if (!went && dist <= 1) { g.executeTurn(b.x - p.x, b.y - p.y); went = true; }
            if (!went) {
                const path = AStar.findPath(g.map, g.mapWidth, g.mapHeight, p, { x: b.x, y: b.y }, g.enemies.filter(e => e !== b && !e.dying), (x, y) => solid(x, y), undefined, { allowDiagonal: true, isCornerSolid: (x, y) => g.isDiagonalCornerSolid(x, y), tileCost: g.hazardPathCost(p) }) || [];
                const s = path.find(t => t.x !== p.x || t.y !== p.y);
                if (s && !danger.has(`${s.x},${s.y}`)) g.executeTurn(s.x - p.x, s.y - p.y);
            }
            if ((p.turnNo || 0) === turn) g.postTurnSystems(); // stood still
            turns += Math.max(1, (p.turnNo || 0) - turn);
            lost += Math.max(0, hp - p.hp); p.hp = p.maxHp; p.path = []; g.gameOverHandled = false; if (g.ui.topModal()) g.ui.closeAllModals(); g.transition = null;
        }
        return { turns, lost: lost / p.maxHp, won: b.hp <= 0, healed: b.gs ? b.gs.healed / b.maxHp : 0 };
    };
    const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    for (const m of g.guardianRegistry().filter(k => !IDS.length || IDS.includes(k.id))) for (const cls of classes) {
        const run = old => { const f = []; for (let i = 0; i < N; i++) f.push(fight(start(m, cls, old))); return { turns: med(f.map(x => x.turns)), lost: med(f.map(x => x.lost)), won: f.filter(x => x.won).length, healed: med(f.map(x => x.healed)) }; };
        rows.push({ id: m.id, cls, old: run(true), now: run(false) });
    }
    return rows;
}, { classes, N, MISS, IDS });

const rows = (await Promise.all([sim(kits[0], ['warrior', 'mage']), sim(kits[1], ['rogue', 'ranger'])])).flat();
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
for (const id of [...new Set(rows.map(r => r.id))]) {
    const mine = rows.filter(r => r.id === id);
    const turns = mean(mine.map(r => r.now.turns)) / mean(mine.map(r => r.old.turns)), lost = mean(mine.map(r => r.now.lost)) / mean(mine.map(r => r.old.lost));
    console.log(`  ${id}: turns x${turns.toFixed(2)}, HP lost x${lost.toFixed(2)} | ${mine.map(r => `${r.cls} ${r.old.turns}->${r.now.turns}t ${(r.old.lost * 100).toFixed(0)}->${(r.now.lost * 100).toFixed(0)}% heal ${(r.now.healed * 100).toFixed(0)}%`).join(' | ')}`);
    check(`${id}: every class wins every fight`, mine.every(r => r.now.won === N), mine.map(r => [r.cls, r.now.won]));
    check(`${id}: about as long as an old fight (0.8-1.6x)`, turns >= 0.8 && turns <= 1.6, turns.toFixed(2));
    check(`${id}: about as dangerous (0.7-1.5x)`, lost >= 0.7 && lost <= 1.5, lost.toFixed(2));
}
check('no page errors in the second page', kits[1].errors.length === 0, kits[1].errors.join(' | '));
await kits[1].browser.close();
await done();
