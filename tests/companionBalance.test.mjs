import test from 'node:test';
import assert from 'node:assert/strict';
import {
    COMPANION_DB,
    COMPANION_DAMAGE_TAKEN,
    BOND_PERKS,
    bondPerkFor,
    bondHearts,
    companionStats,
    reviveCost
} from '../src/game/companionData.js';
import { gearFor, gearTier } from '../src/game/companionGearData.js';
import { COLLAR_ITEMS } from '../src/game/merchantData.js';
import { ALL_CLASSES } from '../src/game/data.js';
import { ARSENAL_DB, arsenalStatAtDepth } from '../src/game/arsenalData.js';
import {
    levelStats,
    scaleEnemy,
    FLOOR_MODEL,
    gearStatBonus,
    computeHit,
    paceLevelAtDepth
} from '../src/game/progression.js';

const median = (a) => {
    const s = [...a].sort((x, y) => x - y);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

test('anti-goal: no single companion with real Tier V gear + collar out-DPSes 6-class median player from depth 1 to 50', () => {
    const maxCollar = COLLAR_ITEMS.reduce((best, c) => ((c.stats && c.stats.atk) || 0) > ((best.stats && best.stats.atk) || 0) ? c : best, {});
    for (const d of [1, 5, 10, 20, 30, 40, 50]) {
        const lvl = paceLevelAtDepth(d);
        const e = scaleEnemy(FLOOR_MODEL.avgBase(d), d);
        const pMedDps = median(ALL_CLASSES.map(cls => {
            const p = levelStats(cls, lvl);
            return computeHit(p.atk + gearStatBonus(d, 1.5), e.def, { variance: false }) * (1 + (5 + lvl) / 100);
        }));
        const gTier = d < 5 ? 0 : d < 10 ? 3 : 5;
        for (const c of Object.values(COMPANION_DB)) {
            const bestW = gTier
                ? gearFor(c.id).filter(g => g.slot === 'weapon').map(g => gearTier(g, gTier).stats || {}).reduce((a, b) => (b.atk || 0) > (a.atk || 0) ? b : a, {})
                : {};
            const gearStats = gTier
                ? { atk: (bestW.atk || 0) + ((maxCollar.stats && maxCollar.stats.atk) || 0), crit: (bestW.crit || 0) + ((maxCollar.stats && maxCollar.stats.crit) || 0) }
                : {};
            const st = companionStats(c.id, { level: lvl, tier: d < 5 ? 3 : 5, gearStats, loyalty: 'devoted', bondHearts: 5 });
            const cHit = computeHit(st.atk, e.def * (1 - st.pierce / 100), { variance: false });
            const cDps = cHit * (st.spd / 100) * (1 + 0.5 * st.crit / 100);
            assert.ok(cDps < pMedDps * 0.70, `${c.id} at d=${d} (Lv ${lvl}): companion DPS ${cDps.toFixed(1)} >= 70% of median player ${pMedDps.toFixed(1)}`);
        }
    }
});

test('survivability: no Tier III companion is one-shot by normal enemies across depths 5..40', () => {
    for (const d of [5, 10, 20, 30, 40]) {
        const lvl = paceLevelAtDepth(d);
        const e = scaleEnemy(FLOOR_MODEL.avgBase(d), d);
        for (const c of Object.values(COMPANION_DB)) {
            const st = companionStats(c.id, { level: lvl, tier: 3, loyalty: 'content' });
            const dmg = computeHit(e.atk * COMPANION_DAMAGE_TAKEN, st.def, { variance: false });
            const htk = Math.ceil(st.maxHp / dmg);
            assert.ok(htk >= 3, `${c.id} at d=${d}: dies in ${htk} hits (hp=${st.maxHp}, dmg=${dmg})`);
        }
    }
});

test('arsenalStatAtDepth preserves base stats through B04 and scales for deeper camps', () => {
    assert.equal(arsenalStatAtDepth(18, 1, 'weapon'), 18);
    assert.equal(arsenalStatAtDepth(18, 4, 'weapon'), 18);
    assert.equal(arsenalStatAtDepth(12, 4, 'shield'), 12);

    const w12 = arsenalStatAtDepth(18, 12, 'weapon');
    const w20 = arsenalStatAtDepth(18, 20, 'weapon');
    const s20 = arsenalStatAtDepth(12, 20, 'shield');
    assert.ok(w12 > 18 && w20 > w12, `weapon scaling ${w12} -> ${w20}`);
    assert.ok(s20 > 12 && s20 < w20, `shield scaling ${s20}`);

    // At depth 20 a Tier V arsenal weapon sits cleanly in the epic band without dwarfing legendary drops
    const epic20 = gearStatBonus(20, 1.5);
    for (const item of Object.values(ARSENAL_DB).filter(a => a.slot === 'weapon')) {
        const t5 = arsenalStatAtDepth(item.tiers[4].statBonus, 20, 'weapon');
        assert.ok(t5 >= Math.round(epic20 * 0.7) && t5 <= Math.round(epic20 * 1.15), `${item.id} B20 T5 ${t5} vs epic ${epic20}`);
    }
});

test('Bond Heart perks scale 1..5 with neutral 1-heart baseline and real 2..5-heart rewards', () => {
    assert.equal(BOND_PERKS.length, 5);
    const p1 = bondPerkFor(1);
    assert.equal(p1.startAffection, 60);
    assert.equal(p1.gaugeMult, 1);
    assert.equal(p1.reviveMult, 1);
    assert.equal(p1.statMult, 1);
    assert.equal(p1.canRename, false);

    const p2 = bondPerkFor(2);
    assert.equal(p2.startAffection, 70);

    const p3 = bondPerkFor(3);
    assert.ok(p3.gaugeMult > 1 && p3.memoryBark);

    const p4 = bondPerkFor(4);
    assert.equal(p4.startAffection, 80);
    assert.ok(p4.reviveMult < 1);
    assert.ok(reviveCost(10, 4) < reviveCost(10, 1));
    assert.equal(reviveCost(10, 1), reviveCost(10));

    const p5 = bondPerkFor(5);
    assert.ok(p5.statMult > 1 && p5.canRename === true);
    const s1 = companionStats('wolf', { level: 10, tier: 2, bondHearts: 1 });
    const s5 = companionStats('wolf', { level: 10, tier: 2, bondHearts: 5 });
    assert.ok(s5.maxHp > s1.maxHp && s5.atk > s1.atk && s5.def >= s1.def);
    assert.equal(bondHearts(0), 1);
    assert.equal(bondHearts(200), 5);
});
