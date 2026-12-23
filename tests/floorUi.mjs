// Stage 1 Task 3: first-visit intro card, HUD chip, Codex Floor Atlas.
// Usage: node tests/floorUi.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(() => {
    const m = { FLOORS: window.game.floorRegistry() };
    window.__floorsMod = m;
    m.FLOORS.push({
        id: 'uitest', name: 'Ui Test Floor', rule: 'Ui test rule.', counter: 'Ui test counter.', minDepth: 2, weight: 1,
        generate(g) {
            for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) g.map[y][x] = 1;
            g.player.x = g.player.visualX = 11; g.player.y = g.player.visualY = 11;
            g.stairs = { x: 18, y: 18 }; g.map[18][18] = 3;
            g.floorState = { n: 2 };
        },
        hud(g) { return 'Ui chip ' + g.floorState.n; },
    });
    const g = window.game;
    g.meta.floorsSeen = (g.meta.floorsSeen || []).filter(id => id !== 'uitest');
});

// Codex before the first visit
await page.evaluate(() => { window.game.ui.navigate('codex', { tab: 'terrain' }); });
await page.waitForSelector('[data-codex-floor="uitest"]', { timeout: 5000 }).catch(() => {});
const before = await page.$eval('[data-codex-floor="uitest"]', e => e.textContent).catch(() => null);
check('Floor Atlas lists an unseen floor as not yet found', before && /Not yet found/.test(before) && !/Ui test rule/.test(before), String(before));
const heading = await page.$$eval('h3', hs => hs.map(h => h.textContent));
check('Floor Atlas heading exists', heading.includes('Floor Atlas'), JSON.stringify(heading));
const atlas = await page.$$eval('[data-codex-floor]', es => es.map(e => e.getAttribute('data-codex-floor')));
const ten = ['span', 'spores', 'sanctum', 'rift', 'labyrinth', 'collapse', 'tide', 'keep', 'rails', 'hunt'];
check('Floor Atlas lists all ten floors', ten.every(id => atlas.includes(id)), JSON.stringify(atlas));

// First visit
await page.evaluate(() => {
    const g = window.game;
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.pendingFloorType = 'uitest'; g.level = 7; g.generateLevel();
});
const intro = await page.waitForSelector('.floor-intro', { timeout: 5000 }).then(() => page.$eval('.floor-intro', e => e.textContent)).catch(() => null);
check('intro card opens on the first visit', intro && /Ui Test Floor/.test(intro) && /Ui test rule\./.test(intro) && /Ui test counter\./.test(intro), String(intro));
const focus = await page.evaluate(() => document.activeElement && document.activeElement.textContent);
check('focus starts on the dismiss button', focus === 'Got it', String(focus));
await page.keyboard.press('x');
const closed = await page.evaluate(() => !document.querySelector('.floor-intro'));
check('any key dismisses the intro card', closed);
const seen = await page.evaluate(() => window.game.meta.floorsSeen.includes('uitest'));
check('meta remembers the floor as seen', seen);

// HUD chip
await page.evaluate(() => window.game.emitHud());
const chip = await page.waitForSelector('.topbar__floor', { timeout: 3000 }).then(() => page.$eval('.topbar__floor', e => ({ t: e.textContent, title: e.getAttribute('title') }))).catch(() => null);
check('HUD chip shows the floor counter', chip && /Ui chip 2/.test(chip.t) && chip.title === 'Ui test rule.', JSON.stringify(chip));

// Second visit: banner only
const second = await page.evaluate(() => {
    const g = window.game; const logs = [];
    const orig = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return orig(m, c); };
    g.pendingFloorType = 'uitest'; g.level = 9; g.generateLevel();
    g.logMessage = orig;
    const top = g.ui.topModal();
    return { top: top && top.type, logs };
});
check('second visit does not reopen the intro', second.top !== 'floorIntro', JSON.stringify(second.top));
check('second visit logs a short banner', second.logs.some(l => l === 'Ui Test Floor: Ui test rule.'), JSON.stringify(second.logs));

// Codex after
await page.evaluate(() => { window.game.ui.closeAllModals(); window.game.ui.navigate('codex', { tab: 'terrain' }); });
await page.waitForSelector('[data-codex-floor="uitest"]', { timeout: 5000 }).catch(() => {});
const after = await page.$eval('[data-codex-floor="uitest"]', e => e.textContent).catch(() => null);
check('Floor Atlas shows the rule after the first visit', after && /Ui test rule\./.test(after) && !/Not yet found/.test(after), String(after));

await page.evaluate(() => { const m = window.__floorsMod; const i = m.FLOORS.findIndex(f => f.id === 'uitest'); if (i >= 0) m.FLOORS.splice(i, 1); const g = window.game; g.meta.floorsSeen = g.meta.floorsSeen.filter(id => id !== 'uitest'); g.saveMeta(); });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
