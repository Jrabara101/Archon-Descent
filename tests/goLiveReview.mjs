// Stage 4C final review: one check per finding. Usage: node tests/goLiveReview.mjs [url]
import { openDuel } from './guardianArena.mjs';
const { page, check, done } = await openDuel(process.argv[2]);
const r = await page.evaluate(async () => {
    const out = {}, { SKILL_ACTIONS } = await import('/src/game/skillActions.js'), { TILE } = await import('/src/game/terrain.js'), { ACHIEVEMENTS_DB } = await import('/src/game/data.js'); let d, g, b, p;
    const duel = (id, o) => { d = window.__duel(id, o); ({ g, b, p } = d); p.hp = p.maxHp = 100000; return d; };
    const wolf = (x, y) => { const c = g.makeCompanion('wolf', 5); Object.assign(c, { x, y, visualX: x, visualY: y, hp: 1e5, maxHp: 1e5 }); g.allies = [c]; return c; };
    const logs = fn => { const got = [], real = g.logMessage; g.logMessage = t => got.push(t); try { fn(); } finally { g.logMessage = real; } return got.join(' | '); };
    const marks = () => window.__marks().map(String);
    // 1. Under water nothing takes its health, however the harm arrives
    const dive = o => { duel('leviathan', o); window.__turn(1); return b.under; };
    out.under = {}; for (const s of ['poison', 'bleed', 'burn']) { dive(); g.applyStatus(b, s, 5); const h = b.hp; g.processStatuses(b); out.under[s] = h - b.hp; }
    dive(); { const c = wolf(b.x - 1, b.y); b.aware = true; const h = b.hp; g.ultJackpot(c, { mult: 1, extra: 0, statuses: [] }); g.checkEnemyDeaths(); out.under.jackpot = h - b.hp; out.under.target = g.ultimateTargets(c).length + g.foesAdjacentTo(c).length; }
    dive(); { const h = b.hp; b.hp -= 777; g.checkEnemyDeaths(); out.under.other = h - b.hp; b.hp = -5; g.checkEnemyDeaths(); out.under.dead = !!b.dying; }
    dive(); g.applyStatus(b, 'poison', 9); window.__put(p, 18, 24); window.__turn(3); { const h = b.hp; g.processStatuses(b); out.under.after = h - b.hp; } // up again: poison bites
    // 2. Dodging pays even when a companion stays behind
    dive(); wolf(18, 20); g.updateCompanions && 0; const real = g.companionStep; g.companionStep = () => true; window.__put(p, 18, 24); window.__turn(2); out.dodge = b.exposed > 0; g.companionStep = real; dive(); window.__turn(2); out.caught = !(b.exposed > 0);
    // 3. Bumping into it costs no turn and says why
    duel('leviathan', { hero: [18, 20], boss: [19, 20] }); window.__turn(1); { const t = p.turnNo || 0, h = b.hp, left = g.telegraphs[0].turnsLeft; out.bump = { under: b.under, text: logs(() => g.executeTurn(1, 0)), turn: (p.turnNo || 0) - t, waited: left - g.telegraphs[0].turnsLeft, hp: h - b.hp }; }
    // 4. A stunned Bishop leaves no bones
    duel('bone_bishop'); window.__turn(1); out.piles = g.destructibles.length; g.applyStatus(b, 'stun', 1); window.__turn(1); out.pilesAfter = g.destructibles.filter(o => o.type === 'bones').length; out.boneTiles = window.__tiles(TILE.BREAKABLE).length;
    // 6. Bramblewife never tells a hero on the ring to stand still
    duel('leviathan', { cd: 99 }); g.enemies = []; { const m = g.championRegistry().find(k => k.id === 'bramblewife'), e = window.__foe(22, 20, { codexKey: m.id, name: m.base.name, atk: 100, fs: { id: 'b', cd: 0, move: null } }), c = wolf(19, 20); const say = t => logs(() => m.turn(g, e, t, 3)); out.wife = { ally: say(c), on: marks().includes('18,20') }; g.telegraphs = []; e.fs.move = null; g.allies = []; out.wife.hero = say(p); }
    // 7. No leap without a mark
    duel('hollow_king', { hero: [18, 20], boss: [24, 20] }); for (let y = 10; y <= 30; y++) for (let x = 10; x <= 30; x++) if (y !== 20) g.map[y][x] = 0; for (let x = 10; x < 18; x++) g.map[20][x] = 0; p.lastSkill = 'blink'; { const h = p.hp; window.__turn(1); out.leap = { at: b.x, marks: marks().length, lost: h - p.hp }; }
    // 9. A guardian behind a wall is not in view; behind its own caps it is
    duel('rime_warden', { hero: [18, 20], boss: [23, 20], cd: 99, cls: 'mage' }); g.map[20][20] = 0; g.fog[20][23] = 1; p.mp = p.maxMp = 999; g.flyShot = (a, c, v, k, cb) => cb(); { const h = b.hp; SKILL_ACTIONS.fireball.call(g, { tier: 1, power: 1 }); out.wall = { seen: g.foeVisible(b), lost: h - b.hp }; } delete g.flyShot;
    duel('mother_mycelia', { hero: [18, 20], boss: [23, 20], cd: 99 }); g.placeDestructible(20, 20, 'puffcap'); g.fog[20][23] = 1; out.caps = g.foeVisible(b);
    out.texts = Object.fromEntries(ACHIEVEMENTS_DB.filter(a => /triple_threat|warden_breaker/.test(a.id)).map(a => [a.id, a.desc]));
    return out;
});
check('1: under water it loses nothing to poison, burns, bleeding, bites or anything else', ['poison', 'bleed', 'burn', 'jackpot', 'other', 'target'].every(k => r.under[k] === 0) && !r.under.dead && r.under.after > 0, r.under);
check('2: dodging exposes it even if a companion is caught', r.dodge && r.caught, r);
check('3: bumping into it says so and costs no turn', r.bump.under && r.bump.turn === 0 && r.bump.waited === 0 && /under (the )?water/i.test(r.bump.text) && !/ward/.test(r.bump.text), r.bump);
check('4: a stunned Bishop leaves no bones', r.piles === 2 && r.pilesAfter === 0 && r.boneTiles === 0, r);
check('6: Bramblewife says "do not move" only to the one inside the ring', r.wife.on && !/do not move/i.test(r.wife.ally) && /step/i.test(r.wife.ally) && /do not move/i.test(r.wife.hero), r.wife);
check('7: the Hollow King never leaps in unannounced', r.leap.marks > 0 || (r.leap.at === 24 || r.leap.at === 23) && r.leap.lost === 0, r.leap);
check('9: a wall hides a guardian, its own caps do not', !r.wall.seen && r.wall.lost === 0 && r.caps, r);
check('10: the achievements name their biomes', Object.values(r.texts).every(t => /Catacombs/.test(t) && /Void/.test(t)) && /Drowned/.test(r.texts.warden_breaker), r.texts);
await page.evaluate(() => { window.game.ui.closeAllModals(); window.game.ui.navigate('modes'); }); await page.waitForTimeout(400);
const modes = await page.locator('body').innerText();
check('5: the Boss Rush card says six guardians', /six floor guardians/i.test(modes) && !/all four/i.test(modes), modes.slice(0, 400));
await done();
