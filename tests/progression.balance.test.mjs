// Balance guard: simulates a run with the measured FLOOR_MODEL and checks the spec's pace and
// hits-to-kill targets (spec 5.3/5.4). Tuning lives in src/game/progression.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    levelStats, computeHit, scaleEnemy, ELITE_MULT, BOSS_MULT, gearStatBonus, hazardScale,
    paceLevelAtDepth, FLOOR_MODEL, MAX_LEVEL,
} from '../src/game/progression.js';

const GLASS = ['mage', 'rogue', 'necromancer', 'ranger'];
const TANK = ['warrior', 'paladin'];
const DEPTHS = [5, 10, 20, 30, 40];
const median = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const hits = (atk, def, hp) => Math.ceil(hp / computeHit(atk, def, { variance: false }));
// Ruling (ledger, Task 2): medians must sit inside the spec range widened by 1 hit each side.
const within = (v, [lo, hi], label) => assert.ok(v >= lo - 1 && v <= hi + 1, `${label}: ${v} not in [${lo}, ${hi}] ±1`);

function fight(cls, depth) {
    const lvl = paceLevelAtDepth(depth);
    const s = levelStats(cls, lvl);
    const g = gearStatBonus(depth, 1.5);
    const atk = s.atk + g, def = s.def + g;
    const e = scaleEnemy(FLOOR_MODEL.avgBase(depth), depth);
    const boss = { hp: e.hp * BOSS_MULT.hp, atk: e.atk * BOSS_MULT.atk, def: e.def * BOSS_MULT.def };
    return {
        maxHp: s.maxHp,
        p: hits(atk, e.def, e.hp), pe: hits(atk, e.def, e.hp * ELITE_MULT.hp), pb: hits(atk, boss.def, boss.hp),
        e: hits(e.atk, def, s.maxHp), ee: hits(e.atk * ELITE_MULT.atk, def, s.maxHp), eb: hits(boss.atk, def, s.maxHp),
        hit: computeHit(e.atk, def, { variance: false }),
    };
}

test('pace: level by depth matches the spec targets', () => {
    const l10 = paceLevelAtDepth(10), l20 = paceLevelAtDepth(20), l40 = paceLevelAtDepth(40);
    assert.ok(l10 >= 9 && l10 <= 11, `depth 10 -> L${l10}`);
    assert.ok(l20 >= 18 && l20 <= 22, `depth 20 -> L${l20}`);
    assert.ok(l40 >= 28 && l40 <= 32, `depth 40 -> L${l40}`);
    assert.ok(paceLevelAtDepth(200) <= MAX_LEVEL);
});

test('player hits to kill (median of all classes) stay in range', () => {
    for (const d of DEPTHS) {
        const all = [...GLASS, ...TANK].map(c => fight(c, d));
        within(median(all.map(r => r.p)), [2, 4], `d${d} normal`);
        within(median(all.map(r => r.pe)), [5, 7], `d${d} elite`);
        within(median(all.map(r => r.pb)), [15, 25], `d${d} guardian`);
    }
});

test('enemy hits to kill glass classes (median) stay in range', () => {
    for (const d of DEPTHS) {
        const g = GLASS.map(c => fight(c, d));
        within(median(g.map(r => r.e)), [6, 8], `d${d} normal`);
        within(median(g.map(r => r.ee)), [4, 6], `d${d} elite`);
        within(median(g.map(r => r.eb)), [3, 5], `d${d} guardian`);
    }
});

test('tanks outlast glass classes and hit their range from depth 20', () => {
    for (const d of DEPTHS) {
        const g = median(GLASS.map(c => fight(c, d).e));
        const t = TANK.map(c => fight(c, d));
        assert.ok(median(t.map(r => r.e)) >= 1.5 * g, `d${d} tanks ${median(t.map(r => r.e))} vs glass ${g}`);
        if (d >= 20) {
            within(median(t.map(r => r.e)), [12, 16], `d${d} tank normal`);
            within(median(t.map(r => r.ee)), [9, 12], `d${d} tank elite`);
            within(median(t.map(r => r.eb)), [7, 10], `d${d} tank guardian`);
        }
    }
});

test('anti-goals: nobody is immune and nobody is one-shot', () => {
    for (const d of [1, 2, 3, ...DEPTHS, 50]) {
        for (const c of [...GLASS, ...TANK]) {
            const r = fight(c, d);
            assert.ok(r.hit >= 0.03 * r.maxHp, `${c} d${d}: hit ${r.hit} < 3% of ${r.maxHp}`);
            assert.ok(r.e >= 3, `${c} d${d}: dies in ${r.e} normal hits`);
        }
    }
});

test('gear and hazards scale with depth', () => {
    assert.ok(gearStatBonus(20, 1.5) > gearStatBonus(5, 1.5));
    assert.equal(hazardScale(1), 1);
    assert.ok(hazardScale(20) > hazardScale(10));
    assert.equal(scaleEnemy({ hp: 10, atk: 5, def: 1, xp: 20 }, 0).hp, 10);
});
