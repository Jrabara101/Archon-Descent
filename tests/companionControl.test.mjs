import test from 'node:test';
import assert from 'node:assert/strict';
import { DungeonEngine } from '../src/game/core.js';
import { sfx } from '../src/game/audio.js';
import { COMPANION_DB } from '../src/game/companionData.js';
import { computeViewTiles, ZOOM_DEFAULT } from '../src/game/cameraZoom.js';

function makeHarness(cids = ['wolf', 'drake']) {
    const e = Object.create(DungeonEngine.prototype);
    e.canvas = { width: 1280, height: 800, parentElement: { getBoundingClientRect: () => ({ width: 1280, height: 800 }) } };
    e.tileSize = 32;
    e.mapWidth = 30;
    e.mapHeight = 30;
    e.zoom = ZOOM_DEFAULT;
    e.targetZoom = ZOOM_DEFAULT;
    e.maxZoom = 2.0;
    e.camX = 0; e.camY = 0;
    e.cameraFocused = true;
    e.freeCamX = null; e.freeCamY = null;
    e._snapCameraNextFrame = false;
    e.activeLeaderId = 'hero';
    e.partyMode = 'follow';
    e.partyAlert = null;
    e.partyAlertQueue = [];
    e._preAlertCamera = null;
    e._alertMemory = {};
    e._alertedPois = new Set();
    e.level = 2;
    e.paused = false;
    e.transition = null;
    e.gameOverHandled = false;
    e.settings = { reduceMotion: true, storyMode: false };
    e.meta = {
        companions: Object.fromEntries(cids.map(id => [id, { unlocked: true, tier: 1, bondXp: 0 }])),
        party: cids,
        partySlots: cids.length,
        stats: {},
        achievements: [],
    };
    e.player = {
        x: 5, y: 5, visualX: 5, visualY: 5,
        hp: 100, maxHp: 120, mp: 40, maxMp: 60, xp: 0, xpNeeded: 100,
        lvl: 5, pendingTalents: 0, classType: 'warrior', gold: 100, keys: 1, baseFov: 6,
        potions: { hp: 2, mp: 1 },
        consumables: { bomb: 1, teleport_scroll: 1, revive_token: 1 },
        statuses: [], modifiers: [], path: [], facing: 'down',
    };
    e.allies = cids.map((cid, i) => {
        const def = COMPANION_DB[cid];
        return {
            type: 'companion', cid, name: def.name, icon: def.icon, color: def.color,
            x: 10 + i, y: 10, visualX: 10 + i, visualY: 10,
            level: 6, xp: 0, hp: 80, maxHp: 100, atk: 14, def: 4, spd: 100, crit: 10,
            affection: 60, gauge: 100, down: false, skillCd: 0, statuses: [],
            gear: { weapon: null, armor: null, collar: null }, barked: {}, path: [],
            hitFlash: 0, knockX: 0, knockY: 0,
        };
    });
    e.map = Array.from({ length: 30 }, (_, y) => Array.from({ length: 30 }, (_, x) => (x === 0 || y === 0 || x === 29 || y === 29 ? 0 : 1)));
    e.fog = Array.from({ length: 30 }, () => Array(30).fill(2));
    e.tileVariants = Array.from({ length: 30 }, () => Array(30).fill(0));
    e.enemies = [];
    e.chests = [];
    e.itemsOnGround = [];
    e.torches = [];
    e.shrines = [];
    e.destructibles = [];
    e.captives = [];
    e.particles = [];
    e.ambientMotes = [];
    e.telegraphs = [];
    e.playerTraps = [];
    e.zones = [];
    e.smokeClouds = [];
    e.trapStates = {};
    e.ambushTriggers = [];
    e.hordeTriggers = [];
    e.secretWalls = [];
    e.classLockedWalls = [];
    e.switchLinks = {};
    e.shaftLinks = {};
    e.currents = {};
    e.stairs = { x: 25, y: 25 };
    e.inventory = Array(12).fill(null);
    e.equipped = { weapon: null, armor: null, shield: null, accessory: null };
    e.talents = [];
    e.relics = [];
    e.cursedItems = [];
    e.activeMutators = [];
    e.logs = [];
    e.postTurnCalls = 0;
    e.ui = {
        hud() {},
        isBlocking: () => false,
        hasModal: () => false,
        openModal() {},
        metaChanged() {},
        log(msg) { e.logs.push(msg); },
        clearLog() {},
        navigate() {},
        closeAllModals() {},
        toast() {},
        pulse() {},
    };
    e.logMessage = msg => e.logs.push(msg);
    e.updateFOV = () => {};
    e.drawMinimap = () => {};
    e.updateStatsUI = () => {};
    e.updateInventoryUI = () => {};
    e.saveAutosave = () => {};
    e.saveMeta = () => {};
    e.checkAchievements = () => {};
    e.showTutorialTip = () => {};
    e.showLoreToast = () => {};
    e.spawnFootstepDust = () => {};
    e.spawnDamageNumber = () => {};
    e.spawnAttackSwipe = () => {};
    e.spawnShards = () => {};
    e.spawnBloodParticles = () => {};
    e.spawnGoldSparkles = () => {};
    e.spawnLevelUpParticles = () => {};
    e.triggerHitFlash = () => {};
    e.triggerKnockback = () => {};
    e.resetGhostDelay = () => {};
    e.triggerCameraShake = () => {};
    e.bumpStat = () => {};
    e.getPlayerAttack = () => 18;
    e.getPlayerDefense = () => 6;
    e.postTurnSystems = () => { e.postTurnCalls++; };
    const view = computeViewTiles(1280, 800, 32, ZOOM_DEFAULT);
    e.viewWidth = view.viewWidth;
    e.viewHeight = view.viewHeight;
    return e;
}

function stubAudio(fn) {
    const keys = ['playStep', 'playHit', 'playHurt', 'playLoot', 'playMagic', 'playLevelUp', 'playExplosion', 'playVictory'];
    const prev = {};
    for (const k of keys) { prev[k] = sfx[k]; sfx[k] = () => {}; }
    try { return fn(); } finally { for (const k of keys) sfx[k] = prev[k]; }
}

test('Companion Leader moves, attacks, swaps places, unlocks doors, breaks crates, opens chests, rescues captives, and descends stairs', () => stubAudio(() => {
    const e = makeHarness(['wolf']);
    const wolf = e.allies[0];
    e.setLeader('wolf', { immediate: true });

    // 1. Move onto empty floor (player stays at 5,5)
    e.executeTurn(1, 0);
    assert.equal(wolf.x, 11);
    assert.equal(wolf.y, 10);
    assert.equal(e.player.x, 5);
    assert.equal(e.postTurnCalls, 1);

    // 2. Attack adjacent enemy
    const foe = { name: 'Rat', x: 12, y: 10, visualX: 12, visualY: 10, hp: 50, maxHp: 50, atk: 5, def: 0, dying: false, aware: true, statuses: [] };
    e.enemies.push(foe);
    e.executeTurn(1, 0);
    assert.ok(foe.hp < 50, 'wolf attack should damage foe');
    e.enemies = [];

    // 3. Swap places with Hero when adjacent
    e.player.x = 12; e.player.y = 10;
    e.executeTurn(1, 0);
    assert.equal(wolf.x, 12);
    assert.equal(e.player.x, 11);

    // 4. Unlock locked door (tile 6) using Hero shared key
    e.map[10][13] = 6;
    e.player.keys = 1;
    assert.equal(e.processCompanionAction(wolf, 13, 10), true);
    assert.equal(e.map[10][13], 1);
    assert.equal(e.player.keys, 0);

    // 5. Break destructible crate (tile 4)
    e.map[10][13] = 4;
    e.destructibles.push({ x: 13, y: 10, type: 'crate' });
    assert.equal(e.processCompanionAction(wolf, 13, 10), true);
    assert.equal(e.map[10][13], 1);

    // 6. Open chest
    let opened = false;
    e.openChest = idx => { e.chests[idx].opened = true; opened = true; };
    e.chests.push({ x: 13, y: 10, opened: false });
    assert.equal(e.processCompanionAction(wolf, 13, 10), true);
    assert.equal(opened, true);

    // 7. Rescue captive
    e.generateProceduralItem = () => ({ id: 'i1', name: 'Sword', type: 'weapon', rarity: 'rare', statBonus: 5 });
    e.recruitRescuedAlly = () => {};
    e.captives.push({ x: 13, y: 10, rescued: false });
    assert.equal(e.processCompanionAction(wolf, 13, 10), true);
    assert.equal(e.captives[0].rescued, true);

    // 8. Stairs descent (level 1 -> 2 transitions directly)
    let transitioned = false;
    e.level = 1;
    e.startLevelTransition = () => { transitioned = true; };
    e.stairs = { x: 13, y: 10 };
    e.captives = [];
    e.chests = [];
    assert.equal(e.processCompanionAction(wolf, 13, 10), true);
    assert.equal(transitioned, true);
}));

test('Companion Leader respects Hero-only walls/altars, heals self at Purify, and returns control on knockdown', () => stubAudio(() => {
    const e = makeHarness(['wolf']);
    const wolf = e.allies[0];
    e.setLeader('wolf', { immediate: true });

    // Class-locked wall (tile 10) refused without consuming wall or turn
    e.map[10][11] = 10;
    const turnsBefore = e.postTurnCalls;
    assert.equal(e.processCompanionAction(wolf, 11, 10), false);
    assert.equal(e.map[10][11], 10);
    assert.equal(e.postTurnCalls, turnsBefore);
    e.map[10][11] = 1;

    // Hero-stat altars (blood, curse, haste, forge) refused for Companion Leader
    for (const type of ['blood', 'curse', 'haste', 'forge']) {
        e.shrines = [{ x: 11, y: 10, type }];
        assert.equal(e.processCompanionAction(wolf, 11, 10), false);
        assert.equal(e.shrines.length, 1, `${type} shrine must not be consumed by companion`);
    }

    // Purify heals and cleanses the Companion Leader (not Hero)
    wolf.hp = 30;
    wolf.statuses = [{ type: 'poison', turns: 3 }];
    e.player.hp = 50;
    e.player.gold = 100;
    e.shrines = [{ x: 11, y: 10, type: 'purify' }];
    e.processCompanionAction(wolf, 11, 10);
    assert.equal(wolf.hp, wolf.maxHp);
    assert.equal(wolf.statuses.length, 0);
    assert.equal(e.player.hp, 50);
    assert.equal(e.shrines.length, 0);

    // Spikes damage Companion Leader, and lethal knockdown returns control + Focus camera to Hero
    wolf.hp = 1;
    e.map[10][11] = 5;
    e.trapStates['11,10'] = { active: true, timer: 2 };
    e.processCompanionAction(wolf, 11, 10);
    assert.equal(wolf.down, true);
    assert.equal(e.activeLeaderId, 'hero');
    assert.equal(e.cameraFocused, true);
    assert.equal(e._snapCameraNextFrame, true);
}));

test('useActiveLeaderSkill and useActiveLeaderUltimate fire all companion kits manually and anchor Moth/Golem ults', () => stubAudio(() => {
    // Golem: manual Intercept (no foe next to Hero!) + Titan Wall shielding both Hero & Golem
    const e1 = makeHarness(['golem']);
    const golem = e1.allies[0];
    e1.setLeader('golem', { immediate: true });
    const foe = { name: 'Orc', x: 12, y: 10, visualX: 12, visualY: 10, hp: 60, maxHp: 60, atk: 12, def: 2, dying: false, aware: true, statuses: [] };
    e1.enemies.push(foe);
    assert.equal(e1.useActiveLeaderSkill(), true);
    assert.ok(foe.statuses.some(s => s.type === 'taunted' && s.by === 'golem'));
    assert.ok(golem.skillCd > 0);
    // Cooldown prevents re-casting
    assert.equal(e1.useActiveLeaderSkill(), false);

    // Golem Ultimate: Titan Wall shields BOTH Hero and Golem
    assert.equal(e1.useActiveLeaderUltimate(), true);
    assert.ok(e1.player.titanWall > 0);
    assert.ok(golem.titanWall > 0);
    assert.equal(e1.damageCompanion(golem, 50, 'Orc'), 0);

    // Moth: manual Mending Dust heals injured Moth even if Hero is full + Sanctuary centers on Moth
    const e2 = makeHarness(['moth']);
    const moth = e2.allies[0];
    e2.setLeader('moth', { immediate: true });
    e2.player.hp = e2.player.maxHp;
    moth.hp = 40;
    assert.equal(e2.useActiveLeaderSkill(), true);
    assert.ok(moth.hp > 40);
    assert.equal(e2.useActiveLeaderUltimate(), true);
    assert.equal(e2.zones[0].x, moth.x);
    assert.equal(e2.zones[0].y, moth.y);

    // Nyx: manual Shadow Swap swaps with Hero within 6 tiles without <40% HP gate
    const e3 = makeHarness(['nyx']);
    const nyx = e3.allies[0];
    e3.player.x = 7; e3.player.y = 10;
    e3.player.hp = e3.player.maxHp;
    e3.setLeader('nyx', { immediate: true });
    assert.equal(e3.useActiveLeaderSkill(), true);
    assert.equal(nyx.x, 7);
    assert.equal(e3.player.x, 10);

    // Wisp: manual Flare works even on already-explored floor
    const e4 = makeHarness(['wisp']);
    e4.setLeader('wisp', { immediate: true });
    assert.equal(e4.useActiveLeaderSkill(), true);

    // Sporeling: manual Bloom splits minis even with no enemy within 2
    const e5 = makeHarness(['sporeling']);
    e5.setLeader('sporeling', { immediate: true });
    assert.equal(e5.useActiveLeaderSkill(), true);
    assert.ok(e5.allies.some(a => a.type === 'summon' && a.owner === 'sporeling'));

    // Low-level companion (< Lv 3) cannot cast skill
    const e6 = makeHarness(['wolf']);
    e6.allies[0].level = 2;
    e6.setLeader('wolf', { immediate: true });
    assert.equal(e6.useActiveLeaderSkill(), false);
}));

test('HP potion and B/T/R field supplies anchor cleanly on active Companion Leader', () => stubAudio(() => {
    const e = makeHarness(['wolf', 'drake']);
    const wolf = e.allies[0];
    const drake = e.allies[1];
    e.setLeader('wolf', { immediate: true });

    // HP Potion heals Wolf (not Hero)
    wolf.hp = 30;
    e.player.hp = 50;
    e.usePotion('hp');
    assert.equal(wolf.hp, 80);
    assert.equal(e.player.hp, 50);

    // Bomb blasts enemy next to Wolf (far from Hero at 5,5)
    const foe = { name: 'Slime', x: 11, y: 10, visualX: 11, visualY: 10, hp: 80, maxHp: 80, atk: 5, def: 0, dying: false, aware: true, statuses: [] };
    e.enemies.push(foe);
    assert.equal(e.useConsumable('bomb'), true);
    assert.ok(foe.hp < 80);
    e.enemies = [];

    // Teleport Scroll in Search mode blinks ONLY Wolf (leaves Drake & Hero in place!)
    e.setPartyMode('search');
    drake.x = 20; drake.y = 20;
    const oldWolfX = wolf.x, oldWolfY = wolf.y;
    assert.equal(e.useConsumable('teleport_scroll'), true);
    assert.ok(wolf.x !== oldWolfX || wolf.y !== oldWolfY);
    assert.equal(drake.x, 20);
    assert.equal(e.player.x, 5);

    // Revive Token places revived Drake adjacent to Wolf (active Leader)
    drake.down = true; drake.hp = 0;
    assert.equal(e.useConsumable('revive_token'), true);
    assert.equal(drake.down, false);
    assert.ok(Math.max(Math.abs(drake.x - wolf.x), Math.abs(drake.y - wolf.y)) <= 3);
}));

test('Review fixes: Golem Titan Wall protects 3 full enemy turns while leading; Drake/Corvus/Chompers manual skills; blocked guards; off-lead Moth Sanctuary anchors on Hero', () => stubAudio(() => {
    // 1. Golem leading casts ultTitanWall -> immune across 3 full enemy turns, takes damage on turn 4
    const e1 = makeHarness(['golem']);
    delete e1.postTurnSystems; // run real DungeonEngine.prototype.postTurnSystems
    e1.auraTick = () => {};
    e1.passiveTurnSignals = () => {};
    e1.updateUnstableFloor = () => {};
    e1.updateFOV = () => {};
    e1.drawMinimap = () => {};
    e1.updateStatsUI = () => {};
    e1.saveAutosave = () => {};
    const golem = e1.allies[0];
    e1.setLeader('golem', { immediate: true });
    golem.hp = golem.maxHp;
    const bruiser = {
        name: 'Troll', x: golem.x + 1, y: golem.y, visualX: golem.x + 1, visualY: golem.y,
        hp: 300, maxHp: 300, atk: 20, def: 0, ai: 'melee', dying: false, aware: true, statuses: [],
    };
    e1.enemies.push(bruiser);
    assert.equal(e1.useActiveLeaderUltimate(), true);
    assert.equal(golem.titanWall, 3);
    assert.equal(e1.player.titanWall, 3);
    for (let turn = 1; turn <= 3; turn++) {
        e1.postTurnSystems();
        assert.equal(golem.hp, golem.maxHp, `Golem should remain immune on enemy turn ${turn}`);
    }
    assert.equal(golem.titanWall, 0, 'Golem Titan Wall should expire after turn 3');
    e1.postTurnSystems();
    assert.ok(golem.hp < golem.maxHp, 'Golem should take damage once Titan Wall expires on turn 4');

    // 2. Drake (Cinder Breath), Corvus (Peck), and Chompers (Devour) manual skills work on demand
    for (const cid of ['drake', 'corvus']) {
        const eh = makeHarness([cid]);
        const c = eh.allies[0];
        eh.setLeader(cid, { immediate: true });
        const target = {
            name: 'Goblin', x: c.x + 1, y: c.y, visualX: c.x + 1, visualY: c.y,
            hp: 80, maxHp: 80, atk: 5, def: 0, ai: 'melee', dying: false, aware: true, statuses: [],
        };
        eh.enemies.push(target);
        assert.equal(eh.useActiveLeaderSkill(), true, `${cid} manual skill should succeed`);
        assert.ok(target.hp < 80, `${cid} manual skill should damage target`);
        assert.ok(c.skillCd > 0, `${cid} manual skill should start cooldown`);
    }
    const eChomp = makeHarness(['chompers']);
    const chomp = eChomp.allies[0];
    eChomp.refreshCompanionStats(chomp);
    eChomp.setLeader('chompers', { immediate: true });
    eChomp.inventory[0] = { id: 'rusty_dagger', name: 'Rusty Dagger', type: 'weapon', rarity: 'common', statBonus: 4 };
    const atkBefore = chomp.atk;
    assert.equal(eChomp.useActiveLeaderSkill(), true, 'chompers manual Devour should consume common bag item');
    assert.equal(eChomp.inventory[0], null);
    assert.ok(chomp.atk > atkBefore);

    // 3. Blocking guards prevent skill/ult use while paused or partyAlert open
    const eGuard = makeHarness(['wolf']);
    eGuard.setLeader('wolf', { immediate: true });
    eGuard.paused = true;
    assert.equal(eGuard.useActiveLeaderSkill(), false);
    assert.equal(eGuard.useActiveLeaderUltimate(), false);
    eGuard.paused = false;
    eGuard.partyAlert = { id: 'x', memberId: 'hero', kind: 'attacked' };
    assert.equal(eGuard.useActiveLeaderSkill(), false);
    assert.equal(eGuard.useActiveLeaderUltimate(), false);

    // 4. Off-lead Moth auto-ult Sanctuary centers on Hero (not another Companion Leader)
    const eMoth = makeHarness(['wolf', 'moth']);
    const [wolf, moth] = eMoth.allies;
    wolf.x = 18; wolf.y = 18;
    eMoth.player.x = 5; eMoth.player.y = 5;
    eMoth.setLeader('wolf', { immediate: true });
    eMoth.fireCompanionUltimate(moth);
    assert.equal(eMoth.zones[0].x, eMoth.player.x, 'off-lead Moth Sanctuary should anchor on Hero');
    assert.equal(eMoth.zones[0].y, eMoth.player.y);
}));
