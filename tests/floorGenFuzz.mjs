// Stage 1 Task 10: every floor type in every biome it can appear in, 200 layouts each:
// the stairs are reachable from the start over walkable tiles, bridges and rift pads.
// Usage: node tests/floorGenFuzz.mjs [url] [seeds]   (default http://localhost:5174/, 200)
import { launchBrowser } from './browser.mjs';

const SEEDS = Number(process.argv[3] || 200);
const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
await page.evaluate(() => { const g = window.game; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

// Normal (non-camp, non-boss) depths per biome — B12 is a camp, so the plan's B12 runs as B14; a floor only runs where its min depth allows.
const BIOME_LEVELS = { catacombs: [2, 3], forges: [6, 7, 9], drowned: [11, 13, 14], void: [17, 18] };
const floors = await page.evaluate(() => window.game.floorRegistry().map(f => ({ id: f.id, minDepth: f.minDepth })));
check('all ten floor types are registered', floors.length === 10, JSON.stringify(floors.map(f => f.id)));

for (const f of floors) {
    for (const [biome, levels] of Object.entries(BIOME_LEVELS)) {
        const usable = levels.filter(l => l >= f.minDepth);
        if (!usable.length) continue; // this floor never appears in this biome
        const res = await page.evaluate(({ id, usable, seeds }) => {
            const g = window.game; const bad = []; let ms = 0;
            const BLOCK = new Set([0, 4, 6, 9, 10, 11]);
            for (let i = 0; i < seeds; i++) {
                g.pendingFloorType = id; g.level = usable[i % usable.length];
                const t0 = performance.now();
                g.generateLevel(); g.ui.closeAllModals();
                ms += performance.now() - t0;
                if (g.floorType !== id) { bad.push(`${i}: type ${g.floorType}`); continue; }
                const pads = (g.floorState && g.floorState.pads) || {};
                const seen = new Set([g.player.x + ',' + g.player.y]); const q = [[g.player.x, g.player.y]];
                while (q.length) {
                    const [x, y] = q.pop();
                    const next = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
                    const pad = pads[x + ',' + y]; if (pad) next.push(pad.to.split(',').map(Number));
                    for (const [nx, ny] of next) {
                        const k = nx + ',' + ny;
                        if (seen.has(k) || !g.map[ny] || g.map[ny][nx] === undefined || BLOCK.has(g.map[ny][nx])) continue;
                        seen.add(k); q.push([nx, ny]);
                    }
                }
                if (!seen.has(g.stairs.x + ',' + g.stairs.y)) bad.push(`${i}: stairs unreachable at B${g.level}`);
                if (g.map[g.player.y][g.player.x] === 0 || BLOCK.has(g.map[g.player.y][g.player.x])) bad.push(`${i}: start on a solid tile`);
                // Floor-specific promises (Stage 2)
                const f = g.currentFloor(), s = g.floorState, beside = p => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has((p.x + dx) + ',' + (p.y + dy)));
                if (id === 'tide' && (f.tierAt(s, g.stairs.x, g.stairs.y, 60) !== 2 || f.tierAt(s, g.player.x, g.player.y, 60) !== 0)) bad.push(`${i}: tide tiers`);
                if (id === 'keep' && g.enemies.some(e => e.keepRole === 'sentry' && f.sightTiles(g, e).some(t => t.x === g.player.x && t.y === g.player.y))) bad.push(`${i}: start seen`);
                if (id === 'rails' && !g.destructibles.filter(d => d.type === 'lever').every(beside)) bad.push(`${i}: lever cut off`);
                if (id === 'hunt' && (g.destructibles.filter(d => d.type === 'hunter_seal').length !== 3 || !g.destructibles.filter(d => d.type === 'hunter_seal').every(beside))) bad.push(`${i}: seals`);
            }
            return { bad, avg: ms / seeds };
        }, { id: f.id, usable, seeds: SEEDS });
        check(`${f.id} in ${biome} (B${usable.join('/B')}) x${SEEDS}: stairs reachable [${res.avg.toFixed(1)} ms/floor]`, res.bad.length === 0, res.bad.slice(0, 4).join(' | '));
    }
}

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
