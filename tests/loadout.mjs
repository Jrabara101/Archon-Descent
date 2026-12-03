// Phase 3: owned skills in meta, per-run loadout, saves, trials, HUD belt and loadout step. Dev server :5173.
import { chromium } from 'playwright-core';
import { starterKit } from '../src/game/skillData.js';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kitOf = cls => { const k = starterKit(cls); return { passive: k.passive, actives: k.actives, ultimate: k.ultimate }; };

// (a) a pre-Phase-3 meta gains every class's starter kit at tier 1
let r = await run(() => {
    const g = window.game;
    const raw = JSON.parse(JSON.stringify(g.meta)); delete raw.skills; delete raw.metaVersion; delete raw.lastLoadout;
    raw.souls = 321;
    localStorage.setItem('archonDescent_meta', JSON.stringify(raw));
    g.meta = g.loadMeta();
    return { v: g.meta.metaVersion, souls: g.meta.souls, skills: g.meta.skills, last: g.meta.lastLoadout };
});
const starterIds = ['warrior', 'mage', 'rogue', 'paladin', 'necromancer', 'ranger'].flatMap(c => { const k = starterKit(c); return [k.passive, ...k.actives.filter(Boolean), k.ultimate]; });
check('old meta migrates to v2 with every starter kit at tier 1', r.v === 2 && r.souls === 321 && starterIds.every(id => r.skills[id] === 1) && Object.keys(r.skills).length === starterIds.length && same(r.last, {}), JSON.stringify(r).slice(0, 300));

// (b) a fresh start with no last loadout uses the starter kit
r = await run(() => { const g = window.game; g.meta.lastLoadout = {}; g.startGame('mage'); g.ui.closeAllModals(); g.transition = null; return g.loadout; });
check('startGame uses the starter kit', r && same({ passive: r.passive, actives: r.actives, ultimate: r.ultimate }, kitOf('mage')) && r.tiers.fireball === 1, JSON.stringify(r));

// (c) an unowned pick in lastLoadout is dropped
r = await run(() => {
    const g = window.game; g.meta.lastLoadout = { mage: { passive: 'arcane_flow', actives: ['chain_lightning', 'fireball'] } };
    g.startGame('mage'); g.ui.closeAllModals(); g.transition = null; return g.loadout;
});
check('unowned picks are dropped', r.passive === 'mana_shield' && same(r.actives, ['fireball', null, null]), JSON.stringify(r));

// (d) a v3 autosave without a loadout resumes with the starter kit; (e) a loadout round-trips
r = await run(() => {
    const g = window.game; g.meta.skills.whirlwind = 2; g.meta.lastLoadout = { warrior: { passive: 'unbreakable', actives: ['whirlwind', 'shield_slam', 'battle_cry'] } };
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.saveAutosave(); g.loadout = null; g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    const kept = JSON.parse(JSON.stringify(g.loadout));
    const save = JSON.parse(localStorage.getItem('archonDescent_autosave')); delete save.loadout;
    localStorage.setItem('archonDescent_autosave', JSON.stringify(save));
    g.resumeRun(); g.ui.closeAllModals(); g.transition = null;
    return { kept, fallback: g.loadout };
});
check('loadout round-trips through the autosave', same(r.kept.actives, ['whirlwind', 'shield_slam', 'battle_cry']) && r.kept.tiers.whirlwind === 2, JSON.stringify(r.kept));
check('a save without a loadout resumes with the starter kit', same({ passive: r.fallback.passive, actives: r.fallback.actives, ultimate: r.fallback.ultimate }, kitOf('warrior')), JSON.stringify(r.fallback));

// (f) trials use the starter kit at tier 1
r = await run(async () => {
    const g = window.game;
    const mod = await import('/src/game/data.js');
    const t = mod.TRIALS_DB[0];
    for (const id of Object.keys(g.meta.skills)) g.meta.skills[id] = 4; g.meta.lastLoadout[t.cls] = null;
    g.startTrial(t.id); g.ui.closeAllModals(); g.transition = null;
    return { cls: t.cls, loadout: g.loadout };
});
check('trials use the starter kit, all tier 1', same({ passive: r.loadout.passive, actives: r.loadout.actives, ultimate: r.loadout.ultimate }, kitOf(r.cls)) && Object.values(r.loadout.tiers).every(t => t === 1), JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
