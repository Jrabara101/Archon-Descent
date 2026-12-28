import test from 'node:test';
import assert from 'node:assert/strict';
import { DungeonEngine } from '../src/game/core.js';
import { COMPANION_DB } from '../src/game/companionData.js';
import { ZOOM_DEFAULT } from '../src/game/cameraZoom.js';

function makeEventTarget() {
    const listeners = new Map();
    return {
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            listeners.get(type)?.delete(fn);
        },
        dispatch(type, event) {
            for (const fn of (listeners.get(type) || [])) fn(event);
        },
    };
}

function withDomStubs(fn) {
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const doc = makeEventTarget();
    const win = makeEventTarget();
    win.innerWidth = 1280;
    win.innerHeight = 800;
    globalThis.document = doc;
    globalThis.window = win;
    try {
        return fn({ doc, win });
    } finally {
        globalThis.document = prevDoc;
        globalThis.window = prevWin;
    }
}

function makeInputHarness() {
    const canvas = {
        ...makeEventTarget(),
        width: 1280,
        height: 800,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    };
    const e = Object.create(DungeonEngine.prototype);
    e.canvas = canvas;
    e.tileSize = 32;
    e.mapWidth = 30;
    e.mapHeight = 30;
    e.zoom = ZOOM_DEFAULT;
    e.targetZoom = ZOOM_DEFAULT;
    e.maxZoom = 2;
    e.camX = 0;
    e.camY = 0;
    e.cameraFocused = true;
    e.freeCamX = null;
    e.freeCamY = null;
    e.paused = false;
    e.transition = null;
    e.gameOverHandled = false;
    e.activeLeaderId = 'hero';
    e.partyMode = 'follow';
    e.partyAlert = null;
    e.partyAlertQueue = [];
    e.settings = { manualCompanionUlt: true };
    e.player = {
        x: 4, y: 4, visualX: 4, visualY: 4,
        hp: 100, maxHp: 100, mp: 50, maxMp: 50,
        classType: 'ranger', path: [],
    };
    const def = COMPANION_DB.wolf;
    e.allies = [{
        type: 'companion', cid: 'wolf', name: def.name, icon: def.icon, color: def.color,
        x: 10, y: 10, visualX: 10, visualY: 10,
        hp: 80, maxHp: 80, level: 5, down: false, path: [],
    }];
    e.map = Array.from({ length: 30 }, () => Array(30).fill(1));
    e.fog = Array.from({ length: 30 }, () => Array(30).fill(2));
    e.enemies = [];
    e.chests = [];
    e.shrines = [];
    e.captives = [];
    e.ui = {
        isBlocking: () => false,
        topModal: () => null,
        getRoute: () => 'play',
        hud() {},
        log() {},
    };
    e.logs = [];
    e.logMessage = msg => e.logs.push(msg);
    e.postTurnSystems = () => { e.calls.push('postTurnSystems'); };
    e.calls = [];
    return { e, canvas };
}

function keyEvent(props = {}) {
    let prevented = false;
    return {
        key: '',
        code: '',
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: null,
        preventDefault() { prevented = true; },
        get defaultPrevented() { return prevented; },
        ...props,
    };
}

test('partyAlert guards movement, routes Enter/Esc/G/Z cleanly, and keeps zoom working', () => withDomStubs(({ doc }) => {
    const { e, canvas } = makeInputHarness();
    e.executeTurn = (dx, dy) => e.calls.push(`move:${dx},${dy}`);
    e.togglePause = () => e.calls.push('pause');
    e.acceptPartyAlert = () => { e.calls.push('accept'); e.partyAlert = null; return true; };
    e.dismissPartyAlert = () => { e.calls.push('dismiss'); e.partyAlert = null; return true; };
    e.recallPartyFromAlert = () => { e.calls.push('recall'); e.partyAlert = null; return true; };
    e.focusCamera = () => { e.calls.push('focus'); e.cameraFocused = true; return true; };
    e.zoomBy = factor => e.calls.push(`zoom:${factor > 1 ? '+' : '-'}`);
    e.bindInput();
    try {
        e.partyAlert = { id: 'a1', memberId: 'wolf', kind: 'attacked', x: 10, y: 10 };
        assert.equal(e.canAct(), false, 'canAct must be false while partyAlert is open');

        // WASD blocked during alert
        doc.dispatch('keydown', keyEvent({ key: 'w', code: 'KeyW' }));
        assert.deepEqual(e.calls, []);

        // Zoom + and wheel still work during alert
        doc.dispatch('keydown', keyEvent({ key: '+', code: 'Equal' }));
        canvas.dispatch('wheel', { deltaY: -100, preventDefault() {} });
        assert.deepEqual(e.calls, ['zoom:+', 'zoom:+']);

        // Enter accepts alert
        e.calls = [];
        doc.dispatch('keydown', keyEvent({ key: 'Enter', code: 'Enter' }));
        assert.deepEqual(e.calls, ['accept']);

        // Esc dismisses alert BEFORE Pause
        e.partyAlert = { id: 'a2', memberId: 'wolf', kind: 'attacked', x: 10, y: 10 };
        e.calls = [];
        doc.dispatch('keydown', keyEvent({ key: 'Escape', code: 'Escape' }));
        assert.deepEqual(e.calls, ['dismiss']);

        // KeyG recalls party from alert
        e.partyAlert = { id: 'a3', memberId: 'wolf', kind: 'attacked', x: 10, y: 10 };
        e.calls = [];
        doc.dispatch('keydown', keyEvent({ key: 'g', code: 'KeyG' }));
        assert.deepEqual(e.calls, ['recall']);

        // KeyZ dismisses alert and re-focuses camera on current Leader when no danger alert remains
        e.partyAlert = { id: 'a4', memberId: 'wolf', kind: 'attacked', x: 10, y: 10 };
        e.cameraFocused = false;
        e.calls = [];
        doc.dispatch('keydown', keyEvent({ key: 'z', code: 'KeyZ' }));
        assert.ok(e.calls.includes('dismiss'), 'KeyZ must dismiss open partyAlert');
        assert.ok(e.calls.includes('focus'), 'KeyZ must re-focus camera on active Leader when alert queue is clear');

        // KeyZ with chained danger alert #2 keeps camera on alert #2 (does NOT call focusCamera while alert #2 is open)
        e.dismissPartyAlert = () => { e.calls.push('dismiss'); e.partyAlert = { id: 'a5', memberId: 'hero', kind: 'critical', x: 4, y: 4 }; return true; };
        e.partyAlert = { id: 'a4b', memberId: 'wolf', kind: 'attacked', x: 10, y: 10 };
        e.calls = [];
        doc.dispatch('keydown', keyEvent({ key: 'z', code: 'KeyZ' }));
        assert.deepEqual(e.calls, ['dismiss'], 'KeyZ must not call focusCamera while a chained danger alert remains open');
    } finally {
        e.unbindInput();
    }
}));

test('V/G hotkeys, Leader skill routing (1/4/5), and Hero-only 6/F guards', () => withDomStubs(({ doc }) => {
    const { e } = makeInputHarness();
    e.cycleLeader = () => e.calls.push('cycle');
    e.togglePartyMode = () => e.calls.push('toggleMode');
    e.useActiveLeaderSkill = (slot = 0) => e.calls.push(e.activeLeaderId === 'hero' && slot === 1 ? 'skill2' : `leaderSkill${slot}`);
    e.useActiveLeaderUltimate = () => e.calls.push('leaderUlt');
    e.useSkill2 = () => e.calls.push('skill2');
    e.useSkill3 = () => e.calls.push('skill3');
    e.shootNearest = () => e.calls.push('shoot');
    e.bindInput();
    try {
        // KeyV & KeyG fire once (ignored on ctrlKey / repeat)
        doc.dispatch('keydown', keyEvent({ key: 'v', code: 'KeyV', ctrlKey: true }));
        doc.dispatch('keydown', keyEvent({ key: 'v', code: 'KeyV', repeat: true }));
        doc.dispatch('keydown', keyEvent({ key: 'v', code: 'KeyV' }));
        doc.dispatch('keydown', keyEvent({ key: 'g', code: 'KeyG', repeat: true }));
        doc.dispatch('keydown', keyEvent({ key: 'g', code: 'KeyG' }));
        assert.deepEqual(e.calls, ['cycle', 'toggleMode']);

        // While Companion leads: 1/4/5 route to active Leader; 6/F no-op
        e.activeLeaderId = 'wolf';
        e.calls = [];
        doc.dispatch('keydown', keyEvent({ key: '1', code: 'Digit1' }));
        doc.dispatch('keydown', keyEvent({ key: '5', code: 'Digit5' }));
        doc.dispatch('keydown', keyEvent({ key: '4', code: 'Digit4' }));
        doc.dispatch('keydown', keyEvent({ key: '6', code: 'Digit6' }));
        doc.dispatch('keydown', keyEvent({ key: 'f', code: 'KeyF' }));
        assert.deepEqual(e.calls, ['leaderSkill0', 'leaderUlt', 'leaderSkill1']);

        // While Hero leads: 4/6/F work normally
        e.activeLeaderId = 'hero';
        e.calls = [];
        doc.dispatch('keydown', keyEvent({ key: '4', code: 'Digit4' }));
        doc.dispatch('keydown', keyEvent({ key: '6', code: 'Digit6' }));
        doc.dispatch('keydown', keyEvent({ key: 'f', code: 'KeyF' }));
        assert.deepEqual(e.calls, ['skill2', 'skill3', 'shoot']);
    } finally {
        e.unbindInput();
    }
}));

test('handleTapMove routes adjacent bump and A* pathing from active Companion Leader and skips Ranger bow', () => withDomStubs(() => {
    const { e, canvas } = makeInputHarness();
    const wolf = e.allies[0];
    e.activeLeaderId = 'wolf';
    e.executeTurn = (dx, dy) => e.calls.push(`move:${dx},${dy}`);
    e.rangerShoot = () => e.calls.push('rangerShoot');
    e.canShootEnemy = () => true;
    // Put an enemy in Ranger bow range at (7, 4) — clicking it while Wolf leads must path Wolf, NOT shoot!
    e.enemies.push({ name: 'Rat', x: 7, y: 4, dying: false, hp: 20 });
    e.bindInput();
    try {
        // Click tile (11, 10) — adjacent to Wolf at (10, 10)
        canvas.dispatch('click', { clientX: 11 * 32 + 16, clientY: 10 * 32 + 16 });
        assert.deepEqual(e.calls, ['move:1,0']);

        // Click tile (14, 10) — paths Wolf, leaves player.path empty
        e.calls = [];
        canvas.dispatch('click', { clientX: 14 * 32 + 16, clientY: 10 * 32 + 16 });
        assert.ok(wolf.path.length > 0, 'wolf.path should be populated');
        assert.equal(e.player.path.length, 0, 'player.path must remain empty when Wolf leads');

        // Click enemy at (7, 4) — must NOT trigger Ranger bow shot while Wolf leads
        e.calls = [];
        wolf.path = [];
        canvas.dispatch('click', { clientX: 7 * 32 + 16, clientY: 4 * 32 + 16 });
        assert.equal(e.calls.includes('rangerShoot'), false, 'must not trigger Ranger bow when Companion leads');
        assert.ok(wolf.path.length > 0, 'Wolf should path toward clicked enemy');
    } finally {
        e.unbindInput();
    }
}));
