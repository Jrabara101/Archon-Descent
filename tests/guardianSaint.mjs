// Stage 4A Task 4: The Fallen Saint. Usage: node tests/guardianSaint.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const J = JSON.stringify;

const r = await page.evaluate(async () => {
    const { safeStepExists } = await import('/src/game/guardians/shared.js');
    const out = {}; const ID = 'fallen_saint'; let g, b, p;
    const at = { boss: [20, 20], hero: [24, 20] };
    const kindOf = m => (!m.length ? '-' : m.every(([x, y]) => x === 20 || y === 20) ? 'straight' : m.every(([x, y]) => Math.abs(x - 20) === Math.abs(y - 20)) ? 'diagonal' : 'mixed');
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); let m = window.__marks(); out.first = { n: m.length, kind: kindOf(m), dmg: g.telegraphs[0].dmg };
    const hp = p.hp; window.__turn(1); out.burnt = { lost: hp - p.hp, burning: g.hasStatus(p, 'burn') };
    // The whole sweep, turn by turn, with the hero out of the way
    const sweep = phase => { ({ g, b, p } = window.__duel(ID, { ...at, phase, hp: phase === 2 ? 4000 : 10000 })); window.__put(p, 13, 11); const seen = []; for (let i = 0; i < 12 && !(i && !b.gs.move); i++) { window.__turn(1); seen.push(kindOf(window.__marks())); } return { seen, at: [b.x, b.y], lost: 100000 - p.hp, cd: b.gs.cd }; };
    out.one = sweep(1); out.two = sweep(2);
    // Beside it, you still take ordinary blows while it sweeps
    ({ g, b, p } = window.__duel(ID, { ...at, hero: [21, 21] })); let blows = 0; const dp = g.damagePlayer; g.damagePlayer = function (...a) { blows++; return dp.apply(this, a); }; window.__turn(2); delete g.damagePlayer; out.beside = { blows, at: [b.x, b.y] };
    // A crate shades what is behind it
    ({ g, b, p } = window.__duel(ID, { ...at, crates: [[22, 20]] })); window.__turn(1); m = window.__marks(); const sh = p.hp; window.__turn(1); out.shade = { n: m.length, behind: m.some(([x, y]) => y === 20 && x >= 22), lost: sh - p.hp };
    // A safe step from every tile within 8, for both sets
    const unsafe = []; for (const diag of [0, 1]) {
        ({ g, b, p } = window.__duel(ID, { ...at, phase: 2, hp: 4000 })); window.__put(p, 13, 11); window.__turn(1 + diag); const danger = new Set(window.__marks().map(t => t.join(',')));
        for (let y = 12; y <= 28; y++) for (let x = 12; x <= 28; x++) { if (x === 20 && y === 20) continue; p.x = x; p.y = y; if (!safeStepExists(g, p, danger)) unsafe.push([diag, x, y]); }
    }
    out.unsafe = unsafe;
    ({ g, b, p } = window.__duel(ID, at)); window.__turn(1); b = window.__reload(); p = g.player; const l0 = p.hp; window.__turn(1); const l1 = l0 - p.hp; window.__put(p, 13, 11); p.statuses = []; window.__turn(1); out.save = { lost: l1, next: kindOf(window.__marks()) };
    return out;
});
check('the first set is four straight arms to the walls at 1.2x attack', r.first.n === 40 && r.first.kind === 'straight' && r.first.dmg === 120, r.first);
check('it burns whoever stays in it', r.burnt.lost > 0 && r.burnt.burning, r.burnt);
check('phase 1: three sets, one every other turn, turning each time', J(r.one.seen) === J(['straight', '-', 'diagonal', '-', 'straight', '-']) && r.one.lost === 0 && r.one.cd === 10, r.one);
check('phase 2: five sets, each warned as the last one burns', J(r.two.seen) === J(['straight', 'diagonal', 'straight', 'diagonal', 'straight', '-']) && r.two.cd === 8, r.two);
check('it stands still for the whole sweep', J(r.one.at) === J([20, 20]) && J(r.two.at) === J([20, 20]), r);
check('it still strikes whoever stands beside it, without moving', r.beside.blows === 2 && J(r.beside.at) === J([20, 20]), r.beside);
check('a crate shades the tiles behind it', r.shade.n === 31 && !r.shade.behind && r.shade.lost === 0, r.shade);
check('there is a safe step from every tile within 8', r.unsafe.length === 0, r.unsafe);
check('saved mid-sweep: the warned set burns once and the sweep goes on', r.save.lost > 0 && r.save.next === 'diagonal', r.save);
await done();
