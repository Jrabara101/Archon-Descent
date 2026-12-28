// Stage 4B Task 1: rosters and the shared warning rules, using the Stormcaller as the plainest marker.
// Usage: node tests/foeKit.mjs [url]
import { openFoes } from './foeArena.mjs';
const { page, check, done } = await openFoes(process.argv[2]);
const J = JSON.stringify;

const r = await page.evaluate(() => {
    const out = {}, S = 'stormcaller'; let g, e, p;
    const set = (o = {}, at = [24, 20], x = {}) => { g = window.__room(o); p = g.player; e = window.__new(S, ...at, x); };
    set(); window.__turn(1); const m1 = window.__marks(); let hp = p.hp; window.__turn(1); out.hit = { m1, lost: hp - p.hp, after: g.telegraphs.length };
    set(); window.__turn(1); window.__put(p, 20, 21); hp = p.hp; window.__turn(1); out.dodge = hp - p.hp;
    set(); window.__turn(1); window.__kill(e); hp = p.hp; out.dead = { marks: window.__marks().length }; window.__turn(1); out.dead.lost = hp - p.hp;
    set(); window.__turn(1); g.applyStatus(e, 'stun', 2); hp = p.hp; window.__turn(1); out.stun = { lost: hp - p.hp, marks: window.__marks().length, move: e.fs.move };
    set(); window.__turn(1); g.pushActor(e, 1, 0); hp = p.hp; window.__turn(1); out.push = hp - p.hp;
    set(); window.__turn(1); p.hasteTurns = 9; hp = p.hp; window.__turn(1, 0.3); out.haste = { lost: hp - p.hp, move: e.fs.move, marks: window.__marks().length };
    set(); window.__turn(1); e = window.__reload(); p = g.player; const kept = window.__marks(); hp = p.hp; window.__turn(1); out.save = { kept, lost: hp - p.hp };
    // Two of them: each strikes once, and killing one leaves the other's mark
    set(); const b = window.__new(S, 20, 24); window.__turn(1); out.two = g.telegraphs.filter(t => t.kind).map(t => t.owner); window.__kill(b); hp = p.hp; window.__turn(1); out.two.push(hp - p.hp);
    // A cornered hero is never marked
    set({ rows: ['#.###.......'], hero: [11, 10] }, [16, 10]); g.map[10][12] = 1; g.map[10][13] = 1; g.map[10][14] = 1; g.map[10][15] = 1; g.map[10][16] = 1; const w = window.__new('ice_runner', 12, 10); window.__turn(1); out.corner = window.__marks().length;
    // A rooted hero is never marked
    set(); g.applyStatus(p, 'root', 2); window.__turn(1); out.rooted = window.__marks().length;
    // The hero's own death-blow on the foe mid-strike ends the turn cleanly
    set(); window.__turn(1); const dp = g.damagePlayer; g.damagePlayer = function (...a) { const v = dp.apply(this, a); e.hp = 0; this.checkEnemyDeaths(); return v; }; try { window.__turn(1); out.mid = { left: g.telegraphs.length, dead: e.dying, world: !!g.worldPhase }; } catch (x) { out.mid = String(x); } finally { delete g.damagePlayer; g.worldPhase = false; }
    // Companions are marked and struck too
    set({ hero: [28, 28] }); const c = window.__wolf(20, 20); g.pickEnemyTarget = () => c; window.__turn(1); const ch = c.hp; window.__put(c, 20, 20); window.__turn(1); out.comp = ch - c.hp; delete g.pickEnemyTarget;
    // Guardians and foes keep their marks apart
    set(); window.__turn(1); g.clearWarnings(); out.apart = window.__marks().length;
    return out;
});
check('a marked blow lands once, on the turn it is due', J(r.hit.m1) === J([[20, 20]]) && r.hit.lost > 0, r.hit);
check('stepping off the mark avoids it', r.dodge === 0, r.dodge);
check('killing the enemy removes its mark', r.dead.marks === 0 && r.dead.lost === 0, r.dead);
check('a stun breaks the attack', r.stun.lost === 0 && r.stun.marks === 0 && !r.stun.move, r.stun);
check('knocking the enemy away breaks it too', r.push === 0, r.push);
check('haste cannot separate the mark from the blow', r.haste.lost > 0 && !r.haste.move && r.haste.marks === 0, r.haste);
check('a mark survives saving', r.save.kept.length === 1 && r.save.lost > 0, r.save);
check('two enemies keep separate marks', new Set(r.two.slice(0, 2)).size === 2 && r.two[2] > 0, r.two);
check('a hero with no safe step is not marked', r.corner === 0, r.corner);
check('a rooted hero is not marked', r.rooted === 0, r.rooted);
check('an enemy dying as its blow lands ends the turn cleanly', r.mid.left === 0 && r.mid.dead && !r.mid.world, r.mid);
check('companions are struck as well', r.comp > 0, r.comp);
check('clearing a guardian\'s warnings leaves an enemy\'s', r.apart === 1, r.apart);

const s = await page.evaluate(() => {
    const g = window.game, out = {}; delete g.updateFOV;
    const roll = biome => { g.textures.currentBiome = biome; g.enemies = []; for (let i = 0; i < 600; i++) g.spawnEnemy(1, 1); return g.enemies; };
    for (const id of ['frostbound', 'fungal', 'hallowed', 'prism', 'storm', 'flesh', 'forges']) out[id] = Object.fromEntries([...new Set(roll(id).map(e => e.nativeKey))].map(k => [k, g.enemies.filter(e => e.nativeKey === k).length / 600]));
    // Switched off, the Forges draw exactly what they always did
    g.meta.devNewBiomes = false; out.off = [...new Set(roll('forges').map(e => e.nativeKey))].sort();
    const draws = on => { g.meta.devNewBiomes = on; g.textures.currentBiome = 'catacombs'; g.enemies = []; let s = 7, n = 0; const r = Math.random; Math.random = () => { n++; s = (s * 16807) % 2147483647; return s / 2147483647; }; try { for (let i = 0; i < 50; i++) g.spawnEnemy(1, 1); } finally { Math.random = r; } return JSON.stringify([n, g.enemies.map(e => [e.name, e.hp])]); };
    out.same = draws(false) === draws(true); g.meta.devNewBiomes = true;
    out.shares = Object.fromEntries(g.foeRegistry().map(m => [m.id, m.weight / 100]));
    return out;
});
const six = ['frostbound', 'fungal', 'hallowed', 'prism', 'storm', 'flesh'];
check('each new biome spawns only its own three, near their shares', six.every(b => Object.keys(s[b]).length === 3 && Object.entries(s[b]).every(([k, v]) => Math.abs(v - s.shares[k]) < 0.08)), s);
check('the Forges gain their two and keep the old ones', Object.keys(s.forges).length === 4 && Math.abs(s.forges.cinder_imp - 0.2) < 0.08, s.forges);
check('switched off, nothing changes', J(s.off) === J(['fire_elemental', 'lava_orc']) && s.same, s.off);
await done();
