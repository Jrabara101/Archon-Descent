// Stage 4C Task 2: leftovers from the guardian and terrain stages. Usage: node tests/guardianFixes.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const r = await page.evaluate(async () => {
    const out = {}, { TILE } = await import('/src/game/terrain.js'); let d;
    const snare = (g, x, y) => g.playerTraps.push({ x, y, dmg: 100 });
    // Rime: the trap lies on the charge line, beyond the hero
    d = window.__duel('rime_warden', { hero: [18, 20], boss: [24, 20] }); window.__turn(2); snare(d.g, 21, 20); window.__put(d.p, 18, 24); window.__turn(1);
    out.rime = { at: d.b.x, stun: window.__stunLeft(d.b), traps: d.g.playerTraps.length, move: d.b.gs.move };
    d = window.__duel('the_maw', { hero: [12, 20], boss: [24, 20], hp: 5000, phase: 2, cd: 50 }); d.g.map[20][27] = TILE.FLESH; snare(d.g, 25, 20); window.__turn(1);
    out.maw = { at: d.b.x, traps: d.g.playerTraps.length };
    // Pull marks are filled with danger, like every other blow
    d = window.__duel('the_maw'); const fills = []; const ctx = d.g.ctx, real = ctx.fillRect; ctx.fillRect = function (...a) { fills.push(String(ctx.fillStyle)); return real.apply(ctx, a); }; d.g.drawWarning({ x: 20, y: 20, kind: 'pull', dmg: 0, turnsLeft: 1 }, 0, 0); delete ctx.fillRect; out.pull = fills;
    // Walled in by her own caps, she is still drawn
    d = window.__duel('mother_mycelia'); d.g.placeDestructible(24, 20, 'puffcap'); d.g.fog[20][28] = 1; out.seen = d.g.foeVisible(d.b); d.g.fog[20][28] = 0; out.unknown = d.g.foeVisible(d.b);
    // A lit beam strikes a fast foe once, however often it steps in
    d = window.__duel('storm_herald'); const f = window.__foe(20, 25, { hp: 1000, maxHp: 1000 }); d.g._timedHits = null; const s = []; const ts = d.g.terrainStrike; d.g.terrainStrike = a => s.push(a.name); d.g.timedHit(f, 'beam'); d.g.timedHit(f, 'beam'); d.g.terrainStrike = ts; delete d.g.terrainStrike; d.g._timedHits = null; out.beam = s.length;
    // A champion lying in the grass is not announced
    const toasts = [], show = d.g.showLoreToast; d.g.showLoreToast = t => toasts.push(t); const c = window.__foe(12, 12, { isChampion: true, elite: true, affixes: ['swift'], aware: false, name: 'X' }); d.g.map[12][12] = TILE.GRASS; d.g.checkChampionTelegraph(); out.hidden = toasts.length; c.aware = true; d.g.checkChampionTelegraph(); out.shown = toasts.length; d.g.showLoreToast = show;
    return out;
});
check('a snare stops the Rime Warden mid-charge', r.rime.at === 21 && r.rime.stun > 0 && r.rime.traps === 0 && !r.rime.move, r.rime);
check('a snare catches the Maw walking to its flesh', r.maw.at === 25 && r.maw.traps === 0, r.maw);
check('pull marks look dangerous', r.pull.some(c => /239, 68, 68/.test(c)), r.pull);
check('puffcaps cannot hide a guardian you have found', r.seen && !r.unknown, r);
check('a beam strikes one foe once a turn', r.beam === 1, r.beam);
check('a champion in tall grass is not announced until it shows', r.hidden === 0 && r.shown === 1, r);
await done();
