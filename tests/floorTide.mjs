// Stage 2 Task 3: Rising Tide — three height tiers; every 10 turns the flood rises one tier.
// Usage: node tests/floorTide.mjs [url]   (default http://localhost:5175/)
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
    window.__tide = (level = 7, path) => {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
        if (path !== undefined) g.biomePath = path; g.pendingFloorType = 'tide'; g.level = level; g.generateLevel(); g.ui.closeAllModals();
        g.player.hp = g.player.maxHp = 100000;
    };
    window.__put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
    window.__park = () => { for (const c of g.allies) window.__put(c, -50, -50); };
    window.__tier = (x, y) => g.currentFloor().tierAt(g.floorState, x, y, g.mapWidth);
    window.__flood = (x, y) => g.currentFloor().floodAt(g.floorState, x, y, g.mapWidth);
    // a free floor tile of the given tier
    window.__tileOf = (tier, skip = []) => {
        for (let y = 1; y < 59; y++) for (let x = 1; x < 59; x++) {
            if (g.map[y][x] !== 1 || window.__tier(x, y) !== tier || skip.some(p => p.x === x && p.y === y)) continue;
            if (g.enemies.some(e => e.x === x && e.y === y) || g.chests.some(c => c.x === x && c.y === y)) continue;
            return { x, y };
        }
        return null;
    };
});

// 1. Generation, 50 seeds across the classic four biomes (a run with no path)
const gen = await page.evaluate(() => {
    const g = window.game; const bad = []; const kinds = {};
    const levels = [3, 7, 13, 17];
    for (let i = 0; i < 50; i++) {
        const lvl = levels[i % 4];
        window.__tide(lvl, null);
        const s = g.floorState, issue = [];
        if (g.floorType !== 'tide') issue.push('type ' + g.floorType);
        const counts = [0, 0, 0]; let floor = 0;
        for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) { const t = window.__tier(x, y); if (t >= 0) { counts[t]++; floor++; } }
        if (counts.some(c => c === 0)) issue.push('tiers ' + counts);
        if (counts[2] < floor * 0.1) issue.push('high ' + counts[2] + '/' + floor);
        if (window.__tier(g.stairs.x, g.stairs.y) !== 2) issue.push('stairs tier ' + window.__tier(g.stairs.x, g.stairs.y));
        if (window.__tier(g.player.x, g.player.y) !== 0) issue.push('start tier ' + window.__tier(g.player.x, g.player.y));
        // A crate may stand in the way (the hero smashes it), a shrine or a wall may not
        const crates = g.destructibles; g.destructibles = []; for (const c of crates) g.map[c.y][c.x] = 1;
        if (!g.reachableTileSet(g.player.x, g.player.y).has(g.stairs.x + ',' + g.stairs.y)) issue.push('stairs unreachable');
        if (s.level !== 0 || s.risesIn !== 10) issue.push('state');
        kinds[g.textures.currentBiome] = s.kind;
        if (issue.length) bad.push(`${i} B${lvl}: ` + issue.join(', '));
    }
    return { bad, kinds };
});
check('50 tides: three tiers, high ground ≥10%, start low, stairs high and reachable', gen.bad.length === 0, gen.bad.slice(0, 5).join(' | '));
check('the flood matches the biome: water, magma, water, ooze', gen.kinds.catacombs === 'water' && gen.kinds.forges === 'magma' && gen.kinds.drowned === 'water' && gen.kinds.void === 'ooze', JSON.stringify(gen.kinds));

// 2. The flood rises every 10 turns, shimmering 2 turns ahead, and stops at its peak
const rise = await page.evaluate(() => {
    const g = window.game; window.__tide(7); g.enemies = []; window.__park();
    const f = g.currentFloor(), s = g.floorState;
    const hi = window.__tileOf(2); window.__put(g.player, hi.x, hi.y);
    const low = window.__tileOf(0), mid = window.__tileOf(1);
    const logs = []; const orig = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return orig(m, c); };
    const out = { chips: [f.hud(g)] };
    g.postTurnSystems(); out.chips.push(f.hud(g));
    for (let t = 2; t <= 8; t++) g.postTurnSystems();
    out.t8 = { shimmerLow: f.aboutToFlood(s, low.x, low.y, 60), shimmerMid: f.aboutToFlood(s, mid.x, mid.y, 60), rising: logs.some(l => /magma is rising/.test(l)) };
    g.postTurnSystems(); g.postTurnSystems();
    out.t10 = { level: s.level, low: window.__flood(low.x, low.y), mid: window.__flood(mid.x, mid.y), risesIn: s.risesIn, chip: f.hud(g) };
    for (let t = 11; t <= 18; t++) g.postTurnSystems();
    out.t18 = { lowToDeep: f.aboutToFlood(s, low.x, low.y, 60), midShimmer: f.aboutToFlood(s, mid.x, mid.y, 60) };
    g.postTurnSystems(); g.postTurnSystems();
    out.t20 = { level: s.level, low: window.__flood(low.x, low.y), mid: window.__flood(mid.x, mid.y), high: window.__flood(hi.x, hi.y) };
    for (let t = 0; t < 40; t++) g.postTurnSystems();
    out.peak = { level: s.level, chip: f.hud(g), shimmer: f.aboutToFlood(s, mid.x, mid.y, 60) };
    g.logMessage = orig;
    return out;
});
check('the chip counts down to the next rise', rise.chips[0] === 'Rises in 10' && rise.chips[1] === 'Rises in 9', JSON.stringify(rise.chips));
check('2 turns ahead the low tier shimmers and the log warns', rise.t8.shimmerLow && !rise.t8.shimmerMid && rise.t8.rising, JSON.stringify(rise.t8));
check('turn 10: the low tier floods, shallow', rise.t10.level === 1 && rise.t10.low === 'shallow' && rise.t10.mid === 'none' && rise.t10.risesIn === 10, JSON.stringify(rise.t10));
check('before the second rise the low tier warns it will turn deep and the mid tier shimmers', rise.t18.lowToDeep && rise.t18.midShimmer, JSON.stringify(rise.t18));
check('turn 20: low is deep, mid is shallow, high stays dry', rise.t20.level === 2 && rise.t20.low === 'deep' && rise.t20.mid === 'shallow' && rise.t20.high === 'none', JSON.stringify(rise.t20));
check('the flood stops at its peak', rise.peak.level === 2 && rise.peak.chip === 'Flood at its peak' && !rise.peak.shimmer, JSON.stringify(rise.peak));

// 3. Wading, natives and pathing
const wade = await page.evaluate(() => {
    const g = window.game; window.__tide(13); g.enemies = []; window.__park();
    const f = g.currentFloor(), s = g.floorState; s.level = 2;
    const low = window.__tileOf(0), mid = window.__tileOf(1), hi = window.__tileOf(2);
    g.spawnEnemy(hi.x, hi.y); const land = g.enemies[g.enemies.length - 1]; Object.assign(land, { codexKey: 'goblin_scout', nativeKey: 'goblin_scout' });
    g.spawnEnemy(hi.x, hi.y); const leech = g.enemies[g.enemies.length - 1]; Object.assign(leech, { codexKey: 'tide_leech', nativeKey: 'tide_leech' });
    const out = {
        heroShallow: f.stepCost(g, g.player, mid.x, mid.y), heroDry: f.stepCost(g, g.player, hi.x, hi.y), leechStep: f.stepCost(g, leech, mid.x, mid.y),
        costShallow: f.pathCost(g, land, mid.x, mid.y), costDeep: f.pathCost(g, land, low.x, low.y), costLeech: f.pathCost(g, leech, low.x, low.y), costHero: f.pathCost(g, g.player, low.x, low.y),
    };
    land.diagDebt = 0; window.__put(land, mid.x, mid.y); g.enterTile(land); out.landDebt = land.diagDebt;
    leech.diagDebt = 0; window.__put(leech, mid.x, mid.y); g.enterTile(leech); out.leechDebt = leech.diagDebt;
    const info = (g.fog[low.y][low.x] = 2, g.tileInfoAt(low.x, low.y));
    out.info = info && info.name;
    return out;
});
check('flooded ground costs the hero a step, dry ground does not', wade.heroShallow === 1 && wade.heroDry === 0, JSON.stringify(wade));
check('aquatic natives move freely', wade.leechStep === 0 && wade.leechDebt === 0 && wade.costLeech === 0, JSON.stringify(wade));
check('a land foe entering flood loses its next action', wade.landDebt >= 10, JSON.stringify(wade));
check('land foes path around flood: +4 shallow, +10 deep; the hero is not steered', wade.costShallow === 4 && wade.costDeep === 10 && wade.costHero === 0, JSON.stringify(wade));
check('a flooded tile reads as such', wade.info === 'Flood (deep)', JSON.stringify(wade));

// 4. Deep water hurts; magma burns; ooze chills; foes in it take damage too
const deep = await page.evaluate(() => {
    const g = window.game; const out = {};
    for (const kind of ['water', 'magma', 'ooze']) {
        window.__tide(7); g.enemies = []; window.__park();
        const s = g.floorState; s.level = 2; s.risesIn = 5; s.kind = kind;
        const low = window.__tileOf(0); window.__put(g.player, low.x, low.y); g.player.statuses = [];
        const low2 = window.__tileOf(0, [low]);
        g.spawnEnemy(low2.x, low2.y); const e = g.enemies[g.enemies.length - 1];
        Object.assign(e, { codexKey: 'goblin_scout', nativeKey: 'goblin_scout', hp: 5000, maxHp: 5000, statuses: [] });
        const hp0 = g.player.hp;
        g.currentFloor().onTurn(g);
        out[kind] = { lost: hp0 - g.player.hp, foeLost: 5000 - e.hp, statuses: g.player.statuses.map(st => st.type), foeStatuses: e.statuses.map(st => st.type), killer: g.lastAttacker };
    }
    return out;
});
check('deep water hurts the hero and foes', deep.water.lost > 0 && deep.water.foeLost > 0 && deep.water.killer === 'the flood', JSON.stringify(deep.water));
check('deep magma burns', deep.magma.lost > 0 && deep.magma.statuses.includes('burn') && deep.magma.foeStatuses.includes('burn'), JSON.stringify(deep.magma));
check('deep ooze chills', deep.ooze.lost > 0 && deep.ooze.statuses.includes('chill') && deep.ooze.foeStatuses.includes('chill'), JSON.stringify(deep.ooze));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
