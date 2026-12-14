import test from 'node:test';
import assert from 'node:assert/strict';
import { DungeonEngine } from '../src/game/core.js';
import { sfx } from '../src/game/audio.js';
import { computeFloorCenterCamera, computeViewTiles, ZOOM_DEFAULT } from '../src/game/cameraZoom.js';

function makeCanvasStub(width = 1280, height = 800) {
    const ctx = {
        imageSmoothingEnabled: false,
        globalCompositeOperation: 'source-over',
        save() {},
        restore() {},
        clearRect() {},
        translate() {},
        scale() {},
        fillRect() {},
        strokeRect() {},
        drawImage() {},
        beginPath() {},
        arc() {},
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
    };
}

function makeEngineHarness(opts = {}) {
    const w = opts.width ?? 1280;
    const h = opts.height ?? 800;
    const mapWidth = opts.mapWidth ?? 60;
    const mapHeight = opts.mapHeight ?? 60;
    const canvas = makeCanvasStub(w, h);
    const lightCanvas = makeCanvasStub(w, h);
    const hudEmits = [];
    const e = Object.create(DungeonEngine.prototype);
    e.canvas = canvas;
    e.ctx = canvas._ctx;
    e.lightCanvas = lightCanvas;
    e.tileSize = 32;
    e.mapWidth = mapWidth;
    e.mapHeight = mapHeight;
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
    e.settings = { reduceMotion: false };
    e.player = {
        x: opts.px ?? 30,
        y: opts.py ?? 30,
        visualX: opts.px ?? 30,
        visualY: opts.py ?? 30,
        hp: 100, maxHp: 100, mp: 50, maxMp: 50, xp: 0, xpNeeded: 100,
        lvl: 1, classType: 'warrior', gold: 0, keys: 0,
        potions: { health: 1, mana: 1 },
        consumables: { bomb: 0, teleport_scroll: 1, revive_token: 0 },
        statuses: [], modifiers: [], path: [], facing: 'down',
    };
    e.map = Array.from({ length: mapHeight }, () => Array(mapWidth).fill(1));
    e.fog = Array.from({ length: mapHeight }, () => Array(mapWidth).fill(0));
    e.tileVariants = Array.from({ length: mapHeight }, () => Array(mapWidth).fill(0));
    e.enemies = [];
    e.chests = [];
    e.itemsOnGround = [];
    e.torches = [];
    e.shrines = [];
    e.destructibles = [];
    e.captives = [];
    e.allies = [];
    e.particles = [];
    e.ambientMotes = [];
    e.telegraphs = [];
    e.playerTraps = [];
    e.zones = [];
    e.smokeClouds = [];
    e.trapStates = {};
    e.ambushTriggers = [];
    e.hordeTriggers = [];
    e.stairs = { x: 50, y: 50 };
    e.secretWalls = [];
    e.classLockedWalls = [];
    e.switchLinks = {};
    e.shaftLinks = {};
    e.currents = {};
    e.inventory = Array(12).fill(null);
    e.equipped = { weapon: null, armor: null, shield: null, accessory: null };
    e.talents = [];
    e.relics = [];
    e.cursedItems = [];
    e.activeMutators = [];
    e.ui = {
        hud(payload) { hudEmits.push(payload); },
        isBlocking: () => false,
        log() {},
        clearLog() {},
        navigate() {},
        closeAllModals() {},
    };
    e.emitHud = () => { hudEmits.push({ cameraFocused: e.cameraFocused, zoom: Math.round(e.targetZoom * 100) }); };
    e.syncSkillFXCamera = () => {};
    e.resizeSkillFXLayer = () => {};
    e.renderLightingOverlay = () => {};
    e.renderHeroShields = () => {};
    e.heroAlpha = () => 1;
    e.fxNow = () => Date.now();
    e.renderSkillFX = () => {};
    e.drawPlayerSprite = () => {};
    e.drawShadow = () => {};
    e.getPlayerRenderColor = () => '#38bdf8';
    e.textures = { floorCanvas: {}, wallCanvas: {}, currentBiome: 'catacombs', setBiome() {} };
    e.playerSprites = {
        getSheet: () => ({ down: [{}, {}], up: [{}, {}], left: [{}, {}], right: [{}, {}] }),
        getFlashFrame: f => f,
    };
    e.iconSprites = { getIcon: () => ({}) };
    e._hudEmits = hudEmits;
    const view = computeViewTiles(w, h, 32, ZOOM_DEFAULT);
    e.viewWidth = view.viewWidth;
    e.viewHeight = view.viewHeight;
    return e;
}

test('focusCamera, unfocusCamera, toggleCameraFocus, and panCamera obey explicit Focus lock', () => {
    const e = makeEngineHarness({ px: 10, py: 12 });
    e.render(16.67);
    assert.equal(e.cameraFocused, true);
    const initialCamX = e.camX;
    const initialCamY = e.camY;

    // panCamera must be a no-op while Focused
    assert.equal(e.panCamera(128, -64), false);
    assert.equal(e.camX, initialCamX);
    assert.equal(e.camY, initialCamY);

    // Unfocus seeds freeCamX/Y from current camera and unlocks panCamera
    assert.equal(e.toggleCameraFocus(), false);
    assert.equal(e.cameraFocused, false);
    assert.equal(e.freeCamX, initialCamX);
    assert.equal(e.freeCamY, initialCamY);
    assert.equal(e._hudEmits.at(-1).cameraFocused, false);

    // Panning +64 px right, -32 px up at zoom 1.0 shifts camera by (-2, +1) tiles
    assert.equal(e.panCamera(64, -32), true);
    assert.equal(e.freeCamX, initialCamX - 2);
    assert.equal(e.freeCamY, initialCamY + 1);
    assert.equal(e.camX, e.freeCamX);
    assert.equal(e.camY, e.freeCamY);

    // Toggle back to Focus clears freeCamX/Y and re-locks
    assert.equal(e.toggleCameraFocus(), true);
    assert.equal(e.cameraFocused, true);
    assert.equal(e.freeCamX, null);
    assert.equal(e.freeCamY, null);
    assert.equal(e._hudEmits.at(-1).cameraFocused, true);
});

test('render() in Focused mode dead-centers hero even in corner room and on 1440p displays', () => {
    // 1280x800 corner (1, 1): viewWidth=40, viewHeight=25 -> camX = 1.5 - 20 = -18.5, camY = 1.5 - 12.5 = -11
    const e = makeEngineHarness({ width: 1280, height: 800, px: 1, py: 1 });
    e.render(16.67);
    assert.equal(e.camX, -18.5);
    assert.equal(e.camY, -11);

    // 2560x1440 (viewWidth=80 > mapWidth=60): still dead-center on (2, 2)
    const wide = makeEngineHarness({ width: 2560, height: 1440, px: 2, py: 2 });
    wide.render(16.67);
    assert.equal(wide.camX, 2.5 - 40);
    assert.equal(wide.camY, 2.5 - 22.5);
});

test('render() in Unfocused mode stays decoupled from hero movement and anchors world center across zoom', () => {
    const e = makeEngineHarness({ width: 1280, height: 800, px: 30, py: 30 });
    e.render(16.67);
    e.unfocusCamera();
    e.panCamera(-160, -96); // shift +5x, +3y tiles -> world center is now (35.5, 33.5)
    const inspectedCenterX = e.freeCamX + e.viewWidth / 2;
    const inspectedCenterY = e.freeCamY + e.viewHeight / 2;
    assert.ok(Math.abs(inspectedCenterX - 35.5) < 1e-6);
    assert.ok(Math.abs(inspectedCenterY - 33.5) < 1e-6);

    // Hero moves far away: Unfocused camera must NOT follow hero
    e.player.x = 5; e.player.y = 5;
    e.player.visualX = 5; e.player.visualY = 5;
    e.render(16.67);
    assert.ok(Math.abs((e.camX + e.viewWidth / 2) - inspectedCenterX) < 1e-6);
    assert.ok(Math.abs((e.camY + e.viewHeight / 2) - inspectedCenterY) < 1e-6);

    // Animated zoom to 2.0 keeps inspected world center anchored every frame
    e.setZoom(2.0);
    for (let i = 0; i < 40; i++) e.render(16.67);
    assert.ok(Math.abs(e.zoom - 2.0) < 0.01);
    assert.ok(Math.abs((e.camX + e.viewWidth / 2) - inspectedCenterX) < 1e-4);
    assert.ok(Math.abs((e.camY + e.viewHeight / 2) - inspectedCenterY) < 1e-4);

    // Immediate zoom back to 1.0 (e.g. pinch) also anchors without double-anchoring on next render()
    e.setZoom(1.0, { immediate: true });
    assert.ok(Math.abs((e.camX + e.viewWidth / 2) - inspectedCenterX) < 1e-4);
    assert.ok(Math.abs((e.camY + e.viewHeight / 2) - inspectedCenterY) < 1e-4);
    e.render(16.67);
    assert.ok(Math.abs((e.camX + e.viewWidth / 2) - inspectedCenterX) < 1e-4);
    assert.ok(Math.abs((e.camY + e.viewHeight / 2) - inspectedCenterY) < 1e-4);
});

test('toggleFloorZoom zooms out to centered floor overview (Unfocused) and back to 100% Focused', () => {
    const e = makeEngineHarness({ width: 1280, height: 800, px: 4, py: 5 });
    e.render(16.67);
    const minZ = e.getMinZoom();

    // Zoom out animated
    e.toggleFloorZoom();
    assert.equal(e.cameraFocused, false);
    assert.ok(Math.abs(e.targetZoom - minZ) < 1e-6);
    for (let i = 0; i < 60; i++) e.render(16.67);
    assert.ok(Math.abs(e.zoom - minZ) < 0.005);
    const expectedOverview = computeFloorCenterCamera(e.viewWidth, e.viewHeight, e.mapWidth, e.mapHeight);
    assert.ok(Math.abs(e.camX - expectedOverview.camX) < 0.02);
    assert.ok(Math.abs(e.camY - expectedOverview.camY) < 0.02);

    // Toggle back -> 100% and Focused dead-center on hero (4, 5)
    e.toggleFloorZoom({ immediate: true });
    assert.equal(e.cameraFocused, true);
    assert.equal(e.targetZoom, ZOOM_DEFAULT);
    assert.equal(e.zoom, ZOOM_DEFAULT);
    e.render(16.67);
    assert.equal(e.camX, 4.5 - 20);
    assert.equal(e.camY, 5.5 - 12.5);
});

test('resizeCanvas while Unfocused keeps inspected world center anchored', () => {
    const e = makeEngineHarness({ width: 1280, height: 800, px: 30, py: 30 });
    e.render(16.67);
    e.unfocusCamera();
    e.panCamera(-320, 160); // inspected center -> (40.5, 25.5)
    const centerX = e.freeCamX + e.viewWidth / 2;
    const centerY = e.freeCamY + e.viewHeight / 2;

    // Resize canvas to 800x360
    e.canvas.parentElement = { getBoundingClientRect: () => ({ width: 800, height: 360 }) };
    e.resizeCanvas();
    assert.equal(e.cameraFocused, false);
    assert.ok(Math.abs((e.freeCamX + e.viewWidth / 2) - centerX) < 1e-6);
    assert.ok(Math.abs((e.freeCamY + e.viewHeight / 2) - centerY) < 1e-6);
});

test('mid-floor teleports (Teleport Scroll & shaft ladder) and floor generation re-focus camera immediately', () => {
    const prevPlayMagic = sfx.playMagic;
    const prevPlayStep = sfx.playStep;
    sfx.playMagic = () => {};
    sfx.playStep = () => {};
    try {
        // 1. Teleport Scroll while Unfocused
        const e1 = makeEngineHarness({ px: 10, py: 10 });
        e1.render(16.67);
        e1.unfocusCamera();
        e1.companions = () => [];
        e1.placeCompanionsNearPlayer = () => {};
        e1.logMessage = () => {};
        e1.updateFOV = () => {};
        e1.postTurnSystems = () => {};
        assert.equal(e1.useConsumable('teleport_scroll'), true);
        assert.equal(e1.cameraFocused, true);
        assert.equal(e1.freeCamX, null);
        assert.equal(e1._snapCameraNextFrame, true);

        // 2. Vertical shaft ladder (tile 13) while Unfocused
        const e2 = makeEngineHarness({ px: 10, py: 10 });
        e2.render(16.67);
        e2.unfocusCamera();
        e2.map[10][11] = 13;
        e2.shaftLinks['11,10'] = { x: 45, y: 45 };
        e2.isTileBlockedByEnemy = () => null;
        e2.hasStatus = () => false;
        e2.notePlayerStep = () => {};
        e2.spawnFootstepDust = () => {};
        e2.logMessage = () => {};
        e2.updateFOV = () => {};
        e2.postTurnSystems = () => {};
        e2.triggerCameraShake = () => {};
        e2.allies = [];
        e2.captives = [];
        e2.chests = [];
        e2.shrines = [];
        e2.itemsOnGround = [];
        e2.destructibles = [];
        e2.player.path = [];
        e2.player.statuses = [];
        e2.processAction(11, 10);
        assert.equal(e2.player.x, 45);
        assert.equal(e2.player.y, 45);
        assert.equal(e2.cameraFocused, true);
        assert.equal(e2.freeCamX, null);
        assert.equal(e2._snapCameraNextFrame, true);

        // 3. returnToTitle, initNewPlayer, and resumeRun reset focus immediately
        const e3 = makeEngineHarness({ px: 10, py: 10 });
        e3.unfocusCamera();
        e3.cancelVisuals = () => {};
        e3.saveAutosave = () => {};
        e3.returnToTitle();
        assert.equal(e3.cameraFocused, true);
        assert.equal(e3.freeCamX, null);

        const prevStorage = globalThis.localStorage;
        const prevRaf = globalThis.requestAnimationFrame;
        const prevWin = globalThis.window;
        const prevPlayVictory = sfx.playVictory;
        const saved = {
            v: 3, level: 2, biome: 'catacombs',
            map: Array.from({ length: 60 }, () => Array(60).fill(1)),
            fog: Array.from({ length: 60 }, () => Array(60).fill(2)),
            tileVariants: Array.from({ length: 60 }, () => Array(60).fill(0)),
            player: {
                x: 5, y: 5, hp: 90, maxHp: 100, mp: 40, maxMp: 50,
                lvl: 2, pendingTalents: 0, classType: 'warrior', statuses: [], modifiers: [],
            },
            inventory: Array(12).fill(null),
            equipped: { weapon: null, armor: null, shield: null, accessory: null },
            loadout: { passive: 'battle_hardened', actives: ['shield_slam', 'battle_cry', 'whirlwind'], ultimate: 'titans_wrath', tiers: {} },
        };
        globalThis.localStorage = { getItem: () => JSON.stringify(saved), removeItem() {} };
        globalThis.requestAnimationFrame = () => 0;
        globalThis.window = {};
        sfx.playVictory = () => {};
        try {
            const eResume = makeEngineHarness({ px: 10, py: 10 });
            eResume.unfocusCamera();
            eResume.migrateLegacyPet = () => {};
            eResume.companions = () => [];
            eResume.refreshPlayerStats = () => {};
            eResume.refreshSkillCooldowns = () => {};
            eResume.updateFOV = () => {};
            eResume.drawMinimap = () => {};
            assert.equal(eResume.resumeRun(), true);
            assert.equal(eResume.cameraFocused, true);
            assert.equal(eResume.freeCamX, null);
            assert.equal(eResume._snapCameraNextFrame, true);
        } finally {
            globalThis.localStorage = prevStorage;
            globalThis.requestAnimationFrame = prevRaf;
            globalThis.window = prevWin;
            sfx.playVictory = prevPlayVictory;
        }

        // 4. generateLevelInner resets camera Focus onto hero immediately
        const eGen = makeEngineHarness({ px: 10, py: 10 });
        eGen.unfocusCamera();
        eGen.level = 1;
        eGen.meta = { party: [], companions: {}, stats: {} };
        eGen.ui.toast = () => {};
        eGen.textures.setBiome = () => {};
        eGen.textures.currentBiome = 'catacombs';
        eGen.spawnCompanionsForFloor = () => {};
        eGen.updateFOV = () => {};
        eGen.drawMinimap = () => {};
        eGen.generateLevelInner();
        assert.equal(eGen.cameraFocused, true);
        assert.equal(eGen.freeCamX, null);
        assert.equal(eGen._snapCameraNextFrame, true);

        // 5. Real DungeonEngine.prototype.emitHud publishes cameraFocused boolean
        const e4 = makeEngineHarness({ px: 10, py: 10 });
        const rawPayloads = [];
        e4.ui.hud = p => rawPayloads.push(p);
        e4.getPlayerAttack = () => 10;
        e4.getPlayerDefense = () => 5;
        e4.getCritChance = () => 5;
        e4.slotHud = () => ({ id: null, cd: 0, max: 1 });
        e4.skillTier = () => 1;
        e4.emitHud = DungeonEngine.prototype.emitHud;
        e4.emitHud();
        assert.equal(rawPayloads.at(-1).cameraFocused, true);
        e4.unfocusCamera();
        assert.equal(rawPayloads.at(-1).cameraFocused, false);
        e4.focusCamera();
        assert.equal(rawPayloads.at(-1).cameraFocused, true);
    } finally {
        sfx.playMagic = prevPlayMagic;
        sfx.playStep = prevPlayStep;
    }
});

test('input drag guards: released primary button outside window clears drag; non-primary mouseup keeps left drag; cancelled 1-finger touch drag does not walk', () => {
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const listeners = { doc: {}, win: {}, canvas: {} };
    const mkTarget = bucket => ({
        addEventListener(type, fn) { (bucket[type] ||= []).push(fn); },
        removeEventListener(type, fn) { bucket[type] = (bucket[type] || []).filter(x => x !== fn); },
    });
    const fire = (bucket, type, ev) => (bucket[type] || []).forEach(fn => fn(ev));
    globalThis.document = mkTarget(listeners.doc);
    globalThis.window = mkTarget(listeners.win);
    try {
        const e = makeEngineHarness({ px: 10, py: 10 });
        Object.assign(e.canvas, mkTarget(listeners.canvas), {
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
        });
        e.fog = Array.from({ length: 60 }, () => Array(60).fill(2));
        e.canAct = () => true;
        let walked = 0;
        e.executeTurn = () => { walked++; };
        e.bindInput();
        e.render(16.67);
        e.unfocusCamera();

        // 1. Review #3: primary button released outside browser window (isTrusted=true, buttons=0) stops panning immediately
        fire(listeners.canvas, 'mousedown', { button: 0, clientX: 600, clientY: 400 });
        fire(listeners.win, 'mousemove', { isTrusted: true, buttons: 1, clientX: 540, clientY: 400 });
        const camAfterRealPan = e.camX;
        assert.ok(camAfterRealPan > -10, 'initial left-drag should pan');
        fire(listeners.win, 'mousemove', { isTrusted: true, buttons: 0, clientX: 420, clientY: 400 });
        assert.equal(e.camX, camAfterRealPan, 'mousemove with buttons=0 must abort stuck drag instead of panning');
        fire(listeners.win, 'mousemove', { isTrusted: true, buttons: 1, clientX: 300, clientY: 400 });
        assert.equal(e.camX, camAfterRealPan, 'drag must remain cleared after buttons=0 abort');

        // 2. Review #6: releasing right button (button=2) mid left-drag must NOT terminate active left-drag
        fire(listeners.canvas, 'mousedown', { button: 0, clientX: 600, clientY: 400 });
        fire(listeners.win, 'mousemove', { isTrusted: true, buttons: 1, clientX: 560, clientY: 400 });
        const camBeforeRightUp = e.camX;
        fire(listeners.win, 'mouseup', { isTrusted: true, button: 2, target: e.canvas });
        fire(listeners.win, 'mousemove', { isTrusted: true, buttons: 1, clientX: 520, clientY: 400 });
        assert.ok(e.camX > camBeforeRightUp, 'right-button mouseup must not abort left-button drag');
        fire(listeners.win, 'mouseup', { isTrusted: true, button: 0, target: e.canvas });

        // 3. Review #2: 1-finger touch drag cancelled mid-drag (Focus toggled on while finger down) must NOT fall through to tap-to-walk on touchend
        e.unfocusCamera();
        e.render(16.67);
        const adjScreenX = ((11 + 0.5) - e.camX) * e.tileSize * e.zoom;
        const adjScreenY = ((10 + 0.5) - e.camY) * e.tileSize * e.zoom;
        const tStart = { clientX: 600, clientY: 400 };
        const tMoved = { clientX: 540, clientY: 400 };
        fire(listeners.canvas, 'touchstart', { targetTouches: [tStart], touches: [tStart], preventDefault() {} });
        fire(listeners.canvas, 'touchmove', { targetTouches: [tMoved], touches: [tMoved], preventDefault() {} });
        e.focusCamera({ immediate: true });
        e.render(16.67);
        const adjAfterX = ((11 + 0.5) - e.camX) * e.tileSize * e.zoom;
        const adjAfterY = ((10 + 0.5) - e.camY) * e.tileSize * e.zoom;
        const tAfterCancel = { clientX: adjAfterX, clientY: adjAfterY };
        fire(listeners.canvas, 'touchmove', { targetTouches: [tAfterCancel], touches: [tAfterCancel], preventDefault() {} });
        fire(listeners.canvas, 'touchend', { targetTouches: [], touches: [], changedTouches: [tAfterCancel], preventDefault() {} });
        assert.equal(walked, 0, 'cancelled 1-finger touch drag must not walk on touchend');

        e.unbindInput();
    } finally {
        globalThis.document = prevDoc;
        globalThis.window = prevWin;
    }
});
