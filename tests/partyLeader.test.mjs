import test from 'node:test';
import assert from 'node:assert/strict';
import { DungeonEngine } from '../src/game/core.js';
import { sfx } from '../src/game/audio.js';
import { computeViewTiles, ZOOM_DEFAULT } from '../src/game/cameraZoom.js';

function makeCanvasStub(width = 1280, height = 800) {
    const arcs = [];
    const ctx = {
        imageSmoothingEnabled: false,
        globalCompositeOperation: 'source-over',
        save() {},
        restore() {},
        clearRect() {},
        translate() {},
        scale() {},
        setTransform() {},
        fillRect() {},
        strokeRect() {},
        drawImage() {},
        beginPath() {},
        arc(x, y, r) { arcs.push({ x, y, r }); },
        fill() {},
        stroke() {},
        moveTo() {},
        lineTo() {},
        fillText() {},
        createRadialGradient() { return { addColorStop() {} }; },
    };
    return {
        width,
        height,
        parentElement: { getBoundingClientRect: () => ({ width, height }) },
        getContext: () => ctx,
        _ctx: ctx,
        _arcs: arcs,
    };
}

function makeHarness() {
    const canvas = makeCanvasStub(1280, 800);
    const lightCanvas = makeCanvasStub(1280, 800);
    const hudEmits = [];
    const e = Object.create(DungeonEngine.prototype);
    e.canvas = canvas;
    e.ctx = canvas._ctx;
    e.lightCanvas = lightCanvas;
    e.tileSize = 32;
    e.mapWidth = 60;
    e.mapHeight = 60;
    e.zoom = ZOOM_DEFAULT;
    e.targetZoom = ZOOM_DEFAULT;
    e.maxZoom = 2.0;
    e.camX = null;
    e.camY = null;
    e.cameraFocused = true;
    e.freeCamX = null;
    e.freeCamY = null;
    e._snapCameraNextFrame = false;
    e._lastHudZoomPct = 100;
    e._lastHudZoomMinPct = 0;
    e.paused = false;
    e.cameraShake = { duration: 0, intensity: 0 };
    e.settings = { reduceMotion: true };
    e.activeLeaderId = 'hero';
    e.partyMode = 'follow';
    e.partyAlert = null;
    e.partyAlertQueue = [];
    e._preAlertCamera = null;
    e._alertMemory = {};
    e._alertedPois = new Set();
    e.level = 1;
    e.meta = {
        companions: { wolf: { unlocked: true, tier: 1, bondXp: 0 }, drake: { unlocked: true, tier: 1, bondXp: 0 } },
        party: ['wolf', 'drake'],
        partySlots: 2,
        stats: {},
    };
    e.player = {
        x: 10, y: 10, visualX: 10, visualY: 10,
        hp: 120, maxHp: 120, mp: 60, maxMp: 60, xp: 0, xpNeeded: 100,
        lvl: 4, pendingTalents: 0, classType: 'warrior', gold: 50, keys: 1, baseFov: 6,
        potions: { hp: 2, mp: 1 },
        consumables: { bomb: 0, teleport_scroll: 0, revive_token: 0 },
        statuses: [], modifiers: [], path: [], facing: 'down',
    };
    e.allies = [
        { type: 'companion', cid: 'wolf', name: 'Spirit Wolf', icon: '🐺', color: '#9aa5b1', x: 25, y: 25, visualX: 25, visualY: 25, level: 6, hp: 70, maxHp: 70, atk: 12, def: 4, spd: 120, crit: 10, affection: 60, gauge: 100, down: false, skillCd: 0, statuses: [], gear: { weapon: null, armor: null, collar: null }, barked: {}, path: [] },
        { type: 'companion', cid: 'drake', name: 'Ember Hatchling', icon: '🦎', color: '#e8743b', x: 11, y: 10, visualX: 11, visualY: 10, level: 4, hp: 60, maxHp: 60, atk: 13, def: 3, spd: 100, crit: 8, affection: 60, gauge: 40, down: false, skillCd: 0, statuses: [], gear: { weapon: null, armor: null, collar: null }, barked: {}, path: [] },
    ];
    e.map = Array.from({ length: 60 }, () => Array(60).fill(1));
    e.fog = Array.from({ length: 60 }, () => Array(60).fill(2));
    e.tileVariants = Array.from({ length: 60 }, () => Array(60).fill(0));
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
    e.stairs = { x: 50, y: 50 };
    e.inventory = Array(12).fill(null);
    e.equipped = { weapon: null, armor: null, shield: null, accessory: null };
    e.talents = [];
    e.relics = [];
    e.cursedItems = [];
    e.activeMutators = [];
    e.ui = {
        hud(payload) { hudEmits.push(payload); },
        isBlocking: () => false,
        hasModal: () => false,
        openModal() {},
        metaChanged() {},
        log() {},
        clearLog() {},
        navigate() {},
        closeAllModals() {},
        toast() {},
    };
    e.syncSkillFXCamera = () => {};
    e.resizeSkillFXLayer = () => {};
    e.renderHeroShields = () => {};
    e.heroAlpha = () => 1;
    e.fxNow = () => Date.now();
    e.getPlayerAttack = () => 12;
    e.getPlayerDefense = () => 6;
    e.getCritChance = () => 8;
    e.slotHud = () => ({ id: null, cd: 0, max: 1 });
    e.skillTier = () => 1;
    e.updateFOV = () => {};
    e.drawMinimap = () => {};
    e.textures = { floorCanvas: {}, wallCanvas: {}, currentBiome: 'catacombs', setBiome() {} };
    e.playerSprites = {
        getSheet: () => ({ down: [{}, {}], up: [{}, {}], left: [{}, {}], right: [{}, {}] }),
        getFlashFrame: f => f,
    };
    e.iconSprites = { getIcon: () => ({}) };
    e._hudEmits = hudEmits;
    const view = computeViewTiles(1280, 800, 32, ZOOM_DEFAULT);
    e.viewWidth = view.viewWidth;
    e.viewHeight = view.viewHeight;
    return e;
}

test('getActiveLeader, setLeader, cycleLeader, and togglePartyMode manage leader and mode cleanly', () => {
    const prevPlayStep = sfx.playStep;
    sfx.playStep = () => {};
    try {
        const e = makeHarness();
        assert.equal(e.getActiveLeader(), e.player);
        assert.equal(e.isCompanionLeading(), false);

        assert.equal(e.setLeader('wolf', { immediate: true }), true);
        assert.equal(e.activeLeaderId, 'wolf');
        assert.equal(e.getActiveLeader().cid, 'wolf');
        assert.equal(e.isCompanionLeading(), true);
        const hud = e._hudEmits.at(-1);
        assert.equal(hud.activeLeaderId, 'wolf');
        assert.equal(hud.partyMode, 'follow');
        assert.equal(hud.leaderKit.cid, 'wolf');
        assert.equal(hud.leaderKit.skill.id, 'pounce');
        assert.equal(hud.leaderKit.ultimate.id, 'alpha_howl');
        assert.equal(hud.leaderKit.ultReady, true);

        // Downed companion cannot be selected; cycling skips downed companions
        e.allies[1].down = true;
        assert.equal(e.setLeader('drake'), false);
        assert.equal(e.cycleLeader(), 'hero');
        assert.equal(e.activeLeaderId, 'hero');
        assert.equal(e.cycleLeader(), 'wolf');

        // Active leader going down normalizes getActiveLeader() back to Hero
        e.allies[0].down = true;
        assert.equal(e.getActiveLeader(), e.player);
        assert.equal(e.activeLeaderId, 'hero');

        // togglePartyMode flips follow <-> search and switching back to follow clears alerts
        e.allies[0].down = false;
        assert.equal(e.togglePartyMode(), 'search');
        assert.equal(e.partyMode, 'search');
        e.partyAlert = { memberId: 'wolf', kind: 'attacked' };
        e.partyAlertQueue = [{ memberId: 'hero', kind: 'attacked' }];
        assert.equal(e.togglePartyMode(), 'follow');
        assert.equal(e.partyAlert, null);
        assert.equal(e.partyAlertQueue.length, 0);
    } finally {
        sfx.playStep = prevPlayStep;
    }
});

test('render() focuses camera on active Companion Leader and renderLightingOverlay lights separated members & active alert', () => {
    const prevPlayStep = sfx.playStep;
    sfx.playStep = () => {};
    try {
        const e = makeHarness();
        e.setLeader('wolf', { immediate: true }); // wolf is at (25, 25), player is at (10, 10)
        e.render(16.67);
        // Focus camera must center dead-center on wolf (25.5 - 20 = 5.5, 25.5 - 12.5 = 13)
        assert.equal(e.camX, 5.5);
        assert.equal(e.camY, 13);

        // Lighting overlay must punch light for Leader (wolf) + separated Hero (dist 15 > 2) + separated Drake (dist 15 > 2) + alert
        e.lightCanvas._arcs.length = 0;
        e.partyAlert = { memberId: 'hero', kind: 'attacked', x: 10, y: 10 };
        e.renderLightingOverlay(-e.camX * 32, -e.camY * 32, 0, 60, 0, 60, 1, 0, 0);
        // At least 3 distinct arc calls: leader at (25,25), separated hero at (10,10), separated drake at (11,10)
        assert.ok(e.lightCanvas._arcs.length >= 3, `expected multi-source light arcs, got ${e.lightCanvas._arcs.length}`);
    } finally {
        sfx.playStep = prevPlayStep;
    }
});

test('serializeRun, resumeRun, and generateLevelInner preserve/reset activeLeaderId and partyMode safely', () => {
    const prevStorage = globalThis.localStorage;
    const prevRaf = globalThis.requestAnimationFrame;
    const prevWin = globalThis.window;
    const prevPlayVictory = sfx.playVictory;
    const prevPlayLevelUp = sfx.playLevelUp;
    const prevPlayStep = sfx.playStep;
    sfx.playVictory = () => {};
    sfx.playLevelUp = () => {};
    sfx.playStep = () => {};
    try {
        const e = makeHarness();
        e.setLeader('wolf', { immediate: true });
        e.setPartyMode('search');
        const snap = e.serializeRun();
        assert.equal(snap.activeLeaderId, 'wolf');
        assert.equal(snap.partyMode, 'search');

        // Resume restores valid standing leader & partyMode
        globalThis.localStorage = { getItem: () => JSON.stringify(snap), setItem() {}, removeItem() {} };
        globalThis.requestAnimationFrame = () => 0;
        globalThis.window = {};
        const e2 = makeHarness();
        e2.migrateLegacyPet = () => {};
        e2.refreshPlayerStats = () => {};
        e2.refreshSkillCooldowns = () => {};
        assert.equal(e2.resumeRun(), true);
        assert.equal(e2.activeLeaderId, 'wolf');
        assert.equal(e2.partyMode, 'search');

        // Resume falls back to 'hero' if saved leader is downed
        const downedSnap = structuredClone(snap);
        downedSnap.allies[0].down = true;
        globalThis.localStorage = { getItem: () => JSON.stringify(downedSnap), setItem() {}, removeItem() {} };
        const e3 = makeHarness();
        e3.migrateLegacyPet = () => {};
        e3.refreshPlayerStats = () => {};
        e3.refreshSkillCooldowns = () => {};
        assert.equal(e3.resumeRun(), true);
        assert.equal(e3.activeLeaderId, 'hero');

        // generateLevelInner resets partyMode to 'follow' and clears alerts while preserving standing activeLeaderId
        e2.partyAlert = { memberId: 'hero', kind: 'attacked' };
        e2.spawnCompanionsForFloor = () => {};
        e2.generateLevelInner();
        assert.equal(e2.partyMode, 'follow');
        assert.equal(e2.partyAlert, null);
        assert.equal(e2.activeLeaderId, 'wolf');
    } finally {
        globalThis.localStorage = prevStorage;
        globalThis.requestAnimationFrame = prevRaf;
        globalThis.window = prevWin;
        sfx.playVictory = prevPlayVictory;
        sfx.playLevelUp = prevPlayLevelUp;
        sfx.playStep = prevPlayStep;
    }
});
