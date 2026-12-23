// Stage 0 terrain: inspect any tile (hover / long-press) and the Codex terrain section.
// Usage: node tests/tileInspect.mjs [url]   (default http://localhost:5174/)
import { launchBrowser } from './browser.mjs';

const url = process.argv[2] || 'http://localhost:5174/';
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 900, height: 700 }, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(url);
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(() => {
    const g = window.game;
    window.__room = () => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.level = 7; g.enemies = []; g.allies = []; g.relics = [];
        g.chests = []; g.shrines = []; g.destructibles = []; g.itemsOnGround = []; g.secretWalls = [];
        g.trapStates = {}; g.currents = {}; g.zones = []; g.captives = [];
        const px = g.player.x, py = g.player.y;
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) {
            g.map[y][x] = (Math.abs(x - px) <= 4 && Math.abs(y - py) <= 4) ? 1 : 0;
            g.fog[y][x] = 2;
        }
        g.updateFOV = () => {};
        return { px, py };
    };
    // Wait until the camera stops gliding (up to 3 s) so screen positions are stable.
    window.__settle = async () => {
        let last = '';
        for (let i = 0; i < 30; i++) {
            await new Promise(r => setTimeout(r, 100));
            if (g.camX === null || g.camY === null) { last = ''; continue; }
            const now = `${g.camX.toFixed(3)},${g.camY.toFixed(3)},${(g.zoom || 1).toFixed(3)}`;
            if (now === last) return;
            last = now;
        }
    };
    // Client coordinates of a tile's centre on the canvas (inverse of the game's tileAt).
    window.__clientOf = (x, y) => {
        const c = g.canvas, rect = c.getBoundingClientRect(), z = g.zoom || 1;
        const sx = ((x - g.camX + 0.5) * g.tileSize * z) * (rect.width / c.width);
        const sy = ((y - g.camY + 0.5) * g.tileSize * z) * (rect.height / c.height);
        return { cx: rect.left + sx, cy: rect.top + sy };
    };
    window.__touch = (type, pt) => {
        const c = g.canvas;
        const t = new Touch({ identifier: 1, target: c, clientX: pt.cx, clientY: pt.cy });
        const list = type === 'touchend' ? [] : [t];
        c.dispatchEvent(new TouchEvent(type, { touches: list, targetTouches: list, changedTouches: [t], bubbles: true, cancelable: true }));
    };
});

// 1. tileInfoAt names lava, hides secret walls and unexplored tiles.
const i1 = await page.evaluate(() => {
    const g = window.game; const { px, py } = window.__room();
    g.map[py][px + 2] = 7; g.map[py][px - 2] = 9; g.fog[py + 3][px] = 0;
    return {
        lava: g.tileInfoAt(px + 2, py),
        secret: g.tileInfoAt(px - 2, py),
        unexplored: g.tileInfoAt(px, py + 3),
        outside: g.tileInfoAt(-1, -1),
    };
});
check('tileInfoAt names lava', i1.lava && i1.lava.name === 'Lava', JSON.stringify(i1.lava));
check('tileInfoAt hides secret walls', i1.secret === null, JSON.stringify(i1.secret));
check('tileInfoAt hides unexplored and out-of-bounds tiles', i1.unexplored === null && i1.outside === null, JSON.stringify(i1));

// 2. Spike text follows the phase; a wildfire tile reads as Fire.
const i2 = await page.evaluate(() => {
    const g = window.game; const { px, py } = window.__room();
    g.map[py][px + 1] = 5; g.trapStates[`${px + 1},${py}`] = { active: false, timer: 1 };
    const warn = g.tileInfoAt(px + 1, py).desc;
    g.trapStates[`${px + 1},${py}`] = { active: true, timer: 2 };
    const up = g.tileInfoAt(px + 1, py).desc;
    g.trapStates[`${px + 1},${py}`] = { active: false, timer: 3 };
    const down = g.tileInfoAt(px + 1, py).desc;
    g.zones.push({ x: px, y: py + 1, r: 0, turns: 3, dmg: 0, burnFloor: true, wildfire: true, source: 'wildfire' });
    return { warn, up, down, fire: g.tileInfoAt(px, py + 1) };
});
const i2b = await page.evaluate(() => {
    const g = window.game; const { px, py } = window.__room();
    g.map[py][px + 1] = 5; g.trapStates[`${px + 1},${py}`] = { active: true, timer: 2 };
    g.fog[py][px + 1] = 1;
    return g.tileInfoAt(px + 1, py).desc;
});
check('remembered spikes do not show their live state', !/Up now|Rising|Down now/.test(i2b), i2b);
check('spike text says rising next turn', i2.warn.endsWith('Rising next turn.'), i2.warn);
check('spike text says up and down', i2.up.endsWith('Up now.') && i2.down.endsWith('Down now.'), JSON.stringify(i2));
check('a wildfire tile reads as Fire', i2.fire && i2.fire.name === 'Fire', JSON.stringify(i2.fire));

// 3. Long-press shows the tile and does not move the hero.
const i3 = await page.evaluate(async () => {
    const g = window.game; const { px, py } = window.__room();
    g.map[py][px + 2] = 7;
    await window.__settle();
    const pt = window.__clientOf(px + 2, py);
    window.__touch('touchstart', pt);
    await new Promise(r => setTimeout(r, 600));
    const beforeEnd = g.inspectTile ? { ...g.inspectTile } : null;
    window.__touch('touchend', pt);
    await new Promise(r => setTimeout(r, 200));
    return { beforeEnd, pt, inspect: g.inspectTile && { x: g.inspectTile.x, y: g.inspectTile.y }, at: [g.player.x, g.player.y], start: [px, py], path: (g.player.path || []).length, want: [px + 2, py] };
});
check('long-press shows the tile under the finger', i3.inspect && i3.inspect.x === i3.want[0] && i3.inspect.y === i3.want[1], JSON.stringify(i3));
check('long-press does not walk the hero', i3.at[0] === i3.start[0] && i3.at[1] === i3.start[1] && i3.path === 0, JSON.stringify(i3));

// 4. A short tap still walks.
const i4 = await page.evaluate(async () => {
    const g = window.game; const { px, py } = window.__room();
    await window.__settle();
    const pt = window.__clientOf(px + 3, py);
    window.__touch('touchstart', pt);
    await new Promise(r => setTimeout(r, 80));
    window.__touch('touchend', pt);
    await new Promise(r => setTimeout(r, 50));
    return { path: (g.player.path || []).length, at: [g.player.x, g.player.y], start: [px, py], inspect: !!g.inspectTile };
});
check('a short tap still walks the hero', i4.path > 0 || i4.at[0] !== i4.start[0], JSON.stringify(i4));

// 5. The Codex has a Terrain page listing every terrain, the reactions and who resists what.
const i5 = await page.evaluate(async () => {
    window.game.ui.navigate('codex', { tab: 'terrain' });
    await new Promise(r => setTimeout(r, 600));
    const text = document.body.innerText;
    return {
        tab: !!document.querySelector('[data-codex-tab="terrain"]'),
        cards: document.querySelectorAll('[data-codex-terrain]').length,
        expected: Object.keys((await import('/src/game/terrain.js')).TERRAIN_INFO).length,
        guardians: text.includes('Bosses ignore all hazards.') && text.includes('Drowned foes are not carried by currents.') && !text.includes('ride currents freely'),
        fire: text.includes('Fire spreads along webs, one tile further each turn.'),
    };
});
check('the Codex has a Terrain tab', i5.tab, JSON.stringify(i5));
check('the Terrain page lists every terrain', i5.cards >= 11 && i5.cards === i5.expected, JSON.stringify(i5));
check('the Terrain page explains reactions and resistances', i5.guardians && i5.fire, JSON.stringify(i5));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
