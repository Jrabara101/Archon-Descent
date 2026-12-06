// Phase 1 Task 7: autosave v3 and v2 → v3 stat migration. Dev server :5173.
import { chromium } from 'playwright-core';
import { levelStats } from '../src/game/progression.js';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv[2] || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const KEY = 'archonDescent_autosave';

// 1. A v2 autosave (old stat shape) resumes on the new stat system
const v2 = await page.evaluate((KEY) => {
    const g = window.game; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    g.meta.vitality = 0; g.meta.power = 0; // no hub ranks, so maxHp is class + level + talent only
    const save = JSON.parse(JSON.stringify(g.serializeRun()));
    save.v = 2;
    const p = save.player;
    delete p.modifiers;
    Object.assign(p, { lvl: 12, xp: 900, xpNeeded: 1500, baseAtk: 32, baseDef: 14, maxHp: 230, hp: 50, maxMp: 160, mp: 160 });
    save.talents = ['vitality'];
    localStorage.setItem(KEY, JSON.stringify(save));
    const logs = []; const orig = g.logMessage.bind(g);
    g.logMessage = (m, c) => { logs.push(m); return orig(m, c); };
    let ok;
    try { ok = g.resumeRun(); } finally { g.logMessage = orig; }
    g.ui.closeAllModals(); g.transition = null;
    const pl = g.player;
    return { ok, lvl: pl.lvl, xp: pl.xp, xpNeeded: pl.xpNeeded, maxHp: pl.maxHp, hp: pl.hp, mp: pl.mp, maxMp: pl.maxMp,
        hasBaseAtk: 'baseAtk' in pl, hasBaseDef: 'baseDef' in pl, mods: pl.modifiers,
        migrateLogs: logs.filter(m => /updated to the new stat system/.test(m)).length };
}, KEY);
const wantMax = Math.round(levelStats('warrior', 12).maxHp * 1.2);
check('v2 save resumes', v2.ok === true, JSON.stringify(v2));
check('level kept (12)', v2.lvl === 12, JSON.stringify(v2));
check('xp reset to 0 on the new curve', v2.xp === 0 && v2.xpNeeded > 0, JSON.stringify(v2));
check('maxHp re-derived with Vitality talent', v2.maxHp === wantMax, `got ${v2.maxHp} want ${wantMax}`);
check('hp clamped within (0, maxHp]', v2.hp > 0 && v2.hp <= v2.maxHp && v2.mp <= v2.maxMp, JSON.stringify(v2));
check('baseAtk / baseDef removed', !v2.hasBaseAtk && !v2.hasBaseDef, JSON.stringify(v2));
check('migration logged once', v2.migrateLogs === 1, JSON.stringify(v2));

// 2. A save written now is v3 and round-trips derived stats unchanged
const v3 = await page.evaluate((KEY) => {
    const g = window.game;
    g.saveAutosave();
    const saved = JSON.parse(localStorage.getItem(KEY));
    const before = { maxHp: g.player.maxHp, maxMp: g.player.maxMp, atk: g.getPlayerAttack(), def: g.getPlayerDefense(), hp: g.player.hp };
    const logs = []; const orig = g.logMessage.bind(g);
    g.logMessage = (m, c) => { logs.push(m); return orig(m, c); };
    try { g.resumeRun(); } finally { g.logMessage = orig; }
    g.ui.closeAllModals(); g.transition = null;
    const after = { maxHp: g.player.maxHp, maxMp: g.player.maxMp, atk: g.getPlayerAttack(), def: g.getPlayerDefense(), hp: g.player.hp };
    return { v: saved.v, before, after, migrateLogs: logs.filter(m => /updated to the new stat system/.test(m)).length };
}, KEY);
check('new saves are v3', v3.v === 3, JSON.stringify(v3));
check('v3 round-trip keeps derived stats', JSON.stringify(v3.before) === JSON.stringify(v3.after), JSON.stringify(v3));
check('v3 resume does not re-migrate', v3.migrateLogs === 0, JSON.stringify(v3));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
