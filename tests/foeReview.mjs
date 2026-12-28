// Stage 4B final review: shots in real flight, Keep sentries, corridors, unseen wraiths, mixed marks and the like.
// Usage: node tests/foeReview.mjs [url]
import { openFoes } from './foeArena.mjs';
import { openGame } from './arenaKit.mjs';
const { page, check, done } = await openFoes(process.argv[2]);
const r = await page.evaluate(async () => {
    const out = {}, wait = ms => new Promise(k => setTimeout(k, ms)); let g, e, p, hp;
    const { canEscape } = await import('/src/game/foes/shared.js');
    const { SKILL_ACTIONS } = await import('/src/game/skillActions.js');
    const set = (id, at, o = {}, x = {}) => { g = window.__room({ biome: 'prism', ...o }); p = g.player; e = window.__new(id, ...at, x); };
    // The bolt is judged by the shine when it was cast, though the wraith changes before it lands
    const cast = async (skill, t, glint) => { set('mirror_wraith', [24, 20], { cls: 'mage' }, { fs: { id: 1, t, glint } }); delete g.flyShot; g.processEnemyAI = () => {}; const h = p.hp; SKILL_ACTIONS[skill].call(g, { power: 1, t5: false }); e.fs.glint = !glint; for (let i = 0; i < 40 && g.particles.some(q => q.type === 'projectile'); i++) await wait(50); await wait(50); delete g.processEnemyAI; return { hurt: 1000 - e.hp, back: h - p.hp, burn: window.__has(e, 'burn') }; };
    out.dim = await cast('fireball', 2, false); out.lit = await cast('fireball', 4, true); out.drainDim = await cast('drain_life', 2, false); out.drainLit = await cast('drain_life', 4, true);
    set('spore_shambler', [14, 10], { rows: ['..........'], hero: [11, 10] }); window.__kill(e); out.hall = g.destructibles.length;
    const logs = fn => window.__logs(fn).filter(m => /glint/.test(m)).length;
    set('mirror_wraith', [28, 28]); const w2 = window.__new('mirror_wraith', 27, 28); g.runEnemyAction = () => {}; for (const row of g.fog) row.fill(0); out.hidden = logs(() => window.__turn(6)); for (const row of g.fog) row.fill(2); out.seen = logs(() => window.__turn(10)); delete g.runEnemyAction;
    // Timed marks: tile (21,20) strikes next turn, so it is no way out of a blast due in two
    set('gorger', [30, 30], { rows: ['........'], hero: [12, 10] }); window.__put(p, 12, 10); const M = (list) => list.map(([x, y, n]) => ({ x, y, turnsLeft: n, kind: 'storm' }));
    try { out.esc = [canEscape(g, p, M([[11, 10, 2], [12, 10, 2], [13, 10, 2]])), canEscape(g, p, M([[10, 10, 2], [11, 10, 2], [12, 10, 2], [13, 10, 1], [13, 10, 2]])), canEscape(g, p, M([[12, 10, 1]]))]; } catch (x) { out.esc = [String(x)]; }
    for (const id of ['spark_hound', 'ice_runner']) { set(id, [24, 20]); window.__turn(1); window.__put(p, 20, 25); g.placeDestructible(22, 20, 'crate'); g.processEnemyAI = () => {}; window.__turn(1); delete g.processEnemyAI; out[id] = [e.x, e.y]; }
    // Three burns, whether the bile lands during the turn or just after it
    const burns = late => { set('gorger', [30, 30]); const m = g.foeRegistry().find(k => k.id === 'bile_spitter'); g.processEnemyAI = () => { if (!late && !g.zones.length && !out.x) { out.x = 1; m.onShot(g, e, p); } }; out.x = 0; window.__turn(1); if (late) m.onShot(g, e, p); let n = 0; for (let i = 0; i < 7; i++) { hp = p.hp; window.__turn(1); if (p.hp < hp) n++; } delete g.processEnemyAI; delete out.x; return n; };
    out.acid = [burns(false), burns(true)];
    set('rootsnare', [24, 20]); window.__turn(1); p.immuneTurns = 3; window.__turn(1); out.immune = window.__has(p, 'root');
    set('mirror_wraith', [22, 20], {}, { fs: { id: 1, glint: true, t: 3 } }); const near = window.__foe(21, 20, { hp: 1, maxHp: 900 }); const hasP = g.hasPassive; g.hasPassive = n => n === 'corpse_blast'; hp = p.hp; near.hp = 0; g.checkEnemyDeaths(); g.hasPassive = hasP; delete g.hasPassive; out.corpse = [hp - p.hp, 1000 - e.hp > 0];
    return out;
});
check('a spell cast at a dim wraith lands, even if it shines before impact', r.dim.hurt > 0 && r.dim.back === 0 && r.dim.burn && r.drainDim.hurt > 0 && r.drainDim.back === 0, r);
check('one cast at a shining wraith comes back, and leaves no burn', r.lit.hurt === 0 && r.lit.back > 0 && !r.lit.burn && r.drainLit.hurt === 0 && r.drainLit.back > 0, r);
check('no puffcap in a corridor', r.hall === 0, r.hall);
check('unseen wraiths say nothing; the hint comes once when one is seen', r.hidden === 0 && r.seen === 1, r);
check('escape routes respect when each mark strikes', r.esc[0] === true && r.esc[1] === false && r.esc[2] === true, r.esc);
check('a dash stops at a crate that arrived after the mark', r.spark_hound[0] === 23 && r.ice_runner[0] === 23, r);
check('acid burns three times, however it lands', r.acid[0] === 3 && r.acid[1] === 3, r.acid);
check('an immune hero is not rooted', r.immune === false, r.immune);
check('Corpse Blast is not thrown back', r.corpse[0] === 0 && r.corpse[1], r.corpse);

const kit = await openGame(process.argv[2]);
const k = await kit.page.evaluate(() => { let sentries = 0, rooted = 0; for (let i = 0; i < 25; i++) { const g = window.__floorIn('flesh', 23, 'keep'); for (const e of g.enemies) if (e.keepRole === 'sentry') { sentries++; if (e.ai === 'rooted') rooted++; } }
    const g = window.__floorIn('flesh', 23, 'keep'), s = g.enemies.find(e => e.keepRole === 'sentry'); s.ai = 'rooted'; s.keepState = 'alarm'; g.currentFloor().enemyTurn(g, s, g.player); return { sentries, rooted, state: s.keepState }; });
check('a Keep never posts a Tendril as a sentry, and one from an old save fights', k.sentries > 25 && k.rooted === 0 && k.state === 'fight', k);
await kit.browser.close();
await done();
