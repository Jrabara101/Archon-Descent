// Hub "Upgrade all": one purchase that buys every remaining tier you can afford,
// at exactly the price of clicking Upgrade over and over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sfx } from '../src/game/audio.js';
import { metaMethods } from '../src/game/meta.js';

sfx.playHurt = () => {}; // no Web Audio in Node
sfx.playLevelUp = () => {};
import { planUpgradeAll } from '../src/game/upgradeAll.js';
import { HUB_UPGRADES } from '../src/game/data.js';
import { TIER_COSTS } from '../src/game/skillData.js';
import { COMPANION_GEAR } from '../src/game/companionGearData.js';
import { ARSENAL_DB } from '../src/game/arsenalData.js';

function engineWith(meta) {
    const ctx = {};
    for (const [k, v] of Object.entries(metaMethods)) if (typeof v === 'function') ctx[k] = v;
    return Object.assign(ctx, { meta, saves: 0, saveMeta() { this.saves++; } });
}

// Price of reaching `to` by repeated single upgrades, using the engine's own one-step methods.
function stepwise(meta, oneStep, times) {
    const e = engineWith(structuredClone(meta));
    const before = e.meta.souls;
    for (let i = 0; i < times; i++) assert.equal(oneStep(e), true, `step ${i + 1}`);
    return { spent: before - e.meta.souls, meta: e.meta };
}

test('planUpgradeAll buys tiers in order until souls run out', () => {
    assert.deepEqual(planUpgradeAll([20, 35, 55, 90], 1000), { steps: 4, cost: 200, remaining: 4, fullCost: 200 });
    assert.deepEqual(planUpgradeAll([20, 35, 55, 90], 60), { steps: 2, cost: 55, remaining: 4, fullCost: 200 });
    assert.deepEqual(planUpgradeAll([20, 35], 19), { steps: 0, cost: 0, remaining: 2, fullCost: 55 });
    assert.deepEqual(planUpgradeAll([], 500), { steps: 0, cost: 0, remaining: 0, fullCost: 0 });
});

test('stat upgrade: rank 3 to 10 costs the same as seven single buys, saved once', () => {
    const u = HUB_UPGRADES.find(x => x.id === 'vitality');
    const meta = { souls: 5000, vitality: 3 };
    const ref = stepwise(meta, e => e.buyHubUpgrade('vitality'), u.max - 3);
    const e = engineWith(structuredClone(meta));
    const plan = e.upgradeAllPlan('stat', 'vitality');
    assert.equal(plan.from, 3); assert.equal(plan.to, u.max); assert.equal(plan.cost, ref.spent);
    const done = e.upgradeAll('stat', 'vitality');
    assert.equal(done.to, u.max);
    assert.equal(e.meta.vitality, u.max);
    assert.equal(e.meta.souls, 5000 - ref.spent);
    assert.equal(e.saves, 1);
});

test('short on souls: buys as many tiers as it can and says how far', () => {
    const e = engineWith({ souls: 100, skills: { shield_slam: 1 } });
    const plan = e.upgradeAllPlan('skill', 'shield_slam');
    assert.equal(plan.to, 3); // 20 + 35 = 55 fits, + 55 = 110 does not
    assert.equal(plan.cost, TIER_COSTS[2] + TIER_COSTS[3]);
    assert.equal(plan.max, 5);
    e.upgradeAll('skill', 'shield_slam');
    assert.equal(e.meta.skills.shield_slam, 3);
    assert.equal(e.meta.souls, 100 - 55);
});

test('companion, companion gear and arsenal reach Tier V at the stepwise price', () => {
    const gearId = Object.keys(COMPANION_GEAR)[0];
    const arsId = Object.keys(ARSENAL_DB)[0];
    const cases = [
        ['companion', 'wolf', { souls: 9999, companions: { wolf: { unlocked: true, tier: 1, bondXp: 40, nickname: 'Rex' } } }, e => e.upgradeCompanion('wolf'), m => m.companions.wolf.tier],
        ['gear', gearId, { souls: 9999, companionGear: { [gearId]: 2 } }, e => e.upgradeGear(gearId), m => m.companionGear[gearId]],
        ['arsenal', arsId, { souls: 9999, arsenal: { [arsId]: 1 } }, e => e.upgradeArsenal(arsId), m => m.arsenal[arsId]],
    ];
    for (const [kind, id, meta, one, read] of cases) {
        const from = read(meta);
        const ref = stepwise(meta, one, 5 - from);
        const e = engineWith(structuredClone(meta));
        assert.equal(e.upgradeAllPlan(kind, id).cost, ref.spent, kind);
        e.upgradeAll(kind, id);
        assert.equal(read(e.meta), 5, kind);
        assert.equal(e.meta.souls, 9999 - ref.spent, kind);
    }
});

test('companion keeps its bond and nickname after Upgrade all', () => {
    const e = engineWith({ souls: 9999, companions: { wolf: { unlocked: true, tier: 1, bondXp: 40, nickname: 'Rex' } } });
    e.upgradeAll('companion', 'wolf');
    assert.deepEqual(e.meta.companions.wolf, { unlocked: true, tier: 5, bondXp: 40, nickname: 'Rex' });
});

test('nothing to plan for unowned, maxed or unknown items; refused buys change nothing', () => {
    const e = engineWith({ souls: 9999, skills: { shield_slam: 5 }, companions: {} });
    assert.equal(e.upgradeAllPlan('skill', 'shield_slam'), null);          // maxed
    assert.equal(e.upgradeAllPlan('skill', 'not_a_skill'), null);     // unknown
    assert.equal(e.upgradeAllPlan('companion', 'drake'), null);       // locked
    assert.equal(e.upgradeAllPlan('bogus', 'wolf'), null);            // unknown kind
    const poor = engineWith({ souls: 5, skills: { shield_slam: 1 } });
    assert.equal(poor.upgradeAll('skill', 'shield_slam'), false);
    assert.equal(poor.meta.skills.shield_slam, 1);
    assert.equal(poor.meta.souls, 5);
    assert.equal(poor.saves, 0);
});
