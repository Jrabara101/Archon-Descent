// Stage 1 Task 7: Rift Isles — sealed rooms joined by paired rift pads.
// Usage: node tests/floorRift.mjs [url]   (default http://localhost:5174/)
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
    window.__rift = (level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'rift'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    // Flood fill over walkable tiles, jumping through pads to their destinations.
    window.__reachPads = (sx, sy) => {
        const pads = g.floorState.pads;
        const seen = new Set([sx + ',' + sy]); const q = [[sx, sy]];
        while (q.length) {
            const [x, y] = q.pop();
            const next = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
            const pad = pads[x + ',' + y];
            if (pad) next.push(pad.to.split(',').map(Number));
            for (const [nx, ny] of next) {
                const k = nx + ',' + ny;
                if (seen.has(k) || !g.map[ny] || g.map[ny][nx] === undefined) continue;
                if ([0, 4, 6, 9, 10, 11].includes(g.map[ny][nx])) continue;
                seen.add(k); q.push([nx, ny]);
            }
        }
        return seen;
    };
    window.__plain = (sx, sy) => { // no pads
        const seen = new Set([sx + ',' + sy]); const q = [[sx, sy]];
        while (q.length) {
            const [x, y] = q.pop();
            for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
                const k = nx + ',' + ny;
                if (seen.has(k) || !g.map[ny] || g.map[ny][nx] === undefined) continue;
                if ([0, 4, 6, 9, 10, 11].includes(g.map[ny][nx])) continue;
                seen.add(k); q.push([nx, ny]);
            }
        }
        return seen;
    };
});

// 1. Generation, 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    for (let i = 0; i < 50; i++) {
        window.__rift(i % 2 ? 6 : 7);
        const issue = [];
        const s = g.floorState;
        if (g.floorType !== 'rift') issue.push('type ' + g.floorType);
        const mainRooms = s.rooms.filter(r => !r.isle).length;
        if (mainRooms < 6 || mainRooms > 9 || s.rooms.filter(r => r.isle).length !== 1) issue.push('rooms ' + mainRooms);
        const all = window.__reachPads(g.player.x, g.player.y);
        if (!all.has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs unreachable');
        for (const r of s.rooms) if (!all.has(r.cx + ',' + r.cy) && g.map[r.cy][r.cx] !== 4) issue.push('room unreachable');
        if (window.__plain(g.player.x, g.player.y).has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs reachable without pads (corridors?)');
        for (const [k, p] of Object.entries(s.pads)) {
            const [x, y] = k.split(',').map(Number);
            if (g.map[y][x] !== 17) issue.push('pad tile ' + k);
            if (!p.oneWay && !s.pads[p.to]) issue.push('unpaired ' + k);
        }
        const shapes = {};
        for (const p of Object.values(s.pads)) { (shapes[p.pair] = shapes[p.pair] || new Set()).add(p.shape); }
        if (Object.values(shapes).some(set => set.size !== 1)) issue.push('pair with two shapes');
        const pairShape = Object.entries(shapes).map(([pair, set]) => [...set][0]);
        if (new Set(pairShape).size !== pairShape.length) issue.push('shapes repeat across pairs');
        if (s.unstable === undefined || !Object.values(s.pads).some(p => p.pair === s.unstable)) issue.push('no unstable pair');
        if (!Object.values(s.pads).some(p => p.oneWay)) issue.push('no one-way pad');
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 rift floors: every room and the stairs reachable only through pads', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. Stepping on a pad lands on its pair; a blocked destination does not stack actors
const tp = await page.evaluate(() => {
    const g = window.game; window.__rift();
    g.enemies = [];
    const [k, pad] = Object.entries(g.floorState.pads).find(([k, p]) => !p.oneWay && p.pair !== g.floorState.unstable);
    const [x, y] = k.split(',').map(Number);
    g.player.x = x; g.player.y = y; g.enterTile(g.player);
    const landed = g.player.x + ',' + g.player.y;
    const found = g.floorState.found.includes(pad.pair);
    // walk back off and on the arrival pad: it sends you back
    const back = g.floorState.pads[landed];
    g.player.x = x; g.player.y = y; // stand on the original pad, block the far side with a foe
    const [tx, ty] = pad.to.split(',').map(Number);
    const foe = { x: tx, y: ty, visualX: tx, visualY: ty, name: 'Blocker', hp: 50, maxHp: 50, atk: 1, def: 0, xpReward: 1, icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], affixes: [], dying: false };
    g.enemies.push(foe);
    g.enterTile(g.player);
    return { landed, to: pad.to, found, backTo: back && back.to, here: k, stayed: g.player.x === x && g.player.y === y };
});
check('a pad sends you to its pair', tp.landed === tp.to && tp.found, JSON.stringify(tp));
check('the pair leads back', tp.backTo === tp.here, JSON.stringify(tp));
check('a blocked destination keeps you in place', tp.stayed, JSON.stringify(tp));

// 3. An enemy follows the hero through a pad within 4 turns
const chase = await page.evaluate(() => {
    const g = window.game; window.__rift();
    g.enemies = [];
    const s = g.floorState;
    const [k, pad] = Object.entries(s.pads).find(([k, p]) => !p.oneWay && p.pair !== s.unstable);
    const [px, py] = k.split(',').map(Number);
    const [tx, ty] = pad.to.split(',').map(Number);
    const roomA = g.currentFloor().roomAt(g, px, py), roomB = g.currentFloor().roomAt(g, tx, ty);
    // hero two tiles from the arrival pad in room B, foe two tiles from the departure pad in room A
    const spotIn = (r, near) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const d = Math.max(Math.abs(x - near[0]), Math.abs(y - near[1])); if (d === 2 && g.map[y][x] === 1) return [x, y]; } return null; };
    const hp = spotIn(s.rooms[roomB], [tx, ty]), ep = spotIn(s.rooms[roomA], [px, py]);
    g.player.x = g.player.visualX = hp[0]; g.player.y = g.player.visualY = hp[1];
    const foe = { x: ep[0], y: ep[1], visualX: ep[0], visualY: ep[1], name: 'Chaser', hp: 50, maxHp: 50, atk: 1, def: 0, xpReward: 1, icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], affixes: [], aware: true, dying: false, hitFlash: 0, knockX: 0, knockY: 0 };
    g.enemies.push(foe);
    for (let i = 0; i < 4 && g.currentFloor().roomAt(g, foe.x, foe.y) !== roomB; i++) g.runEnemyAction(foe);
    return { roomA, roomB, foeRoom: g.currentFloor().roomAt(g, foe.x, foe.y) };
});
check('a foe follows the hero through a pad within 4 turns', chase.foeRoom === chase.roomB && chase.roomA !== chase.roomB, JSON.stringify(chase));

// 4. The unstable pair warns at turn 10 and shifts at turn 12
const shift = await page.evaluate(() => {
    const g = window.game; window.__rift();
    g.enemies = [];
    const s = g.floorState;
    const ends = () => Object.entries(s.pads).filter(([, p]) => p.pair === s.unstable).map(([k]) => k).sort().join('|');
    const before = ends();
    const chips = [];
    for (let t = 1; t <= 12; t++) { g.currentFloor().onTurn(g); chips.push(g.currentFloor().hud(g)); }
    const after = ends();
    const stillPaired = Object.entries(s.pads).filter(([, p]) => p.pair === s.unstable).every(([k, p]) => s.pads[p.to] && s.pads[p.to].to === k);
    const tilesOk = Object.keys(s.pads).every(k => { const [x, y] = k.split(',').map(Number); return g.map[y][x] === 17; });
    const all = window.__reachPads(g.player.x, g.player.y);
    return { before, after, chips, stillPaired, tilesOk, stairs: all.has(g.stairs.x + ',' + g.stairs.y) };
});
check('the unstable pair moves at turn 12', shift.before !== shift.after && shift.stillPaired && shift.tilesOk, JSON.stringify(shift));
check('the chip warns from turn 10', shift.chips[9] === 'Rift shifts in 2' && shift.chips[10] === 'Rift shifts in 1' && /^Links found/.test(shift.chips[8]), JSON.stringify(shift.chips));
check('the stairs stay reachable after a shift', shift.stairs, JSON.stringify(shift));

// 5. One-way pad has no return pad on the isle side
const oneWay = await page.evaluate(() => {
    const g = window.game; window.__rift();
    const s = g.floorState;
    const [k, p] = Object.entries(s.pads).find(([, p]) => p.oneWay && p.toIsle);
    return { dest: p.to, destIsPad: !!s.pads[p.to], relic: (g.itemsOnGround || []).some(i => i.isRelic || i.relicId) || g.shrines.length >= 0, hasReturn: Object.values(s.pads).some(q => q.oneWay && !q.toIsle) };
});
check('the one-way pad lands on plain floor (no way back the same way)', oneWay.destIsPad === false, JSON.stringify(oneWay));
check('the isle has its own one-way pad home', oneWay.hasReturn, JSON.stringify(oneWay));

// 6. A companion rejoins the hero after the hero steps through a pad
const comp = await page.evaluate(() => {
    const g = window.game; window.__rift();
    g.enemies = [];
    const s = g.floorState, F = g.currentFloor();
    const w = g.allies.find(a => a.type === 'companion');
    const [k, pad] = Object.entries(s.pads).find(([, p]) => !p.oneWay && p.pair !== s.unstable);
    const [x, y] = k.split(',').map(Number);
    w.x = w.visualX = g.player.x; w.y = w.visualY = g.player.y;
    // place the wolf next to the departure pad, the hero on it
    const near = [[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy]) => [x+dx, y+dy]).find(([a,b]) => g.map[b][a] === 1);
    w.x = w.visualX = near[0]; w.y = w.visualY = near[1];
    g.player.x = x; g.player.y = y; g.enterTile(g.player);
    const heroRoom = F.roomAt(g, g.player.x, g.player.y);
    for (let i = 0; i < 6 && F.roomAt(g, w.x, w.y) !== heroRoom; i++) g.postTurnSystems();
    return { heroRoom, wolfRoom: F.roomAt(g, w.x, w.y), has: !!w };
});
check('a companion rejoins the hero after a pad jump', comp.has && comp.wolfRoom === comp.heroRoom, JSON.stringify(comp));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
