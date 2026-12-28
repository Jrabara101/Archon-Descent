// Stage 4C Task 4: the four alternate guardians. Usage: node tests/guardianAlts.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const r = await page.evaluate(async () => {
    const out = {}, { TILE } = await import('/src/game/terrain.js'), { SKILL_ACTIONS } = await import('/src/game/skillActions.js'), H = await import('/src/game/guardians/hollow.js'); let d, g, b, p;
    const duel = (id, o) => { d = window.__duel(id, o); ({ g, b, p } = d); p.hp = p.maxHp = 100000; return d; };
    const hurt = fn => { const h = p.hp; fn(); return h - p.hp; }, marks = () => window.__marks().map(String), bones = () => g.destructibles.filter(o => o.type === 'bones'), lava = () => window.__tiles(TILE.LAVA).length;
    const raised = () => g.enemies.filter(e => e.boundToBoss && !e.dying);
    const cheb = (a, c) => Math.max(Math.abs(a.x - c.x), Math.abs(a.y - c.y));
    // --- Bone Bishop
    duel('bone_bishop'); window.__turn(1); out.bish = { piles: bones().length, near: bones().every(o => cheb(o, p) === 2), apart: cheb(...bones()) }; window.__turn(3); out.bish.before = raised().length; window.__turn(1); out.bish.raised = raised().length; out.bish.left = bones().length;
    duel('bone_bishop'); window.__turn(1); for (const o of bones()) g.breakDestructibleAt(o.x, o.y); out.bish.gold = g.itemsOnGround.length; window.__turn(1); out.bish.exposed = b.exposed > 0 && !b.gs.move; window.__turn(4); out.bish.none = raised().length;
    duel('bone_bishop', { phase: 2 }); window.__turn(1); out.bish.phase2 = bones().length; window.__turn(5); out.bish.raised2 = raised().length; for (let i = 0; i < 40; i++) window.__turn(1); out.bish.cap = raised().length;
    b.hp = 0; g.checkEnemyDeaths(); out.bish.clean = raised().length + bones().length;
    // --- Anvil King
    duel('anvil_king', { hero: [18, 20], boss: [28, 20] }); window.__turn(1); out.anvil = { on: marks().includes('18,20'), side: marks().includes('18,19') || marks().includes('18,22'), wait: g.telegraphs[0].turnsLeft };
    const safe = marks().includes('18,19') ? 22 : 19; window.__put(p, 18, safe); out.anvil.dodge = hurt(() => window.__turn(2)); out.anvil.lava = lava(); out.anvil.exposed = b.exposed; const under = g.map[p.y][p.x]; out.anvil.under = under; const keep = []; for (let i = 0; i < 5; i++) { window.__turn(1); keep.push(lava()); } out.anvil.cool = keep;
    duel('anvil_king'); out.anvil.stay = hurt(() => window.__turn(3));
    duel('anvil_king', { phase: 2 }); window.__turn(1); const first = marks(); window.__put(p, 18, 12); let second = null; for (let i = 0; i < 9 && !second; i++) { window.__turn(1); const m = marks(); if (m.length && !m.some(k => first.includes(k))) second = m; } out.anvil.second = !!second;
    duel('anvil_king'); window.__turn(3); g.applyStatus(b, 'stun', 1); for (let i = 0; i < 5; i++) window.__turn(1); out.anvil.stunCool = lava(); duel('anvil_king'); window.__turn(3); b.hp = 0; g.checkEnemyDeaths(); out.anvil.deathCool = lava();
    // --- Leviathan
    duel('leviathan'); window.__turn(1); out.lev = { under: b.under, n: marks().length, hit: g.applyDamageToEnemy(b, 500), seen: g.foeVisible(b), wait: g.telegraphs[0].turnsLeft }; window.__put(p, 18, 23); out.lev.dodge = hurt(() => window.__turn(2)); out.lev.at = [b.x, b.y]; out.lev.up = !b.under && b.exposed > 0 && g.foeVisible(b);
    duel('leviathan'); window.__turn(1); out.lev.stay = hurt(() => window.__turn(2)); out.lev.unexposed = !(b.exposed > 0); out.lev.beside = cheb(b, p) === 1;
    duel('leviathan', { phase: 2 }); window.__turn(1); window.__put(p, 18, 24); window.__turn(2); out.lev.again = b.under && marks().includes('18,24'); window.__put(p, 18, 20); window.__turn(2); out.lev.done = !b.under && !b.gs.move;
    duel('leviathan'); window.__turn(1); g.applyStatus(b, 'stun', 1); window.__turn(1); out.lev.stun = !b.under && marks().length === 0; duel('leviathan'); window.__turn(1); const lv = window.__reload(); out.lev.reload = lv.under && marks().length === 9; window.__turn(2); out.lev.after = !lv.under;
    // --- Hollow King
    out.kinds = Object.keys(SKILL_ACTIONS).filter(k => !H.ECHOES[k]); const echo = (skill, o = {}) => { duel('hollow_king', o); p.lastSkill = skill; window.__turn(1); };
    echo('fireball', { hero: [22, 20] }); out.hol = { bolt: marks().includes('22,20') && marks().length >= 4 }; out.hol.boltHit = hurt(() => window.__turn(1));
    echo('frost_nova', { hero: [26, 20] }); out.hol.blast = marks().length; out.hol.blastWait = g.telegraphs[0].turnsLeft; window.__put(p, 24, 20); out.hol.blastDodge = hurt(() => window.__turn(2));
    echo('frost_nova', { hero: [14, 20] }); out.hol.far = marks().length;
    echo('blink'); out.hol.leap = cheb(b, p) === 1 && marks().length === 8;
    echo('raise_skeleton'); out.hol.summon = raised().length; for (let i = 0; i < 40; i++) window.__turn(1); out.hol.summonCap = raised().length;
    echo('lay_on_hands'); out.hol.empty = b.exposed > 0 && marks().length === 0; window.__turn(1); out.hol.wait = !b.gs.move && b.gs.cd > 0;
    echo(undefined, { hero: [22, 20] }); out.hol.none = marks().length > 0;
    echo('fireball', { hero: [22, 20], phase: 2 }); window.__put(p, 22, 22); window.__turn(1); out.hol.twice = marks().length > 0;
    // --- All: stun, reload, death
    out.breaks = []; for (const id of ['bone_bishop', 'anvil_king', 'leviathan', 'hollow_king']) {
        const at = { hero: [22, 20] }, bad = k => out.breaks.push([id, k]);
        duel(id, at); p.lastSkill = 'fireball'; window.__turn(1); if (!marks().length || !b.gs.move) bad('no marks'); g.applyStatus(b, 'stun', 1); if (hurt(() => window.__turn(1)) || marks().length || b.gs.move) bad('stun');
        duel(id, at); window.__turn(1); const n = marks().length, k = window.__reload(); if (marks().length !== n || !k.gs.move) bad('reload');
        duel(id, at); window.__turn(1); b.hp = 0; g.checkEnemyDeaths(); if (marks().length) bad('death');
    }
    return out;
});
check('Bishop: two piles near you, close together, four turns to break them', r.bish.piles === 2 && r.bish.near && r.bish.apart <= 2 && r.bish.before === 0 && r.bish.raised === 2 && r.bish.left === 0, r.bish);
check('Bishop: smash them all and he is exposed; bones hold no gold', r.bish.exposed && r.bish.none === 0 && r.bish.gold === 0, r.bish);
check('Bishop: three in the second phase, never more than four servants, all gone with him', r.bish.phase2 === 3 && r.bish.raised2 === 3 && r.bish.cap <= 4 && r.bish.clean === 0, r.bish);
check('Anvil King: lanes marked two ahead, the cool lane is safe, then he is exposed', r.anvil.on && r.anvil.wait === 2 && r.anvil.dodge === 0 && r.anvil.stay > 0 && r.anvil.lava > 20 && r.anvil.under !== 7 && r.anvil.exposed > 0, r.anvil);
check('Anvil King: the lava cools, also after a stun or his death', r.anvil.cool.at(-1) === 0 && r.anvil.cool[0] > 0 && r.anvil.stunCool === 0 && r.anvil.deathCool === 0, r.anvil);
check('Anvil King: a second flood takes the other lanes', r.anvil.second, r.anvil);
check('Leviathan: under water it cannot be hurt or aimed at; it surfaces where it marked', r.lev.under && r.lev.n === 9 && r.lev.wait === 2 && r.lev.hit === 0 && !r.lev.seen && r.lev.at.join() === '18,20', r.lev);
check('Leviathan: a miss exposes it, a hit does not', r.lev.dodge === 0 && r.lev.up && r.lev.stay > 0 && r.lev.unexposed && r.lev.beside, r.lev);
check('Leviathan: dives twice when wounded; a stun brings it up; a reload keeps it under', r.lev.again && r.lev.done && r.lev.stun && r.lev.reload && r.lev.after, r.lev);
check('Hollow King: knows every skill in the game', r.kinds.length === 0, r.kinds);
check('Hollow King: bolt, blast, leap and summon each answer in kind', r.hol.bolt && r.hol.boltHit > 0 && r.hol.blast >= 20 && r.hol.blastWait === 2 && r.hol.blastDodge === 0 && r.hol.far === 0 && r.hol.leap && r.hol.summon === 1 && r.hol.summonCap <= 3, r.hol);
check('Hollow King: a gentle skill leaves the echo empty and him exposed', r.hol.empty && r.hol.wait && r.hol.none && r.hol.twice, r.hol);
check('stun, reload and death leave nothing behind', r.breaks.length === 0, r.breaks);

const s = await page.evaluate(async () => {
    const g = window.game, out = {}; const { pickGuardian } = await import('/src/game/guardians/index.js'); g.updateSettings({ storyMode: true, showHowToPlay: false });
    const meet = (on, biome, seed) => { g.meta.devNewBiomes = on; g.startGame('warrior'); g.ui.closeAllModals(); g.transition = null; if (on) g.biomePath = ['catacombs', 'forges', 'drowned', 'prism', 'storm', 'void']; const L = on ? { catacombs: 5, forges: 10, drowned: 15, void: 30, prism: 20 }[biome] : 5; if (seed) { g.dailyMode = true; g.dailySeed = seed; } g.level = L; g.generateLevel(); g.ui.closeAllModals(); return g.enemies.find(e => e.isBoss); };
    out.met = {}; for (const b of ['catacombs', 'forges', 'drowned', 'void', 'prism']) { const n = {}; for (let i = 0; i < 24; i++) { const k = meet(true, b).codexKey; n[k] = (n[k] || 0) + 1; } out.met[b] = Object.keys(n).length; }
    out.off = [...new Set(Array.from({ length: 12 }, () => meet(false, 'catacombs').codexKey))]; out.daily = [11, 12, 13, 14, 15].every(s2 => meet(true, 'void', s2).codexKey === meet(true, 'void', s2).codexKey);
    out.pick = [pickGuardian('catacombs', 0.2)?.id, pickGuardian('catacombs', 0.8), pickGuardian('prism', 0.2)?.id];
    // Story: either Void guardian ends it, once
    const opened = []; g.openEpilogue = () => opened.push(1); const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => (ms === 2400 ? f() : real(f, ms, ...a)); meet(true, 'void'); g.dailyMode = false; g.meta.stats.bossesDefeated = []; g.recordBossKill('hollow_king'); out.first = opened.length; g.recordBossKill('void_archon_prime'); out.again = opened.length; window.setTimeout = real; delete g.openEpilogue;
    g.meta.achievements = {}; g.meta.stats.bossesDefeated = ['bone_bishop', 'molten_behemoth', 'leviathan', 'hollow_king']; g.checkAchievements(); out.ach = ['triple_threat', 'warden_breaker'].every(k => g.meta.achievements[k]);
    g.startGame('mage'); g.ui.closeAllModals(); g.player.lastSkill = null; g.enemies = []; g.player.mp = 999; g.setStartingLevel && g.setStartingLevel(8); g.player.mp = 999; for (const id of [0, 1, 2]) if (g.useSlot(id)) break; out.last = g.player.lastSkill;
    return out;
});
check('each old biome has two guardians, a new one keeps its own', ['catacombs', 'forges', 'drowned', 'void'].every(b => s.met[b] === 2) && s.met.prism === 1 && s.pick[0] === 'bone_bishop' && s.pick[1] === null && s.pick[2] === 'prism_tyrant', s);
check('without the switch only the old guardian; a Daily always picks the same one', s.off.join() === 'bone_colossus' && s.daily, s);
check('either Void guardian ends the story, once; achievements take either', s.first === 1 && s.again === 1 && s.ach, s);
check('a cast skill is remembered', typeof s.last === 'string' && s.last.length > 0, s.last);
await done();
