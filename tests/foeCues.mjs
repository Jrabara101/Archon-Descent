// Stage 4B Task 6: what the player can see of each trick. Usage: node tests/foeCues.mjs [url]
import { openFoes } from './foeArena.mjs';
const { page, check, done } = await openFoes(process.argv[2]);
const r = await page.evaluate(() => {
    const out = {}, g = window.__room(); g.render = () => {}; const real = g.ctx;
    const spy = fn => { let n = 0; g.ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => { if (['stroke', 'fill', 'fillText'].includes(k)) n++; }), set: (t, k, v) => { t[k] = v; return true; } }); try { fn(); } finally { g.ctx = real; } return n; };
    const cue = (id, x) => { const e = window.__new(id, 22, 20, x); return spy(() => g.drawFoeCues(e, 0, 0, 12)); };
    out.none = ['mirror_wraith', 'gorger', 'penitent'].map(id => { g.enemies = []; return cue(id, {}); });
    g.enemies = []; out.glint = cue('mirror_wraith', { fs: { glint: true } });
    out.ward = cue('gorger', { warded: true, wardCharge: 1 }); out.spent = cue('gorger', { warded: true, wardCharge: 0 }); out.affix = cue('gorger', { wardCharge: 1 });
    g.enemies = []; window.__new('bellows_smith', 23, 20); out.driven = cue('ice_runner', {});
    g.enemies = []; out.acid = spy(() => g.drawAcid({ x: 20, y: 20, turns: 3, acid: true }, 0, 0));
    out.root = spy(() => g.drawWarning({ x: 1, y: 1, turnsLeft: 1, dmg: 5, kind: 'root' }, 0, 0));
    delete g.render; return out;
});
check('nothing is drawn on an enemy that is doing nothing', r.none.every(n => n === 0), r);
check('a glinting Mirror Wraith shines', r.glint > 0, r);
check('a lent ward shows until it breaks; the old affix looks as it did', r.ward > 0 && r.spent === 0 && r.affix === 0, r);
check('an enemy driven by a Smith is marked', r.driven > 0, r);
check('acid and root marks are drawn', r.acid > 0 && r.root > 0, r);
// The real renderer runs with everything on screen
const err = await page.evaluate(async () => { const g = window.__room(); window.__new('mirror_wraith', 22, 20, { fs: { glint: true } }); window.__new('gorger', 22, 22, { warded: true, wardCharge: 1 }); window.__new('shardling', 18, 20, { small: true }); window.__new('bellows_smith', 19, 21); g.applyStatus(g.player, 'root', 2); g.zones.push({ x: 20, y: 22, r: 0, turns: 3, acid: true, born: 0 }); await new Promise(r => setTimeout(r, 300)); return g.enemies.length; });
check('all of it renders', err === 4, err);
await done();
