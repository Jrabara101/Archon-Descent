// Stage 4A Task 5: the Prism Tyrant. Usage: node tests/guardianPrism.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const J = JSON.stringify;

const r = await page.evaluate(async () => {
    const { safeStepExists } = await import('/src/game/guardians/shared.js');
    const out = {}; const ID = 'prism_tyrant'; let g, b, p;
    const X = [[20, 14, 'crystal'], [20, 26, 'crystal'], [24, 12, 'crystal']];
    const at = { boss: [28, 20], hero: [14, 20], crates: X };
    const path = c => [...g.traceLine(28, 20, c[0], c[1]).slice(0, -1), ...g.traceLine(c[0], c[1], 14, 20)].map(t => `${t.x},${t.y}`);
    const marks = () => window.__marks().map(m => m.join(',')).sort();
    const live = () => g.crystals().length;
    out.arena = [0, 1, 2].map(() => { const f = window.__floorIn('prism', 20); return { crystals: f.crystals().length, crates: f.destructibles.filter(d => d.type === 'crate').length, open: f.reachableTileSet(f.player.x, f.player.y).has(`${f.stairs.x},${f.stairs.y}`) }; });
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); const want = [...new Set(X.flatMap(path))].sort(); out.volley = { same: JSON.stringify(marks()) === JSON.stringify(want), n: marks().length, dmg: g.telegraphs[0].dmg, safe: safeStepExists(g, p, new Set(marks())) };
    // Where three paths cross, one hit
    let hits = 0; const dp = g.damagePlayer; g.damagePlayer = function (...a) { hits++; return dp.apply(this, a); }; window.__turn(1); delete g.damagePlayer; out.once = { hits, over: !b.gs.move, cd: b.gs.cd };
    // A broken crystal takes only its own path with it
    const breakOne = tile => { ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); const mine = path(X[0]), other = new Set([...path(X[1]), ...path(X[2])]); const pickFrom = tile === 'mine' ? mine.filter(k => !other.has(k)) : path(X[1]).filter(k => !mine.includes(k)); const [x, y] = pickFrom[2].split(',').map(Number); window.__put(p, x, y); g.breakDestructibleAt(20, 14, null); const hp = p.hp; window.__turn(1); return hp - p.hp; };
    out.broken = { mine: breakOne('mine'), other: breakOne('other') };
    // No crystals: a straight shot, exposed until three grow back
    ({ g, b, p } = window.__duel(ID, { ...at, crates: [] })); window.__turn(1); out.straight = { n: marks().length, row: window.__marks().every(m => m[1] === 20), exposed: b.exposed > 0 };
    const seen = []; for (let i = 0; i < 8; i++) { window.__turn(1); seen.push([live(), b.exposed > 0]); } out.regrow = seen;
    // Half health: topped up to six, five shots
    ({ g, b, p } = window.__duel(ID, { ...at, hp: 4000 })); window.__turn(1); out.half = { crystals: live(), phase: b.phase };
    const many = [[20, 14], [20, 26], [24, 12], [24, 28], [28, 12], [28, 28]].map(c => [...c, 'crystal']);
    ({ g, b, p } = window.__duel(ID, { ...at, hp: 4000, phase: 2, crates: many })); window.__turn(1); out.five = b.gs.move.shots.length; out.fiveSafe = safeStepExists(g, p, new Set(marks()));
    // A ranger can still bounce shots back
    ({ g, b, p } = window.__duel(ID, { ...at, cls: 'ranger', hero: [22, 20], boss: [26, 20], cd: 99, crates: [[24, 20], [24, 18, 'crystal']] })); g.foeVisible = () => true; out.bounce = g.shotPath(p, b, g.getShotRange()).via; delete g.foeVisible;
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); const n = marks().length; b = window.__reload(); p = g.player; const s0 = p.hp; const kept = marks().length; window.__turn(1); out.save = { n, kept, lost: s0 - p.hp };
    return out;
});
check('the arena has six crystals and four crates, and the stairs can be reached', r.arena.every(a => a.crystals === 6 && a.crates === 4 && a.open), r.arena);
check('the marks are the whole path of each shot, at 1.2x attack, with a safe step', r.volley.same && r.volley.n > 20 && r.volley.dmg === 120 && r.volley.safe, r.volley);
check('crossing paths hit once', r.once.hits === 1 && r.once.over && r.once.cd === 5, r.once);
check('breaking a crystal cancels its shot and no other', r.broken.mine === 0 && r.broken.other > 0, r.broken);
check('with no crystals it fires straight and is exposed', r.straight.n === 14 && r.straight.row && r.straight.exposed, r.straight);
check('three crystals grow back after 6 turns and end it', J(r.regrow.slice(0, 6).map(s => s[0])) === J([0, 0, 0, 0, 0, 3]) && r.regrow.slice(0, 5).every(s => s[1]) && !r.regrow[5][1], r.regrow);
check('half health tops the crystals up to six', r.half.crystals === 6 && r.half.phase === 2, r.half);
check('phase 2 fires up to five shots, with a safe step', r.five === 5 && r.fiveSafe, r);
check('the hero can bounce a shot back at it', !!r.bounce, r.bounce);
check('saved mid-volley: it hits once', r.save.kept === r.save.n && r.save.lost > 0, r.save);
await done();
