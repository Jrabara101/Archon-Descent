// Stage 1 Task 2: route-choice floors offer two floor types plus one standard path.
// Usage: node tests/floorChoice.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

// Swap the registry for three fixtures (restored at the end)
await page.evaluate(async () => {
    const m = { FLOORS: window.game.floorRegistry() };
    window.__floorsMod = m; window.__savedFloors = m.FLOORS.splice(0, m.FLOORS.length);
    const mk = (id, minDepth) => ({
        id, name: 'Fixture ' + id.toUpperCase(), rule: 'Rule of ' + id + '.', counter: 'Counter.', minDepth, weight: 1,
        generate(g) {
            for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) g.map[y][x] = 1;
            g.player.x = g.player.visualX = 11; g.player.y = g.player.visualY = 11;
            g.stairs = { x: 18, y: 18 }; g.map[18][18] = 3;
        },
    });
    m.FLOORS.push(mk('fa', 3), mk('fb', 3), mk('fc', 6));
    window.__atB02 = () => {
        const g = window.game;
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 2; g.dailyMode = false;
    };
});

// 1. The offer at B03
const r1 = await page.evaluate(() => {
    const g = window.game; window.__atB02(); g.recentFloors = [];
    const offers = [];
    for (let i = 0; i < 30; i++) offers.push(g.buildRouteOffer(3));
    return offers.map(o => o.map(e => e.id));
});
const okShape = r1.every(o => o.length === 3
    && o.filter(id => id.startsWith('floor:')).length === 2
    && o.filter(id => id.startsWith('floor:')).every(id => id === 'floor:fa' || id === 'floor:fb')
    && new Set(o).size === 3
    && o.filter(id => ['vault', 'shrine', 'gauntlet'].includes(id)).length === 1);
check('B03 offer: the two min-depth-3 floors plus one of vault/shrine/gauntlet', okShape, JSON.stringify(r1.slice(0, 3)));

// 2. Recent floors excluded; free slots fall back to standard paths
const r2 = await page.evaluate(() => {
    const g = window.game; window.__atB02(); g.recentFloors = ['fa', 'fb'];
    return g.buildRouteOffer(3).map(e => e.id);
});
check('recent floors are not offered; three standard paths instead', r2.length === 3 && r2.every(id => !id.startsWith('floor:')) && new Set(r2).size === 3, JSON.stringify(r2));
const r2b = await page.evaluate(() => {
    const g = window.game; window.__atB02(); g.recentFloors = ['fa'];
    return g.buildRouteOffer(3).map(e => e.id);
});
check('one qualifying floor: one floor and two standard paths', r2b.filter(id => id.startsWith('floor:')).length === 1 && r2b.length === 3, JSON.stringify(r2b));

// 3. The modal shows three buttons; picking a floor leads to that floor
await page.evaluate(() => {
    const g = window.game; window.__atB02(); g.recentFloors = [];
    g.descendStairsAt(g.stairs.x, g.stairs.y);
});
await page.waitForSelector('.route', { timeout: 5000 });
const btns = await page.$$eval('.route', els => els.map(e => e.textContent));
check('route modal shows three choices', btns.length === 3, JSON.stringify(btns));
check('floor choices show the floor name and rule', btns.some(t => /Fixture F[AB]/.test(t) && /Rule of f[ab]\./.test(t)), JSON.stringify(btns));
const picked = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.route')].find(e => /Fixture F[AB]/.test(e.textContent));
    const id = /Fixture FA/.test(b.textContent) ? 'fa' : 'fb';
    b.click(); return id;
});
await page.waitForFunction(() => window.game.level === 3 && !window.game.transition, null, { timeout: 8000 });
const r3 = await page.evaluate(() => ({ type: window.game.floorType, level: window.game.level }));
check('choosing a floor generates it on B03', r3.type === picked, JSON.stringify(r3) + ' picked ' + picked);

// 4. A standard path still works
await page.evaluate(() => { const g = window.game; window.__atB02(); g.recentFloors = ['fa', 'fb']; g.descendStairsAt(g.stairs.x, g.stairs.y); });
await page.waitForSelector('.route', { timeout: 5000 });
await page.evaluate(() => document.querySelector('.route').click());
await page.waitForFunction(() => window.game.level === 3 && !window.game.transition, null, { timeout: 8000 });
const r4 = await page.evaluate(() => window.game.floorType);
check('a standard path gives a standard floor', r4 === null, String(r4));

// 5. Daily never opens the modal
const r5 = await page.evaluate(() => {
    const g = window.game; window.__atB02(); g.dailyMode = true;
    g.descendStairsAt(g.stairs.x, g.stairs.y);
    const top = g.ui.topModal ? g.ui.topModal() : null;
    g.dailyMode = false;
    return top ? top.type : null;
});
check('Daily does not offer a choice', r5 !== 'route', String(r5));

await page.evaluate(() => { const m = window.__floorsMod; m.FLOORS.splice(0, m.FLOORS.length, ...window.__savedFloors); });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
