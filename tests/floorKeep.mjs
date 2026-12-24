// Stage 2 Task 4: Sentry Keep — patrols with sight cones, sleepers, alarm bells, the Unseen vault.
// Usage: node tests/floorKeep.mjs [url]   (default http://localhost:5175/)
import { launchBrowser } from './browser.mjs';

const browser = await launchBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5175/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };

await page.evaluate(() => {
    const g = window.game;
    window.__keep = (level = 6) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        g.pendingFloorType = 'keep'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    window.__put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
    window.__park = () => { for (const c of g.allies) window.__put(c, -50, -50); };
    window.__cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    window.__sight = e => g.currentFloor().sightTiles(g, e);
    window.__sentries = () => g.enemies.filter(e => e.keepRole === 'sentry');
    window.__yardSentry = () => window.__sentries().find(e => e.x < 15 || e.x > 45 || e.y < 15 || e.y > 45);
    window.__bells = () => g.destructibles.filter(d => d.type === 'bell');
    // park the hero where no sentry can see it: a far yard corner away from the loop
    window.__hide = () => {
        const reach = g.reachableTileSet(g.player.x, g.player.y);
        for (let y = 3; y <= 56; y++) for (let x = 3; x <= 56; x++) {
            if (g.map[y][x] !== 1 || !reach.has(x + ',' + y) || (x > 10 && x < 50 && y > 10 && y < 50)) continue;
            if (g.enemies.every(e => window.__cheb(e, { x, y }) >= 9)) { window.__put(g.player, x, y); window.__park(); return true; } // the companion may have caught up inside a cone
        }
        return false;
    };
    window.__logs = () => { const logs = []; const orig = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return orig(m, c); }; return { logs, done: () => { g.logMessage = orig; } }; };
});

// 1. Generation, 50 seeds
const gen = await page.evaluate(() => {
    const g = window.game; const bad = [];
    const levels = [3, 6, 7, 9, 11];
    for (let i = 0; i < 50; i++) {
        window.__keep(levels[i % 5]);
        const s = g.floorState, issue = [];
        if (g.floorType !== 'keep') issue.push('type ' + g.floorType);
        let gates = 0;
        for (let k = 15; k <= 45; k++) for (const [x, y] of [[k, 15], [k, 45], [15, k], [45, k]]) if (g.map[y][x] !== 0) gates++;
        if (gates !== 1) issue.push('gates ' + gates);
        const reach = g.reachableTileSet(g.player.x, g.player.y);
        const near = p => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach.has((p.x + dx) + ',' + (p.y + dy)));
        const bells = window.__bells();
        if (bells.length < 2 || bells.length > 3 || !bells.every(near)) issue.push('bells ' + bells.length);
        const sentries = window.__sentries(), sleepers = g.enemies.filter(e => e.keepRole === 'sleeper');
        if (sentries.length < 2 || sentries.some(e => !Array.isArray(e.patrol) || e.patrol.length < 2 || e.keepState !== 'patrol' || e.aware)) issue.push('sentries');
        if (sleepers.length < 2 || sleepers.some(e => !e.asleep || e.aware)) issue.push('sleepers');
        const vault = g.chests.find(c => s.vault && c.x === s.vault.x && c.y === s.vault.y);
        if (!vault || vault.guaranteed !== 'epic' || vault.mimic || !reach.has(vault.x + ',' + vault.y)) issue.push('vault');
        if (!(g.stairs.x > 15 && g.stairs.x < 45 && g.stairs.y > 15 && g.stairs.y < 45) || !reach.has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs');
        const p = g.player;
        if (!(p.x < 15 || p.x > 45 || p.y < 15 || p.y > 45)) issue.push('hero inside');
        if (sentries.some(e => window.__sight(e).some(t => t.x === p.x && t.y === p.y) || window.__cheb(e, p) <= 1)) issue.push('hero seen at start');
        if (s.rung !== false) issue.push('rung');
        if (issue.length) bad.push(i + ': ' + issue.join(', '));
    }
    return bad;
});
check('50 keeps: one gate, 2-3 bells, sentries on loops, sleepers, an epic vault, stairs inside, hero unseen', gen.length === 0, gen.slice(0, 5).join(' | '));

// 2. Patrol: an unseen sentry walks its loop and faces its steps; the chip reads Unseen
const patrol = await page.evaluate(() => {
    const g = window.game; window.__keep(); window.__park();
    const hidden = window.__hide();
    const e = window.__yardSentry();
    const steps = [];
    for (let t = 0; t < 6; t++) {
        const x0 = e.x, y0 = e.y;
        g.postTurnSystems();
        const dx = e.x - x0, dy = e.y - y0;
        const dom = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
        steps.push({ moved: dx !== 0 || dy !== 0, faces: e.facing[0] === dom[0] && e.facing[1] === dom[1], state: e.keepState });
    }
    return { hidden, steps, chip: g.currentFloor().hud(g) };
});
check('an unseen sentry walks its loop, facing where it goes', patrol.hidden && patrol.steps.filter(s => s.moved && s.faces && s.state === 'patrol').length >= 5, JSON.stringify(patrol));
check('the chip reads Unseen', patrol.chip === 'Unseen', patrol.chip);

// 3. Spotting: suspicious for a turn, then the alarm; leaving the cone in time calms it
const spot = await page.evaluate(() => {
    const g = window.game; const out = {};
    const setup = () => {
        window.__keep(); window.__park(); window.__hide();
        const e = window.__yardSentry();
        const t = window.__sight(e).find(p => window.__cheb(p, e) === 3);
        window.__put(g.player, t.x, t.y);
        return e;
    };
    let e = setup();
    const p0 = { x: e.x, y: e.y };
    g.postTurnSystems();
    out.t1 = { state: e.keepState, still: e.x === p0.x && e.y === p0.y, aware: e.aware };
    g.postTurnSystems();
    out.t2 = { state: e.keepState, aware: e.aware };
    window.__hide();
    let turns = 0;
    while (!g.floorState.rung && turns < 90) { g.postTurnSystems(); turns++; }
    out.t4 = { rung: g.floorState.rung, turns };

    e = setup();
    g.postTurnSystems();
    window.__hide();
    g.postTurnSystems();
    out.calm = { state: e.keepState, aware: e.aware };
    return out;
});
check('a sentry that sees you turns suspicious and holds still for a turn', spot.t1.state === 'suspicious' && spot.t1.still && !spot.t1.aware, JSON.stringify(spot));
check('still seeing you, it raises the alarm', spot.t2.state === 'alarm' && spot.t2.aware, JSON.stringify(spot));
check('an alarmed sentry runs to a bell and rings it', spot.t4.rung, JSON.stringify(spot));
check('out of sight in time, it goes back to its patrol', spot.calm.state === 'patrol' && !spot.calm.aware, JSON.stringify(spot));

// 4. Ringing a bell wakes the keep, calls a wave and loses the Unseen vault
const ring = await page.evaluate(() => {
    const g = window.game; window.__keep(); window.__park(); window.__hide();
    const L = window.__logs();
    const bell = window.__bells()[0];
    const e = window.__sentries()[0];
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: bell.x + dx, y: bell.y + dy })).find(p => g.map[p.y][p.x] === 1);
    window.__put(e, spot.x, spot.y);
    Object.assign(e, { keepState: 'alarm', aware: true });
    const n0 = g.enemies.length;
    g.postTurnSystems();
    L.done();
    const s = g.floorState;
    const vault = g.chests.find(c => c.x === s.vault.x && c.y === s.vault.y);
    return {
        rung: s.rung, added: g.enemies.length - n0, allAware: g.enemies.every(x => x.aware && !x.asleep),
        chip: g.currentFloor().hud(g), vault: vault && vault.guaranteed, log: L.logs.some(l => /The alarm bell rings!/.test(l)),
    };
});
check('the bell rings: the keep wakes', ring.rung === true && ring.allAware, JSON.stringify(ring));
check('a reinforcement wave answers', ring.added >= 3, JSON.stringify(ring));
check('the chip shows the alarm, and the vault is no longer guaranteed epic', ring.chip === 'Alarm raised' && ring.vault === undefined && ring.log, JSON.stringify(ring));

// 5. Counters: kill the runner, or smash the bells; sleepers stay asleep beside you
const counters = await page.evaluate(() => {
    const g = window.game; const out = {};
    window.__keep(); window.__park(); window.__hide();
    let e = window.__sentries()[0];
    Object.assign(e, { keepState: 'alarm', aware: true });
    g.postTurnSystems();
    e.hp = 0; g.checkEnemyDeaths();
    for (let i = 0; i < 10; i++) g.postTurnSystems();
    out.killed = g.floorState.rung;

    window.__keep(); window.__park(); window.__hide();
    const L = window.__logs();
    for (const b of window.__bells()) { g.breakDestructibleAt(b.x, b.y); out.afterOne = out.afterOne ?? window.__bells().includes(b); g.breakDestructibleAt(b.x, b.y); }
    out.bellsLeft = window.__bells().length;
    e = window.__sentries()[0];
    Object.assign(e, { keepState: 'alarm', aware: true });
    g.postTurnSystems();
    L.done();
    out.noBells = { state: e.keepState, rung: g.floorState.rung, smashLog: L.logs.some(l => /smashed/.test(l)) };

    window.__keep(); window.__park();
    g.enemies = g.enemies.filter(x => x.keepRole !== 'sentry'); // nobody to raise an alarm meanwhile
    const sl = g.enemies.find(x => x.keepRole === 'sleeper');
    const t = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: sl.x + dx, y: sl.y + dy })).find(p => g.map[p.y][p.x] === 1 && !g.enemies.some(o => o.x === p.x && o.y === p.y));
    window.__put(g.player, t.x, t.y);
    for (let i = 0; i < 3; i++) g.postTurnSystems();
    out.sleeper = { asleep: sl.asleep, aware: sl.aware };
    g.applyDamageToEnemy(sl, 10);
    out.hitWakes = !sl.asleep && sl.aware;
    return out;
});
check('killing the runner before it reaches a bell: no alarm', counters.killed === false, JSON.stringify(counters));
check('a bell takes two hits to smash', counters.afterOne === true && counters.bellsLeft === 0 && counters.noBells.smashLog, JSON.stringify(counters));
check('with every bell smashed, a spotting sentry just fights', counters.noBells.state === 'fight' && counters.noBells.rung === false, JSON.stringify(counters));
check('a sleeper stays asleep beside you, and wakes when hit', counters.sleeper.asleep && !counters.sleeper.aware && counters.hitWakes, JSON.stringify(counters));

// 6. Double damage is for a foe still asleep, not one that fire or a trap already woke
const woken = await page.evaluate(() => {
    const g = window.game; window.__keep(); window.__park();
    const [sl] = g.enemies.filter(x => x.keepRole === 'sleeper');
    g.enemies = [sl]; Object.assign(sl, { affixes: [], wardCharge: 0, hp: 5000, maxHp: 5000 });
    const hit = () => { const rnd = Math.random; Math.random = () => 0.5; try { return g.applyDamageToEnemy(sl, 100); } finally { Math.random = rnd; } };
    const asleep = hit(), awake = hit();
    Object.assign(sl, { asleep: true, aware: false });
    g.triggerHitFlash(sl); // what every hazard does when it hurts a foe
    return { asleep, awake, afterHazard: hit(), flag: sl.asleep };
});
check('a sleeper takes double damage once', Math.abs(woken.asleep - woken.awake * 2) <= 1, JSON.stringify(woken));
check('a sleeper already woken by a hazard takes normal damage', woken.afterHazard === woken.awake && !woken.flag, JSON.stringify(woken));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
