// Stage 4B Task 7: a scripted hero of each class fights groups of three: a biome's own enemies against the old
// stand-ins, at the same depth, in the same room with the biome's ground.
// With 'champions' it is one named champion against today's champion, in all ten biomes.
// Usage: node tests/foeBalance.mjs [url] [fights per class, default 40] [share of warnings missed, default 0.2] [champions]
import { openFoes } from './foeArena.mjs';
const N = Number(process.argv[3]) || 40, MISS = Number(process.argv[4] ?? 0.2), CHAMPS = process.argv[5] === 'champions';
const kits = await Promise.all([0, 1].map(() => openFoes(process.argv[2])));
const { check, done } = kits[0];

const sim = ({ page }, classes) => page.evaluate(async ({ classes, N, MISS, CHAMPS }) => {
    const { AStar } = await import('/src/game/astar.js');
    const { paceLevelAtDepth } = await import('/src/game/progression.js');
    const g = window.game, rows = []; g.updateSettings({ storyMode: false, showHowToPlay: false });
    for (const k of ['drawMinimap', 'saveAutosave', 'updateStatsUI', 'checkLevelUp', 'saveMeta', 'updateInventoryUI', 'render']) g[k] = () => {};
    const OLD = { frostbound: 'forges', forges: 'forges', fungal: 'drowned', hallowed: 'void', prism: 'void', storm: 'void', flesh: 'void', ...(CHAMPS && { catacombs: 'catacombs', drowned: 'drowned', void: 'void' }) };
    const GROUND = { frostbound: 19, storm: 26, flesh: 27, forges: 22, prism: 'K', fungal: 'U', hallowed: 25 };
    const at = [[14, 13], [16, 12], [15, 17]];
    const room = Array.from({ length: 13 }, () => '.'.repeat(13));
    // Fight number i has the same gear on both sides, and nobody is elite: only the enemies differ
    const seeded = (seed, fn) => { const r = Math.random; let s = 1 + seed * 7919; Math.random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; try { return fn(); } finally { Math.random = r; } };
    const start = (biome, cls, old, i) => {
        const lv = [3, 8, 13, 18, 23, 28][window.__b.BIOMES[biome].tier];
        window.__room({ rows: room, hero: [20, 20], cls, biome }); g.level = lv; g.setStartingLevel(paceLevelAtDepth(lv)); g.relics = []; g.talents = []; g.allies = [];
        const got = {}; seeded(i + 1, () => { for (let k = 0; k < 200 && Object.keys(got).length < 3; k++) { const it = g.generateProceduralItem('rare'); if (['weapon', 'shield', 'armor', 'accessory'].includes(it.type) && !got[it.type]) got[it.type] = { ...it, uniqueEffect: null, arsenalOnKill: null, weaponTrait: null, enchant: null }; } });
        Object.assign(g.equipped, got); g.refreshPlayerStats(); g.player.hp = g.player.maxHp;
        const t = GROUND[biome]; if (t) for (const [x, y] of [[13, 13], [14, 14], [17, 15], [12, 17], [18, 18], [17, 13]]) { if (t === 'K') { g.placeDestructible(x, y, 'crystal'); g.destructibles[g.destructibles.length - 1].hp = 2; } else if (t === 'U') { g.placeDestructible(x, y, 'puffcap'); g.destructibles[g.destructibles.length - 1].flammable = true; } else g.map[y][x] = t; }
        g.textures.currentBiome = old ? OLD[biome] : biome; g.enemies = [];
        // The old side wants old enemies: no named champion (one is already 'here'), and none of the Forges' new two
        const fresh = e => old && g.foeRegistry().some(m => m.id === e.codexKey);
        if (CHAMPS) { do { g.enemies = old ? [{ isChampion: true, codexKey: 'hrima' }] : []; g.spawnChampion(14, 13); g.enemies = g.enemies.slice(-1); } while (g.foeRegistry().some(m => m.id === g.enemies[0].nativeKey) && old); const e = g.enemies[0]; e.aware = true; e.xpReward = 0; if (e.ai === 'summoner') e.ai = 'melee'; }
        else for (const [x, y] of at) { do { const last = g.enemies[g.enemies.length - 1]; if (last && (last.elite || fresh(last))) g.enemies.pop(); g.spawnEnemy(x, y); } while (g.enemies[g.enemies.length - 1].elite || fresh(g.enemies[g.enemies.length - 1])); const e = g.enemies[g.enemies.length - 1]; e.aware = true; e.xpReward = 0; if (e.ai === 'summoner') e.ai = 'melee'; } // three against three: no reinforcements
        g.textures.currentBiome = biome;
    };
    const solid = (x, y) => { const t = g.map[y] && g.map[y][x]; return t === undefined || [0, 3, 4, 6, 9, 10].includes(t); };
    const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    const fight = () => {
        const p = g.player; let turns = 0, lost = 0, worst = 0, hits = 0;
        while (g.enemies.some(e => !e.dying && e.hp > 0) && turns < 300) {
            const live = g.enemies.filter(e => !e.dying && e.hp > 0);
            const danger = new Set(); for (const t of g.telegraphs) { if (t.turnsLeft > 2) continue; const r = t.thin ? 0 : 1; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) danger.add(`${t.x + x},${t.y + y}`); }
            for (const z of g.zones) if (z.acid) danger.add(`${z.x},${z.y}`);
            // Like a player, it goes for summoners and helpers first, and otherwise for whoever is nearest
            const pull = e => cheb(e, p) - (e.ai === 'summoner' || e.ai === 'support' ? 6 : 0);
            const b = live.slice().sort((a, c) => pull(a) - pull(c) || a.hp - c.hp)[0], dist = cheb(b, p);
            const free = (x, y) => !solid(x, y) && !g.enemies.some(e => !e.dying && e.x === x && e.y === y);
            const hp = p.hp, turn = p.turnNo || 0; let went = false;
            if (danger.has(`${p.x},${p.y}`) && Math.random() >= MISS) {
                const outs = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && free(p.x + dx, p.y + dy)) { let far = 9; for (const k of live) far = Math.min(far, cheb(k, { x: p.x + dx, y: p.y + dy })); outs.push([dx, dy, (danger.has(`${p.x + dx},${p.y + dy}`) ? 10 : 0) + (g.telegraphs.some(t => t.turnsLeft > 1) ? -far : far)]); }
                outs.sort((a, c) => a[2] - c[2]); if (outs.length) went = g.executeTurn(outs[0][0], outs[0][1]) !== false;
            }
            const shot = p.classType === 'ranger' && dist > 1 ? live.filter(e => !(e.fs && e.fs.glint) && g.canShootEnemy(e)).sort((a, c) => pull(a) - pull(c))[0] : null;
            if (!went && shot) { g.rangerShoot(shot); went = true; }
            if (!went && dist <= 1) went = g.executeTurn(b.x - p.x, b.y - p.y) !== false;
            if (!went) {
                const path = AStar.findPath(g.map, g.mapWidth, g.mapHeight, p, { x: b.x, y: b.y }, g.enemies.filter(e => e !== b && !e.dying), (x, y) => solid(x, y), undefined, { allowDiagonal: true, isCornerSolid: (x, y) => g.isDiagonalCornerSolid(x, y), tileCost: g.hazardPathCost(p) });
                const s = path.find(t => t.x !== p.x || t.y !== p.y); if (s && !danger.has(`${s.x},${s.y}`)) g.executeTurn(s.x - p.x, s.y - p.y);
            }
            if ((p.turnNo || 0) === turn) g.postTurnSystems();
            turns += Math.max(1, (p.turnNo || 0) - turn);
            const cut = Math.max(0, hp - p.hp); lost += cut; if (cut > 0) hits++; worst = Math.max(worst, cut); p.hp = p.maxHp; p.path = []; g.gameOverHandled = false; if (g.ui.topModal()) g.ui.closeAllModals(); g.transition = null;
        }
        return { turns, hits: hits / Math.max(1, turns), worst: worst / p.maxHp, lost: lost / p.maxHp, won: turns < 300 };
    };
    const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
    for (const biome of Object.keys(OLD)) for (const cls of classes) {
        const run = old => { const f = []; for (let i = 0; i < N; i++) { start(biome, cls, old, i); f.push(fight()); } return { turns: mean(f.map(x => x.turns)), lost: mean(f.map(x => x.lost)), worst: Math.max(...f.map(x => x.worst)), hits: mean(f.map(x => x.hits)), won: f.filter(x => x.won).length }; };
        rows.push({ biome, cls, old: run(true), now: run(false) });
    }
    return rows;
}, { classes, N, MISS, CHAMPS });

const rows = (await Promise.all([sim(kits[0], ['warrior', 'mage']), sim(kits[1], ['rogue', 'ranger'])])).flat();
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
for (const id of [...new Set(rows.map(r => r.biome))]) {
    const mine = rows.filter(r => r.biome === id);
    const turns = mean(mine.map(r => r.now.turns)) / mean(mine.map(r => r.old.turns)), lost = mean(mine.map(r => r.now.lost)) / mean(mine.map(r => r.old.lost));
    console.log(`  ${id}: turns x${turns.toFixed(2)}, HP lost x${lost.toFixed(2)} | ${mine.map(r => `${r.cls} ${r.old.turns.toFixed(0)}->${r.now.turns.toFixed(0)}t ${(r.old.lost * 100).toFixed(0)}->${(r.now.lost * 100).toFixed(0)}%${CHAMPS ? ` (worst turn ${(r.old.worst * 100).toFixed(0)}->${(r.now.worst * 100).toFixed(0)}%, hurt ${(r.old.hits * 100).toFixed(0)}->${(r.now.hits * 100).toFixed(0)}% of turns)` : ''}`).join(', ')}`);
    check(`${id}: every fight ends`, mine.every(r => r.now.won === N), mine.map(r => [r.cls, r.now.won]));
    check(`${id}: not much longer than before (0.7-1.8x)`, turns >= 0.7 && turns <= 1.8, turns.toFixed(2));
    // From the third biome on, today's champion can take a full-health hero down in one turn. The named ones do not
    // copy that, so there the floor is lower.
    const low = CHAMPS && !['catacombs', 'forges', 'frostbound'].includes(id) ? 0.4 : 0.7;
    check(`${id}: about as dangerous (${low}-1.5x)`, lost >= low && lost <= 1.5, lost.toFixed(2));
}
check('no page errors in the second page', kits[1].errors.length === 0, kits[1].errors.join(' | '));
await kits[1].browser.close();
await done();
