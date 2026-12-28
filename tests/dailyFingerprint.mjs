// Fingerprints of Daily floors on their seeded ten-biome path, recorded when the ten biomes went live (stage 4C).
// Any change here means today's Dailies changed. Used by biomePath.mjs.
// Re-record on purpose only, on a freshly started dev server (after a hot reload the page holds two copies of
// biomes.js, and the favourites below are cleared in the wrong one): node tests/dailyFingerprint.mjs [url]
import { launchBrowser } from './browser.mjs';
import { pathToFileURL } from 'node:url';

export const DAILY_SEEDS = [12345, 987654321];
export const DAILY_FINGERPRINTS = {"12345":["67a35427","a9c372e6","9072cdd0","5d4085c4","7d41c134","edf92187","dce86502","e5c14ca5","67408f9c","4ba14eeb","f9c20866","f837feac","c7660b30","836c7f5b","68499426","8fe686cb","50da7da9","58ca744f","ce849c91","d881482b","964a80e4","8755c836","df7e038b","10b0fc71","82827a65","fb1c187b","3c7e0cbd","35e76681","21bf8456","6fdcd75"],"987654321":["3107ee3d","bb9d13eb","af96b60","5d4085c4","f4afcddb","827cf623","d94ea404","26fb5b0b","61fea1eb","5889e4aa","447c7aa3","f837feac","954e3b67","3fef2c02","6212281d","d4858c5e","aab249d1","2aee38dd","4c7c779d","5e74035f","57768e2","a0342c5c","aa02ec46","780d386e","b9ff7cc3","392d9f58","c92a7f16","35e76681","485f25f6","d9d080c6"]};

// Runs in the page. Favourite floor weights are emptied so the roll matches the recorded one.
export async function dailyFingerprints(page, seeds = DAILY_SEEDS, levels = 30) {
    return page.evaluate(async ({ seeds, levels }) => {
        const g = window.game;
        const { BIOMES, seededPath } = await import('/src/game/biomes.js');
        const saved = Object.fromEntries(Object.entries(BIOMES).map(([k, b]) => [k, b.favours]));
        for (const b of Object.values(BIOMES)) b.favours = [];
        const out = {};
        const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
        for (const seed of seeds) {
            g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
            g.dailyMode = true; g.dailySeed = seed; g.recentFloors = []; g.floorLog = []; g.runSeed = seed; g.biomePath = seededPath(seed);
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
