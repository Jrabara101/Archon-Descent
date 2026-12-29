// ============================================================================
// --- ARCHON'S DESCENT: ENGINE CORE ---
// The engine owns the canvas, the game loop and all game state. It talks to
// React only through the `ui` bridge (see src/bridge/store.js).
// ============================================================================
import { BLACK_MARKET_MAP } from './merchantData.js';
import { TextureCache, PlayerSpriteCache } from './sprites.js';
import { IconSpriteCache } from './iconArt.js';
import { music, sfx } from './audio.js';
import {
    PLAYER_COLORS, MASTERY_COLORS, MASTERY_KILL_THRESHOLD, RELIC_POOL, BOUNTY_POOL,
    TALENT_DEFS, MUTATOR_POOL, TRIALS_DB
} from './data.js';
import { CLASSIC_ORDER } from './biomes.js';
import { metaMethods } from './meta.js';
import { runMethods } from './run.js';
import { generationMethods } from './generation.js';
import { combatMethods } from './combat.js';
import { companionMethods } from './companions.js';
import { companionKitMethods } from './companionKits.js';
import { companionSkillMethods } from './companionSkills.js';
import { companionWildMethods } from './companionWilds.js';
import { partyControlMethods } from './partyControl.js';
import { COMPANION_DB, isEvolved, loyaltyState, GAUGE_MAX, ULT_UNLOCK_LEVEL } from './companionData.js';
import { skillMethods } from './skills.js';
import { passiveMethods } from './passives.js';
import { motionMethods } from './motion.js';
import { SKILL_DB } from './skillData.js';
import { itemMethods } from './items.js';
import { renderMethods } from './render.js';
import { inputMethods } from './input.js';
import { terrainMethods } from './terrain.js';
import { terrainNewMethods } from './terrainNew.js';
import { guardianMethods } from './guardians/index.js';
import { foeMethods } from './foes/index.js';
import {
    ZOOM_DEFAULT, ZOOM_MAX, computeMinZoom, clampZoom, computeViewTiles,
    computeCameraTarget, computeFloorCenterCamera, clampFreeCamera, panCameraByPixels, zoomAnchoredCamera,
} from './cameraZoom.js';

// Boss bomb death timeline (fraction of deathTimer remaining when it detonates)
const BOSS_DEATH_MS = 1650;
const BOSS_DETONATE_AT = 0.38;

export class DungeonEngine {
    constructor({ canvas, minimap, fxLayer, ui }) {
        this.ui = ui;
        this.canvas = canvas;
        this.ctx = this.canvas.getContext('2d');
        this.ctx.imageSmoothingEnabled = false;
        this.minimapCanvas = minimap;
        this.mmCtx = minimap.getContext('2d');
        this.fxLayer = fxLayer;

        this.tileSize = 32;
        this.mapWidth = 60;
        this.mapHeight = 60;

        this.textures = new TextureCache(this.tileSize);
        this.playerSprites = new PlayerSpriteCache(this.tileSize);
        this.iconSprites = new IconSpriteCache();

        this.level = 1;
        this.player = null;
        this.enemies = [];
        this.chests = [];
        this.itemsOnGround = [];
        this.torches = [];
        this.shrines = [];
        this.destructibles = [];
        this.stairs = null;
        this.isBossArena = false;

        // Tiles: 0 wall, 1 floor, 3 stairs, 4 destructible, 5 spikes, 6 locked door, 7 lava,
        // 8 web, 9 secret wall, 10 class-locked wall, 11 chasm, 12 vault switch, 13/14 ladder
        this.map = [];
        this.fog = [];
        this.tileVariants = [];
        this.telegraphs = [];
        this.captives = [];
        this.trapStates = {}; this.terrainClock = 0; // turns on this floor, for timed tiles
        this.terrainPlates = {}; // arrow plates by tile

        this.particles = [];
        this.ambientMotes = [];
        this.cameraShake = { duration: 0, intensity: 0 };
        this.camX = null; this.camY = null;
        this.cameraFocused = true;
        this.freeCamX = null; this.freeCamY = null;
        this.activeLeaderId = 'hero';
        this.partyMode = 'follow';
        this.partyAlert = null;
        this.partyAlertQueue = [];
        this._preAlertCamera = null;
        this._alertMemory = {};
        this._alertedPois = new Set();
        this.zoom = ZOOM_DEFAULT;
        this.targetZoom = ZOOM_DEFAULT;
        this.maxZoom = ZOOM_MAX;
        this._snapCameraNextFrame = false;
        this._lastHudZoomPct = Math.round(ZOOM_DEFAULT * 100);
        this._lastHudZoomMinPct = 0;
        this.hitStopTimer = 0;
        this.levelUpAnim = null;
        this.transition = null;
        this.lastFrameTime = 0;
        this.inventory = Array(12).fill(null);
        this.equipped = { weapon: null, armor: null, shield: null, accessory: null };
        this.talents = [];
        this.relics = [];
        this.allies = [];
        this.playerTraps = [];
        this.ambushTriggers = [];
        this.hordeTriggers = []; this.hordeState = null; this.hordeBreatherTimer = 0;
        this.activeBounty = null;
        this.secretWalls = [];
        this.classLockedWalls = [];
        this.switchLinks = {}; this.shaftLinks = {}; this.currents = {};
        this.unstableFloor = false; this.unstableTimer = 0;
        this.trialMode = false; this.trialId = null; this.trialSeed = 0;
        this.meta = this.loadMeta();
        this.settings = this.loadSettings();

        this.paused = false;
        this.runStats = null;
        this.lastTimerSecs = -1;
        this.darknessFloor = false;
        this.dailyMode = false; this.dailySeed = 0; this.dailyKey = null;
        this.phoenixUsed = false; this.luckyCounter = 0; this.momentumReady = false;
        this.bossRushMode = false; this.bossRushIndex = 0; this.bossRushOrder = CLASSIC_ORDER.slice(); this.ascensionTier = 0;
        this.routeModifier = null;
        this.floorType = null; this.floorState = {}; this.recentFloors = []; this.pendingFloorType = null; this.floorLog = [];
        this.biomePath = null; // biome per tier on a branching run, or null for the classic order
        this.stagedMutators = []; this.activeMutators = [];
        this.endlessMode = false; this.endlessWave = 0; this.endlessBreatherTimer = 0;
        this.depthLabel = '';

        this.resizeCanvas();
        this._onResize = () => this.resizeCanvas();
        window.addEventListener('resize', this._onResize);

        this.applySettings();
        this.bindInput();
        this.initSkillFXLayer();
        this.loopStarted = true;
        this._raf = requestAnimationFrame(() => this.gameLoop());
    }

    destroy() {
        cancelAnimationFrame(this._raf);
        this._destroyed = true;
        window.removeEventListener('resize', this._onResize);
        this.unbindInput();
        music.stop();
    }

    resizeCanvas() {
        const prevW = this.canvas ? this.canvas.width : 0;
        const prevH = this.canvas ? this.canvas.height : 0;
        const prevZoom = Number.isFinite(this.zoom) ? this.zoom : ZOOM_DEFAULT;
        const prevView = (prevW > 0 && prevH > 0)
            ? computeViewTiles(prevW, prevH, this.tileSize, prevZoom)
            : { viewWidth: this.viewWidth || 0, viewHeight: this.viewHeight || 0 };
        const rect = this.canvas.parentElement ? this.canvas.parentElement.getBoundingClientRect() : null;
        const w = Math.max(1, Math.round(rect && rect.width ? rect.width : window.innerWidth));
        const h = Math.max(1, Math.round(rect && rect.height ? rect.height : window.innerHeight));
        this.canvas.width = w;
        this.canvas.height = h;
        this.ctx.imageSmoothingEnabled = false;
        const minZ = this.getMinZoom();
        this.zoom = clampZoom(this.zoom, minZ, this.maxZoom);
        this.targetZoom = clampZoom(this.targetZoom, minZ, this.maxZoom);
        this._snapCameraNextFrame = true;
        const view = computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, this.zoom);
        this.viewWidth = view.viewWidth;
        this.viewHeight = view.viewHeight;
        if (!this.cameraFocused && this.freeCamX !== null && this.freeCamY !== null) {
            const anchored = zoomAnchoredCamera(
                this.freeCamX, this.freeCamY,
                prevView.viewWidth, prevView.viewHeight,
                view.viewWidth, view.viewHeight,
                this.mapWidth, this.mapHeight
            );
            this.freeCamX = anchored.camX;
            this.freeCamY = anchored.camY;
            this.camX = anchored.camX;
            this.camY = anchored.camY;
        }
        if (!this.lightCanvas) this.lightCanvas = document.createElement('canvas');
        this.lightCanvas.width = this.canvas.width;
        this.lightCanvas.height = this.canvas.height;
        // Re-initializing canvas dimensions resets composite mode to 'source-over'; keep 'destination-out' so explored rooms never flash dark on resize.
        this.lightCanvas.getContext('2d').globalCompositeOperation = 'destination-out';
        this.resizeSkillFXLayer();
        const zoomPct = Math.round(this.targetZoom * 100);
        const minPct = Math.round(minZ * 100);
        if (this.player && (zoomPct !== this._lastHudZoomPct || minPct !== this._lastHudZoomMinPct)) {
            this._lastHudZoomPct = zoomPct;
            this._lastHudZoomMinPct = minPct;
            this.emitHud();
        }
    }

    getMinZoom() {
        const w = this.canvas ? this.canvas.width : window.innerWidth;
        const h = this.canvas ? this.canvas.height : window.innerHeight;
        return computeMinZoom(w, h, this.mapWidth, this.mapHeight, this.tileSize);
    }

    setZoom(value, { immediate = false } = {}) {
        const minZ = this.getMinZoom();
        const clamped = clampZoom(value, minZ, this.maxZoom);
        const prevZoom = Number.isFinite(this.zoom) ? this.zoom : ZOOM_DEFAULT;
        this.targetZoom = clamped;
        if (immediate || (this.calmMotion && this.calmMotion())) {
            const prevView = this.canvas
                ? computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, prevZoom)
                : { viewWidth: this.viewWidth || 0, viewHeight: this.viewHeight || 0 };
            this.zoom = clamped;
            this._snapCameraNextFrame = true;
            if (this.canvas) {
                const view = computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, this.zoom);
                this.viewWidth = view.viewWidth;
                this.viewHeight = view.viewHeight;
                if (!this.cameraFocused && this.freeCamX !== null && this.freeCamY !== null) {
                    const anchored = zoomAnchoredCamera(
                        this.freeCamX, this.freeCamY,
                        prevView.viewWidth, prevView.viewHeight,
                        view.viewWidth, view.viewHeight,
                        this.mapWidth, this.mapHeight
                    );
                    this.freeCamX = anchored.camX;
                    this.freeCamY = anchored.camY;
                    this.camX = anchored.camX;
                    this.camY = anchored.camY;
                }
            }
        }
        const zoomPct = Math.round(this.targetZoom * 100);
        const minPct = Math.round(minZ * 100);
        if (this.player && (zoomPct !== this._lastHudZoomPct || minPct !== this._lastHudZoomMinPct)) {
            this._lastHudZoomPct = zoomPct;
            this._lastHudZoomMinPct = minPct;
            this.emitHud();
        }
        return this.targetZoom;
    }

    focusCamera({ immediate = false, silent = false } = {}) {
        const wasFocused = this.cameraFocused !== false;
        this.cameraFocused = true;
        this.freeCamX = null;
        this.freeCamY = null;
        if (immediate || (this.calmMotion && this.calmMotion())) {
            this._snapCameraNextFrame = true;
        }
        if (!wasFocused && this.player && !silent) this.emitHud();
        return true;
    }

    unfocusCamera({ centerFloor = false, silent = false } = {}) {
        const wasFocused = this.cameraFocused !== false;
        this.cameraFocused = false;
        const zoom = Number.isFinite(this.zoom) && this.zoom > 0 ? this.zoom : ZOOM_DEFAULT;
        const view = this.canvas
            ? computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, zoom)
            : { viewWidth: this.viewWidth || 0, viewHeight: this.viewHeight || 0 };
        this.viewWidth = view.viewWidth;
        this.viewHeight = view.viewHeight;
        let seed;
        if (centerFloor) {
            seed = computeFloorCenterCamera(view.viewWidth, view.viewHeight, this.mapWidth, this.mapHeight);
            this._snapCameraNextFrame = true;
        } else if (Number.isFinite(this.camX) && Number.isFinite(this.camY)) {
            seed = { camX: this.camX, camY: this.camY };
        } else if (this.player) {
            const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
            seed = computeCameraTarget(leader.visualX, leader.visualY, view.viewWidth, view.viewHeight);
        } else {
            seed = computeFloorCenterCamera(view.viewWidth, view.viewHeight, this.mapWidth, this.mapHeight);
        }
        const clamped = clampFreeCamera(seed.camX, seed.camY, view.viewWidth, view.viewHeight, this.mapWidth, this.mapHeight);
        this.freeCamX = clamped.camX;
        this.freeCamY = clamped.camY;
        this.camX = clamped.camX;
        this.camY = clamped.camY;
        if (wasFocused && this.player && !silent) this.emitHud();
        return false;
    }

    toggleCameraFocus(opts = {}) {
        return this.cameraFocused !== false ? this.unfocusCamera(opts) : this.focusCamera(opts);
    }

    panCamera(dxCanvasPx, dyCanvasPx) {
        if (this.cameraFocused !== false || !this.player) return false;
        if (!Number.isFinite(dxCanvasPx) || !Number.isFinite(dyCanvasPx)) return false;
        const zoom = Number.isFinite(this.zoom) && this.zoom > 0 ? this.zoom : ZOOM_DEFAULT;
        const view = this.canvas
            ? computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, zoom)
            : { viewWidth: this.viewWidth || 0, viewHeight: this.viewHeight || 0 };
        this.viewWidth = view.viewWidth;
        this.viewHeight = view.viewHeight;
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        const fallback = computeCameraTarget(leader.visualX, leader.visualY, view.viewWidth, view.viewHeight);
        const baseX = Number.isFinite(this.freeCamX) ? this.freeCamX : (Number.isFinite(this.camX) ? this.camX : fallback.camX);
        const baseY = Number.isFinite(this.freeCamY) ? this.freeCamY : (Number.isFinite(this.camY) ? this.camY : fallback.camY);
        const next = panCameraByPixels(baseX, baseY, dxCanvasPx, dyCanvasPx, {
            tileSize: this.tileSize,
            zoom,
            viewWidth: view.viewWidth,
            viewHeight: view.viewHeight,
            mapWidth: this.mapWidth,
            mapHeight: this.mapHeight,
        });
        this.freeCamX = next.camX;
        this.freeCamY = next.camY;
        this.camX = next.camX;
        this.camY = next.camY;
        return true;
    }

    zoomBy(factor, opts = {}) {
        const base = Number.isFinite(this.targetZoom) ? this.targetZoom : ZOOM_DEFAULT;
        return this.setZoom(base * factor, opts);
    }

    resetZoom(opts = {}) {
        return this.setZoom(ZOOM_DEFAULT, opts);
    }

    toggleFloorZoom(opts = {}) {
        const cur = Number.isFinite(this.targetZoom) ? this.targetZoom : ZOOM_DEFAULT;
        if (Math.abs(cur - ZOOM_DEFAULT) <= 0.05) {
            const z = this.setZoom(this.getMinZoom(), opts);
            this.unfocusCamera({ centerFloor: true });
            return z;
        }
        const z = this.setZoom(ZOOM_DEFAULT, opts);
        this.focusCamera(opts);
        return z;
    }

    gameLoop() {
        if (this._destroyed) return;
        const now = performance.now();
        if (!this.lastFrameTime) this.lastFrameTime = now;
        const dt = Math.min(100, now - this.lastFrameTime);
        this.lastFrameTime = now;
        const next = () => { this._raf = requestAnimationFrame(() => this.gameLoop()); };

        music.update(dt);
        if (this.player) this.pollGamepad(now);

        // Run timer: frozen while paused, in a menu, reading a party incident alert, or after death
        if (this.runStats && this.player && this.player.hp > 0 && !this.paused && !this.gameOverHandled && !this.ui.isBlocking() && !this.partyAlert) {
            this.runStats.activeMs += dt;
            const secs = Math.floor(this.runStats.activeMs / 1000);
            if (secs !== this.lastTimerSecs) {
                this.lastTimerSecs = secs;
                this.emitHud();
            }
        }

        if (this.paused || !this.player) {
            this.render(0);
            next();
            return;
        }

        if (this.hitStopTimer > 0) {
            this.hitStopTimer -= dt;
            this.render(0);
            next();
            return;
        }

        const step60 = dt / (1000 / 60);

        const activeLeader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        if (activeLeader && activeLeader.path && activeLeader.path.length > 0 && !this.transition && !this.ui.isBlocking() && !this.partyAlert) {
            if (!this.lastPathStepTime) this.lastPathStepTime = 0;
            const t = Date.now();
            if (t - this.lastPathStepTime > 130) {
                const nextStep = activeLeader.path.shift();
                if (Math.max(Math.abs(nextStep.x - activeLeader.x), Math.abs(nextStep.y - activeLeader.y)) !== 1) {
                    activeLeader.path = []; // the route no longer starts next to us; never jump
                } else {
                    const collidesEnemy = this.enemies.some(e => e.x === nextStep.x && e.y === nextStep.y && !e.dying);
                    if (collidesEnemy) activeLeader.path = [];
                    if (activeLeader === this.player) this.processAction(nextStep.x, nextStep.y);
                    else if (this.processCompanionAction) this.processCompanionAction(activeLeader, nextStep.x, nextStep.y);
                    // A step that didn't land on its tile (locked door, chest, shrine, attack) ends the walk
                    // unless it slid over ice to where the route expected (planWalk routes already count slides)
                    const [after] = activeLeader.path;
                    const slid = activeLeader.pathSlides && after && Math.max(Math.abs(after.x - activeLeader.x), Math.abs(after.y - activeLeader.y)) === 1;
                    if ((activeLeader.x !== nextStep.x || activeLeader.y !== nextStep.y) && !slid) activeLeader.path = [];
                }
                this.lastPathStepTime = t;
            }
        }

        const pLerp = 1 - Math.pow(1 - 0.22, step60);
        const eLerp = 1 - Math.pow(1 - 0.18, step60);
        this.player.visualX += (this.player.x - this.player.visualX) * pLerp;
        this.player.visualY += (this.player.y - this.player.visualY) * pLerp;
        this.updateEntityAnim(this.player, dt);

        const burnChance = 1 - Math.pow(1 - 0.12, step60);
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (e.dying) {
                if (e.isBoss) {
                    // Boss "bomb" death: ~1s lit fuse, detonation, then ~0.6s of aftermath.
                    // The corpse stays in the list until the end, so the arena stairs only
                    // unseal once the smoke clears.
                    if (!e.fuseLit) { e.fuseLit = true; this.lightBossFuse(e); }
                    e.deathTimer -= dt / BOSS_DEATH_MS;
                    if (!e.detonated) this.tickBossFuse(e, 1 - (e.deathTimer - BOSS_DETONATE_AT) / (1 - BOSS_DETONATE_AT));
                    if (!e.detonated && e.deathTimer <= BOSS_DETONATE_AT) { e.detonated = true; this.detonateBoss(e); }
                } else {
                    // Champions die slower so the swell reads as a big moment
                    e.deathTimer -= dt / (e.isChampion ? 650 : 380);
                    if (!e.popped && e.deathTimer <= 0.65) { e.popped = true; this.popEnemy(e); }
                }
                if (e.deathTimer <= 0) {
                    this.enemies.splice(i, 1);
                    if (e.isBoss && this.levelUpDeferred && this.player.hp > 0) { this.levelUpDeferred = false; this.checkLevelUp(); }
                    continue;
                }
            } else {
                e.visualX += (e.x - e.visualX) * eLerp; e.visualY += (e.y - e.visualY) * eLerp;
                this.updateEntityAnim(e, dt);
                if (this.hasStatus(e, 'burn') && Math.random() < burnChance) {
                    this.particles.push({ x: e.visualX * this.tileSize + 16 + (Math.random() - 0.5) * 8, y: e.visualY * this.tileSize + 10, vx: (Math.random() - 0.5) * 0.4, vy: -0.6 - Math.random() * 0.4, life: 0.8, decay: 0.05, color: '#f97316', size: 2, type: 'dust' });
                }
            }
        }

        this.allies.forEach(a => {
            a.visualX += (a.x - a.visualX) * eLerp; a.visualY += (a.y - a.visualY) * eLerp;
            this.updateEntityAnim(a, dt);
        });

        // Endless Mode: once a wave's dying enemies finish animating, breathe, then spawn the next
        if (this.endlessMode && this.player.hp > 0 && this.enemies.length === 0 && this.endlessBreatherTimer <= 0 && !this.transition) {
            this.startEndlessBreather();
        }
        if (this.endlessBreatherTimer > 0 && this.player.hp > 0) {
            this.endlessBreatherTimer -= dt;
            if (this.endlessBreatherTimer <= 0) {
                this.endlessBreatherTimer = 0;
                this.spawnNextEndlessWave();
            }
        }

        // Horde Room: once a wave's tagged enemies are gone, start the next wave or pay out
        if (this.hordeState && this.hordeState.active && this.player.hp > 0 && !this.enemies.some(e => e.hordeTag) && this.hordeBreatherTimer <= 0 && !this.transition) {
            if (this.hordeState.wave >= this.hordeState.maxWaves) this.finishHorde();
            else this.hordeBreatherTimer = 1200;
        }
        if (this.hordeBreatherTimer > 0 && this.player.hp > 0) {
            this.hordeBreatherTimer -= dt;
            if (this.hordeBreatherTimer <= 0) {
                this.hordeBreatherTimer = 0;
                this.spawnHordeWave();
            }
        }

        const sparkleChance = 1 - Math.pow(1 - 0.025, step60);
        this.itemsOnGround.forEach(it => {
            if (it.popVz !== undefined && (it.popZ > 0 || it.popVz !== 0)) {
                it.popVz -= 0.35 * step60; it.popZ += it.popVz * step60;
                if (it.popZ <= 0) { it.popZ = 0; it.popVz = 0; }
            }
            if (!it.isGold && (it.rarity === 'epic' || it.rarity === 'legendary') && Math.random() < sparkleChance) {
                this.particles.push({ x: (it.x + 0.5) * this.tileSize + (Math.random() - 0.5) * 10, y: (it.y + 0.5) * this.tileSize - (it.popZ || 0), vx: 0, vy: -0.3, life: 1, decay: 0.05, color: it.rarity === 'legendary' ? '#facc15' : '#c084fc', size: 2, type: 'sparkle' });
            }
        });

        this.ambientMotes.forEach(m => {
            m.x += m.vx * step60; m.y += m.vy * step60;
            const mw = this.mapWidth * this.tileSize, mh = this.mapHeight * this.tileSize;
            if (m.x < 0) m.x = mw; if (m.x > mw) m.x = 0;
            if (m.y < 0) m.y = mh; if (m.y > mh) m.y = 0;
        });

        if (this.transition) {
            const t = this.transition;
            t.progress += 0.06 * step60;
            if (t.phase === 'out' && t.progress >= 1) {
                t.progress = 1;
                if (t.onMidpoint) { const cb = t.onMidpoint; t.onMidpoint = null; cb(); }
                t.phase = 'in'; t.progress = 0;
            } else if (t.phase === 'in' && t.progress >= 1) {
                this.transition = null;
            }
        }

        if (this.levelUpAnim) {
            const a = this.levelUpAnim;
            a.timer += dt;
            if (a.phase === 'zoom' && a.timer > 500) { a.phase = 'shatter'; a.timer = 0; this.spawnLevelUpShatter(); }
            else if (a.phase === 'shatter' && a.timer > 500) { this.levelUpAnim = null; }
        }

        // Player death: white flash -> dissolve into rising pixels -> death screen
        const pd = this.playerDeathAnim;
        if (pd && !pd.done) {
            pd.timer += dt;
            if (!pd.dissolved && pd.timer > 220) { pd.dissolved = true; this.spawnPlayerDissolve(); }
            if (pd.timer > 1900) { pd.done = true; this.ui.openModal('death', pd.payload); }
        }

        this.updateParticles(dt);
        this.render(dt);
        next();
    }

    // --- Boss bomb death ------------------------------------------------------
    lightBossFuse(e) {
        sfx.playFuse(BOSS_DEATH_MS * (1 - BOSS_DETONATE_AT) / 1000);
        this.logMessage(`${e.name} begins to rupture!`, 'log-combat-enemy');
    }

    // f: 0 -> 1 across the fuse. Sparks spit off faster and the rumble builds.
    tickBossFuse(e, f) {
        const ts = this.tileSize;
        const cx = (e.visualX + 0.5) * ts, cy = (e.visualY + 0.5) * ts;
        if (Math.random() < 0.25 + f * 0.6) {
            const a = Math.random() * Math.PI * 2, spd = 1.5 + Math.random() * 2.5 * (0.5 + f);
            this.particles.push({ x: cx + Math.cos(a) * 10, y: cy + Math.sin(a) * 10, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
                z: 8, vz: 1 + Math.random() * 2, gravity: 0.25, bounce: 0.4, friction: 0.93, collide: true, restitution: 0.5,
                life: 0.7, decay: 0.05, color: Math.random() < 0.5 ? '#fde047' : '#fb923c', size: Math.random() * 2 + 1, type: 'dust' });
        }
        if (Math.random() < 0.15) this.triggerCameraShake(2 + f * 6, 80);
    }

    // Detonation: fireball, double shockwave, wall-bouncing debris, embers, smoke, scorch,
    // a screen flash, and a radial impulse that shoves nearby particles and the player.
    detonateBoss(e) {
        this.spawnBossExplosion(e);
        sfx.playExplosion();
        this.hitStop(110);
        this.triggerCameraShake(26, 550);
        const d = Math.hypot(this.player.x - e.x, this.player.y - e.y);
        if (d <= 4 && this.player.hp > 0) {
            this.triggerKnockback(this.player, e.x, e.y);
            this.player.knockX *= 2.2; this.player.knockY *= 2.2;
        }
    }

    // Enemy death pop: debris burst, splash/pop sound by body type, and a kick of shake
    popEnemy(e) {
        const big = !!(e.isBoss || e.isChampion);
        const visible = this.fog[e.y] && this.fog[e.y][e.x] === 2;
        if (visible) this.spawnEnemyDeathFx(e);
        if (this.deathStyleFor(e) === 'splash') sfx.playSplash(big); else sfx.playPop(big);
        this.triggerCameraShake(big ? 14 : 6, big ? 300 : 150);
    }

    // --- UI bridge -----------------------------------------------------------

    logMessage(text, className = '') { this.ui.log(text, className); }
    showLoreToast(text) { this.ui.toast(text); }
    isMenuOverlayOpen() { return this.ui.isBlocking(); }
    pulseSkillIcon(slotId) { this.ui.pulse(slotId); }

    // Every legacy "refresh the DOM" call now just publishes one HUD snapshot.
    updateStatsUI() { this.emitHud(); }
    updateInventoryUI() { this.emitHud(); }

    getPlayerRenderColor() {
        if (!this.player) return '#38bdf8';
        const cls = this.player.classType;
        const kills = (this.meta.classKills && this.meta.classKills[cls]) || 0;
        if (kills >= MASTERY_KILL_THRESHOLD && MASTERY_COLORS[cls]) return MASTERY_COLORS[cls];
        return PLAYER_COLORS[cls] || '#38bdf8';
    }

    getCritChance() {
        let crit = 5 + this.player.lvl;
        if (this.talents.includes('piercing_focus')) crit += 10;
        // Steady Aim (Ranger passive): +20% crit when you didn't walk last turn
        if (this.hasPassive && this.hasPassive('steady_aim') && this.stoodStill()) crit += this.passiveValue('steady_aim', 20);
        // Eagle Eye Tier III+: a range bonus can't grow by 20%, so the tier sharpens the eye instead
        if (this.passiveTier && this.passiveTier('eagle_eye') >= 3) crit += 10;
        for (const it of [this.equipped && this.equipped.weapon, this.equipped && this.equipped.shield]) {
            if (it && it.uniqueEffect === 'crit_bonus') crit += 10;
        }
        if (this.player.luckTurns > 0) crit += 15; // Elixir of Luck
        if (this.hasCursedItem && this.hasCursedItem('shattered_crown')) return Math.min(85, crit + 25); // Crown of Glass
        return Math.min(60, crit);
    }

    emitHud() {
        const p = this.player;
        if (!p) { this.ui.hud(null); return; }
        const rank = p.lvl >= 10 ? 'Archon' : p.lvl >= 7 ? 'Champion' : p.lvl >= 4 ? 'Veteran' : 'Initiate';
        let bounty = null;
        if (this.activeBounty) {
            const def = BOUNTY_POOL.find(b => b.id === this.activeBounty.id);
            if (def) {
                const b = this.activeBounty;
                const progress = b.id === 'slayer' ? `${Math.min(b.kills, 3)}/3` : b.id === 'speed' ? `${b.turns}/40` : '';
                bounty = { name: def.name, desc: def.desc, progress, failed: !!b.failed };
            }
        }
        const minZ = this.getMinZoom();
        const zoomPct = Math.round((this.targetZoom || ZOOM_DEFAULT) * 100);
        const zoomMinPct = Math.round(minZ * 100);
        const zoomMaxPct = Math.round((this.maxZoom || ZOOM_MAX) * 100);
        this._lastHudZoomPct = zoomPct;
        this._lastHudZoomMinPct = zoomMinPct;
        this.ui.hud({
            classType: p.classType,
            color: this.getPlayerRenderColor(),
            lvl: p.lvl, rank,
            hp: Math.max(0, Math.round(p.hp)), maxHp: p.maxHp,
            mp: Math.max(0, Math.round(p.mp)), maxMp: p.maxMp,
            xp: p.xp, xpNeeded: p.xpNeeded,
            atk: this.getPlayerAttack(), def: this.getPlayerDefense(),
            crit: this.getCritChance(),
            gold: p.gold, keys: p.keys || 0, haste: p.hasteTurns || 0,
            battleCry: p.battleCryTurns || 0,
            potions: { ...p.potions },
            consumables: { bomb: 0, teleport_scroll: 0, revive_token: 0, ...(p.consumables || {}) },
            luck: p.luckTurns || 0,
            cursedItems: (this.cursedItems || []).map(id => BLACK_MARKET_MAP[id]).filter(Boolean).map(b => ({ id: b.id, name: b.name, icon: b.icon, upside: b.upside, curse: b.curse })),
            noHealing: this.hasCursedItem ? !this.canPlayerHeal() : false,
            // One entry per slot: what is in it, its cooldown, and when it unlocks (spec 5.6)
            cooldowns: {
                'ability-1': this.slotHud(0, p.skillCooldown, p.maxSkillCooldown),
                'ability-2': this.slotHud(1, p.skillCooldown2, p.maxSkillCooldown2),
                'ability-3': this.slotHud(2, p.skillCooldown3 || 0, p.maxSkillCooldown3 || 1),
                'ability-ult': this.slotHud('ult', p.ultimateCooldown, p.maxUltimateCooldown),
            },
            passive: this.loadout && this.loadout.passive && SKILL_DB[this.loadout.passive]
                ? { id: this.loadout.passive, name: SKILL_DB[this.loadout.passive].name, desc: SKILL_DB[this.loadout.passive].desc, tier: this.skillTier(this.loadout.passive) }
                : null,
            statuses: [
                ...(p.statuses || []).map(s => ({ type: s.type, turns: s.turns })),
                ...(p.immuneTurns > 0 ? [{ type: 'immune', turns: p.immuneTurns }] : []),
                ...(p.titanWall > 0 ? [{ type: 'titan_wall', text: `(${p.titanWall})` }] : []),
                ...(p.boneShield > 0 ? [{ type: 'bone_armor', text: `${p.boneShield} HP` }] : []),
                ...(p.bubble ? [{ type: 'bubble', text: `${p.bubble.hp} HP` }] : []),
                ...[['blessTurns', 'blessed'], ['tailwindTurns', 'tailwind'], ['refractTurns', 'refraction']].filter(([k]) => p[k] > 0).map(([k, type]) => ({ type, turns: p[k] })),
            ],
            talents: this.talents.map(id => TALENT_DEFS[id] || { id, name: id, icon: '⚡', desc: '' }),
            relics: this.relics.map(id => RELIC_POOL.find(r => r.id === id)).filter(Boolean),
            allies: this.allies.map(a => a.type === 'companion'
                ? (() => {
                    const evo = a.wyrmTurns > 0 || isEvolved(this.companionState(a.cid).tier || 1);
                    const icon = evo && COMPANION_DB[a.cid] && COMPANION_DB[a.cid].evolvedIcon ? COMPANION_DB[a.cid].evolvedIcon : a.icon;
                    return { type: 'companion', cid: a.cid, name: a.name, icon, color: a.color, level: a.level, hp: a.hp, maxHp: a.maxHp, gauge: a.gauge, down: !!a.down, loyalty: loyaltyState(a.affection), ultReady: !a.down && a.level >= ULT_UNLOCK_LEVEL && a.gauge >= GAUGE_MAX, ultLocked: a.level < ULT_UNLOCK_LEVEL };
                })()
                : { name: a.name, icon: a.icon, turnsLeft: a.turnsLeft }),
            inventory: this.inventory.map(it => it ? { ...it } : null),
            equipped: { ...this.equipped },
            depthLabel: this.depthLabel,
            bounty,
            floorChip: (() => { const f = this.currentFloor && this.currentFloor(); return f && f.hud ? { name: f.name, text: f.hud(this), rule: f.rule, pulse: !!(f.hudPulse && f.hudPulse(this)) } : null; })(),
            timeMs: this.runStats ? this.runStats.activeMs : 0,
            mutators: (this.activeMutators || []).map(id => MUTATOR_POOL.find(m => m.id === id)).filter(Boolean),
            trial: this.trialMode ? (TRIALS_DB.find(t => t.id === this.trialId) || null) : null,
            mode: this.trialMode ? 'trial' : this.endlessMode ? 'endless' : this.bossRushMode ? 'bossrush' : this.dailyMode ? 'daily' : 'normal',
            zoom: zoomPct,
            zoomMin: zoomMinPct,
            zoomMax: zoomMaxPct,
            zoomIsFit: Math.abs((this.targetZoom || ZOOM_DEFAULT) - minZ) <= 0.02,
            cameraFocused: this.cameraFocused !== false,
            activeLeaderId: this.getActiveLeader ? (this.getActiveLeader() === this.player ? 'hero' : this.getActiveLeader().cid) : 'hero',
            partyMode: this.partyMode === 'search' ? 'search' : 'follow',
            partyAlert: this.partyAlert ? { ...this.partyAlert } : null,
            leaderKit: this.buildLeaderKitHud ? this.buildLeaderKitHud() : null,
        });
    }
}

Object.assign(
    DungeonEngine.prototype,
    metaMethods, runMethods, generationMethods, combatMethods, companionMethods, companionKitMethods, companionSkillMethods, companionWildMethods, partyControlMethods,
    skillMethods, passiveMethods, motionMethods, itemMethods, renderMethods, inputMethods, terrainMethods, terrainNewMethods, guardianMethods, foeMethods
);
