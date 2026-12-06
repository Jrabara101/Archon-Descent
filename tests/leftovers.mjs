// Phase 3 leftovers: the 8 minors deferred by the final review (2026-12-04). Dev server :5173.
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
    // Open lit 15x15 floor, no passive, the given active in slot 0 (key 1)
    window.__setup = (cls, active, tier = 1) => {
        g.meta.skills[active] = Math.max(1, g.meta.skills[active] || 0);
        g.meta.lastLoadout = { [cls]: { passive: null, actives: [active] } };
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.setStartingLevel(8);
        g.enemies = []; g.allies = []; g.talents = []; g.relics = []; g.momentumReady = false; g.telegraphs = [];
        g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = []; g.destructibles = []; g.activeMutators = [];
        g.playerTraps = []; g.smokeClouds = []; g.zones = [];
        g.loadout.passive = null; g.loadout.tiers[active] = tier; g.refreshSkillCooldowns();
        const p = g.player;
        p.x = Math.min(Math.max(p.x, 9), g.mapWidth - 10); p.y = Math.min(Math.max(p.y, 9), g.mapHeight - 10);
        p.visualX = p.x; p.visualY = p.y; p.path = []; p.mp = p.maxMp; p.hp = p.maxHp; p.statuses = [];
        p.skillCooldown = 0; p.skillCooldown2 = 0; p.skillCooldown3 = 0; p.ultimateCooldown = 0;
        for (let y = p.y - 7; y <= p.y + 7; y++) for (let x = p.x - 7; x <= p.x + 7; x++) { g.map[y][x] = 1; g.fog[y][x] = 2; }
        if (g.stairs) { g.stairs.x = -5; g.stairs.y = -5; }
        return p;
    };
    window.__dummy = (dx, dy, extra = {}) => {
        const p = g.player, x = p.x + dx, y = p.y + dy;
        const e = Object.assign({ x, y, visualX: x, visualY: y, name: 'Dummy', hp: 100000, maxHp: 100, atk: 1, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 100000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 }, extra);
        g.enemies.push(e); return e;
    };
    window.__mid = (fn) => { const o = Math.random; Math.random = () => 0.5; try { return fn(); } finally { Math.random = o; } };
    window.__lost = e => 100000 - e.hp;
    window.__hit = mult => Math.round(g.getPlayerAttack() * mult);
});

// 1. Eagle Eye Tier III must change something: +10% crit
let r = await run(() => {
    const g = window.game; window.__setup('ranger', 'multishot');
    g.loadout.passive = 'eagle_eye'; g.player.lastMoveTurn = g.player.turnNo || 0;
    g.loadout.tiers.eagle_eye = 2; const t2 = g.getCritChance();
    g.loadout.tiers.eagle_eye = 3; const t3 = g.getCritChance();
    return { t2, t3 };
});
check('Eagle Eye Tier III adds +10% crit', r.t3 - r.t2 === 10, JSON.stringify(r));

// 2. Shadowstep V's sneak is kept for an aware target
r = await run(() => {
    const g = window.game; const p = window.__setup('rogue', 'fan_of_knives');
    p.sneakReady = true;
    const sleepy = window.__dummy(1, 0, { aware: false, atk: 0 });
    window.__mid(() => g.combatRound(g.enemies.indexOf(sleepy)));
    const kept = p.sneakReady === true;
    const awake = window.__dummy(-1, 0, { atk: 0 }); const h = awake.hp;
    window.__mid(() => g.combatRound(g.enemies.indexOf(awake)));
    return { kept, sneak: h - awake.hp, want: window.__hit(3), spent: !p.sneakReady };
});
check('Shadowstep V sneak is not wasted on an already-unaware target', r.kept && r.sneak === r.want && r.spent, JSON.stringify(r));

// 3. Arcane Flow refunds only the spell's own kills
r = await run(() => {
    const g = window.game; const p = window.__setup('mage', 'frost_nova');
    g.loadout.passive = 'arcane_flow';
    window.__dummy(1, 0, { atk: 0 });
    window.__dummy(-5, -5, { atk: 0, hp: 1, statuses: [{ type: 'burn', turns: 3 }] }); // dies to its burn in the enemy phase
    const mp = p.mp; const cost = g.effectiveMpCost('frost_nova'); window.__mid(() => g.useSkill());
    const burnKillRefund = p.mp - (mp - cost);
    g.spellCast = { id: 'frost_nova', cost: 15, refunded: false };
    g.usePotion('hp');
    return { burnKillRefund, potionClosed: g.spellCast === null };
});
check('Arcane Flow: no refund for a burn kill in the enemy phase', r.burnKillRefund === 0, JSON.stringify(r));
check('Arcane Flow: drinking a potion closes the refund window', r.potionClosed, JSON.stringify(r));

// 4. Disengage V's free shot expires and still autosaves
r = await run(() => {
    const g = window.game; const p = window.__setup('ranger', 'multishot');
    p.freeShot = true; g.waitTurn(); const expired = !p.freeShot;
    p.freeShot = true; const far = window.__dummy(0, -3, { atk: 0 });
    let saves = 0; const o = g.saveAutosave.bind(g); g.saveAutosave = () => { saves++; return o(); };
    try { window.__mid(() => g.rangerShoot(far)); } finally { g.saveAutosave = o; }
    return { expired, saves };
});
check('Disengage V free shot expires on the next turn spent', r.expired, JSON.stringify(r));
check('Disengage V free shot still autosaves', r.saves === 1, JSON.stringify(r));

// 5. A run never starts with no actives
r = await run(() => {
    const g = window.game;
    g.meta.lastLoadout = { warrior: { passive: null, actives: [] } };
    g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null;
    return g.loadout.actives;
});
check('an empty remembered loadout falls back to the starter actives', r[0] === 'shield_slam' && r[1] === 'battle_cry', JSON.stringify(r));

// 6. Immunity shows IMMUNE, not "-0" and "hits you for 0"
r = await run(() => {
    const g = window.game; const p = window.__setup('paladin', 'divine_shield');
    p.immuneTurns = 2;
    const e = window.__dummy(1, 0, { atk: 40 });
    const before = g.particles.length;
    const logs = []; const ol = g.logMessage.bind(g); g.logMessage = (m, c) => { logs.push(m); return ol(m, c); };
    try { window.__mid(() => g.runEnemyAction(e)); } finally { g.logMessage = ol; }
    const texts = g.particles.slice(before).filter(q => q.type === 'text').map(q => q.text);
    return { texts, logs };
});
check('immune hit shows IMMUNE, no -0 and no "for 0" log', r.texts.includes('IMMUNE') && !r.texts.includes('-0') && !r.logs.some(m => /for 0!/.test(m)), JSON.stringify(r));

// 7. Bone Armor chip reads as shield HP
r = await run(() => {
    const g = window.game; const p = window.__setup('necromancer', 'bone_armor');
    p.boneShield = 42; let hud = null; const o = g.ui.hud; g.ui.hud = h => { hud = h; return o.call(g.ui, h); };
    try { g.emitHud(); } finally { g.ui.hud = o; }
    return hud.statuses.find(s => s.type === 'bone_armor');
});
check('Bone Armor chip shows "42 HP", not a turn count', !!r && r.text === '42 HP' && r.turns === undefined, JSON.stringify(r));

// 8. Searchers follow the normal movement rules
r = await run(() => {
    const g = window.game; const p = window.__setup('rogue', 'smoke_bomb');
    const far = (dx, dy, extra) => window.__dummy(dx, dy, Object.assign({ atk: 0, aware: false }, extra));
    const chilled = far(-6, 0, { statuses: [{ type: 'chill', turns: 5 }] }); chilled.search = { x: p.x - 2, y: p.y, wait: 2 };
    const o = Math.random; Math.random = () => 0.1;
    try { g.stepSearch(chilled); } finally { Math.random = o; }
    const diag = far(-6, -6); diag.search = { x: p.x - 2, y: p.y - 2, wait: 2 };
    window.__mid(() => g.stepSearch(diag));
    const trapped = far(6, 0); trapped.search = { x: p.x + 2, y: p.y, wait: 2 };
    g.playerTraps.push({ x: p.x + 5, y: p.y, dmg: 30 });
    window.__mid(() => g.stepSearch(trapped));
    return { chilledMoved: chilled.x !== p.x - 6, diagDebt: diag.diagDebt || 0, trapHit: window.__lost(trapped), traps: g.playerTraps.length };
});
check('a chilled searcher can fail to move', !r.chilledMoved, JSON.stringify(r));
check('a diagonal search step costs diagDebt', r.diagDebt === 4, JSON.stringify(r));
check('a searcher springs a snare trap', r.trapHit === 30 && r.traps === 0, JSON.stringify(r));

// 5b. The loadout step won't Begin with zero skills
await run(() => { const g = window.game; g.meta.lastLoadout = {}; g.ui.closeAllModals(); g.ui.navigate('classes'); });
await page.waitForSelector('.class-detail__go .btn--primary', { timeout: 5000 });
await page.click('.slab[aria-label^="Warrior"]');
await page.click('.class-detail__go .btn--primary');
await page.waitForSelector('.loadout-step', { timeout: 3000 });
for (const id of await run(() => [...document.querySelectorAll('.loadout-step [data-skill][aria-pressed="true"]')].map(el => el.getAttribute('data-skill')))) await page.click(`.loadout-step [data-skill="${id}"]`);
r = await run(() => ({ on: document.querySelectorAll('.loadout-step [data-skill][aria-pressed="true"]').length, disabled: document.querySelector('.loadout-step [data-begin]').disabled }));
check('loadout Begin is disabled with no skill picked', r.on === 0 && r.disabled === true, JSON.stringify(r));
await page.keyboard.press('Escape');

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
