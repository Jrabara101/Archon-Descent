// Stage 4A Task 7: The Maw. Usage: node tests/guardianMaw.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const J = JSON.stringify;

const r = await page.evaluate(async () => {
    const out = {}; const ID = 'the_maw'; let g, b, p;
    const at = { boss: [20, 20], hero: [26, 20] };
    const F = 27; const lay = (...ts) => ts.forEach(([x, y]) => { g.map[y][x] = F; });
    out.arena = [0, 1, 2].map(() => { const f = window.__floorIn('flesh', 25); const boss = f.enemies.find(e => e.isBoss); const barrels = f.destructibles.filter(d => d.type === 'barrel');
        const beside = d => f.map.some((row, y) => row.some((t, x) => t === F && Math.max(Math.abs(x - d.x), Math.abs(y - d.y)) === 1));
        return { barrels: barrels.length, crates: f.destructibles.filter(d => d.type === 'crate').length, wick: barrels.filter(beside).length, under: f.map[boss.y][boss.x] === F, open: f.reachableTileSet(f.player.x, f.player.y).has(`${f.stairs.x},${f.stairs.y}`) }; });
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); out.mark = window.__marks().sort((a, c) => a[0] - c[0]).map(m => m[0]); let hp = p.hp; window.__turn(1); out.drag = { hero: [p.x, p.y], lost: hp - p.hp, over: !b.gs.move };
    ({ g, b, p } = window.__duel(ID, { ...at, hero: [24, 20] })); window.__turn(1); hp = p.hp; window.__turn(1); out.bite = { hero: [p.x, p.y], lost: hp - p.hp };
    ({ g, b, p } = window.__duel(ID, { ...at, hero: [21, 20] })); window.__turn(1); window.__put(p, 21, 21); hp = p.hp; window.__turn(1); out.beside = { hero: [p.x, p.y], lost: hp - p.hp };
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); window.__put(p, 26, 21); window.__turn(1); out.aside = [p.x, p.y];
    ({ g, b, p } = window.__duel(ID, { ...at, crates: [[22, 20]] })); const c0 = p.hp; window.__turn(2); out.crate = { hero: [p.x, p.y], lost: c0 - p.hp };
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); g.placeDestructible(23, 20, 'crate'); window.__turn(1); out.lateCrate = [p.x, p.y];
    ({ g, b, p } = window.__duel(ID, { ...at, hero: [30, 20] })); window.__turn(1); out.far = { marks: window.__marks().length };
    // Hero and companion in one line: nobody shares a tile
    ({ g, b, p } = window.__duel(ID, { ...at, hero: [25, 20] })); const w = window.__wolf(24, 20); window.__turn(1); window.__put(w, 24, 20); window.__put(p, 25, 20); const wh = w.hp; window.__turn(1); out.pair = { hero: [p.x, p.y], wolf: [w.x, w.y], wolfLost: wh - w.hp };
    ({ g, b, p } = window.__duel(ID, { ...at, hero: [12, 12] })); const w2 = window.__wolf(24, 20); g.getActiveLeader = () => w2; window.__turn(1); window.__put(w2, 24, 20); window.__turn(1); delete g.getActiveLeader; out.leader = [w2.x, w2.y];
    // The landing tile acts once
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); g.map[20][23] = 7; g.map[20][24] = 7; let n = 0; const eh = g.heroEnterHazard; g.heroEnterHazard = function (...a) { n++; return eh.apply(this, a); }; window.__turn(1); delete g.heroEnterHazard; out.landing = { n, hero: [p.x, p.y] };
    // Flesh: 2% a turn, 30% a fight; it walks to flesh within 3
    ({ g, b, p } = window.__duel(ID, { ...at, hp: 6000, cd: 99 })); lay([20, 20]); window.__turn(1); out.heal = b.hp; let healed = 200; b.hp = 5100; for (let i = 0; i < 40; i++) { const was = b.hp; window.__turn(1); healed += Math.max(0, b.hp - was); b.hp = 5100; if (g.map[b.y][b.x] !== F) window.__put(b, 20, 20); } out.cap = healed;
    ({ g, b, p } = window.__duel(ID, { ...at, hp: 6000, cd: 99, hero: [28, 20] })); lay([18, 20]); window.__turn(2); out.seek = [b.x, b.y];
    // A barrel lights its patch
    ({ g, b, p } = window.__duel(ID, { ...at, hp: 6000, cd: 99, crates: [[22, 21, 'barrel']] })); lay([20, 20], [21, 20], [21, 21], [20, 21]); window.__turn(1); g.breakDestructibleAt(22, 21, p); window.__turn(1); const ex = b.exposed; window.__turn(4); out.burn = { exposed: ex, left: window.__tiles(F).length };
    ({ g, b, p } = window.__duel('rime_warden', { ...at, hp: 6000, cd: 99 })); lay([20, 20]); window.__turn(1); out.others = b.hp;
    // Every second signature spits flesh; never more than 40 of its own
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(2); const one = window.__tiles(F).length; b.gs.cd = 1; window.__put(p, b.x + 6, b.y); window.__turn(2); out.spit = { one, two: window.__tiles(F).length, under: g.map[b.y][b.x] === F };
    out.max = 0; b.phase = 2; b.hp = 4000; for (let i = 0; i < 80; i++) { if (i % 3 === 0) { window.__put(p, 12 + (i * 5) % 17, 12 + (i * 7) % 17); if (p.x === b.x && p.y === b.y) p.x++; } b.gs.cd = Math.min(b.gs.cd, 1); window.__turn(1); out.max = Math.max(out.max, window.__tiles(F).length); }
    ({ g, b, p } = window.__duel(ID, { ...at, hero: [27, 20], phase: 2, hp: 4000 })); window.__turn(2); out.two = { hero: [p.x, p.y], flesh: window.__tiles(F).length };
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); b = window.__reload(); p = g.player; window.__turn(1); out.save = [p.x, p.y];
    return out;
});
check('the arena has four barrels, flesh beside at least two, flesh under it, and open stairs', r.arena.every(a => a.barrels === 4 && a.crates === 6 && a.wick >= 2 && a.under && a.open), r.arena);
check('the pull is marked first, then drags 3 tiles', J(r.mark) === J([21, 22, 23, 24, 25, 26]) && J(r.drag.hero) === J([23, 20]) && r.drag.lost === 0 && r.drag.over, r);
check('whoever ends beside it is bitten', J(r.bite.hero) === J([21, 20]) && r.bite.lost > 0, r.bite);
check('a step off the line saves you, even right beside it', J(r.aside) === J([26, 21]) && J(r.beside.hero) === J([21, 21]) && r.beside.lost === 0, r);
check('a crate in between blocks it, before or after the mark', J(r.crate.hero) === J([26, 20]) && r.crate.lost === 0 && J(r.lateCrate) === J([26, 20]), r);
check('out of reach, it does not inhale', r.far.marks === 0, r.far);
check('hero and companion are never dragged onto one tile', J(r.pair.wolf) === J([21, 20]) && J(r.pair.hero) === J([22, 20]) && r.pair.wolfLost > 0, r.pair);
check('a leading companion is dragged too', J(r.leader) === J([21, 20]), r.leader);
check('the landing tile acts once', r.landing.n === 1 && J(r.landing.hero) === J([23, 20]), r.landing);
check('flesh heals it 2% a turn, 30% at most', r.heal === 6200 && r.cap === 3000, r);
check('wounded, it goes to flesh within 3 tiles', J(r.seek) === J([18, 20]), r.seek);
check('a barrel burns its patch and leaves it exposed 3', r.burn.exposed === 3 && r.burn.left === 0, r.burn);
check('other guardians do not heal on flesh', r.others === 6000, r.others);
check('every second signature spits 6 flesh beneath it', r.spit.one === 0 && r.spit.two === 6 && r.spit.under, r.spit);
check('never more than 40 flesh of its own', r.max > 6 && r.max <= 40, r.max);
check('phase 2 drags 5 and leaves flesh along the way', J(r.two.hero) === J([22, 20]) && r.two.flesh >= 4, r.two);
check('saved mid-inhale: the pull still comes', J(r.save) === J([23, 20]), r.save);
await done();
