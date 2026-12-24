// Fingerprints of Daily floors with the ten-biome switch off, recorded before the biome path existed
// (commit df5a671). Any change here means today's Dailies changed. Used by biomePath.mjs.
// Re-record on purpose only: node tests/dailyFingerprint.mjs [url]
import { launchBrowser } from './browser.mjs';
import { pathToFileURL } from 'node:url';

export const DAILY_SEEDS = [12345, 987654321];
export const DAILY_FINGERPRINTS = {"12345":["5dc7bf81","ee7dca5a","9fc106ef","5d4085c4","7d41c134","dd266d67","4101ce36","26fb5b0b","6cfb922c","2d73ef7e","5656ce6","8993ce80","4ec693a4","da7d1a10","58375937","35e76681","7b99052d","8211af51","43543d39","6235f3ca"],"987654321":["b2c51703","855f3b1b","42d2e785","5d4085c4","dcc6ce1f","dfd0c8d5","6ee9d70","26fb5b0b","ffb9cd7a","95ae176","fd67d7fd","8993ce80","5dd8a4a2","c29d092d","77953be1","35e76681","8dfde543","402c80e4","f5e4a380","af451812"]};

// Runs in the page. Favourite floor weights are emptied so the roll matches the recorded one.
export async function dailyFingerprints(page, seeds = DAILY_SEEDS, levels = 20) {
    return page.evaluate(async ({ seeds, levels }) => {
        const g = window.game;
        const { BIOMES } = await import('/src/game/biomes.js');
        const saved = Object.fromEntries(Object.entries(BIOMES).map(([k, b]) => [k, b.favours]));
        for (const b of Object.values(BIOMES)) b.favours = [];
        const out = {};
        const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
        for (const seed of seeds) {
            g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
            g.dailyMode = true; g.dailySeed = seed; g.recentFloors = []; g.floorLog = []; g.runSeed = seed;
            out[seed] = [];
            for (let L = 1; L <= levels; L++) {
                g.level = L; g.generateLevel(); g.ui.closeAllModals();
                out[seed].push(hash(JSON.stringify([g.map, g.stairs, g.player.x, g.player.y, g.floorType, g.textures.currentBiome,
                    g.enemies.map(e => [e.x, e.y, e.name, e.maxHp, e.atk]), g.destructibles.map(d => [d.x, d.y, d.type]), g.chests.map(c => [c.x, c.y, !!c.mimic]), g.trapStates])));
            }
        }
        for (const [k, b] of Object.entries(BIOMES)) b.favours = saved[k];
        return out;
    }, { seeds, levels });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const browser = await launchBrowser();
    const page = await browser.newPage();
    await page.goto(process.argv[2] || 'http://localhost:5174/');
    await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
    const a = await dailyFingerprints(page), b = await dailyFingerprints(page);
    console.log(JSON.stringify(a) === JSON.stringify(b) ? 'stable' : 'UNSTABLE');
    console.log(JSON.stringify(a));
    await browser.close();
}
