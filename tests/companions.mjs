// Companions Phase 1. Task 4: party joins runs, persists across floors and saves. Dev server :5173.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);

await run(() => {
    const g = window.game;
    g.settings.showHowToPlay = false;
    window.__start = (cls = 'warrior') => { g.startGame(cls); g.ui.closeAllModals(); g.transition = null; return g.player; };
    window.__adj = (c) => Math.max(Math.abs(c.x - g.player.x), Math.abs(c.y - g.player.y)) === 1;
});

// ---------- Task 4: party in runs ----------
let r = await run(() => {
    const g = window.game;
    g.meta.companions = { ...g.meta.companions, drake: { unlocked: true, tier: 1, bondXp: 0 } };
    g.meta.partySlots = 2; g.meta.party = ['wolf', 'drake', 'wolf', 'bogus'];
    window.__start('warrior');
    const cs = g.companions();
    return { n: cs.length, adj: cs.every(window.__adj), wolfHp: (cs.find(c => c.cid === 'wolf') || {}).maxHp, pets: g.allies.filter(a => a.type === 'pet').length };
});
check('party of 2 spawns (sanitized)', r.n === 2, JSON.stringify(r));
check('companions adjacent to player', r.adj);
check('wolf maxHp 60', r.wolfHp === 60, JSON.stringify(r));

r = await run(async () => {
    const g = window.game;
    const { TRIALS_DB } = await import('/src/game/data.js');
    g.startTrial(TRIALS_DB[0].id); g.ui.closeAllModals(); g.transition = null;
    const n = g.companions().length;
    return n;
});
check('trial has no companions', r === 0, String(r));

r = await run(() => {
    const g = window.game;
    window.__start('warrior');
    const before = g.companions().map(c => c.affection);
    g.level++; g.generateLevel();
    const cs = g.companions();
    return { n: cs.length, adj: cs.every(window.__adj), before, after: cs.map(c => c.affection) };
});
check('floor change keeps companions adjacent', r.n === 2 && r.adj, JSON.stringify(r));
check('affection decays by 5', r.after.every((a, i) => a === r.before[i] - 5), JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    const w = g.companions().find(c => c.cid === 'wolf');
    Object.assign(w, { hp: 30, level: 4, affection: 70, gauge: 40, down: false });
    g.saveAutosave();
    const ok = g.resumeRun();
    const w2 = g.companions().find(c => c.cid === 'wolf');
    return { ok, n: g.companions().length, hp: w2.hp, level: w2.level, aff: w2.affection, gauge: w2.gauge, down: w2.down };
});
check('save/resume roundtrip', r.ok && r.n === 2 && r.hp === 30 && r.level === 4 && r.aff === 70 && r.gauge === 40 && r.down === false, JSON.stringify(r));

// Legacy pet save
r = await run(() => {
    const g = window.game;
    g.meta.party = [];
    window.__start('warrior');
    g.allies = [{ type: 'pet', name: 'Spirit Wolf', icon: '🐺', x: g.player.x + 1, y: g.player.y, atk: 6 }];
    g.saveAutosave();
    const ok = g.resumeRun();
    return { ok, comps: g.companions().map(c => c.cid), pets: g.allies.filter(a => a.type === 'pet').length };
});
check('legacy pet migrates to one wolf', r.ok && r.comps.length === 1 && r.comps[0] === 'wolf' && r.pets === 0, JSON.stringify(r));

r = await run(() => {
    const g = window.game;
    return { stock: g.getShopStock().map(i => i.id), legacy: g.allies.length };
});
check('merchant has no pet stock', !r.stock.includes('pet'), JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
