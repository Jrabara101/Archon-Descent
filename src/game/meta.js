// ============================================================================
// --- META-PROGRESSION, SETTINGS, ACHIEVEMENTS & SAVE DATA ---
// ============================================================================
import { sfx, music } from './audio.js';
import {
    BOUNTY_POOL, BESTIARY_DB, bestiaryComplete, beatGuardians, VOID_GUARDIANS, ACHIEVEMENTS_DB, LORE_DB, TRIALS_DB, STORY_BEATS, RELIC_POOL,
    HUB_UPGRADES, ALL_CLASSES, MASTERY_KILL_THRESHOLD, BOSS_ACT_LORE, todayKey, hashStr
} from './data.js';
import { starterKit, SKILL_DB, TIER_COSTS, MAX_TIER, ownedTier } from './skillData.js';
import { companionSkill, companionLoadout, COMPANION_DB, PARTY_SLOT_COSTS, MAX_PARTY_SLOTS, bondHearts } from './companionData.js';
import { COMPANION_GEAR } from './companionGearData.js';
import { ARSENAL_DB } from './arsenalData.js';
import { planUpgradeAll } from './upgradeAll.js';

const META_KEY = 'archonDescent_meta';
const SETTINGS_KEY = 'archonDescent_settings';

// Every class's free kit, owned at Tier I (spec 5.6/5.10)
function starterSkills() {
    const out = {};
    for (const cls of ALL_CLASSES) {
        const k = starterKit(cls);
        [k.passive, ...k.actives, k.ultimate].forEach(id => { if (id) out[id] = 1; });
    }
    return out;
}

function metaDefaults() {
    return {
        metaVersion: 2, skills: starterSkills(), lastLoadout: {},
        souls: 0, vitality: 0, power: 0, fortune: 0,
        ironSkin: 0, arcaneWell: 0, scholar: 0, awakening: 0, provisioner: 0,
        bestiary: {}, lore: [], runHistory: [], dailyBest: null,
        achievements: {}, stats: {}, titles: [],
        classKills: {}, bestDepthByClass: {}, deathsBy: {}, loadoutPresets: {}, tutorialsSeen: [],
        companions: { wolf: { unlocked: true, tier: 1, bondXp: 0 } }, partySlots: 1, party: ['wolf'],
        companionGear: {}, arsenal: {}, floorsSeen: []
    };
}

// Saves have been written by two different builds with different key names.
// Fold the August build's shape into the canonical one so no progress is lost.
function migrateMeta(raw) {
    const meta = Object.assign(metaDefaults(), raw);
    delete meta.devNewBiomes; // the switch that hid the ten biomes while they were being built
    if (Array.isArray(raw.unlockedLore)) {
        meta.lore = [...new Set([...(meta.lore || []), ...raw.unlockedLore])];
        delete meta.unlockedLore;
    }
    if (Array.isArray(raw.unlockedAchievements)) {
        raw.unlockedAchievements.forEach(id => { if (!meta.achievements[id]) meta.achievements[id] = Date.now(); });
        delete meta.unlockedAchievements;
    }
    if (Array.isArray(raw.history)) {
        const converted = raw.history.map(h => ({
            d: Date.parse(h.date) || Date.now(), cls: h.classType, depth: h.level, lvl: h.charLvl,
            kills: h.kills || 0, ms: 0, daily: false, mode: 'normal', killer: h.killer
        }));
        meta.runHistory = [...(meta.runHistory || []), ...converted].slice(0, 30);
        delete meta.history;
    }
    // Meta v2 (Phase 3): owned skills with tiers and the last loadout per class
    if (raw.metaVersion !== 2) {
        meta.skills = { ...starterSkills(), ...(raw.skills || {}) };
        meta.lastLoadout = raw.lastLoadout || {};
        meta.metaVersion = 2;
    }
    if (raw.greed && !raw.fortune) { meta.fortune = raw.greed; delete meta.greed; }
    if (raw.stats && raw.stats.maxAscensionTier && !(raw.stats.maxAscension >= raw.stats.maxAscensionTier)) {
        meta.stats.maxAscension = raw.stats.maxAscensionTier;
    }
    return meta;
}

export const metaMethods = {
    loadMeta() {
        try {
            const raw = localStorage.getItem(META_KEY);
            if (raw) return migrateMeta(JSON.parse(raw));
        } catch (e) {}
        return metaDefaults();
    },

    saveMeta() {
        try { localStorage.setItem(META_KEY, JSON.stringify(this.meta)); } catch (e) {}
        this.ui.metaChanged();
    },

    exportSaveData() {
        const payload = { v: 1, exportedAt: Date.now(), meta: this.meta, settings: this.settings };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = `archons-descent-save-${todayKey()}.json`;
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.ui.toast('Save data exported.');
    },

    // Resolves to a short status message for the Settings page to show.
    importSaveData(file) {
        return new Promise(resolve => {
            if (!file) { resolve({ ok: false, message: 'No file selected.' }); return; }
            const reader = new FileReader();
            reader.onload = () => {
                let payload;
                try { payload = JSON.parse(reader.result); } catch (e) {
                    resolve({ ok: false, message: 'That file is not a valid save. Choose a .json file exported from this game.' });
                    return;
                }
                if (!payload || typeof payload.meta !== 'object') {
                    resolve({ ok: false, message: 'That JSON file is not an Archon\'s Descent save.' });
                    return;
                }
                this.meta = migrateMeta(payload.meta);
                this.saveMeta();
                if (payload.settings && typeof payload.settings === 'object') {
                    this.settings = Object.assign(this.loadSettings(), payload.settings);
                    this.saveSettings();
                    this.applySettings();
                }
                resolve({ ok: true, message: `Save imported: ${this.meta.souls} souls, ${Object.keys(this.meta.achievements || {}).length} achievements.` });
            };
            reader.onerror = () => resolve({ ok: false, message: 'The file could not be read.' });
            reader.readAsText(file);
        });
    },

    loadSettings() {
        const defaults = { sfx: 1, music: 0.4, shake: 1, colorblind: false, uiScale: 1, storyMode: true, showTutorialTips: true, showHowToPlay: true, touchControls: 'auto', reduceMotion: false, manualCompanionUlt: false, analytics: true, vibration: true };
        try {
            const raw = localStorage.getItem(SETTINGS_KEY);
            if (raw) return Object.assign(defaults, JSON.parse(raw));
        } catch (e) {}
        return defaults;
    },

    saveSettings() {
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (e) {}
        this.ui.metaChanged();
    },

    applySettings() {
        sfx.volume = this.settings.sfx;
        music.setVolume(this.settings.music);
        const root = document.documentElement;
        root.classList.toggle('colorblind', !!this.settings.colorblind);
        root.classList.toggle('reduce-motion', !!this.settings.reduceMotion);
        root.style.setProperty('--ui-scale', this.settings.uiScale || 1);
    },

    updateSettings(patch) {
        this.settings = { ...this.settings, ...patch };
        this.saveSettings();
        this.applySettings();
        this.emitHud();
    },

    getRarityColor(r) {
        const palette = this.settings && this.settings.colorblind
            ? { common: '#94a3b8', rare: '#38bdf8', epic: '#f472b6', legendary: '#fb923c' }
            : { common: '#94a3b8', rare: '#3b82f6', epic: '#a855f7', legendary: '#eab308' };
        return palette[r] || '#94a3b8';
    },

    updateBountyBadge() { this.emitHud(); },

    resolveBounty() {
        if (!this.activeBounty) return;
        const b = this.activeBounty;
        const def = BOUNTY_POOL.find(x => x.id === b.id);
        let success = !b.failed;
        if (success && b.id === 'slayer' && b.kills < 3) success = false;
        if (success && b.id === 'speed' && b.turns > 40) success = false;
        if (success && def) {
            const gold = 40 + this.level * 6;
            const xp = 15 + this.level * 3;
            this.dropGoldAt(this.player.x, this.player.y, gold);
            const gainedXp = this.grantXp(xp);
            this.bumpStat('bountiesCompleted', 1);
            this.logMessage(`Bounty complete: ${def.name}! +${gold} gold, +${gainedXp} XP.`, 'log-loot');
            this.checkLevelUp();
        } else if (def) {
            this.logMessage(`Bounty failed: ${def.name}.`, 'log-system');
        }
        this.activeBounty = null;
    },

    // --- Archon Hub ---
    // Every hub rank is read through here: Archon Trials ignore the hub (spec 5.6), old profiles read 0
    hubRank(id) {
        if (this.trialMode || !this.meta) return 0;
        const v = Number(this.meta[id]);
        return Number.isFinite(v) && v > 0 ? v : 0;
    },

    // XP from every source, with Scholar's Insight applied. Returns the amount granted.
    grantXp(amount) {
        const xp = Math.round(amount * (1 + 0.05 * this.hubRank('scholar')));
        this.player.xp += xp;
        return xp;
    },

    getHubUpgradeCost(u) { return u.baseCost * ((this.meta[u.id] || 0) + 1); },

    buyHubUpgrade(id) {
        const u = HUB_UPGRADES.find(x => x.id === id);
        if (!u) return false;
        const rank = this.meta[u.id] || 0;
        const cost = this.getHubUpgradeCost(u);
        if (rank >= u.max || this.meta.souls < cost) { sfx.playHurt(); return false; }
        this.meta.souls -= cost;
        this.meta[u.id] = rank + 1;
        this.saveMeta();
        sfx.playLevelUp();
        return true;
    },

    // --- Skill shop (spec 5.8, 5.9). Tiers bought here apply from the next run on. ---
    skillShopCost(id) {
        const s = SKILL_DB[id];
        if (!s) return null;
        const tier = ownedTier(this.meta, id);
        if (tier <= 0) return s.price;
        return tier < MAX_TIER ? TIER_COSTS[tier + 1] : null;
    },

    buySkill(id) {
        const s = SKILL_DB[id];
        if (!s || ownedTier(this.meta, id) > 0 || this.meta.souls < s.price) { sfx.playHurt(); return false; }
        this.meta.souls -= s.price;
        this.meta.skills = { ...(this.meta.skills || {}), [id]: 1 };
        this.saveMeta();
        sfx.playLevelUp();
        return true;
    },

    upgradeSkill(id) {
        const tier = ownedTier(this.meta, id);
        const cost = SKILL_DB[id] && tier > 0 ? this.skillShopCost(id) : null;
        if (cost === null || this.meta.souls < cost) { sfx.playHurt(); return false; }
        this.meta.souls -= cost;
        this.meta.skills = { ...this.meta.skills, [id]: tier + 1 };
        this.saveMeta();
        sfx.playLevelUp();
        return true;
    },

    // --- Menagerie: companions, party slots, companion gear and class arsenal ---
    companionState(id) {
        const c = this.meta.companions && this.meta.companions[id];
        if (c) return { unlocked: !!c.unlocked, tier: c.tier || 0, bondXp: c.bondXp || 0, nickname: c.nickname || '', ...(c.ownedSkills ? { ownedSkills: c.ownedSkills } : {}), ...(c.loadout ? { loadout: c.loadout } : {}) };
        return { unlocked: id === 'wolf', tier: id === 'wolf' ? 1 : 0, bondXp: 0, nickname: '' };
    },

    _spendSouls(cost) {
        if (cost === null || cost === undefined || this.meta.souls < cost) { sfx.playHurt(); return false; }
        this.meta.souls -= cost;
        return true;
    },

    _finishPurchase() { this.saveMeta(); sfx.playLevelUp(); return true; },

    // Dev access-code reward (see accessCodes.js): adds souls and saves.
    grantSouls(n) {
        const amount = Math.max(0, Math.floor(Number(n) || 0));
        if (!amount) return false;
        this.meta.souls = (this.meta.souls || 0) + amount;
        return this._finishPurchase();
    },

    unlockCompanion(id) {
        const def = COMPANION_DB[id];
        if (!def || this.companionState(id).unlocked || !this._spendSouls(def.unlockCost)) { if (!def || this.companionState(id).unlocked) sfx.playHurt(); return false; }
        this.meta.companions = { ...this.meta.companions, [id]: { unlocked: true, tier: 1, bondXp: 0 } };
        return this._finishPurchase();
    },

    upgradeCompanion(id) {
        const st = this.companionState(id);
        if (!COMPANION_DB[id] || !st.unlocked || st.tier >= MAX_TIER || !this._spendSouls(TIER_COSTS[st.tier + 1])) { if (!COMPANION_DB[id] || !st.unlocked || st.tier >= MAX_TIER) sfx.playHurt(); return false; }
        this.meta.companions = { ...this.meta.companions, [id]: { ...st, tier: st.tier + 1 } };
        return this._finishPurchase();
    },

    renameCompanion(id, name) {
        const st = this.companionState(id);
        if (!COMPANION_DB[id] || !st.unlocked || bondHearts(st.bondXp) < 5) return false;
        const clean = String(name || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 20);
        const next = { ...st, nickname: clean };
        if (!clean) delete next.nickname;
        this.meta.companions = { ...this.meta.companions, [id]: next };
        // Also reflect immediately if that companion is active in a paused/current run
        if (this.companions) {
            for (const c of this.companions()) {
                if (c.cid === id) c.name = clean || COMPANION_DB[id].name;
            }
        }
        this.saveMeta();
        if (this.emitHud && this.player) this.emitHud();
        return true;
    },

    // A companion's extra skill, bought once. It takes the second slot when that is empty.
    buyCompanionSkill(id, skillId) {
        const st = this.companionState(id), sk = companionSkill(id, skillId);
        const { owned, slots } = sk ? companionLoadout(id, st) : { owned: [], slots: [] };
        if (!sk || !st.unlocked || owned.includes(skillId)) { sfx.playHurt(); return false; }
        if (!this._spendSouls(sk.souls)) return false;
        this.meta.companions = { ...this.meta.companions, [id]: { ...st, ownedSkills: [...owned.slice(1), skillId], loadout: [slots[0], slots[1] || skillId] } };
        return this._finishPurchase();
    },

    // Puts an owned skill in slot 0 or 1 (null empties slot 1). A skill from the other slot trades places.
    setCompanionSkill(id, slot, skillId) {
        const st = this.companionState(id);
        if (!COMPANION_DB[id] || !st.unlocked || (slot !== 0 && slot !== 1)) return false;
        const { owned, slots } = companionLoadout(id, st);
        if (skillId === null ? slot === 0 : !owned.includes(skillId)) return false;
        const next = [...slots], other = 1 - slot;
        if (skillId !== null && slots[other] === skillId) {
            if (other === 0 && !slots[1]) return false; // the only skill it brings
            next[other] = slots[slot];
        }
        next[slot] = skillId;
        this.meta.companions = { ...this.meta.companions, [id]: { ...st, ownedSkills: owned.filter(s => s !== COMPANION_DB[id].skill.id), loadout: next } };
        this.saveMeta();
        return true;
    },

    buyPartySlot() {
        const next = (this.meta.partySlots || 1) + 1;
        if (next > MAX_PARTY_SLOTS || !this._spendSouls(PARTY_SLOT_COSTS[next])) { if (next > MAX_PARTY_SLOTS) sfx.playHurt(); return false; }
        this.meta.partySlots = next;
        return this._finishPurchase();
    },

    setParty(ids) {
        const seen = new Set();
        const party = [];
        for (const id of Array.isArray(ids) ? ids : []) {
            if (seen.has(id) || !COMPANION_DB[id] || !this.companionState(id).unlocked) continue;
            seen.add(id);
            party.push(id);
        }
        this.meta.party = party.slice(0, this.meta.partySlots || 1);
        this.saveMeta();
        return true;
    },

    _unlockOwned(table, db, id) {
        const def = db[id];
        if (!def || (this.meta[table] || {})[id] > 0 || !this._spendSouls(def.unlockCost)) { if (!def || (this.meta[table] || {})[id] > 0) sfx.playHurt(); return false; }
        this.meta[table] = { ...(this.meta[table] || {}), [id]: 1 };
        return this._finishPurchase();
    },

    _upgradeOwned(table, db, id) {
        const tier = (this.meta[table] || {})[id] || 0;
        if (!db[id] || tier <= 0 || tier >= MAX_TIER || !this._spendSouls(TIER_COSTS[tier + 1])) { if (!db[id] || tier <= 0 || tier >= MAX_TIER) sfx.playHurt(); return false; }
        this.meta[table] = { ...this.meta[table], [id]: tier + 1 };
        return this._finishPurchase();
    },

    unlockGear(id) { return this._unlockOwned('companionGear', COMPANION_GEAR, id); },
    upgradeGear(id) { return this._upgradeOwned('companionGear', COMPANION_GEAR, id); },
    unlockArsenal(id) { return this._unlockOwned('arsenal', ARSENAL_DB, id); },
    upgradeArsenal(id) { return this._upgradeOwned('arsenal', ARSENAL_DB, id); },

    // --- Upgrade all (Hub): every remaining tier of one owned item in a single purchase ---
    // The ladder is the item's current level, its cap, and the price of each tier still to buy,
    // priced exactly as the one-step methods above price them.
    _upgradeLadder(kind, id) {
        const tierCosts = from => TIER_COSTS.slice(from + 1, MAX_TIER + 1);
        if (kind === 'stat') {
            const u = HUB_UPGRADES.find(x => x.id === id);
            if (!u) return null;
            const from = this.meta[u.id] || 0;
            const costs = [];
            for (let r = from; r < u.max; r++) costs.push(u.baseCost * (r + 1));
            return { name: u.name, unit: 'rank', from, max: u.max, costs };
        }
        let def, from;
        if (kind === 'skill') { def = SKILL_DB[id]; from = def ? ownedTier(this.meta, id) : 0; }
        else if (kind === 'companion') { def = COMPANION_DB[id]; const st = def && this.companionState(id); from = st && st.unlocked ? st.tier : 0; }
        else if (kind === 'gear') { def = COMPANION_GEAR[id]; from = (this.meta.companionGear || {})[id] || 0; }
        else if (kind === 'arsenal') { def = ARSENAL_DB[id]; from = (this.meta.arsenal || {})[id] || 0; }
        if (!def || from <= 0) return null; // unknown, or not owned yet: Unlock / Buy comes first
        return { name: def.name, unit: 'tier', from, max: MAX_TIER, costs: tierCosts(from) };
    },

    // What Upgrade all would buy right now, or null when there is nothing left to buy.
    upgradeAllPlan(kind, id) {
        const ladder = this._upgradeLadder(kind, id);
        if (!ladder || ladder.costs.length === 0) return null;
        const p = planUpgradeAll(ladder.costs, this.meta.souls || 0);
        return { kind, id, name: ladder.name, unit: ladder.unit, from: ladder.from, max: ladder.max, costs: ladder.costs, to: ladder.from + p.steps, ...p };
    },

    upgradeAll(kind, id) {
        const plan = this.upgradeAllPlan(kind, id);
        if (!plan || plan.steps < 1) { sfx.playHurt(); return false; }
        this.meta.souls -= plan.cost;
        const to = plan.to;
        if (kind === 'stat') this.meta[id] = to;
        else if (kind === 'skill') this.meta.skills = { ...(this.meta.skills || {}), [id]: to };
        else if (kind === 'companion') this.meta.companions = { ...this.meta.companions, [id]: { ...this.meta.companions[id], ...this.companionState(id), tier: to } };
        else if (kind === 'gear') this.meta.companionGear = { ...this.meta.companionGear, [id]: to };
        else if (kind === 'arsenal') this.meta.arsenal = { ...this.meta.arsenal, [id]: to };
        this._finishPurchase();
        return plan;
    },

    getHubTier() {
        const totalRank = HUB_UPGRADES.reduce((s, u) => s + (this.meta[u.id] || 0), 0);
        return { totalRank, tier: Math.min(3, Math.floor(totalRank / 18)) };
    },

    // --- Mutators & daily ---
    toggleMutator(id) {
        const idx = this.stagedMutators.indexOf(id);
        if (idx === -1) this.stagedMutators.push(id);
        else this.stagedMutators.splice(idx, 1);
        this.ui.metaChanged();
    },

    getDailyInfo() {
        const key = todayKey();
        const cls = ALL_CLASSES[hashStr('archon-' + key) % ALL_CLASSES.length];
        const best = this.meta.dailyBest && this.meta.dailyBest.date === key ? this.meta.dailyBest : null;
        return { key, cls, best };
    },

    isBossRushUnlocked() {
        return !!(this.meta.stats && this.meta.stats.bossesDefeated && this.meta.stats.bossesDefeated.length >= 1);
    },

    // --- Kills, mastery & achievements ---
    recordKill(enemy) {
        if (this.runStats) this.runStats.kills++;
        if (this.activeBounty && this.activeBounty.id === 'slayer') {
            this.activeBounty.kills++;
            this.updateBountyBadge();
        }
        if (!this.meta.stats) this.meta.stats = {};
        this.meta.stats.totalKills = (this.meta.stats.totalKills || 0) + 1;
        if (enemy.codexKey === 'mimic') this.meta.stats.mimicKills = (this.meta.stats.mimicKills || 0) + 1;

        // Class mastery: lifetime kills per class unlock an alternate sprite color
        if (this.player) {
            if (!this.meta.classKills) this.meta.classKills = {};
            const cls = this.player.classType;
            const before = this.meta.classKills[cls] || 0;
            this.meta.classKills[cls] = before + 1;
            if (before + 1 === MASTERY_KILL_THRESHOLD) {
                this.showLoreToast(`👑 ${cls.toUpperCase()} mastered! ${MASTERY_KILL_THRESHOLD} kills unlock a new color for this class.`);
                sfx.playLevelUp();
            }
        }

        if (enemy.codexKey) {
            if (!this.meta.bestiary) this.meta.bestiary = {};
            const first = !this.meta.bestiary[enemy.codexKey];
            this.meta.bestiary[enemy.codexKey] = (this.meta.bestiary[enemy.codexKey] || 0) + 1;
            if (first) {
                const entry = BESTIARY_DB[enemy.codexKey];
                this.logMessage(`📖 Bestiary updated: ${entry ? entry.name : enemy.name}`, 'log-level');
            }
        }
        this.saveMeta();
        this.checkAchievements();
    },

    bumpStat(key, delta = 1) {
        if (!this.meta.stats) this.meta.stats = {};
        this.meta.stats[key] = (this.meta.stats[key] || 0) + delta;
        this.saveMeta();
        this.checkAchievements();
    },

    recordBossKill(codexKey) {
        if (!this.meta.stats) this.meta.stats = {};
        if (!this.meta.stats.bossesDefeated) this.meta.stats.bossesDefeated = [];
        const first = codexKey && !this.meta.stats.bossesDefeated.includes(codexKey);
        const ended = VOID_GUARDIANS.some(k => this.meta.stats.bossesDefeated.includes(k));
        if (first) this.meta.stats.bossesDefeated.push(codexKey);
        this.saveMeta();
        this.checkAchievements();

        // Story mode: each guardian's death closes its act; the last one ends the story.
        const storyRun = this.settings.storyMode && !this.dailyMode && !this.bossRushMode && !this.endlessMode && !this.trialMode;
        if (first && storyRun) {
            const act = BOSS_ACT_LORE[codexKey];
            if (VOID_GUARDIANS.includes(codexKey)) {
                if (ended) return; // the other one has told it already
                setTimeout(() => this.openEpilogue(BESTIARY_DB[codexKey].name), 2400); // after the boss bomb death plays out
            } else if (act && act.post) {
                this.showLoreToast(act.post);
            }
        }
    },

    unlockAchievement(id) {
        if (!this.meta.achievements) this.meta.achievements = {};
        if (this.meta.achievements[id]) return;
        const a = ACHIEVEMENTS_DB.find(x => x.id === id);
        if (!a) return;
        this.meta.achievements[id] = Date.now();
        this.saveMeta();
        sfx.playLevelUp();
        this.logMessage(`🏆 Achievement unlocked: ${a.name}`, 'log-level');
        this.showLoreToast(`🏆 ${a.name} — ${a.desc}`);
    },

    checkAchievements() {
        const s = this.meta.stats || {};
        // Boss Rush and Endless repurpose this.level as a difficulty knob, not real depth.
        if (this.player && !this.bossRushMode && !this.endlessMode && !this.trialMode) {
            if (this.level > (s.maxDepthReached || 0)) { s.maxDepthReached = this.level; this.meta.stats = s; }
            if (this.level >= 5) this.unlockAchievement('first_descent');
            if (this.level >= 10) this.unlockAchievement('deep_delver');
            // On a branching path the Void starts at B26, and B20 is another biome
            const inVoid = Array.isArray(this.biomePath) ? this.level >= 16 && this.biomeAt(this.level) === 'void' : this.level >= 20;
            if (inVoid) this.unlockAchievement('into_the_void');
        }
        if ((s.bossesDefeated || []).length >= 1) this.unlockAchievement('archon_slayer');
        if (beatGuardians(s, ['catacombs', 'forges', 'void'])) this.unlockAchievement('triple_threat');
        if ((s.bossesDefeated || []).includes('tidemother')) this.unlockAchievement('tide_turner');
        if (beatGuardians(s, ['catacombs', 'forges', 'drowned', 'void'])) this.unlockAchievement('warden_breaker');
        if (bestiaryComplete(this.meta.bestiary)) this.unlockAchievement('bestiary_complete');
        if ((this.meta.lore || []).length >= LORE_DB.length) this.unlockAchievement('lore_keeper');
        if (this.relics && this.relics.length >= 5) this.unlockAchievement('relic_hoarder');
        if (this.talents && this.talents.length >= 5) this.unlockAchievement('talented');
        if (this.player && this.player.gold >= 500) this.unlockAchievement('rich_archon');
        if ((s.totalSoulsEarned || 0) >= 100) this.unlockAchievement('soul_collector');
        if ((s.totalKills || 0) >= 100) this.unlockAchievement('century_club');
        if ((s.mimicKills || 0) >= 1) this.unlockAchievement('mimic_hunter');
        if ((s.vaultChestsOpened || 0) >= 1) this.unlockAchievement('vault_breaker');
        if ((s.gambleJackpots || 0) >= 1) this.unlockAchievement('high_roller');
        if ((s.phoenixSaves || 0) >= 1) this.unlockAchievement('phoenix_reborn');
        if ((s.dailyCompletions || 0) >= 3) this.unlockAchievement('daily_devotee');
        if (s.speedDepth5Ms !== undefined && s.speedDepth5Ms < 180000) this.unlockAchievement('speed_descent');
        if (s.bossRushCleared) this.unlockAchievement('boss_rush_champion');
        if ((s.bestWave || 0) >= 10) this.unlockAchievement('wave_survivor');
        if (this.allies && this.allies.length >= 2) this.unlockAchievement('not_alone');
        if (this.companions && this.companions().length >= 3) {
            if (this.companions().length > (s.maxCompanions || 0)) {
                s.maxCompanions = this.companions().length;
                this.meta.stats = s;
                this.saveMeta();
            }
            this.unlockAchievement('full_pack');
        }
        if ((s.maxAscension || 0) >= 3) this.unlockAchievement('ascendant');
        if (this.activeMutators && this.activeMutators.length >= 3) this.unlockAchievement('masochist');
        if ((this.meta.titles || []).length >= TRIALS_DB.length) this.unlockAchievement('trial_master');
        if ((s.reactionsTriggered || 0) >= 1) this.unlockAchievement('elemental_alchemist');
        if ((s.maxWeaponUpgrade || 0) >= 5) this.unlockAchievement('master_smith');
        if ((s.blackMarketPacts || 0) >= 1) this.unlockAchievement('dark_bargain');
        if (Object.values(this.meta.companions || {}).some(c => c && bondHearts(c.bondXp || 0) >= 5)) this.unlockAchievement('soulbound_friend');
    },

    // Progress for the Codex achievement list (unlocked ones show their date instead).
    getAchievementStatus() {
        const unlocked = this.meta.achievements || {};
        return ACHIEVEMENTS_DB.map(a => ({ ...a, unlockedAt: unlocked[a.id] || null }));
    },

    showTutorialTip(key, msg) {
        if (!this.settings || !this.settings.showTutorialTips) return;
        if (!this.meta.tutorialsSeen) this.meta.tutorialsSeen = [];
        if (this.meta.tutorialsSeen.includes(key)) return;
        this.meta.tutorialsSeen.push(key);
        this.saveMeta();
        this.showLoreToast(`💡 Tip: ${msg}`);
    },

    checkStoryBeat() {
        if (!this.settings.storyMode || this.dailyMode || this.bossRushMode || this.endlessMode || this.trialMode) return;
        if (this.ui && this.ui.hasModal('howToPlay')) return;
        const beat = STORY_BEATS.find(b => b.depth === this.level);
        if (!beat) return;
        if (!this.meta.stats) this.meta.stats = {};
        if (!this.meta.stats.storyBeatsSeen) this.meta.stats.storyBeatsSeen = [];
        if (this.meta.stats.storyBeatsSeen.includes(this.level)) return;
        this.meta.stats.storyBeatsSeen.push(this.level);
        this.saveMeta();
        this.showLoreToast(beat.text);
    },

    formatTime(ms) {
        const s = Math.floor((ms || 0) / 1000);
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    },

    getOwnedSkills() { return (this.meta && this.meta.skills) || {}; },

    setLastLoadout(cls, loadout) {
        if (!this.meta.lastLoadout) this.meta.lastLoadout = {};
        this.meta.lastLoadout[cls] = { passive: loadout.passive, actives: (loadout.actives || []).slice(0, 3) };
        this.saveMeta();
    },

    // Loadout preset: softly biases future talent drafts for this class toward this run's picks.
    saveLoadoutPreset() {
        if (!this.player) return;
        if (!this.meta.loadoutPresets) this.meta.loadoutPresets = {};
        this.meta.loadoutPresets[this.player.classType] = { talents: this.talents.slice(), relics: this.relics.slice(), savedAt: Date.now() };
        this.saveMeta();
        this.ui.toast(`⭐ Build preset saved for ${this.player.classType}. Future talent drafts will lean toward these picks.`);
    },

    // Renders a shareable run summary to an off-screen canvas and downloads it as a PNG.
    exportBuildCard() {
        if (!this.player) return;
        const c = document.createElement('canvas');
        c.width = 800; c.height = 450;
        const ctx = c.getContext('2d');

        const grad = ctx.createLinearGradient(0, 0, 0, 450);
        grad.addColorStop(0, '#131a2c'); grad.addColorStop(1, '#090d16');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 800, 450);
        const classColor = this.getPlayerRenderColor();
        ctx.strokeStyle = classColor; ctx.lineWidth = 4; ctx.strokeRect(10, 10, 780, 430);

        ctx.fillStyle = '#f8fafc'; ctx.font = '700 32px "Chakra Petch", Arial, sans-serif';
        ctx.fillText("ARCHON'S DESCENT", 40, 58);

        ctx.fillStyle = classColor; ctx.font = '700 24px "Chakra Petch", Arial, sans-serif';
        const title = this.meta.activeTitle ? ` "${this.meta.activeTitle}"` : '';
        ctx.fillText(`${this.player.classType.toUpperCase()}${title} — Level ${this.player.lvl}`, 40, 98);

        ctx.fillStyle = '#cbd5e1'; ctx.font = '17px "Chakra Petch", Arial, sans-serif';
        let y = 138;
        const depthLine = this.endlessMode ? `Wave reached: ${this.endlessWave}`
            : this.bossRushMode ? `Boss Rush${this.ascensionTier > 0 ? ` (Ascension ${this.ascensionTier})` : ''}`
            : `Depth reached: B${String(this.level).padStart(2, '0')}`;
        [depthLine,
         `Time: ${this.formatTime(this.runStats ? this.runStats.activeMs : 0)}`,
         `Kills: ${this.runStats ? this.runStats.kills : 0}`,
         `Gold: ${this.player.gold}`
        ].forEach(line => { ctx.fillText(line, 40, y); y += 26; });

        y += 14;
        ctx.fillStyle = '#eab308'; ctx.font = '700 17px "Chakra Petch", Arial, sans-serif';
        ctx.fillText('Equipped gear', 40, y); y += 24;
        ctx.fillStyle = '#cbd5e1'; ctx.font = '15px "Chakra Petch", Arial, sans-serif';
        ['weapon', 'armor', 'shield', 'accessory'].forEach(slot => {
            const it = this.equipped[slot];
            ctx.fillText(`${slot}: ${it ? `${it.name} (${it.rarity})` : '—'}`, 40, y);
            y += 21;
        });

        ctx.fillStyle = '#a855f7'; ctx.font = '700 17px "Chakra Petch", Arial, sans-serif';
        ctx.fillText(`Relics (${this.relics.length})`, 430, 138);
        ctx.fillStyle = '#cbd5e1'; ctx.font = '15px "Chakra Petch", Arial, sans-serif';
        let ry = 164;
        if (this.relics.length === 0) {
            ctx.fillText('None found this run.', 430, ry);
        } else {
            this.relics.slice(0, 11).forEach(id => {
                const r = RELIC_POOL.find(x => x.id === id);
                if (r) { ctx.fillText(`${r.icon} ${r.name}`, 430, ry); ry += 21; }
            });
        }

        ctx.fillStyle = '#64748b'; ctx.font = '13px "Chakra Petch", Arial, sans-serif';
        ctx.fillText(new Date().toLocaleDateString(), 40, 425);

        const link = document.createElement('a');
        link.download = `archons-descent-${this.player.classType}-${Date.now()}.png`;
        link.href = c.toDataURL('image/png');
        link.click();
    },
};
