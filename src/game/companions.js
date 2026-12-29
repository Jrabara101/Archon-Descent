// Companions (Phase 1): party members that join a run, follow across floors and survive saves.
import { COMPANION_DB, ENERGY_MAX, companionLoadout, GAUGE_MAX, ULT_UNLOCK_LEVEL, companionStats, loyaltyState, companionActions, companionXpToNext, AFFECTION_START, AFFECTION_DECAY, COMPANION_LEVEL_CAP, FOOD_DB, FOOD_AFFECTION, FAVOURITE_AFFECTION, reviveCost, COMPANION_DAMAGE_TAKEN, companionStartLevel, bondHearts, bondPerkFor, COMPANION_MEMORY_BARKS } from './companionData.js';
import { COMPANION_GEAR, gearTier } from './companionGearData.js';
import { EXTRA_SKILL_HANDLERS, SLOT_COOLDOWN } from './companionSkills.js';
import { WILD_SKILL_HANDLERS, WILD_ULT_HANDLERS } from './companionWilds.js';
import { AStar } from './astar.js';
import { computeHit } from './progression.js';

const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const sum = (list, key) => list.reduce((s, e) => s + (e[key] || 0), 0);

// Skill / ultimate id -> engine method. An id with no entry fires nothing (data-only companions are safe).
const SKILL_HANDLERS = { ...EXTRA_SKILL_HANDLERS, ...WILD_SKILL_HANDLERS, pounce: 'companionPounce', cinder_breath: 'companionCinderBreath', intercept: 'companionIntercept', flare: 'companionFlare', mending_dust: 'companionMendingDust', shadow_swap: 'companionShadowSwap', peck: 'companionPeck', devour: 'companionDevour', bloom: 'companionBloom' };
const ULT_HANDLERS = { ...WILD_ULT_HANDLERS, alpha_howl: 'ultAlphaHowl', wyrmfire: 'ultWyrmfire', titan_wall: 'ultTitanWall', soulbloom: 'ultSoulbloom', sanctuary: 'ultSanctuary', nine_shadows: 'ultNineShadows', murder_of_crows: 'ultMurderOfCrows', jackpot: 'ultJackpot', fungal_bloom: 'ultFungalBloom' };

export const companionMethods = {
    companionsAllowed() { return !this.trialMode; },

    companions() { return (this.allies || []).filter(a => a.type === 'companion'); },

    makeCompanion(id, level = 1) {
        const def = COMPANION_DB[id];
        const st = this.companionState ? this.companionState(id) : { bondXp: 0, nickname: '' };
        const hearts = bondHearts(st.bondXp);
        const perk = bondPerkFor(hearts);
        const displayName = perk.canRename && st.nickname ? st.nickname : def.name;
        const c = {
            type: 'companion', cid: id, name: displayName, icon: def.icon, color: def.color,
            x: 0, y: 0, visualX: 0, visualY: 0,
            level, xp: 0, hp: 1, maxHp: 1, atk: 0, def: 0, spd: 100, crit: 0,
            affection: perk.startAffection || AFFECTION_START, gauge: 0, down: false, skillCd: 0, skill2Cd: 0,
            energy: ENERGY_MAX, skills: companionLoadout(id, st).slots, statuses: [],
            gear: { weapon: null, armor: null, collar: null }, barked: {}, hitFlash: 0, knockX: 0, knockY: 0
        };
        this.refreshCompanionStats(c);
        c.hp = c.maxHp;
        return c;
    },

    refreshCompanionStats(c, { keepHp = false } = {}) {
        const gearStats = {};
        for (const slot of ['weapon', 'armor']) {
            const s = c.gear && c.gear[slot];
            const item = s && COMPANION_GEAR[s.id];
            const t = item && gearTier(item, s.tier);
            if (t && t.stats) for (const [k, v] of Object.entries(t.stats)) gearStats[k] = (gearStats[k] || 0) + v;
        }
        // Devour (Chompers): stats eaten from bag items stack on top of gear for the run
        if (c.devoured) for (const [k, v] of Object.entries(c.devoured)) gearStats[k] = (gearStats[k] || 0) + v;
        // Beastmaster collar (Merchant Camp v2): flat stats stack with gear; Anvil enchant lives beside them
        const collar = c.gear && c.gear.collar;
        if (collar && collar.stats) for (const [k, v] of Object.entries(collar.stats)) gearStats[k] = (gearStats[k] || 0) + v;
        const cState = this.companionState(c.cid);
        const tier = Math.max(1, cState.tier || 1);
        const hearts = bondHearts(cState.bondXp);
        const perk = bondPerkFor(hearts);
        c.name = perk.canRename && cState.nickname ? cState.nickname : COMPANION_DB[c.cid].name;
        const st = companionStats(c.cid, { level: c.level, tier, gearStats, loyalty: loyaltyState(c.affection), bondHearts: hearts });
        const ratio = c.maxHp > 0 && c.hp > 0 ? Math.min(1, c.hp / c.maxHp) : 1;
        // Alpha's Bargain (Black Market): companions +45% ATK and +25% Max HP
        if (this.hasCursedItem && this.hasCursedItem('alphas_bargain')) { st.atk = Math.round(st.atk * 1.45); st.maxHp = Math.round(st.maxHp * 1.25); }
        Object.assign(c, { maxHp: st.maxHp, atk: st.atk, def: st.def, spd: st.spd, crit: st.crit, pierce: st.pierce, blindResist: st.blindResist });
        c.hp = c.down ? 0 : (keepHp ? Math.min(st.maxHp, Math.max(1, c.hp || st.maxHp)) : Math.max(1, Math.round(st.maxHp * ratio)));
    },

    // Stand every given companion on a free tile next to `anchor` (falls back to anchor's tile).
    placeCompanionsNear(list, anchor = this.player) {
        if (!anchor) return;
        list.forEach(c => { c.x = -1; c.y = -1; });
        for (const c of list) {
            let spot = null;
            for (let r = 1; r <= 3 && !spot; r++) {
                for (let dx = -r; dx <= r && !spot; dx++) {
                    for (let dy = -r; dy <= r && !spot; dy++) {
                        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                        if (this.isFreeSpawnTile(anchor.x + dx, anchor.y + dy)) spot = [anchor.x + dx, anchor.y + dy];
                    }
                }
            }
            c.x = spot ? spot[0] : anchor.x; c.y = spot ? spot[1] : anchor.y;
            c.visualX = c.x; c.visualY = c.y;
        }
    },

    placeCompanionsNearPlayer(list) {
        this.placeCompanionsNear(list, this.player);
    },

    spawnParty() {
        if (!this.companionsAllowed()) return;
        const seen = new Set();
        const ids = [];
        for (const id of (this.meta.party || [])) {
            if (seen.has(id) || !COMPANION_DB[id] || !this.companionState(id).unlocked) continue;
            seen.add(id); ids.push(id);
        }
        const made = ids.slice(0, this.meta.partySlots || 1).map(id => this.makeCompanion(id, companionStartLevel(this.player && this.player.lvl)));
        this.allies = (this.allies || []).filter(a => a.type !== 'companion').concat(made);
        this.placeCompanionsNearPlayer(made);
        this.clearPartyBoons();
        for (const c of made) this.companionKitFloorStart(c);
    },

    companionFloorStart() {
        this.clearPartyBoons();
        const list = this.companions();
        if (list.length === 0) return;
        let memShown = false;
        list.forEach(c => {
            c.affection = Math.max(0, c.affection - AFFECTION_DECAY);
            c.barked = {};
            this.refreshCompanionStats(c);
            if (!c.down) c.hp = c.maxHp; // a new floor patches up everyone still standing
            this.companionKitFloorStart(c);
            if (!memShown && !this.isBossArena && !c.down && !c.memoryBarked && this.level >= 5 && bondPerkFor(bondHearts(this.companionState(c.cid).bondXp)).memoryBark) {
                const mem = COMPANION_MEMORY_BARKS[c.cid];
                if (mem) {
                    memShown = true;
                    c.memoryBarked = true;
                    this.showLoreToast(`${c.icon} ${c.name}: "${mem}"`);
                }
            }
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
        const c = this.makeCompanion('wolf', companionStartLevel(this.player && this.player.lvl));
        c.x = pet.x; c.y = pet.y; c.visualX = pet.x; c.visualY = pet.y;
        this.allies.push(c);
    },

    // ---------------------------------------------------------------- combat (Task 5)

    companionTier(c) { return Math.max(1, this.companionState(c.cid).tier || 1); },

    passiveAmount(c) {
        const p = COMPANION_DB[c.cid].passive;
        return this.companionTier(c) >= 4 ? p.t4Value : p.value;
    },

    // Active gear effects of one companion, each tagged with its slot ('weapon' | 'armor').
    companionEffects(c, slot = null, kind = null) {
        const out = [];
        for (const s of ['weapon', 'armor']) {
            if (slot && s !== slot) continue;
            const g = c.gear && c.gear[s];
            const item = g && COMPANION_GEAR[g.id];
            const t = item && gearTier(item, g.tier);
            if (t) for (const e of t.effects) if (!kind || e.kind === kind) out.push({ ...e, slot: s });
        }
        return out;
    },

    // Living enemies next to a tile (8 directions, no wall pinching the step).
    foesAdjacentTo(o) {
        return this.enemies.filter(e => !e.dying && !e.under && e.hp > 0 && cheb(e, o) === 1 && this.hasClearLine(o.x, o.y, e.x, e.y));
    },

    companionTurn(c) {
        if (c.down) { this.companionFollow(c); return; }
        this.tickCompanionSkills(c);
        this.tickCompanionKit(c);
        if (c.wyrmTurns > 0 && --c.wyrmTurns === 0) c.icon = COMPANION_DB[c.cid].icon;
        const stunned = this.processStatuses(c);
        if (c.hp <= 0) { this.knockDownCompanion(c, 'its wounds'); return; }
        const regen = this.companionEffects(c, null, 'regen')
            .filter(e => !e.nearPlayer || cheb(c, this.player) === 1)
            .reduce((s, e) => s + e.hp, 0);
        if (regen > 0 && c.hp < c.maxHp) {
            const heal = Math.min(regen, c.maxHp - c.hp);
            c.hp += heal;
            this.spawnDamageNumber(c.x, c.y, `+${heal}`, '#34d399');
        }
        if (stunned) return;
        const n = companionActions(c.spd, Math.max(1, this.player.turnNo || 0));
        for (let i = 0; i < n && !c.down && this.player.hp > 0; i++) this.companionAct(c);
        if (!c.down && !this.settings.manualCompanionUlt && c.gauge >= GAUGE_MAX && this.companionAutoUlt(c)) this.fireCompanionUltimate(c);
    },

    companionAct(c) {
        if (c.holdTurns > 0) { // the toad stands still with its mouth full
            const near = this.foesAdjacentTo(c).filter(e => e.aware);
            if (near.length) this.companionBasicAttack(c, near.find(e => e.held === c.cid) || near[0]);
            return;
        }
        if (this.partyMode === 'search' && this.stepPartyRoamer) {
            this.stepPartyRoamer(c, { isHero: false });
            return;
        }
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        const loyalty = loyaltyState(c.affection);
        if (loyalty === 'sulking' && Math.random() < 0.25) return;
        // Only aware foes: a companion never wakes a sleeper (that would spoil the player's sneak attack).
        const adj = this.foesAdjacentTo(c).filter(e => e.aware);
        // Badly hurt: back off toward the active Leader (fights on if there is nowhere to go)
        if (c.hp < c.maxHp * this.retreatAt(c) && adj.length > 0 && this.companionRetreat(c, adj.length)) return;
        if (loyalty !== 'sulking' && this.companionAutoSkill(c)) return;
        if (adj.length > 0) {
            this.companionBasicAttack(c, adj.includes(this.lastPlayerTarget) ? this.lastPlayerTarget : adj[0]);
            return;
        }
        const hunt = this.enemies
            .filter(e => !e.dying && !e.under && e.hp > 0 && e.aware && cheb(c, e) <= 6 && cheb(e, leader) <= this.huntRange(c) && this.fog[e.y] && this.fog[e.y][e.x] === 2)
            .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
        if (hunt && this.companionStep(c, hunt)) return;
        if (this.companionFetchGold(c)) return; // Chompers (greedy)
        this.companionFollow(c);
    },

    // One A* step toward goal; never onto the goal's own tile or the player's. Returns whether it moved.
    companionStep(c, goal) {
        const blockers = this.enemies.filter(e => !e.dying).concat(this.allies.filter(a => a !== c));
        const path = AStar.findPath(
            this.map, this.mapWidth, this.mapHeight, c, goal, blockers,
            (x, y) => this.map[y][x] === 6, undefined,
            { allowDiagonal: true, isCornerSolid: (x, y) => this.isDiagonalCornerSolid(x, y), tileCost: this.hazardPathCost(c) }
        );
        const next = path[0];
        if (!next || (next.x === goal.x && next.y === goal.y) || (next.x === this.player.x && next.y === this.player.y)) return false;
        const from = { x: c.x, y: c.y };
        c.x = next.x; c.y = next.y;
        this.enterTile(c, { from });
        return true;
    },

    companionFollow(c) {
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        if (this.followTarget) {
            this.followTarget(c, leader);
            return;
        }
        if (Math.hypot(leader.x - c.x, leader.y - c.y) > 1.5) this.companionStep(c, leader);
    },

    // Step to a free neighbouring tile with fewer adjacent foes, nearest the active Leader.
    companionRetreat(c, adjCount) {
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        let best = null, bestScore = Infinity;
        for (const [dx, dy] of ADJ) {
            const nx = c.x + dx, ny = c.y + dy;
            if (!this.isFreeSpawnTile(nx, ny)) continue;
            if (dx !== 0 && dy !== 0 && this.isDiagonalCornerSolid(nx, c.y) && this.isDiagonalCornerSolid(c.x, ny)) continue;
            const foes = this.foesAdjacentTo({ x: nx, y: ny }).length;
            if (foes >= adjCount) continue;
            const score = foes * 100 + Math.hypot(leader.x - nx, leader.y - ny);
            if (score < bestScore) { bestScore = score; best = { x: nx, y: ny }; }
        }
        if (!best) return false;
        this.spawnFootstepDust(c.x, c.y);
        const from = { x: c.x, y: c.y };
        c.x = best.x; c.y = best.y;
        this.enterTile(c, { from });
        return true;
    },

    companionAttack(c, enemy, mult = 1, opts = {}) {
        this.revealActor(c);
        if (this.hasStatus(c, 'blind') && Math.random() >= (c.blindResist || 0) / 100) {
            this.spawnDamageNumber(c.x, c.y, 'MISS', '#94a3b8');
            return 0;
        }
        let raw = c.atk * mult * this.companionDamageMult(c);
        if (c.wyrmTurns > 0) raw *= 1.3;
        if (COMPANION_DB[c.cid].passive.id === 'pack_instinct' && enemy === this.lastPlayerTarget) raw *= 1 + this.passiveAmount(c) / 100;
        const weapon = this.companionEffects(c, 'weapon');
        for (const e of weapon) if (e.kind === 'bonusVsStatus' && this.hasStatus(enemy, e.status)) raw *= 1 + e.pct / 100;
        const crit = !!opts.forceCrit || Math.random() < (c.crit || 0) / 100;
        if (crit) raw *= 1.5;
        const dmg = this.applyDamageToEnemy(enemy, raw, { pierce: c.pierce || 0, by: c });
        enemy.hp -= dmg;
        enemy.aware = true;
        c.lastTarget = enemy;
        this.triggerHitFlash(enemy); this.resetGhostDelay(enemy);
        this.triggerKnockback(enemy, c.x, c.y, 3);
        this.spawnAttackSwipe(c.x, c.y, enemy.x, enemy.y);
        if (crit && dmg > 0) this.spawnDamageNumber(enemy.x, enemy.y, 'CRIT!', c.color);
        this.spawnDamageNumber(enemy.x, enemy.y, `-${dmg}`, c.color);
        if (dmg > 0) {
            for (const e of weapon) {
                if (e.kind === 'execute' && enemy.hp > 0 && !enemy.isBoss && enemy.hp <= enemy.maxHp * e.belowPct / 100) {
                    enemy.hp = 0;
                    this.spawnDamageNumber(enemy.x, enemy.y, 'EXECUTE!', c.color);
                }
            }
            for (const e of weapon) {
                if (e.kind === 'onHitStatus' && enemy.hp > 0 && Math.random() < e.chance) this.applyStatus(enemy, e.status, e.turns, { source: c.name, ...(e.pct ? { pct: e.pct } : {}) });
                if (e.kind === 'goldOnHit') this.player.gold += e.amount;
                if (e.kind === 'lifesteal' && c.hp < c.maxHp) {
                    const heal = Math.min(c.maxHp - c.hp, Math.max(1, Math.round(dmg * e.pct / 100)));
                    if (heal > 0) { c.hp += heal; this.spawnDamageNumber(c.x, c.y, `+${heal}`, '#34d399'); }
                }
                if (e.kind === 'healPlayerOnHit' && this.player.hp > 0 && this.player.hp < this.player.maxHp && this.canPlayerHeal()) {
                    const heal = Math.min(this.player.maxHp - this.player.hp, e.hp);
                    if (heal > 0) { this.player.hp += heal; this.spawnDamageNumber(this.player.x, this.player.y, `+${heal}`, '#34d399'); }
                }
                if (e.kind === 'mpOnHit' && this.player.hp > 0 && this.player.mp < this.player.maxMp) {
                    const gain = Math.min(this.player.maxMp - this.player.mp, e.mp);
                    if (gain > 0) { this.player.mp += gain; this.spawnDamageNumber(this.player.x, this.player.y, `+${gain} MP`, '#60a5fa'); }
                }
            }
            // Companion collar enchant: 30% chance to trigger elemental effect and combo with player statuses
            if (enemy.hp > 0 && c.gear && c.gear.collar && c.gear.collar.enchant && Math.random() < 0.3 + (c.gear.collar.procBonus || 0)) {
                this.triggerEnchantHit(enemy, c.gear.collar.enchant, { upgradeLevel: 0, sourceName: `${c.name}'s collar`, attackerPos: c });
            }
        }
        // Omen (Corvus): every hit marks the foe (statuses tick before it acts: 3 turns = pass 4)
        if (dmg > 0 && enemy.hp > 0 && COMPANION_DB[c.cid].passive.id === 'omen' && this.markPct(enemy) <= this.passiveAmount(c)) this.applyStatus(enemy, 'marked', 4, { pct: this.passiveAmount(c) });
        if (dmg > 0) this.companionAfterHit(c, enemy, dmg, opts);
        if (this.addGauge) this.addGauge(c, 10);
        if (this.checkEnemyDeaths) this.checkEnemyDeaths();
        return dmg;
    },

    damageCompanion(c, raw, sourceName, attacker = null, opts = {}) {
        if (c.down) return 0;
        if (c.titanWall > 0) {
            this.spawnDamageNumber(c.x, c.y, 'IMMUNE', '#a8b59a');
            return 0;
        }
        const effs = this.companionEffects(c);
        const dodge = sum(effs.filter(e => e.kind === 'dodge'), 'chance');
        if (dodge > 0 && Math.random() < dodge) {
            this.spawnDamageNumber(c.x, c.y, 'DODGE', c.color);
            return 0;
        }
        if (this.companionPhases(c, attacker)) return 0;
        // Molten Scales and Lid Lock
        if (c.ward && c.ward.burn && attacker && !attacker.dying && attacker.hp > 0) this.applyStatus(attacker, 'burn', 3, { source: c.name });
        const dmg = computeHit(raw * COMPANION_DAMAGE_TAKEN * (c.ward ? 1 - c.ward.pct / 100 : 1) * (c.frenzyTurns > 0 ? 1.2 : 1), c.def);
        c.hp -= dmg;
        this.triggerHitFlash(c); this.resetGhostDelay(c);
        if (attacker) this.triggerKnockback(c, attacker.x, attacker.y, 3);
        this.spawnDamageNumber(c.x, c.y, `-${dmg}`, '#fca5a5');
        if (attacker && !attacker.dying && attacker.hp > 0) {
            const thorns = sum(effs.filter(e => e.kind === 'thorns'), 'pct') + this.companionSpines(c);
            if (thorns > 0) {
                const ret = this.applyDamageToEnemy(attacker, Math.max(1, Math.floor(dmg * thorns / 100)), { world: true });
                attacker.hp -= ret;
                this.triggerHitFlash(attacker);
                this.spawnDamageNumber(attacker.x, attacker.y, `-${ret}`, '#facc15');
            }
            for (const e of effs) {
                if (e.slot === 'armor' && e.kind === 'onHitStatus' && attacker.hp > 0 && Math.random() < e.chance) this.applyStatus(attacker, e.status, e.turns, { source: c.name });
            }
        }
        // Titan Wall: the golem hands back a share of what it took
        if (c.reflect > 0 && attacker && !attacker.dying && attacker.hp > 0 && dmg > 0) {
            const ret = this.applyDamageToEnemy(attacker, Math.max(1, Math.floor(dmg * c.reflect / 100)), { world: true });
            attacker.hp -= ret;
            this.triggerHitFlash(attacker);
            this.spawnDamageNumber(attacker.x, attacker.y, `-${ret}`, '#a8b59a');
        }
        for (const e of effs) if (e.slot === 'armor' && e.kind === 'goldOnHit') this.player.gold += e.amount;
        if (c.hp <= 0) {
            this.knockDownCompanion(c, sourceName);
        } else if (!opts.skipIncident && dmg > 0 && this.partyMode === 'search' && this.activeLeaderId !== c.cid && this.recordPartyIncident) {
            const reason = sourceName
                ? `${c.name} is under attack by ${sourceName} (-${dmg} HP)!`
                : `${c.name} took ${dmg} damage!`;
            this.recordPartyIncident(c.cid, 'attacked', { reason, x: c.x, y: c.y });
        }
        return dmg;
    },

    knockDownCompanion(c, sourceName) {
        if (this.companionRises(c)) return;
        this.wildReset(c);
        Object.assign(c, { down: true, hp: 0, gauge: 0, statuses: [], titanWall: 0, ward: undefined, silkTurns: 0, path: [] });
        this.logMessage(`${c.name} is knocked down${sourceName ? ` by ${sourceName}` : ''}!`, 'log-combat-enemy');
        this.companionKnockedDownKit(c); // Rot Cloud
        this.companionBark(c, 'down');
        if (this.activeLeaderId === c.cid) {
            this.activeLeaderId = 'hero';
            if (this.partyAlert && this.partyAlert.memberId === c.cid) this.partyAlert = null;
            if (this.focusCamera) this.focusCamera({ immediate: true, silent: true });
            this.logMessage(`${c.name} fell — control returned to your Hero!`, 'log-system');
            if (this.emitHud) this.emitHud();
        }
    },

    // An enemy's melee blow lands on a companion instead of the player.
    enemyHitsCompanion(enemy, c) {
        if (this.enemyBlindMiss(enemy)) return;
        const dmg = this.damageCompanion(c, this.enemyAttackPower(enemy), enemy.name, enemy);
        this.spawnAttackSwipe(enemy.x, enemy.y, c.x, c.y);
        this.logMessage(dmg > 0 ? `${enemy.name} hits ${c.name} for ${dmg}!` : `${c.name} slips past ${enemy.name}'s blow.`, 'log-combat-enemy');
    },

    // A standing companion this enemy can strike (adjacent, nothing pinching the step).
    companionInReach(enemy) {
        return this.companions().find(c => !c.down && cheb(c, enemy) === 1 && this.hasClearLine(enemy.x, enemy.y, c.x, c.y)) || null;
    },

    // A devoted, standing companion next to the player (may take the player's blow).
    companionBodyguard() {
        return this.companions().find(c => !c.down && cheb(c, this.player) === 1 && loyaltyState(c.affection) === 'devoted') || null;
    },

    // guardPlayer gear: multiplier on damage the player takes.
    companionGuardMult() {
        let m = 1;
        for (const c of this.companions()) {
            if (!c.down && c.silkTurns > 0) m *= 0.75; // Silk Ward
            if (c.down || cheb(c, this.player) !== 1) continue;
            const pct = sum(this.companionEffects(c, null, 'guardPlayer'), 'pct');
            if (pct > 0) m *= Math.max(0, 1 - pct / 100);
        }
        return m;
    },

    // Hoard passive: multiplier on gold dropped while a standing drake is in the party.
    companionGoldMult() {
        const d = this.companions().find(c => !c.down && COMPANION_DB[c.cid].passive.id === 'hoard');
        return d ? 1 + this.passiveAmount(d) / 100 : 1;
    },

    grantCompanionXp(amount) {
        if (!(amount > 0)) return;
        for (const c of this.companions()) {
            if (c.down) continue;
            if (c.level >= COMPANION_LEVEL_CAP) { c.xp = 0; continue; }
            c.xp = (c.xp || 0) + amount;
            const from = c.level;
            while (c.level < COMPANION_LEVEL_CAP && c.xp >= companionXpToNext(c.level)) { c.xp -= companionXpToNext(c.level); c.level++; }
            if (c.level >= COMPANION_LEVEL_CAP) c.xp = 0;
            if (c.level === from) continue;
            this.refreshCompanionStats(c);
            c.hp = Math.min(c.maxHp, c.hp + Math.ceil(c.maxHp * 0.2));
            this.logMessage(`${c.name} reached level ${c.level}!`, 'log-level');
        }
    },

    // ---------------------------------------------------------------- skills

    // Uses the skill in slot 0 or 1. Energy and the cooldown are only spent when it did something.
    useCompanionSkill(c, opts = {}) {
        const slot = opts.slot || 0, sk = this.companionSlotSkill(c, slot);
        const handler = sk && SKILL_HANDLERS[sk.id];
        if (!handler || !this[handler] || this.companionEnergy(c) < sk.energy) return false;
        const used = this[handler](c, opts);
        if (used) { c[SLOT_COOLDOWN[slot]] = sk.cooldown; c.energy = this.companionEnergy(c) - sk.energy; }
        return used;
    },

    companionSkillMods(c) {
        const mods = this.companionEffects(c, null, 'skillMod');
        return { mult: 1 + sum(mods, 'dmgPct') / 100, dmgPct: sum(mods, 'dmgPct'), extra: sum(mods, 'extraTurns'), extraRadius: sum(mods, 'extraRadius'), statuses: mods.filter(m => m.addStatus).map(m => m.addStatus) };
    },

    // Enemies within range (Chebyshev) with a clear line from the companion, nearest first.
    companionSkillTargets(c, range) {
        return this.enemies
            .filter(e => !e.dying && !e.under && e.hp > 0 && e.aware && cheb(c, e) <= range && this.hasClearLine(c.x, c.y, e.x, e.y))
            .sort((a, b) => cheb(c, a) - cheb(c, b) || Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
    },

    // Lands on the nearest free tile beside a foe (stays put when already there). False: no room.
    companionLeapTo(c, e) {
        if (cheb(c, e) <= 1) return true;
        const spot = ADJ.map(([dx, dy]) => ({ x: e.x + dx, y: e.y + dy }))
            .filter(p => this.isFreeSpawnTile(p.x, p.y) && this.hasClearLine(p.x, p.y, e.x, e.y))
            .sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
        if (!spot) return false;
        this.spawnFootstepDust(c.x, c.y);
        c.x = spot.x; c.y = spot.y;
        return true;
    },

    companionPounce(c) {
        const e = this.companionSkillTargets(c, 3)[0];
        if (!e || !this.companionLeapTo(c, e)) return false;
        const mods = this.companionSkillMods(c);
        this.logMessage(`${c.name} pounces on ${e.name}!`, 'log-combat-player');
        this.companionAttack(c, e, 1.5 * mods.mult);
        if (e.hp > 0) {
            this.applyStatus(e, 'stun', 1);
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        return true;
    },

    companionCinderBreath(c) {
        const targets = this.companionSkillTargets(c, 3);
        const t = targets[0];
        if (!t) return false;
        const tx = t.x - c.x, ty = t.y - c.y, tl = Math.hypot(tx, ty);
        const hits = targets.filter(e => {
            const dx = e.x - c.x, dy = e.y - c.y;
            return (dx * tx + dy * ty) / (Math.hypot(dx, dy) * tl) >= 0.7;
        });
        const mods = this.companionSkillMods(c);
        this.logMessage(`${c.name} breathes a cone of embers!`, 'log-combat-player');
        if (this.fxBeam) this.fxBeam(c.x, c.y, t.x, t.y, c.color, 360);
        for (const e of hits) {
            this.companionAttack(c, e, mods.mult);
            if (e.hp <= 0) continue;
            this.applyStatus(e, 'burn', 3, { source: c.name });
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        return true;
    },

    // ---------------------------------------------------------------- bond gauge, ultimates, barks (Task 6)

    addGauge(c, n) {
        if (c.down || c.level < ULT_UNLOCK_LEVEL) return;
        let gain = loyaltyState(c.affection) === 'devoted' ? n * 1.25 : n;
        const bondMult = bondPerkFor(bondHearts(this.companionState(c.cid).bondXp)).gaugeMult;
        if (bondMult !== 1) gain *= bondMult;
        const collar = c.gear && c.gear.collar;
        if (collar && collar.gaugePct) gain *= 1 + collar.gaugePct / 100;
        c.gauge = Math.min(GAUGE_MAX, (c.gauge || 0) + Math.round(gain));
    },

    // The player's blow charges the whole party; the companion already fighting that foe gets extra.
    addGaugeFromPlayerHit(enemy) {
        for (const c of this.companions()) {
            this.addGauge(c, 8);
            if (c.lastTarget === enemy) this.addGauge(c, 10);
        }
    },

    // Aware, living enemies in view within range (Chebyshev) of the companion.
    ultimateTargets(c, range = Infinity) {
        return this.enemies.filter(e => !e.dying && !e.under && e.hp > 0 && e.aware && cheb(c, e) <= range && this.fog[e.y] && this.fog[e.y][e.x] === 2);
    },

    ultimateMods(c) {
        const mods = this.companionEffects(c, null, 'ultMod');
        return {
            mult: 1 + sum(mods, 'dmgPct') / 100,
            extra: sum(mods, 'extraTurns'),
            extraRadius: sum(mods, 'extraRadius'),
            heal: sum(mods, 'healPlayerPct'),
            statuses: mods.filter(m => m.addStatus).map(m => m.addStatus)
        };
    },

    // Fires c, or the first standing companion with a full gauge. Returns whether an ultimate fired.
    fireCompanionUltimate(c = null) {
        const ready = (x) => !x.down && x.level >= ULT_UNLOCK_LEVEL && x.gauge >= GAUGE_MAX;
        const who = c ? (ready(c) ? c : null) : this.companions().find(x => ready(x) && this[ULT_HANDLERS[COMPANION_DB[x.cid].ultimate.id]]);
        if (!who) return false;
        const ult = COMPANION_DB[who.cid].ultimate;
        const handler = ULT_HANDLERS[ult.id];
        if (!handler || !this[handler]) return false;
        const mods = this.ultimateMods(who);
        const gauge = who.gauge;
        who.gauge = 0;
        if (this[handler](who, mods) === false) { who.gauge = gauge; return false; } // it could not act: nothing is spent
        this.showLoreToast(`${who.icon} ${who.name.toUpperCase()} - ${ult.name.toUpperCase()}!`);
        if (!this.calmMotion()) this.triggerCameraShake(10, 250);
        this.spawnLevelUpParticles();
        if (mods.heal > 0 && this.player.hp > 0 && this.canPlayerHeal()) {
            const heal = Math.min(this.player.maxHp - this.player.hp, Math.ceil(this.player.maxHp * mods.heal / 100));
            if (heal > 0) { this.player.hp += heal; this.spawnDamageNumber(this.player.x, this.player.y, `+${heal}`, '#34d399'); }
        }
        this.checkEnemyDeaths();
        this.updateStatsUI();
        return true;
    },

    ultAlphaHowl(c, mods) {
        const tier5 = this.companionTier(c) >= 5;
        const count = tier5 ? 5 : 3;
        const atk = Math.round(c.atk * 0.6 * mods.mult);
        const spots = [];
        for (let r = 1; r <= 3 && spots.length < count; r++) {
            for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
                if (spots.length >= count || Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const x = c.x + dx, y = c.y + dy;
                if (this.isFreeSpawnTile(x, y) && !spots.some(s => s.x === x && s.y === y)) spots.push({ x, y });
            }
        }
        for (const s of spots) {
            this.allies.push({ x: s.x, y: s.y, visualX: s.x, visualY: s.y, type: 'summon', spectral: true, t5: tier5, name: 'Spectral Wolf', icon: '🐺', color: '#93c5fd', turnsLeft: 8 + mods.extra, atk, hitFlash: 0, knockX: 0, knockY: 0 });
        }
        this.logMessage(`${c.name} howls! ${spots.length} spectral wolves answer.`, 'log-combat-player');
        for (const e of this.ultimateTargets(c)) {
            this.applyStatus(e, 'stun', 1);
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
    },

    ultWyrmfire(c, mods) {
        const tier5 = this.companionTier(c) >= 5;
        this.logMessage(`${c.name} unleashes Wyrmfire!`, 'log-combat-player');
        for (const e of this.ultimateTargets(c, 4)) {
            if (this.fxBeam) this.fxBeam(c.x, c.y, e.x, e.y, c.color, 360);
            this.companionAttack(c, e, 1.5 * mods.mult);
            if (e.hp > 0) {
                this.applyStatus(e, 'burn', 3, { source: c.name });
                for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
            }
            if (tier5) this.addBurningFloor(e.x, e.y, 5 + mods.extra, c.name);
        }
        c.wyrmTurns = 3 + mods.extra;
        c.icon = COMPANION_DB[c.cid].evolvedIcon || c.icon;
    },

    // Timed burning floor (a zone with no damage of its own): burns enemies standing on it, never the party.
    addBurningFloor(x, y, turns, source) {
        if (!this.zones) this.zones = [];
        const wet = this.map[y] && this.map[y][x] === 21; // shallow water
        if (this.igniteTile) this.igniteTile(x, y, source); // fire on a web sets it alight
        if (wet) return; // it only steams
        const old = this.zones.find(z => z.burnFloor && z.x === x && z.y === y);
        if (old) { old.turns = Math.max(old.turns, turns); return; }
        this.zones.push({ x, y, r: 0, turns, dmg: 0, burnFloor: true, source });
    },

    // A spectral wolf made a kill: Tier V howls extend every wolf's stay.
    spectralKill(a) {
        if (!a.t5) return;
        for (const w of this.allies) if (w.spectral) w.turnsLeft++;
    },

    companionBark(c, event) {
        if (!c || c.barked[event]) return;
        const line = COMPANION_DB[c.cid].barks[event];
        if (!line) return;
        c.barked[event] = true;
        this.showLoreToast(`${c.icon} ${c.name}: "${line}"`);
    },

    companionBarkAll(event) {
        for (const c of this.companions()) if (!c.down) this.companionBark(c, event);
    },

    // ---------------------------------------------------------------- food and revival (Task 7)

    // Feeds every standing companion: favourite food counts double. Gold is the caller's business.
    feedParty(foodId) {
        const food = FOOD_DB[foodId];
        const fed = this.companions().filter(c => !c.down);
        if (!food || fed.length === 0) return { ok: false, message: 'No companion is able to eat.' };
        for (const c of fed) {
            const def = COMPANION_DB[c.cid];
            const fav = def.favouriteFood === foodId || !!def.eatsAnything;
            const gain = fav ? (def.eatsAnything && foodId === 'gold_coins' ? Math.round(FAVOURITE_AFFECTION * 1.5) : FAVOURITE_AFFECTION) : FOOD_AFFECTION;
            c.affection = Math.min(100, (c.affection || 0) + gain);
            this.refreshCompanionStats(c);
            if (fav) this.companionBark(c, 'fed');
        }
        return { ok: true, message: `The party enjoys the ${food.name}.` };
    },

    getRevives() {
        return this.companions().filter(c => c.down).map(c => {
            const hearts = bondHearts(this.companionState(c.cid).bondXp);
            return { cid: c.cid, name: c.name, icon: c.icon, level: c.level, price: reviveCost(c.level, hearts) };
        });
    },

    reviveCompanion(cid) {
        const c = this.companions().find(x => x.cid === cid && x.down);
        if (!c) return { ok: false, message: 'Nobody there needs reviving.' };
        const price = reviveCost(c.level, bondHearts(this.companionState(c.cid).bondXp));
        if (this.player.gold < price) return { ok: false, message: `You need ${price - this.player.gold} more gold.` };
        this.player.gold -= price;
        c.down = false;
        this.refreshCompanionStats(c);
        c.hp = Math.max(1, Math.ceil(c.maxHp * 0.5));
        this.logMessage(`${c.name} is back on its feet.`, 'log-system');
        this.companionBark(c, 'revived');
        this.emitHud();
        this.saveAutosave();
        return { ok: true, message: `${c.name} is revived.` };
    },

    // Endless Mode respite between waves: heal standing companions 25% + refresh per-wave kits;
    // revive downed companions at 50% HP every 3rd wave cleared.
    companionEndlessBreather() {
        const list = this.companions();
        if (list.length === 0) return;
        for (const c of list) {
            if (c.down) continue;
            const heal = Math.min(c.maxHp - c.hp, Math.ceil(c.maxHp * 0.25));
            if (heal > 0) {
                c.hp += heal;
                this.spawnDamageNumber(c.x, c.y, `+${heal}`, '#34d399');
            }
            this.companionKitFloorStart(c);
        }
        if (this.endlessWave > 0 && this.endlessWave % 3 === 0) {
            const revived = [];
            for (const c of list) {
                if (!c.down) continue;
                c.down = false;
                c.gauge = 0;
                c.statuses = [];
                this.refreshCompanionStats(c);
                c.hp = Math.max(1, Math.ceil(c.maxHp * 0.5));
                this.logMessage(`${c.name} rallies for the next wave!`, 'log-system');
                this.companionBark(c, 'revived');
                this.companionKitFloorStart(c);
                revived.push(c);
            }
            if (revived.length > 0) this.placeCompanionsNearPlayer(revived);
        }
    },

    // The run is over: each party companion banks bond XP for the next visit.
    endRunCompanions() {
        if (this.companionsPaid || !this.companionsAllowed()) return;
        const list = this.companions();
        if (list.length === 0) return;
        this.companionsPaid = true;
        for (const c of list) {
            const st = this.companionState(c.cid);
            const bondXp = st.bondXp + Math.floor((c.affection || 0) / 10) + Math.floor((this.level || 0) / 2);
            this.meta.companions = { ...this.meta.companions, [c.cid]: { ...st, bondXp } };
        }
        this.saveMeta();
        if (this.checkAchievements) this.checkAchievements();
    },
};
