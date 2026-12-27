// Stage 4A Task 6: the Storm Herald. Usage: node tests/guardianStorm.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const J = JSON.stringify;

const r = await page.evaluate(async () => {
    const { safeStepExists } = await import('/src/game/guardians/shared.js');
    const out = {}; const ID = 'storm_herald'; let g, b, p;
    const area = (f) => { for (let y = 15; y <= 25; y++) for (let x = 13; x <= 23; x++) f(x, y); };
    const shape = keys => { const M = new Set(keys); const lines = (a, c) => { let full = true; for (let i = 0; i < 11; i++) { const l = []; for (let j = 0; j < 11; j++) l.push(M.has(a ? `${13 + j},${15 + i}` : `${13 + i},${15 + j}`)); if (l.some(v => v !== l[0])) full = false; } return full; }; return lines(true) ? 'rows' : lines(false) ? 'columns' : 'checkers'; };
    const keys = () => window.__marks().map(m => m.join(','));
    out.shapes = []; out.unsafe = []; out.inside = true; out.hero = true; out.inverse = [];
    for (let n = 0; n < 3; n++) {
        ({ g, b, p } = window.__duel(ID, { hp: 4000, phase: 2 })); b.gs.n = n; window.__turn(1); const first = keys(); out.shapes.push([shape(first), first.length]);
        out.hero = out.hero && first.includes('18,20'); out.turns = g.telegraphs[0].turnsLeft; out.dmg = g.telegraphs[0].dmg;
        const danger = new Set(first); area((x, y) => { p.x = x; p.y = y; if (!safeStepExists(g, p, danger)) out.unsafe.push([n, x, y]); });
        window.__put(p, 11, 11); window.__turn(2); const second = keys(); const dang2 = new Set(second); area((x, y) => { p.x = x; p.y = y; if (!danger.has(`${x},${y}`) && !safeStepExists(g, p, dang2)) out.unsafe.push([n, x, y, 'inverse']); });
        out.inverse.push(second.length + first.length === 121 && second.every(k => !danger.has(k)));
    }
    // Phase 1 timeline
    ({ g, b, p } = window.__duel(ID)); const line = []; for (let i = 0; i < 3; i++) { const hp = p.hp; window.__turn(1); line.push([hp - p.hp > 0, window.__marks().length > 0]); } out.line = line; out.spent = { stun: window.__stunLeft(b), exposed: b.exposed, move: b.gs.move, cd: b.gs.cd };
    const was = [b.x, b.y]; window.__turn(1); out.spent.still = b.x === was[0] && b.y === was[1];
    // Phase 2: the opposite set strikes a turn later, then it is spent
    ({ g, b, p } = window.__duel(ID, { hp: 4000, phase: 2 })); window.__turn(3); const mid = { stun: window.__stunLeft(b), marks: window.__marks().length }; window.__turn(1); out.two = { mid, stun: window.__stunLeft(b), exposed: b.exposed, marks: window.__marks().length };
    // Walls, crates and the stairs are never marked; a hero with no way out is spared
    const rows = window.__open.slice(); rows[10] = '.....S...............'; ({ g, b, p } = window.__duel(ID, { rows, crates: [[17, 20]] })); window.__turn(1); out.skip = { stairs: keys().includes('15,20'), crate: keys().includes('17,20') };
    const lane = ['.....................']; const box = []; for (let n = 0; n < 3; n++) { ({ g, b, p } = window.__duel(ID, { rows: lane, hero: [10, 10], boss: [28, 10] })); b.gs.n = n; window.__turn(1); box.push(safeStepExists(g, p, new Set(keys()))); } out.box = box;
    ({ g, b, p } = window.__duel(ID)); window.__turn(2); b = window.__reload(); p = g.player; const s0 = p.hp; window.__turn(1); out.save = { lost: s0 - p.hp, exposed: b.exposed };
    return out;
});
check('rows, columns and checkers in turn, always under the target', J(r.shapes.map(s => s[0])) === J(['rows', 'columns', 'checkers']) && r.hero, r.shapes);
check('two turns of warning at 1.5x attack', r.turns === 2 && r.dmg === 150, r);
check('there is a safe step from every tile, for every pattern and its opposite', r.unsafe.length === 0, r.unsafe);
check('phase 2 warns exactly the opposite tiles', r.inverse.every(Boolean), r.inverse);
check('it strikes on the third turn only', J(r.line) === J([[false, true], [false, true], [true, false]]), r.line);
check('then it is spent: stunned 1, exposed 3', r.spent.stun === 1 && r.spent.exposed === 3 && !r.spent.move && r.spent.cd === 7 && r.spent.still, r.spent);
check('phase 2 is spent only after the second strike', r.two.mid.stun === 0 && r.two.mid.marks > 0 && r.two.stun === 1 && r.two.exposed === 3 && r.two.marks === 0, r.two);
check('the stairs and solid tiles are never marked', !r.skip.stairs && !r.skip.crate, r.skip);
check('a cornered hero always has a safe tile', r.box.every(Boolean), r.box);
check('saved between the warning turns: strikes once on time', r.save.lost > 0 && r.save.exposed === 3, r.save);
await done();
