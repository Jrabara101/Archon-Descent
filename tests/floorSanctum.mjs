// Stage 1 Task 6: Sealed Sanctum — four ward pillars seal the stairs and shield nearby foes.
// Usage: node tests/floorSanctum.mjs [url]   (default http://localhost:5174/)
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
    window.__reach = (sx, sy, blockedTiles) => {
        const seen = new Set([sx + ',' + sy]); const q = [[sx, sy]];
        while (q.length) {
            const [x, y] = q.pop();
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
                if (seen.has(k) || !g.map[ny] || g.map[ny][nx] === undefined) continue;
                if (blockedTiles.includes(g.map[ny][nx])) continue;
                seen.add(k); q.push([nx, ny]);
            }
        }
        return seen;
    };
    window.__sanctum = (level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'sanctum'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    window.__pillars = () => g.destructibles.filter(d => d.type === 'ward_pillar');
    window.__breakPillar = (p) => { let n = 0; while (g.destructibles.includes(p) && n < 10) { g.breakDestructibleAt(p.x, p.y); n++; } return n; };
});

// 1. Generation, 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    for (let i = 0; i < 50; i++) {
        window.__sanctum(i % 2 ? 6 : 7);
        const issue = [];
        if (g.floorType !== 'sanctum') issue.push('type ' + g.floorType);
        const pillars = window.__pillars();
        if (pillars.length !== 4) issue.push('pillars ' + pillars.length);
        if (pillars.some(p => p.hp < 3 || p.hp > 4)) issue.push('pillar hp');
        const r = window.__reach(g.player.x, g.player.y, [0, 4, 6, 9, 10, 11]);
        if (!r.has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs unreachable');
        for (const p of pillars) if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => r.has((p.x + dx) + ',' + (p.y + dy)))) issue.push('pillar unreachable');
        const wardens = g.enemies.filter(e => e.anchor);
        if (wardens.length < 8) issue.push('wardens ' + wardens.length);
        if (wardens.some(w => Math.max(Math.abs(w.x - w.anchor.x), Math.abs(w.y - w.anchor.y)) > 3)) issue.push('warden too far');
        if (g.floorState.broken !== 0 || !g.floorState.sanctumChest) issue.push('state ' + JSON.stringify(g.floorState));
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 sanctums: four pillars, Wardens beside them, stairs and pillars reachable', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. Stairs sealed until the four pillars break; pillar takes 3-4 hits; effects alternate
const run = await page.evaluate(() => {
    const g = window.game; window.__sanctum();
    g.enemies = []; // keep the floor quiet
    const logs = []; const orig = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return orig(m, c); };
    const sealed = g.descendStairsAt(g.stairs.x, g.stairs.y);
    const sealMsg = logs.find(l => /sealed/i.test(l));
    const out = { sealed, sealMsg, hits: [], enemiesAfter: [], rage: [], chips: [g.currentFloor().hud(g)] };
    const pillars = window.__pillars().slice();
    const ref = { x: 5, y: 5 };
    for (const p of pillars) {
        const before = g.enemies.length;
        out.hits.push(window.__breakPillar(p));
        out.enemiesAfter.push(g.enemies.length - before);
        out.rage.push(g.floorState.rage);
        out.chips.push(g.currentFloor().hud(g));
    }
    out.chest = g.chests.find(c => c.x === g.floorState.sanctumChest.x && c.y === g.floorState.sanctumChest.y);
    g.logMessage = orig;
    out.opened = g.currentFloor().onStairs(g);
    return out;
});
check('the stairs refuse while pillars stand', run.sealed === false && /Wards left: 4/.test(run.sealMsg || ''), JSON.stringify(run.sealMsg));
check('each pillar takes 3-4 hits', run.hits.every(h => h >= 3 && h <= 4), JSON.stringify(run.hits));
check('1st and 3rd pillars call a wave', run.enemiesAfter[0] > 0 && run.enemiesAfter[2] > 0, JSON.stringify(run.enemiesAfter));
check('2nd and 4th pillars anger the rest', run.enemiesAfter[1] === 0 && run.rage[1] === 1 && run.rage[3] === 2, JSON.stringify(run));
check('chip counts broken seals', JSON.stringify(run.chips) === JSON.stringify(['Seals 0/4', 'Seals 1/4', 'Seals 2/4', 'Seals 3/4', 'Seals 4/4']), JSON.stringify(run.chips));
check('the last pillar leaves a rare-or-better sanctum chest', run.chest && run.chest.guaranteed === 'rare_plus' && !run.chest.mimic, JSON.stringify(run.chest));
check('the stairs open when the seal breaks', run.opened === null, JSON.stringify(run.opened));

// 3. Rage raises attack of foes still alive
const rage = await page.evaluate(() => {
    const g = window.game; window.__sanctum();
    const e = g.enemies[0]; const atk0 = e.atk;
    const pillars = window.__pillars();
    window.__breakPillar(pillars[0]); window.__breakPillar(pillars[1]);
    return { atk0, atk1: e.atk };
});
check('a rage break gives the remaining foes +10% attack', rage.atk1 === Math.max(rage.atk0 + 1, Math.round(rage.atk0 * 1.1)), JSON.stringify(rage));

// 4. Wards: foes within 3 tiles of a standing pillar regain wards; far ones do not
const wards = await page.evaluate(() => {
    const g = window.game; window.__sanctum();
    const p = window.__pillars()[0];
    const near = g.enemies.find(e => e.anchor && e.anchor.x === p.x && e.anchor.y === p.y);
    const far = g.enemies.find(e => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) > 3 && !window.__pillars().some(q => Math.max(Math.abs(e.x - q.x), Math.abs(e.y - q.y)) <= 3));
    near.wardCharge = 0; near.wardCooldown = 1;
    if (far) { far.wardCharge = 0; far.wardCooldown = 1; }
    g.currentFloor().onTurn(g);
    const nearAfter = near.wardCharge;
    const farAfter = far ? far.wardCharge : 0;
    // break that pillar: its Wardens stop recharging
    window.__breakPillar(p);
    near.wardCharge = 0; near.wardCooldown = 0;
    if (!window.__pillars().some(q => Math.max(Math.abs(near.x - q.x), Math.abs(near.y - q.y)) <= 3)) g.currentFloor().onTurn(g);
    return { nearAfter, farAfter, hadFar: !!far, afterBreak: near.wardCharge };
});
check('foes near a standing pillar regain their ward', wards.nearAfter === 1, JSON.stringify(wards));
check('foes away from every pillar do not', wards.farAfter === 0, JSON.stringify(wards));
check('a broken pillar stops shielding', wards.afterBreak === 0, JSON.stringify(wards));

// 5. A Warden lured far away walks back
const leash = await page.evaluate(() => {
    const g = window.game; window.__sanctum();
    const w = g.enemies.find(e => e.anchor);
    g.enemies = [w];
    // put the Warden 6 tiles away from its pillar on open floor, hero far away
    const a = w.anchor;
    const cand = [];
    for (let y = 1; y < g.mapHeight - 1; y++) for (let x = 1; x < g.mapWidth - 1; x++) {
        const d = Math.max(Math.abs(x - a.x), Math.abs(y - a.y));
        if (d === 6 && g.map[y][x] === 1) cand.push({ x, y });
    }
    const reach = window.__reach(a.x + 1, a.y, [0, 4, 6, 9, 10, 11]);
    const spot = cand.find(c => reach.has(c.x + ',' + c.y));
    w.x = w.visualX = spot.x; w.y = w.visualY = spot.y; w.aware = true;
    g.player.x = g.player.visualX = g.stairs.x; g.player.y = g.player.visualY = g.stairs.y;
    const d0 = Math.max(Math.abs(w.x - a.x), Math.abs(w.y - a.y));
    for (let i = 0; i < 4; i++) g.runEnemyAction(w);
    return { d0, d1: Math.max(Math.abs(w.x - a.x), Math.abs(w.y - a.y)) };
});
check('a Warden lured 6 tiles away walks back toward its pillar', leash.d1 <= 3 && leash.d1 < leash.d0, JSON.stringify(leash));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
