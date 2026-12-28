// Stage 4C Task 3: the ten named champions. Usage: node tests/champions.mjs [url]
import { openFoes } from './foeArena.mjs';
const { page, check, done } = await openFoes(process.argv[2]);
const r = await page.evaluate(async () => {
    const out = {}, { TILE } = await import('/src/game/terrain.js'); let g, e, p;
    const champs = g_ => g_.championRegistry();
    const set = (id, at, o = {}, x = {}) => { g = window.__room({ biome: window.game.championRegistry().find(m => m.id === id).biome, ...o }); p = g.player; p.hp = p.maxHp = 100000; const m = champs(g).find(k => k.id === id); e = window.__foe(...at, { codexKey: id, nativeKey: id, name: m.base.name, icon: m.base.icon, ai: m.base.ai, hp: 1000, maxHp: 1000, atk: 100, isChampion: true, elite: true, ...x }); return e; };
    const marks = () => window.__marks().map(String).sort(), hurt = fn => { const h = p.hp; fn(); return h - p.hp; }, on = () => marks().includes(`${p.x},${p.y}`);
    const still = fn => { const real = g.processEnemyAI; g.processEnemyAI = () => {}; try { return fn(); } finally { delete g.processEnemyAI; if (g.processEnemyAI !== real) g.processEnemyAI = real; } };
    out.count = champs(window.game).map(m => m.biome);

    set('captain_osric', [23, 20]); window.__turn(1); out.osric = { n: marks().length, on: on() }; window.__put(p, 21, 21); out.osric.out = hurt(() => still(() => window.__turn(1)));
    set('captain_osric', [23, 20]); window.__turn(1); out.osric.stay = hurt(() => still(() => window.__turn(1)));

    set('gorrund', [24, 20]); window.__turn(1); out.gorrund = { n: marks().length, wait: g.telegraphs[0] && g.telegraphs[0].turnsLeft }; out.gorrund.early = hurt(() => still(() => window.__turn(1))); out.gorrund.stay = hurt(() => still(() => window.__turn(1))); out.gorrund.burn = window.__has(p, 'burn');

    set('hrima', [25, 20]); window.__turn(1); out.hrima = { on: on() }; window.__put(p, 20, 21); window.__turn(1); out.hrima.at = [e.x, e.y]; out.hrima.ice = window.__tiles(TILE.ICE).length; out.hrima.again = on(); window.__put(p, 20, 23); out.hrima.dodge = hurt(() => still(() => window.__turn(1))); out.hrima.over = !e.fs.move;

    set('old_undertow', [25, 20]); window.__turn(1); out.tow = { on: on() }; out.tow.hurt = hurt(() => still(() => window.__turn(1))); out.tow.at = Math.max(Math.abs(p.x - e.x), Math.abs(p.y - e.y)); set('old_undertow', [25, 20]); window.__turn(1); window.__put(p, 20, 22); out.tow.dodge = hurt(() => still(() => window.__turn(1)));

    set('bramblewife', [25, 20]); window.__turn(1); out.bramble = { n: marks().length, on: on() }; out.bramble.stay = hurt(() => still(() => window.__turn(1))); set('bramblewife', [25, 20]); window.__turn(1); window.__put(p, 21, 20); out.bramble.moved = hurt(() => still(() => window.__turn(1))); out.bramble.root = window.__has(p, 'root');

    set('sister_vesper', [21, 20]); window.__turn(1); out.vesper = { on: on(), n: marks().length }; window.__put(p, 20, 21); out.vesper.t1 = hurt(() => still(() => window.__turn(1))); window.__put(p, 19, 21); out.vesper.dodge = hurt(() => still(() => window.__turn(1)));
    set('sister_vesper', [21, 20]); window.__turn(1); out.vesper.stay = hurt(() => still(() => window.__turn(2)));

    set('shattered_twin', [22, 20]); window.__turn(1); out.twin = { n: marks().length, glint: !!e.fs.glint, block: g.applyDamageToEnemy(e, 100) }; window.__put(p, 18, 20); out.twin.dodge = hurt(() => still(() => window.__turn(1))); out.twin.at = [e.x, e.y]; out.twin.dim = !e.fs.glint;
    set('shattered_twin', [22, 20]); window.__turn(1); g.applyStatus(e, 'stun', 1); window.__turn(1); out.twin.stunned = !e.fs.glint && marks().length === 0;

    set('thunderjaw', [24, 20]); window.__turn(1); out.jaw = { a: marks() }; const seq = []; for (let i = 0; i < 3; i++) { window.__put(p, 20 - i - 1, 20); seq.push(hurt(() => window.__turn(1))); seq.push(marks().join()); } out.jaw.seq = seq; out.jaw.stun = window.__has(e, 'stun');

    set('glutton_prince', [21, 20], {}, { hp: 500 }); window.__turn(1); out.glut = { n: marks().length, on: on() }; out.glut.stay = hurt(() => still(() => window.__turn(1))); out.glut.hp = e.hp; let top = e.hp; for (let i = 0; i < 60; i++) { p.hp = p.maxHp; window.__turn(1); } out.glut.cap = e.hp; set('glutton_prince', [21, 20], {}, { hp: 500 }); window.__turn(1); window.__put(p, 21, 21); out.glut.dodge = hurt(() => still(() => window.__turn(1))); out.glut.none = e.hp;

    set('herald_nothing', [25, 20]); window.__turn(1); out.herald = { n: marks().length, on: on() }; out.herald.ring = hurt(() => still(() => window.__turn(1))); out.herald.inner = marks().length; out.herald.on = on(); window.__put(p, 21, 20); still(() => window.__turn(1)); window.__put(p, 22, 20); out.herald.dodge = hurt(() => still(() => window.__turn(1))); out.herald.over = !e.fs.move && marks().length === 0;

    // Every one: a stun, a push, a death and a reload mid-move behave
    out.breaks = []; for (const m of champs(g)) {
        const at = ['sister_vesper', 'shattered_twin', 'glutton_prince'].includes(m.id) ? [21, 20] : [24, 20], bad = k => out.breaks.push([m.id, k]);
        set(m.id, at); window.__turn(1); if (!marks().length) bad('no marks'); g.applyStatus(e, 'stun', 1); if (hurt(() => still(() => window.__turn(1))) || marks().length) bad('stun');
        set(m.id, at); window.__turn(1); window.__put(e, 28, 28); if (hurt(() => still(() => window.__turn(1))) || marks().length) bad('push');
        set(m.id, at); window.__turn(1); window.__kill(e); if (marks().length) bad('death');
        set(m.id, at); window.__turn(1); const n = marks().length; e = window.__reload(); if (marks().length !== n || !e.fs.move) bad('reload');
        set(m.id, at); g.applyStatus(p, 'root', 3); window.__turn(1); if (marks().length) bad('rooted hero');
    }
    // Spawning: one named champion a floor, the rest as before; never swift; an epic or better falls
    g = window.__room({ biome: 'storm' }); g.level = 23; out.spawn = []; for (let i = 0; i < 60; i++) { g.enemies = []; g.spawnChampion(15, 15); g.spawnChampion(17, 15); out.spawn.push(g.enemies.map(k => [k.codexKey, k.affixes.join(), k.isChampion, k.elite, k.name])); }
    g.enemies = []; g.itemsOnGround = []; g.spawnChampion(15, 15); window.__kill(g.enemies[0]); out.drop = g.itemsOnGround.map(i => i.isRelic ? 'relic' : i.isGold ? 'gold' : i.rarity);
    const bests = []; for (const m of champs(g)) { g.textures.currentBiome = m.biome; g.enemies = []; g.spawnChampion(15, 15); bests.push(g.enemies[0].codexKey === m.id && g.enemies[0].hp > 0); } out.each = bests;
    const toasts = [], show = g.showLoreToast; g.showLoreToast = t => toasts.push(t); g.enemies = []; g.spawnChampion(15, 15); g.enemies[0].aware = true; for (const row of g.fog) row.fill(2); g.checkChampionTelegraph(); g.showLoreToast = show; out.toast = toasts;
    return out;
});
check('one champion for each of the ten biomes', r.count.length === 10 && new Set(r.count).size === 10, r.count);
check('Osric: a plus of spikes; a diagonal step is safe', r.osric.n === 9 && r.osric.on && r.osric.out === 0 && r.osric.stay > 0, r.osric);
check('Gorrund: a 3x3 blast two turns ahead that burns', r.gorrund.n === 9 && r.gorrund.wait === 2 && r.gorrund.early === 0 && r.gorrund.stay > 0 && r.gorrund.burn, r.gorrund);
check('Hrima: charges, leaves ice, charges again', r.hrima.on && r.hrima.at[0] === 17 && r.hrima.ice > 2 && r.hrima.again && r.hrima.dodge === 0 && r.hrima.over, r.hrima);
check('Undertow: drags and bites; off the line is safe', r.tow.on && r.tow.hurt > 0 && r.tow.at === 1 && r.tow.dodge === 0, r.tow);
check('Bramblewife: standing still is safe, stepping is not', r.bramble.n === 8 && !r.bramble.on && r.bramble.stay === 0 && r.bramble.moved > 0 && r.bramble.root, r.bramble);
check('Vesper: rays all round; between them is safe', r.vesper.on && r.vesper.n >= 40 && r.vesper.t1 === 0 && r.vesper.dodge === 0 && r.vesper.stay > 0, r.vesper);
check('The Twin: bursts, turns up beside you, reflects while gathering', r.twin.n === 8 && r.twin.glint && r.twin.block === 0 && r.twin.dodge === 0 && Math.max(Math.abs(r.twin.at[0] - 18), Math.abs(r.twin.at[1] - 20)) === 1 && r.twin.at[0] < 18 && r.twin.dim && r.twin.stunned, r.twin);
check('Thunderjaw: three bolts that miss a moving hero, then it is spent', r.jaw.a.length === 1 && r.jaw.seq[0] === 0 && r.jaw.seq[1] === '19,20' && r.jaw.seq[2] === 0 && r.jaw.seq[3] === '18,20' && r.jaw.seq[4] === 0 && r.jaw.seq[5] === '' && r.jaw.stun, r.jaw);
check('Glutton: a bite feeds it, 24% at most; beside it is safe', r.glut.n === 9 && r.glut.on && r.glut.stay > 0 && r.glut.hp === 580 && r.glut.cap === 740 && r.glut.dodge === 0 && r.glut.none === 500, r.glut);
check('Herald: a ring, then its middle', r.herald.n === 16 && r.herald.ring === 0 && r.herald.inner === 9 && r.herald.on && r.herald.dodge === 0 && r.herald.over, r.herald);
check('stun, push, death, reload and a rooted hero all behave', r.breaks.length === 0, r.breaks);
check('one named champion a floor, then ordinary ones; never swift', r.spawn.every(([a, b]) => a[0] === 'thunderjaw' && !/swift/.test(a[1]) && a[1] && a[2] && a[3] && b[0] !== 'thunderjaw' && /^Champion/.test(b[4])), r.spawn.slice(0, 3));
check('it drops a relic and at least an epic', r.drop.includes('relic') && r.drop.some(x => x === 'epic' || x === 'legendary'), r.drop);
check('each biome spawns its own', r.each.every(Boolean), r.each);
check('the warning names it and says what to do', r.toast.length === 1 && /Herald|Osric|Undertow|Nothing/.test(r.toast[0]) && r.toast[0].length > 25, r.toast);
await done();
