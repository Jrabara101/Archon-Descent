// Stage 1 Task 4: Sundered Span — islands over a chasm, cracked bridges, push-off-edge.
// Usage: node tests/floorSpan.mjs [url]   (default http://localhost:5174/)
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
    window.__spanFloor = (level = 7) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'span'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
    };
    // A hand-built strip: floor row y=10 from x=4..12, chasm everywhere else in 2..14 x 8..12.
    window.__strip = () => {
        window.__spanFloor();
        g.enemies = []; g.allies = []; g.itemsOnGround = []; g.destructibles = []; g.chests = []; g.shrines = [];
        for (let y = 0; y < g.mapHeight; y++) for (let x = 0; x < g.mapWidth; x++) { g.map[y][x] = (x >= 2 && x <= 14 && y >= 8 && y <= 12) ? 11 : 0; g.fog[y][x] = 2; }
        for (let x = 4; x <= 12; x++) g.map[10][x] = 1;
        g.floorState = { cracks: {} };
        g.player.x = g.player.visualX = 4; g.player.y = g.player.visualY = 10;
        g.player.hp = g.player.maxHp = 100000;
        g.updateFOV = () => {};
    };
    window.__foe = (x, y, extra = {}) => {
        const e = { x, y, visualX: x, visualY: y, name: 'Goblin', hp: 5, maxHp: 5, atk: 1, def: 0, xpReward: 7,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: false, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 5, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0, ...extra };
        g.enemies.push(e); return e;
    };
});

// 1. Generation, 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    for (let i = 0; i < 50; i++) {
        window.__spanFloor(i % 2 ? 7 : 2);
        const issue = [];
        if (g.floorType !== 'span') issue.push('type ' + g.floorType);
        const walls = [0, 4, 6, 9, 10, 11];
        const all = window.__reach(g.player.x, g.player.y, walls);
        if (!all.has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs unreachable');
        const noCracks = window.__reach(g.player.x, g.player.y, [...walls, 16]);
        if (!noCracks.has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs need a cracked bridge');
        let chasm = 0, floor = 0, cracked = 0;
        for (const row of g.map) for (const t of row) { if (t === 11) chasm++; else if (t === 1) floor++; else if (t === 16) cracked++; }
        if (chasm < 1200) issue.push('chasm ' + chasm);
        if (floor < 5 * 25) issue.push('floor ' + floor);
        if (cracked < 1) issue.push('no cracked tiles');
        const vault = g.chests.find(c => !noCracks.has(c.x + ',' + c.y) && all.has(c.x + ',' + c.y));
        if (!vault) issue.push('no vault chest behind a cracked bridge');
        if (Object.keys(g.floorState.cracks || {}).length !== cracked) issue.push('cracks state mismatch');
        if (Object.values(g.floorState.cracks || {}).some(v => v !== 2)) issue.push('cracks not 2');
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 Span floors: stairs reachable without cracked bridges, vault behind one', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. Cracked tile breaks after the second crossing, never under the actor
const crack = await page.evaluate(() => {
    const g = window.game; window.__strip();
    g.map[10][8] = 16; g.floorState.cracks = { '8,10': 2 };
    const step = (x) => { g.player.x = g.player.visualX = x; g.enterTile(g.player); g.postTurnSystems(); };
    step(8); const afterFirstOn = g.map[10][8];
    step(9); const afterFirstOff = g.map[10][8];
    step(8); const secondOn = g.map[10][8];
    step(9); const secondOff = g.map[10][8];
    return { afterFirstOn, afterFirstOff, secondOn, secondOff, left: g.floorState.cracks['8,10'] };
});
check('cracked tile survives the first crossing', crack.afterFirstOn === 16 && crack.afterFirstOff === 16, JSON.stringify(crack));
check('cracked tile does not drop the actor standing on it', crack.secondOn === 16, JSON.stringify(crack));
check('cracked tile becomes chasm after the second crossing', crack.secondOff === 11, JSON.stringify(crack));

// 3. Pushing an enemy into the chasm
const push = await page.evaluate(() => {
    const g = window.game; window.__strip();
    const e = window.__foe(12, 10, { hp: 500, maxHp: 500 });
    const xp0 = g.player.xp, items0 = g.itemsOnGround.length;
    const res = g.pushActor(e, 0, 1, 'a test shove');
    g.checkEnemyDeaths();
    const res2 = g.pushActor(e, 0, 1, 'again');
    g.checkEnemyDeaths();
    const boss = window.__foe(11, 10, { isBoss: true, hp: 500 });
    const bres = g.pushActor(boss, 0, 1, 'boss');
    const freeE = window.__foe(6, 10, { hp: 500 });
    const fres = g.pushActor(freeE, 1, 0, 'slide');
    return { res, res2, hp: e.hp, dying: e.dying, killedBy: e.killedBy, gainedXp: g.player.xp !== xp0 || g.player.lvl > 1, items: g.itemsOnGround.length - items0, bres, bossX: boss.y, fres, fx: freeE.x };
});
check('an enemy pushed into the chasm falls', push.res === 'fell' && push.dying && push.killedBy === 'a fall', JSON.stringify(push));
check('a fallen enemy gives XP and drops nothing', push.gainedXp && push.items === 0, JSON.stringify(push));
check('a dying enemy is not pushed again', push.res2 === 'blocked', JSON.stringify(push));
check('bosses are never pushed', push.bres === 'blocked' && push.bossX === 10, JSON.stringify(push));
check('a push onto open floor moves one tile', push.fres === 'moved' && push.fx === 7, JSON.stringify(push));

// 4. Gale enchant knocks a foe off the edge
const gale = await page.evaluate(() => {
    const g = window.game; window.__strip();
    g.map[9][6] = 1; // player stands north of the foe
    g.player.x = 6; g.player.y = 9;
    const e = window.__foe(6, 10, { hp: 500, maxHp: 500 });
    g.triggerEnchantHit(e, 'gale', { attackerPos: { x: 6, y: 9 } });
    g.checkEnemyDeaths();
    return { dying: e.dying, killedBy: e.killedBy, y: e.y };
});
check('a gale hit knocks a foe off the bridge', gale.dying && gale.killedBy === 'a fall', JSON.stringify(gale));

// 5. Barrel blast pushes a foe into the chasm (Span only)
const blast = await page.evaluate(() => {
    const g = window.game; window.__strip();
    g.map[10][7] = 4; g.destructibles.push({ x: 7, y: 10, type: 'barrel' });
    g.map[9][8] = 1;
    const e = window.__foe(8, 9, { hp: 500, maxHp: 500 }); // diagonal: pushed to (9,8), which is chasm
    g.explodeBarrel(7, 10); g.checkEnemyDeaths();
    return { dying: e.dying, killedBy: e.killedBy, x: e.x, y: e.y };
});
check('a barrel blast knocks a foe into the chasm', blast.dying && blast.killedBy === 'a fall', JSON.stringify(blast));

// 6. A companion pushed off is downed beside the leader, never lost
const comp = await page.evaluate(() => {
    const g = window.game; window.__strip();
    const c = g.makeCompanion('wolf', 5); c.x = c.visualX = 10; c.y = c.visualY = 10; g.allies.push(c);
    const res = g.pushActor(c, 0, 1, 'a shove');
    const cheb = Math.max(Math.abs(c.x - g.player.x), Math.abs(c.y - g.player.y));
    return { res, down: c.down, inAllies: g.allies.includes(c), cheb, tile: g.map[c.y][c.x] };
});
check('a companion pushed off is downed beside the leader', comp.res === 'fell' && comp.down && comp.inAllies && comp.cheb === 1 && comp.tile !== 11, JSON.stringify(comp));

// 7. Falling on Span costs 20% max HP; on a standard floor nothing
const fall = await page.evaluate(async () => {
    const g = window.game; window.__strip();
    g.player.maxHp = 1000; g.player.hp = 1000;
    g.map[11][4] = 11;
    g.processAction(4, 11);
    const hpAfter = g.player.hp;
    await new Promise(r => { const t0 = performance.now(); const w = () => (g.level === 8 || performance.now() - t0 > 6000) ? r() : setTimeout(w, 50); w(); });
    const lvl = g.level;
    // standard floor
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; g.level = 3; g.pendingFloorType = null;
    g.floorType = null; g.player.maxHp = 1000; g.player.hp = 1000;
    g.map[g.player.y][g.player.x + 1] = 11;
    g.processAction(g.player.x + 1, g.player.y);
    return { hpAfter, lvl, stdHp: g.player.hp };
});
check('falling on Span costs 20% max HP and descends', fall.hpAfter === 800 && fall.lvl === 8, JSON.stringify(fall));
check('falling elsewhere costs nothing', fall.stdHp === 1000, JSON.stringify(fall));

// 8. Chip
const chip = await page.evaluate(() => {
    const g = window.game; window.__spanFloor();
    const n = Object.keys(g.floorState.cracks).length;
    return { text: g.currentFloor().hud(g), n };
});
check('chip counts standing cracked bridges', chip.text === `Cracked bridges: ${chip.n}`, JSON.stringify(chip));

// 9. Melee foes avoid edge tiles when not next to their target
const edge = await page.evaluate(() => {
    const g = window.game; window.__strip();
    g.map[9][6] = 1; g.map[9][7] = 1; g.map[9][8] = 1; // a 2-wide stretch: row 9 is next to chasm on its north, row 10 on its south
    const e = window.__foe(12, 10);
    const cost = g.hazardPathCost(e);
    return { edge: cost(5, 10), farFromTarget: cost(10, 10) };
});
check('melee foes pay extra for edge tiles away from their target', edge.farFromTarget > 0, JSON.stringify(edge));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
