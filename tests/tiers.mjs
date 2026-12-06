// Phase 3 Task 8: Tier II/III/IV numbers and every Tier V signature bonus (spec 5.7, 5.8). Dev server :5173.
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
    // The skill in slot 0 (or the ultimate), at the given tier, level 12, no passive, open lit floor
    window.__setup = (cls, id, tier = 5) => {
        const ult = ['titans_wrath', 'meteor_storm', 'death_mark', 'divine_judgment', 'army_of_the_dead', 'rain_of_arrows'].includes(id);
        g.meta.skills[id] = Math.max(1, g.meta.skills[id] || 0);
        g.meta.lastLoadout = { [cls]: { passive: null, actives: ult ? [] : [id] } };
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.setStartingLevel(12);
        g.enemies = []; g.allies = []; g.talents = []; g.relics = []; g.momentumReady = false; g.telegraphs = [];
        g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = []; g.destructibles = []; g.activeMutators = [];
        g.playerTraps = []; g.smokeClouds = []; g.zones = [];
        g.loadout.passive = null; g.loadout.tiers[id] = tier; g.refreshSkillCooldowns();
        const p = g.player;
        p.x = Math.min(Math.max(p.x, 10), g.mapWidth - 11); p.y = Math.min(Math.max(p.y, 10), g.mapHeight - 11);
        p.visualX = p.x; p.visualY = p.y; p.path = []; p.mp = p.maxMp; p.hp = p.maxHp; p.statuses = [];
        p.skillCooldown = 0; p.skillCooldown2 = 0; p.skillCooldown3 = 0; p.ultimateCooldown = 0;
        for (let y = p.y - 9; y <= p.y + 9; y++) for (let x = p.x - 9; x <= p.x + 9; x++) { g.map[y][x] = 1; g.fog[y][x] = 2; }
        if (g.stairs) { g.stairs.x = -5; g.stairs.y = -5; }
        window.__use = () => window.__mid(() => ult ? g.useUltimate() : g.useSkill());
        return p;
    };
    window.__dummy = (dx, dy, extra = {}) => {
        const p = g.player, x = p.x + dx, y = p.y + dy;
        const e = Object.assign({ x, y, visualX: x, visualY: y, name: 'Dummy', hp: 100000, maxHp: 100, atk: 0, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 100000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 }, extra);
        g.enemies.push(e); return e;
    };
    window.__mid = (fn) => { const o = Math.random; Math.random = () => 0.5; try { return fn(); } finally { Math.random = o; } };
    window.__lost = e => 100000 - e.hp;
    window.__fire = () => { for (const q of g.particles.filter(q => q.type === 'projectile' && q.cb)) { const cb = q.cb; q.cb = null; window.__mid(cb); } };
    // A 1-turn stun is spent in the same turn's enemy phase, so record what was applied
    window.__applied = (fn) => { const out = []; const o = g.applyStatus.bind(g); g.applyStatus = (en, t, n, x) => { out.push(t + ':' + n); return o(en, t, n, x); }; try { fn(); } finally { g.applyStatus = o; } return out; };
    window.__stun = e => (e.statuses.find(s => s.type === 'stun') || {}).turns || 0;
});

// ---------- Tier II / III / IV ----------
let r = await run(() => {
    const g = window.game; const out = {};
    for (const t of [1, 2, 4]) { window.__setup('warrior', 'whirlwind', t); const e = window.__dummy(1, 0); window.__use(); out[t] = window.__lost(e); }
    out.atk = g.getPlayerAttack();
    window.__setup('warrior', 'whirlwind', 3); out.cd3 = g.player.maxSkillCooldown;
    window.__setup('warrior', 'whirlwind', 2); out.cd2 = g.player.maxSkillCooldown;
    return out;
});
check('Tier II +20% and Tier IV +40% power', r[2] === Math.round(r.atk * 1.2 * 1.2) && r[4] === Math.round(r.atk * 1.2 * 1.4) && r[1] === Math.round(r.atk * 1.2), JSON.stringify(r));
check('Tier III: cooldown -1', r.cd2 === 7 && r.cd3 === 6, JSON.stringify(r));

// ---------- Tier V: original actives and ultimates ----------
const T5 = {
    'Shield Slam V: stun lasts 3 turns': () => { window.__setup('warrior', 'shield_slam'); const e = window.__dummy(1, 0); window.__use(); return window.__stun(e) === 2; },
    'Battle Cry V: also heals 15% max HP': () => { const p = window.__setup('warrior', 'battle_cry'); p.hp = 10; window.__use(); return p.hp - 10 === Math.round(p.maxHp * 0.15); },
    "Titan's Wrath V: radius 3": () => { window.__setup('warrior', 'titans_wrath'); const e = window.__dummy(3, 0); window.__use(); return window.__lost(e) > 0; },
    'Fireball V: splashes the 8 tiles around the target': () => { window.__setup('mage', 'fireball'); window.__dummy(3, 0); const s = window.__dummy(4, 1); window.__use(); window.__fire(); return window.__lost(s) > 0; },
    'Frost Nova V: freezes (stun 1)': () => { window.__setup('mage', 'frost_nova'); window.__dummy(1, 1); return window.__applied(window.__use).includes('stun:1'); },
    'Meteor Storm V: a second meteor on the next-nearest enemy': () => { window.__setup('mage', 'meteor_storm'); const a = window.__dummy(3, 0), b = window.__dummy(-6, 0); window.__use(); return window.__lost(a) > 0 && window.__lost(b) > 0; },
    'Shadowstep V: next hit is a sneak attack': () => { const g = window.game; window.__setup('rogue', 'shadowstep'); window.__use(); const e = window.__dummy(1, 0); g.player.x = e.x - 1; g.player.y = e.y; const h = e.hp; window.__mid(() => g.combatRound(g.enemies.indexOf(e))); return h - e.hp === Math.round(g.getPlayerAttack() * 3); },
    'Poison Blade V: poison spreads on death': () => { const g = window.game; window.__setup('rogue', 'poison_blade'); const a = window.__dummy(1, 0), b = window.__dummy(2, 0); window.__use(); a.hp = 0; g.checkEnemyDeaths(); return g.hasStatus(b, 'poison'); },
    'Death Mark V: cooldown resets on a kill': () => { const g = window.game; window.__setup('rogue', 'death_mark'); window.__dummy(3, 0, { hp: 1 }); window.__use(); return g.player.ultimateCooldown === 0; },
    'Holy Strike V: heals 50% of the damage': () => { const g = window.game; const p = window.__setup('paladin', 'holy_strike'); p.hp = 10; const e = window.__dummy(1, 0, { statuses: [{ type: 'stun', turns: 9 }] }); window.__use(); return p.hp - 10 === Math.min(Math.floor(window.__lost(e) * 0.5), p.maxHp - 10); },
    'Lay on Hands V: 3 turns of damage immunity': () => { const g = window.game; window.__setup('paladin', 'lay_on_hands'); window.__use(); return g.player.immuneTurns === 2 && g.damagePlayer(50) === 0; },
    'Divine Judgment V: 5×5 area': () => { window.__setup('paladin', 'divine_judgment'); const e = window.__dummy(2, 2); window.__use(); return window.__lost(e) > 0; },
    "Raise Skeleton V: skeletons don't expire": () => { const g = window.game; window.__setup('necromancer', 'raise_skeleton'); g.useSkill(); const s = g.allies.find(a => a.name === 'Raised Skeleton'); return !!s && s.permanent === true; },
    'Drain Life V: heals 70%': () => { const g = window.game; const p = window.__setup('necromancer', 'drain_life'); p.hp = 10; const e = window.__dummy(3, 0, { statuses: [{ type: 'stun', turns: 9 }] }); window.__use(); window.__fire(); const want = Math.floor(window.__lost(e) * 0.7); return want > Math.floor(window.__lost(e) * 0.4) && p.hp - 10 === Math.min(want, p.maxHp - 10); },
    'Army of the Dead V: 5 skeletons': () => { const g = window.game; window.__setup('necromancer', 'army_of_the_dead'); g.useUltimate(); return g.allies.filter(a => a.name === 'Raised Skeleton').length === 5; },
    'Piercing Shot V: 2-turn stun on the first enemy hit': () => { window.__setup('ranger', 'piercing_shot'); const a = window.__dummy(2, 0), b = window.__dummy(3, 0); window.__use(); return window.__stun(a) >= 1 && window.__stun(b) === 0; },
    'Snare Trap V: places 2 traps': () => { window.__setup('ranger', 'snare_trap'); window.__use(); return window.game.playerTraps.length === 2; },
    'Rain of Arrows V: chills everything hit': () => { const g = window.game; window.__setup('ranger', 'rain_of_arrows'); const a = window.__dummy(3, 0), b = window.__dummy(0, -4); window.__use(); return g.hasStatus(a, 'chill') && g.hasStatus(b, 'chill'); },
    // ---------- Tier V: new actives ----------
    'Whirlwind V: 1-turn stun': () => { window.__setup('warrior', 'whirlwind'); window.__dummy(1, 0); return window.__applied(window.__use).includes('stun:1'); },
    'Charge V: 2-turn stun': () => { window.__setup('warrior', 'charge'); const e = window.__dummy(3, 0); window.__use(); return window.__stun(e) >= 1; },
    'Chain Lightning V: 4 jumps': () => { window.__setup('mage', 'chain_lightning'); const ds = [2, 4, 6, 8, 10].map(x => window.__dummy(x > 8 ? 8 : x, x > 8 ? 2 : 0)); window.__use(); return ds.every(d => window.__lost(d) > 0); },
    'Blink V: next spell costs 0 MP': () => { const g = window.game; const p = window.__setup('mage', 'blink'); g.loadout.actives[1] = 'frost_nova'; g.meta.skills.frost_nova = 1; window.__dummy(1, 0); window.__use(); const mp = p.mp; window.__dummy(1, 0); window.__mid(() => g.useSkill2()); return p.mp === mp && !p.freeSpell; },
    'Fan of Knives V: radius 3': () => { window.__setup('rogue', 'fan_of_knives'); const e = window.__dummy(3, 3); window.__use(); return window.__lost(e) > 0; },
    'Smoke Bomb V: also a 1-turn stun': () => { window.__setup('rogue', 'smoke_bomb'); window.__dummy(2, 0); return window.__applied(window.__use).includes('stun:1'); },
    'Consecration V: 5×5': () => { window.__setup('paladin', 'consecration'); const e = window.__dummy(2, 2, { statuses: [{ type: 'stun', turns: 9 }] }); window.__use(); return window.__lost(e) > 0; },
    'Divine Shield V: 3 turns': () => { const g = window.game; window.__setup('paladin', 'divine_shield'); window.__use(); return g.player.immuneTurns === 2; },
    'Curse V: also curses enemies within 2 of the target': () => { const g = window.game; window.__setup('necromancer', 'curse_of_weakness'); const a = window.__dummy(3, 0), b = window.__dummy(5, 0); window.__use(); return g.hasStatus(a, 'cursed') && g.hasStatus(b, 'cursed'); },
    'Bone Armor V: explodes when it breaks': () => { const g = window.game; const p = window.__setup('necromancer', 'bone_armor'); window.__use(); const e = window.__dummy(1, 0); g.damagePlayer(p.boneShield + 5); return window.__lost(e) > 0; },
    "Disengage V: next shot doesn't use the turn": () => { const g = window.game; window.__setup('ranger', 'disengage'); window.__dummy(0, 1); window.__use(); const far = window.__dummy(0, -3); let n = 0; const o = g.postTurnSystems.bind(g); g.postTurnSystems = () => { n++; return o(); }; try { window.__mid(() => g.rangerShoot(far)); } finally { g.postTurnSystems = o; } return n === 0 && window.__lost(far) > 0 && !g.player.freeShot; },
    'Multishot V: 5 targets': () => { window.__setup('ranger', 'multishot'); const ds = [[2, 0], [0, 2], [-2, 0], [0, -2], [3, 3], [4, 0]].map(([x, y]) => window.__dummy(x, y)); window.__use(); return ds.filter(d => window.__lost(d) > 0).length === 5; },
};
const results = await run((names) => {
    const out = {};
    for (const n of names) { try { out[n] = window.__T5[n](); } catch (e) { out[n] = 'error: ' + e.message; } }
    return out;
}, await (async () => { await page.evaluate(`window.__T5 = {${Object.entries(T5).map(([k, f]) => `${JSON.stringify(k)}: ${f.toString()}`).join(',\n')}}`); return Object.keys(T5); })());
for (const [name, ok] of Object.entries(results)) check(name, ok === true, String(ok));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
