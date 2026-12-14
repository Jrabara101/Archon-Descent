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
    e.darknessFloor = false;
    e.settings = { reduceMotion: true, storyMode: false };
    e.meta = {
        companions: Object.fromEntries(cids.map(id => [id, { unlocked: true, tier: 1, bondXp: 0 }])),
        party: cids,
        partySlots: cids.length,
        stats: {},
        achievements: [],
    };
    e.player = {
        x: 4, y: 4, visualX: 4, visualY: 4,
        hp: 100, maxHp: 100, mp: 50, maxMp: 50, xp: 0, xpNeeded: 100,
        lvl: 5, pendingTalents: 0, classType: 'warrior', gold: 50, keys: 1, baseFov: 6, turnNo: 1,
        potions: { hp: 2, mp: 2 },
        consumables: { bomb: 1, teleport_scroll: 1, revive_token: 1 },
        statuses: [], modifiers: [], path: [], facing: 'down',
    };
    e.allies = cids.map((cid, i) => {
        const def = COMPANION_DB[cid];
        return {
            type: 'companion', cid, name: def.name, icon: def.icon, color: def.color,
            x: 5 + i, y: 4, visualX: 5 + i, visualY: 4,
            level: 6, xp: 0, hp: 100, maxHp: 100, atk: 12, def: 3, spd: 100, crit: 10,
            affection: 60, gauge: 0, down: false, skillCd: 0, statuses: [],
            gear: { weapon: null, armor: null, collar: null }, barked: {}, path: [],
            hitFlash: 0, knockX: 0, knockY: 0,
        };
    });
    e.map = Array.from({ length: 30 }, (_, y) => Array.from({ length: 30 }, (_, x) => (x === 0 || y === 0 || x === 29 || y === 29 ? 0 : 1)));
    e.fog = Array.from({ length: 30 }, () => Array(30).fill(0));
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
    e.drawMinimap = () => {};
    e.updateStatsUI = () => {};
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
    e.spawnSparks = () => {};
    e.triggerHitFlash = () => {};
    e.triggerKnockback = () => {};
    e.resetGhostDelay = () => {};
    e.triggerCameraShake = () => {};
    e.bumpStat = () => {};
    e.getPlayerAttack = () => 16;
    e.getPlayerDefense = () => 4;
    e.getCritChance = () => 5;
    e.checkChampionTelegraph = () => {};
    const view = computeViewTiles(1280, 800, 32, ZOOM_DEFAULT);
    e.viewWidth = view.viewWidth;
    e.viewHeight = view.viewHeight;
    return e;
}

function stubAudio(fn) {
    const keys = ['playStep', 'playHit', 'playHurt', 'playLoot', 'playMagic', 'playLevelUp', 'playExplosion', 'playVictory', 'playPlayerDeath'];
    const prev = {};
    for (const k of keys) { prev[k] = sfx[k]; sfx[k] = () => {}; }
    try { return fn(); } finally { for (const k of keys) sfx[k] = prev[k]; }
}

test('Follow mode preserves classic stealth & Smoke Bomb and catches up separated followers on dark floors', () => stubAudio(() => {
    const e = makeHarness(['wolf']);
    const wolf = e.allies[0];
    e.partyMode = 'follow';
    e.updateFOV();

    // Sleeping enemy 2 tiles from Wolf (6 tiles from Hero) must NOT wake in Follow mode
    const sleeper = { name: 'Goblin', x: 10, y: 4, visualX: 10, visualY: 4, hp: 30, maxHp: 30, atk: 5, def: 0, dying: false, aware: false, statuses: [] };
    wolf.x = 8; wolf.y = 4;
    e.enemies.push(sleeper);
    e.updateEnemyAwareness(sleeper);
    assert.equal(sleeper.aware, false, 'Follow mode companion must not wake sleeping enemy');

    // Rogue Smoke Bomb: enemy searching near smoked Hero with Wolf beside Hero must NOT wake
    e.player.classType = 'rogue';
    e.smokeClouds.push({ x: e.player.x, y: e.player.y, turns: 3 });
    wolf.x = e.player.x + 1; wolf.y = e.player.y;
    const searcher = { name: 'Orc', x: e.player.x + 2, y: e.player.y, visualX: e.player.x + 2, visualY: e.player.y, hp: 30, maxHp: 30, atk: 5, def: 0, dying: false, aware: false, search: { x: e.player.x, y: e.player.y, wait: 3 }, statuses: [] };
    e.enemies = [searcher];
    e.updateFOV();
    e.updateEnemyAwareness(searcher);
    assert.equal(searcher.aware, false, 'Wolf next to smoked Hero must not cancel Smoke Bomb stealth in Follow mode');

    // Dark-floor catch-up leash: follower > 12 tiles away warps adjacent to active Leader
    e.darknessFloor = true;
    wolf.x = 25; wolf.y = 25;
    e.followTarget(wolf, e.player);
    assert.ok(Math.max(Math.abs(wolf.x - e.player.x), Math.abs(wolf.y - e.player.y)) <= 2, `expected dark-floor catch-up, got (${wolf.x},${wolf.y})`);
}));

test('Search mode explores unexplored frontier, avoids trapping tiles, reveals shared FOV, and wakes/fights enemies across rooms', () => stubAudio(() => {
    const e = makeHarness(['wolf']);
    const wolf = e.allies[0];
    e.setPartyMode('search');
    e.updateFOV();

    // Place a shaft ladder (13) and chasm (11) near Wolf to ensure roamer avoids them
    e.map[4][6] = 13;
    e.map[5][6] = 11;
    wolf.x = 5; wolf.y = 4;
    const startX = wolf.x, startY = wolf.y;
    for (let i = 0; i < 6; i++) {
        e.stepPartyRoamer(wolf, { isHero: false });
        assert.notEqual(e.map[wolf.y][wolf.x], 13, 'roamer must never step on shaft ladder');
        assert.notEqual(e.map[wolf.y][wolf.x], 11, 'roamer must never step on chasm');
    }
    assert.ok(wolf.x !== startX || wolf.y !== startY, 'roamer should move toward unexplored frontier');

    // Separated Wolf in Search mode illuminates shared FOV around Wolf and wakes nearby enemies
    wolf.x = 20; wolf.y = 20;
    const farFoe = { name: 'Skeleton', x: 22, y: 20, visualX: 22, visualY: 20, hp: 40, maxHp: 40, atk: 8, def: 1, ai: 'melee', dying: false, aware: false, statuses: [] };
    e.enemies = [farFoe];
    e.updateFOV();
    assert.equal(e.fog[20][20], 2, 'shared FOV should illuminate roamer tile');
    e.updateEnemyAwareness(farFoe);
    assert.equal(farFoe.aware, true, 'Search roamer should wake nearby enemies');
    assert.equal(e.pickEnemyTarget(farFoe), wolf, 'enemy should target nearest standing party member (Wolf)');
    // Enemy steps/attacks Wolf rather than ignoring Wolf to walk toward distant Hero
    e.runEnemyAction(farFoe);
    assert.equal(farFoe.x, 21, 'enemy should close distance on Wolf');
}));

test('Off-lead AI Hero fights without spending potions/consumables/ultimates', () => stubAudio(() => {
    const e = makeHarness(['wolf']);
    const wolf = e.allies[0];
    wolf.x = 20; wolf.y = 20;
    e.setLeader('wolf', { immediate: true });
    e.setPartyMode('search');
    e.player.hp = 35; // low HP — AI Hero still must NOT burn Hero potions or consumables
    const foe = { name: 'Rat', x: e.player.x + 1, y: e.player.y, visualX: e.player.x + 1, visualY: e.player.y, hp: 50, maxHp: 50, atk: 4, def: 0, dying: false, aware: true, statuses: [] };
    e.enemies = [foe];
    e.heroAiTurn();
    assert.ok(foe.hp < 50, 'off-lead Hero should attack adjacent foe');
    assert.equal(e.player.potions.hp, 2, 'AI Hero must never spend HP potions');
    assert.equal(e.player.consumables.bomb, 1, 'AI Hero must never spend consumables');
}));

test('Smart Incident Alerts (Option 1): camera jump, priority, anti-spam, dismiss queue retention, switch & follow', () => stubAudio(() => {
    const e = makeHarness(['wolf', 'drake']);
    const wolf = e.allies[0];
    const drake = e.allies[1];
    e.setLeader('drake', { immediate: true });
    e.setPartyMode('search');
    drake.x = 6; drake.y = 6; drake.visualX = 6; drake.visualY = 6;
    wolf.x = 22; wolf.y = 18; wolf.visualX = 22; wolf.visualY = 18;
    e.player.x = 18; e.player.y = 22; e.player.visualX = 18; e.player.visualY = 22;
    e.camX = 6.5 - e.viewWidth / 2;
    e.camY = 6.5 - e.viewHeight / 2;

    // Queue 3 incidents in one turn: Wolf attacked (80), Hero attacked (90), Wolf chest POI (40)
    e.recordPartyIncident('wolf', 'attacked', { reason: 'Spirit Wolf is under attack by Rat!', x: 22, y: 18 });
    e.recordPartyIncident('hero', 'attacked', { reason: 'Warrior is under attack by Orc!', x: 18, y: 22 });
    e.recordPartyIncident('wolf', 'poi', { reason: 'Spirit Wolf found a chest!', x: 22, y: 19, poiKey: 'chest:22,19', poiKind: 'chest' });
    // Also queue a separate member POI (simulate a chest on Hero's side? Actually use a 3rd companion or test POI separately)
    const alert1 = e.surfaceNextPartyAlert();
    assert.equal(alert1.memberId, 'hero', 'Hero attacked (90) must outrank Wolf attacked (80)');
    assert.equal(e.cameraFocused, false, 'incident alert jumps camera directly onto alerted member');
    assert.ok(Math.abs((e.camX + e.viewWidth / 2) - 18.5) < 0.5);
    assert.ok(Math.abs((e.camY + e.viewHeight / 2) - 22.5) < 0.5);

    // Dismiss Hero alert -> retains queued danger alert (Wolf attacked), does NOT lose it
    e.dismissPartyAlert();
    assert.equal(e.partyAlert.memberId, 'wolf', 'Keep leading must surface remaining queued danger alert');
    assert.equal(e.partyAlert.kind, 'attacked');

    // Dismiss Wolf alert -> restores Focus camera back to Drake
    e.dismissPartyAlert();
    assert.equal(e.partyAlert, null);
    assert.equal(e.cameraFocused, true);

    // Anti-spam: second non-critical hit on Wolf while inCombat does NOT queue another alert
    wolf.hp = 70;
    e.recordPartyIncident('wolf', 'attacked', { reason: 'Spirit Wolf is under attack again!', x: 22, y: 18 });
    assert.equal(e.surfaceNextPartyAlert(), null);

    // Critical escalation: Wolf drops to 30% HP -> DOES open critical alert!
    wolf.hp = 30;
    e.recordPartyIncident('wolf', 'attacked', { reason: 'Spirit Wolf is critically hurt!', x: 22, y: 18 });
    const crit = e.surfaceNextPartyAlert();
    assert.ok(crit && crit.memberId === 'wolf' && crit.kind === 'critical');

    // Accept alert -> switches Leader straight to Wolf and re-locks Focus camera
    assert.equal(e.acceptPartyAlert(), true);
    assert.equal(e.activeLeaderId, 'wolf');
    assert.equal(e.partyAlert, null);
    assert.equal(e.cameraFocused, true);

    // Unshown queued POI dropped on dismiss is NOT permanently added to _alertedPois
    e.recordPartyIncident('hero', 'attacked', { reason: 'Hero hit', x: 18, y: 22 }); // resets? hero is inCombat, use hazard
    e.recordPartyIncident('hero', 'hazard', { reason: 'Hero stepped on spikes!', x: 18, y: 22 });
    e.recordPartyIncident('drake', 'poi', { reason: 'Drake found stairs!', x: 25, y: 25, poiKey: 'stairs:25,25', poiKind: 'stairs' });
    e.surfaceNextPartyAlert(); // surfaces Hero hazard
    e.dismissPartyAlert(); // drops unshown Drake stairs POI
    assert.equal(e.partyAlert, null);
    assert.equal(e._alertedPois.has('stairs:25,25'), false, 'dropped unshown POI must not be permanently suppressed');

    // recallPartyFromAlert switches back to Follow mode and clears alert
    e.recordPartyIncident('drake', 'poi', { reason: 'Drake found stairs!', x: 25, y: 25, poiKey: 'stairs:25,25', poiKind: 'stairs' });
    assert.ok(e.surfaceNextPartyAlert());
    assert.equal(e._alertedPois.has('stairs:25,25'), true, 'surfaced POI should now be marked seen');
    assert.equal(e.recallPartyFromAlert(), true);
    assert.equal(e.partyMode, 'follow');
    assert.equal(e.partyAlert, null);
    assert.equal(e.cameraFocused, true);
}));

test('Review fixes: Hero death/blocking guards alert surfacing, Search roamers avoid visible hazards, recall preserves Unfocused camera, Endless stairs & switch safe', () => stubAudio(() => {
    // 1. surfaceNextPartyAlert blocks when Hero is dead, paused, or UI modal is open; handleGameOver clears active alert
    const e = makeHarness(['wolf']);
    const wolf = e.allies[0];
    e.setPartyMode('search');
    e.recordPartyIncident('wolf', 'attacked', { reason: 'Wolf hit', x: wolf.x, y: wolf.y });

    e.paused = true;
    assert.equal(e.surfaceNextPartyAlert(), null, 'must not surface alert while paused');
    e.paused = false;

    const origBlocking = e.ui.isBlocking;
    e.ui.isBlocking = () => true;
    assert.equal(e.surfaceNextPartyAlert(), null, 'must not surface alert behind blocking modal');
    e.ui.isBlocking = origBlocking;

    e.player.hp = 0;
    assert.equal(e.surfaceNextPartyAlert(), null, 'must not surface alert after Hero death');

    // handleGameOver clears an already-open partyAlert cleanly
    e.player.hp = 50;
    assert.ok(e.surfaceNextPartyAlert());
    e.cancelVisuals = () => {};
    e.clearAutosave = () => {};
    e.endRunCompanions = () => {};
    e.computeRunSouls = () => 0;
    e.recordRunHistory = () => {};
    e.player.hp = 0;
    e.handleGameOver();
    assert.equal(e.partyAlert, null, 'handleGameOver must clear partyAlert');
    assert.equal(e.partyAlertQueue.length, 0, 'handleGameOver must clear partyAlertQueue');

    // 2. Search roamer routes around explored visible lava (7) when an open detour exists
    const e2 = makeHarness(['wolf']);
    const wolf2 = e2.allies[0];
    e2.setPartyMode('search');
    // Explore a corridor with lava directly between wolf2 (4,10) and goal (8,10), with clean floor above at y=9
    for (let y = 8; y <= 12; y++) {
        for (let x = 3; x <= 9; x++) e2.fog[y][x] = 2;
    }
    e2.map[10][5] = 7;
    e2.map[10][6] = 7;
    e2.map[10][7] = 7;
    wolf2.x = 4; wolf2.y = 10;
    e2.stepRoamerToward(wolf2, { x: 8, y: 10 }, { isHero: false, allowGoalTile: true });
    assert.notEqual(e2.map[wolf2.y][wolf2.x], 7, 'Search roamer must route around visible lava when avoidable');

    // 3. recallPartyFromAlert preserves Unfocused pre-alert camera coordinates
    const e3 = makeHarness(['wolf']);
    e3.setPartyMode('search');
    e3.unfocusCamera();
    e3.freeCamX = -5.5; e3.freeCamY = -3.5;
    e3.camX = -5.5; e3.camY = -3.5;
    e3.recordPartyIncident('wolf', 'attacked', { reason: 'Wolf hit', x: 20, y: 20 });
    e3.surfaceNextPartyAlert();
    assert.ok(Math.abs(e3.freeCamX - (-5.5)) > 1);
    e3.recallPartyFromAlert();
    assert.equal(e3.partyMode, 'follow');
    assert.equal(e3.cameraFocused, false, 'recallPartyFromAlert should preserve previously Unfocused camera');
    assert.equal(e3.freeCamX, -5.5);
    assert.equal(e3.freeCamY, -3.5);

    // 4. Endless mode stairs (-1, -1) never queue a bogus POI, and roamer never flips vault switch (12)
    const e4 = makeHarness(['wolf']);
    const w4 = e4.allies[0];
    e4.setPartyMode('search');
    e4.stairs = { x: -1, y: -1 };
    w4.x = 1; w4.y = 1;
    e4.map[1][1] = 12;
    e4.map[1][3] = 6;
    e4.switchLinks = { '1,1': { x: 3, y: 1 } };
    e4.applyRoamerStep(w4, false);
    assert.equal(e4.map[1][3], 6, 'off-lead roamer must not flip vault switch 12');
    assert.equal(e4.partyAlertQueue.length, 0, 'Endless stairs (-1,-1) must not queue a POI alert');
}));
