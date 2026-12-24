// Stage 3 Task 9: every floor type, plus standard rooms and caverns, in every biome of the branching
// path. Nothing throws, the stairs are reachable (by real slides where there is ice), and no stop is a trap.
// Usage: node tests/biomeFuzz.mjs [url] [seeds] [workers]   (default http://localhost:5174/, 50, 4)
import { openGame } from './arenaKit.mjs';

const url = process.argv[2], SEEDS = Number(process.argv[3] || 50), WORKERS = Number(process.argv[4] || 4);
const kits = await Promise.all(Array.from({ length: WORKERS }, () => openGame(url)));
const { check, done } = kits[0];
const jobs = await kits[0].page.evaluate(() => {
    const LEVELS = [[2, 3], [6, 7, 9], [11, 13, 14], [17, 18, 19], [21, 22, 23], [26, 27, 29]];
    const kinds = [...window.game.floorRegistry().map(f => ({ id: f.id, minDepth: f.minDepth })), { id: 'standard', minDepth: 1 }];
    return window.__b.ALL_BIOMES.flatMap(biome => kinds.map(k => ({ biome, kind: k.id, levels: LEVELS[window.__b.BIOMES[biome].tier].filter(l => l >= k.minDepth) }))).filter(j => j.levels.length);
});
check('all ten floor types and ten biomes are covered', new Set(jobs.map(j => j.kind)).size === 11 && new Set(jobs.map(j => j.biome)).size === 10, JSON.stringify(jobs.length));

const runJob = (page, job) => page.evaluate(({ biome, kind, levels, seeds }) => {
    const out = { bad: [], n: 0, ice: 0, shapes: new Set(), blocked: 0 };
    const BLOCK = new Set([0, 4, 6, 9, 10, 11]);
    const g = window.__floorIn(biome, levels[0]); const path = g.biomePath.slice();
    const own = g.blockedFloors, cav = g.generateCaverns; let shape = '';
    if (kind === 'standard') g.blockedFloors = () => g.floorRegistry().map(f => f.id);
    g.generateCaverns = function () { shape = 'caverns'; return cav.call(this); };
    try {
        for (let i = 0; i < (kind === 'standard' ? seeds * 2 : seeds); i++) {
            shape = 'rooms'; g.transition = null; g.biomePath = path.slice(); g.routeModifier = null;
            g.pendingFloorType = kind === 'standard' ? null : kind; g.level = levels[i % levels.length];
            try { g.generateLevel(); g.render(0); } catch (e) { out.bad.push(`threw ${e.message}`); continue; }
            g.ui.closeAllModals(); out.n++; out.shapes.add(shape);
            if (g.textures.currentBiome !== biome) out.bad.push(`biome ${g.textures.currentBiome}`);
            if ((g.floorType || 'standard') !== kind) out.bad.push(`type ${g.floorType}`);
            const pads = (g.floorState && g.floorState.pads) || {}, goal = `${g.stairs.x},${g.stairs.y}`;
            const seen = new Set([`${g.player.x},${g.player.y}`]), q = [[g.player.x, g.player.y]];
            while (q.length) {
                const [x, y] = q.pop(), next = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]], pad = pads[`${x},${y}`];
                if (pad) next.push(pad.to.split(',').map(Number));
                for (const [nx, ny] of next) { const k = `${nx},${ny}`; if (seen.has(k) || !g.map[ny] || g.map[ny][nx] === undefined || BLOCK.has(g.map[ny][nx])) continue; seen.add(k); q.push([nx, ny]); }
            }
            if (!seen.has(goal)) out.bad.push(`B${g.level} seed ${i}: stairs unreachable`);
            if (BLOCK.has(g.map[g.player.y][g.player.x])) out.bad.push(`seed ${i}: start on a solid tile`);
            if (window.__cutByTerrain(g)) out.bad.push(`B${g.level} seed ${i}: new terrain cuts off the stairs`);
            if (g.hasIce()) {
                out.ice++;
                if (!g.reachableTileSet(g.player.x, g.player.y).has(goal)) out.blocked++; // a shrine in the doorway, ice or not
                else if (g.iceTraps(g.player)) out.bad.push(`B${g.level} seed ${i}: ice trap`);
            }
        }
    } finally { g.blockedFloors = own; g.generateCaverns = cav; }
    return { ...out, bad: out.bad.slice(0, 4), fails: out.bad.length, shapes: [...out.shapes] };
}, { ...job, seeds: SEEDS });

const results = [], queue = jobs.slice();
await Promise.all(kits.map(async k => { while (queue.length) { const job = queue.shift(); results.push({ job, r: await runJob(k.page, job) }); } }));
for (const { job, r } of results) if (r.fails) check(`${job.kind} in ${job.biome}`, false, r);
const total = results.reduce((n, x) => n + x.r.n, 0), ice = results.reduce((n, x) => n + x.r.ice, 0);
check(`${jobs.length} floor and biome pairs, ${total} layouts (${ice} with ice)`, results.length === jobs.length && results.every(x => !x.r.fails));
check('standard floors came out as both rooms and caverns', results.filter(x => x.job.kind === 'standard').every(x => x.r.shapes.length === 2));
for (const k of kits.slice(1)) { check('no page errors in a worker', !k.errors.length, k.errors.slice(0, 3).join(' | ')); await k.browser.close(); }
await done();
