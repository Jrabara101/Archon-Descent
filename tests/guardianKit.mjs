// Stage 4A Task 1: the guardian framework, with a stub move in place of a real signature.
// Usage: node tests/guardianKit.mjs [url]   (default http://localhost:5174/)
import { openGame } from './arenaKit.mjs';
const { page, check, done } = await openGame(process.argv[2]);
const J = JSON.stringify;

// The four old guardians fight exactly as they did before this stage (recorded on b3bb830)
const OLD = { 5: ['bone_colossus', '723a7654'], 10: ['molten_behemoth', '9318f5ba'], 15: ['tidemother', 'e4e0f46a'], 20: ['void_archon_prime', 'df5fe145'] };
const old = await page.evaluate(() => {
    const g = window.game, out = {};
    // Set the alternates aside, so nothing rolls for them and the recorded dice still line up
    const alts = g.guardianRegistry().filter(m => m.alt).map(m => [m, m.biome]); for (const [m] of alts) m.biome = null;
    for (const lv of [5, 10, 15, 20]) {
        g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; g.biomePath = null; g.level = lv;
        let s = 12345 + lv; const R = Math.random; Math.random = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
        let h = 5381; const mix = v => { for (const c of String(v)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; };
        try {
            g.generateLevel(); g.ui.closeAllModals(); g.allies = []; const b = g.enemies.find(e => e.isBoss); g.player.x = b.x; g.player.y = b.y + 3;
            for (let t = 0; t < 60; t++) {
                g.player.hp = g.player.maxHp = 1e6; g.player.statuses = []; if (t === 25) b.hp = Math.floor(b.maxHp * 0.45); g.postTurnSystems();
                mix([b.x, b.y, b.hp, b.phase, g.telegraphs.map(q => [q.x, q.y, q.turnsLeft, Math.round(q.dmg)]).join(';'), g.enemies.length, 1e6 - g.player.hp, s].join('|'));
            }
            out[lv] = [b.codexKey, h.toString(16)];
        } finally { Math.random = R; }
    }
    for (const [m, b] of alts) m.biome = b;
    return out;
});
check('the four old guardians fight exactly as before', J(old) === J(OLD), old);

await page.evaluate(() => {
    const g = window.game;
    // A blank arena with one guardian whose signature is a stub: warn one tile, then finish
    window.__stub = (dmg = 100) => {
        const m = g.guardianRegistry()[0];
        window.__saved = window.__saved || { ...m };
        Object.assign(m, {
            every: [4, 2],
            start(gm, b, t) { window.__calls.push('start'); b.gs.move = { n: 0, x: t.x, y: t.y }; gm.warn(t.x, t.y, { dmg, source: b.name, kind: 'charge' }); return true; },
            step(gm, b) { window.__calls.push('step'); b.gs.move = null; return true; },
            onHalf() { window.__calls.push('half'); }, onDeath() { window.__calls.push('death'); }, arena: undefined,
        });
        window.__calls = [];
        window.__map(Array.from({ length: 21 }, () => '.'.repeat(21))); g.isBossArena = true;
        g.player.x = 15; g.player.y = 15; g.textures.setBiome?.(m.biome); g.enemies = [];
        const b = window.__foe(25, 15, { isBoss: true, phase: 1, ai: 'telegraph', codexKey: m.id, name: m.name, hp: 10000, maxHp: 10000, gs: { cd: 3, healed: 0, n: 0 } });
        return { g, b, m };
    };
    window.__turn = (n = 1) => { for (let i = 0; i < n; i++) window.__rand(0.99, () => g.postTurnSystems()); };
});

const r = await page.evaluate(() => {
    const out = {}; let { g, b } = window.__stub();
    const logs = window.__logs(() => { window.__turn(2); out.before = window.__calls.slice(); window.__turn(1); out.third = window.__calls.slice(); out.warned = g.telegraphs.length; window.__turn(20); });
    out.cycle = window.__calls.join(' '); out.hints = logs.filter(l => l === g.guardianRegistry()[0].hint).length;
    // A stun cancels the move and its warnings, and restarts the countdown
    ({ g, b } = window.__stub()); window.__turn(3); const had = g.telegraphs.length; g.applyStatus(b, 'stun', 1); window.__turn(0);
    const hp = g.player.hp; g.player.x = 5 + 10; g.processEnemyAI(); out.stun = { had, left: g.telegraphs.length, move: b.gs.move, cd: b.gs.cd };
    // Death removes the warnings
    ({ g, b } = window.__stub()); window.__turn(3); b.hp = 0; g.checkEnemyDeaths(); out.death = { left: g.telegraphs.length, calls: window.__calls.includes('death') };
    // Healing stops at 30% of max HP over the fight
    ({ g, b } = window.__stub()); b.hp = 1000; let healed = 0; for (let i = 0; i < 20; i++) healed += g.guardianHeal(b, 400); out.heal = { healed, hp: b.hp };
    b.gs.healed = 0; b.hp = b.maxHp - 10; out.healFull = g.guardianHeal(b, 400);
    // Exposed: 25% more damage while it lasts
    ({ g, b } = window.__stub()); const hit = () => window.__rand(0.5, () => g.applyDamageToEnemy(b, 1000)); const base = hit(); b.exposed = 3; out.expose = { ratio: hit() / base, turns: [] };
    for (let i = 0; i < 4; i++) { out.expose.turns.push(b.exposed || 0); g.processEnemyAI(); }
    // Half health: once, no minions
    ({ g, b } = window.__stub()); b.hp = 4000; window.__turn(12); out.half = { calls: window.__calls.filter(c => c === 'half').length, foes: g.enemies.length, phase: b.phase };
    // A catch-up turn never advances a move
    ({ g, b } = window.__stub()); window.__turn(3); const n = window.__calls.length; g.processEnemyAI(false); g.processEnemyAI(false); out.catchUp = window.__calls.length - n;
    // Marks: overlapping warnings hit once; dmg 0 never hits; a warning lasts as long as it says
    ({ g, b } = window.__stub()); b.gs.cd = 99; b.x = 30; const p = g.player; g.warn(p.x, p.y, { dmg: 100, kind: 'storm' }); g.warn(p.x, p.y, { dmg: 100, kind: 'storm' }); out.dedupe = g.telegraphs.length;
    let hits = 0; const dp = g.damagePlayer; g.damagePlayer = function (...a) { hits++; return dp.apply(this, a); };
    window.__turn(1); out.once = hits; hits = 0; g.warn(p.x, p.y, { dmg: 0, kind: 'pull' }); window.__turn(1); out.zero = hits; g.warn(p.x, p.y, { dmg: 100, turns: 2, kind: 'storm' }); window.__turn(1); out.two = [hits]; window.__turn(1); out.two.push(hits); delete g.damagePlayer;
    return out;
});
check('the signature opens on the countdown, not before', !r.before.length && J(r.third) === J(['start']) && r.warned === 1, r);
check('it repeats every 4 turns after it ends', /^start step start step start step start step/.test(r.cycle), r.cycle);
check('the hint is logged once per fight', r.hints === 1, r);
check('a stun cancels the move, removes its warnings and restarts the countdown', r.stun.had === 1 && r.stun.left === 0 && !r.stun.move && r.stun.cd === 4, r.stun);
check('death removes the warnings', r.death.left === 0 && r.death.calls, r.death);
check('healing is capped at 30% of max HP per fight and at full health', r.heal.healed === 3000 && r.heal.hp === 4000 && r.healFull === 10, r);
check('exposed means 25% more damage, for its turns', Math.abs(r.expose.ratio - 1.25) < 0.01 && J(r.expose.turns) === J([3, 2, 1, 0]), r.expose);
check('half health changes phase once and summons nobody', r.half.calls === 1 && r.half.foes === 1 && r.half.phase === 2, r.half);
check('a catch-up turn never advances a move', r.catchUp === 0, r.catchUp);
check('two marks on one tile hit once, a zero mark never hits, a 2-turn mark waits 2 turns', r.dedupe === 1 && r.once === 1 && r.zero === 0 && J(r.two) === J([0, 1]), r);

const save = await page.evaluate(() => {
    let { g, b } = window.__stub(); window.__turn(3); g.player.hp = 5000; g.player.maxHp = 1e5;
    const data = JSON.parse(JSON.stringify(g.serializeRun())); localStorage.setItem('archonDescent_autosave', JSON.stringify(data));
    g.telegraphs = []; g.enemies = []; const ok = g.resumeRun(); g.ui.closeAllModals(); g.updateFOV = () => {}; g.allies = [];
    b = g.enemies.find(e => e.isBoss); const kept = g.telegraphs.length; const before = g.player.hp; window.__calls = [];
    window.__turn(1); const lost = before - g.player.hp; const calls = window.__calls.slice(); window.__turn(1);
    // An old guardian's warnings are not saved, as today
    window.__map(['@....']); g.isBossArena = true; window.__foe(12, 10, { isBoss: true, codexKey: 'bone_colossus' }); g.telegraphs = [{ x: 10, y: 10, turnsLeft: 1, dmg: 5 }];
    return { ok, kept, lost, calls, old: g.serializeRun().telegraphs };
});
check('saving between a warning and its hit: the hit lands once and the move goes on', save.ok && save.kept === 1 && save.lost > 0 && J(save.calls) === J(['step']), save);
check('old guardians save as they do today', save.old === undefined, save);

const spawn = await page.evaluate(() => {
    Object.assign(window.game.guardianRegistry()[0], window.__saved);
    return window.game.guardianRegistry().map(m => { const b = window.__arenaOf(m), g = window.game; return { want: m.id, key: b.codexKey, name: b.name, mod: m.name, gs: b.gs, open: g.reachableTileSet(g.player.x, g.player.y).has(`${g.stairs.x},${g.stairs.y}`) }; });
});
check('every guardian holds its own arena, with a way to the stairs', spawn.length === 10 && spawn.every(s => s.key === s.want && s.name === s.mod && s.gs.cd > 0 && s.open), spawn);
await done();
