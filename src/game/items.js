import { CLASS_INFO } from './data.js';
import { MERCHANT_BARKS, UNIQUE_ITEMS_DB, WEAPON_TRAITS, RELIC_POOL, CLASS_TALENTS, TALENT_SYNERGIES, RELIC_SYNERGIES, LORE_DB, BASE_TALENTS, TALENT_DEFS } from './data.js';
import { sfx } from './audio.js';
import { derivePlayerStats, xpToNext, MAX_LEVEL, gearStatBonus, GEAR_RARITY_MULT, scaleEnemy } from './progression.js';
import { SKILL_TUNING } from './data.js';
import { COMPANION_DB, FOOD_DB, COMPANION_LEVEL_CAP } from './companionData.js';
import { COMPANION_GEAR, gearTier, beastmasterPrice } from './companionGearData.js';
import { ARSENAL_DB, arsenalFor, armoryPrice, arsenalStatAtDepth } from './arsenalData.js';
import { ENCHANTS, ENCHANT_MAP, MAX_WEAPON_UPGRADE, UPGRADE_ATK_STEP, upgradeCost, weaponDisplayName, skillSwapCost } from './anvilData.js';
import {
    SUPPLY_MAP, BEASTMASTER_SUPPLIES, BEASTMASTER_SUPPLY_MAP, COLLAR_MAP,
    BLACK_MARKET_MAP, BLACK_MARKET_BARKS, LUCK_DURATION,
    rerollCost, treatXp, shopRng, pickSeeded, pickSupplies, pickCollars, pickBlackMarket
} from './merchantData.js';
import { SKILL_DB, skillsForClass, ownedTier } from './skillData.js';

export const itemMethods = {
    // [old] 
    checkLevelUp() {
        // Don't cover a boss's bomb death with the talent picker; resumes when it's removed
        if (this.enemies.some(e => e.isBoss && e.dying)) { this.levelUpDeferred = true; return; }
        let gained = 0;
        while (this.player.lvl < MAX_LEVEL && this.player.xp >= this.player.xpNeeded) {
            this.player.xp -= this.player.xpNeeded;
            this.player.lvl++;
            this.player.xpNeeded = this.player.lvl >= MAX_LEVEL ? xpToNext(MAX_LEVEL - 1) : xpToNext(this.player.lvl);
            this.refreshPlayerStats();
            if (!this.canPlayerHeal || this.canPlayerHeal()) this.player.hp = this.player.maxHp;
            this.player.mp = this.player.maxMp;
            this.logMessage(`LEVEL UP! You reached Level ${this.player.lvl}!`, 'log-level');
            // Owed talent picks live on the player so they are autosaved and survive a closed tab
            this.player.pendingTalents = (this.player.pendingTalents || 0) + 1;
            gained++;
        }
        // At the cap the bar stays full; extra XP is simply not counted
        if (this.player.lvl >= MAX_LEVEL) this.player.xp = this.player.xpNeeded;
        if (gained > 0) {
            sfx.playLevelUp();
            this.spawnLevelUpParticles();
            this.levelUpAnim = { timer: 0, phase: 'zoom' };
            this.emitHud();
            const owner = this.player;
            setTimeout(() => { if (this.player === owner) this.openTalentDraft(); }, 900);
        }
    },

    openTalentDraft() {
        if (!this.player || this.player.hp <= 0 || this.gameOverHandled) return;
        if (!(this.player.pendingTalents > 0) || this.ui.hasModal('talent')) return;
        const pool = BASE_TALENTS.slice();
        const classTalent = CLASS_TALENTS[this.player.classType];
        if (classTalent) pool.push(classTalent);

        // A saved loadout preset softly biases (never forces) the draft toward those picks
        const preset = this.meta.loadoutPresets && this.meta.loadoutPresets[this.player.classType];
        const presetIds = preset ? preset.talents : [];
        const weighted = [];
        pool.filter(t => !this.talents.includes(t.id)).forEach(t => {
            const weight = presetIds.includes(t.id) ? 3 : 1;
            for (let i = 0; i < weight; i++) weighted.push(t);
        });
        for (let i = weighted.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [weighted[i], weighted[j]] = [weighted[j], weighted[i]];
        }
        const shuffled = weighted;
        const choices = [];
        for (const t of shuffled) {
            if (choices.length >= 3) break;
            if (!choices.includes(t)) choices.push(t);
        }
        if (choices.length === 0) { this.player.pendingTalents = 0; return; } // every talent already owned

        this.ui.openModal('talent', {
            lvl: this.player.lvl,
            choices: choices.map(c => {
                const synergyId = TALENT_SYNERGIES[c.id];
                const synergy = synergyId && RELIC_POOL.find(r => r.id === synergyId);
                return {
                    ...c,
                    classTalent: !!(classTalent && classTalent.id === c.id),
                    preset: presetIds.includes(c.id),
                    synergy: synergy ? { name: synergy.name, icon: synergy.icon, owned: this.relics.includes(synergy.id) } : null,
                };
            }),
        });
    },

    pickTalent(id) {
        const t = TALENT_DEFS[id];
        if (!t || this.talents.includes(id)) return;
        this.ui.closeModal('talent');
        this.player.pendingTalents = Math.max(0, (this.player.pendingTalents || 0) - 1);
        this.applyTalent(t);
        this.saveAutosave();
        if (this.player.pendingTalents > 0) {
            const owner = this.player;
            setTimeout(() => { if (this.player === owner) this.openTalentDraft(); }, 350);
        }
    },

    // [old] 
    applyTalent(talent) {
        this.talents.push(talent.id);
        this.applyStatTalent(talent.id, true);
        this.logMessage(`Acquired Talent: ${talent.name}`, 'log-level');
        this.updateStatsUI();
        this.checkAchievements();
    },

    hasCursedItem(id) {
        return !!(this.cursedItems && this.cursedItems.includes(id));
    },

    canPlayerHeal() {
        return !this.hasCursedItem('blood_oath');
    },

    ensureConsumables() {
        if (!this.player) return { bomb: 0, teleport_scroll: 0, revive_token: 0 };
        if (!this.player.consumables) this.player.consumables = { bomb: 0, teleport_scroll: 0, revive_token: 0 };
        return this.player.consumables;
    },

    shopSeedBase() {
        return this.dailyMode ? (this.dailySeed || 1337) : (this.runSeed || 1337);
    },

    buildShopOffer(rerollCount = 0) {
        const seed = this.shopSeedBase();
        const owned = this.meta.companionGear || {};
        const allGear = Object.values(COMPANION_GEAR);
        const gear = [];
        this.companions().forEach((c, idx) => {
            const weapons = allGear
                .filter(g => g.companion === c.cid && g.slot === 'weapon' && (owned[g.id] || 0) > 0)
                .map(g => g.id);
            const armors = allGear
                .filter(g => g.companion === c.cid && g.slot === 'armor' && (owned[g.id] || 0) > 0)
                .map(g => g.id);
            if (weapons.length > 0) {
                gear.push(...pickSeeded(weapons, 1, shopRng(seed, this.level, rerollCount, 30 + idx * 2)));
            }
            if (armors.length > 0) {
                gear.push(...pickSeeded(armors, 1, shopRng(seed, this.level, rerollCount, 31 + idx * 2)));
            }
        });
        const cls = this.player ? this.player.classType : null;
        const ownedArsenal = arsenalFor(cls)
            .filter(a => ((this.meta.arsenal || {})[a.id] || 0) > 0)
            .map(a => a.id);
        return {
            level: this.level,
            rerollCount,
            supplies: pickSupplies(seed, this.level, rerollCount, 4),
            gear,
            collars: pickCollars(seed, this.level, rerollCount, 2),
            arsenal: pickSeeded(ownedArsenal, 2, shopRng(seed, this.level, rerollCount, 4))
        };
    },

    // The Merchant's rotating shelves for this floor: seeded from runSeed/dailySeed + level + rerollCount
    // (never touches Math.random so the daily dungeon stream is untouched), stored in the run save.
    getShopOffer() {
        if (this.shopOffer && this.shopOffer.level === this.level) return this.shopOffer;
        this.shopOffer = this.buildShopOffer(0);
        return this.shopOffer;
    },

    rerollShop() {
        const offer = this.getShopOffer();
        const count = offer.rerollCount || 0;
        const cost = rerollCost(count);
        if (this.player.gold < cost) {
            sfx.playHurt();
            return { ok: false, message: `You need ${cost - this.player.gold} more gold to reroll.` };
        }
        this.player.gold -= cost;
        this.shopOffer = this.buildShopOffer(count + 1);
        sfx.playLoot();
        this.logMessage(`Rerolled Merchant shelves for ${cost} gold.`, 'log-system');
        this.emitHud();
        this.saveAutosave();
        return { ok: true, message: `Merchant restocks the shelves (-${cost}g).` };
    },

    getShopStock() {
        const offer = this.getShopOffer();
        const seed = this.shopSeedBase();
        const rerolls = offer.rerollCount || 0;
        const standing = this.companions().filter(c => !c.down);
        const avgLv = standing.length ? standing.reduce((s, c) => s + (c.level || 1), 0) / standing.length : 1;
        const supplyXp = treatXp(avgLv, 0.55);
        const beastXp = treatXp(avgLv, 0.65);

        const supplyIds = Array.isArray(offer.supplies) ? offer.supplies : pickSupplies(seed, this.level, rerolls, 4);
        const oathBlocksHeal = !this.canPlayerHeal();
        const allStandingCapped = standing.length > 0 && standing.every(c => (c.level || 1) >= COMPANION_LEVEL_CAP);
        const allStandingMaxAff = standing.length > 0 && standing.every(c => (c.affection || 0) >= 100);
        const supplies = supplyIds.map(id => {
            const def = SUPPLY_MAP[id];
            if (!def) return null;
            if (id === 'pot_hp' && oathBlocksHeal) {
                return { ...def, desc: 'Forbidden by Blood Oath (cannot heal).', disabled: true, disabledLabel: 'Blocked' };
            }
            if (id === 'treat') {
                return allStandingCapped
                    ? { ...def, desc: `All standing companions are at max level (Lv ${COMPANION_LEVEL_CAP}).`, disabled: true, disabledLabel: 'Max Lv' }
                    : { ...def, desc: `Grants standing companions ${supplyXp} XP.` };
            }
            return { ...def };
        }).filter(Boolean);

        const foodIds = ['trail_ration'];
        for (const c of this.companions()) {
            const fav = COMPANION_DB[c.cid] && COMPANION_DB[c.cid].favouriteFood;
            if (fav && FOOD_DB[fav] && !foodIds.includes(fav)) foodIds.push(fav);
        }
        const foods = foodIds.map(id => FOOD_DB[id]).map(f => ({ id: f.id, name: f.name, desc: 'Feeds your whole party. Favourites count double.', price: f.price, icon: f.icon, kind: 'food' }));

        const ownedGear = this.meta.companionGear || {};
        const partyCompanions = this.companions();
        const gear = (offer.gear || []).map(id => {
            const g = COMPANION_GEAR[id];
            if (!g) return null;
            const tier = ownedGear[id] || 0;
            const t = tier > 0 && gearTier(g, tier);
            const wearer = partyCompanions.find(c => c.cid === g.companion);
            const worn = !!(wearer && wearer.gear && wearer.gear[g.slot] && wearer.gear[g.slot].id === id && wearer.gear[g.slot].tier === tier);
            return t ? {
                id,
                name: g.name,
                desc: `${COMPANION_DB[g.companion].name} ${g.slot}, Tier ${tier}. ${t.text}`,
                price: beastmasterPrice(tier),
                icon: g.icon,
                kind: 'gear',
                companion: g.companion,
                slot: g.slot,
                tier,
                equipped: worn
            } : null;
        }).filter(Boolean);

        const allGearDefs = Object.values(COMPANION_GEAR);
        const gearByCompanion = partyCompanions.map(c => {
            const slotInfo = (slot) => {
                const eq = c.gear && c.gear[slot];
                const def = eq && COMPANION_GEAR[eq.id];
                const t = def && eq.tier > 0 && gearTier(def, eq.tier);
                return t ? {
                    id: def.id,
                    name: def.name,
                    icon: def.icon,
                    tier: eq.tier,
                    slot,
                    text: t.text,
                } : null;
            };
            const hasUnlocked = allGearDefs.some(g => g.companion === c.cid && (ownedGear[g.id] || 0) > 0);
            return {
                cid: c.cid,
                name: c.name,
                icon: c.icon,
                down: !!c.down,
                hasUnlocked,
                equipped: {
                    weapon: slotInfo('weapon'),
                    armor: slotInfo('armor'),
                },
                offers: gear.filter(it => it.companion === c.cid),
            };
        });

        const collarIds = Array.isArray(offer.collars) ? offer.collars : pickCollars(seed, this.level, rerolls, 2);
        const collars = collarIds.map(id => {
            const col = COLLAR_MAP[id];
            return col ? { ...col, kind: 'collar' } : null;
        }).filter(Boolean);

        const beastmasterSupplies = BEASTMASTER_SUPPLIES.map(s => {
            if (s.id !== 'beast_treat') return { ...s };
            if (allStandingCapped && allStandingMaxAff) {
                return { ...s, desc: `All standing companions are at max level (Lv ${COMPANION_LEVEL_CAP}) and max affection.`, disabled: true, disabledLabel: 'Maxed' };
            }
            if (allStandingCapped) {
                return { ...s, desc: `Companions are at Lv ${COMPANION_LEVEL_CAP} cap; grants +10 affection only.` };
            }
            return { ...s, desc: `Grants standing companions ${beastXp} XP and +10 affection.` };
        });

        const arsenal = (offer.arsenal || []).map(id => {
            const a = ARSENAL_DB[id];
            const tier = (this.meta.arsenal || {})[id] || 0;
            const t = a && tier > 0 && a.tiers[tier - 1];
            if (!t) return null;
            const scaled = arsenalStatAtDepth(t.statBonus, this.level, a.slot);
            const statLabel = a.slot === 'shield' ? 'DEF' : 'ATK';
            const scaleNote = scaled > t.statBonus ? ` (+${scaled} ${statLabel} at B${String(this.level).padStart(2, '0')})` : '';
            const cur = this.equipped && this.equipped[a.slot];
            const worn = !!(cur && cur.arsenalId === id && cur.arsenalTier === tier);
            return { id, name: a.name, desc: `Tier ${tier}${scaleNote}. ${t.text}`, price: armoryPrice(tier), icon: a.icon, kind: 'arsenal', slot: a.slot, tier, equipped: worn };
        }).filter(Boolean);

        // The hero's Armory slots: what is worn now (from any source) and whether the Hub has unlocked any class arsenal.
        const cls = this.player ? this.player.classType : null;
        const heroSlot = (slot) => {
            const it = this.equipped && this.equipped[slot];
            if (!it) return null;
            const stat = slot === 'shield' ? 'DEF' : 'ATK';
            const tierNote = it.arsenalTier ? `Tier ${it.arsenalTier}. ` : '';
            return { id: it.arsenalId || it.id, name: it.name, icon: it.icon, tier: it.arsenalTier || 0, slot, text: `${tierNote}+${it.statBonus || 0} ${stat}.` };
        };
        const heroGear = {
            cls,
            name: (cls && CLASS_INFO[cls] && CLASS_INFO[cls].name) || 'Hero',
            hasUnlocked: !!cls && arsenalFor(cls).some(a => ((this.meta.arsenal || {})[a.id] || 0) > 0),
            equipped: { weapon: heroSlot('weapon'), shield: heroSlot('shield') },
        };

        const revives = this.getRevives().map(r => ({ id: `revive_${r.cid}`, name: `Revive ${r.name}`, desc: `Level ${r.level}. Returns at half health.`, price: r.price, icon: r.icon, kind: 'revive' }));
        const party = this.companions().map(c => ({
            cid: c.cid, name: c.name, icon: c.icon, down: !!c.down,
            collar: c.gear && c.gear.collar ? { ...c.gear.collar } : null
        }));
        return {
            supplies, foods, gear, gearByCompanion, collars, beastmasterSupplies, arsenal, heroGear, revives, party,
            rerollCost: rerollCost(rerolls), rerollCount: rerolls
        };
    },

    openShop() {
        this.getShopOffer();
        this.emitHud();
        this.ui.openModal('shop', { bark: MERCHANT_BARKS[Math.floor(Math.random() * MERCHANT_BARKS.length)] });
    },

    buyShopItem(id, targetCid = null) {
        const stock = this.getShopStock();
        const it = [
            ...stock.supplies, ...stock.foods, ...stock.gear, ...stock.collars,
            ...stock.beastmasterSupplies, ...stock.arsenal, ...stock.revives
        ].find(x => x.id === id);
        if (!it) return { ok: false, message: 'That item is sold out.' };
        if (it.equipped) return { ok: false, message: 'Already equipped.' };
        const refuse = (message) => { sfx.playHurt(); return { ok: false, message }; };
        if (id === 'pot_hp' && !this.canPlayerHeal()) return refuse('Blood Oath forbids Health Potions.');
        if (this.player.gold < it.price) {
            return refuse(`You need ${it.price - this.player.gold} more gold.`);
        }
        let msg = `Bought ${it.name}.`;
        if (it.kind === 'revive') {
            return this.reviveCompanion(id.slice('revive_'.length)); // takes its own gold, only on success
        } else if (it.kind === 'food') {
            const res = this.feedParty(id);
            if (!res.ok) return res;
            msg = res.message;
        } else if (it.kind === 'gear') {
            const g = COMPANION_GEAR[id];
            const c = this.companions().find(x => x.cid === g.companion);
            if (!c) return refuse(`${COMPANION_DB[g.companion].name} is not in your party.`);
            c.gear = { ...c.gear, [g.slot]: { id, tier: (this.meta.companionGear || {})[id] } };
            this.refreshCompanionStats(c);
            msg = `${c.name} equips ${g.name}.`;
        } else if (it.kind === 'collar') {
            const col = COLLAR_MAP[id];
            const list = this.companions();
            const wearsSame = (x) => !!(x.gear && x.gear.collar && x.gear.collar.id === col.id && (!col.enchant || x.gear.collar.enchant === col.enchant));
            const c = targetCid
                ? list.find(x => x.cid === targetCid)
                : (list.find(x => !wearsSame(x)) || list[0]);
            if (!c) return refuse('You have no companions in your party.');
            const prev = (c.gear && c.gear.collar) || null;
            if (wearsSame(c)) {
                return refuse(`${c.name} already wears ${col.name}.`);
            }
            const nextCollar = {
                id: col.id,
                name: col.name,
                icon: col.icon,
                ...(col.stats ? { stats: { ...col.stats } } : {}),
                ...(col.gaugePct ? { gaugePct: col.gaugePct } : {}),
                ...(col.procBonus ? { procBonus: col.procBonus } : {}),
                enchant: col.enchant || (prev && prev.enchant) || null
            };
            c.gear = { ...(c.gear || {}), collar: nextCollar };
            this.refreshCompanionStats(c);
            msg = `${c.name} equips ${col.name}.`;
        } else if (it.kind === 'arsenal') {
            const a = ARSENAL_DB[id];
            const current = this.equipped[a.slot] || null;
            // Auto-equip: the worn item goes to the bag, so it needs a free bag slot.
            if (current && !this.inventory.includes(null)) return refuse(`Your bag is full. Make room for your ${current.name} first.`);
            const tier = (this.meta.arsenal || {})[id];
            const t = a.tiers[tier - 1];
            const statBonus = arsenalStatAtDepth(t.statBonus, this.level, a.slot);
            const item = { id: `it_${Math.random().toString(36).substr(2, 9)}`, name: a.name, type: a.slot, rarity: 'epic', statBonus, icon: a.icon, arsenalId: id, arsenalTier: tier };
            if (t.enchant) item.enchant = t.enchant;
            if (t.uniqueEffect) item.uniqueEffect = t.uniqueEffect;
            if (t.skillMod) item.arsenalSkillMod = t.skillMod;
            if (t.onKill) item.arsenalOnKill = t.onKill;
            this.equipped[a.slot] = item;
            if (current) this.addItemToInventory(current);
            this.updateInventoryUI(); this.updateStatsUI(); this.updateFOV();
            msg = current ? `Equipped ${a.name}. Your ${current.name} went to your bag.` : `Equipped ${a.name}.`;
        } else if (id === 'treat' || id === 'beast_treat') {
            const standing = this.companions().filter(c => !c.down);
            if (standing.length === 0) return refuse('No standing companion to enjoy a treat.');
            const allCapped = standing.every(c => (c.level || 1) >= COMPANION_LEVEL_CAP);
            const allMaxAff = standing.every(c => (c.affection || 0) >= 100);
            if (id === 'treat' && allCapped) return refuse('Every standing companion is already at max level.');
            if (id === 'beast_treat' && allCapped && allMaxAff) return refuse('Every standing companion is already at max level and affection.');
            const avgLv = standing.reduce((s, c) => s + (c.level || 1), 0) / standing.length;
            const xp = treatXp(avgLv, id === 'beast_treat' ? 0.65 : 0.55);
            if (!allCapped) this.grantCompanionXp(xp);
            if (id === 'beast_treat') {
                for (const c of standing) {
                    c.affection = Math.min(100, (c.affection || 0) + 10);
                    this.refreshCompanionStats(c);
                }
                msg = allCapped
                    ? 'Standing companions gain +10 affection (already at max level)!'
                    : `Standing companions gain ${xp} XP and +10 affection!`;
            } else {
                msg = `Standing companions gain ${xp} XP!`;
            }
        } else if (id === 'spiced_jerky') {
            const standing = this.companions().filter(c => !c.down);
            const canHeal = this.canPlayerHeal() && this.player.hp < this.player.maxHp;
            if (!canHeal && standing.length === 0) return refuse('Already at full health with no companions to share it.');
            let healed = 0;
            if (canHeal) healed = this.healPlayer(Math.ceil(this.player.maxHp * 0.3));
            for (const c of standing) {
                c.affection = Math.min(100, (c.affection || 0) + 20);
                this.refreshCompanionStats(c);
            }
            const parts = [];
            if (healed > 0) parts.push(`restored ${healed} HP`);
            if (standing.length > 0) parts.push('party +20 affection');
            msg = parts.length ? `Spiced Jerky: ${parts.join(', ')}.` : 'Shared Spiced Jerky with the party.';
        } else if (id === 'elixir_luck') {
            this.player.luckTurns = (this.player.luckTurns || 0) + LUCK_DURATION;
            msg = `Drank Elixir of Luck (+${LUCK_DURATION} turns).`;
        } else if (id === 'bomb' || id === 'teleport_scroll' || id === 'revive_token') {
            const cons = this.ensureConsumables();
            cons[id] = (cons[id] || 0) + 1;
            msg = `Stowed ${it.name} (now ${cons[id]}).`;
        } else {
            if (id === 'gear' && !this.inventory.includes(null)) return { ok: false, message: 'Your bag is full. Drop something first.' };
            if (id === 'pot_hp') this.player.potions.hp++;
            else if (id === 'pot_mp') this.player.potions.mp++;
            else if (id === 'gear') this.addItemToInventory(this.generateProceduralItem());
        }
        this.player.gold -= it.price;
        sfx.playLoot();
        this.logMessage(msg, 'log-system');
        this.emitHud();
        this.saveAutosave();
        return { ok: true, message: msg };
    },

    useConsumable(id) {
        if (!this.player || this.player.hp <= 0 || this.transition || this.paused || this.isMenuOverlayOpen()) return false;
        const cons = this.ensureConsumables();
        const def = SUPPLY_MAP[id] || BEASTMASTER_SUPPLY_MAP[id];
        if (!def || !(cons[id] > 0)) {
            this.logMessage(`No ${def ? def.name : 'supply'} remaining!`, 'log-system');
            return false;
        }
        const p = this.player;
        const leader = (this.getActiveLeader && this.getActiveLeader()) || p;
        const isCompLeader = leader !== p;
        if (id === 'bomb') {
            cons.bomb--;
            this.spellCast = null;
            p.freeShot = false;
            const raw = Math.max(20 + this.level * 4, Math.round(this.getPlayerAttack() * 1.6));
            let hits = 0;
            this.enemies.forEach(e => {
                if (e.dying || e.hp <= 0) return;
                if (Math.max(Math.abs(e.x - leader.x), Math.abs(e.y - leader.y)) <= 2 && this.hasClearLine(leader.x, leader.y, e.x, e.y)) {
                    const dmg = this.applyDamageToEnemy(e, raw);
                    e.hp -= dmg;
                    e.aware = true;
                    this.triggerHitFlash(e); this.resetGhostDelay(e);
                    this.triggerKnockback(e, leader.x, leader.y, 6);
                    this.spawnDamageNumber(e.x, e.y, `-${dmg}`, '#f97316');
                    hits++;
                }
            });
            const nearDestruct = (this.destructibles || []).filter(d =>
                Math.max(Math.abs(d.x - leader.x), Math.abs(d.y - leader.y)) <= 2 && this.hasClearLine(leader.x, leader.y, d.x, d.y)
            );
            for (const d of nearDestruct) {
                const idx = this.destructibles.indexOf(d);
                if (idx === -1) continue;
                // floor objects (pillars, braziers, plants) take the blast through their own rules
                if (this.hitFloorObject && this.hitFloorObject(d, this.player, { blast: true })) continue;
                this.destructibles.splice(idx, 1);
                this.map[d.y][d.x] = 1;
                if (d.type === 'barrel') this.explodeBarrel(d.x, d.y);
                else this.spawnShards(d.x, d.y, '#92400e');
            }
            for (let by = leader.y - 2; by <= leader.y + 2; by++) for (let bx = leader.x - 2; bx <= leader.x + 2; bx++) {
                if (this.map[by] && this.map[by][bx] === 23 && this.hasClearLine(leader.x, leader.y, bx, by)) this.blastTerrain(bx, by); // rubble
            }
            sfx.playExplosion();
            if (this.fxNova) this.fxNova(leader.x, leader.y, '#f97316', 2.4, 480);
            this.triggerCameraShake(10, 220);
            this.logMessage(hits > 0 ? `Alchemist Bomb blasts ${hits} ${hits === 1 ? 'foe' : 'foes'}!` : 'Alchemist Bomb detonates!', 'log-combat-player');
            this.checkEnemyDeaths();
            if (this.player.hp <= 0) { this.handleGameOver(); return true; }
            this.postTurnSystems();
            return true;
        }
        if (id === 'teleport_scroll') {
            const occupied = new Set();
            for (const e of this.enemies) if (!e.dying && e.hp > 0) occupied.add(`${e.x},${e.y}`);
            for (const c of this.chests || []) if (!c.opened) occupied.add(`${c.x},${c.y}`);
            for (const s of this.shrines || []) occupied.add(`${s.x},${s.y}`);
            for (const d of this.destructibles || []) occupied.add(`${d.x},${d.y}`);
            for (const a of this.allies || []) if (!(a.type === 'companion' && a.down)) occupied.add(`${a.x},${a.y}`);
            if (isCompLeader) occupied.add(`${p.x},${p.y}`);
            const reach = this.reachableTileSet(leader.x, leader.y); // never into a sealed vault or behind a locked door
            const far = [], mid = [], any = [];
            for (let y = 1; y < this.mapHeight - 1; y++) {
                for (let x = 1; x < this.mapWidth - 1; x++) {
                    if (this.map[y][x] !== 1) continue;
                    if (x === leader.x && y === leader.y) continue;
                    if (occupied.has(`${x},${y}`) || !reach.has(`${x},${y}`)) continue;
                    const dist = Math.hypot(x - leader.x, y - leader.y);
                    const cell = { x, y };
                    if (dist >= 6) far.push(cell);
                    else if (dist >= 3) mid.push(cell);
                    else any.push(cell);
                }
            }
            const pool = far.length ? far : (mid.length ? mid : any);
            if (pool.length === 0) {
                this.logMessage('Nowhere safe to teleport!', 'log-system');
                return false;
            }
            const dest = pool[Math.floor(Math.random() * pool.length)];
            cons.teleport_scroll--;
            this.spellCast = null;
            p.freeShot = false;
            leader.path = [];
            leader.x = dest.x; leader.y = dest.y;
            leader.visualX = dest.x; leader.visualY = dest.y;
            this.camX = null; this.camY = null;
            if (this.focusCamera) this.focusCamera({ immediate: true });
            if (this.partyMode !== 'search') {
                const others = this.companions().filter(c => !c.down && c !== leader);
                if (isCompLeader) others.unshift(p);
                if (others.length > 0 && this.placeCompanionsNear) this.placeCompanionsNear(others, leader);
            }
            sfx.playMagic();
            if (this.fxNova) this.fxNova(dest.x, dest.y, '#38bdf8', 1.8, 420);
            this.logMessage(isCompLeader ? `The Teleport Scroll flashes — ${leader.name} blinks across the floor!` : 'The Teleport Scroll flashes — you blink across the floor!', 'log-combat-magic');
            this.updateFOV();
            this.postTurnSystems();
            return true;
        }
        if (id === 'revive_token') {
            const target = this.companions().find(c => c.down);
            if (!target) {
                this.logMessage('No companion needs reviving!', 'log-system');
                return false;
            }
            cons.revive_token--;
            target.down = false;
            target.gauge = 0;
            target.statuses = [];
            this.refreshCompanionStats(target);
            target.hp = Math.max(1, Math.ceil(target.maxHp * 0.5));
            if (this.placeCompanionsNear) this.placeCompanionsNear([target], leader);
            else this.placeCompanionsNearPlayer([target]);
            sfx.playLevelUp();
            this.spawnLevelUpParticles();
            this.logMessage(`Revive Token! ${target.name} rises at half health.`, 'log-level');
            this.companionBark(target, 'revived');
            this.emitHud();
            this.saveAutosave();
            return true;
        }
        return false;
    },

    getBlackMarketOffer() {
        if (this.blackMarketOffer && this.blackMarketOffer.level === this.level) return this.blackMarketOffer;
        this.blackMarketOffer = {
            level: this.level,
            items: pickBlackMarket(this.shopSeedBase(), this.level, this.cursedItems || [], 3)
        };
        return this.blackMarketOffer;
    },

    getBlackMarketStock() {
        const offer = this.getBlackMarketOffer();
        return (offer.items || []).map(id => {
            const it = BLACK_MARKET_MAP[id];
            return it ? { ...it, owned: this.hasCursedItem(id) } : null;
        }).filter(Boolean);
    },

    openBlackMarket() {
        this.getBlackMarketOffer();
        this.emitHud();
        this.ui.openModal('blackMarket', { bark: BLACK_MARKET_BARKS[Math.floor(Math.random() * BLACK_MARKET_BARKS.length)] });
    },

    buyBlackMarketItem(id) {
        const stock = this.getBlackMarketStock();
        const it = stock.find(x => x.id === id);
        if (!it) return { ok: false, message: 'That bargain is not on the table.' };
        if (it.owned) return { ok: false, message: 'Already bound to you.' };
        if (this.player.gold < it.price) {
            sfx.playHurt();
            return { ok: false, message: `You need ${it.price - this.player.gold} more gold.` };
        }
        this.player.gold -= it.price;
        if (!this.cursedItems) this.cursedItems = [];
        this.cursedItems.push(id);
        if (id === 'shattered_crown') {
            this.addPlayerModifier({ id: 'curse_shattered_crown', stat: 'maxHp', type: 'pct', value: -35 });
        } else if (id === 'void_hourglass') {
            this.addPlayerModifier({ id: 'curse_void_hourglass', stat: 'maxMp', type: 'pct', value: 25 });
            if (this.refreshSkillCooldowns) this.refreshSkillCooldowns();
        } else if (id === 'alphas_bargain') {
            for (const c of this.companions()) this.refreshCompanionStats(c);
        } else {
            this.refreshPlayerStats();
        }
        if (this.meta) {
            if (!this.meta.stats) this.meta.stats = {};
            this.meta.stats.blackMarketPacts = (this.meta.stats.blackMarketPacts || 0) + 1;
            if (!this.meta.stats.pactsSealed) this.meta.stats.pactsSealed = {};
            this.meta.stats.pactsSealed[id] = (this.meta.stats.pactsSealed[id] || 0) + 1;
            if (this.saveMeta) this.saveMeta();
            if (this.checkAchievements) this.checkAchievements();
        }
        sfx.playMagic();
        this.logMessage(`Black Market pact sealed: ${it.name}!`, 'log-combat-magic');
        this.emitHud();
        this.saveAutosave();
        return { ok: true, message: `Sealed pact: ${it.name}.` };
    },

    getAnvilOptions() {
        const nextTier = { common: 'rare', rare: 'epic', epic: 'legendary' };
        let fuse = null;
        for (const t of ['common', 'rare', 'epic']) {
            if (this.inventory.filter(it => it && it.rarity === t && !it.arsenalId).length >= 3) { fuse = { from: t, to: nextTier[t] }; break; }
        }
        const weapon = this.equipped.weapon;
        const enchants = ENCHANTS.map(e => ({ ...e, active: !!(weapon && weapon.enchant === e.id) }));
        const lv = weapon ? (weapon.upgradeLevel || 0) : 0;
        const nextCost = weapon ? upgradeCost(lv) : null;
        const upgrade = weapon ? {
            name: weapon.name,
            nextName: nextCost !== null ? weaponDisplayName(weapon.name, lv + 1) : weapon.name,
            icon: weapon.icon,
            level: lv,
            max: MAX_WEAPON_UPGRADE,
            bonus: UPGRADE_ATK_STEP,
            cost: nextCost
        } : null;
        const collars = this.companions().map(c => ({
            cid: c.cid,
            name: c.name,
            icon: c.icon,
            collarName: (c.gear && c.gear.collar && c.gear.collar.name) || null,
            enchant: (c.gear && c.gear.collar && c.gear.collar.enchant) || null
        }));
        const cls = this.player ? this.player.classType : null;
        const loadout = this.loadout || { passive: null, actives: [null, null, null] };
        const isOwned = (s) => !!(s && (s.starter || ownedTier(this.meta, s.id) > 0));
        const ownedPassives = cls ? skillsForClass(cls, 'passive').filter(isOwned).map(s => ({ id: s.id, name: s.name, desc: s.desc })) : [];
        const ownedActives = cls ? skillsForClass(cls, 'active').filter(isOwned).map(s => ({ id: s.id, name: s.name, desc: s.desc })) : [];
        const skillSwap = {
            cost: skillSwapCost(this.skillSwapCount || 0),
            swaps: this.skillSwapCount || 0,
            slots: [
                {
                    slot: 'passive', label: 'Passive', kind: 'passive',
                    current: loadout.passive || null,
                    currentName: (loadout.passive && SKILL_DB[loadout.passive] && SKILL_DB[loadout.passive].name) || 'None',
                    locked: false,
                    candidates: ownedPassives.filter(s => s.id !== loadout.passive)
                },
                ...[0, 1, 2].map(i => {
                    const cur = (loadout.actives && loadout.actives[i]) || null;
                    return {
                        slot: i, label: `Skill ${i + 1}`, kind: 'active',
                        current: cur,
                        currentName: (cur && SKILL_DB[cur] && SKILL_DB[cur].name) || 'Empty',
                        locked: this.isSlotLocked ? this.isSlotLocked(i) : false,
                        unlock: this.getSlotUnlockLevel ? this.getSlotUnlockLevel(i) : 1,
                        candidates: ownedActives.filter(s => !(loadout.actives || []).includes(s.id))
                    };
                })
            ]
        };
        const revives = this.getRevives ? this.getRevives() : [];
        return { fuse, upgrade, enchants, collars, skillSwap, revives, weapon: weapon ? { name: weapon.name, icon: weapon.icon, enchant: weapon.enchant || null, upgradeLevel: lv } : null };
    },

    openAnvil() {
        this.emitHud();
        this.ui.openModal('anvil', {});
    },

    // [old] 
    craftUpgrade(fromTier, toTier) {
        // Armory (arsenal) items are never fuel for the fuse
        if (this.inventory.filter(it => it && it.rarity === fromTier && !it.arsenalId).length < 3) return;
        let removed = 0;
        for (let i = 0; i < this.inventory.length && removed < 3; i++) {
            if (this.inventory[i] && this.inventory[i].rarity === fromTier && !this.inventory[i].arsenalId) { this.inventory[i] = null; removed++; }
        }
        if (removed === 3) {
            const item = this.generateProceduralItem(toTier);
            this.addItemToInventory(item);
            sfx.playLevelUp();
            this.logMessage(`Forged a ${toTier.toUpperCase()} ${item.name}!`, 'log-loot');
            this.updateInventoryUI();
            this.saveAutosave();
            this.openAnvil();
        }
    },

    upgradeWeapon() {
        const w = this.equipped && this.equipped.weapon;
        if (!w) return { ok: false, message: 'Equip a weapon first.' };
        const lv = w.upgradeLevel || 0;
        const cost = upgradeCost(lv);
        if (cost === null) return { ok: false, message: 'Already at max upgrade (+5).' };
        if (this.player.gold < cost) {
            sfx.playHurt();
            return { ok: false, message: `You need ${cost - this.player.gold} more gold.` };
        }
        this.player.gold -= cost;
        w.upgradeLevel = lv + 1;
        w.statBonus = (w.statBonus || 0) + UPGRADE_ATK_STEP;
        w.name = weaponDisplayName(w.name, w.upgradeLevel);
        if (this.meta) {
            if (!this.meta.stats) this.meta.stats = {};
            if (w.upgradeLevel > (this.meta.stats.maxWeaponUpgrade || 0)) {
                this.meta.stats.maxWeaponUpgrade = w.upgradeLevel;
                if (this.saveMeta) this.saveMeta();
            }
            if (this.checkAchievements) this.checkAchievements();
        }
        sfx.playLevelUp();
        this.logMessage(`Upgraded weapon to ${w.name} (+${UPGRADE_ATK_STEP} ATK)!`, 'log-loot');
        this.refreshPlayerStats();
        this.updateInventoryUI();
        this.emitHud();
        this.saveAutosave();
        return { ok: true, message: `Upgraded to ${w.name}!` };
    },

    // [old] 
    enchantWeapon(type, cost) {
        const w = this.equipped && this.equipped.weapon;
        const enc = ENCHANT_MAP[type];
        if (!w) return { ok: false, message: 'Equip a weapon first.' };
        if (!enc) return { ok: false, message: 'Unknown enchant.' };
        const price = cost !== undefined ? cost : enc.cost;
        if (this.player.gold < price) {
            sfx.playHurt();
            this.logMessage('Not enough gold!', 'log-combat-enemy');
            return { ok: false, message: `You need ${price - this.player.gold} more gold.` };
        }
        this.player.gold -= price;
        w.enchant = type;
        sfx.playMagic();
        this.logMessage(`Enchanted ${w.name} with ${enc.name}!`, 'log-loot');
        this.updateStatsUI(); this.updateInventoryUI();
        this.emitHud();
        this.saveAutosave();
        return { ok: true, message: `Enchanted ${w.name} with ${enc.name}!` };
    },

    enchantCompanionCollar(cid, type, cost) {
        const c = this.companions().find(x => x.cid === cid);
        const enc = ENCHANT_MAP[type];
        if (!c) return { ok: false, message: 'Companion is not in your party.' };
        if (!enc) return { ok: false, message: 'Unknown enchant.' };
        if (c.gear && c.gear.collar && c.gear.collar.enchant === type) return { ok: false, message: `${enc.name} is already active.` };
        const price = cost !== undefined ? cost : enc.cost;
        if (this.player.gold < price) {
            sfx.playHurt();
            return { ok: false, message: `You need ${price - this.player.gold} more gold.` };
        }
        this.player.gold -= price;
        const prevCollar = (c.gear && c.gear.collar) || {};
        c.gear = { ...(c.gear || {}), collar: { ...prevCollar, enchant: type } };
        sfx.playMagic();
        this.logMessage(`Enchanted ${c.name}'s collar with ${enc.name}!`, 'log-loot');
        this.emitHud();
        this.saveAutosave();
        return { ok: true, message: `Enchanted ${c.name}'s collar with ${enc.name}!` };
    },

    anvilSwapSkill(slot, newSkillId) {
        const refuse = (message) => { sfx.playHurt(); return { ok: false, message }; };
        if (!this.player || !this.loadout) return refuse('No active run.');
        const s = SKILL_DB[newSkillId];
        if (!s) return refuse('Unknown skill.');
        if (s.cls !== this.player.classType) return refuse('That skill belongs to another class.');
        if (!s.starter && ownedTier(this.meta, newSkillId) <= 0) return refuse('You do not own that skill yet.');
        if (slot === 'passive') {
            if (s.kind !== 'passive') return refuse('Only a passive fits that slot.');
            if (this.loadout.passive === newSkillId) return refuse('Already equipped.');
        } else if (slot === 0 || slot === 1 || slot === 2) {
            if (s.kind !== 'active') return refuse('Only an active skill fits that slot.');
            if (this.isSlotLocked && this.isSlotLocked(slot)) return refuse(`Unlocks at level ${this.getSlotUnlockLevel(slot)}.`);
            if ((this.loadout.actives || []).includes(newSkillId)) return refuse('Already equipped in another slot.');
        } else {
            return refuse('Invalid skill slot.');
        }
        const cost = skillSwapCost(this.skillSwapCount || 0);
        if (this.player.gold < cost) return refuse(`You need ${cost - this.player.gold} more gold.`);
        this.player.gold -= cost;
        this.skillSwapCount = (this.skillSwapCount || 0) + 1;
        const tiers = {
            ...(this.loadout.tiers || {}),
            [newSkillId]: this.trialMode ? 1 : Math.max(1, ownedTier(this.meta, newSkillId) || 1)
        };
        if (slot === 'passive') {
            this.loadout = { ...this.loadout, passive: newSkillId, tiers };
        } else {
            const actives = (this.loadout.actives || [null, null, null]).slice();
            actives[slot] = newSkillId;
            this.loadout = { ...this.loadout, actives, tiers };
        }
        if (this.refreshSkillCooldowns) this.refreshSkillCooldowns();
        if (this.refreshPlayerStats) this.refreshPlayerStats();
        sfx.playMagic();
        this.logMessage(`Anvil Skill Swap: equipped ${s.name}!`, 'log-system');
        this.emitHud();
        this.saveAutosave();
        return { ok: true, message: `Equipped ${s.name}!` };
    },

    offerForgeSwap(shrineIndex, x, y) {
        const shrine = this.shrines[shrineIndex];
        if (shrine && !shrine.forgeOffer) {
            const pick = WEAPON_TRAITS[Math.floor(Math.random() * WEAPON_TRAITS.length)];
            shrine.forgeOffer = {
                id: `it_${Math.random().toString(36).substr(2, 9)}`,
                name: `Forge-Wrought Blade ${pick.suffixName}`,
                type: 'weapon', rarity: 'epic', statBonus: gearStatBonus(this.level, GEAR_RARITY_MULT.epic), icon: '🗡️', weaponTrait: pick.id
            };
        }
        const offer = { ...shrine.forgeOffer };
        const trait = WEAPON_TRAITS.find(t => t.id === offer.weaponTrait) || WEAPON_TRAITS[0];
        this.pendingForgeOffer = { offer, shrineIndex, x, y };
        this.ui.openModal('forge', {
            offer: { ...offer, traitDesc: trait.desc },
            current: this.equipped.weapon ? { ...this.equipped.weapon } : null,
        });
    },

    // [new] 
    acceptForgeSwap() {
        const pending = this.pendingForgeOffer;
        if (!pending) return;
        const old = this.equipped.weapon;
        this.equipped.weapon = pending.offer;
        if (old && !this.addItemToInventory(old)) {
            old.x = pending.x; old.y = pending.y; old.popZ = 0; old.popVz = 4 + Math.random() * 1.5;
            this.itemsOnGround.push(old);
        }
        this.player.forgeDamageBonus = 0.2;
        sfx.playLevelUp();
        this.spawnLevelUpParticles();
        this.logMessage(`Took the ${pending.offer.name}! +20% damage dealt for the rest of this run.`, 'log-loot');
        this.shrines.splice(pending.shrineIndex, 1);
        this.pendingForgeOffer = null;
        this.ui.closeModal('forge');
        this.updateInventoryUI(); this.updateStatsUI();
        this.saveAutosave();
    },

    // [new] 
    declineForgeSwap() {
        const pending = this.pendingForgeOffer;
        if (pending) this.shrines.splice(pending.shrineIndex, 1);
        this.pendingForgeOffer = null;
        this.ui.closeModal('forge');
        this.logMessage('You walk away from the forge unchanged.', 'log-system');
        this.saveAutosave();
    },

    // [old] 
    openChest(chestIdx) {
        const chest = this.chests[chestIdx];
        if (chest.mimic) {
            // The chest was never a chest
            this.chests.splice(chestIdx, 1);
            const m = scaleEnemy({ hp: 30, atk: 8, def: 0, xp: 60 }, this.level);
            const hp = Math.round(m.hp * 1.3); // a Mimic is a little tougher than the floor's usual enemy
            this.enemies.push({ x: chest.x, y: chest.y, visualX: chest.x, visualY: chest.y, name: 'Mimic', hp, maxHp: hp, atk: m.atk, def: m.def, xpReward: m.xp, icon: '😈', color: '#f59e0b', codexKey: 'mimic', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: hp, ghostDelay: 0, dying: false, deathTimer: 0 });
            sfx.playHurt();
            this.triggerCameraShake(10, 220);
            this.spawnShards(chest.x, chest.y, '#b45309');
            this.logMessage('The chest bares its teeth — a MIMIC!', 'log-combat-enemy');
            return;
        }
        chest.opened = true;
        sfx.playLoot();
        this.triggerCameraShake(6, 150);
        this.spawnGoldSparkles(chest.x, chest.y);
        if (chest.guaranteed === 'rare_plus') this.bumpStat('vaultChestsOpened', 1);
        const item = this.generateProceduralItem(chest.guaranteed || null);
        this.logMessage(`Discovered: ${item.name} (${item.rarity.toUpperCase()})!`, 'log-loot');
        const added = this.addItemToInventory(item);
        if (!added) { item.x = chest.x; item.y = chest.y; item.popZ = 0; item.popVz = 4.5; this.itemsOnGround.push(item); }

        // Rarely, a relic is hidden underneath the loot
        if (!chest.guaranteed && Math.random() < 0.07) {
            this.dropRelicAt(chest.x, chest.y);
            this.logMessage('A strange relic was hidden inside!', 'log-loot');
        }

        // 50% chance to also find a potion in chests
        if (Math.random() < 0.5) {
            const pType = Math.random() < 0.5 ? 'hp' : 'mp';
            this.player.potions[pType]++;
            this.logMessage(`Found a ${pType === 'hp' ? 'Health' : 'Mana'} Potion!`, 'log-loot');
            this.updateStatsUI();
        }
    },

    // [old] 
    dropLootAt(x, y, forcedRarity = null) {
        const item = this.generateProceduralItem(forcedRarity); item.x = x; item.y = y; item.popZ = 0; item.popVz = 4 + Math.random() * 1.5;
        this.itemsOnGround.push(item); this.spawnGoldSparkles(x, y);
    },

    // [old] 
    dropGoldAt(x, y, amount) {
        const relicBonus = (this.relics && this.relics.includes('scavenger')) ? 0.3 : 0;
        const luckMult = (this.player && this.player.luckTurns > 0) ? 1.35 : 1;
        const ledgerMult = (this.hasCursedItem && this.hasCursedItem('abyssal_ledger')) ? 2 : 1;
        const finalAmount = Math.floor(amount * (1 + this.hubRank('fortune') * 0.05 + relicBonus) * this.companionGoldMult() * luckMult * ledgerMult);
        this.itemsOnGround.push({ isGold: true, amount: finalAmount, x, y, icon: '🪙', name: 'Gold Coins', popZ: 0, popVz: 3.5 + Math.random() });
    },

    dropRelicAt(x, y) {
        const owned = this.relics.concat(this.itemsOnGround.filter(i => i.isRelic).map(i => i.relicId));
        const available = RELIC_POOL.filter(r => !owned.includes(r.id));
        if (available.length === 0) { this.dropGoldAt(x, y, 60 + this.level * 10); return; }
        const r = available[Math.floor(Math.random() * available.length)];
        // Rarely a relic arrives unidentified: you only learn what it is by picking it up
        const hidden = this.level >= 3 && Math.random() < 0.12;
        this.itemsOnGround.push({
            isRelic: true, relicId: r.id, unidentified: hidden,
            name: hidden ? 'Unidentified Relic' : r.name, icon: hidden ? '❓' : r.icon,
            x, y, popZ: 0, popVz: 4.5
        });
    },

    grantRelic(id, wasUnidentified = false) {
        const r = RELIC_POOL.find(rr => rr.id === id);
        if (!r || this.relics.includes(id)) return;
        this.relics.push(id);
        if (id === 'battle_rhythm') {
            this.refreshSkillCooldowns();
        }
        sfx.playLevelUp();
        this.spawnLevelUpParticles();
        this.logMessage(`RELIC: ${r.name} — ${r.desc}`, 'log-loot');
        this.showLoreToast(`${wasUnidentified ? '❓→ ' : ''}${r.icon} ${r.name} — ${r.desc}`);

        // Intentional relic pairs announce themselves the first time both are active
        if (!this.seenRelicSynergies) this.seenRelicSynergies = [];
        RELIC_SYNERGIES.forEach(syn => {
            const key = syn.pair.join('+');
            if (syn.pair.every(p => this.relics.includes(p)) && !this.seenRelicSynergies.includes(key)) {
                this.seenRelicSynergies.push(key);
                setTimeout(() => this.showLoreToast(syn.text), 1500);
            }
        });
        if (this.relics.length === 6) this.logMessage('Your relics resonate together — a visible aura surrounds you.', 'log-level');

        this.updateStatsUI();
        this.updateFOV();
        this.drawMinimap();
        this.checkAchievements();
    },

    // [old] 
    pickupItem(lootIdx) {
        const item = this.itemsOnGround[lootIdx];
        if (item.isGold) {
            // Cutpurse (Rogue passive): +25% gold
            if (this.hasPassive('cutpurse')) { item.amount = Math.round(item.amount * (1 + this.passiveValue('cutpurse', 0.25))); this.passiveSignal('cutpurse'); }
            this.player.gold += item.amount;
            sfx.playLoot();
            this.itemsOnGround.splice(lootIdx, 1);
            this.logMessage(`Picked up ${item.amount} Gold.`, 'log-loot');
            this.updateStatsUI();
            this.checkAchievements();
        } else if (item.isRelic) {
            this.itemsOnGround.splice(lootIdx, 1);
            this.grantRelic(item.relicId, !!item.unidentified);
        } else if (item.isLore) {
            this.itemsOnGround.splice(lootIdx, 1);
            sfx.playLoot();
            if (!this.meta.lore) this.meta.lore = [];
            if (!this.meta.lore.includes(item.loreIdx)) {
                this.meta.lore.push(item.loreIdx);
                this.saveMeta();
            }
            const xpGain = 10 + this.level * 2;
            this.logMessage(`Lore Scrap recovered. (+${this.grantXp(xpGain)} XP)`, 'log-level');
            this.showLoreToast(`📜 ${LORE_DB[item.loreIdx]}`);
            this.checkLevelUp();
            this.updateStatsUI();
        } else if (item.isKey) {
            this.player.keys = (this.player.keys || 0) + 1;
            sfx.playLoot();
            this.itemsOnGround.splice(lootIdx, 1);
            this.logMessage(`Picked up a ${item.name}.`, 'log-loot');
            this.updateStatsUI();
        } else {
            const added = this.addItemToInventory(item);
            if (added) {
                sfx.playLoot();
                this.itemsOnGround.splice(lootIdx, 1);
                this.logMessage(`Picked up: ${item.name}`, 'log-loot');
                if (item.uniqueId) {
                    this.spawnLevelUpParticles();
                    this.showLoreToast(`${item.icon} ${item.name} — "${item.lore}"`);
                }
            }
            return added;
        }
        return true;
    },

    // Collect everything lying on a tile in one step (gear only while the bag has room).
    pickupAllAt(x, y) {
        const pile = this.itemsOnGround.filter(i => i.x === x && i.y === y);
        let left = 0;
        for (const item of pile) {
            const idx = this.itemsOnGround.indexOf(item);
            if (idx !== -1 && !this.pickupItem(idx)) left++;
        }
        if (left > 0) this.logMessage(`Your bag is full — ${left} item${left > 1 ? 's' : ''} left on the ground.`, 'log-system');
    },

    // [old] 
    generateProceduralItem(forcedRarity = null) {
        const lucky = !forcedRarity && this.player && this.player.luckTurns > 0;
        const rarities = lucky
            ? [ { id: 'common', w: 0.25 }, { id: 'rare', w: 0.42 }, { id: 'epic', w: 0.24 }, { id: 'legendary', w: 0.09 } ]
            : [ { id: 'common', w: 0.60 }, { id: 'rare', w: 0.25 }, { id: 'epic', w: 0.12 }, { id: 'legendary', w: 0.03 } ];
        let pool = rarities;
        if (forcedRarity === 'rare_plus') pool = rarities.filter(r => r.id !== 'common');
        else if (forcedRarity && rarities.some(r => r.id === forcedRarity)) pool = [{ id: forcedRarity, w: 1 }];
        const totalW = pool.reduce((s, r) => s + r.w, 0);
        let rRoll = Math.random() * totalW; let rarity = pool[0]; let accWeight = 0;
        for (const r of pool) { accWeight += r.w; if (rRoll <= accWeight) { rarity = r; break; } }

        // Rarely, a legendary roll produces a hand-authored unique instead of a procedural item
        if (rarity.id === 'legendary' && Math.random() < 0.2) {
            const owned = new Set([...this.inventory, ...Object.values(this.equipped)].filter(Boolean).map(it => it.uniqueId).filter(Boolean));
            const available = UNIQUE_ITEMS_DB.filter(u => !owned.has(u.id));
            if (available.length > 0) {
                const u = available[Math.floor(Math.random() * available.length)];
                const bonus = u.type === 'accessory' ? u.statBonus + Math.floor(this.level * 0.5) : u.statBonus + gearStatBonus(this.level, 1);
                return { id: `unique_${u.id}_${Date.now()}`, uniqueId: u.id, name: u.name, type: u.type, rarity: 'legendary', statBonus: bonus, icon: u.icon, uniqueEffect: u.uniqueEffect, lore: u.lore };
            }
        }

        const types = ['weapon', 'armor', 'shield', 'accessory'];
        const type = types[Math.floor(Math.random() * types.length)];
        const prefixes = { common: ['Worn', 'Plain'], rare: ['Polished', 'Steadfast'], epic: ['Shadowed', 'Eldritch'], legendary: ['Archon\'s', 'Voidbound'] };
        const suffixes = { weapon: ['Blade', 'Axe', 'Staff'], armor: ['Plate', 'Robe'], shield: ['Aegis', 'Ward'], accessory: ['Ring', 'Amulet'] };
        const icons = { weapon: '🗡️', armor: '👕', shield: '🛡️', accessory: '💍' };

        const name = `${prefixes[rarity.id][Math.floor(Math.random() * prefixes[rarity.id].length)]} ${suffixes[type][Math.floor(Math.random() * suffixes[type].length)]}`;
        let mult = rarity.id === 'rare' ? 2 : rarity.id === 'epic' ? 4 : rarity.id === 'legendary' ? 8 : 1;
        // Accessories only feed sight radius (statBonus / 2), so they keep their small classic roll.
        // Everything else scales with depth and rarity, ±15% (spec 5.1).
        const statBonus = type === 'accessory'
            ? Math.floor(Math.random() * 3 + 1) * mult + Math.floor(this.level * 0.5)
            : gearStatBonus(this.level, (GEAR_RARITY_MULT[rarity.id] || 1) * (0.85 + Math.random() * 0.3));

        const item = { id: `it_${Math.random().toString(36).substr(2, 9)}`, name, type, rarity: rarity.id, statBonus, icon: icons[type] };
        if (type === 'weapon' && rarity.id !== 'common' && Math.random() < 0.3) {
            const trait = WEAPON_TRAITS[Math.floor(Math.random() * WEAPON_TRAITS.length)];
            item.weaponTrait = trait.id;
            item.name = `${name} ${trait.suffixName}`;
        }
        return item;
    },

    // [old] 
    addItemToInventory(item) {
        if (item && item.rarity === 'legendary') this.companionBarkAll('legendary');
        for (let i = 0; i < this.inventory.length; i++) {
            if (this.inventory[i] === null) { this.inventory[i] = item; this.updateInventoryUI(); return true; }
        }
        return false;
    },

    // [old] 
    equipItem(index) {
        const item = this.inventory[index]; if (!item) return;
        const type = item.type; const current = this.equipped[type];
        this.equipped[type] = item; this.inventory[index] = current;
        if (type === 'accessory') this.player.fovAccessory = Math.floor(item.statBonus / 2);
        sfx.playLoot(); this.logMessage(`Equipped: ${item.name}`, 'log-system');
        this.updateInventoryUI(); this.updateStatsUI(); this.updateFOV();
    },

    // [old] 
    unequipItem(slotType) {
        const item = this.equipped[slotType]; if (!item) return;
        if (this.addItemToInventory(item)) {
            this.equipped[slotType] = null;
            if (slotType === 'accessory') this.player.fovAccessory = 0;
            sfx.playLoot(); this.updateInventoryUI(); this.updateStatsUI(); this.updateFOV();
        }
    },

    // [old] 
    removeItemFromInventory(index) {
        const item = this.inventory[index]; if (!item) return;
        this.inventory[index] = null;
        sfx.playHit();
        this.logMessage(`Discarded: ${item.name}`, 'log-system');
        this.updateInventoryUI();
    },

    // [new] 
    dropItemFromInventory(index) {
        const item = this.inventory[index];
        if (!item) return;
        this.inventory[index] = null;
        item.x = this.player.x; item.y = this.player.y; item.popZ = 0; item.popVz = 4;
        this.itemsOnGround.push(item);
        sfx.playLoot();
        this.updateInventoryUI();
    },

    // Stat talents are run modifiers (spec 5.1: flat values became percentages of the same size)
    applyStatTalent(id, grantNow = false) {
        const STAT_TALENTS = {
            vitality: { stat: 'maxHp', value: 20 },
            focus: { stat: 'maxMp', value: 30 },
            strength: { stat: 'atk', value: 25 },
        };
        const t = STAT_TALENTS[id];
        if (!t) return;
        const before = { hp: this.player.maxHp, mp: this.player.maxMp };
        this.addPlayerModifier({ id: `talent_${id}`, stat: t.stat, type: 'pct', value: t.value });
        if (grantNow) {
            // Like the old flat talents, the newly added maximum arrives filled (unless Blood Oath forbids healing)
            if (!this.canPlayerHeal || this.canPlayerHeal()) {
                this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.max(0, this.player.maxHp - before.hp));
            }
            this.player.mp = Math.min(this.player.maxMp, this.player.mp + Math.max(0, this.player.maxMp - before.mp));
        }
    },

    // --- Derived stats (spec 5.1). Never write max HP/MP, ATK or DEF directly. ---
    getDerivedStats() {
        const p = this.player;
        const gear = {
            atk: this.equipped.weapon ? this.equipped.weapon.statBonus : 0,
            def: (this.equipped.armor ? this.equipped.armor.statBonus : 0) + (this.equipped.shield ? this.equipped.shield.statBonus : 0),
        };
        const cry = p.battleCryTurns > 0 ? SKILL_TUNING.battleCryPct : 0;
        const pas = this.passiveStatBuffs ? this.passiveStatBuffs() : { atkPct: 0, defPct: 0 };
        return derivePlayerStats({
            classType: p.classType, level: p.lvl,
            hub: { vitality: this.hubRank('vitality'), power: this.hubRank('power'), ironSkin: this.hubRank('ironSkin'), arcaneWell: this.hubRank('arcaneWell') },
            gear, modifiers: p.modifiers || [], buffs: { atkPct: cry + pas.atkPct, defPct: cry + pas.defPct },
        });
    },

    // Writes the derived max HP/MP onto the player and keeps current HP/MP inside them
    refreshPlayerStats() {
        const p = this.player; if (!p) return;
        const s = this.getDerivedStats();
        p.maxHp = s.maxHp; p.maxMp = s.maxMp;
        p.hp = Math.max(0, Math.min(p.maxHp, Number.isFinite(p.hp) ? p.hp : p.maxHp));
        p.mp = Math.max(0, Math.min(p.maxMp, Number.isFinite(p.mp) ? p.mp : p.maxMp));
    },

    // A modifier id ending in "#<n>" may stack; any other id replaces its earlier copy
    addPlayerModifier(mod) {
        const p = this.player; if (!p) return;
        if (!p.modifiers) p.modifiers = [];
        if (!/#\d+$/.test(mod.id)) p.modifiers = p.modifiers.filter(m => m.id !== mod.id);
        p.modifiers.push({ ...mod });
        this.refreshPlayerStats();
    },

    removePlayerModifier(id) {
        const p = this.player; if (!p || !p.modifiers) return;
        p.modifiers = p.modifiers.filter(m => m.id !== id);
        this.refreshPlayerStats();
    },

    // Next free stacking id, e.g. "blood_altar#2"
    nextModifierId(prefix) {
        const n = ((this.player && this.player.modifiers) || []).filter(m => m.id.startsWith(prefix + '#')).length;
        return `${prefix}#${n + 1}`;
    },

    getPlayerAttack() {
        let mult = (this.relics && this.relics.includes('glass_cannon')) ? 1.3 : 1;
        if (this.activeMutators && this.activeMutators.includes('glass')) mult *= 1.3;
        if (this.hasCursedItem && this.hasCursedItem('blood_oath')) mult *= 1.5;
        if (this.hasCursedItem && this.hasCursedItem('abyssal_ledger')) mult *= 1.15;
        if (this.hasCursedItem && this.hasCursedItem('alphas_bargain')) mult *= 0.75;
        return Math.round(this.getDerivedStats().atk * mult);
    },

    getPlayerDefense() {
        return this.getDerivedStats().def;
    },
};
