// A run follows its biome path; a run saved before there were paths follows the classic order.
// Usage: node tests/biomePath.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';
import { dailyFingerprints, DAILY_FINGERPRINTS } from './dailyFingerprint.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const J = JSON.stringify;

await page.evaluate(() => {
    window.__start = (cls = 'warrior') => {
        const g = window.game;
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null; return g;
    };
    window.__biomeAtLevel = L => { const g = window.game; g.level = L; g.generateLevel(); g.ui.closeAllModals(); return g.textures.currentBiome; };
});

// --- No path: a save from before ---
const off = await page.evaluate(() => {
    const g = window.__start(); g.biomePath = null; const r = [];
    for (let L = 1; L <= 30; L++) r.push(window.__biomeAtLevel(L));
    return { r, path: g.biomePath };
});
check('no path: B01-B30 follow the classic order', off.path === null && off.r.every((b, i) => b === (i < 5 ? 'catacombs' : i < 10 ? 'forges' : i < 15 ? 'drowned' : 'void')), J(off));
const fp = await dailyFingerprints(page);
check('today\'s Daily floors are byte-identical (2 seeds, B01-B30)', J(fp) === J(DAILY_FINGERPRINTS), J(fp));

// --- The branching path ---
const on = await page.evaluate(() => {
    const g = window.__start(); const first = g.biomePath.slice();
    g.biomePath = ['catacombs', 'frostbound', 'fungal', 'hallowed', 'flesh', 'void'];
    return { first, r: [1, 6, 11, 16, 21, 26, 31].map(window.__biomeAtLevel) };
});
check('a new run starts with only the Catacombs decided', J(on.first) === J(['catacombs']), J(on));
check('each tier uses the chosen biome', J(on.r) === J(['catacombs', 'frostbound', 'fungal', 'hallowed', 'flesh', 'void', 'void']), J(on));

const fallback = await page.evaluate(() => {
    const g = window.__start(); window.__biomeAtLevel(6);
    return g.biomePath;
});
check('arriving without a choice settles the tier on its first biome', J(fallback) === J(['catacombs', 'forges']), J(fallback));

const daily = await page.evaluate(() => {
    const g = window.game; const paths = [];
    for (let i = 0; i < 2; i++) { g.startDailyChallenge(); g.ui.closeAllModals(); paths.push(g.biomePath); }
    return paths;
});
check('the Daily seed fixes the whole path', daily[0].length === 6 && J(daily[0]) === J(daily[1]), J(daily));

const save = await page.evaluate(() => {
    const g = window.__start(); g.biomePath = ['catacombs', 'frostbound', 'fungal']; window.__biomeAtLevel(7);
    const trip = mut => { const d = JSON.parse(JSON.stringify(g.serializeRun())); mut(d); localStorage.setItem('archonDescent_autosave', JSON.stringify(d)); g.biomePath = 'dirty'; g.resumeRun(); g.ui.closeAllModals(); return g.biomePath; };
    const kept = trip(() => {});
    const after = window.__biomeAtLevel(11);
    const old = trip(d => { delete d.biomePath; });
    return { kept, after, old, oldAt6: window.__biomeAtLevel(6), oldAt16: window.__biomeAtLevel(16), stillNull: g.biomePath };
});
check('save and resume keeps the path', J(save.kept) === J(['catacombs', 'frostbound', 'fungal']), J(save));
check('a saved path is followed on the next step', save.after === 'fungal', J(save));
check('an old save resumes on the classic path', save.old === null && save.oldAt6 === 'forges' && save.oldAt16 === 'void' && save.stillNull === null, J(save));

const modes = await page.evaluate(async () => {
    const g = window.game; g.isBossRushUnlocked = () => true;
    const { TIERS } = await import('/src/game/biomes.js');
    const orders = [];
    for (let i = 0; i < 12; i++) { g.startBossRush('warrior'); g.ui.closeAllModals(); orders.push(g.bossRushOrder.slice()); }
    const okOrder = orders.every(o => o.length === 6 && o.every((b, t) => TIERS[t].includes(b)));
    const variety = new Set(orders.map(o => o.join())).size;
    g.startEndless('warrior'); g.ui.closeAllModals();
    const at = w => { g.endlessWave = w - 1; g.enemies = []; g.spawnNextEndlessWave(); return g.textures.currentBiome; };
    const endless = [1, 26, 49, 51].map(at);
    return { okOrder, variety, endless };
});
check('Boss Rush faces 6 guardians in tier order, on a random path', modes.okOrder && modes.variety > 1, J(modes));
check('Endless cycles all ten biomes', J(modes.endless) === J(['catacombs', 'hallowed', 'void', 'catacombs']), J(modes));

const ach = await page.evaluate(() => {
    const g = window.game; const got = () => !!g.meta.achievements.into_the_void;
    const at = (path, L) => { window.__start(); g.biomePath = path; delete g.meta.achievements.into_the_void; window.__biomeAtLevel(L); return got(); };
    return { classic16: at(null, 16), classic20: at(null, 20), prism20: at(['catacombs', 'forges', 'drowned', 'prism'], 20), void26: at(['catacombs', 'forges', 'drowned', 'prism', 'storm', 'void'], 26) };
});
check('"Into the Void" waits for the Void on a branching path, and stays at B20 on the classic one', !ach.classic16 && ach.classic20 && !ach.prism20 && ach.void26, J(ach));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
