// Stage 4C Task 6: the ten biomes are the game. Usage: node tests/goLive.mjs [url]
import { launchBrowser } from './browser.mjs';
const URL_ = process.argv[2] || 'http://localhost:5175/';
const browser = await launchBrowser();
const errors = []; let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + JSON.stringify(detail)}`); if (!ok) failed++; };
const open = async before => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); page.on('pageerror', e => errors.push(e.message));
    if (before) await page.addInitScript(before);
    await page.goto(URL_); await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });
    return page;
};

// --- A brand-new player: nothing typed, nothing switched on
const page = await open();
check('the title says ten biomes', /ten biomes/.test(await page.locator('body').innerText()), 'title text');
const fresh = await page.evaluate(async () => {
    const g = window.game, out = {}; const { resolveAccessCode } = await import('/src/game/accessCodes.js');
    out.code = resolveAccessCode('tenbiomes'); out.allin = !!resolveAccessCode('allin'); out.gone = [typeof g.newBiomesOn, typeof g.toggleDevFlag]; out.flag = 'devNewBiomes' in g.meta;
    g.updateSettings({ storyMode: false, showHowToPlay: false }); g.startGame('warrior'); g.ui.closeAllModals(); out.path = g.biomePath;
    g.dailyMode = false; g.isBossRushUnlocked = () => true; g.startBossRush('warrior'); g.ui.closeAllModals(); out.rush = g.bossRushOrder.length; delete g.isBossRushUnlocked;
    g.startDailyChallenge(); g.ui.closeAllModals(); out.daily = g.biomePath.length;
    return out;
});
check('a new game takes the branching path; Boss Rush and the Daily have six steps', JSON.stringify(fresh.path) === '["catacombs"]' && fresh.rush === 6 && fresh.daily === 6, fresh);
check('the switch and its code are gone, the other code stays', fresh.code === null && fresh.allin && fresh.gone.every(t => t === 'undefined') && !fresh.flag, fresh);

// --- What the player reads
const ui = async (name, props) => { await page.evaluate(([n, p]) => { const g = window.game; g.ui.closeAllModals(); g.ui.openModal(n, p); }, [name, props]); await page.waitForTimeout(250); return page.locator('[role=dialog]').last().innerText(); };
const fork = await ui('route', { nextLevel: 6, offer: null, biomes: ['forges', 'frostbound'] });
check('the road names both guardians where there are two', /Molten Behemoth or Anvil King/.test(fork) && /Rime Warden/.test(fork) && !/Rime Warden or/.test(fork), fork);
const read = await page.evaluate(async () => {
    const { GUIDE_WIN } = await import('/src/game/guideData.js'), { ACHIEVEMENTS_DB, BESTIARY_DB } = await import('/src/game/data.js'); const w = GUIDE_WIN;
    return { sum: w.summary, n: w.biomes.length, bosses: w.biomes.map(b => b.guardian), void: ACHIEVEMENTS_DB.find(a => a.id === 'into_the_void').desc, beasts: Object.keys(BESTIARY_DB).length };
});
check('the guide teaches ten biomes, B30 and every guardian', /B30/.test(read.sum) && read.n === 10 && ['Bone Bishop', 'Anvil King', 'Leviathan', 'Hollow King', 'The Maw'].every(b => read.bosses.join().includes(b)), read);
check('the Bestiary shows everything; "Into the Void" says what it wants', read.beasts === 61 && read.void === 'Reach the Void.', read);
const ends = [await ui('epilogue', { classType: 'warrior', guardian: 'Hollow King' }), await ui('epilogue', { classType: 'warrior' })];
check('the epilogue names whoever you beat', /The Hollow King comes apart/.test(ends[0]) && !/Archon Prime/.test(ends[0]) && /The Void Archon Prime comes apart/.test(ends[1]), ends);

// --- Yesterday's save: no path, and one made with the old developer flag
const save = await page.evaluate(() => { const g = window.game; g.ui.closeAllModals(); g.startGame('mage'); g.ui.closeAllModals(); g.transition = null; g.level = 4; g.generateLevel(); g.ui.closeAllModals(); const d = JSON.parse(JSON.stringify(g.serializeRun())); delete d.biomePath; return { d, meta: { ...g.meta, devNewBiomes: true, runs: 3 } }; });
const old = await (await browser.newContext()).newPage(); old.on('pageerror', e => errors.push(e.message));
await old.goto(URL_); await old.evaluate(s => { localStorage.setItem('archonDescent_autosave', JSON.stringify(s.d)); }, save);
await old.evaluate(m => localStorage.setItem('archonDescent_meta', JSON.stringify(m)), save.meta);
await old.reload(); await old.waitForFunction(() => !!window.game, null, { timeout: 20000 });
const classic = await old.evaluate(async () => {
    const g = window.game, out = { runs: g.meta.runs, flag: 'devNewBiomes' in g.meta, offers: [], order: [] }; g.checkLevelUp = () => {}; const { biomeChoices } = await import('/src/game/biomes.js');
    out.resumed = g.resumeRun(); g.ui.closeAllModals(); out.path = g.biomePath; out.level = g.level;
    for (const L of [5, 6, 10, 11, 15, 16, 20]) { g.level = L; g.transition = null; g.generateLevel(); g.ui.closeAllModals(); out.order.push(g.textures.currentBiome); out.offers.push(biomeChoices(g.biomePath, L + 1).length); }
    let ended = 0; g.openEpilogue = () => ended++; g.updateSettings({ storyMode: true }); g.meta.stats.bossesDefeated = []; g.recordBossKill(g.enemies.find(e => e.isBoss).codexKey); await new Promise(r => setTimeout(r, 2700)); out.ended = ended; return out;
});
check('a run saved before the update finishes in the classic order and its story ends at B20', classic.resumed && classic.path === null && classic.level === 4 && classic.order.join() === 'catacombs,forges,forges,drowned,drowned,void,void' && classic.offers.every(n => n === 0) && classic.ended === 1, classic);
check('the old developer flag is dropped on load', classic.runs === 3 && !classic.flag, classic);
check('no page errors', errors.length === 0, errors);
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
