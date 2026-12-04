// Phase 5 Task 2: per-skill visuals, timing budget, cleanup on run end, enemy alert, smoke alpha,
// knockback presets, shield states (spec 5.11, 5.12). Dev server :5173.
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(process.argv.slice(2).find(a => a.startsWith('http')) || 'http://localhost:5173/');
await page.waitForFunction(() => !!window.game, null, { timeout: 20000 });

let failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' :: ' + detail}`); if (!ok) failed++; };
const run = (fn, arg) => page.evaluate(fn, arg);
const ULTS = ['titans_wrath', 'meteor_storm', 'death_mark', 'divine_judgment', 'army_of_the_dead', 'rain_of_arrows'];

await run(async (ULTS) => {
    const g = window.game;
    const { SKILL_DB } = await import('/src/game/skillData.js');
    window.__DB = SKILL_DB;
    g.settings.showHowToPlay = false; g.settings.reduceMotion = false;
    window.__setup = (id, tier = 1) => {
        const cls = SKILL_DB[id].cls, ult = ULTS.includes(id);
        g.meta.skills[id] = Math.max(1, g.meta.skills[id] || 0);
        g.meta.lastLoadout = { [cls]: { passive: null, actives: ult ? [] : [id] } };
        g.startGame(cls); g.ui.closeAllModals(); g.transition = null;
        g.setStartingLevel(12);
        g.enemies = []; g.allies = []; g.talents = []; g.relics = []; g.telegraphs = [];
        g.chests = []; g.shrines = []; g.captives = []; g.itemsOnGround = []; g.destructibles = []; g.activeMutators = [];
        g.playerTraps = []; g.smokeClouds = []; g.zones = [];
        g.loadout.passive = null; g.loadout.tiers[id] = tier; g.refreshSkillCooldowns();
        const p = g.player;
        p.x = Math.min(Math.max(p.x, 10), g.mapWidth - 11); p.y = Math.min(Math.max(p.y, 10), g.mapHeight - 11);
        p.visualX = p.x; p.visualY = p.y; p.path = []; p.mp = p.maxMp; p.hp = p.maxHp; p.statuses = [];
        p.skillCooldown = 0; p.skillCooldown2 = 0; p.skillCooldown3 = 0; p.ultimateCooldown = 0;
        for (let y = p.y - 9; y <= p.y + 9; y++) for (let x = p.x - 9; x <= p.x + 9; x++) { g.map[y][x] = 1; g.fog[y][x] = 2; }
        if (g.stairs) { g.stairs.x = -5; g.stairs.y = -5; }
        g.cancelVisuals();
        window.__use = () => ult ? g.useUltimate() : g.useSkill();
        return p;
    };
    window.__dummy = (dx, dy, extra = {}) => {
        const p = g.player, x = p.x + dx, y = p.y + dy;
        const e = Object.assign({ x, y, visualX: x, visualY: y, name: 'Dummy', hp: 100000, maxHp: 100, atk: 0, def: 0, xpReward: 0,
            icon: 'x', color: '#fff', codexKey: 'goblin_scout', ai: 'melee', statuses: [{ type: 'stun', turns: 9 }], aware: true, elite: false, affixes: [],
            hitFlash: 0, knockX: 0, knockY: 0, ghostHp: 100000, ghostDelay: 0, dying: false, deathTimer: 0, wardCharge: 0, wardCooldown: 0, combatTurns: 0 }, extra);
        g.enemies.push(e); return e;
    };
    window.__fire = () => { for (const q of g.particles.filter(q => q.type === 'projectile' && q.cb)) { const cb = q.cb; q.cb = null; cb(); } };
    // What each skill needs in front of it to succeed
    const NEAR = ['whirlwind', 'shield_slam', 'titans_wrath', 'poison_blade', 'holy_strike', 'fan_of_knives', 'disengage'];
    window.__stage = id => {
        if (NEAR.includes(id)) window.__dummy(1, 0);
        else if (id === 'frost_nova' || id === 'divine_judgment') window.__dummy(1, 1); // Tier I Divine Judgment reaches the 8 tiles around you
        else if (!['battle_cry', 'lay_on_hands', 'raise_skeleton', 'army_of_the_dead', 'snare_trap', 'smoke_bomb', 'consecration', 'divine_shield', 'bone_armor', 'shadowstep'].includes(id)) window.__dummy(3, 0);
    };
    // Record every SVG node: when it starts and how long its animation runs (life minus the 60 ms removal margin)
    const add = g.addWorldFX.bind(g);
    g.addWorldFX = (markup, life) => { if (window.__rec) window.__rec.push({ t: performance.now(), life: life - 60, mote: /fx-mote/.test(markup) && !/fx-(nova|beam|slash|impact|cast|skyfall|dash|bolt|knife|bubble|bone|sigil|glyph|arc|ring|bomb|leap|arrow)/.test(markup) }); return add(markup, life); };
}, ULTS);

const ids = await run(() => Object.keys(window.__DB).filter(id => window.__DB[id].kind !== 'passive'));
check('30 actives and ultimates to cover', ids.length === 30, String(ids.length));

// (a) every cast draws something; (b) the timeline fits the budget
const over = [], blank = [];
for (const id of ids) {
    const r = await run(async id => {
        const g = window.game;
        window.__setup(id); window.__stage(id);
        window.__rec = []; const t0 = performance.now();
        const ok = window.__use(); window.__fire();
        await new Promise(res => setTimeout(res, 1300));
        const rec = window.__rec; window.__rec = null;
        const beats = rec.filter(n => !n.mote);
        const len = Math.round(Math.max(0, ...beats.map(n => n.t - t0 + n.life)));
        return { ok, nodes: rec.length, len };
    }, id);
    const budget = ULTS.includes(id) ? 900 : 600;
    if (!r.ok || r.nodes < 1) blank.push(`${id}:${JSON.stringify(r)}`);
    if (r.len > budget) over.push(`${id} ${r.len}>${budget}`);
    if (process.argv.includes('--lens')) console.log(`  ${id}: ${r.len} ms`);
}
check('every skill draws at least one effect', blank.length === 0, blank.join(' '));
check('every timeline fits: actives <= 600 ms, ultimates <= 900 ms', over.length === 0, over.join(', '));

// (c) ending the run mid-animation: no errors, no orphan nodes
const before = errors.length;
const orphans = [];
for (const [i, id] of ids.entries()) {
    const n = await run(async ([id, i]) => {
        const g = window.game;
        window.__setup(id); window.__stage(id);
        window.__use(); window.__fire();
        if (i % 2) g.returnToTitle(); else { g.player.hp = 0; g.handleGameOver(); }
        await new Promise(res => setTimeout(res, 1000));
        return g.fxWorld ? g.fxWorld.childNodes.length : 0;
    }, [id, i]);
    if (n) orphans.push(`${id}:${n}`);
}
check('ending the run mid-cast: no errors and no leftover effects', errors.length === before && orphans.length === 0, orphans.join(' ') + errors.slice(before).join(' | '));
await run(() => { window.game.ui.closeAllModals(); });

// (d) an enemy that notices you shows ❗ briefly
let r = await run(async () => {
    const g = window.game;
    window.__setup('whirlwind'); const e = window.__dummy(1, 0, { aware: false, statuses: [] });
    window.__use();
    const hit = (e.alertUntil || 0) - performance.now();
    const f = window.__dummy(-4, -4, { aware: false, statuses: [] });
    await new Promise(res => setTimeout(res, 150)); f.aware = true;
    await new Promise(res => setTimeout(res, 150));
    return { hit: Math.round(hit), other: Math.round((f.alertUntil || 0) - performance.now()) };
});
check('alert ❗: a hit wakes the enemy with a ~0.9 s alert, and so does any other wake-up', r.hit > 500 && r.hit <= 900 && r.other > 300, JSON.stringify(r));

// (e) the hero is half-transparent in smoke
r = await run(() => {
    const g = window.game; window.__setup('smoke_bomb');
    const out = window.game.heroAlpha ? { out: g.heroAlpha() } : null;
    if (!out) return null;
    g.smokeClouds = [{ x: g.player.x, y: g.player.y, turns: 2 }];
    out.in = g.heroAlpha();
    return out;
});
check('hero drawn at 50% alpha inside smoke', !!r && r.out === 1 && r.in === 0.5, JSON.stringify(r));

// (f) knockback presets: heavy 9, medium 5, light 3
const KB = { charge: 9, shield_slam: 9, titans_wrath: 9, whirlwind: 5, holy_strike: 5, meteor_storm: 5, divine_judgment: 5, multishot: 3, fan_of_knives: 3, chain_lightning: 3, piercing_shot: 3 };
r = await run(KB => {
    const g = window.game, bad = {};
    const kb = g.triggerKnockback.bind(g);
    for (const [id, want] of Object.entries(KB)) {
        window.__setup(id); window.__stage(id);
        const seen = [];
        g.triggerKnockback = (e, fx, fy, s = 5) => { seen.push(s); return kb(e, fx, fy, s); };
        window.__use(); window.__fire();
        g.triggerKnockback = kb;
        if (!seen.length || seen.some(s => s !== want)) bad[id] = seen;
    }
    g.cancelVisuals();
    return bad;
}, KB);
check('knockback presets: heavy 9 / medium 5 / light 3 per skill', Object.keys(r).length === 0, JSON.stringify(r));

// Bone Armor: each absorbed hit drops a bone; Divine Shield: a hit while immune ripples
r = await run(() => {
    const g = window.game; const p = window.__setup('bone_armor'); window.__use();
    const n0 = g.particles.filter(q => q.type === 'bone').length;
    g.damagePlayer(5);
    const bones = g.particles.filter(q => q.type === 'bone').length - n0;
    window.__setup('divine_shield'); window.__use();
    g.cancelVisuals(); g.damagePlayer(5);
    const ripple = g.fxWorld.querySelectorAll('.fx-shield-ripple').length;
    return { bones, ripple };
});
check('Bone Armor drops a bone per absorbed hit; Divine Shield ripples when struck', !!r && r.bones >= 1 && r.ripple >= 1, JSON.stringify(r));

// Spinning and growing effects stay centred on the hero (SVG transforms need fill-box origins)
r = await run(async () => {
    const g = window.game, out = {};
    for (const [id, sel, wait] of [['whirlwind', '.fx-spin', 260], ['consecration', '.fx-glyph', 380]]) {
        window.__setup(id); if (id === 'whirlwind') window.__dummy(1, 0);
        window.__use();
        await new Promise(res => setTimeout(res, wait));
        const n = g.fxWorld.querySelector(sel); if (!n) { out[id] = 'missing'; continue; }
        const b = n.getBoundingClientRect(), svg = g.fxLayer.getBoundingClientRect();
        const ctm = g.fxWorld.getScreenCTM(), c = g.tileCenter(g.player.x, g.player.y);
        const hx = ctm.a * c.cx + ctm.e, hy = ctm.d * c.cy + ctm.f;
        out[id] = Math.round(Math.hypot(b.x + b.width / 2 - hx, b.y + b.height / 2 - hy));
    }
    return out;
});
check('spin arcs and Consecration glyph stay centred on the hero', r.whirlwind <= 12 && r.consecration <= 12, JSON.stringify(r));

// ---------- Task 3: tier visuals (spec 5.11) ----------
r = await run(() => [1, 2, 3, 4, 5].map(t => window.game.tierFx(t)));
check('tierFx: I plain, II bright and +10%, III trails, IV big hits', r[0].scale === 1 && !r[0].bright && r[1].scale === 1.1 && r[1].bright && !r[1].trails && r[2].trails && !r[2].big && r[3].big && r[3].shakeMul === 1.4, JSON.stringify(r));

r = await run(async () => {
    const g = window.game, out = {};
    for (const t of [1, 2, 4]) {
        window.__setup('whirlwind', t); window.__dummy(1, 0);
        g.cameraShake.intensity = 0;
        window.__use();
        const shake = g.cameraShake.intensity;
        await new Promise(res => setTimeout(res, 230));
        const ring = g.fxWorld.querySelector('.fx-nova-ring');
        out[t] = { nodes: g.fxWorld.querySelectorAll('.fx-node').length, bright: g.fxWorld.querySelectorAll('.fx--bright').length,
            trails: g.fxWorld.querySelectorAll('.fx-trail').length, ring: ring ? Number(ring.getAttribute('r')) : 0, shake };
    }
    return out;
});
check('Whirlwind by tier: II is brighter and 10% larger, IV adds trails, more nodes and 1.4x shake',
    r[1].bright === 0 && r[2].bright > 0 && Math.abs(r[2].ring - r[1].ring * 1.1) < 0.5 && r[1].trails === 0 && r[4].trails > 0 && r[4].nodes > r[1].nodes && Math.abs(r[4].shake - r[1].shake * 1.4) < 0.01, JSON.stringify(r));

// Tier V signatures appear at V and not at IV
const T5X = { whirlwind: 'fx-stars', charge: 'fx-stars', smoke_bomb: 'fx-stars', shield_slam: 'fx-crack', consecration: 'fx-pillar', divine_judgment: 'fx-pillar', meteor_storm: 'fx-meteor-ring' };
r = await run(async T5X => {
    const g = window.game, bad = [];
    const add = g.addWorldFX;
    for (const [id, cls] of Object.entries(T5X)) {
        for (const tier of [4, 5]) {
            window.__setup(id, tier);
            if (id === 'smoke_bomb') window.__dummy(2, 0, { statuses: [] });
            else if (id === 'meteor_storm') { window.__dummy(3, 0); window.__dummy(-6, 0); }
            else window.__stage(id);
            let seen = false;
            g.addWorldFX = (m, l) => { if (m.includes(cls)) seen = true; return add.call(g, m, l); };
            window.__use(); window.__fire();
            await new Promise(res => setTimeout(res, 700));
            g.addWorldFX = add;
            if (seen !== (tier === 5)) bad.push(`${id}@${tier}:${seen}`);
        }
    }
    return bad;
}, T5X);
check('Tier V signature effects (stun stars, crack, light pillars, second meteor ring) only at Tier V', r.length === 0, r.join(' '));

// The budget still holds with every Tier V extra
const overT5 = [];
for (const id of ids) {
    const len = await run(async id => {
        window.__setup(id, 5); window.__stage(id);
        if (id === 'meteor_storm') window.__dummy(-6, 0);
        window.__rec = []; const t0 = performance.now();
        window.__use(); window.__fire();
        await new Promise(res => setTimeout(res, 1300));
        const rec = window.__rec; window.__rec = null;
        return Math.round(Math.max(0, ...rec.filter(n => !n.mote).map(n => n.t - t0 + n.life)));
    }, id);
    if (len > (ULTS.includes(id) ? 900 : 600)) overT5.push(`${id} ${len}`);
}
check('Tier V timelines still fit 600 / 900 ms', overT5.length === 0, overT5.join(', '));

// Gold border at Tier V: HUD belt (actives and the passive) and the hub card
r = await run(async () => {
    const g = window.game, wait = ms => new Promise(res => setTimeout(res, ms));
    const passive = Object.keys(window.__DB).find(k => window.__DB[k].cls === 'warrior' && window.__DB[k].kind === 'passive');
    const look = async () => { g.emitHud(); await wait(250); return {
        a: !!document.querySelector('.belt-slot[data-slot="ability-1"].skill-slot--t5'),
        p: !!document.querySelector('.belt-slot--passive.skill-slot--t5') }; };
    window.__setup('whirlwind', 5); g.loadout.passive = passive; g.loadout.tiers[passive] = 5; const t5 = await look();
    window.__setup('whirlwind', 4); g.loadout.passive = passive; g.loadout.tiers[passive] = 4; const t4 = await look();
    return { t5, t4 };
});
check('HUD: a Tier V skill or passive gets the gold slot border, Tier IV does not', r.t5.a && r.t5.p && !r.t4.a && !r.t4.p, JSON.stringify(r));

r = await run(async () => {
    const g = window.game, wait = ms => new Promise(res => setTimeout(res, ms));
    g.returnToTitle(); g.meta.skills.whirlwind = 5; g.meta.skills.charge = 4; g.saveMeta();
    g.ui.closeAllModals(); g.ui.navigate('hub'); await wait(400);
    const glow = id => { const i = document.querySelector(`.skill-card[data-skill="${id}"] .skill-card__icon`); return i ? getComputedStyle(i).boxShadow : 'missing'; };
    return { t5: glow('whirlwind'), t4: glow('charge') };
});
check('Hub: a Tier V card icon has a gold border, Tier IV does not', /234, 179, 8/.test(r.t5) && !/234, 179, 8/.test(r.t4), JSON.stringify(r));

check('no page errors', errors.length === 0, errors.join('\n'));
await browser.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
