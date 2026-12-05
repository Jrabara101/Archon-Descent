// Companions (Phase 1): party members that join a run, follow across floors and survive saves.
import { COMPANION_DB, companionStats, loyaltyState, AFFECTION_START, AFFECTION_DECAY, COMPANION_LEVEL_CAP } from './companionData.js';
import { COMPANION_GEAR, gearTier } from './companionGearData.js';

const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

export const companionMethods = {
    companionsAllowed() { return !this.trialMode; },

    companions() { return (this.allies || []).filter(a => a.type === 'companion'); },

    makeCompanion(id, level = 1) {
        const def = COMPANION_DB[id];
        const c = {
            type: 'companion', cid: id, name: def.name, icon: def.icon, color: def.color,
            x: 0, y: 0, visualX: 0, visualY: 0,
            level, xp: 0, hp: 1, maxHp: 1, atk: 0, def: 0, spd: 100, crit: 0,
            affection: AFFECTION_START, gauge: 0, down: false, skillCd: 0, statuses: [],
            gear: { weapon: null, armor: null }, barked: {}, hitFlash: 0, knockX: 0, knockY: 0
        };
        this.refreshCompanionStats(c);
        c.hp = c.maxHp;
        return c;
    },

    refreshCompanionStats(c) {
        const gearStats = {};
        for (const slot of ['weapon', 'armor']) {
            const s = c.gear && c.gear[slot];
            const item = s && COMPANION_GEAR[s.id];
            const t = item && gearTier(item, s.tier);
            if (t && t.stats) for (const [k, v] of Object.entries(t.stats)) gearStats[k] = (gearStats[k] || 0) + v;
        }
        const tier = Math.max(1, this.companionState(c.cid).tier || 1);
        const st = companionStats(c.cid, { level: c.level, tier, gearStats, loyalty: loyaltyState(c.affection) });
        const ratio = c.maxHp > 0 && c.hp > 0 ? Math.min(1, c.hp / c.maxHp) : 1;
        Object.assign(c, { maxHp: st.maxHp, atk: st.atk, def: st.def, spd: st.spd, crit: st.crit });
        c.hp = c.down ? 0 : Math.max(1, Math.round(st.maxHp * ratio));
    },

    // Stand every given companion on a free tile next to the player (falls back to the player's tile).
    placeCompanionsNearPlayer(list) {
        list.forEach(c => { c.x = -1; c.y = -1; });
        for (const c of list) {
            let spot = null;
            for (let r = 1; r <= 3 && !spot; r++) {
                for (let dx = -r; dx <= r && !spot; dx++) {
                    for (let dy = -r; dy <= r && !spot; dy++) {
                        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                        if (this.isFreeSpawnTile(this.player.x + dx, this.player.y + dy)) spot = [this.player.x + dx, this.player.y + dy];
                    }
                }
            }
            c.x = spot ? spot[0] : this.player.x; c.y = spot ? spot[1] : this.player.y;
            c.visualX = c.x; c.visualY = c.y;
        }
    },

    spawnParty() {
        if (!this.companionsAllowed()) return;
        const seen = new Set();
        const ids = [];
        for (const id of (this.meta.party || [])) {
            if (seen.has(id) || !COMPANION_DB[id] || !this.companionState(id).unlocked) continue;
            seen.add(id); ids.push(id);
        }
        const made = ids.slice(0, this.meta.partySlots || 1).map(id => this.makeCompanion(id, 1));
        this.allies = (this.allies || []).filter(a => a.type !== 'companion').concat(made);
        this.placeCompanionsNearPlayer(made);
    },

    companionFloorStart() {
        const list = this.companions();
        if (list.length === 0) return;
        list.forEach(c => {
            c.affection = Math.max(0, c.affection - AFFECTION_DECAY);
            c.barked = {};
            this.refreshCompanionStats(c);
        });
        this.placeCompanionsNearPlayer(list);
    },

    migrateLegacyPet() {
        const pets = (this.allies || []).filter(a => a.type === 'pet');
        if (pets.length === 0) return;
        const hasWolf = this.allies.some(a => a.type === 'companion' && a.cid === 'wolf');
        const pet = pets[0];
        this.allies = this.allies.filter(a => a.type !== 'pet');
        if (hasWolf) return;
        const lvl = Math.min(COMPANION_LEVEL_CAP, Math.max(1, Math.floor(((this.player && this.player.lvl) || 1) / 2)));
        const c = this.makeCompanion('wolf', lvl);
        c.x = pet.x; c.y = pet.y; c.visualX = pet.x; c.visualY = pet.y;
        this.allies.push(c);
    }
};
