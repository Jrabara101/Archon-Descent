// Stage 5A: Energy, two skill slots and the 18 new companion skills, steered and on their own.
// Usage: node tests/companionSkills.mjs [url]
import { openFoes } from './foeArena.mjs';
const { page, check, done } = await openFoes(process.argv[2]);
const r = await page.evaluate(() => {
    const g = window.game, out = {}, rows = Array.from({ length: 21 }, () => '.'.repeat(21));
    const put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
    // A room with one companion at (20,20), the hero beside it; `skills` are the two it brings
    const room = (cid, skills, { level = 12, hero = [19, 20], lead = false } = {}) => {
        g.meta.companions = { ...g.meta.companions, [cid]: { unlocked: true, tier: 1, bondXp: 0 } }; g.meta.party = [cid]; g.meta.partySlots = 1;
        window.__room({ rows, hero }); g.level = 5; g.enemies = []; g.zones = []; g.fxBeam = g.fxNova = () => {};
        const c = g.makeCompanion(cid, level); if (skills) c.skills = skills; put(c, 20, 20); g.allies = [c]; g.activeLeaderId = lead ? cid : 'hero';
        Object.assign(g.player, { hp: 1000, maxHp: 1000, mp: 10, maxMp: 100, statuses: [] }); g.updateFOV(); for (const f of g.fog) f.fill(2);
        c.crit = 0; c.gauge = 0; return c;
    };
    const foe = (x, y, o = {}) => window.__foe(x, y, { hp: 5000, maxHp: 5000, def: 0, atk: 20, aware: true, codexKey: 'goblin_scout', ...o });
    const st = (e, t) => (e.statuses.find(s => s.type === t) || { turns: 0 }).turns;
    const cast = (c, id, manual = true) => { c.skills = [id, null]; c.skillCd = 0; c.energy = 100; return g.useCompanionSkill(c, { slot: 0, manual }); };
    const hit = (e, f) => { const h = e.hp; const ok = f(); return [ok, h - e.hp]; };
    // ---- Energy and slots
    { const c = room('wolf'); out.start = [c.energy, c.skills.join()]; c.energy = 10; g.companionTurn(c); out.regen = c.energy; const e = foe(21, 20); c.level = 1; g.companionTurn(c); out.hitGain = c.energy; c.energy = 99; g.companionTurn(c); out.cap = c.energy; c.down = true; c.energy = 5; g.companionTurn(c); out.down = c.energy; }
    { const c = room('wolf'); const e = foe(21, 20); c.energy = 100; g.useCompanionSkill(c); out.cost = [c.energy, c.skillCd]; c.energy = 24; c.skillCd = 0; out.poor = g.useCompanionSkill(c); out.poorE = c.energy; g.enemies = []; c.energy = 100; out.none = [g.useCompanionSkill(c), c.energy, c.skillCd]; }
    { const c = room('wolf', ['pounce', 'rend']); const e = foe(21, 20); c.skillCd = 4; g.companionTurn(c); out.second = [st(e, 'bleed') > 0, c.skill2Cd, c.skillCd, c.energy]; const d = room('wolf', ['pounce', 'rend'], { level: 9 }); const f = foe(21, 20); d.skillCd = 4; g.companionTurn(d); out.locked2 = st(f, 'bleed'); }
    { const c = room('wolf'); delete c.skills; delete c.energy; const e = foe(21, 20); out.old = [g.useCompanionSkill(c), c.energy]; } // a run saved before this update
    // ---- steering: keys 1 and 4
    { const c = room('wolf', ['pounce', 'rend'], { lead: true }); const e = foe(21, 20); const t = g.player.turnNo || 0; const k = key => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code: 'Digit' + key, bubbles: true }));
      k('4'); out.key4 = [st(e, 'bleed') > 0, c.skill2Cd > 0, (g.player.turnNo || 0) - t]; g.enemies = []; c.skill2Cd = 0; c.energy = 100; const t2 = g.player.turnNo; k('4'); out.key4none = [c.energy, g.player.turnNo - t2]; c.skills = ['pounce', null]; out.empty = window.__logs(() => k('4')).join('|');
      c.skills = ['pounce', 'rend']; c.energy = 3; foe(21, 20); out.tired = window.__logs(() => k('4')).join('|'); const kit = g.buildLeaderKitHud(); out.kit = [kit.skill.id, kit.skill2 && kit.skill2.id, kit.energy, kit.skill2Locked]; }
    // ---- the skills
    const T = (name, fn) => { try { out[name] = window.__rand(0.5, fn); } catch (e) { out[name] = 'ERR ' + e.message; } };
    T('rend', () => { const c = room('wolf'), e = foe(21, 20); c.atk = 100; const [ok, d] = hit(e, () => cast(c, 'rend')); const far = foe(23, 20); g.enemies = [far]; return [ok, d, st(e, 'bleed'), cast(c, 'rend')]; });
    T('blood_scent', () => { const c = room('wolf'), a = foe(23, 20), b = foe(25, 20); const ok = cast(c, 'blood_scent'); return [ok, g.markPct(a), g.markPct(b), st(a, 'marked')]; });
    T('omenKeeps', () => { const c = room('corvus'), e = foe(21, 20); g.applyStatus(e, 'marked', 5, { pct: 25 }); g.companionAttack(c, e); return [g.markPct(e), st(e, 'marked')]; });
    T('tail_sweep', () => { const c = room('drake'), a = foe(21, 20), b = foe(20, 21); c.atk = 100; const h = [a.hp, b.hp]; const ok = cast(c, 'tail_sweep', false); g.enemies = [foe(21, 20)]; return [ok, h[0] - a.hp, h[1] - b.hp, a.x, b.y, cast(c, 'tail_sweep', false)]; });
    T('molten_scales', () => { const c = room('drake'), e = foe(21, 20); c.def = 0; c.maxHp = c.hp = 1e5; const plain = g.damageCompanion(c, 100, 'x', e); const ok = cast(c, 'molten_scales', false); const less = g.damageCompanion(c, 100, 'x', e); const turns = c.ward.turns; for (let i = 0; i < 4; i++) g.tickCompanionKit(c); return [ok, less / plain, st(e, 'burn') > 0, turns, c.ward ? 1 : 0]; });
    T('ground_slam', () => { const c = room('golem'), a = foe(21, 20), b = foe(19, 21), z = foe(23, 20); c.atk = 100; const h = a.hp; const ok = cast(c, 'ground_slam', false); return [ok, h - a.hp, st(a, 'stun'), st(b, 'stun'), st(z, 'stun')]; });
    T('stone_ward', () => { const c = room('golem'); c.stoneskin = 1; const full = cast(c, 'stone_ward'); c.stoneskin = 0; const calm = cast(c, 'stone_ward', false); foe(23, 20); return [full, calm, cast(c, 'stone_ward', false), c.stoneskin]; });
    T('dazzle', () => { const c = room('wisp'), a = foe(22, 20), b = foe(20, 23), z = foe(25, 20); const ok = cast(c, 'dazzle', false); return [ok, st(a, 'blind'), st(b, 'blind'), st(z, 'blind')]; });
    T('kindle', () => { const c = room('wisp'); const ok = cast(c, 'kindle', false); const mp = g.player.mp; g.player.mp = 80; const calm = cast(c, 'kindle', false); g.player.mp = 100; return [ok, mp, calm, cast(c, 'kindle')]; });
    T('shadow_strike', () => { const c = room('nyx'), e = foe(24, 20); c.atk = 100; const [ok, d] = hit(e, () => cast(c, 'shadow_strike')); return [ok, d, Math.max(Math.abs(c.x - e.x), Math.abs(c.y - e.y))]; });
    T('cutpurse', () => { const c = room('nyx'), e = foe(21, 20); c.atk = 100; const gold = g.player.gold; const [ok, d] = hit(e, () => cast(c, 'cutpurse')); return [ok, d, g.player.gold - gold, cast(c, 'cutpurse')]; });
    T('cleansing_breeze', () => { const c = room('moth'); const none = cast(c, 'cleansing_breeze'); for (const t of ['burn', 'poison', 'chill']) g.applyStatus(g.player, t, 5); g.applyStatus(c, 'bleed', 5); const ok = cast(c, 'cleansing_breeze', false); return [none, ok, g.player.statuses.length, c.statuses.length]; });
    T('silk_ward', () => { const c = room('moth'); const calm = cast(c, 'silk_ward', false); foe(18, 20); const ok = cast(c, 'silk_ward', false), m = g.companionGuardMult(); c.down = true; const m2 = g.companionGuardMult(); c.down = false; for (let i = 0; i < 3; i++) g.tickCompanionKit(c); return [calm, ok, m, m2, g.companionGuardMult()]; });
    T('feather_volley', () => { const c = room('corvus'); const es = [foe(22, 20), foe(20, 22), foe(18, 18), foe(24, 24)]; c.atk = 100; const h = es.map(e => e.hp); const ok = cast(c, 'feather_volley', false); return [ok, es.map((e, i) => h[i] - e.hp).join(), es.map(e => st(e, 'bleed')).join()]; });
    T('grave_chill', () => { const c = room('corvus'), a = foe(22, 20), b = foe(20, 22), z = foe(25, 20); const ok = cast(c, 'grave_chill', false); return [ok, st(a, 'chill'), st(b, 'chill'), st(z, 'chill'), cast(c, 'grave_chill', false)]; });
    T('chomp', () => { const c = room('chompers'), e = foe(21, 20); c.atk = 100; c.maxHp = 400; c.hp = 100; const [ok, d] = hit(e, () => cast(c, 'chomp')); const mid = c.hp; e.hp = 90; const weak = cast(c, 'chomp', false); e.hp = 150; cast(c, 'chomp'); return [ok, d, mid, weak, c.hp]; });
    T('lid_lock', () => { const c = room('chompers'), a = foe(21, 20), b = foe(22, 21); c.def = 0; c.maxHp = c.hp = 1e5; const plain = g.damageCompanion(c, 100, 'x'); const ok = cast(c, 'lid_lock', false); return [ok, st(a, 'taunted'), st(b, 'taunted'), g.tauntTarget(a) === c, g.damageCompanion(c, 100, 'x') / plain]; });
    T('spore_puff', () => { const c = room('sporeling'), a = foe(22, 20), z = foe(23, 20); const ok = cast(c, 'spore_puff', false); g.enemies = [a]; return [ok, st(a, 'poison'), st(z, 'poison'), cast(c, 'spore_puff', false)]; });
    T('nutrient_spores', () => { const c = room('sporeling'); const full = cast(c, 'nutrient_spores'); g.player.hp = 700; const calm = cast(c, 'nutrient_spores', false); g.player.hp = 400; const ok = cast(c, 'nutrient_spores', false), hp = g.player.hp; c.maxHp = 200; c.hp = 20; cast(c, 'nutrient_spores'); return [full, calm, ok, hp, c.hp]; });
    // Dazzle holds until the foe strikes or shoots, however long it walks first; Lid Lock pulls foes off the hero
    const act = e => g.runEnemyAction(e), tickS = e => g.tickStatuses ? g.tickStatuses(e) : g.processStatuses(e);
    T('dazzleWalk', () => { const c = room('wisp'), e = foe(17, 20, { ai: 'melee' }); c.x = 20; const ok = cast(c, 'dazzle'); const hp = g.player.hp; act(e); const walked = e.x; e.x = 18; act(e); const after = g.player.hp; act(e); return [ok, walked, after === hp, g.player.hp < hp]; });
    T('dazzleShot', () => { const c = room('wisp', null, { hero: [20, 23] }), e = foe(20, 19, { ai: 'ranged' }); c.x = 21; c.y = 20; g.updateFOV(); for (const f of g.fog) f.fill(2); const ok = cast(c, 'dazzle'); const hp = g.player.hp; act(e); const first = g.player.hp === hp; act(e); return [ok, first, g.player.hp < hp]; });
    T('blindKept', () => { room('corvus'); const e = foe(21, 20); g.applyStatus(e, 'blind', 5, { once: true }); g.applyStatus(e, 'blind', 3); g.enemyBlindMiss(e); return st(e, 'blind'); });
    T('lidPull', () => { const c = room('chompers', null, { hero: [18, 20] }), e = foe(18, 21, { ai: 'melee' }); c.maxHp = c.hp = 1e5; const ok = cast(c, 'lid_lock', false); const hp = g.player.hp, d0 = Math.hypot(e.x - c.x, e.y - c.y); act(e); return [ok, g.player.hp === hp, Math.hypot(e.x - c.x, e.y - c.y) < d0 || c.hp < 1e5]; });
    // ---- a foe under water, dying or behind a wall is never a target; a buff lasts its enemy turns however it was cast
    T('hidden', () => { const bad = []; for (const [cid, id] of [['wolf', 'pounce'], ['wolf', 'rend'], ['wolf', 'blood_scent'], ['drake', 'tail_sweep'], ['golem', 'ground_slam'], ['wisp', 'dazzle'], ['nyx', 'shadow_strike'], ['nyx', 'cutpurse'], ['corvus', 'feather_volley'], ['corvus', 'grave_chill'], ['chompers', 'chomp'], ['chompers', 'lid_lock'], ['sporeling', 'spore_puff']]) for (const how of ['under', 'dying']) { const c = room(cid); foe(21, 20, { [how]: true }); if (cast(c, id)) bad.push(id + ' ' + how); } for (const [cid, id] of [['wolf', 'blood_scent'], ['wisp', 'dazzle'], ['nyx', 'shadow_strike'], ['corvus', 'feather_volley'], ['corvus', 'grave_chill'], ['chompers', 'lid_lock'], ['sporeling', 'spore_puff']]) { const c = room(cid); foe(22, 20); for (let y = 10; y < 31; y++) g.map[y][21] = 0; if (cast(c, id)) bad.push(id + ' wall'); } return bad; });
    T('leadWard', () => { const n = {}; for (const lead of [true, false]) { const c = room('drake', ['molten_scales', null], { lead }); c.maxHp = c.hp = 1e6; const e = foe(21, 20, { atk: 1 }); let shielded = 0; const real = g.processEnemyAI; g.processEnemyAI = () => { if (c.ward && c.ward.turns > 0) shielded++; }; try { if (lead) g.useActiveLeaderSkill(0); else g.postTurnSystems(); c.skills = [null, null]; c.skillCd = 99; for (let i = 0; i < 8; i++) g.postTurnSystems(); } finally { g.processEnemyAI = real; } n[lead ? 'lead' : 'ai'] = shielded; } return n; });
    // ---- choices and Energy survive a save
    T('save', () => { const c = room('wolf', ['rend', 'pounce']); c.energy = 37; c.skill2Cd = 3; const s = JSON.parse(JSON.stringify(g.serializeRun())).allies.find(a => a.cid === 'wolf'); return [s.energy, s.skills.join(), s.skill2Cd]; });
    T('spawn', () => { g.meta.companions = { ...g.meta.companions, wolf: { unlocked: true, tier: 1, bondXp: 0, ownedSkills: ['rend'], loadout: ['rend', 'pounce'] } }; return g.makeCompanion('wolf', 1).skills.join(); });
    return out;
});
const is = (name, want, label) => check(label || name, JSON.stringify(r[name]) === JSON.stringify(want), JSON.stringify(r[name]) + ' wanted ' + JSON.stringify(want));
const near = (name, want, label = name) => check(label, Array.isArray(r[name]) && r[name].length === want.length && want.every((w, i) => typeof w === 'number' && typeof r[name][i] === 'number' ? Math.abs(r[name][i] - w) <= Math.max(1, w * 0.03) : JSON.stringify(w) === JSON.stringify(r[name][i])), JSON.stringify(r[name]) + ' wanted ' + JSON.stringify(want));
is('start', [100, 'pounce,']); is('regen', 15); is('hitGain', 23, '+5 a turn and +3 for a basic hit'); is('cap', 100); is('down', 5, 'no Energy while down');
is('cost', [75, 6]); is('poor', false); is('poorE', 24); is('none', [false, 100, 0], 'no target: nothing spent');
check('an AI companion uses slot 2 while slot 1 waits', r.second[0] && r.second[1] === 5 && r.second[2] === 3, JSON.stringify(r.second)); is('locked2', 0, 'slot 2 stays shut below level 10'); is('old', [true, 75], 'an old save plays on with full Energy');
is('key4', [true, true, 1]); is('key4none', [100, 0], 'key 4 without a target costs nothing'); check('an empty slot says where to choose', /Menagerie/.test(r.empty), r.empty); check('too little Energy says so', /Energy/.test(r.tired), r.tired); is('kit', ['pounce', 'rend', 3, false]);
near('rend', [true, 130, 4, false]); near('blood_scent', [true, 25, 0, 5]); is('omenKeeps', [25, 5], "Omen does not weaken or stretch a stronger mark");
near('tail_sweep', [true, 90, 90, 22, 22, false]); check('molten_scales', r.molten_scales[0] && Math.abs(r.molten_scales[1] - 0.6) < 0.1 && r.molten_scales[2] && r.molten_scales[3] === 4 && !r.molten_scales[4], JSON.stringify(r.molten_scales));
near('ground_slam', [true, 100, 1, 1, 0]); is('stone_ward', [false, false, true, 1]); is('dazzle', [true, 5, 5, 0]); is('dazzleWalk', [true, 18, true, true], 'Dazzle waits for the next blow, once'); is('dazzleShot', [true, true, true], 'Dazzle spoils a shot, once'); is('blindKept', 5, 'a longer blind is not cut short'); is('lidPull', [true, true, true], 'Lid Lock draws a foe two tiles away off the hero'); is('kindle', [true, 20, false, false]);
near('shadow_strike', [true, 180, 1]); near('cutpurse', [true, 80, 15, false]); is('cleansing_breeze', [false, true, 0, 0]); is('silk_ward', [false, true, 0.75, 1, 1]);
is('feather_volley', [true, '60,60,60,0', '2,2,2,0']); is('grave_chill', [true, 3, 3, 0, false]); near('chomp', [true, 160, 100, false, 200]);
check('lid_lock', r.lid_lock[0] && r.lid_lock[1] === 3 && r.lid_lock[2] === 3 && r.lid_lock[3] && Math.abs(r.lid_lock[4] - 0.5) < 0.1, JSON.stringify(r.lid_lock));
is('spore_puff', [true, 3, 0, false]); is('nutrient_spores', [false, false, true, 550, 50]); is('hidden', [], 'hidden foes are never targets'); is('leadWard', { lead: 4, ai: 4 }, 'Molten Scales covers 4 enemy turns, steered or not');
is('save', [37, 'rend,pounce', 3]); is('spawn', 'rend,pounce');
await done();
