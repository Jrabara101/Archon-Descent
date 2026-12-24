// Stage 3 Task 7: tall grass, shallow water, oil, rubble and arrow plates.
// Usage: node tests/terrainGeneral.mjs [url]   (default http://localhost:5174/)
import { openGame } from './arenaKit.mjs';
const { page, check, done } = await openGame(process.argv[2]);
const J = JSON.stringify;

// ---- tall grass
let r = await page.evaluate(() => {
    const out = {};
    let g = window.__map(['@GG........']); g.player.x = 11; let far = window.__foe(14, 10, { aware: false }), near = window.__foe(13, 10, { aware: false });
    out.hidden = [g.actorHidden(g.player, far), g.actorHidden(g.player, near)];
    g.enemies = [far]; g.updateEnemyAwareness(far); out.farNotices = far.aware;
    far.x = 13; g.updateEnemyAwareness(far); out.nearNotices = far.aware;
    // Control: the same distance on bare floor
    g = window.__map(['@..........']); far = window.__foe(13, 10, { aware: false }); g.updateEnemyAwareness(far); out.bareNotices = far.aware;
    // A foe already after you loses you, and comes looking where you were
    g = window.__map(['@GG........']); g.player.x = 11; far = window.__foe(16, 10); window.__rand(0.5, () => g.processEnemyAI()); out.lost = { aware: far.aware, search: far.search && [far.search.x, far.search.y] };
    // Attacking gives you away for 2 turns
    g = window.__map(['@GG........']); g.player.x = 11; near = window.__foe(12, 10); far = window.__foe(17, 10, { aware: false }); g.getCritChance = () => 0;
    g.combatRound(0, false); delete g.getCritChance; const seen = []; for (let i = 0; i < 3; i++) { seen.push(g.actorHidden(g.player, far)); g.tickTerrain(); } out.reveal = seen;
    // A guardian is never fooled
    g = window.__map(['@GG........']); g.player.x = 11; far = window.__foe(17, 10, { isBoss: true }); window.__rand(0.5, () => g.processEnemyAI()); out.boss = far.aware;
    // Foes in grass
    g = window.__map(['@....G.....'], { cls: 'ranger' }); let e = window.__foe(14, 10, { aware: false }); g.map[10][14] = 20; out.foe = { hidden: g.foeVisible(e), shoot: g.canShootEnemy(e) };
    let drawn = 0; const o = g.updateEntityAnim; g.player.x = 10; const mark = () => { let hit = false; const f = g.ctx.arc, d = g.ctx.drawImage; g.ctx.arc = function (...a) { return f.apply(this, a); }; Object.defineProperty(e, 'visualX', { configurable: true, get() { hit = true; return 14; } }); g.render(0); delete g.ctx.arc; Object.defineProperty(e, 'visualX', { configurable: true, writable: true, value: 14 }); return hit; };
    out.foe.drawn = mark(); g.player.x = 12; out.foe.near = [g.foeVisible(e), g.canShootEnemy(e), mark()]; g.player.x = 10; e.aware = true; out.foe.awake = [g.foeVisible(e), g.canShootEnemy(e)];
    g = window.__map(['@GG.']); g.igniteTile(11, 10, 'test'); out.burn = g.map[10][11];
    // A visible companion is hunted instead of a hidden hero
    g = window.__map(['@GG........', '...........']); g.player.x = 11; const c = window.__wolf(11, 11); e = window.__foe(16, 10); out.target = g.pickEnemyTarget(e) === c;
    return out;
});
check('grass hides the hero from beyond 2 tiles only', J(r.hidden) === '[true,false]', r.hidden);
check('an unaware foe at 3 tiles cannot notice a hero in grass, at 2 it can', !r.farNotices && r.nearNotices && r.bareNotices, r);
check('a chasing foe loses a hidden hero and searches the spot', r.lost.aware === false && J(r.lost.search) === '[11,10]', r.lost);
check('attacking reveals you for 2 turns', J(r.reveal) === '[false,false,true]', r.reveal);
check('guardians are never fooled by grass', r.boss === true, r);
check('an unaware foe in grass is neither drawn nor targetable from afar', !r.foe.hidden && !r.foe.shoot && !r.foe.drawn, r.foe);
check('it shows within 2 tiles, or once it is awake', r.foe.near.every(Boolean) && r.foe.awake.every(Boolean), r.foe);
check('grass burns', r.burn === 1, r);
check('a foe hunts a companion in the open over a hero in grass', r.target, r);

// ---- shallow water
r = await page.evaluate(() => {
    const out = {}; const burning = a => (a.statuses || []).some(s => s.type === 'burn');
    let g = window.__map(['@~~...']); g.applyStatus(g.player, 'burn', 5); window.__rand(0.9, () => g.processAction(11, 10)); out.hero = burning(g.player);
    g = window.__map(['@.~~..']); const e = window.__foe(12, 10); g.applyStatus(e, 'burn', 5); g.enterTile(e); const c = window.__wolf(13, 10); g.applyStatus(c, 'burn', 5); g.enterTile(c); out.foe = burning(e); out.comp = burning(c);
    g = window.__map(['@W~~W.']); g.igniteTile(11, 10, 'test'); for (let i = 0; i < 4; i++) g.tickFieldEffects(); out.tiles = g.map[10].slice(11, 15); 
    g = window.__map(['@.~~..']); g.igniteTile(12, 10, 'test'); g.igniteTile(12, 10, 'test'); out.steam = g.smokeClouds.map(s => [s.x, s.y, s.turns]); out.fires = g.zones.length;
    g = window.__map(['@.~~..']); g.addBurningFloor(12, 10, 5, 'test'); out.floorFire = g.zones.length;
    return out;
});
check('shallow water puts out the hero, a companion and a foe', !r.hero && !r.comp && !r.foe, r);
check('fire stops at water and leaves one 2-turn cloud of steam', J(r.tiles) === '[1,21,21,8]' && J(r.steam) === '[[12,10,2]]' && r.fires === 0 && r.floorFire === 0, r);

// ---- oil
r = await page.evaluate(() => {
    const out = {};
    let g = window.__map(['@OOOOO.O']); g.player.x = 11; const e = window.__foe(12, 10), c = window.__wolf(13, 10), off = window.__foe(16, 10); const boss = window.__foe(14, 10, { isBoss: true });
    const hp = [g.player.hp, c.hp]; g.igniteTile(15, 10, 'test');
    out.tiles = g.map[10].slice(11, 18); out.hero = hp[0] - g.player.hp; out.comp = hp[1] - c.hp; out.foe = 500 - e.hp; out.off = 500 - off.hp; out.boss = 500 - boss.hp; out.want = g.terrainHazardDamage(6);
    out.burn = [g.player, c, e].every(a => a.statuses.some(s => s.type === 'burn'));
    const h2 = e.hp; const again = g.igniteTile(12, 10, 'test'); out.twice = [again, h2 - e.hp]; out.zones = g.zones.filter(z => z.wildfire).length;
    // A barrel beside it and a burning foe on it both light it
    g = window.__map(['@...COOO']); g.destructibles[0].type = 'barrel'; g.breakDestructibleAt(14, 10); out.barrel = g.map[10].slice(15, 18);
    g = window.__map(['@...OOO.']); const f = window.__foe(14, 10); g.applyStatus(f, 'burn', 3); g.tickFieldEffects(); out.burningFoe = g.map[10].slice(14, 17);
    return out;
});
check('any fire lights the whole connected slick at once', J(r.tiles) === '[1,1,1,1,1,1,22]' && r.zones === 5, r);
check('everyone on the slick is burned for hazardDamage(6); off it, and guardians, are not', r.foe === r.want && r.hero > 0 && r.comp > 0 && r.burn && r.off === 0 && r.boss === 0, r);
check('oil never burns twice', r.twice[0] === false && r.twice[1] === 0, r);
check('a barrel blast and a burning foe light oil', J(r.barrel) === '[1,1,1]' && J(r.burningFoe) === '[1,1,1]', r);

// ---- rubble
r = await page.evaluate(() => {
    const out = {}; const turnsFor = rows => { const g = window.__map(rows); let n = 0; const o = g.processEnemyAI; g.processEnemyAI = function (...a) { n++; return o.apply(this, a); }; window.__rand(0.9, () => g.processAction(11, 10)); delete g.processEnemyAI; return n; };
    out.rubble = turnsFor(['@R...']); out.plain = turnsFor(['@....']);
    let g = window.__map(['@....R..']); const e = window.__foe(15, 10); g.enterTile(e, { from: { x: 16, y: 10 } }); out.debt = e.diagDebt || 0;
    g = window.__map(['@R...']); const c = window.__wolf(12, 10); g.activeLeaderId = c.cid; let n = 0; const o = g.processEnemyAI; g.processEnemyAI = function (...a) { n++; return o.apply(this, a); }; g.map[10][13] = 23; window.__rand(0.9, () => g.processCompanionAction(c, 13, 10)); delete g.processEnemyAI; out.leader = n;
    g = window.__map(['@..RCR.']); g.destructibles[0].type = 'barrel'; g.breakDestructibleAt(14, 10); out.blast = [g.map[10][13], g.map[10][15]];
    return out;
});
check('a step onto rubble costs the hero and a leading companion an extra turn', r.rubble === 2 && r.plain === 1 && r.leader === 2, r);
check('a foe on rubble loses its next action', r.debt >= 10, r);
check('blasts clear rubble', J(r.blast) === '[1,1]', r);

// ---- arrow plates
r = await page.evaluate(() => {
    const out = {}; const plate = () => { const g = window.__map(['#.......P..', '...........'], { oy: 10 }); g.terrainPlates = { '18,10': { lx: 10, ly: 10, dx: 1, dy: 0, cd: 0, seen: false } }; g.player.x = 17; g.player.y = 11; return g; };
    let g = plate(); let e = window.__foe(18, 10), hp = e.hp; g.enterTile(e); out.foe = hp - e.hp; out.want = g.terrainHazardDamage(10); hp = e.hp; const wait = [];
    for (let i = 0; i < 5; i++) { g.enterTile(e); wait.push(hp - e.hp); g.tickTerrain(); } out.wait = wait; g.enterTile(e); out.again = hp - e.hp;
    // The first in the way takes it, not whoever stepped
    g = plate(); e = window.__foe(14, 10); g.player.x = 18; g.player.y = 10; let php = g.player.hp; g.enterTile(g.player); out.way = { foe: 500 - e.hp, hero: php - g.player.hp };
    g = plate(); g.player.x = 18; g.player.y = 10; php = g.player.hp; g.enterTile(g.player); out.hero = php - g.player.hp;
    g = plate(); let c = window.__wolf(18, 10); let chp = c.hp; g.enterTile(c); out.comp = chp - c.hp;
    // Seen within 2 tiles, and remembered
    g = plate(); g.player.x = 11; g.player.y = 11; g.notePlates(); out.farSeen = g.terrainPlates['18,10'].seen; g.player.x = 16; g.notePlates(); g.player.x = 11; g.notePlates(); out.seen = g.terrainPlates['18,10'].seen;
    e = window.__foe(12, 10); out.cost = [g.hazardPathCost(e)(18, 10), g.hazardPathCost({ ...e, aware: false })(18, 10)];
    // Reload
    g.terrainPlates['18,10'].cd = 3; g.saveAutosave(); g.terrainPlates = {}; g.resumeRun(); g.ui.closeAllModals(); out.saved = g.terrainPlates['18,10'];
    return out;
});
check('a plate shoots whoever steps on it for hazardDamage(10)', r.foe === r.want && r.hero > 0 && r.comp > 0, r);
check('it needs 5 turns to reset, then fires again', r.wait.every(v => v === 0) && r.again === r.want, r);
check('the bolt hits the first actor in the way', r.way.foe > 0 && r.way.hero === 0, r.way);
check('a plate shows within 2 tiles and stays known', !r.farSeen && r.seen, r);
check('awake foes avoid plates, unaware ones do not', r.cost[0] > 0 && r.cost[1] === 0, r.cost);
check('a plate cooldown survives a reload', r.saved && r.saved.cd === 3 && r.saved.seen === true, r.saved);

// ---- placement
r = await page.evaluate(() => {
    const out = { on: { n: 0, with: 0, kinds: {}, bad: [] }, off: { n: 0, codes: 0 }, special: 0 };
    for (let i = 0; i < 40; i++) {
        const g = window.__floorIn(['forges', 'drowned', 'void'][i % 3], [6, 11, 26][i % 3]); if (g.floorType || g.isGauntlet) { continue; }
        const o = out.on; o.n++; const seen = new Set(); g.map.forEach(row => row.forEach(t => { if ([20, 21, 22, 23, 24].includes(t)) seen.add(t); })); if (seen.size) o.with++; seen.forEach(t => { o.kinds[t] = (o.kinds[t] || 0) + 1; });
        if (!g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`)) o.bad.push('stairs');
        for (const p of [g.player, g.stairs]) for (let y = p.y - 1; y <= p.y + 1; y++) for (let x = p.x - 1; x <= p.x + 1; x++) if (g.map[y] && g.map[y][x] >= 19) o.bad.push('near');
        const plates = Object.keys(g.terrainPlates); g.map.forEach((row, y) => row.forEach((t, x) => { if ((t === 24) !== plates.includes(`${x},${y}`)) o.bad.push('plate state'); }));
        for (const [k, p] of Object.entries(g.terrainPlates)) { const [x, y] = k.split(',').map(Number); let cx = p.lx, cy = p.ly, ok = g.map[cy][cx] === 0; do { cx += p.dx; cy += p.dy; if (g.blocksLine(cx, cy)) ok = false; } while (ok && (cx !== x || cy !== y)); if (!ok) o.bad.push('launcher'); }
    }
    const g = window.game; g.meta.devNewBiomes = false; g.startGame('warrior'); g.ui.closeAllModals();
    for (let i = 0; i < 100; i++) { g.transition = null; g.level = 1 + (i % 30); g.generateLevel(); g.ui.closeAllModals(); out.off.n++; g.map.forEach(row => row.forEach(t => { if (t >= 19) out.off.codes++; })); if (Object.keys(g.terrainPlates).length || g.destructibles.some(d => d.type === 'crystal')) out.off.codes++; }
    return out;
});
check('switch on: general terrain on every standard floor, sound and clear of the start and stairs', r.on.n > 5 && r.on.with === r.on.n && r.on.bad.length === 0, r.on);
check('every kind turns up', Object.keys(r.on.kinds).length === 5, r.on.kinds);
check('switch off: 100 floors with no new tile', r.off.n === 100 && r.off.codes === 0, r.off);

await done();
