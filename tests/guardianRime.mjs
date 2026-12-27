// Stage 4A Task 2: the Rime Warden. Usage: node tests/guardianRime.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const J = JSON.stringify;

const r = await page.evaluate(() => {
    const out = {}; const ID = 'rime_warden'; let g, b, p;
    ({ g, b, p } = window.__duel(ID)); window.__turn(1);
    const ice = window.__tiles(19); out.ice = { n: ice.length, band: ice.every(([x, y]) => x >= 16 && x <= 27 && y >= 19 && y <= 21), under: ice.some(([x, y]) => x === p.x && y === p.y), marks: window.__marks().length };
    window.__turn(1); const marks = window.__marks(); out.warn = { n: marks.length, line: marks.every(([x, y]) => y === 20 && x >= 16 && x <= 27), dmg: Math.max(...g.telegraphs.map(t => t.dmg)), at: [b.x, b.y] };
    const hp = p.hp; window.__turn(1); out.hit = { lost: hp - p.hp, hero: [p.x, p.y], boss: [b.x, b.y], stun: window.__stunLeft(b), exposed: b.exposed || 0, marks: window.__marks().length };
    ({ g, b, p } = window.__duel(ID, { hero: [14, 20], boss: [20, 20] })); window.__turn(2); window.__put(p, 14, 17); window.__turn(1); out.wall = { boss: [b.x, b.y], stun: window.__stunLeft(b), exposed: b.exposed || 0 };
    // Step aside
    ({ g, b, p } = window.__duel(ID)); window.__turn(2); window.__put(p, 18, 19); const hp2 = p.hp; window.__turn(1); out.aside = { lost: hp2 - p.hp, hero: [p.x, p.y], boss: b.x };
    // A pillar behind the hero
    for (const [k, type] of [['pillar', 'crate'], ['barrel', 'barrel']]) {
        ({ g, b, p } = window.__duel(ID, { crates: [[17, 20, type]] })); window.__turn(2); const far = Math.min(...window.__marks().map(m => m[0])); window.__put(p, 18, 17); window.__turn(1);
        out[k] = { far, boss: [b.x, b.y], tile: g.map[20][17], left: g.destructibles.length, stun: window.__stunLeft(b), exposed: b.exposed, hurt: b.hp < 10000 };
    }
    // Phase 2: a second charge straight after the wall, none after a pillar, and only one more
    ({ g, b, p } = window.__duel(ID, { hp: 4000, phase: 2 })); window.__turn(2); window.__put(p, 18, 17); window.__turn(1); out.again = { marks: window.__marks().length, stun: window.__stunLeft(b), move: !!b.gs.move };
    const from = [b.x, b.y]; window.__turn(1); out.again.moved = b.x !== from[0] || b.y !== from[1]; out.again.over = !b.gs.move && window.__marks().length === 0; out.again.cd = b.gs.cd;
    ({ g, b, p } = window.__duel(ID, { hp: 4000, phase: 2, crates: [[17, 20]] })); window.__turn(2); window.__put(p, 18, 17); window.__turn(1); out.noAgain = { marks: window.__marks().length, exposed: b.exposed, move: b.gs.move };
    // Hero, follower and a leading companion are all shoved off the line, one to a tile
    ({ g, b, p } = window.__duel(ID)); const w = window.__wolf(17, 20); window.__turn(2); window.__put(p, 18, 20); window.__put(w, 17, 20); const wh = w.hp; window.__turn(1);
    out.party = { hero: [p.x, p.y], wolf: [w.x, w.y], boss: b.x, wolfLost: wh - w.hp };
    ({ g, b, p } = window.__duel(ID)); const w2 = window.__wolf(18, 20); window.__put(p, 14, 25); g.getActiveLeader = () => w2; window.__turn(2); window.__put(w2, 18, 20); const lh = w2.hp; window.__turn(1); delete g.getActiveLeader;
    out.leader = { wolf: [w2.x, w2.y], lost: lh - w2.hp, boss: b.x };
    // No room to be shoved: the Warden stops short and never shares a tile
    const lane = ['#'.repeat(21), '.'.repeat(21), '#'.repeat(21)]; ({ g, b, p } = window.__duel(ID, { rows: lane, hero: [18, 11], boss: [28, 11] })); window.__turn(6);
    out.lane = { hero: [p.x, p.y], boss: [b.x, b.y] };
    // Ice cap over a long fight
    ({ g, b, p } = window.__duel(ID)); out.cap = 0; for (let i = 0; i < 60; i++) { window.__put(p, 12 + (i * 7) % 17, 12 + (i * 5) % 17); b.statuses = []; window.__turn(1); out.cap = Math.max(out.cap, window.__tiles(19).length); }
    // Saved between the warning and the charge
    ({ g, b, p } = window.__duel(ID)); window.__turn(2); b = window.__reload(); p = g.player; const sh = p.hp; window.__turn(1); const l1 = sh - p.hp; out.save = { lost: l1, boss: b.x };
    // Stunned in answer to the warning: no hit, no charge
    ({ g, b, p } = window.__duel(ID)); window.__turn(2); g.applyStatus(b, 'stun', 1); const s0 = p.hp; window.__turn(1); out.stunned = { lost: s0 - p.hp, boss: b.x, marks: window.__marks().length };
    return out;
});
check('turn 1 freezes a band 3 wide and 12 long, never under the hero', r.ice.n === 35 && r.ice.band && !r.ice.under && r.ice.marks === 0, r.ice);
check('turn 2 marks the whole charge, 12 tiles, at 1.5x attack', r.warn.n === 12 && r.warn.line && r.warn.dmg === 150 && J(r.warn.at) === J([28, 20]), r.warn);
check('turn 3 hits, shoves the hero aside and slides to the end of the marks', r.hit.lost > 0 && r.hit.hero[0] === 18 && Math.abs(r.hit.hero[1] - 20) === 1 && J(r.hit.boss) === J([16, 20]) && r.hit.stun === 0 && !r.hit.exposed && r.hit.marks === 0, r.hit);
check('a wall inside the charge stuns it 1', J(r.wall.boss) === J([10, 20]) && r.wall.stun === 1 && !r.wall.exposed, r.wall);
check('one step aside avoids it all', r.aside.lost === 0 && J(r.aside.hero) === J([18, 19]) && r.aside.boss === 16, r.aside);
check('a crate stops it: shattered, stunned 2, exposed 3', r.pillar.far === 18 && J(r.pillar.boss) === J([18, 20]) && r.pillar.tile === 1 && r.pillar.left === 0 && r.pillar.stun === 2 && r.pillar.exposed === 3, r.pillar);
check('a barrel stops it too, and blows up in its face', r.barrel.stun === 2 && r.barrel.exposed === 3 && r.barrel.hurt, r.barrel);
check('phase 2 charges once more at once after a miss', r.again.marks > 0 && r.again.stun === 0 && r.again.move && r.again.moved && r.again.over && r.again.cd === 5, r.again);
check('phase 2: a pillar ends it', r.noAgain.marks === 0 && r.noAgain.exposed === 3 && !r.noAgain.move, r.noAgain);
check('hero and follower are shoved to different tiles', r.party.hero[1] !== 20 && r.party.wolf[1] !== 20 && J(r.party.hero) !== J(r.party.wolf) && r.party.wolfLost > 0 && r.party.boss === 16, r.party);
check('a leading companion is hit and shoved', r.leader.lost > 0 && r.leader.wolf[1] !== 20 && r.leader.boss === 16, r.leader);
check('in a narrow lane the Warden never lands on the hero', J(r.lane.hero) !== J(r.lane.boss), r.lane);
check('never more than 40 ice tiles', r.cap > 0 && r.cap <= 40, r.cap);
check('saved mid-warning: hits once and charges', r.save.lost > 0 && r.save.boss === 16, r.save);
check('a stun in answer to the warning stops the hit', r.stunned.lost === 0 && r.stunned.boss === 28 && r.stunned.marks === 0, r.stunned);
await done();
