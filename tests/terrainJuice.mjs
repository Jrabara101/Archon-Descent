// Stage 1 Task 9: terrain juice — vibration, step sounds, minimap hazards, Reduce Motion particles.
// Usage: node tests/terrainJuice.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.addInitScript(() => { window.__vib = []; Object.defineProperty(navigator, 'vibrate', { value: ms => { window.__vib.push(ms); return true; }, configurable: true }); });
await page.goto(process.argv[2] || 'http://localhost:5174/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(() => {
    const g = window.game;
    window.__start = () => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 7; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
        g.enemies = []; g.allies = [];
    };
    // A floor tile beside the hero (4-way) that we can repaint.
    window.__beside = () => {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const x = g.player.x + dx, y = g.player.y + dy;
            if (g.map[y][x] === 1) return { x, y, dx, dy };
        }
        return null;
    };
});

// 1. The setting exists and defaults on
const setting = await page.evaluate(() => {
    const g = window.game;
    const saved = localStorage.getItem('archonDescent_settings');
    return { value: g.settings.vibration, saved };
});
check('settings.vibration exists and defaults to true', setting.value === true, JSON.stringify(setting));

// 2. Lava vibrates once; not with the setting off
const vib = await page.evaluate(() => {
    const g = window.game; window.__start();
    const s = window.__beside(); g.map[s.y][s.x] = 7;
    window.__vib.length = 0;
    g.settings.vibration = true;
    g.executeTurn(s.dx, s.dy);
    const on = [...window.__vib];
    g.player.x = s.x - s.dx; g.player.y = s.y - s.dy; g.player.visualX = g.player.x; g.player.visualY = g.player.y;
    window.__vib.length = 0;
    g.settings.vibration = false;
    g.executeTurn(s.dx, s.dy);
    const off = [...window.__vib];
    g.settings.vibration = true;
    return { on, off };
});
check('stepping on lava vibrates once (60 ms)', vib.on.length === 1 && vib.on[0] === 60, JSON.stringify(vib));
check('no vibration with the setting off', vib.off.length === 0, JSON.stringify(vib));

// 3. Step sound kind for webs (the engine records the kind it passed to sfx.playStep)
const step = await page.evaluate(() => {
    const g = window.game; window.__start();
    const s = window.__beside(); g.map[s.y][s.x] = 8;
    g.lastStepKind = null;
    g.executeTurn(s.dx, s.dy);
    return g.lastStepKind;
});
check('stepping onto a web plays the web step', step === 'web', JSON.stringify(step));

// 4. The minimap paints lava in the lava colour
const mm = await page.evaluate(() => {
    const g = window.game; window.__start();
    // a tile 3 away, so the hero's minimap marker never overlaps the pixel we read
    const s = { x: g.player.x + 3, y: g.player.y }; g.map[s.y][s.x] = 7; g.fog[s.y][s.x] = 2;
    g.drawMinimap();
    const size = g.minimapCanvas.width, scale = size / Math.max(g.mapWidth, g.mapHeight);
    const px = Math.floor(s.x * scale + scale / 2), py = Math.floor(s.y * scale + scale / 2);
    const d = g.mmCtx.getImageData(px, py, 1, 1).data;
    return [d[0], d[1], d[2]];
});
check('the minimap paints lava orange', mm[0] > 180 && mm[1] > 60 && mm[1] < 140 && mm[2] < 60, JSON.stringify(mm));

// 4b. Each new tile has its own look on the minimap; an unseen plate passes for floor
const marks = await page.evaluate(() => {
    const g = window.game; window.__start();
    const c = document.createElement('canvas'); c.width = c.height = 6; const ctx = c.getContext('2d');
    const look = t => { ctx.clearRect(0, 0, 6, 6); g.drawMinimapTile(ctx, t, 2, 0, 0, 6); return c.toDataURL(); };
    g.terrainPlates = { '0,0': { cd: 0, seen: true } };
    const all = [1, 5, 7, 8, 11, 15, 16, 19, 20, 21, 22, 23, 24, 25, 26, 27].map(look);
    const saved = g.destructibles; g.destructibles = [{ x: 0, y: 0, type: 'crystal', hp: 2 }]; all.push(look(4)); g.destructibles = saved;
    g.terrainPlates = { '0,0': { cd: 0, seen: false } };
    return { n: all.length, distinct: new Set(all).size, unseen: look(24) === all[0] };
});
check('every new tile has its own minimap mark', marks.distinct === marks.n, JSON.stringify(marks));
check('an unseen plate is not on the minimap', marks.unseen, JSON.stringify(marks));

// 5. Embers: spawned near lava normally, none with Reduce Motion
const embers = await page.evaluate(() => {
    const g = window.game; window.__start();
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = g.player.x + dx, y = g.player.y + dy;
        if ((dx || dy) && g.map[y] && g.map[y][x] === 1) { g.map[y][x] = 7; g.fog[y][x] = 2; }
    }
    const count = () => g.particles.filter(p => p.ember).length;
    g.settings.reduceMotion = true; g.particles.length = 0;
    for (let i = 0; i < 120; i++) g.render(16);
    const still = count();
    g.settings.reduceMotion = false; g.particles.length = 0;
    for (let i = 0; i < 120; i++) g.render(16);
    const moving = count();
    return { still, moving };
});
check('no ember particles with Reduce Motion on', embers.still === 0, JSON.stringify(embers));
check('embers rise from nearby lava normally', embers.moving > 0, JSON.stringify(embers));

// 6. Settings page lists a Vibration toggle that writes the setting
await page.evaluate(() => { const g = window.game; g.settings.showHowToPlay = false; g.ui.closeAllModals(); g.ui.navigate('title'); g.ui.navigate('settings'); });
const toggle = page.locator('#set-vibration');
const hasToggle = await toggle.count() > 0;
let toggled = null;
if (hasToggle) { await toggle.click(); toggled = await page.evaluate(() => window.game.settings.vibration); await toggle.click(); }
check('Settings has a Vibration toggle that switches the setting', hasToggle && toggled === false, JSON.stringify({ hasToggle, toggled }));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
