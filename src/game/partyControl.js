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
};
