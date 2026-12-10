import test from 'node:test';
import assert from 'node:assert/strict';
import { sfx } from '../src/game/audio.js';
import { metaMethods } from '../src/game/meta.js';
import { runMethods } from '../src/game/run.js';

test('resolveBounty logs actual Scholar-scaled XP returned by grantXp', () => {
    const logs = [];
    const ctx = {
        level: 4,
        meta: { scholar: 6, stats: {} }, // +30% XP
        player: { x: 1, y: 1, xp: 0 },
        activeBounty: { id: 'no_potion', failed: false },
        hubRank: metaMethods.hubRank,
        grantXp: metaMethods.grantXp,
        dropGoldAt() {},
        bumpStat() {},
        checkLevelUp() {},
        logMessage(msg) { logs.push(msg); },
    };
    metaMethods.resolveBounty.call(ctx);
    // base xp = 15 + 4*3 = 27; Scholar rank 6 (+30%) -> Math.round(27 * 1.3) = 35
    assert.equal(ctx.player.xp, 35);
    assert.match(logs[0], /\+35 XP\./);
});

test('getHubTier scales across 66 total Hub upgrade ranks (divisor 18)', () => {
    const at = total => {
        const meta = {
            vitality: Math.min(10, total),
            power: Math.min(10, Math.max(0, total - 10)),
            fortune: Math.min(10, Math.max(0, total - 20)),
            ironSkin: Math.min(10, Math.max(0, total - 30)),
            arcaneWell: Math.min(10, Math.max(0, total - 40)),
            scholar: Math.min(10, Math.max(0, total - 50)),
            awakening: Math.min(3, Math.max(0, total - 60)),
            provisioner: Math.min(3, Math.max(0, total - 63)),
        };
        return metaMethods.getHubTier.call({ meta });
    };
    assert.deepEqual(at(0), { totalRank: 0, tier: 0 });
    assert.deepEqual(at(17), { totalRank: 17, tier: 0 });
    assert.deepEqual(at(18), { totalRank: 18, tier: 1 });
    assert.deepEqual(at(36), { totalRank: 36, tier: 2 });
    assert.deepEqual(at(54), { totalRank: 54, tier: 3 });
    assert.deepEqual(at(66), { totalRank: 66, tier: 3 });
});

test('resumeRun calls refreshPlayerStats on v3 saves without healing damaged HP/MP', () => {
    let refreshed = 0;
    const saved = {
        v: 3, level: 2, biome: 'catacombs',
        map: [[1]], fog: [[2]], tileVariants: [[0]],
        player: {
            x: 0, y: 0, hp: 40, maxHp: 150, mp: 10, maxMp: 100,
            lvl: 2, pendingTalents: 0, classType: 'warrior', statuses: [], modifiers: [],
        },
        inventory: Array(12).fill(null),
        equipped: { weapon: null, armor: null, shield: null, accessory: null },
        loadout: { passive: 'battle_hardened', actives: ['shield_slam', 'battle_cry', 'whirlwind'], ultimate: 'titans_wrath', tiers: {} },
    };
    const prevStorage = globalThis.localStorage;
    const prevRaf = globalThis.requestAnimationFrame;
    const prevWin = globalThis.window;
    const prevPlayVictory = sfx.playVictory;
    globalThis.localStorage = { getItem: () => JSON.stringify(saved), removeItem() {} };
    globalThis.requestAnimationFrame = () => 0;
    globalThis.window = {};
    sfx.playVictory = () => {};
    try {
        const ctx = {
            ui: { clearLog() {}, navigate() {} },
            textures: { currentBiome: 'catacombs', setBiome() {} },
            tileSize: 32,
            migrateLegacyPet() {},
            companions: () => [],
            refreshPlayerStats() {
                refreshed++;
                this.player.maxHp = 180; // simulates newly purchased vitality rank
                this.player.hp = Math.min(this.player.maxHp, this.player.hp);
            },
            refreshSkillCooldowns() {},
            updateFOV() {}, emitHud() {}, drawMinimap() {}, logMessage() {},
        };
        const ok = runMethods.resumeRun.call(ctx);
        assert.equal(ok, true);
        assert.equal(refreshed, 1);
        assert.equal(ctx.player.maxHp, 180);
        assert.equal(ctx.player.hp, 40, 'must not free-heal damaged HP on Continue');
    } finally {
        sfx.playVictory = prevPlayVictory;
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
        if (prevStorage === undefined) delete globalThis.localStorage;
        else globalThis.localStorage = prevStorage;
        if (prevRaf === undefined) delete globalThis.requestAnimationFrame;
        else globalThis.requestAnimationFrame = prevRaf;
    }
});
