// Stage 4A final review: haste, a guardian dying as its own attack lands, the ring after death,
// charge arrows, and a companion in the lead. Usage: node tests/guardianReview.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const J = JSON.stringify;

const r = await page.evaluate(async () => {
    const { safeStepExists } = await import('/src/game/guardians/shared.js');
    const out = {}; let g, b, p;
    // Haste skips an enemy phase (0.3 < 0.5): the marks run out, so the Maw must mark its line again
    ({ g, b, p } = window.__duel('the_maw', { boss: [20, 20], hero: [24, 20] })); window.__turn(1); p.hasteTurns = 9; window.__turn(1, 0.3); const gone = window.__marks().length; const hp = p.hp;
    window.__turn(1); out.haste = { gone, lost: hp - p.hp, at: [p.x, p.y], marks: window.__marks().length }; window.__turn(1); out.haste.then = [p.x, p.y];
    // The hero's shield shatters under the blow and kills the guardian
    const fell = {}; for (const id of ['storm_herald', 'fallen_saint', 'rime_warden', 'prism_tyrant', 'slam']) {
        ({ g, b, p } = window.__duel(id === 'slam' ? 'storm_herald' : id, { boss: [21, 20], hero: [18, 20], cd: id === 'slam' ? 99 : 1 }));
        if (id === 'slam') { for (const x of [18, 19, 17]) g.telegraphs.push({ x, y: 20, turnsLeft: 1, dmg: 50, source: b.name, clean: true }); } else window.__turn(id === 'storm_herald' || id === 'rime_warden' ? 2 : 1);
        let hits = 0; const dp = g.damagePlayer; g.damagePlayer = function (...a) { hits++; const v = dp.apply(this, a); b.hp = 0; this.checkEnemyDeaths(); return v; };
        try { window.__turn(1); fell[id] = { hits, left: g.telegraphs.length, dead: b.dying, world: !!g.worldPhase }; } catch (e) { fell[id] = String(e).slice(0, 80); } finally { delete g.damagePlayer; g.worldPhase = false; }
    }
    out.fell = fell;
    // The Ascension ring dies with the guardian
    ({ g, b, p } = window.__duel('storm_herald', { hero: [22, 20], hp: 2000, phase: 2, cd: 99 })); g.ascensionTier = 2; for (let i = 0; i < 4 && !g.telegraphs.length; i++) window.__turn(1, 0.36); const ring = g.telegraphs.length; b.hp = 0; g.checkEnemyDeaths(); out.ring = { ring, phase: b.phase, left: g.telegraphs.length }; g.ascensionTier = 0;
    // Charge marks carry their direction
    ({ g, b, p } = window.__duel('rime_warden')); window.__turn(2); out.arrow = g.telegraphs.length > 0 && g.telegraphs.every(t => t.dx === -1 && t.dy === 0);
    // A companion in the lead gets a safe step too
    out.lead = []; for (let n = 0; n < 3; n++) { ({ g, b, p } = window.__duel('storm_herald', { rows: ['.....................'], hero: [30, 10], boss: [16, 10] })); const w = window.__wolf(10, 10); g.getActiveLeader = () => w; b.gs.n = n; window.__turn(1); out.lead.push([window.__marks().length > 0, safeStepExists(g, w, new Set(window.__marks().map(m => m.join(','))))]); delete g.getActiveLeader; }
    ({ g, b, p } = window.__duel('rime_warden', { rows: ['.....................'], hero: [30, 10], boss: [18, 10] })); const w = window.__wolf(10, 10); g.getActiveLeader = () => w; window.__turn(2); out.rimeLead = window.__marks().length === 0 || safeStepExists(g, w, new Set(window.__marks().map(m => m.join(',')))); delete g.getActiveLeader;
    return out;
});
check('haste: the Maw never pulls without a mark showing; it marks again first', r.haste.gone === 0 && r.haste.lost === 0 && J(r.haste.at) === J([24, 20]) && r.haste.marks > 0 && J(r.haste.then) === J([21, 20]), r.haste);
check('a guardian killed by its own blow ends the turn cleanly', Object.values(r.fell).every(f => f.hits === 1 && f.left === 0 && f.dead && !f.world), r.fell);
check('the ring attack vanishes with its guardian', r.ring.ring > 0 && r.ring.phase === 3 && r.ring.left === 0, r.ring);
check('charge arrows know which way the charge goes', r.arrow, r);
check('a leading companion always has a safe step from the storm', r.lead.every(l => l[0] && l[1]), r.lead);
check('and from the charge', r.rimeLead, r);
await done();
