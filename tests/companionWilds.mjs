// Stage 5B: the ten biome companions: passives, skills, ultimates, saves and steering.
// Usage: node tests/companionWilds.mjs [url]
import { openFoes } from './foeArena.mjs';
import { COMPANION_DB } from '../src/game/companionData.js';
import { gearFor } from '../src/game/companionGearData.js';
const ids = ['rattles', 'cogwick', 'owl', 'turtle', 'toad', 'stag', 'quill', 'stormwing', 'sanguine', 'voidling'];
const SKILLS = Object.fromEntries(ids.map(id => [id, COMPANION_DB[id].skills.map(s => s.id)]));
const GEAR = Object.fromEntries(ids.map(id => [id, gearFor(id).map(i => ({ id: i.id, slot: i.slot }))]));
const { page, check, done } = await openFoes(process.argv[2]);
const r = await page.evaluate(({ ids, SKILLS, GEAR }) => {
    const g = window.game, out = {}, rows = Array.from({ length: 21 }, () => '.'.repeat(21));
    const put = (a, x, y) => { a.x = a.visualX = x; a.y = a.visualY = y; };
    const room = (cid, { tier = 1, hero = [19, 20], lead = false } = {}) => {
        g.meta.companions = { ...g.meta.companions, [cid]: { unlocked: true, tier, bondXp: 0 } }; g.meta.party = [cid]; g.meta.partySlots = 1;
        window.__room({ rows, hero }); g.level = 5; g.enemies = []; g.zones = []; g.playerTraps = []; g.telegraphs = []; g.fxBeam = g.fxNova = () => {}; g.stoneskinLeft = 0;
        const c = g.makeCompanion(cid, 12); put(c, 20, 20); g.allies = [c]; g.activeLeaderId = lead ? cid : 'hero';
        Object.assign(g.player, { hp: 1000, maxHp: 1000, mp: 10, maxMp: 100, statuses: [], bubble: null, blessTurns: 0, tailwindTurns: 0, refractTurns: 0 }); g.updateFOV(); for (const f of g.fog) f.fill(2);
        c.crit = 0; c.gauge = 0; c.atk = 100; return c;
    };
    const foe = (x, y, o = {}) => window.__foe(x, y, { hp: 5000, maxHp: 5000, def: 0, atk: 20, aware: true, codexKey: 'goblin_scout', ...o });
    const st = (e, t) => (e.statuses.find(s => s.type === t) || { turns: 0 }).turns;
    const cast = (c, id, manual = true) => { c.skills = [id, null]; c.skillCd = 0; c.energy = 100; return g.useCompanionSkill(c, { slot: 0, manual }); };
    const ult = c => { c.gauge = 100; const ok = g.fireCompanionUltimate(c); return ok; };
    const lost = e => 5000 - e.hp, d = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)), at = e => [e.x, e.y].join();
    const T = (name, fn, rnd = 0.5) => { try { out[name] = window.__rand(rnd, fn); } catch (e) { out[name] = 'ERR ' + e.message; } };
    // ---- Rattles
    T('rise', () => { const c = room('rattles'); g.applyStatus(c, 'burn', 3); c.hp = 1; g.damageCompanion(c, 9999, 'x'); const a = [c.down, Math.round(c.hp / c.maxHp * 100), c.statuses.length]; g.damageCompanion(c, 99999, 'x'); const b = c.down; c.down = false; c.hp = 1; g.companionKitFloorStart(c); g.damageCompanion(c, 99999, 'x'); return [...a, b, c.down]; });
    T('bone_throw', () => { const c = room('rattles'), e = foe(24, 20); return [cast(c, 'bone_throw'), lost(e), c.x]; });
    T('shield_bash', () => { const c = room('rattles'), e = foe(21, 20); return [cast(c, 'shield_bash'), lost(e), st(e, 'stun')]; });
    T('second_wind', () => { const c = room('rattles'); const full = cast(c, 'second_wind'); c.maxHp = 200; c.hp = 150; const calm = cast(c, 'second_wind', false); c.hp = 100; const ok = cast(c, 'second_wind', false); return [full, calm, ok, c.hp]; });
    T('risen_guard', () => { const n = {}; for (const tier of [1, 5]) { const c = room('rattles', { tier }); c.atk = 100; foe(23, 20); ult(c); const s = g.ownedSummons('rattles'); n[tier] = [s.length, s[0].atk, s[0].turnsLeft]; } return n; });
    // ---- Cogwick
    T('turret', () => { const c = room('cogwick'), none = cast(c, 'turret', false), e = foe(23, 20); const ok = cast(c, 'turret', false); const t = g.ownedSummons('cogwick')[0], where = at(t); const turns = t.turnsLeft; put(g.player, 12, 12); c.down = true; g.updateAllies(); return [none, ok, turns, lost(e), at(t) === where]; });
    T('turretCap', () => { const c = room('cogwick'); foe(23, 20); cast(c, 'turret'); cast(c, 'turret'); return [cast(c, 'turret'), g.ownedSummons('cogwick').length]; });
    T('turretWall', () => { const c = room('cogwick'); foe(23, 20); cast(c, 'turret'); const t = g.ownedSummons('cogwick')[0]; for (let y = 10; y < 31; y++) g.map[y][22] = 0; g.updateAllies(); return g.enemies[0].hp; });
    T('shrapnel_mine', () => { const c = room('cogwick'), a = foe(23, 20), b = foe(23, 21); const ok = cast(c, 'shrapnel_mine', false), m = g.playerTraps[0]; if (!m) return 'no mine'; put(a, m.x, m.y); put(b, m.x, m.y + 1); g.checkPlayerTrapTrigger(a); return [ok, lost(a), lost(b), g.playerTraps.length]; });
    T('overclock', () => { const c = room('cogwick'), none = cast(c, 'overclock'), e = foe(23, 20); cast(c, 'turret'); const ok = cast(c, 'overclock', false); c.down = true; g.updateAllies(); return [none, ok, lost(e)]; });
    T('siege_engine', () => { const c = room('cogwick'), a = foe(24, 20), b = foe(25, 20), z = foe(28, 20); ult(c); const s = g.ownedSummons('cogwick')[0], turns = s.turnsLeft; c.down = true; g.updateAllies(); return [turns, lost(a), lost(b), lost(z)]; });
    T('siegeNoRoom', () => { const c = room('cogwick'); foe(23, 20); for (const [x, y] of [[19, 19], [20, 19], [21, 19], [21, 20], [19, 21], [20, 21], [21, 21]]) g.map[y][x] = 0; g.player.hp = 500; const mods = g.ultimateMods; g.ultimateMods = a => ({ ...mods.call(g, a), heal: 12 }); let ok; try { ok = ult(c); } finally { g.ultimateMods = mods; } return [ok, c.gauge, g.player.hp, g.ownedSummons('cogwick').length]; });
    T('mineRenew', () => { const c = room('cogwick'); foe(24, 20); g.playerTraps = [{ x: 5, y: 5, dmg: 9 }, { x: 1, y: 1, dmg: 0, mine: { raw: 1 } }, { x: 2, y: 1, dmg: 0, mine: { raw: 1 } }]; const ok = cast(c, 'shrapnel_mine', false), t = g.playerTraps; return [ok, t.filter(m => m.mine).length, t.some(m => m.x === 1), t.some(m => m.x === 5)]; });
    T('machineTurns', () => { const c = room('cogwick'), e = foe(23, 20); cast(c, 'turret'); const t = g.ownedSummons('cogwick')[0]; c.down = true; let n = 0; for (let i = 0; i < 30 && g.allies.includes(t); i++) { const hp = e.hp; g.updateAllies(); if (e.hp < hp) n++; } return n; });
    T('mineWall', () => { room('cogwick'); const a = foe(23, 20), b = foe(24, 21); g.map[20][24] = 0; g.map[21][23] = 0; g.playerTraps = [{ x: 23, y: 20, dmg: 0, mine: { raw: 130, by: 'x' } }]; g.checkPlayerTrapTrigger(a); return [lost(a), lost(b)]; });
    T('rescueTile', () => { const n = []; for (const down of [false, true]) { const c = room('cogwick', { hero: [19, 20] }); c.down = down; g.captives = [{ x: 20, y: 20, rescued: false }]; const turn = g.postTurnSystems; g.postTurnSystems = () => {}; let shared; try { g.executeTurn(1, 0); const a = g.allies; shared = a.length === 2 && at(a[0]) === at(a[1]); for (const k of a) put(k, 20, 20); g.executeTurn(1, 0); n.push(shared, g.allies.some(k => at(k) === at(g.player))); } finally { delete g.postTurnSystems; if (g.postTurnSystems !== turn) g.postTurnSystems = turn; } g.captives = []; } return n; });
    // ---- Hoarfrost Owl
    T('rimeMarks', () => { room('owl'); const e = foe(22, 20, { isBoss: true, ai: 'telegraph', phase: 1, atk: 100, name: 'Boss' }); const mark = () => { g.telegraphs = []; g.runEnemyAction(e); return g.telegraphs[0] ? g.telegraphs[0].dmg : 0; }; const plain = mark(); g.applyStatus(e, 'chill', 60); return [plain, mark()]; }, 0.01);
    T('rimeguard', () => { room('owl'); const e = foe(21, 20, { atk: 100 }); const p = g.enemyAttackPower(e); g.applyStatus(e, 'chill', 3); return g.enemyAttackPower(e) / p; });
    T('ice_gust', () => { const c = room('owl'), a = foe(22, 20), b = foe(18, 20), z = foe(24, 20); return [cast(c, 'ice_gust'), lost(a), st(a, 'chill') > 0, lost(b), lost(z)]; });
    T('icicle', () => { const c = room('owl'), a = foe(25, 20); cast(c, 'icicle'); const x = lost(a); g.enemies = []; const b = foe(25, 20); g.applyStatus(b, 'chill', 5); cast(c, 'icicle'); return [x, lost(b)]; });
    T('frost_ring', () => { const c = room('owl'), a = foe(18, 20), z = foe(23, 20); return [cast(c, 'frost_ring', false), a.x, st(a, 'chill') > 0, st(z, 'chill')]; });
    T('whiteout', () => { const c = room('owl'), a = foe(23, 20), b = foe(24, 22, { isBoss: true }); ult(c); return [st(a, 'stun'), st(b, 'stun'), st(a, 'chill') >= 4, lost(a)]; });
    // ---- Tidehome Turtle
    T('tide_shell', () => { const c = room('turtle'); g.companionKitFloorStart(c); const b = g.player.bubble.hp; const dmg = g.damagePlayer(60); const mid = [g.player.hp, g.player.bubble.hp, dmg]; g.damagePlayer(100); return [b, ...mid, g.player.hp, !!g.player.bubble]; });
    T('bubble', () => { const c = room('turtle'), calm = cast(c, 'bubble', false); foe(18, 20); const ok = cast(c, 'bubble', false); const h = g.player.bubble.hp; for (let i = 0; i < 5; i++) g.tickPartyBoons(); return [calm, ok, h, !!g.player.bubble]; });
    T('bubbleKeeps', () => { const c = room('turtle'); g.shieldHero(300, 9); g.shieldHero(100, 5); return g.player.bubble.hp; });
    T('undertow', () => { const c = room('turtle'), a = foe(23, 20), b = foe(20, 23, { isBoss: true }); return [cast(c, 'undertow'), a.x, b.y, st(a, 'chill')]; });
    T('shell_up', () => { const c = room('turtle'); c.def = 0; c.maxHp = c.hp = 1e5; const p = g.damageCompanion(c, 100, 'x'); foe(21, 20); c.hp = 5e4; const ok = cast(c, 'shell_up', false); return [ok, c.hp, g.damageCompanion(c, 100, 'x') / p]; });
    T('great_wave', () => { const c = room('turtle'), a = foe(22, 20), z = foe(26, 20); ult(c); return [lost(a), a.x, st(a, 'chill') > 0, lost(z)]; });
    // ---- Bog Toad
    T('slow_venom', () => { const c = room('toad'), e = foe(21, 20); g.companionBasicAttack(c, e); return st(e, 'poison'); }, 0.1);
    T('tongue_lash', () => { const c = room('toad'), e = foe(24, 20); const ok = cast(c, 'tongue_lash'); const near = d(c, e); const b = foe(20, 24, { isBoss: true }); g.enemies = [b]; cast(c, 'tongue_lash'); return [ok, near, lost(e), at(b), lost(b)]; });
    T('bubbleWaits', () => { const c = room('turtle'); foe(18, 20); g.shieldHero(100); const wait = cast(c, 'bubble', false); g.player.bubble.hp = 20; const thin = cast(c, 'bubble', false); return [wait, thin]; });
    T('swallowApart', () => { const c = room('toad'), e = foe(23, 20); ult(c); put(c, 14, 14); g.tickCompanionKit(c); return [lost(e), !!e.held, c.holdTurns, st(e, 'stun')]; });
    T('swallowStays', () => { const c = room('toad'), e = foe(23, 20); ult(c); put(g.player, 12, 12); const was = at(c); g.companionAct(c); g.companionAct(c); return [at(c) === was, !!e.held]; });
    T('bileAgain', () => { const c = room('toad'), e = foe(24, 20); g.applyStatus(e, 'poison', 3); return [cast(c, 'bile_spit', false), cast(c, 'bile_spit'), lost(e)]; });
    T('undertowAgain', () => { const c = room('turtle'), e = foe(23, 20); g.applyStatus(e, 'chill', 3); return [cast(c, 'undertow'), e.x]; });
    T('swallowCorner', () => { const c = room('toad'); foe(23, 20); for (let y = 10; y < 31; y++) g.map[y][22] = 0; g.player.hp = 500; const auto = g.companionAutoUlt(c), ok = ult(c); return [auto, ok, c.gauge]; });
    T('bile_spit', () => { const c = room('toad'), e = foe(24, 20); return [cast(c, 'bile_spit'), lost(e), st(e, 'poison')]; });
    T('belly_flop', () => { const c = room('toad'), a = foe(23, 20), b = foe(23, 21); return [cast(c, 'belly_flop', false), d(c, a), lost(a), lost(b)]; });
    T('swallow', () => { const c = room('toad'), e = foe(23, 20); ult(c); const near = d(c, e), stun = st(e, 'stun'); for (let i = 0; i < 4; i++) g.tickCompanionKit(c); return [near, stun, lost(e), d(c, e) > 1, !!e.held, c.gauge]; });
    T('swallowBoss', () => { const c = room('toad'), e = foe(23, 20, { isBoss: true }); ult(c); for (let i = 0; i < 4; i++) g.tickCompanionKit(c); return [at(e), lost(e)]; });
    T('swallowDown', () => { const c = room('toad'), e = foe(23, 20); ult(c); g.knockDownCompanion(c, 'x'); g.companionTurn(c); return [!!e.held, st(e, 'stun')]; });
    // ---- Dawn Stag
    T('gentle_dawn', () => { room('stag'); g.player.hp = 500; const e = foe(23, 20, { xpReward: 0 }); e.hp = 0; g.checkEnemyDeaths(); return g.player.hp; });
    T('dawnAll', () => { const n = []; for (const o of [{ isBoss: true }, { noDrop: true }]) { room('stag'); g.player.hp = 500; const e = foe(23, 20, { xpReward: 0, ...o }); e.hp = 0; g.checkEnemyDeaths(); n.push(g.player.hp); } return n; });
    T('radiant_charge', () => { const c = room('stag'), a = foe(21, 20), b = foe(23, 20), z = foe(20, 22); return [cast(c, 'radiant_charge'), at(c), lost(a), lost(b), lost(z)]; });
    T('blessing', () => { const c = room('stag'), e = foe(21, 20); const p = g.applyDamageToEnemy(e, 100, { by: c }); const ok = cast(c, 'blessing', false); const w = g.applyDamageToEnemy(e, 100, { world: true }); const m = g.applyDamageToEnemy(e, 100, { by: c }) / p; for (let i = 0; i < 3; i++) g.tickPartyBoons(); return [ok, m, w / p, g.applyDamageToEnemy(e, 100, { by: c }) / p]; });
    T('judgement', () => { const c = room('stag'), a = foe(22, 20), b = foe(24, 20, { elite: true, maxHp: 4000, hp: 4000 }); cast(c, 'judgement'); g.enemies = [a]; const hb = 4000 - b.hp; cast(c, 'judgement'); return [hb, lost(a)]; });
    T('daybreak', () => { const c = room('stag', { tier: 5 }); c.atk = 100; const w = g.makeCompanion('wolf', 12); put(w, 18, 18); w.down = true; w.hp = 0; g.allies.push(w); const e = foe(23, 20); g.player.hp = 500; ult(c); return [lost(e), st(e, 'burn'), g.player.hp, w.down, Math.round(w.hp / w.maxHp * 10)]; });
    // ---- Quillstone
    T('glass_spines', () => { const c = room('quill'), e = foe(21, 20); c.def = 0; c.hp = c.maxHp = 1e5; const p = g.damageCompanion(c, 200, 'x', e); const one = lost(e) / p; cast(c, 'curl_up'); e.hp = 5000; const q = g.damageCompanion(c, 200, 'x', e); return [one, q / p, lost(e) / q]; });
    T('quill_burst', () => { const c = room('quill'), a = foe(22, 20), b = foe(20, 21), z = foe(23, 20); return [cast(c, 'quill_burst', false), lost(a), lost(b), lost(z)]; });
    T('refraction', () => { const c = room('quill'), e = foe(18, 20); const ok = cast(c, 'refraction', false); const dot = g.damagePlayer(10, { dot: true }); const a = g.damagePlayer(100), b = g.damagePlayer(100); return [ok, dot > 0, a, lost(e), b > 0]; });
    T('shard_storm', () => { const c = room('quill'), e = foe(24, 20); ult(c); const one = lost(e); for (let i = 0; i < 4; i++) g.tickCompanionKit(c); return [one, lost(e), c.gauge]; });
    // ---- Stormwing
    T('arc_feathers', () => { const c = room('stormwing'), a = foe(21, 20), b = foe(22, 21); for (let i = 0; i < 3; i++) g.companionBasicAttack(c, a); const x = lost(b); g.companionBasicAttack(c, a); return [x, lost(b)]; });
    T('chain_bolt', () => { const c = room('stormwing'), a = foe(24, 20), b = foe(26, 20), z = foe(26, 26); return [cast(c, 'chain_bolt'), lost(a), lost(b), lost(z)]; });
    T('static_charge', () => { const c = room('stormwing'), a = foe(21, 20), b = foe(22, 21); const ok = cast(c, 'static_charge', false); g.companionBasicAttack(c, a); return [ok, lost(a), lost(b)]; });
    T('tailwind', () => { const c = room('stormwing'), e = foe(18, 20); const ok = cast(c, 'tailwind', false); const dodge = g.tryAvoidAttack(e, true); for (let i = 0; i < 4; i++) g.tickPartyBoons(); return [ok, dodge, g.tryAvoidAttack(e, true)]; }, 0.2);
    T('thunderhead', () => { const c = room('stormwing'), e = foe(25, 20); ult(c); for (let i = 0; i < 7; i++) g.tickCompanionKit(c); return [lost(e), c.gauge]; });
    // ---- Sanguine
    T('shared_blood', () => { const c = room('sanguine'), e = foe(21, 20); c.maxHp = 1000; c.hp = 100; g.player.hp = 500; g.companionAttack(c, e); return [c.hp, g.player.hp]; });
    T('drain', () => { const c = room('sanguine'), e = foe(23, 20); c.maxHp = 1000; c.hp = 100; g.player.hp = 500; return [cast(c, 'drain'), lost(e), c.hp, g.player.hp]; });
    T('blood_pact', () => { const c = room('sanguine'); c.maxHp = c.hp = 200; const full = cast(c, 'blood_pact'); g.player.hp = 500; const ok = cast(c, 'blood_pact', false); const a = [c.hp, g.player.hp]; c.hp = 60; return [full, ok, ...a, cast(c, 'blood_pact', false)]; });
    T('frenzy', () => { const c = room('sanguine'), e = foe(21, 20); c.def = 0; c.hp = c.maxHp = 1e5; const p = g.damageCompanion(c, 100, 'x'); const ok = cast(c, 'frenzy', false); g.companionAttack(c, e); return [ok, lost(e), g.damageCompanion(c, 100, 'x') / p]; });
    T('crimson_feast', () => { const c = room('sanguine'), a = foe(23, 20), b = foe(20, 23); c.maxHp = 1000; c.hp = 100; g.player.hp = 500; ult(c); return [lost(a), lost(b), c.hp >= 150, g.player.hp]; });
    // ---- Null
    T('phase', () => { const c = room('voidling'), e = foe(21, 20); put(g.player, 14, 14); const dmg = g.damageCompanion(c, 500, 'x', e); return [dmg, d(c, g.player)]; }, 0.1);
    T('phaseLead', () => { const c = room('voidling', { lead: true }), e = foe(21, 20); put(g.player, 14, 14); return [g.damageCompanion(c, 500, 'x', e), at(c)]; }, 0.1);
    T('banish', () => { const c = room('voidling'), e = foe(21, 20), b = foe(18, 20); const ok = cast(c, 'banish', false); return [ok, lost(b), d(b, { x: 18, y: 20 }) >= 4, lost(e), g.isPlayerImmune()]; });
    T('banishChasm', () => { let bad = 0; for (let i = 0; i < 25; i++) { const c = room('voidling'), e = foe(21, 20); for (let y = 10; y < 31; y++) g.map[y][25] = 11; window.__rand(i / 25, () => cast(c, 'banish')); if (e.x > 25) bad++; } return bad; });
    T('echoSpell', () => { const c = room('voidling'), a = foe(18, 20), b = foe(24, 20); g.lastPlayerTarget = a; g.player.turnNo = (g.player.turnNo || 0) + 1; b.hp -= g.applyDamageToEnemy(b, 10); const l = [lost(a), lost(b)]; const ok = cast(c, 'echo'); g.lastPlayerTarget = null; return [ok, lost(a) - l[0], lost(b) - l[1] > 100]; });
    T('banishNever', () => { const c = room('voidling'); foe(21, 20, { isBoss: true }); foe(20, 21, { ai: 'rooted' }); return cast(c, 'banish'); });
    T('gravity_well', () => { const c = room('voidling'), a = foe(22, 20), b = foe(22, 23), k = foe(24, 18); const ok = cast(c, 'gravity_well', false); return [ok, lost(a), lost(b), d(a, b) <= 1, d(a, k) <= 1]; });
    T('echo', () => { const c = room('voidling'), e = foe(25, 20); const none = cast(c, 'echo'); g.lastPlayerTarget = e; const ok = cast(c, 'echo', false); g.lastPlayerTarget = null; return [none, ok, lost(e)]; });
    T('event_horizon', () => { const c = room('voidling'), a = foe(23, 20, { maxHp: 6000 }), b = foe(23, 23), k = foe(20, 24); ult(c); return [lost(a), lost(b), d(a, b), at(a)]; });
    // ---- all ten
    // no two actors on one tile, never in a wall, whatever is cast into a crowd in a narrow place
    T('crowd', () => { const bad = []; for (const id of ids) for (const sk of [0, 1, 2, 'ult']) for (const lead of [false, true]) { const c = room(id, { lead }); for (let y = 10; y < 31; y++) for (let x = 10; x < 31; x++) if (y < 19 || y > 21) g.map[y][x] = 0;
        for (let x = 21; x < 27; x++) foe(x, 20 + (x % 3) - 1, x === 24 ? { isBoss: true } : x === 25 ? { ai: 'rooted' } : {}); const boss = g.enemies.find(e => e.isBoss), root = g.enemies.find(e => e.ai === 'rooted'), was = at(boss) + at(root); g.lastPlayerTarget = g.enemies[1];
        if (sk === 'ult') ult(c); else cast(c, SKILLS[id][sk]); if (at(boss) + at(root) !== was) bad.push(`${id} ${sk} moved a guardian or a rooted foe`); for (let i = 0; i < 3; i++) g.postTurnSystems();
        const all = [g.player, ...g.allies.filter(a => !a.down), ...g.enemies.filter(e => !e.dying && e.hp > 0)], seen = new Set(); for (const a of all) { if (seen.has(at(a)) || !g.map[a.y][a.x]) bad.push(`${id} ${sk} ${lead} ${a.name} ${at(a)}`); seen.add(at(a)); } } return bad; });
    T('hidden', () => { const bad = []; for (const id of ids) for (const sk of SKILLS[id]) for (const how of ['under', 'dying', 'wall']) { const c = room(id); put(g.player, 12, 12); g.player.hp = 1000; const e = foe(how === 'wall' ? 22 : 21, 20, how === 'wall' ? {} : { [how]: true }); if (how === 'wall') for (let y = 10; y < 31; y++) g.map[y][21] = 0; g.lastPlayerTarget = e; const h = e.hp, w = at(e); cast(c, sk, false); if (e.hp !== h || at(e) !== w || e.statuses.length) bad.push(sk + ' ' + how); } return bad; });
    T('save', () => { const bad = []; for (const id of ids) { const c = room(id); foe(22, 20); ult(c); cast(c, SKILLS[id][0]); const s = JSON.stringify(g.serializeRun()); if (/null,"hp"|Infinity/.test(s)) bad.push(id); localStorage.setItem('archonDescent_autosave', s); g.resumeRun(); g.ui.closeAllModals(); try { for (let i = 0; i < 6; i++) g.postTurnSystems(); } catch (e) { bad.push(id + ' ' + e.message); } } return bad; });
    T('gear', () => { const bad = []; for (const id of ids) for (const slot of ['weapon', 'armor']) for (const it of GEAR[id].filter(i => i.slot === slot)) { const c = room(id, { tier: 5 }); c.gear[slot] = { id: it.id, tier: 5 }; g.refreshCompanionStats(c); foe(22, 20); foe(18, 20); try { cast(c, SKILLS[id][0]); ult(c); for (let i = 0; i < 3; i++) g.postTurnSystems(); } catch (e) { bad.push(it.id + ' ' + e.message); } } return bad; });
    T('floorEnds', () => { const c = room('stag'); cast(c, 'blessing'); g.shieldHero(50, 5); g.companionFloorStart(); return [g.player.blessTurns, !!g.player.bubble]; });
    return out;
}, { ids, SKILLS, GEAR });
const same = (a, w) => typeof w === 'number' && typeof a === 'number' ? Math.abs(a - w) <= Math.max(0.03, Math.abs(w) * 0.03) : JSON.stringify(a) === JSON.stringify(w);
const is = (name, want, label = name) => check(label, Array.isArray(want) && Array.isArray(r[name]) ? want.length === r[name].length && want.every((w, i) => same(r[name][i], w)) : same(r[name], want), `${JSON.stringify(r[name])} wanted ${JSON.stringify(want)}`);
is('rise', [false, 40, 0, true, false], 'Rise Again: once per floor, with 40% HP'); is('bone_throw', [true, 110, 20]); is('shield_bash', [true, 100, 1]); is('second_wind', [false, false, true, 160]);
check('risen_guard', JSON.stringify(r.risen_guard) === '{"1":[2,60,13],"5":[3,60,13]}', JSON.stringify(r.risen_guard));
is('rescueTile', [false, false, false, false], 'a rescued captive never shares a tile, and swapping clears the whole tile'); is('machineTurns', 11, 'a turret shoots on every turn it promises'); is('mineWall', [130, 0], 'a blast stops at walls'); is('rimeMarks', [200, 176], "a chilled guardian's marked blows are softer too"); is('bubbleWaits', [false, true], 'the AI keeps a lasting shield'); is('swallowApart', [0, false, 0, 0], 'apart from the toad the foe is free'); is('swallowStays', [true, true]); is('dawnAll', [520, 520], 'guardians and falls count'); is('banishChasm', 0); is('echoSpell', [true, 0, true], 'Echo follows spells');
is('turret', [false, true, 12, 50, true], 'a turret stands still and shoots without its maker'); is('turretCap', [false, 2]); is('turretWall', 5000, 'a turret never shoots through walls'); is('shrapnel_mine', [true, 130, 130, 0]); is('overclock', [false, true, 100]); is('siege_engine', [12, 120, 60, 0]); is('siegeNoRoom', [false, 100, 500, 0], 'with no room to build nothing is spent or healed'); is('mineRenew', [true, 2, false, true], 'a third mine replaces the oldest');
is('rimeguard', 0.88); is('ice_gust', [true, 80, true, 0, 0]); is('icicle', [120, 180]); is('frost_ring', [true, 17, true, 0]); is('whiteout', [2, 1, true, 0]);
is('tide_shell', [100, 1000, 40, 0, 940, false]); is('bubble', [false, true, 120, false]); is('bubbleKeeps', 300); is('undertow', [true, 22, 23, 3]); is('shell_up', [true, 65000, 0.4]); is('great_wave', [120, 24, true, 0]);
is('slow_venom', 3); is('tongue_lash', [true, 1, 100, '20,24', 100]); is('bile_spit', [true, 80, 5]); is('bileAgain', [false, true, 80], 'pressed by hand it hits a poisoned foe too'); is('undertowAgain', [true, 22]); is('swallowCorner', [false, false, 100], 'no bite without a clear line'); is('belly_flop', [true, 1, 90, 90]); is('swallow', [1, 3, 300, true, false, 0]); is('swallowBoss', ['23,20', 100]); is('swallowDown', [false, 0], 'a fallen toad lets go');
is('gentle_dawn', 520); is('radiant_charge', [true, '24,20', 120, 120, 0]); is('blessing', [true, 1.2, 1, 1]); is('judgement', [200, 150]); is('daybreak', [100, 4, 700, false, 3]);
is('glass_spines', [0.25, 0.5, 0.5]); is('quill_burst', [true, 80, 80, 0]); is('refraction', [true, true, 0, 100, true]); is('shard_storm', [70, 210, 0]);
is('arc_feathers', [0, 60]); is('chain_bolt', [true, 70, 70, 0]); is('static_charge', [true, 130, 78]); is('tailwind', [true, true, false]); is('thunderhead', [600, 0]);
is('shared_blood', [120, 510]); is('drain', [true, 110, 144, 522]); is('blood_pact', [false, true, 160, 620, false]); is('frenzy', [true, 140, 1.2]); is('crimson_feast', [100, 100, true, 570]);
is('phase', [0, 1]); is('phaseLead', [0, '20,20'], 'the steered companion is never moved by Phase'); is('banish', [true, 60, true, 0, false], 'Banish takes the foe on the hero first'); is('banishNever', false); is('gravity_well', [true, 50, 50, true, true]); is('echo', [false, true, 150]); is('event_horizon', [180, 180, 1, '23,20']);
for (const k of ['crowd', 'hidden', 'save', 'gear']) check(k, Array.isArray(r[k]) && r[k].length === 0, JSON.stringify(r[k]).slice(0, 700));
is('floorEnds', [0, false], 'buffs end with the floor');
await done();
