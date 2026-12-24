// Stage 3 Task 5: slick ice. Usage: node tests/terrainIce.mjs [url]   (default http://localhost:5174/)
import { openGame } from './arenaKit.mjs';
const { page, check, done } = await openGame(process.argv[2]);
const J = JSON.stringify;

const move = (rows, dx, dy, extra = '') => page.evaluate(({ rows, dx, dy, extra }) => {
    const g = window.__map(rows); const p = g.player;
    const ctx = extra ? new Function('g', extra)(g) : null;
    const hp = p.hp, turn = p.turnNo || 0; let falls = 0; const drop = g.dropPartyToNextFloor; g.dropPartyToNextFloor = () => { falls++; return true; };
    window.__rand(0.5, () => g.processAction(p.x + dx, p.y + dy));
    g.dropPartyToNextFloor = drop;
    return { at: window.__at(p), lost: hp - p.hp, turns: (p.turnNo || 0) - turn, falls, items: g.itemsOnGround.length, gold: p.gold, top: g.ui.topModal()?.type || null, trans: !!g.transition, ctx };
}, { rows, dx, dy, extra });

let r = await move(['@IIIII..#'], 1, 0);
check('the hero slides over 5 ice tiles and stops one past, in one turn', J(r.at) === J([6, 0]) && r.turns === 1, r);
r = await move(['@III#'], 1, 0);
check('a slide stops on the ice before a wall', J(r.at) === J([3, 0]), r);
r = await move(['@III..'], 1, 0, 'window.__foe(13, 10, { ai: "none", asleep: false });');
check('a slide stops before a foe', J(r.at) === J([2, 0]), r);
r = await move(['@III..'], 1, 0, 'g.chests.push({ x: 13, y: 10, opened: false });');
check('a slide stops before an unopened chest', J(r.at) === J([2, 0]), r);
r = await move(['@III..'], 1, 0, 'g.chests.push({ x: 13, y: 10, opened: true });');
check('an opened chest does not stop a slide', J(r.at) === J([4, 0]), r);
r = await move(['@III..'], 1, 0, 'g.shrines.push({ x: 12, y: 10, type: "well" });');
check('a slide stops before a shrine', J(r.at) === J([1, 0]), r);
r = await move(['@III..'], 1, 0, 'g.captives.push({ x: 12, y: 10, rescued: false });');
check('a slide stops before a captive', J(r.at) === J([1, 0]), r);
r = await move(['@IIIC'], 1, 0);
check('a slide stops before a crate', J(r.at) === J([3, 0]), r);
r = await move(['@IIIS'], 1, 0);
check('a slide stops before the stairs and never descends', J(r.at) === J([3, 0]) && !r.trans && r.top !== 'route', r);
r = await move(['@II>.'], 1, 0);
check('a slide stops before a ladder', J(r.at) === J([2, 0]), r);
r = await move(['@....', '.I...', '..I..', '...I.', '....@'.replace('@', '.')], 1, 1);
check('diagonal slides work', J(r.at) === J([4, 4]), r);
r = await move(['@..#.', '.I#..', '.#I..'.replace('#', '#'), '.....'], 1, 1);
check('a diagonal slide cannot squeeze through a pinched corner', J(r.at) === J([1, 1]), r);
r = await move(['@III..'], 1, 0, 'for (const x of [11, 12, 13, 14]) g.itemsOnGround.push({ isGold: true, amount: 5, name: "Gold", icon: "x", x, y: 10, popZ: 0, popVz: 0 });');
check('items on the way are collected', r.items === 0, r);
r = await move(['@IIL.'], 1, 0);
const lavaOnce = await page.evaluate(() => { const g = window.__map(['@L.']); const p = g.player, hp = p.hp; window.__rand(0.5, () => g.processAction(p.x + 1, p.y)); return hp - p.hp; });
check('a slide into lava burns once', J(r.at) === J([3, 0]) && r.lost > 0 && r.lost === lavaOnce, { r, lavaOnce });
r = await move(['@IIX.'], 1, 0);
check('a slide off an edge is a fall', r.falls === 1, r);

const others = await page.evaluate(() => {
    const out = {};
    let g = window.__map(['@.IIII..']); let e = window.__foe(11, 10);
    out.push = g.pushActor(e, 1, 0); out.pushedTo = window.__at(e);
    g = window.__map(['@.II', '....']); e = window.__foe(11, 10); g.map[10][14] = 11; g.pushActor(e, 1, 0); out.pushFall = { hp: e.hp, by: e.killedBy };
    g = window.__map(['@.IIII..']); e = window.__foe(11, 10, { isBoss: true }); e.x = 12; g.enterTile(e, { from: { x: 11, y: 10 } }); out.boss = window.__at(e);
    g = window.__map(['@.IIII..']); let c = window.__wolf(11, 10); g.activeLeaderId = c.cid;
    window.__rand(0.5, () => g.processCompanionAction(c, 12, 10)); out.leader = window.__at(c);
    g = window.__map(['@.IIII..', '........']); c = window.__wolf(17, 10); g.player.x = 11; window.__rand(0.5, () => g.processAction(12, 10)); out.heroStopsAtAlly = [window.__at(g.player), window.__at(c)];
    g = window.__map(['@.IIII..']); e = window.__foe(12, 10); g.enterTile(e); out.noFrom = window.__at(e);
    g = window.__map(['@.......IIII..']); c = window.__wolf(17, 10); g.partyMode = 'search'; g.stepRoamerToward(c, { x: 23, y: 10 }); out.roamer = window.__at(c);
    // An enemy that walks onto ice slides too
    g = window.__map(['.IIII@.']); e = window.__foe(10, 10); window.__rand(0.5, () => g.processEnemyAI()); out.enemyWalk = window.__at(e);
    return out;
});
check('a shoved foe slides', others.push === 'moved' && J(others.pushedTo) === J([6, 0]), others);
check('a shoved foe can slide off an edge', others.pushFall.hp <= 0 && others.pushFall.by === 'a fall', others);
check('bosses ignore ice', J(others.boss) === J([2, 0]), others);
check('a companion leader slides like the hero', J(others.leader) === J([6, 0]), others);
check('a scouting companion slides too', J(others.roamer) === J([12, 0]), others);
check('nobody lands on an occupied tile', J(others.heroStopsAtAlly[0]) !== J(others.heroStopsAtAlly[1]), others);
check('standing on ice without a step does not slide', J(others.noFrom) === J([2, 0]), others);
check('an enemy walking onto ice slides', J(others.enemyWalk) === J([4, 0]), others);

const melt = await page.evaluate(() => {
    const g = window.__map(['@III.', '.....']);
    g.addBurningFloor(12, 10, 3, 'test'); const fire = [11, 12, 13].map(x => g.map[10][x]);
    g.textures.setBiome('forges'); g.map[10][13] = 19; g.placeLavaPatch(13, 11); const lava = g.map[10][13];
    return { fire, lava };
});
check('fire melts an ice tile into shallow water', J(melt.fire) === J([19, 21, 19]), melt);
check('lava placed beside ice melts it', melt.lava === 21 || melt.lava === 7, melt);

// Tap-to-walk plans with real slides: over ice, to a tile that must be reached by sliding
const walk = await page.evaluate(async () => {
    const g = window.__map(['@.III....', '#########'.replace('#', '#')]);
    g.ui.closeAllModals();
    const path = g.planWalk(g.player, { x: 18, y: 10 }); g.player.path = path;
    await new Promise(r => { const t0 = Date.now(); const i = setInterval(() => { if ((g.player.x === 18 && !g.player.path.length) || Date.now() - t0 > 4000) { clearInterval(i); r(); } }, 50); });
    const overshoot = window.__at(g.player);
    // A goal nobody can stop on: walk ends at the nearest stop, and does not bounce forever
    const g2 = window.__map(['@.IIIII..']); g2.player.path = g2.planWalk(g2.player, { x: 14, y: 10 });
    const t = g2.player.turnNo || 0; await new Promise(r => setTimeout(r, 2500));
    return { overshoot, at2: window.__at(g2.player), turns2: (g2.player.turnNo || 0) - t, left: g2.player.path.length };
});
check('tap-to-walk crosses ice and arrives', J(walk.overshoot) === J([8, 0]), walk);
check('a tap on a tile you cannot stop on ends without bouncing', walk.left === 0 && walk.turns2 <= 3, walk);

// Reachability with real slide moves on generated floors, in four batches
const t0 = Date.now(); let floors = 0, withIce = 0, bad = [];
const kits = await Promise.all([0, 1, 2, 3].map(() => openGame(process.argv[2])));
const sweep = page => page.evaluate(() => {
        const g = window.game; const out = { bad: [], ice: 0, n: 0 };
        for (let i = 0; i < 50; i++) {
            const level = [6, 7, 9, 10, 6][i % 5]; window.__floorIn('frostbound', level);
            out.n++; const ice = g.map.flat().filter(t => t === 19).length; if (ice) out.ice++;
            const near = g.map.some((row, y) => row.some((t, x) => t === 19 && [g.player, g.stairs].some(p => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= 1)));
            const key = `${g.stairs.x},${g.stairs.y}`; const stops = g.slideReachable(g.player);
            const ok = stops.has(key) || g.floorType === 'sanctum';
            const trapped = ice ? [...stops].filter(k => { if (k === key) return false; const [x, y] = k.split(',').map(Number); return g.map[y][x] === 19 || Math.random() < 0.02 ? !g.slideReachable({ x, y }).has(key) : false; }) : [];
            const walkable = g.reachableTileSet(g.player.x, g.player.y).has(key);
            if (walkable && (!ok || trapped.length || near)) out.bad.push({ level, type: g.floorType, ok, trapped: trapped.length, near });
        }
        return out;
    });
for (const res of await Promise.all(kits.map(k => sweep(k.page)))) {
    floors += res.n; withIce += res.ice; bad.push(...res.bad);
}
check(`${floors} Frostbound floors: stairs reachable by real slides from the start and from every stop`, bad.length === 0, bad.slice(0, 5));
check('most standard Frostbound floors have ice', withIce > floors * 0.4, String(withIce));
console.log(`  ${floors} floors, ${withIce} with ice, ${Date.now() - t0} ms`);

// If the floor changes under the ice (a smashed crate), a party with no way out is freed
const thaw = await page.evaluate(() => {
    // The only way on is a stop beside the crate; without it every slide returns to the pocket
    const g = window.__map(['#####S', '#@III.'.replace('.', '#'), '######']);
    const before = g.slideReachable(g.player).has('15,10');
    window.__rand(0.5, () => g.processAction(g.player.x + 1, g.player.y));
    return { before, ice: g.map.flat().filter(t => t === 19).length, at: window.__at(g.player) };
});
check('a sealed map (no way out even without ice) is left alone', thaw.ice === 3, thaw);
const thaw2 = await page.evaluate(() => {
    // Row 1 is all ice between two pockets; the exit sits half way along: nobody can stop there
    const g = window.__map(['####S####', '#@.III.##'.replace('III', 'IIII').slice(0, 9), '#########']);
    g.map[11] = g.map[11].slice(); const before = g.slideReachable(g.player).size;
    const cut = g.map[10][14] === 3 && g.map[11][14] === 19;
    // exit above ice: diagonals off by pinched corners; walk the slide once
    window.__rand(0.5, () => g.processAction(12, 11)); window.__rand(0.5, () => g.processAction(g.player.x + 1, 11));
    return { cut, before, freed: g.slideReachable(g.player).has('14,10') };
});
check('ice that locks the party away from the stairs thaws', thaw2.cut && thaw2.freed, thaw2);

await Promise.all(kits.map(k => k.browser.close()));
await done();
