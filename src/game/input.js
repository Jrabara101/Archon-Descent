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
// Pointer movement past this threshold enters drag-to-pan instead of tap-to-walk (while Unfocused).
const DRAG_THRESHOLD_PX = 8;
const LONG_PRESS_MS = 450;     // hold this long on a tile to inspect it
const INSPECT_SHOW_MS = 2500;  // how long the long-press label stays up

const clampDir = v => Math.max(-1, Math.min(1, v));

export const inputMethods = {
    canAct() {
        return !!(this.player && this.player.hp > 0 && !this.paused && !this.transition && !this.gameOverHandled && !this.partyAlert && !this.ui.isBlocking());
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
        const mouseDrag = { active: false, moved: false, cancelledAfterMove: false, startX: 0, startY: 0, lastX: 0, lastY: 0, suppressClickUntil: 0 };
        const touchDrag = { active: false, moved: false, cancelledAfterMove: false, startX: 0, startY: 0, lastX: 0, lastY: 0 };
        this._onKeyUp = e => { held.delete(e.code); };
        this._onBlur = () => {
            this._clearPendingChord();
            pinch.active = false;
            pinch.suppressTap = false;
            mouseDrag.active = false;
            mouseDrag.moved = false;
            mouseDrag.cancelledAfterMove = false;
            mouseDrag.suppressClickUntil = 0;
            touchDrag.active = false;
            touchDrag.moved = false;
            touchDrag.cancelledAfterMove = false;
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
                if (e.code === 'KeyZ' && !e.repeat && !this.transition) {
                    e.preventDefault();
                    if (this.partyAlert && this.dismissPartyAlert) {
                        this.dismissPartyAlert();
                        if (!this.partyAlert && this.focusCamera) this.focusCamera();
                    } else {
                        this.toggleCameraFocus();
                    }
                    return;
                }
                if (this.partyAlert && !this.paused && !this.transition && !e.repeat) {
                    if (e.key === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.acceptPartyAlert(); return; }
                    if (e.code === 'KeyG') { e.preventDefault(); this.recallPartyFromAlert(); return; }
                    if (e.code === 'KeyV') { e.preventDefault(); this.cycleLeader(); return; }
                }
            }
            if (!this.canAct()) return;
            const mv = MOVES[e.code];
            if (mv) { onMoveKey(e, mv); return; }
            const noMod = !(e.ctrlKey || e.metaKey || e.altKey);
            const compLeading = !!(this.isCompanionLeading && this.isCompanionLeading());
            if (e.code === 'KeyV' && noMod && !e.repeat) { e.preventDefault(); this.cycleLeader(); }
            else if (e.code === 'KeyG' && noMod && !e.repeat) { e.preventDefault(); this.togglePartyMode(); }
            else if (e.key === '1') { e.preventDefault(); this.useActiveLeaderSkill(); }
            else if (e.key === '2' || e.key === 'q' || e.key === 'Q') { e.preventDefault(); this.usePotion('hp'); }
            else if (e.key === '3' || e.key === 'e' || e.key === 'E') { e.preventDefault(); this.usePotion('mp'); }
            else if (e.key === '4') { if (!compLeading) { e.preventDefault(); this.useSkill2(); } }
            else if (e.key === '5') { e.preventDefault(); this.useActiveLeaderUltimate(); }
            else if (e.key === '6') { if (!compLeading) { e.preventDefault(); this.useSkill3(); } }
            else if (e.key === ' ' || e.key === '.') { e.preventDefault(); this.waitTurn(); }
            else if ((e.code === 'KeyC' || e.key === '7') && this.settings.manualCompanionUlt) { e.preventDefault(); this.fireCompanionUltimate(); }
            else if (e.code === 'KeyF' && !compLeading && this.player.classType === 'ranger') { e.preventDefault(); this.shootNearest(); }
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

        // Long-press (touch): hold still on a tile to see what it is, without walking there
        this.inspectTile = null;
        const press = { timer: null, fired: false, x: 0, y: 0 };
        const cancelPress = () => { if (press.timer) clearTimeout(press.timer); press.timer = null; };
        this._cancelLongPress = () => { cancelPress(); press.fired = false; };
        const startPress = (clientX, clientY) => {
            cancelPress();
            press.fired = false; press.x = clientX; press.y = clientY;
            press.timer = setTimeout(() => {
                press.timer = null;
                if (!this.map) return;
                const pos = tileAt(press.x, press.y);
                if (!pos) return;
                press.fired = true;
                this.inspectTile = { x: pos.x, y: pos.y, until: Date.now() + INSPECT_SHOW_MS };
            }, LONG_PRESS_MS);
        };

        // Tap / click a visible tile to walk there along an A* path
        const handleTapMove = (clientX, clientY) => {
            if (!this.canAct()) return;
            const pos = tileAt(clientX, clientY);
            if (!pos) return;
            const { x: targetX, y: targetY } = pos;
            if (this.map[targetY][targetX] === 0 || this.fog[targetY][targetX] === 0) return;
            const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
            const compLeading = !!(this.isCompanionLeading && this.isCompanionLeading());
            // Ranger: clicking or tapping an enemy in range shoots it instead of walking over (Hero Leader only)
            if (!compLeading && this.player.classType === 'ranger') {
                const foe = this.enemies.find(en => en.x === targetX && en.y === targetY && !en.dying);
                if (foe && this.canShootEnemy(foe)) {
                    this.aimFlashUntil = Date.now() + 600;
                    this.rangerShoot(foe);
                    return;
                }
            }
            // Tapping an adjacent tile acts on it directly (attack, open, talk) instead of pathing
            const dx = targetX - leader.x, dy = targetY - leader.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) === 1) { this.executeTurn(dx, dy); return; }
            leader.pathSlides = false;
            if (this.hasIce()) { leader.path = this.planWalk(leader, { x: targetX, y: targetY }); return; }
            const path = AStar.findPath(this.map, this.mapWidth, this.mapHeight, leader, { x: targetX, y: targetY }, [], (x, y) => this.blocksWalkThrough(x, y), undefined, { tileCost: this.hazardPathCost(leader) });
            if (path.length > 0) leader.path = path;
        };

        // Mouse wheel, Unfocused drag-to-pan, and two-finger pinch-to-zoom (canvas-scoped targetTouches so D-pad + tap never conflict)
        const scaleClientDelta = (dx, dy) => {
            const rect = this.canvas.getBoundingClientRect();
            if (!rect || rect.width <= 0 || rect.height <= 0) return [dx, dy];
            return [dx * (this.canvas.width / rect.width), dy * (this.canvas.height / rect.height)];
        };
        const touchDist = touches => Math.hypot(
            touches[0].clientX - touches[1].clientX,
            touches[0].clientY - touches[1].clientY
        );
        this._onMouseDown = e => {
            if (e.button !== 0 || !this.player || this.ui.isBlocking() || this.cameraFocused !== false) return;
            mouseDrag.active = true;
            mouseDrag.moved = false;
            mouseDrag.cancelledAfterMove = false;
            mouseDrag.suppressClickUntil = 0;
            mouseDrag.startX = e.clientX;
            mouseDrag.startY = e.clientY;
            mouseDrag.lastX = e.clientX;
            mouseDrag.lastY = e.clientY;
        };
        this._onWindowMouseMove = e => {
            if (!mouseDrag.active) return;
            if (e.isTrusted && (e.buttons & 1) === 0) {
                mouseDrag.active = false;
                mouseDrag.moved = false;
                mouseDrag.cancelledAfterMove = false;
                return;
            }
            if (!this.player || this.ui.isBlocking() || this.cameraFocused !== false) {
                if (mouseDrag.moved) mouseDrag.cancelledAfterMove = true;
                mouseDrag.active = false;
                mouseDrag.moved = false;
                return;
            }
            if (!mouseDrag.moved) {
                if (Math.hypot(e.clientX - mouseDrag.startX, e.clientY - mouseDrag.startY) < DRAG_THRESHOLD_PX) return;
                mouseDrag.moved = true;
                const [dx, dy] = scaleClientDelta(e.clientX - mouseDrag.startX, e.clientY - mouseDrag.startY);
                mouseDrag.lastX = e.clientX;
                mouseDrag.lastY = e.clientY;
                this.panCamera(dx, dy);
                return;
            }
            const [dx, dy] = scaleClientDelta(e.clientX - mouseDrag.lastX, e.clientY - mouseDrag.lastY);
            mouseDrag.lastX = e.clientX;
            mouseDrag.lastY = e.clientY;
            this.panCamera(dx, dy);
        };
        this._onWindowMouseUp = e => {
            if (e && e.isTrusted && e.button !== 0) return;
            const hadMoved = mouseDrag.moved || mouseDrag.cancelledAfterMove;
            if (!mouseDrag.active && !mouseDrag.cancelledAfterMove) return;
            if (hadMoved && e && e.target === this.canvas) {
                mouseDrag.suppressClickUntil = Date.now() + 250;
            }
            mouseDrag.active = false;
            mouseDrag.moved = false;
            mouseDrag.cancelledAfterMove = false;
        };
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
                this._cancelLongPress();
                touchDrag.active = false;
                touchDrag.moved = false;
                touchDrag.cancelledAfterMove = false;
                pinch.active = true;
                pinch.suppressTap = true;
                pinch.startDist = touchDist(touches);
                pinch.startZoom = this.targetZoom || 1;
            } else if (touches.length === 1 && !pinch.active) {
                pinch.suppressTap = false;
                startPress(touches[0].clientX, touches[0].clientY);
                touchDrag.cancelledAfterMove = false;
                if (this.cameraFocused === false) {
                    touchDrag.active = true;
                    touchDrag.moved = false;
                    touchDrag.startX = touches[0].clientX;
                    touchDrag.startY = touches[0].clientY;
                    touchDrag.lastX = touches[0].clientX;
                    touchDrag.lastY = touches[0].clientY;
                } else {
                    touchDrag.active = false;
                    touchDrag.moved = false;
                }
            }
        };
        this._onTouchMove = e => {
            if (press.timer) {
                const tm = (e.targetTouches || e.touches)[0];
                if (!tm || Math.hypot(tm.clientX - press.x, tm.clientY - press.y) >= DRAG_THRESHOLD_PX) cancelPress();
            }
            if (pinch.active) {
                if (!this.player || this.ui.isBlocking()) {
                    pinch.active = false;
                    return;
                }
                const touches = e.targetTouches || e.touches;
                if (touches.length < 2) return;
                e.preventDefault();
                const dist = touchDist(touches);
                this.setZoom(pinchZoomValue(pinch.startZoom, pinch.startDist, dist, this.getMinZoom(), this.maxZoom), { immediate: true });
                return;
            }
            if (!touchDrag.active) return;
            if (!this.player || this.ui.isBlocking() || this.cameraFocused !== false) {
                if (touchDrag.moved) touchDrag.cancelledAfterMove = true;
                touchDrag.active = false;
                touchDrag.moved = false;
                return;
            }
            const touches = e.targetTouches || e.touches;
            if (touches.length !== 1) return;
            const t = touches[0];
            if (!touchDrag.moved) {
                if (Math.hypot(t.clientX - touchDrag.startX, t.clientY - touchDrag.startY) < DRAG_THRESHOLD_PX) return;
                touchDrag.moved = true;
                e.preventDefault();
                const [dx, dy] = scaleClientDelta(t.clientX - touchDrag.startX, t.clientY - touchDrag.startY);
                touchDrag.lastX = t.clientX;
                touchDrag.lastY = t.clientY;
                this.panCamera(dx, dy);
                return;
            }
            e.preventDefault();
            const [dx, dy] = scaleClientDelta(t.clientX - touchDrag.lastX, t.clientY - touchDrag.lastY);
            touchDrag.lastX = t.clientX;
            touchDrag.lastY = t.clientY;
            this.panCamera(dx, dy);
        };
        this._onTouchEnd = e => {
            cancelPress();
            if (press.fired) {
                press.fired = false;
                e.preventDefault();
                touchDrag.active = false;
                touchDrag.moved = false;
                touchDrag.cancelledAfterMove = false;
                return;
            }
            const remaining = (e.targetTouches || e.touches).length;
            if (pinch.suppressTap) {
                e.preventDefault();
                pinch.active = false;
                pinch.lastEndAt = Date.now();
                if (remaining === 0) pinch.suppressTap = false;
                touchDrag.active = false;
                touchDrag.moved = false;
                touchDrag.cancelledAfterMove = false;
                return;
            }
            if (touchDrag.moved || touchDrag.cancelledAfterMove) {
                e.preventDefault();
                pinch.lastEndAt = Date.now();
                if (remaining === 0) {
                    touchDrag.active = false;
                    touchDrag.moved = false;
                    touchDrag.cancelledAfterMove = false;
                }
                return;
            }
            if (remaining === 0) {
                touchDrag.active = false;
                touchDrag.moved = false;
                touchDrag.cancelledAfterMove = false;
            }
            if (e.changedTouches.length === 0) return;
            e.preventDefault();
            const t = e.changedTouches[0];
            handleTapMove(t.clientX, t.clientY);
        };
        this._onTouchCancel = e => {
            this._cancelLongPress();
            const remaining = e ? (e.targetTouches || e.touches || []).length : 0;
            if (pinch.suppressTap || pinch.active) {
                pinch.active = false;
                pinch.lastEndAt = Date.now();
                if (remaining === 0) pinch.suppressTap = false;
            }
            if (remaining === 0) {
                touchDrag.active = false;
                touchDrag.moved = false;
                touchDrag.cancelledAfterMove = false;
            }
        };
        this._onClick = e => {
            if (Date.now() - pinch.lastEndAt < 400) return;
            if (mouseDrag.suppressClickUntil > 0) {
                const suppressed = Date.now() < mouseDrag.suppressClickUntil;
                mouseDrag.suppressClickUntil = 0;
                if (suppressed) return;
            }
            handleTapMove(e.clientX, e.clientY);
        };
        this.canvas.addEventListener('click', this._onClick);
        this.canvas.addEventListener('mousedown', this._onMouseDown);
        window.addEventListener('mousemove', this._onWindowMouseMove);
        window.addEventListener('mouseup', this._onWindowMouseUp);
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
        this.canvas.removeEventListener('mousedown', this._onMouseDown);
        window.removeEventListener('mousemove', this._onWindowMouseMove);
        window.removeEventListener('mouseup', this._onWindowMouseUp);
        this.canvas.removeEventListener('wheel', this._onWheel);
        this.canvas.removeEventListener('touchstart', this._onTouchStart);
        this.canvas.removeEventListener('touchmove', this._onTouchMove);
        this.canvas.removeEventListener('touchend', this._onTouchEnd);
        this.canvas.removeEventListener('touchcancel', this._onTouchCancel);
        if (this._cancelLongPress) this._cancelLongPress();
        this.canvas.removeEventListener('mousemove', this._onMouseMove);
        this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
    },

    // Spend a turn standing still (lets enemies come to you, ticks cooldowns).
    waitTurn() {
        if (!this.canAct()) return;
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        if (leader) leader.path = [];
        this.logMessage(leader && leader !== this.player ? `${leader.name} holds position.` : 'You hold your ground.', 'log-system');
        this.spellCast = null;
        this.player.freeShot = false;
        this.postTurnSystems();
    },

    // Escape closes the top modal if it allows it, dismisses any party alert, otherwise toggles pause.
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
        if (this.partyAlert && this.dismissPartyAlert) {
            return this.dismissPartyAlert();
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

            const compLeading = !!(this.isCompanionLeading && this.isCompanionLeading());
            if (justPressed(0)) this.useActiveLeaderSkill();       // A / Cross
            if (justPressed(1)) this.usePotion('hp');              // B / Circle
            if (justPressed(2)) this.usePotion('mp');              // X / Square
            if (justPressed(3) && !compLeading) this.useSkill2();  // Y / Triangle
            if (justPressed(5)) this.useActiveLeaderUltimate();    // RB / R1
            if (justPressed(6) && !compLeading) this.useSkill3();  // LT / L2
            if (justPressed(4) && !compLeading && this.player.classType === 'ranger') this.shootNearest(); // LB / L1
        }

        this._gpPrevButtons = gp.buttons.map(b => b.pressed);
    },
};
