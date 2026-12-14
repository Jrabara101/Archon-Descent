// ============================================================================
// --- PARTY ROLE SWAPPING, FOLLOW/SEARCH AI & SMART INCIDENT ALERTS ---
// Mixed onto DungeonEngine.prototype in core.js.
// ============================================================================
import { sfx } from './audio.js';
import { COMPANION_DB, GAUGE_MAX, SKILL_UNLOCK_LEVEL, ULT_UNLOCK_LEVEL, isEvolved } from './companionData.js';
import { PARTY_MODES, nextLeaderId } from './partyLogic.js';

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
        return {
            cid: c.cid,
            name: c.name,
            icon,
            color: c.color,
            level: c.level,
            hp: Math.max(0, Math.round(c.hp)),
            maxHp: c.maxHp,
            passive: { id: def.passive.id, name: def.passive.name, desc: def.passive.desc },
            skill: { id: def.skill.id, name: def.skill.name, desc: def.skill.desc, cooldown: def.skill.cooldown },
            skillCd: c.skillCd || 0,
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
            this.chasmFalling = true;
            this.logMessage(`The floor gives way beneath ${c.name}!`, 'log-system');
            this.triggerCameraShake(10, 250);
            sfx.playHurt();
            this.startLevelTransition(() => {
                this.chasmFalling = false;
                this.level++;
                this.generateLevel();
            });
            return true;
        }
        if (tile === 4) {
            this.breakDestructibleAt(targetX, targetY);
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
        if (enemy) {
            this.companionAttack(c, enemy);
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
        } else if (swapAlly) {
            swapAlly.x = prevX;
            swapAlly.y = prevY;
            this.logMessage(`${c.name} swaps places with ${swapAlly.name}.`, 'log-system');
        }
        sfx.playStep();

        const steppedTile = this.map[targetY][targetX];
        if (steppedTile === 5) {
            const trap = this.trapStates[`${targetX},${targetY}`];
            if (!trap || trap.active) {
                const dmg = this.damageCompanion(c, this.hazardDamage(5), 'a spike trap');
                if (dmg > 0) this.logMessage(`${c.name} stepped on spikes for ${dmg}!`, 'log-combat-enemy');
                sfx.playHurt();
            }
        } else if (steppedTile === 7) {
            const dmg = this.damageCompanion(c, this.hazardDamage(8), 'a lava pool');
            if (dmg > 0) this.logMessage(`Lava scorches ${c.name} for ${dmg}!`, 'log-combat-enemy');
            sfx.playHurt();
        } else if (steppedTile === 8) {
            this.applyStatus(c, 'chill', 2);
            this.logMessage(`${c.name} tangles in sticky webs!`, 'log-system');
        } else if (steppedTile === 12) {
            const link = this.switchLinks && this.switchLinks[`${targetX},${targetY}`];
            if (link && this.map[link.y] && this.map[link.y][link.x] === 6) {
                this.map[link.y][link.x] = 1;
                sfx.playLoot();
                this.triggerCameraShake(5, 150);
                this.logMessage('A switch clicks — the opposite vault unseals!', 'log-loot');
            }
        } else if (steppedTile === 15) {
            this.rideCurrentFor(c);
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

        const ambush = (this.ambushTriggers || []).find(t => !t.spawned && t.x === targetX && t.y === targetY);
        if (ambush && this.spawnAmbush) this.spawnAmbush(ambush);
        const horde = (this.hordeTriggers || []).find(t => !t.spawned && t.x === targetX && t.y === targetY);
        if (horde && this.startHorde) this.startHorde(horde);

        const isDiagStep = stepDx !== 0 && stepDy !== 0;
        if (isDiagStep) c.diagDebt = (c.diagDebt || 0) + 4;

        this.postTurnSystems();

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
        if (c.skillCd > 0) c.skillCd--;
        if (this.tickCompanionKit) this.tickCompanionKit(c);
        if (c.wyrmTurns > 0 && --c.wyrmTurns === 0) c.icon = COMPANION_DB[c.cid].icon;
        if (c._titanWallFresh) {
            delete c._titanWallFresh;
        } else if (c.titanWall > 0) {
            c.titanWall--;
        }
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

    useActiveLeaderSkill() {
        if (!this.player || this.player.hp <= 0) return false;
        if (!this.isCompanionLeading()) {
            this.useSkill();
            return true;
        }
        const c = this.getActiveLeader();
        const def = COMPANION_DB[c.cid];
        if (!def || !def.skill) return false;
        if (c.level < SKILL_UNLOCK_LEVEL) {
            this.logMessage(`${c.name}'s ${def.skill.name} unlocks at Level ${SKILL_UNLOCK_LEVEL}.`, 'log-system');
            return false;
        }
        if ((c.skillCd || 0) > 0) {
            this.logMessage(`${def.skill.name} is ready in ${c.skillCd} turn${c.skillCd === 1 ? '' : 's'}.`, 'log-system');
            return false;
        }
        const used = this.useCompanionSkill(c, { manual: true });
        if (!used) {
            this.logMessage(`No valid target for ${def.skill.name}.`, 'log-system');
            return false;
        }
        if (this.ui && this.ui.pulse) this.ui.pulse('ability-1');
        this.postTurnSystems();
        return true;
    },

    useActiveLeaderUltimate() {
        if (!this.player || this.player.hp <= 0) return false;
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
};
