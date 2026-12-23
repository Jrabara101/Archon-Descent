// Stage 1 Task 1: floor registry wiring — forced floor, depth label, HUD chip, onTurn, save/resume, Daily determinism.
// Usage: node tests/floorFramework.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(async () => {
    const m = await import('/src/game/floors/index.js');
    window.__floorsMod = m;
    if (!m.FLOORS.some(f => f.id === 'test')) {
        m.FLOORS.push({
            id: 'test', name: 'Test Floor', rule: 'A test rule.', counter: 'A test counter.', minDepth: 2, weight: 1,
            generate(g) {
                const ox = 5 + Math.floor(Math.random() * 10), oy = 5 + Math.floor(Math.random() * 10);
                for (let y = oy; y < oy + 10; y++) for (let x = ox; x < ox + 10; x++) g.map[y][x] = 1;
                g.player.x = g.player.visualX = ox + 1; g.player.y = g.player.visualY = oy + 1;
                g.stairs = { x: ox + 8, y: oy + 8 }; g.map[oy + 8][ox + 8] = 3;
                g.floorState = { counter: 3, turns: 0 };
            },
            onTurn(g) { g.floorState.turns++; },
            hud(g) { return 'Counter ' + g.floorState.counter; },
        });
    }
});

// 1. Forced floor type
const r1 = await page.evaluate(() => {
    const g = window.game;
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.pendingFloorType = 'test'; g.level = 7; g.generateLevel(); g.ui.closeAllModals();
    let chip = null;
    const orig = g.ui.hud; g.ui.hud = h => { chip = h && h.floorChip; return orig.call(g.ui, h); };
    g.emitHud(); g.ui.hud = orig;
    return { type: g.floorType, label: g.depthLabel, dark: g.darknessFloor, unstable: g.unstableFloor, chip, pending: g.pendingFloorType, recent: g.recentFloors, state: g.floorState };
});
check('forced floor type is used', r1.type === 'test', JSON.stringify(r1));
check('pending floor type is consumed', !r1.pending, String(r1.pending));
check('depth label names the floor', /· TEST FLOOR$/.test(r1.label), r1.label);
check('dark and unstable do not stack', !r1.dark && !r1.unstable);
check('HUD chip carries the floor counter', r1.chip && r1.chip.text === 'Counter 3' && r1.chip.name === 'Test Floor', JSON.stringify(r1.chip));
check('recentFloors records it', Array.isArray(r1.recent) && r1.recent[r1.recent.length - 1] === 'test', JSON.stringify(r1.recent));

// 2. onTurn runs once per turn
const r2 = await page.evaluate(() => {
    const g = window.game; const before = g.floorState.turns;
    g.postTurnSystems(); g.postTurnSystems();
    return g.floorState.turns - before;
});
check('onTurn runs once per postTurnSystems', r2 === 2, String(r2));

// 3. Save / resume round trip, and an old save without floorType
const r3 = await page.evaluate(() => {
    const g = window.game;
    g.floorState.counter = 7; g.recentFloors = ['x', 'test'];
    g.saveAutosave();
    g.floorType = null; g.floorState = {}; g.recentFloors = [];
    g.resumeRun(); g.ui.closeAllModals();
    const a = { type: g.floorType, counter: g.floorState.counter, recent: g.recentFloors.join(',') };
    const raw = JSON.parse(localStorage.getItem('archons_descent_autosave') || 'null');
    return { a, keyOk: !!raw };
});
check('resume restores floor type, state and recent list', r3.a.type === 'test' && r3.a.counter === 7 && r3.a.recent === 'x,test', JSON.stringify(r3));
const r3b = await page.evaluate(() => {
    const g = window.game;
    const data = g.serializeRun(); delete data.floorType; delete data.floorState; delete data.recentFloors; delete data.pendingFloorType;
    const key = Object.keys(localStorage).find(k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && v.map && v.player; } catch (e) { return false; } });
    localStorage.setItem(key, JSON.stringify(data));
    g.resumeRun(); g.ui.closeAllModals();
    return { type: g.floorType, state: JSON.stringify(g.floorState), recent: JSON.stringify(g.recentFloors), cur: g.currentFloor() };
});
check('old save resumes as a standard floor', r3b.type === null && r3b.state === '{}' && r3b.recent === '[]' && r3b.cur === null, JSON.stringify(r3b));

// 4. Daily determinism B02-B12
const r4 = await page.evaluate(() => {
    const g = window.game;
    const pass = () => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.dailyMode = true; g.dailySeed = 777; g.recentFloors = [];
        const out = [];
        for (let lv = 2; lv <= 12; lv++) { g.level = lv; g.generateLevel(); g.ui.closeAllModals(); out.push(g.floorType + ':' + JSON.stringify(g.map) + JSON.stringify(g.stairs) + g.player.x + ',' + g.player.y); }
        return out;
    };
    const a = pass(), b = pass();
    g.dailyMode = false;
    return { same: JSON.stringify(a) === JSON.stringify(b), anyFloor: a.some(s => s.startsWith('test')), a: a.map(s => s.slice(0, 12)) };
});
check('Daily seed gives the same floors and maps', r4.same, JSON.stringify(r4));
check('Daily rolls floor types', r4.anyFloor, JSON.stringify(r4.a));

// cleanup the fixture
await page.evaluate(() => { const m = window.__floorsMod; const i = m.FLOORS.findIndex(f => f.id === 'test'); if (i >= 0) m.FLOORS.splice(i, 1); });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
