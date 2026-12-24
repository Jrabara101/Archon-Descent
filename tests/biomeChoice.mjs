// Stage 3 Task 3: after a guardian the player picks one of two biomes, then (on route floors) a floor.
// Usage: node tests/biomeChoice.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
const boot = async () => { await page.goto(process.argv[2] || 'http://localhost:5174/'); await page.waitForFunction(() => !!window.game, null, { timeout: 20000 }); await helpers(); };

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const J = JSON.stringify;

const helpers = () => page.evaluate(() => {
    // Stand beside the stairs of a cleared guardian floor
    window.__gate = (level, path, { on = true, daily = false } = {}) => {
        const g = window.game; g.meta.devNewBiomes = on;
        if (daily) g.startDailyChallenge(); else g.startGame('warrior');
        g.ui.closeAllModals(); g.transition = null;
        if (path !== undefined) g.biomePath = path;
        g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.enemies = []; g.recentFloors = [];
        g.player.x = g.player.visualX = g.stairs.x; g.player.y = g.player.visualY = g.stairs.y + 1;
        return g;
    };
    window.__stairs = () => { const g = window.game; g.descendStairsAt(g.stairs.x, g.stairs.y); const t = g.ui.topModal(); return t ? t.type : null; };
    window.__cards = () => [...document.querySelectorAll('.route')].map(e => ({ text: e.textContent, biome: e.dataset.biome || null }));
});
const arrived = level => page.waitForFunction(L => window.game.level === L && !window.game.transition, level, { timeout: 8000 });
await boot();

// 1. B05: two biome cards, then the floor step in the same modal
await page.evaluate(() => { window.__gate(5, ['catacombs']); window.__stairs(); });
await page.waitForSelector('.route[data-biome]', { timeout: 5000 });
const step1 = await page.evaluate(() => ({ cards: window.__cards(), title: document.querySelector('.modal').textContent, focus: document.activeElement.dataset.biome, n: window.game.ui.topModal().type }));
check('B05 stairs offer the two tier-2 biomes', J(step1.cards.map(c => c.biome)) === J(['forges', 'frostbound']), J(step1));
check('the title and each card\'s look, hazard and guardian are shown', /Choose the road below/.test(step1.title) && /Lava burns/.test(step1.cards[0].text) && /Guardian: Molten Behemoth/.test(step1.cards[0].text)
    && /Slick ice/.test(step1.cards[1].text) && /Pale ice/.test(step1.cards[1].text) && /Guardian: Rime Warden/.test(step1.cards[1].text), J(step1));
check('the first card has focus', step1.focus === 'forges', J(step1.focus));

await page.keyboard.press('Escape');
const esc = await page.evaluate(() => ({ top: window.game.ui.topModal()?.type, level: window.game.level, path: window.game.biomePath }));
check('Escape does not dismiss the choice', esc.top === 'route' && esc.level === 5 && esc.path.length === 1, J(esc));

const bogus = await page.evaluate(() => { const g = window.game; g.chooseBiome('void'); g.chooseBiome('nope'); return { path: g.biomePath, top: g.ui.topModal()?.type, transition: !!g.transition }; });
check('a biome that is not offered changes nothing', bogus.path.length === 1 && bogus.top === 'route' && !bogus.transition, J(bogus));

// Keyboard: move to the second card and confirm
await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
await page.waitForFunction(() => !document.querySelector('.route[data-biome]') && document.querySelectorAll('.route').length === 3, null, { timeout: 5000 });
const step2 = await page.evaluate(() => ({ cards: window.__cards(), offer: window.game.ui.topModal().props.offer.map(o => o.kind), path: window.game.biomePath.slice(), level: window.game.level }));
check('picking a biome leads to the floor step: two floors and one standard path', J(step2.path) === J(['catacombs', 'frostbound']) && step2.level === 5
    && step2.offer.filter(k => k === 'floor').length === 2 && step2.offer.filter(k => k === 'standard').length === 1, J(step2));
await page.waitForTimeout(350); // the second step ignores the tail of a double click
await page.click('.route'); await arrived(6);
const b06 = await page.evaluate(() => ({ biome: window.game.textures.currentBiome, label: window.game.depthLabel, type: window.game.floorType }));
check('the run lands on B06 in the Frostbound Vaults, on the chosen floor', b06.biome === 'frostbound' && /FROSTBOUND VAULTS/.test(b06.label) && !!b06.type, J(b06));

// 2. A double click on a biome card never picks a floor too
await page.evaluate(() => { window.__gate(5, ['catacombs']); window.__stairs(); });
await page.waitForSelector('.route[data-biome]');
await page.dblclick('.route[data-biome="forges"]');
await page.waitForTimeout(500);
const dbl = await page.evaluate(() => ({ path: window.game.biomePath, top: window.game.ui.topModal()?.type, level: window.game.level }));
check('a double click picks the biome only', dbl.path[1] === 'forges' && dbl.top === 'route' && dbl.level === 5, J(dbl));

// 3. B10: one step only
await page.evaluate(() => { window.__gate(10, ['catacombs', 'forges']); window.__stairs(); });
await page.waitForSelector('.route[data-biome]');
await page.click('.route[data-biome="fungal"]'); await arrived(11);
const b11 = await page.evaluate(() => ({ biome: window.game.textures.currentBiome, top: window.game.ui.topModal()?.type || null }));
check('B10 goes straight down after the biome pick', b11.biome === 'fungal' && b11.top !== 'route', J(b11));

// 4. Closing the game with the choice open offers it again
await page.evaluate(() => { const g = window.__gate(15, ['catacombs', 'forges', 'fungal']); window.__stairs(); g.saveAutosave(); });
await page.waitForSelector('.route[data-biome]');
await boot();
const again = await page.evaluate(() => {
    const g = window.game; g.resumeRun(); g.ui.closeAllModals();
    const at = { level: g.level, path: g.biomePath.slice(), beside: Math.abs(g.player.x - g.stairs.x) + Math.abs(g.player.y - g.stairs.y) };
    return { at, top: window.__stairs() };
});
await page.waitForSelector('.route[data-biome]');
const againCards = await page.evaluate(() => window.__cards().map(c => c.biome));
check('a reload with the choice open resumes beside the stairs and offers it again', again.at.level === 15 && again.at.path.length === 3 && again.at.beside === 1
    && again.top === 'route' && J(againCards) === J(['hallowed', 'prism']), J({ again, againCards }));

// 5. Never in a Daily, a classic run, or into the Void
const never = await page.evaluate(() => {
    const out = {};
    const props = () => { const t = window.game.ui.topModal(); const r = t && t.type === 'route' ? (t.props.biomes || null) : null; window.game.ui.closeAllModals(); window.game.transition = null; return r; };
    window.__gate(5, undefined, { daily: true }); window.__stairs(); out.daily = props();
    window.__gate(5, undefined, { on: false }); window.__stairs(); out.classicOff = props();
    window.__gate(5, null); window.__stairs(); out.oldSave = props();
    window.__gate(25, ['catacombs', 'forges', 'drowned', 'prism', 'storm']); window.__stairs(); out.void = props();
    window.__gate(7, ['catacombs']); window.__stairs(); out.midTier = props();
    return out;
});
check('no choice in a Daily, a classic run, an old save, mid-tier, or into the Void', Object.values(never).every(v => v === null), J(never));

// 6. Phone
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => { window.__gate(20, ['catacombs', 'forges', 'drowned', 'prism']); window.__stairs(); });
await page.waitForSelector('.route[data-biome="flesh"]');
const phone = await page.evaluate(() => {
    const m = document.querySelector('.modal'); const cards = [...document.querySelectorAll('.route')].map(e => e.getBoundingClientRect());
    return { sideways: m.scrollWidth > m.clientWidth + 1 || document.documentElement.scrollWidth > 391, inside: cards.every(r => r.left >= 0 && r.right <= 390 && r.top >= 0 && r.bottom <= 844), n: cards.length };
});
check('at 390x844 both cards fit with no sideways scroll', phone.n === 2 && !phone.sideways && phone.inside, J(phone));
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
