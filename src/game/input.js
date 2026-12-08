// ============================================================================
// --- INPUT: KEYBOARD, TAP-TO-PATH, GAMEPAD ---
// Buttons and menus are React's job; the engine only listens to the keyboard,
// the canvas, and the gamepad, and ignores all of them while a modal is open.
// ============================================================================
import { AStar } from './astar.js';
import { screenToTile, pinchZoomValue } from './cameraZoom.js';

// Keyed by KeyboardEvent.code (physical key), so Shift/CapsLock/NumLock don't matter.
// Cardinal keys can be chorded (W+D = north-east); numpad corners are instant diagonals.
const MOVES = {
    ArrowUp: [0, -1], KeyW: [0, -1], Numpad8: [0, -1],
    ArrowDown: [0, 1], KeyS: [0, 1], Numpad2: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0], Numpad4: [-1, 0],
    ArrowRight: [1, 0], KeyD: [1, 0], Numpad6: [1, 0],
    Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};

// How long a single cardinal press waits for a second key to form a diagonal.
// Short enough to feel instant, long enough to catch two keys pressed "together".
const CHORD_WINDOW_MS = 70;
// Minimum interval between steps while a movement key is held down.
const HOLD_REPEAT_MS = 130;

const clampDir = v => Math.max(-1, Math.min(1, v));

export const inputMethods = {
    canAct() {
        return !!(this.player && this.player.hp > 0 && !this.paused && !this.transition && !this.gameOverHandled && !this.ui.isBlocking());
    },

    bindInput() {
        // Direction keys currently held, and a cardinal press waiting out the chord window.
        const held = new Map();
        let pending = null; // { dx, dy, timer }
        this._clearPendingChord = () => {
            if (pending) {
                clearTimeout(pending.timer);
                pending = null;
            }
            if (this._chordTimer) {
                clearTimeout(this._chordTimer);
                this._chordTimer = null;
            }
            held.clear();
        };
        const heldDir = () => {
            let dx = 0, dy = 0;
            held.forEach(([x, y]) => { dx += x; dy += y; });
            return [clampDir(dx), clampDir(dy)];
        };
        const fire = (dx, dy) => {
            if ((dx || dy) && this.canAct()) {
                this._lastMoveKeyTime = performance.now();
                this.executeTurn(dx, dy);
            }
        };
        const flushPending = () => {
            if (!pending) return;
            clearTimeout(pending.timer);
            this._chordTimer = null;
            const { dx, dy } = pending;
            pending = null;
            fire(dx, dy);
        };
        const onMoveKey = (e, mv) => {
            e.preventDefault();
            if (e.repeat) {
                if (!pending && performance.now() - (this._lastMoveKeyTime || 0) >= HOLD_REPEAT_MS) {
                    fire(...heldDir());
                }
                return;
            } // holding keys keeps walking at a fixed pace
            held.set(e.code, mv);
            const [dx, dy] = heldDir();
            if (pending) {
                // Second key inside the window: merge into a diagonal and act now
                pending.dx = clampDir(pending.dx + mv[0]); pending.dy = clampDir(pending.dy + mv[1]);
                flushPending();
            } else if (dx !== 0 && dy !== 0) {
                fire(dx, dy); // numpad diagonal, or a key added to one already held
            } else {
                const timer = setTimeout(flushPending, CHORD_WINDOW_MS);
                this._chordTimer = timer;
                pending = { dx, dy, timer };
            }
        };
        const pinch = { active: false, startDist: 0, startZoom: 1, suppressTap: false, lastEndAt: 0 };
        this._onKeyUp = e => { held.delete(e.code); };
        this._onBlur = () => {
            this._clearPendingChord();
            pinch.active = false;
            pinch.suppressTap = false;
        };

        this._onKeyDown = e => {
            // Let form fields and React-owned controls keep their keys, except Escape closing modals
            const tag = e.target && e.target.tagName;
            if (e.key === 'Escape' && tag !== 'SELECT') { if (this.handleEscape()) { e.preventDefault(); } return; }
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.key === 'p' || e.key === 'P') { if (this.ui.getRoute && this.ui.getRoute() === 'play') this.togglePause(); return; }
            if (this.player && !this.ui.isBlocking() && !(e.ctrlKey || e.metaKey || e.altKey)) {
                if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { e.preventDefault(); this.zoomBy(1.2); return; }
                if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') { e.preventDefault(); this.zoomBy(1 / 1.2); return; }
                if (e.key === '0' || e.code === 'Numpad0') { e.preventDefault(); this.resetZoom(); return; }
            }
            if (!this.canAct()) return;
            const mv = MOVES[e.code];
            if (mv) { onMoveKey(e, mv); return; }
            if (e.key === '1') { e.preventDefault(); this.useSkill(); }
            else if (e.key === '2' || e.key === 'q' || e.key === 'Q') { e.preventDefault(); this.usePotion('hp'); }
            else if (e.key === '3' || e.key === 'e' || e.key === 'E') { e.preventDefault(); this.usePotion('mp'); }
            else if (e.key === '4') { e.preventDefault(); this.useSkill2(); }
            else if (e.key === '5') { e.preventDefault(); this.useUltimate(); }
            else if (e.key === '6') { e.preventDefault(); this.useSkill3(); }
            else if (e.key === ' ' || e.key === '.') { e.preventDefault(); this.waitTurn(); }
            else if ((e.code === 'KeyC' || e.key === '7') && this.settings.manualCompanionUlt) { e.preventDefault(); this.fireCompanionUltimate(); }
            else if (e.code === 'KeyF' && this.player.classType === 'ranger') { e.preventDefault(); this.shootNearest(); }
            // Merchant Camp v2 carried consumables (never with Ctrl/Cmd/Alt, never on key auto-repeat)
            else if ((e.code === 'KeyB' || e.code === 'KeyT' || e.code === 'KeyR') && (e.ctrlKey || e.metaKey || e.altKey || e.repeat)) { /* browser shortcut or held key */ }
            else if (e.code === 'KeyB') { e.preventDefault(); this.useConsumable('bomb'); }
            else if (e.code === 'KeyT') { e.preventDefault(); this.useConsumable('teleport_scroll'); }
            else if (e.code === 'KeyR') { e.preventDefault(); this.useConsumable('revive_token'); }
        };
        document.addEventListener('keydown', this._onKeyDown);
        document.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);

        // Canvas point -> map tile (null when off the map)
        const tileAt = (clientX, clientY) => screenToTile({
            clientX,
            clientY,
            rect: this.canvas.getBoundingClientRect(),
            canvasW: this.canvas.width,
            canvasH: this.canvas.height,
            camX: this.camX,
            camY: this.camY,
            tileSize: this.tileSize,
            zoom: this.zoom || 1,
            mapWidth: this.mapWidth,
            mapHeight: this.mapHeight,
        });
        // Hover feeds the Ranger's aim overlay (tiles in range, crosshairs on targets)
        this.hoverTile = null;
        this._onMouseMove = e => { this.hoverTile = this.map ? tileAt(e.clientX, e.clientY) : null; };
        this._onMouseLeave = () => { this.hoverTile = null; };

        // Tap / click a visible tile to walk there along an A* path
        const handleTapMove = (clientX, clientY) => {
            if (!this.canAct()) return;
            const pos = tileAt(clientX, clientY);
            if (!pos) return;
            const { x: targetX, y: targetY } = pos;
            if (this.map[targetY][targetX] === 0 || this.fog[targetY][targetX] === 0) return;
            // Ranger: clicking or tapping an enemy in range shoots it instead of walking over
            if (this.player.classType === 'ranger') {
                const foe = this.enemies.find(en => en.x === targetX && en.y === targetY && !en.dying);
                if (foe && this.canShootEnemy(foe)) {
                    this.aimFlashUntil = Date.now() + 600;
                    this.rangerShoot(foe);
                    return;
                }
            }
            // Tapping an adjacent tile acts on it directly (attack, open, talk) instead of pathing
            const dx = targetX - this.player.x, dy = targetY - this.player.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) === 1) { this.executeTurn(dx, dy); return; }
            const path = AStar.findPath(this.map, this.mapWidth, this.mapHeight, this.player, { x: targetX, y: targetY }, [], (x, y) => this.blocksWalkThrough(x, y));
            if (path.length > 0) this.player.path = path;
        };

        // Mouse wheel and two-finger pinch-to-zoom (canvas-scoped targetTouches so D-pad + tap never conflict)
        const touchDist = touches => Math.hypot(
            touches[0].clientX - touches[1].clientX,
            touches[0].clientY - touches[1].clientY
        );
        this._onWheel = e => {
            if (!this.player || this.ui.isBlocking()) return;
            e.preventDefault();
            if (e.deltaY === 0) return;
            this.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12);
        };
        this._onTouchStart = e => {
            if (!this.player || this.ui.isBlocking()) return;
            const touches = e.targetTouches || e.touches;
            if (touches.length >= 2) {
                e.preventDefault();
                pinch.active = true;
                pinch.suppressTap = true;
                pinch.startDist = touchDist(touches);
                pinch.startZoom = this.targetZoom || 1;
            } else if (touches.length === 1 && !pinch.active) {
                pinch.suppressTap = false;
            }
        };
        this._onTouchMove = e => {
            if (!pinch.active) return;
            if (!this.player || this.ui.isBlocking()) {
                pinch.active = false;
                return;
            }
            const touches = e.targetTouches || e.touches;
            if (touches.length < 2) return;
            e.preventDefault();
            const dist = touchDist(touches);
            this.setZoom(pinchZoomValue(pinch.startZoom, pinch.startDist, dist, this.getMinZoom(), this.maxZoom), { immediate: true });
        };
        this._onTouchEnd = e => {
            const remaining = (e.targetTouches || e.touches).length;
            if (pinch.suppressTap) {
                e.preventDefault();
                pinch.active = false;
                pinch.lastEndAt = Date.now();
                if (remaining === 0) pinch.suppressTap = false;
                return;
            }
            if (e.changedTouches.length === 0) return;
            e.preventDefault();
            const t = e.changedTouches[0];
            handleTapMove(t.clientX, t.clientY);
        };
        this._onTouchCancel = e => {
            if (pinch.suppressTap || pinch.active) {
                const remaining = e ? (e.targetTouches || e.touches || []).length : 0;
                pinch.active = false;
                pinch.lastEndAt = Date.now();
                if (remaining === 0) pinch.suppressTap = false;
            }
        };
        this._onClick = e => {
            if (Date.now() - pinch.lastEndAt < 400) return;
            handleTapMove(e.clientX, e.clientY);
        };
        this.canvas.addEventListener('click', this._onClick);
        this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
        this.canvas.addEventListener('touchstart', this._onTouchStart, { passive: false });
        this.canvas.addEventListener('touchmove', this._onTouchMove, { passive: false });
        this.canvas.addEventListener('touchend', this._onTouchEnd, { passive: false });
        this.canvas.addEventListener('touchcancel', this._onTouchCancel);
        this.canvas.addEventListener('mousemove', this._onMouseMove);
        this.canvas.addEventListener('mouseleave', this._onMouseLeave);
    },

    // Tiles a tap-to-walk route won't pass through on its way somewhere else: locked doors,
    // spikes, lava, chasms, stairs, and anything you'd bump into (chests, shrines, captives).
    blocksWalkThrough(x, y) {
        const t = this.map[y][x];
        if (t === 3 || t === 5 || t === 6 || t === 7 || t === 11) return true;
        return this.chests.some(c => !c.opened && c.x === x && c.y === y) ||
            this.shrines.some(s => s.x === x && s.y === y) ||
            this.captives.some(c => !c.rescued && c.x === x && c.y === y);
    },

    unbindInput() {
        if (this._clearPendingChord) this._clearPendingChord();
        document.removeEventListener('keydown', this._onKeyDown);
        document.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
        this.canvas.removeEventListener('click', this._onClick);
        this.canvas.removeEventListener('wheel', this._onWheel);
        this.canvas.removeEventListener('touchstart', this._onTouchStart);
        this.canvas.removeEventListener('touchmove', this._onTouchMove);
        this.canvas.removeEventListener('touchend', this._onTouchEnd);
        this.canvas.removeEventListener('touchcancel', this._onTouchCancel);
        this.canvas.removeEventListener('mousemove', this._onMouseMove);
        this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
    },

    // Spend a turn standing still (lets enemies come to you, ticks cooldowns).
    waitTurn() {
        if (!this.canAct()) return;
        this.player.path = [];
        this.logMessage('You hold your ground.', 'log-system');
        this.spellCast = null;
        this.player.freeShot = false;
        this.postTurnSystems();
    },

    // Escape closes the top modal if it allows it, otherwise toggles pause.
    // Returns true when the key was consumed.
    handleEscape() {
        const top = this.ui.topModal();
        if (top) {
            if (top.type === 'pause') { this.togglePause(); return true; }
            if (top.type === 'howToPlay') { this.closeHowToPlay(); return true; }
            if (top.props && top.props.dismissible) { this.ui.closeModal(); return true; }
            if (top.type === 'shop' || top.type === 'blackMarket' || top.type === 'anvil') { this.ui.closeModal(); return true; }
            if (top.type === 'forge') { this.declineForgeSwap(); return true; }
            return false; // talent drafts, route choices and end screens need an explicit choice
        }
        if (this.player && this.player.hp > 0 && !this.gameOverHandled && !this.ui.isBlocking()) {
            this.togglePause();
            return true;
        }
        return false;
    },

    // Gamepad: D-pad / left stick to move, face buttons for abilities and potions,
    // RB for the ultimate, Start to pause. Polled each frame because browsers only
    // report live button state inside a polling loop.
    pollGamepad(now) {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        const gp = pads && Array.from(pads).find(Boolean);
        if (!gp) return;

        const pressed = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
        if (!this._gpPrevButtons) this._gpPrevButtons = [];
        const justPressed = i => pressed(i) && !this._gpPrevButtons[i];

        if (justPressed(9)) this.togglePause();

        if (this.canAct()) {
            let dx = 0, dy = 0;
            if (pressed(14)) dx = -1; else if (pressed(15)) dx = 1;
            else if (gp.axes[0] < -0.5) dx = -1; else if (gp.axes[0] > 0.5) dx = 1;
            if (pressed(12)) dy = -1; else if (pressed(13)) dy = 1;
            else if (gp.axes[1] < -0.5) dy = -1; else if (gp.axes[1] > 0.5) dy = 1;
            // Diagonals are allowed; a 160 ms cooldown plus the stick deadzone keeps them deliberate.

            if (!this._gpLastMove) this._gpLastMove = 0;
            if ((dx !== 0 || dy !== 0) && now - this._gpLastMove > 160) {
                this._gpLastMove = now;
                this.executeTurn(dx, dy);
            }

            if (justPressed(0)) this.useSkill();       // A / Cross
            if (justPressed(1)) this.usePotion('hp');  // B / Circle
            if (justPressed(2)) this.usePotion('mp');  // X / Square
            if (justPressed(3)) this.useSkill2();      // Y / Triangle
            if (justPressed(5)) this.useUltimate();    // RB / R1
            if (justPressed(6)) this.useSkill3();      // LT / L2
            if (justPressed(4) && this.player.classType === 'ranger') this.shootNearest(); // LB / L1
        }

        this._gpPrevButtons = gp.buttons.map(b => b.pressed);
    },
};
