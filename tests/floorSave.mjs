// Stage 1 Task 10: each floor's live state survives save and resume; an old save loads as a standard floor.
// Usage: node tests/floorSave.mjs [url]   (default http://localhost:5174/)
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
    const g = window.game;
    window.__floor = id => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = id; g.level = 7; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    // Save, wipe the live fields, resume from the stored autosave.
    window.__roundTrip = () => {
        localStorage.setItem('archonDescent_autosave', JSON.stringify(g.serializeRun()));
        g.floorType = null; g.floorState = {}; g.destructibles = []; g.enemies = []; g.map = g.map.map(r => r.map(() => 0));
        const ok = g.resumeRun(); g.ui.closeAllModals();
        return ok;
    };
    window.__chip = () => { const f = g.currentFloor(); return f && f.hud ? f.hud(g) : null; };
});

const cases = {
    span: () => {
        const g = window.game; const [k] = Object.keys(g.floorState.cracks);
        g.floorState.cracks[k] = 1;
        return () => ({ crack: g.floorState.cracks[k], tile: (() => { const [x, y] = k.split(',').map(Number); return g.map[y][x]; })() });
    },
    spores: () => {
        const g = window.game; const b = g.destructibles.find(d => d.type === 'bloodbloom');
        g.player.hp = 50000; g.hitFloorObject(b, g.player);
        return () => ({ blooms: g.destructibles.filter(d => d.type === 'bloodbloom').length, puffs: g.destructibles.filter(d => d.type === 'puffcap').length });
    },
    sanctum: () => {
        const g = window.game; const p = g.destructibles.find(d => d.type === 'ward_pillar');
        for (let i = 0; i < 6 && g.destructibles.includes(p); i++) g.breakDestructibleAt(p.x, p.y);
        return () => ({ broken: g.floorState.broken, pillars: g.destructibles.filter(d => d.type === 'ward_pillar').length, anchors: g.enemies.filter(e => e.anchor).length, sealed: !!g.currentFloor().onStairs(g) });
    },
    rift: () => {
        const g = window.game; const s = g.floorState;
        const [k] = Object.entries(s.pads).find(([, p]) => !p.oneWay);
        g.enemies = []; const [x, y] = k.split(',').map(Number); g.player.x = x; g.player.y = y; g.enterTile(g.player);
        s.reshuffleIn = 5;
        return () => ({ found: g.floorState.found.slice().sort(), pads: Object.keys(g.floorState.pads).length, shift: g.floorState.reshuffleIn, hero: [g.player.x, g.player.y] });
    },
    labyrinth: () => {
        const g = window.game; const b = g.destructibles.find(d => d.type === 'brazier');
        g.breakDestructibleAt(b.x, b.y);
        const w = g.enemies.find(e => e.watcher); w.x += 0; // the Watcher's position and flags must persist
        return () => { const w2 = g.enemies.find(e => e.watcher); return { lit: g.destructibles.filter(d => d.type === 'brazier' && d.lit).length, watcher: w2 ? [w2.x, w2.y, w2.ai, w2.name] : null, braziers: g.destructibles.filter(d => d.type === 'brazier').length }; };
    },
};

for (const [id, fn] of Object.entries(cases)) {
    const res = await page.evaluate(({ id, src }) => {
        const g = window.game; window.__floor(id);
        const snap = (0, eval)('(' + src + ')')();
        const before = { state: snap(), chip: window.__chip(), type: g.floorType };
        const ok = window.__roundTrip();
        const after = { state: snap(), chip: window.__chip(), type: g.floorType };
        return { ok, before, after };
    }, { id, src: fn.toString() });
    check(`${id}: live state and chip survive save and resume`, res.ok && JSON.stringify(res.before) === JSON.stringify(res.after), JSON.stringify(res));
}

// Old save without floor fields
const old = await page.evaluate(() => {
    const g = window.game; window.__floor('span');
    const data = g.serializeRun();
    delete data.floorType; delete data.floorState; delete data.recentFloors; delete data.pendingFloorType;
    localStorage.setItem('archonDescent_autosave', JSON.stringify(data));
    const ok = g.resumeRun(); g.ui.closeAllModals();
    return { ok, type: g.floorType, state: g.floorState, recent: g.recentFloors, chip: window.__chip() };
});
check('an old save without floor fields loads as a standard floor', old.ok && old.type === null && JSON.stringify(old.state) === '{}' && Array.isArray(old.recent) && old.chip === null, JSON.stringify(old));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
