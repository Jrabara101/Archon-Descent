// Stage 3 Task 6: beams, charged tiles, flesh, puffcaps and crystals.
// Usage: node tests/terrainBiomes.mjs [url]   (default http://localhost:5174/)
import { openGame } from './arenaKit.mjs';
const { page, check, done } = await openGame(process.argv[2]);
const J = JSON.stringify;

// ---- timed tiles: the hero, a companion, a foe and a guardian stand on `ch`
const timed = (ch, warnClock) => page.evaluate(({ ch, warnClock }) => {
    const g = window.__map(['@....', ch.repeat(5)]);
    const e = window.__foe(12, 11), boss = window.__foe(13, 11, { isBoss: true }), c = window.__wolf(11, 11);
    g.player.y = 11;
    const all = { hero: g.player, companion: c, foe: e, boss };
    const snap = () => Object.fromEntries(Object.entries(all).map(([k, a]) => [k, a.hp]));
    const steps = [];
    g.terrainClock = warnClock;
    for (let i = 0; i < 4; i++) {
        const before = snap(); g.tickTerrain(); const after = snap();
        steps.push(Object.fromEntries(Object.keys(before).map(k => [k, before[k] - after[k]])));
    }
    return { steps, burn: Object.fromEntries(Object.entries(all).map(([k, a]) => [k, (a.statuses.find(s => s.type === 'burn') || {}).turns || 0])), hazard: [g.terrainHazardDamage(7), g.terrainHazardDamage(9)] };
}, { ch, warnClock });

let r = await timed('B', 3); // clock 3 warns, 4 warns, 5-7 lit
check('a warning beam hurts nobody', Object.values(r.steps[0]).every(v => v === 0), r);
for (const who of ['hero', 'companion', 'foe']) check(`a lit beam hurts and burns the ${who}, every lit turn`, r.steps[1][who] > 0 && r.steps[2][who] > 0 && r.steps[3][who] > 0 && r.burn[who] > 0, r);
check('beam damage is hazardDamage(7)', r.steps[1].foe === r.hazard[0], r);
check('beams leave guardians alone', r.steps.every(s => s.boss === 0) && r.burn.boss === 0, r);

r = await timed('Z', 4); // clock 4, 5 warn, 6 live, 7 dark
check('a charged tile only warns first', Object.values(r.steps[0]).every(v => v === 0), r);
for (const who of ['hero', 'companion', 'foe']) check(`a live charged tile hits the ${who} exactly once`, r.steps[1][who] > 0 && r.steps[2][who] === 0 && r.steps[3][who] === 0, r);
check('charged damage is hazardDamage(9)', r.steps[1].foe === r.hazard[1], r);
check('charged tiles leave guardians alone', r.steps.every(s => s.boss === 0), r);

r = await page.evaluate(() => {
    const out = {};
    // Walking in while lit: one hit for the step, not a second one the same turn
    let g = window.__map(['@BB..']); g.terrainClock = 5; let hp = g.player.hp;
    g.player.x = 11; g.enterTile(g.player, { from: { x: 10, y: 10 } }); out.enter = hp - g.player.hp; hp = g.player.hp;
    g.tickTerrain(); out.sameTurn = hp - g.player.hp; hp = g.player.hp;
    g.tickTerrain(); out.nextTurn = hp - g.player.hp;
    g = window.__map(['@BB..']); g.terrainClock = 0; hp = g.player.hp; g.player.x = 11; g.enterTile(g.player); out.dark = hp - g.player.hp;
    // The arc runs through joined water, not through water with a gap
    g = window.__map(['@Z~~V.~']); g.currents['14,10'] = { dx: 1, dy: 0 }; g.player.x = 13; const far = window.__foe(16, 10), onCurrent = window.__foe(14, 10);
    g.terrainClock = 5; hp = g.player.hp; g.tickTerrain(); out.arc = { hero: hp - g.player.hp, current: 500 - onCurrent.hp, gap: 500 - far.hp };
    // A kill names the hazard
    g = window.__map(['@.B..']); const v = window.__foe(12, 10, { hp: 1, maxHp: 1 }); g.terrainClock = 4; g.tickTerrain(); out.kill = { dying: v.dying, by: v.killedBy };
    // The clock runs with real turns
    g = window.__map(['@.....']); window.__rand(0.5, () => { g.processAction(11, 10); g.processAction(12, 10); }); out.clock = g.terrainClock;
    return out;
});
check('stepping into a lit beam hurts once that turn, then again next turn', r.enter > 0 && r.sameTurn === 0 && r.nextTurn > 0, r);
check('a dark beam is safe to cross', r.dark === 0, r);
check('the arc runs through connected shallow water and currents only', r.arc.hero > 0 && r.arc.current > 0 && r.arc.gap === 0, r);
check('a beam kill is reaped and named', r.kill.dying && /light/i.test(r.kill.by), r);
check('the terrain clock counts turns', r.clock === 2, r);

r = await page.evaluate(() => {
    const out = {};
    const walk = clock => { const g = window.__map(['.....', '..B..', '.....'].map((s, i) => (i === 1 ? s : s))); g.player.x = 14; g.player.y = 11; const e = window.__foe(10, 11); g.terrainClock = clock; return g.hazardPathCost(e)(12, 11); };
    out.beam = [0, 3, 5].map(walk);
    const g = window.__map(['.Z~..']); const e = window.__foe(10, 10); out.charged = [0, 4, 6].map(c => { g.terrainClock = c; const f = g.hazardPathCost(e); return [f(11, 10), f(12, 10)]; });
    out.boss = (() => { g.terrainClock = 4; return g.hazardPathCost({ ...e, isBoss: true })(11, 10); })();
    return out;
});
check('foes path around beams only while they warn or are lit', r.beam[0] === 0 && r.beam[1] > 0 && r.beam[2] > 0, r);
check('foes path around charged tiles and the water they arc through', J(r.charged[0]) === '[0,0]' && r.charged[1].every(v => v > 0) && r.charged[2].every(v => v > 0) && r.boss === 0, r);

// ---- flesh
r = await page.evaluate(() => {
    const g = window.__map(['@FFFF']); const e = window.__foe(12, 10, { hp: 100 }), boss = window.__foe(13, 10, { isBoss: true, hp: 100 }), full = window.__foe(14, 10), c = window.__wolf(11, 10);
    c.hp = 500; const nums = []; const o = g.spawnDamageNumber; g.spawnDamageNumber = function (x, y, t, k) { nums.push(`${x}:${t}`); return o.call(this, x, y, t, k); };
    g.tickTerrain(); g.spawnDamageNumber = o;
    const out = { foe: e.hp, boss: boss.hp, full: full.hp, comp: c.hp, nums };
    g.enemies = []; g.igniteTile(12, 10, 'test'); out.tile = g.map[10][12]; return out;
});
check('flesh heals a hurt foe 4% of max HP and shows it', r.foe === 120 && r.nums.includes('12:+20'), r);
check('flesh never heals guardians, companions or past full', r.boss === 100 && r.comp === 500 && r.full === 500, r);
check('fire burns flesh to floor', r.tile === 1, r);

// ---- puffcaps off the Spore Garden
r = await page.evaluate(() => {
    const out = {}; const left = g => g.destructibles.filter(d => d.type === 'puffcap').length;
    let g = window.__map(['@....U']); g.player.x = 14; g.enterTile(g.player); out.hero = left(g);
    g = window.__map(['@....U']); let c = window.__wolf(14, 10); g.enterTile(c); out.comp = left(g); out.cloud = g.zones.some(z => z.poisonCloud);
    g = window.__map(['@....U']); let e = window.__foe(14, 10); g.enterTile(e); out.foe = left(g);
    out.cost = (() => { g = window.__map(['@....U']); e = window.__foe(12, 10); const f = g.hazardPathCost(e); return [f(14, 10), f(12, 10), g.hazardPathCost(g.player)(14, 10)]; })();
    return out;
});
check('a puffcap bursts for hero, companion and foe on any floor', r.hero === 0 && r.comp === 0 && r.foe === 0 && r.cloud, r);
check('foes path around puffcaps on any floor', r.cost[0] > 0 && r.cost[1] === 0 && r.cost[2] === 0, r);

// ---- crystals
r = await page.evaluate(async () => {
    const out = {};
    const settle = () => new Promise(res => setTimeout(res, 900));
    // Hero at (0,2), foe at (2,0) behind a wall corner; the crystal at (0,0) sees both
    const corner = ['K..', '.##', '@##'];
    const setup = (cls, rows = corner, foe = [12, 10]) => { const g = window.__map(rows, { cls }); g.player.potions = g.player.potions || {}; const e = window.__foe(foe[0], foe[1]); return [g, e]; };
    let [g, e] = setup('ranger');
    out.path = g.shotPath(g.player, e, 4); out.short = g.shotPath(g.player, e, 3); out.canShoot = g.canShootEnemy(e);
    g.getCritChance = () => 0;
    const dealt = (g, e, bounce) => { const seen = []; const o = g.applyDamageToEnemy; g.applyDamageToEnemy = (t, raw) => { seen.push(raw); return o.call(g, t, raw); }; g.combatRound(g.enemies.indexOf(e), false, { shot: 'ranged' }); delete g.applyDamageToEnemy; return seen[0]; };
    const bounced = dealt(g, e);
    const [g2, e2] = setup('ranger', ['...', '...', '@..']); const straight = dealt(g2, e2); out.ratio = bounced / straight; delete g.getCritChance;
    // One tile further: out of the bow's range of 4 through the crystal
    [g, e] = setup('ranger', ['K.....', '.#####', '@#####'], [15, 10]); out.reach = g.getShotRange(); out.tooFar = [g.shotPath(g.player, e, 4), g.canShootEnemy(e)];
    [g, e] = setup('ranger', ['...', '.##', '@##']); out.noCrystal = g.canShootEnemy(e);
    // Multishot is not a basic shot: no bounce
    [g, e] = setup('ranger'); out.targets = g.getShootTargets().length; out.multi = g.getShootTargets({ bounce: false }).length;
    // Fireball
    const fire = async (rows, foe) => { const [g, e] = setup('mage', rows, foe); const seen = []; const o = g.applyDamageToEnemy; g.applyDamageToEnemy = (t, raw) => { seen.push(raw); return o.call(g, t, raw); }; const fired = window.__act('fireball', g); for (let i = 0; fired && !seen.length && i < 40; i++) await new Promise(r => setTimeout(r, 100)); delete g.applyDamageToEnemy; return { fired, raw: seen[0] }; };
    window.__act = (id, g) => window.__skills[id].call(g, { tier: 1, power: 1, t5: false, slot: 0 });
    window.__skills = (await import('/src/game/skillActions.js')).SKILL_ACTIONS;
    out.fire = await fire(corner, [12, 10]); out.fireStraight = await fire(['...', '...', '@..'], [12, 10]);
    out.fireNoLine = await fire(['K#..', '.###', '@###'], [13, 10]);
    out.fireClassic = await fire(['....', '.###', '@###'], [13, 10]);
    // An enemy archer, 75% through a crystal, straight at full
    const archer = async (rows, foe, extra = {}) => { const [g, e] = setup('warrior', rows, foe); Object.assign(e, { ai: 'ranged', atk: 400 }); g.getPlayerDefense = () => 0; g.tryAvoidAttack = () => false; if (extra.wolf) { const c = window.__wolf(10, 12); g.player.x = 9; g.player.y = 9; g.pickEnemyTarget = () => c; }
        const seen = []; const o = g.enemyAttackPower; const t = extra.wolf ? g.companions()[0] : g.player; const hp = t.hp; const real = Math.random; Math.random = () => 0.5; g.runEnemyAction(e); await settle(); Math.random = real; delete g.getPlayerDefense; delete g.tryAvoidAttack; delete g.pickEnemyTarget; return hp - t.hp; };
    const straightRows = ['....', '....', '@...'];
    out.arrow = [await archer(['K...', '.###', '@###'], [13, 10]), await archer(straightRows, [13, 10])];
    out.arrowWolf = [await archer(['K...', '.###', '.###'], [13, 10], { wolf: true }), await archer(['....', '....', '....'], [13, 10], { wolf: true })];
    // Breaking them
    [g, e] = setup('warrior', ['@K..']); g.enemies = []; window.__rand(0.9, () => g.processAction(11, 10)); out.hit1 = g.map[10][11]; window.__rand(0.9, () => g.processAction(11, 10)); out.hit2 = g.map[10][11];
    g = window.__map(['@..KC']); g.destructibles[1].type = 'barrel'; g.explodeBarrel(14, 10); out.blast = g.map[10][13];
    return out;
});
check('a shot bounces off a crystal that sees both ends', !r.path.clear && J(r.path.via) === '{"x":10,"y":10}' && r.canShoot, r.path);
check('a bounce past the range is not offered', r.short.via === null && r.tooFar[0].via === null && r.tooFar[1] === false && r.noCrystal === false, r);
check('a bounced arrow hits for 75%', Math.abs(r.ratio - 0.75) < 0.02, String(r.ratio));
check('Multishot does not bounce', r.targets === 1 && r.multi === 0, r);
check('a bounced Fireball hits for 75%', r.fire.fired && Math.abs(r.fire.raw / r.fireStraight.raw - 0.75) < 0.02, r);
check('beside crystals a Fireball needs a line or a bounce', r.fireNoLine.fired === false, r.fireNoLine);
check('without crystals Fireball works as it always did', r.fireClassic.fired === true, r.fireClassic);
check('an archer bounces arrows at the hero for 75%', r.arrow[0] > 0 && Math.abs(r.arrow[0] / r.arrow[1] - 0.75) < 0.03, r.arrow);
check('an archer bounces arrows at a companion for less', r.arrowWolf[0] > 0 && r.arrowWolf[0] < r.arrowWolf[1], r.arrowWolf);
check('two hits break a crystal, a blast breaks it at once', r.hit1 === 4 && r.hit2 === 1 && r.blast === 1, r);

r = await page.evaluate(() => {
    const g = window.__map(['K....', '.####', '.####', '@####']); delete g.updateFOV;
    for (const row of g.fog) row.fill(0);
    g.updateFOV(); const seen = g.fog[10][13]; g.destructibles = []; for (const row of g.fog) row.fill(0); g.updateFOV(); return { seen, without: g.fog[10][13] };
});
check('a crystal in view shows what is round its corner', r.seen === 2 && r.without !== 2, r);

// ---- save and resume
r = await page.evaluate(() => {
    let g = window.__floorIn('prism', 17); for (let i = 0; i < 30 && !g.destructibles.some(d => d.type === 'crystal'); i++) g = window.__floorIn('prism', 17); g.terrainClock = 13; g.destructibles.find(d => d.type === 'crystal').hp = 1; const n = g.destructibles.filter(d => d.type === 'crystal').length;
    g.saveAutosave(); g.terrainClock = 0; g.destructibles = []; g.resumeRun(); g.ui.closeAllModals();
    const cr = g.destructibles.filter(d => d.type === 'crystal'); const out = { clock: g.terrainClock, n, after: cr.length, cracked: cr.filter(d => d.hp === 1).length };
    g.level = 18; g.generateLevel(); out.fresh = g.terrainClock; return out;
});
check('the clock and crystals survive save and resume; a new floor starts at 0', r.clock === 13 && r.n === r.after && r.cracked === 1 && r.fresh === 0, r);

// ---- generated floors
r = await page.evaluate(() => {
    const out = {}; const T = { hallowed: 25, storm: 26, flesh: 27 };
    for (const [id, lv] of [['fungal', [11, 13, 14]], ['hallowed', [17, 18, 19]], ['prism', [17, 18, 19]], ['storm', [21, 22, 23]], ['flesh', [21, 22, 23]]]) {
        const o = out[id] = { n: 0, with: 0, unreachable: 0, near: 0, types: new Set(), counts: [] };
        for (let i = 0; i < 15; i++) {
            const g = window.__floorIn(id, lv[i % 3]); o.n++;
            const cells = []; g.map.forEach((row, y) => row.forEach((t, x) => { if (t === T[id]) cells.push({ x, y }); }));
            if (id === 'fungal' || id === 'prism') cells.push(...g.destructibles.filter(d => d.type === (id === 'fungal' ? 'puffcap' : 'crystal')));
            if (!g.floorType && !g.isGauntlet) { o.standard = (o.standard || 0) + 1; if (cells.length) o.with++; } // special floors lay out their own rooms
            o.counts.push(`${g.floorType || (g.isGauntlet ? 'gauntlet' : '-')}:${cells.length}`);
            const bare = g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`);
            if (!bare && !['sanctum', 'rift', 'span'].includes(g.floorType)) o.unreachable++;
            if (id !== 'fungal' && cells.some(c => Math.max(Math.abs(c.x - g.player.x), Math.abs(c.y - g.player.y)) <= 1)) o.near++;
        }
        const boss = window.__floorIn(id, id === 'fungal' ? 15 : id === 'hallowed' || id === 'prism' ? 20 : 25);
        o.arena = [boss.player, boss.stairs].every(p => (p === boss.stairs ? boss.map[p.y][p.x] === 3 : boss.map[p.y][p.x] < 19 && boss.map[p.y][p.x] !== 4)) && !boss.destructibles.some(d => [boss.player, boss.stairs].some(p => Math.max(Math.abs(p.x - d.x), Math.abs(p.y - d.y)) <= 1 && d.type !== 'crate'));
        delete o.types;
    }
    return out;
});
for (const [id, o] of Object.entries(r)) check(`${id}: hazards on every standard floor, stairs reachable, start clear, arena sound`, o.standard > 0 && o.with === o.standard && o.unreachable === 0 && o.near === 0 && o.arena, o);

// ---- art: every new tile and phase is drawn, and no two look alike
r = await page.evaluate(() => {
    const g = window.__map(['@']); const T = g.tileSize; const real = g.ctx; const c = document.createElement('canvas'); c.width = c.height = T; const ctx = c.getContext('2d');
    const shot = (tile, clock) => { g.terrainClock = clock; ctx.clearRect(0, 0, T, T); g.ctx = ctx; g.drawNewTerrain(tile, 0, 0, 0, 0, 0); g.ctx = real; return c.toDataURL(); };
    const all = { ice: shot(19, 0), shallow: shot(21, 0), beamOff: shot(25, 0), beamWarn: shot(25, 3), beamOn: shot(25, 5), chOff: shot(26, 0), chWarn: shot(26, 4), chOn: shot(26, 6), flesh: shot(27, 0), floor: shot(-1, 0) };
    let calls = 0; const o = g.drawNewTerrain; g.drawNewTerrain = function (...a) { calls++; return o.apply(this, a); };
    g.map[10][11] = 19; g.render(0); delete g.drawNewTerrain;
    return { n: Object.keys(all).length, distinct: new Set(Object.values(all)).size, calls };
});
check('each new tile and phase has its own look, and the board draws them', r.distinct === r.n && r.calls > 0, r);

await done();
