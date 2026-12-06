// Phase 2: Ranger ranged basic attack (spec 5.5, 5.11 Ranger shot, 5.13). Dev server :5173.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);

await run(() => {
    const g = window.game;
    // Open 13x13 lit floor around the hero, no enemies, deterministic rolls
    window.__setup = (cls) => {
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.loadout.passive = null; // Phase 2 base rules: no passive (Eagle Eye is covered in passives.mjs)
        g.enemies = []; g.allies = []; g.talents = []; g.relics = []; g.momentumReady = false; g.telegraphs = [];
        g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = []; g.destructibles = [];
        const p = g.player;
        // keep the hero away from the map edge
        p.x = Math.min(Math.max(p.x, 8), g.mapWidth - 9); p.y = Math.min(Math.max(p.y, 8), g.mapHeight - 9);
        p.visualX = p.x; p.visualY = p.y; p.path = []; p.knockX = 0; p.knockY = 0;
        for (let y = p.y - 6; y <= p.y + 6; y++) for (let x = p.x - 6; x <= p.x + 6; x++) { g.map[y][x] = 1; g.fog[y][x] = 2; }
        if (g.stairs) { g.stairs.x = -5; g.stairs.y = -5; }
        return { x: p.x, y: p.y };
    };
    window.__dummy = (dx, dy, extra = {}) => {
        const p = g.player, x = p.x + dx, y = p.y + dy;
        const e = Object.assign({ x, y, visualX: x, visualY: y, name: 'Dummy', hp: 100000, maxHp: 100000, atk: 1, def: 0, xpReward: 5,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 100000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 }, extra);
        e.ghostHp = e.hp;
        g.enemies.push(e); return e;
    };
    window.__mid = (fn) => { const o = Math.random; Math.random = () => 0.5; try { return fn(); } finally { Math.random = o; } };
    window.__countTurns = (fn) => {
        const o = g.postTurnSystems.bind(g); let n = 0;
        g.postTurnSystems = (...a) => { n++; return o(...a); };
        try { fn(); } finally { g.postTurnSystems = o; }
        return n;
    };
});

// ---------- Task 1: mechanics ----------
let r = await run(() => {
    const g = window.game; const at = window.__setup('ranger'); const e = window.__dummy(3, 0);
    const atk = g.getPlayerAttack();
    const turns = window.__countTurns(() => window.__mid(() => g.rangerShoot(e)));
    return { lost: 100000 - e.hp, atk, turns, moved: g.player.x !== at.x || g.player.y !== at.y };
});
check('ranged shot at distance 3 deals full ATK in one turn', r.lost === r.atk && r.turns === 1 && !r.moved, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(1, 0);
    window.__mid(() => g.executeTurn(1, 0));
    return { lost: 100000 - e.hp, want: Math.round(g.getPlayerAttack() * 0.7) };
});
check('point-blank bump deals 70%', r.lost === r.want, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(5, 0);
    const can = g.canShootEnemy(e); const fired = window.__mid(() => g.rangerShoot(e));
    return { can, fired, lost: 100000 - e.hp };
});
check('distance 5 is out of range', r.can === false && r.fired === false && r.lost === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(3, 0);
    g.map[g.player.y][g.player.x + 2] = 0; // wall between
    return { can: g.canShootEnemy(e) };
});
check('a wall blocks the shot', r.can === false, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('warrior'); const e = window.__dummy(3, 0);
    return { can: g.canShootEnemy(e) };
});
check('non-Ranger cannot shoot', r.can === false, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(3, 0, { aware: false });
    const atk = g.getPlayerAttack();
    window.__mid(() => g.rangerShoot(e));
    return { lost: 100000 - e.hp, want: atk * 3 };
});
check('sneak applies to shots', r.lost === r.want, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger');
    g.equipped.weapon = Object.assign({}, g.equipped.weapon, { weaponTrait: 'cleave' });
    const e = window.__dummy(3, 0); const side = window.__dummy(4, 0);
    window.__mid(() => g.rangerShoot(e));
    return { mainLost: 100000 - e.hp, sideLost: 100000 - side.hp };
});
check('cleave splashes around the target at range', r.mainLost > 0 && r.sideLost > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(3, 0, { hp: 1, maxHp: 1 });
    const logs = []; const o = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return o(m, c); };
    try { window.__mid(() => g.rangerShoot(e)); } finally { g.logMessage = o; }
    return { kills: logs.filter(m => /Vanquished Dummy/.test(m)).length, dying: e.dying };
});
check('killing shot awards XP exactly once', r.kills === 1 && r.dying === true, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const far = window.__dummy(4, 0); const near = window.__dummy(0, -2);
    const fired = window.__mid(() => g.shootNearest());
    return { fired, near: 100000 - near.hp, far: 100000 - far.hp };
});
check('shootNearest picks the closer target', r.fired === true && r.near > 0 && r.far === 0, JSON.stringify(r));

// ---------- Task 2: input ----------
await run(() => {
    const g = window.game;
    // Screen position of a tile's centre, using the same maths as the tap handler
    window.__tilePoint = (tx, ty) => {
        const rect = g.canvas.getBoundingClientRect();
        const camX = g.camX === null ? 0 : g.camX, camY = g.camY === null ? 0 : g.camY;
        return { clientX: rect.left + (tx - camX + 0.5) * g.tileSize * rect.width / g.canvas.width,
                 clientY: rect.top + (ty - camY + 0.5) * g.tileSize * rect.height / g.canvas.height };
    };
    window.__click = (tx, ty) => g.canvas.dispatchEvent(new MouseEvent('click', Object.assign({ bubbles: true }, window.__tilePoint(tx, ty))));
});

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(3, 0);
    window.__mid(() => window.__click(e.x, e.y));
    return { lost: 100000 - e.hp, path: g.player.path.length };
});
check('click on an in-range enemy shoots', r.lost > 0 && r.path === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(6, 0);
    window.__mid(() => window.__click(e.x, e.y));
    return { lost: 100000 - e.hp, path: g.player.path.length };
});
check('click on an enemy 6 tiles away walks', r.lost === 0 && r.path > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('warrior'); const e = window.__dummy(3, 0);
    window.__mid(() => window.__click(e.x, e.y));
    return { lost: 100000 - e.hp, path: g.player.path.length };
});
check('Warrior click on an enemy at 3 walks', r.lost === 0 && r.path > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const far = window.__dummy(4, 0); const near = window.__dummy(-2, 0);
    window.__mid(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', bubbles: true })));
    return { near: 100000 - near.hp, far: 100000 - far.hp };
});
check('F shoots the nearest target', r.near > 0 && r.far === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger');
    const logs = []; const o = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return o(m, c); };
    let turns;
    try { turns = window.__countTurns(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', bubbles: true }))); } finally { g.logMessage = o; }
    return { turns, said: logs.includes('No target in range.') };
});
check('F with no target spends no turn', r.turns === 0 && r.said, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(0, 3);
    const orig = navigator.getGamepads;
    const pad = { buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 4 })), axes: [0, 0, 0, 0] };
    navigator.getGamepads = () => [pad];
    g._gpPrevButtons = [];
    try { window.__mid(() => g.pollGamepad(performance.now())); } finally { navigator.getGamepads = orig; g._gpPrevButtons = []; }
    return { lost: 100000 - e.hp };
});
check('LB shoots the nearest target', r.lost > 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game; const at = window.__setup('ranger');
    const pt = window.__tilePoint(at.x + 2, at.y + 1);
    g.canvas.dispatchEvent(new MouseEvent('mousemove', Object.assign({ bubbles: true }, pt)));
    const hover = g.hoverTile && { x: g.hoverTile.x - at.x, y: g.hoverTile.y - at.y };
    g.canvas.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    return { hover, after: g.hoverTile };
});
check('mousemove sets hoverTile, mouseleave clears it', r.hover && r.hover.x === 2 && r.hover.y === 1 && r.after === null, JSON.stringify(r));

// ---------- Task 3: visuals ----------
r = await run(() => {
    const g = window.game; window.__setup('ranger'); g.settings.reduceMotion = false; const e = window.__dummy(3, 0);
    const before = g.particles.length;
    window.__mid(() => g.rangerShoot(e));
    const fresh = g.particles.slice(before);
    return { arrow: fresh.some(p => p.type === 'arrow'), swipe: fresh.some(p => p.type === 'swipe'),
        knockX: g.player.knockX, knockY: g.player.knockY, enemyKnock: Math.hypot(e.knockX, e.knockY) };
});
check('ranged shot spawns an arrow, not a swipe', r.arrow && !r.swipe, JSON.stringify(r));
check('ranged shot leans the Ranger back ~2px', r.knockX < -1.5 && r.knockX > -2.5 && Math.abs(r.knockY) < 0.01, JSON.stringify(r));
check('light knockback (3) on the target', Math.abs(r.enemyKnock - 3) < 0.01, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(1, 0);
    const before = g.particles.length;
    window.__mid(() => g.executeTurn(1, 0));
    const fresh = g.particles.slice(before);
    return { puff: fresh.some(p => p.type === 'puff'), arrow: fresh.some(p => p.type === 'arrow'),
        dim: fresh.some(p => p.type === 'text' && p.color === '#fda4af') };
});
check('point-blank spawns a puff, no arrow, dimmer number', r.puff && !r.arrow && r.dim, JSON.stringify(r));

r = await run(() => {
    const g = window.game; window.__setup('ranger'); const e = window.__dummy(3, 0, { hp: 1, maxHp: 1 });
    g.settings.reduceMotion = true; g.cameraShake.intensity = 0; g.hitStopTimer = 0;
    try { window.__mid(() => g.rangerShoot(e)); } finally { g.settings.reduceMotion = false; }
    return { knockX: g.player.knockX, knockY: g.player.knockY, shake: g.cameraShake.intensity, hitStop: g.hitStopTimer || 0 };
});
check('Reduce Motion: no lean, shake or hit-stop', r.knockX === 0 && r.knockY === 0 && r.shake === 0 && r.hitStop === 0, JSON.stringify(r));

r = await run(async () => {
    const g = window.game; const at = window.__setup('ranger'); window.__dummy(3, 1); window.__dummy(-2, -2);
    g.hoverTile = { x: at.x + 3, y: at.y + 1 };
    g.camX = null; g.camY = null;
    await new Promise(res => setTimeout(res, 500));
    return { targets: g.getShootTargets().length, hover: !!g.hoverTile };
});
const shot = (await import('node:path')).join((await import('node:os')).tmpdir(), 'ranger-aim.png');
await page.screenshot({ path: shot }); console.log('screenshot:', shot);
check('aim overlay frame renders (2 targets)', r.targets === 2 && r.hover, JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
