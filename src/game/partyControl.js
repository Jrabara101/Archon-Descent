// ============================================================================
// --- PARTY ROLE SWAPPING, FOLLOW/SEARCH AI & SMART INCIDENT ALERTS ---
// Mixed onto DungeonEngine.prototype in core.js.
// ============================================================================
import { sfx } from './audio.js';
import { AStar } from './astar.js';
import { TILE } from './terrain.js';
import { COMPANION_DB, ENERGY_MAX, GAUGE_MAX, SKILL_UNLOCK_LEVEL, SKILL2_UNLOCK_LEVEL, ULT_UNLOCK_LEVEL, isEvolved, loyaltyState } from './companionData.js';
import { SLOT_COOLDOWN, SLOT_LEVEL } from './companionSkills.js';
import { computeCameraTarget, clampFreeCamera, computeViewTiles, ZOOM_DEFAULT } from './cameraZoom.js';
import {
    PARTY_MODES,
    FOLLOW_WARP_DIST,
    nextLeaderId,
    alertPriority,
    createAlertMemory,
    shouldQueueIncident,
    tickAlertMemory,
    dedupeAndSortAlerts,
    filterQueueOnDismiss,
    pickRoamTarget,
    isRoamerPassableTile,
} from './partyLogic.js';

const ADJ8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const chebDist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const capClass = cls => cls ? cls[0].toUpperCase() + cls.slice(1) : 'Hero';

export const partyControlMethods = {
    getActiveLeader() {
        if (!this.player) return null;
        if (!this.activeLeaderId || this.activeLeaderId === 'hero') return this.player;
        const comp = (this.companions ? this.companions() : []).find(c => c.cid === this.activeLeaderId && !c.down);
        if (!comp) {
            this.activeLeaderId = 'hero';
            return this.player;
        }
        return comp;
    },

    isCompanionLeading() {
        const leader = this.getActiveLeader();
        return !!(leader && leader !== this.player && leader.type === 'companion');
    },

    getStandingParty() {
        const out = [];
        if (this.player && this.player.hp > 0) out.push(this.player);
        for (const c of (this.companions ? this.companions() : [])) {
            if (!c.down) out.push(c);
        }
        return out;
    },

    buildLeaderKitHud() {
        if (!this.isCompanionLeading()) return null;
        const c = this.getActiveLeader();
        const def = COMPANION_DB[c.cid];
        if (!def) return null;
        const evo = c.wyrmTurns > 0 || (this.companionState && isEvolved(this.companionState(c.cid).tier || 1));
        const icon = evo && def.evolvedIcon ? def.evolvedIcon : c.icon;
        const view = (slot) => {
            const s = this.companionSlotSkill(c, slot);
            return s && { id: s.id, name: s.name, desc: s.desc, cooldown: s.cooldown, energy: s.energy };
        };
        return {
            cid: c.cid,
            name: c.name,
            icon,
            color: c.color,
            level: c.level,
            hp: Math.max(0, Math.round(c.hp)),
            maxHp: c.maxHp,
            passive: { id: def.passive.id, name: def.passive.name, desc: def.passive.desc },
            skill: view(0) || { id: def.skill.id, name: def.skill.name, desc: def.skill.desc, cooldown: def.skill.cooldown, energy: def.skill.energy },
            skillCd: c.skillCd || 0,
            skill2: view(1),
            skill2Cd: c.skill2Cd || 0,
            skill2Locked: c.level < SKILL2_UNLOCK_LEVEL,
            skill2UnlockLevel: SKILL2_UNLOCK_LEVEL,
            energy: this.companionEnergy(c),
            maxEnergy: ENERGY_MAX,
            skillLocked: c.level < SKILL_UNLOCK_LEVEL,
            skillUnlockLevel: SKILL_UNLOCK_LEVEL,
            ultimate: { id: def.ultimate.id, name: def.ultimate.name, desc: def.ultimate.desc },
            gauge: Math.max(0, Math.min(GAUGE_MAX, c.gauge || 0)),
            ultReady: !c.down && c.level >= ULT_UNLOCK_LEVEL && (c.gauge || 0) >= GAUGE_MAX,
            ultLocked: c.level < ULT_UNLOCK_LEVEL,
            ultUnlockLevel: ULT_UNLOCK_LEVEL,
        };
    },

    clearAllPartyPaths() {
        if (this.player) this.player.path = [];
        for (const c of (this.companions ? this.companions() : [])) {
            c.path = [];
        }
    },

    setLeader(memberId, { immediate = false, silent = false } = {}) {
        if (!this.player || this.player.hp <= 0 || this.gameOverHandled || this.transition) return false;
        if (this.ui && this.ui.isBlocking && this.ui.isBlocking()) return false;
        const targetId = memberId || 'hero';
        if (targetId !== 'hero') {
            const comp = (this.companions ? this.companions() : []).find(c => c.cid === targetId && !c.down);
            if (!comp) return false;
        }
        const changed = this.activeLeaderId !== targetId;
        this.activeLeaderId = targetId;
        this.clearAllPartyPaths();
        if (this.partyAlert) {
            this.partyAlert = null;
            this._preAlertCamera = null;
            this.partyAlertQueue = (this.partyAlertQueue || []).filter(a => a.memberId !== targetId);
        }
        if (this.focusCamera) this.focusCamera({ immediate, silent: true });
        if (this.updateFOV) this.updateFOV();
        if (this.drawMinimap) this.drawMinimap();
        if (changed && !silent) sfx.playStep();
        if (!silent && this.emitHud) this.emitHud();
        return true;
    },

    cycleLeader() {
        if (!this.player || this.player.hp <= 0) return this.activeLeaderId || 'hero';
        const standing = (this.companions ? this.companions() : []).filter(c => !c.down).map(c => c.cid);
        if (standing.length === 0) return 'hero';
        const nextId = nextLeaderId(this.activeLeaderId || 'hero', standing);
        this.setLeader(nextId);
        return this.activeLeaderId;
    },

    setPartyMode(mode, { silent = false } = {}) {
        if (!this.player) return PARTY_MODES.FOLLOW;
        const standingComps = (this.companions ? this.companions() : []).filter(c => !c.down);
        const normalized = mode === PARTY_MODES.SEARCH && standingComps.length > 0
            ? PARTY_MODES.SEARCH
            : PARTY_MODES.FOLLOW;
        this.partyMode = normalized;
        if (normalized === PARTY_MODES.FOLLOW) {
            this.partyAlert = null;
            this.partyAlertQueue = [];
            this._preAlertCamera = null;
            if (this.player) this.player.roamTarget = null;
            for (const c of standingComps) c.roamTarget = null;
        }
        if (this.updateFOV) this.updateFOV();
        if (this.drawMinimap) this.drawMinimap();
        if (!silent && this.emitHud) this.emitHud();
        return this.partyMode;
    },

    togglePartyMode() {
        const standingComps = (this.companions ? this.companions() : []).filter(c => !c.down);
        if (standingComps.length === 0) return PARTY_MODES.FOLLOW;
        const next = this.partyMode === PARTY_MODES.SEARCH ? PARTY_MODES.FOLLOW : PARTY_MODES.SEARCH;
        return this.setPartyMode(next);
    },

    resetPartyControlState({ keepLeader = false, silent = false } = {}) {
        if (!keepLeader) {
            this.activeLeaderId = 'hero';
        } else {
            this.getActiveLeader(); // normalizes to 'hero' if companion is missing or down
        }
        this.partyMode = PARTY_MODES.FOLLOW;
        this.partyAlert = null;
        this.partyAlertQueue = [];
        this._preAlertCamera = null;
        this._alertMemory = {};
        this._alertedPois = new Set();
        this.clearAllPartyPaths();
        if (this.player) this.player.roamTarget = null;
        for (const c of (this.companions ? this.companions() : [])) c.roamTarget = null;
        if (!silent && this.player && this.emitHud) this.emitHud();
    },

    // Direct 1-tile player-controlled turn when a Companion is the active Leader.
    processCompanionAction(c, targetX, targetY) {
        if (!c || c.down || !this.player || this.player.hp <= 0) return false;
        this.spellCast = null;
        if (targetX < 0 || targetX >= this.mapWidth || targetY < 0 || targetY >= this.mapHeight) return false;
        if (Math.max(Math.abs(targetX - c.x), Math.abs(targetY - c.y)) > 1) return false;

        const stepDx = targetX - c.x, stepDy = targetY - c.y;
        const tile = this.map[targetY][targetX];
        if (tile === 0) return false;
        if (tile === 11 && !this.chasmFalling) {
            this.dropPartyToNextFloor(`The floor gives way beneath ${c.name}!`, { fallDamage: false });
            return true;
        }
        if (tile === 4) {
            this.breakDestructibleAt(targetX, targetY, c);
            this.postTurnSystems();
            return true;
        }
        if (tile === 6) {
            if (!this.unlockDoorAt(targetX, targetY)) return false;
            this.postTurnSystems();
            return true;
        }
        if (tile === 9) {
            this.openSecretWallAt(targetX, targetY);
            this.postTurnSystems();
            return true;
        }
        if (tile === 10) {
            this.logMessage('Only your Hero can break through this class seal — switch to Hero (V).', 'log-system');
            return false;
        }

        const enemy = this.enemies.find(e => e.x === targetX && e.y === targetY && !e.dying && e.hp > 0);
        if (enemy && enemy.under) {
            this.logMessage(`${enemy.name} is under water here. Go around.`, 'log-system');
            return false;
        }
        if (enemy) {
            this.companionBasicAttack(c, enemy);
            this.lastPlayerTarget = enemy;
            this.postTurnSystems();
            return true;
        }

        const shrineIndex = this.shrines.findIndex(s => s.x === targetX && s.y === targetY);
        if (shrineIndex !== -1) {
            this.interactShrineAt(shrineIndex, targetX, targetY, c);
            return false;
        }

        const chestIndex = this.chests.findIndex(ch => ch.x === targetX && ch.y === targetY && !ch.opened);
        if (chestIndex !== -1) {
            this.showTutorialTip('chest', 'Chests drop gear or gold. A rare few bite back — mimics look identical until opened.');
            this.openChest(chestIndex);
            this.postTurnSystems();
            return true;
        }

        const captiveIndex = this.captives.findIndex(cp => cp.x === targetX && cp.y === targetY && !cp.rescued);
        if (captiveIndex !== -1) {
            this.rescueCaptiveAt(captiveIndex, targetX, targetY);
            this.postTurnSystems();
            return true;
        }

        if (stepDx !== 0 && stepDy !== 0) {
            const solid = (x, y) => this.blocksLine(x, y) ||
                this.chests.some(ch => !ch.opened && ch.x === x && ch.y === y) ||
                this.shrines.some(s => s.x === x && s.y === y);
            if (solid(targetX, c.y) && solid(c.x, targetY)) return false;
        }

        if (this.pickupAllAt) this.pickupAllAt(targetX, targetY);

        if (this.stairs && targetX === this.stairs.x && targetY === this.stairs.y) {
            return this.descendStairsAt(targetX, targetY);
        }

        if (this.hasStatus && this.hasStatus(c, 'chill') && Math.random() < 0.4) {
            this.logMessage(`${c.name} is chilled and struggles to move!`, 'log-system');
            this.postTurnSystems();
            return true;
        }

        const prevX = c.x, prevY = c.y;
        const swapHero = this.player.x === targetX && this.player.y === targetY;
        const swapAlly = !swapHero && this.allies.find(a => a !== c && a.x === targetX && a.y === targetY);
        this.spawnFootstepDust(prevX, prevY);
        c.x = targetX;
        c.y = targetY;
        if (swapHero) {
            this.player.x = prevX;
            this.player.y = prevY;
            this.logMessage(`${c.name} swaps places with you.`, 'log-system');
            this.enterTile(this.player, { from: { x: targetX, y: targetY } });
        } else if (swapAlly) {
            swapAlly.x = prevX;
            swapAlly.y = prevY;
            this.logMessage(`${c.name} swaps places with ${swapAlly.name}.`, 'log-system');
            this.enterTile(swapAlly, { from: { x: targetX, y: targetY } });
        }
        sfx.playStep();

        const steppedTile = this.map[targetY][targetX];
        if (steppedTile !== 12 && steppedTile !== 13 && steppedTile !== 14) {
            this.enterTile(c, { from: { x: prevX, y: prevY } }); // hazards, and floor rules (pads, cracks, puffcaps) on any tile
            if (this.chasmFalling) return true; // already falling: foes get no turn
        } else if (steppedTile === 12) {
            const link = this.switchLinks && this.switchLinks[`${targetX},${targetY}`];
            if (link && this.map[link.y] && this.map[link.y][link.x] === 6) {
                this.map[link.y][link.x] = 1;
                sfx.playLoot();
                this.triggerCameraShake(5, 150);
                this.logMessage('A switch clicks — the opposite vault unseals!', 'log-loot');
            }
        } else if (steppedTile === 13 || steppedTile === 14) {
            const link = this.shaftLinks && this.shaftLinks[`${targetX},${targetY}`];
            if (link) {
                c.x = link.x; c.y = link.y;
                c.visualX = link.x; c.visualY = link.y;
                sfx.playStep();
                this.logMessage(steppedTile === 13 ? `${c.name} climbs down into the dark below.` : `${c.name} climbs back up to the main floor.`, 'log-system');
                this.camX = null; this.camY = null;
                if (this.focusCamera) this.focusCamera({ immediate: true });
                this.updateFOV();
            }
        }

        const landed = t => !t.spawned && ((t.x === targetX && t.y === targetY) || (steppedTile === TILE.ICE && t.x === c.x && t.y === c.y));
        const ambush = (this.ambushTriggers || []).find(landed);
        if (ambush && this.spawnAmbush) this.spawnAmbush(ambush);
        const horde = (this.hordeTriggers || []).find(landed);
        if (horde && this.startHorde) this.startHorde(horde);

        const isDiagStep = stepDx !== 0 && stepDy !== 0;
        if (isDiagStep) c.diagDebt = (c.diagDebt || 0) + 4;
        const waded = this.floorWadeAt ? this.floorWadeAt(c, targetX, targetY) : false;

        this.postTurnSystems();
        if (waded && !c.down && this.player && this.player.hp > 0 && !this.gameOverHandled && !this.transition) this.runCatchUpTurn();

        if (isDiagStep && !c.down && this.player && this.player.hp > 0 && !this.gameOverHandled && !this.transition && c.diagDebt >= 10) {
            c.diagDebt -= 10;
            this.processEnemyAI(false);
            this.updateFOV();
            this.updateStatsUI();
            this.drawMinimap();
            if (this.player.hp <= 0) this.handleGameOver();
            this.saveAutosave();
        }
        return true;
    },

    tickActiveCompanionLeader(c) {
        if (!c || c.down) return;
        this.tickCompanionSkills(c);
        if (this.tickCompanionKit) this.tickCompanionKit(c);
        if (c.wyrmTurns > 0 && --c.wyrmTurns === 0) c.icon = COMPANION_DB[c.cid].icon;
        this.processStatuses(c);
        if (c.hp <= 0) { this.knockDownCompanion(c, 'its wounds'); return; }
        const regen = (this.companionEffects ? this.companionEffects(c, null, 'regen') : [])
            .filter(e => !e.nearPlayer || Math.max(Math.abs(c.x - this.player.x), Math.abs(c.y - this.player.y)) <= 1)
            .reduce((s, e) => s + e.hp, 0);
        if (regen > 0 && c.hp < c.maxHp) {
            const heal = Math.min(regen, c.maxHp - c.hp);
            c.hp += heal;
            this.spawnDamageNumber(c.x, c.y, `+${heal}`, '#34d399');
        }
    },

    // Slot 0 (key 1) or 1 (key 4). The hero's slots map to the hero's own first two skills.
    useActiveLeaderSkill(slot = 0) {
        if (!this.player || this.player.hp <= 0 || this.paused || this.transition || this.gameOverHandled || this.partyAlert) return false;
        if (this.ui && this.ui.isBlocking && this.ui.isBlocking()) return false;
        if (!this.isCompanionLeading()) {
            if (slot === 1) this.useSkill2(); else this.useSkill();
            return true;
        }
        const c = this.getActiveLeader();
        const def = COMPANION_DB[c.cid];
        if (!def || !def.skill) return false;
        const sk = this.companionSlotSkill(c, slot), cd = c[SLOT_COOLDOWN[slot]] || 0;
        if (c.level < SLOT_LEVEL[slot]) {
            this.logMessage(slot === 0 ? `${c.name}'s ${(sk || def.skill).name} unlocks at Level ${SLOT_LEVEL[slot]}.` : `${c.name}'s second skill slot opens at Level ${SLOT_LEVEL[slot]}.`, 'log-system');
            return false;
        }
        if (!sk) {
            this.logMessage(`${c.name} brought no second skill. Choose one in the Menagerie before a run.`, 'log-system');
            return false;
        }
        if (cd > 0) {
            this.logMessage(`${sk.name} is ready in ${cd} turn${cd === 1 ? '' : 's'}.`, 'log-system');
            return false;
        }
        if (this.companionEnergy(c) < sk.energy) {
            this.logMessage(`${sk.name} needs ${sk.energy} Energy. ${c.name} has ${this.companionEnergy(c)}.`, 'log-system');
            return false;
        }
        const used = this.useCompanionSkill(c, { slot, manual: true });
        if (!used) {
            this.logMessage(`No valid target for ${sk.name}.`, 'log-system');
            return false;
        }
        if (this.ui && this.ui.pulse) this.ui.pulse(slot === 1 ? 'ability-2' : 'ability-1');
        this.postTurnSystems();
        return true;
    },

    useActiveLeaderUltimate() {
        if (!this.player || this.player.hp <= 0 || this.paused || this.transition || this.gameOverHandled || this.partyAlert) return false;
        if (this.ui && this.ui.isBlocking && this.ui.isBlocking()) return false;
        if (!this.isCompanionLeading()) {
            this.useUltimate();
            return true;
        }
        const c = this.getActiveLeader();
        const def = COMPANION_DB[c.cid];
        if (!def || !def.ultimate) return false;
        if (c.level < ULT_UNLOCK_LEVEL) {
            this.logMessage(`${c.name}'s ${def.ultimate.name} unlocks at Level ${ULT_UNLOCK_LEVEL}.`, 'log-system');
            return false;
        }
        if ((c.gauge || 0) < GAUGE_MAX) {
            this.logMessage(`${def.ultimate.name} is at ${c.gauge || 0}% bond gauge.`, 'log-system');
            return false;
        }
        const fired = this.fireCompanionUltimate(c);
        if (fired && this.ui && this.ui.pulse) this.ui.pulse('ability-ult');
        return fired;
    },

    // --- Follow vs. Search AI -----------------------------------------------

    findFreeTileNear(target, maxRadius = 2) {
        if (!target) return null;
        const safeTile = (x, y) => {
            if (x < 0 || x >= this.mapWidth || y < 0 || y >= this.mapHeight) return false;
            const t = this.map[y]?.[x];
            if (t !== 1 && t !== 3 && t !== 8 && t !== 12 && t !== TILE.SHALLOW) return false;
            if (this.player && this.player.x === x && this.player.y === y) return false;
            if (this.enemies && this.enemies.some(e => !e.dying && e.x === x && e.y === y)) return false;
            if (this.allies && this.allies.some(a => a.x === x && a.y === y)) return false;
            return true;
        };
        for (let r = 1; r <= maxRadius; r++) {
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                    const nx = target.x + dx, ny = target.y + dy;
                    if (safeTile(nx, ny)) return { x: nx, y: ny };
                }
            }
        }
        return null;
    },

    catchUpToLeader(actor, leader) {
        if (!actor || !leader || actor === leader) return false;
        const spot = this.findFreeTileNear(leader, 3);
        if (!spot) return false;
        actor.x = spot.x;
        actor.y = spot.y;
        actor.visualX = spot.x;
        actor.visualY = spot.y;
        actor.roamTarget = null;
        this.enterTile(actor);
        return true;
    },

    followTarget(actor, target) {
        if (!actor || !target || actor === target) return false;
        const dist = chebDist(actor, target);
        if (dist > FOLLOW_WARP_DIST) {
            return this.catchUpToLeader(actor, target);
        }
        if (Math.hypot(target.x - actor.x, target.y - actor.y) <= 1.5) return false;
        const blockers = (this.enemies || []).filter(e => !e.dying)
            .concat((this.allies || []).filter(a => a !== actor && a !== target));
        if (actor !== this.player && target !== this.player && this.player) blockers.push(this.player);
        const path = AStar.findPath(
            this.map, this.mapWidth, this.mapHeight, actor, target, blockers,
            (x, y) => !isRoamerPassableTile(this.map[y]?.[x]),
            undefined,
            { allowDiagonal: true, isCornerSolid: (x, y) => this.isDiagonalCornerSolid(x, y), tileCost: this.hazardPathCost(actor) }
        );
        const next = path[0];
        if (!next) {
            if (dist > 8) return this.catchUpToLeader(actor, target);
            return false;
        }
        if (next.x === target.x && next.y === target.y) return false;
        if (actor !== this.player && this.player && next.x === this.player.x && next.y === this.player.y) return false;
        if ((this.allies || []).some(a => a !== actor && a.x === next.x && a.y === next.y)) return false;
        const from = { x: actor.x, y: actor.y };
        actor.x = next.x;
        actor.y = next.y;
        this.enterTile(actor, { from });
        return true;
    },

    heroAiAttack(enemy) {
        if (!enemy || enemy.dying || enemy.under || enemy.hp <= 0) return false;
        const idx = this.enemies.indexOf(enemy);
        if (idx === -1) return false;
        const opts = this.player.classType === 'ranger' ? { shot: 'pointblank' } : {};
        this.combatRound(idx, false, opts);
        return true;
    },

    heroAiBowAttack(enemy) {
        if (!enemy || enemy.dying || enemy.hp <= 0) return false;
        const idx = this.enemies.indexOf(enemy);
        if (idx === -1) return false;
        this.combatRound(idx, false, { shot: 'ranged' });
        return true;
    },

    heroAiTurn() {
        if (!this.isCompanionLeading || !this.isCompanionLeading()) return;
        const p = this.player;
        if (!p || p.hp <= 0 || this.gameOverHandled || this.transition) return;
        if (this.hasStatus && this.hasStatus(p, 'stun')) return;
        if (this.partyMode === PARTY_MODES.SEARCH) {
            this.stepPartyRoamer(p, { isHero: true });
            return;
        }
        // Follow mode: engage adjacent aware foes (never waking sleepers), or Ranger shot on aware foes, else follow Leader.
        const adj = (this.enemies || []).filter(e =>
            !e.dying && e.hp > 0 && e.aware && chebDist(e, p) === 1 && this.hasClearLine(p.x, p.y, e.x, e.y)
        );
        if (adj.length > 0) {
            this.heroAiAttack(adj.includes(this.lastPlayerTarget) ? this.lastPlayerTarget : adj[0]);
            return;
        }
        if (p.classType === 'ranger' && this.getShootTargets) {
            const shot = this.getShootTargets().find(e => e.aware);
            if (shot) {
                this.heroAiBowAttack(shot);
                return;
            }
        }
        this.followTarget(p, this.getActiveLeader());
    },

    stepRoamerToward(actor, goal, { isHero = false, allowGoalTile = false } = {}) {
        const blockers = (this.enemies || []).filter(e => !e.dying)
            .concat((this.allies || []).filter(a => a !== actor));
        if (!isHero && this.player) blockers.push(this.player);
        const cornerOpts = { allowDiagonal: true, isCornerSolid: (x, y) => this.isDiagonalCornerSolid(x, y) };
        const avoidVisibleHazards = (x, y) => {
            const t = this.map[y]?.[x];
            if (!isRoamerPassableTile(t)) return true;
            if ((this.fog[y]?.[x] || 0) > 0 && (t === 5 || t === 7 || t === 8 || ((t === TILE.BEAM || t === TILE.CHARGED) && this.tileHazardCost(actor, x, y) > 0))) return true;
            return false;
        };
        let path = AStar.findPath(
            this.map, this.mapWidth, this.mapHeight, actor, goal, blockers,
            avoidVisibleHazards,
            undefined,
            cornerOpts
        );
        if (path.length === 0) {
            path = AStar.findPath(
                this.map, this.mapWidth, this.mapHeight, actor, goal, blockers,
                (x, y) => !isRoamerPassableTile(this.map[y]?.[x]),
                undefined,
                cornerOpts
            );
        }
        const next = path[0];
        if (!next) return false;
        if (!allowGoalTile && next.x === goal.x && next.y === goal.y) return false;
        if (!isRoamerPassableTile(this.map[next.y]?.[next.x])) return false;
        if (!isHero && this.player && next.x === this.player.x && next.y === this.player.y) return false;
        if ((this.allies || []).some(a => a !== actor && a.x === next.x && a.y === next.y)) return false;
        if ((this.enemies || []).some(e => !e.dying && e.x === next.x && e.y === next.y)) return false;
        const from = { x: actor.x, y: actor.y };
        actor.x = next.x;
        actor.y = next.y;
        this.applyRoamerStep(actor, isHero, from);
        return true;
    },

    stepPartyRoamer(actor, { isHero = false } = {}) {
        if (!actor || !this.player || this.player.hp <= 0 || this.gameOverHandled || this.transition) return false;
        if (!isHero && actor.down) return false;

        const loyalty = !isHero ? loyaltyState(actor.affection) : 'devoted';
        if (!isHero && loyalty === 'sulking' && Math.random() < 0.25) return false;

        // 1. Combat: engage adjacent living enemies (waking them in Search mode)
        const adj = (this.enemies || []).filter(e =>
            !e.dying && e.hp > 0 && chebDist(e, actor) === 1 && this.hasClearLine(actor.x, actor.y, e.x, e.y)
        );
        if (!isHero) {
            if (actor.hp < actor.maxHp * this.retreatAt(actor) && adj.length > 0 && this.companionRetreat(actor, adj.length)) {
                this.applyRoamerStep(actor, false);
                return true;
            }
            if (loyalty !== 'sulking' && this.companionAutoSkill(actor)) {
                return true;
            }
            if (adj.length > 0) {
                this.companionBasicAttack(actor, adj.includes(this.lastPlayerTarget) ? this.lastPlayerTarget : adj[0]);
                return true;
            }
        } else {
            if (adj.length > 0) {
                this.heroAiAttack(adj.includes(this.lastPlayerTarget) ? this.lastPlayerTarget : adj[0]);
                return true;
            }
            if (actor.classType === 'ranger' && this.getShootTargets) {
                const shot = this.getShootTargets()[0];
                if (shot) {
                    this.heroAiBowAttack(shot);
                    return true;
                }
            }
        }

        // 2. Chase nearby enemies within 6 tiles (waking/closing in)
        const hunt = (this.enemies || [])
            .filter(e => !e.dying && e.hp > 0 && chebDist(actor, e) <= 6 && (e.aware || this.hasClearLine(actor.x, actor.y, e.x, e.y)))
            .sort((a, b) => Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y))[0];
        if (hunt) {
            if (this.stepRoamerToward(actor, hunt, { isHero, allowGoalTile: false })) return true;
        }

        // 3. Frontier exploration (BFS toward nearest unexplored fog === 0 tile)
        const rt = actor.roamTarget;
        const rtValid = rt && this.fog[rt.y]?.[rt.x] === 0 && isRoamerPassableTile(this.map[rt.y]?.[rt.x]);
        if (!rtValid) {
            const claimedTargets = [];
            if (this.player && this.player !== actor && this.player.roamTarget) claimedTargets.push(this.player.roamTarget);
            for (const c of (this.companions ? this.companions() : [])) {
                if (c !== actor && !c.down && c.roamTarget) claimedTargets.push(c.roamTarget);
            }
            actor.roamTarget = pickRoamTarget(actor, {
                map: this.map,
                fog: this.fog,
                mapWidth: this.mapWidth,
                mapHeight: this.mapHeight,
                claimedTargets,
            });
        }
        if (actor.roamTarget) {
            if (this.stepRoamerToward(actor, actor.roamTarget, { isHero, allowGoalTile: true })) {
                if (actor.x === actor.roamTarget.x && actor.y === actor.roamTarget.y) actor.roamTarget = null;
                return true;
            }
            actor.roamTarget = null;
        }

        // 4. Floor fully explored: hunt remaining living enemies anywhere, or regroup near active Leader
        const anyFoe = (this.enemies || [])
            .filter(e => !e.dying && e.hp > 0)
            .sort((a, b) => Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y))[0];
        if (anyFoe && this.stepRoamerToward(actor, anyFoe, { isHero, allowGoalTile: false })) return true;

        return this.followTarget(actor, this.getActiveLeader());
    },

    applyRoamerStep(actor, isHero, from = null) {
        const memberId = isHero ? 'hero' : actor.cid;
        const name = isHero ? capClass(this.player.classType) : actor.name;
        const tx = actor.x, ty = actor.y;
        const steppedTile = this.map[ty]?.[tx];

        if (steppedTile === 5) {
            const trap = this.trapStates && this.trapStates[`${tx},${ty}`];
            if (!trap || trap.active) {
                const raw = this.hazardDamage(5);
                const dmg = isHero
                    ? this.damagePlayer(raw, { skipIncident: true })
                    : this.damageCompanion(actor, raw, 'a spike trap', null, { skipIncident: true });
                if (dmg > 0) {
                    this.logMessage(`${name} stepped on spikes for ${dmg}!`, 'log-combat-enemy');
                    this.recordPartyIncident(memberId, 'hazard', { reason: `${name} stepped on spikes (-${dmg} HP)!`, x: tx, y: ty });
                }
            }
        } else if (steppedTile === 7) {
            const raw = this.hazardDamage(8);
            const dmg = isHero
                ? this.damagePlayer(raw, { skipIncident: true })
                : this.damageCompanion(actor, raw, 'a lava pool', null, { skipIncident: true });
            if (dmg > 0) {
                this.logMessage(`Lava scorches ${name} for ${dmg}!`, 'log-combat-enemy');
                this.recordPartyIncident(memberId, 'hazard', { reason: `${name} stepped into lava (-${dmg} HP)!`, x: tx, y: ty });
            }
        } else if (steppedTile === 8) {
            this.applyStatus(actor, 'chill', 2);
            this.logMessage(`${name} tangles in sticky webs!`, 'log-system');
            this.recordPartyIncident(memberId, 'hazard', { reason: `${name} is caught in sticky webs!`, x: tx, y: ty });
        } else if (steppedTile >= TILE.ICE) {
            this.enterTile(actor, { from }); // stage 3 terrain follows the shared rule
        }

        const ambush = (this.ambushTriggers || []).find(t => !t.spawned && t.x === tx && t.y === ty);
        if (ambush && this.spawnAmbush) {
            this.spawnAmbush(ambush);
            this.recordPartyIncident(memberId, 'hazard', { reason: `${name} triggered an ambush!`, x: tx, y: ty });
        }
        const horde = (this.hordeTriggers || []).find(t => !t.spawned && t.x === tx && t.y === ty);
        if (horde && this.startHorde) {
            this.startHorde(horde);
            this.recordPartyIncident(memberId, 'hazard', { reason: `${name} triggered a horde room!`, x: tx, y: ty });
        }

        this.scanRoamerPois(actor, memberId, name);
    },

    scanRoamerPois(actor, memberId, name) {
        if (this.partyMode !== PARTY_MODES.SEARCH) return;
        const r = 4;
        const inRange = (x, y) => chebDist(actor, { x, y }) <= r && this.hasClearLine(actor.x, actor.y, x, y);
        if (this.stairs && this.stairs.x >= 0 && this.stairs.y >= 0 && inRange(this.stairs.x, this.stairs.y)) {
            this.recordPartyIncident(memberId, 'poi', {
                reason: `${name} discovered the stairs down!`,
                x: this.stairs.x,
                y: this.stairs.y,
                poiKey: `stairs:${this.stairs.x},${this.stairs.y}`,
                poiKind: 'stairs',
            });
        }
        for (const cp of (this.captives || [])) {
            if (!cp.rescued && inRange(cp.x, cp.y)) {
                this.recordPartyIncident(memberId, 'poi', {
                    reason: `${name} found a captive!`,
                    x: cp.x,
                    y: cp.y,
                    poiKey: `captive:${cp.x},${cp.y}`,
                    poiKind: 'captive',
                });
            }
        }
        for (const s of (this.shrines || [])) {
            if (!s.used && inRange(s.x, s.y)) {
                this.recordPartyIncident(memberId, 'poi', {
                    reason: `${name} discovered a shrine!`,
                    x: s.x,
                    y: s.y,
                    poiKey: `shrine:${s.x},${s.y}`,
                    poiKind: 'shrine',
                });
            }
        }
        for (const ch of (this.chests || [])) {
            if (!ch.opened && inRange(ch.x, ch.y)) {
                this.recordPartyIncident(memberId, 'poi', {
                    reason: `${name} spotted an unopened chest!`,
                    x: ch.x,
                    y: ch.y,
                    poiKey: `chest:${ch.x},${ch.y}`,
                    poiKind: 'chest',
                });
            }
        }
    },

    // --- Smart Incident Alert Loop (Option 1) -------------------------------

    getAlertMemberEntity(memberId) {
        if (!this.player) return null;
        if (memberId === 'hero') return this.player.hp > 0 ? this.player : null;
        const comp = (this.companions ? this.companions() : []).find(c => c.cid === memberId && !c.down && c.hp > 0);
        return comp || null;
    },

    recordPartyIncident(memberId, kind, { reason = '', x = null, y = null, poiKey = null, poiKind = 'chest' } = {}) {
        if (this.partyMode !== PARTY_MODES.SEARCH) return false;
        if (this.gameOverHandled || this.transition) return false;
        const currentLeaderId = this.activeLeaderId || 'hero';
        if (!memberId || memberId === currentLeaderId) return false;

        const member = this.getAlertMemberEntity(memberId);
        if (!member) return false;

        if (!this._alertMemory) this._alertMemory = {};
        if (!this._alertedPois) this._alertedPois = new Set();
        if (!this.partyAlertQueue) this.partyAlertQueue = [];

        const prevMem = this._alertMemory[memberId] || createAlertMemory();
        const decision = shouldQueueIncident(prevMem, {
            kind,
            hp: member.hp,
            maxHp: member.maxHp,
            turnNo: (this.player && this.player.turnNo) || 0,
            poiKey,
            alertedPois: this._alertedPois,
        });
        this._alertMemory[memberId] = decision.nextMemory;
        if (!decision.allow) return false;

        const effectiveKind = decision.effectiveKind;
        const priority = alertPriority({ memberId, kind: effectiveKind, poiKind });
        const isHero = memberId === 'hero';
        const memberName = isHero ? capClass(this.player.classType) : member.name;
        const icon = isHero ? '⚔️' : member.icon;
        const color = isHero ? (this.getPlayerRenderColor ? this.getPlayerRenderColor() : '#38bdf8') : member.color;
        this.partyAlertQueue.push({
            id: `${memberId}:${effectiveKind}:${(this.player && this.player.turnNo) || 0}:${this.partyAlertQueue.length}`,
            memberId,
            memberName,
            icon,
            color,
            kind: effectiveKind,
            poiKind: effectiveKind === 'poi' ? poiKind : null,
            poiKey: effectiveKind === 'poi' ? poiKey : null,
            reason: reason || `${memberName} needs your attention!`,
            x: x !== null && x !== undefined ? x : member.x,
            y: y !== null && y !== undefined ? y : member.y,
            hp: Math.max(0, Math.round(member.hp)),
            maxHp: member.maxHp,
            priority,
        });
        return true;
    },

    tickAllAlertMemories() {
        if (!this._alertMemory) this._alertMemory = {};
        const party = this.getStandingParty ? this.getStandingParty() : [];
        for (const m of party) {
            const id = m === this.player ? 'hero' : m.cid;
            if (!this._alertMemory[id]) continue;
            const enemyNearby = (this.enemies || []).some(e => !e.dying && e.hp > 0 && e.aware && chebDist(e, m) <= 5);
            this._alertMemory[id] = tickAlertMemory(this._alertMemory[id], {
                enemyNearby,
                hp: m.hp,
                maxHp: m.maxHp,
            });
        }
    },

    jumpCameraToTile(x, y) {
        const zoom = Number.isFinite(this.zoom) && this.zoom > 0 ? this.zoom : ZOOM_DEFAULT;
        const view = this.canvas
            ? computeViewTiles(this.canvas.width, this.canvas.height, this.tileSize, zoom)
            : { viewWidth: this.viewWidth || 0, viewHeight: this.viewHeight || 0 };
        this.viewWidth = view.viewWidth;
        this.viewHeight = view.viewHeight;
        const raw = computeCameraTarget(x, y, view.viewWidth, view.viewHeight);
        const clamped = clampFreeCamera(raw.camX, raw.camY, view.viewWidth, view.viewHeight, this.mapWidth, this.mapHeight);
        this.cameraFocused = false;
        this.freeCamX = clamped.camX;
        this.freeCamY = clamped.camY;
        this.camX = clamped.camX;
        this.camY = clamped.camY;
        this._snapCameraNextFrame = true;
    },

    restorePreAlertCamera() {
        const saved = this._preAlertCamera;
        this._preAlertCamera = null;
        if (!saved || saved.cameraFocused !== false) {
            if (this.focusCamera) this.focusCamera({ immediate: true, silent: true });
            return;
        }
        this.cameraFocused = false;
        this.freeCamX = saved.freeCamX;
        this.freeCamY = saved.freeCamY;
        this.camX = saved.freeCamX;
        this.camY = saved.freeCamY;
        this._snapCameraNextFrame = true;
    },

    surfaceNextPartyAlert() {
        if (!this.player || this.player.hp <= 0 || this.paused || this.gameOverHandled || this.transition) return null;
        if (this.ui && this.ui.isBlocking && this.ui.isBlocking()) return null;
        if (this.partyAlert) return this.partyAlert;
        if (!this.partyAlertQueue || this.partyAlertQueue.length === 0) return null;
        if (!this._alertedPois) this._alertedPois = new Set();

        const currentLeaderId = this.activeLeaderId || 'hero';
        const valid = this.partyAlertQueue.filter(a => {
            if (!a || !a.memberId || a.memberId === currentLeaderId) return false;
            if (!this.getAlertMemberEntity(a.memberId)) return false;
            if (a.poiKey && this._alertedPois.has(a.poiKey)) return false;
            return true;
        });
        this.partyAlertQueue = dedupeAndSortAlerts(valid);
        if (this.partyAlertQueue.length === 0) return null;

        const next = this.partyAlertQueue.shift();
        const member = this.getAlertMemberEntity(next.memberId);
        if (member) {
            next.hp = Math.max(0, Math.round(member.hp));
            next.maxHp = member.maxHp;
        }
        if (!this._preAlertCamera) {
            this._preAlertCamera = {
                cameraFocused: this.cameraFocused !== false,
                freeCamX: this.freeCamX,
                freeCamY: this.freeCamY,
            };
        }
        if (next.poiKey) this._alertedPois.add(next.poiKey);
        this.clearAllPartyPaths();
        this.partyAlert = next;
        this.jumpCameraToTile(next.x, next.y);
        if (this.updateFOV) this.updateFOV();
        if (this.drawMinimap) this.drawMinimap();
        if (this.emitHud) this.emitHud();
        return next;
    },

    acceptPartyAlert() {
        if (!this.partyAlert) return false;
        const targetId = this.partyAlert.memberId;
        if (!this.getAlertMemberEntity(targetId)) {
            return this.dismissPartyAlert();
        }
        this.partyAlert = null;
        this._preAlertCamera = null;
        this.partyAlertQueue = (this.partyAlertQueue || []).filter(a => a.memberId !== targetId);
        return this.setLeader(targetId, { immediate: true });
    },

    dismissPartyAlert() {
        if (!this.partyAlert) return false;
        this.partyAlert = null;
        this.partyAlertQueue = filterQueueOnDismiss(this.partyAlertQueue);
        if (this.partyAlertQueue.length > 0) {
            const chained = this.surfaceNextPartyAlert();
            if (chained) return true;
        }
        this.restorePreAlertCamera();
        if (this.updateFOV) this.updateFOV();
        if (this.drawMinimap) this.drawMinimap();
        if (this.emitHud) this.emitHud();
        return true;
    },

    recallPartyFromAlert() {
        const savedCam = this._preAlertCamera;
        this.partyAlert = null;
        this.partyAlertQueue = [];
        this.setPartyMode(PARTY_MODES.FOLLOW, { silent: true });
        this._preAlertCamera = savedCam;
        this.restorePreAlertCamera();
        if (this.updateFOV) this.updateFOV();
        if (this.drawMinimap) this.drawMinimap();
        if (this.emitHud) this.emitHud();
        return true;
    },
};
