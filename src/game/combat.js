import { CAPTIVE_BARKS, CAPTIVE_CLASS_BARKS, CAPTIVE_ACT_LINES, CLASS_WALL_VERBS, AFFIX_NAMES, GUARDIAN_INTERVAL, RANGER_SHOT } from './data.js';
import { BOUNCE_MULT, ENEMY_BOUNCE_RANGE } from './terrainNew.js';
import { biomeChoices } from './biomes.js';
import { sfx, music } from './audio.js';
import { AStar } from './astar.js';
import { guardianOf, EXPOSED_MULT } from './guardians/index.js';
import { TILE, BLAST_BREAKS, PUSH_LANDING, STANDABLE } from './terrain.js';
import { computeHit, hazardScale, scaleMinion } from './progression.js';
import { championOf, foeOf } from './foes/index.js';
import { holdsStill, partyOf } from './guardians/shared.js';
import { ENCHANT_MAP, UNDEAD_KEYS, findReaction } from './anvilData.js';

export const combatMethods = {
    // [old] 
    getIncomingDamageMultiplier() { return this.player.hasteTurns > 0 ? 1.5 : 1; },

    // [old] 
    getFovRadius() {
        let r = this.player.baseFov + (this.player.fovAccessory || 0);
        if (this.relics.includes('hunters_instinct')) r += 2;
        if (this.equipped.armor && this.equipped.armor.uniqueEffect === 'vision') r += 2;
        if (this.darknessFloor) r -= 2;
        const floor = this.currentFloor && this.currentFloor();
        if (floor && floor.fovRadius) return floor.fovRadius(this); // the floor's own light rule wins
        return Math.max(3, r);
    },

    // Hazards (traps, lava, barrels, exploders) ignore DEF and grow with depth (spec 5.2)
    hazardDamage(base) {
        const plague = (this.hasCursedItem && this.hasCursedItem('plague_censer')) ? 2 : 1; // Plague Censer curse
        return Math.max(1, Math.round(base * hazardScale(this.level))) * plague;
    },

    // [old]
    damagePlayer(rawDmg, { dot = false, skipIncident = false } = {}) {
        // Divine Shield / Lay on Hands Tier V: no damage of any kind
        if (this.player.immuneTurns > 0) { this.spawnDamageNumber(this.player.x, this.player.y, 'IMMUNE', '#fde68a'); this.fxShieldRipple(this.player.x, this.player.y); return 0; }
        // Titan Wall (Bulwark Golem): immune first, so nothing below is consumed by a blocked hit
        if (this.isPlayerImmune()) { this.spawnDamageNumber(this.player.x, this.player.y, 'IMMUNE', '#a8b59a'); return 0; }
        // Stoneskin (Bulwark Golem): the first direct hit of the floor is blocked outright (never DoT ticks)
        if (!dot && this.stoneskinBlock()) { this.spawnDamageNumber(this.player.x, this.player.y, 'Stoneskin!', '#a8b59a'); return 0; }
        if (!dot && this.refractBlock()) { this.spawnDamageNumber(this.player.x, this.player.y, 'REFRACTED', '#b58ce0'); return 0; } // Quillstone
        let dmg = rawDmg * this.getIncomingDamageMultiplier() * this.companionGuardMult();
        if (this.relics.includes('glass_cannon')) dmg *= 1.15;
        if (this.activeMutators && this.activeMutators.includes('glass')) dmg *= 1.3;
        if (this.relics.includes('stoneheart')) dmg *= 0.9;
        if (this.hasCursedItem('abyssal_ledger')) dmg *= 1.35; // Abyssal Ledger curse
        if (dot && this.hasCursedItem('plague_censer')) dmg *= 2; // Plague Censer curse: DoTs bite twice as hard
        dmg = Math.max(1, Math.ceil(dmg));
        dmg = this.absorbBoneShield(dmg);
        dmg = this.absorbBubble(dmg); // Tidehome Turtle
        dmg = this.manaShieldSplit(dmg);
        // Sanctuary floorOne: while the player stands inside, nothing takes them below 1 HP
        if (this.player.hp - dmg < 1 && this.inSanctuary(this.player, true)) dmg = Math.max(0, this.player.hp - 1);
        this.player.hp -= dmg;
        if (this.player.hp <= 0 && this.relics.includes('phoenix_feather') && !this.phoenixUsed) {
            this.phoenixUsed = true;
            this.player.hp = 1;
            this.spawnLevelUpParticles();
            this.spawnDamageNumber(this.player.x, this.player.y, 'REBORN!', '#fb923c');
            this.logMessage('The Phoenix Feather ignites — you refuse to die!', 'log-level');
            this.bumpStat('phoenixSaves', 1);
        }
        if (this.player.hp < 0) this.player.hp = 0;
        if (this.player.hp > 0 && this.player.hp < this.player.maxHp * 0.3) this.companionBarkAll('lowHp');
        if (!skipIncident && dmg > 0 && this.player.hp > 0 && this.partyMode === 'search' && (this.activeLeaderId || 'hero') !== 'hero' && this.recordPartyIncident) {
            const cls = this.player.classType ? (this.player.classType[0].toUpperCase() + this.player.classType.slice(1)) : 'Hero';
            if (!dot) {
                const reason = this.lastAttacker
                    ? `${cls} is under attack by ${this.lastAttacker} (-${dmg} HP)!`
                    : `${cls} took ${dmg} damage!`;
                this.recordPartyIncident('hero', 'attacked', { reason, x: this.player.x, y: this.player.y });
            } else if (this.player.hp <= this.player.maxHp * 0.35) {
                this.recordPartyIncident('hero', 'critical', { reason: `${cls} is critically injured (-${dmg} HP)!`, x: this.player.x, y: this.player.y });
            }
        }
        return dmg;
    },

    applyDamageToEnemy(enemy, rawDmg, opts = {}) {
        if (enemy.under) { this.spawnDamageNumber(enemy.x, enemy.y, 'UNDER WATER', '#7dd3fc'); return 0; } // the Leviathan has dived
        if (this.foeReflects(enemy, rawDmg, opts)) return 0;
        // Warded affix: a shield that swallows one hit, then recharges a few turns later
        if (enemy.wardCharge > 0) {
            enemy.wardCharge = 0;
            enemy.wardCooldown = 5;
            this.spawnDamageNumber(enemy.x, enemy.y, 'WARDED', '#7dd3fc');
            this.fxNova(enemy.x, enemy.y, '#7dd3fc', 0.9, 360);
            return 0;
        }
        if (!opts.by && !opts.world) this.noteHeroBlow(enemy);
        let mult = 1;
        // A sleeping foe takes double damage from the hit that wakes it (Sentry Keep), unless a hazard woke it first
        if (enemy.asleep) { if (enemy.aware === false) mult *= 2; enemy.asleep = false; enemy.aware = true; }
        if (enemy.affixes && enemy.affixes.includes('armored')) mult *= 0.6;
        // Tank enemies guard nearby allies, soaking some of the damage meant for them
        if (enemy.ai !== 'tank' && this.enemies.some(e => e !== enemy && e.ai === 'tank' && !e.dying && e.hp > 0 && Math.abs(e.x - enemy.x) <= 2 && Math.abs(e.y - enemy.y) <= 2)) {
            mult *= 0.7;
        }
        if (this.player && this.player.forgeDamageBonus) mult *= 1 + this.player.forgeDamageBonus;
        if (this.hasStatus(enemy, 'cursed')) mult *= 1.25; // Curse of Weakness
        if (enemy.exposed > 0) mult *= EXPOSED_MULT; // a guardian beaten at its own trick
        if (this.player && this.player.blessTurns > 0 && !opts.world) mult *= 1.2; // the Dawn Stag's Blessing
        const mark = this.markPct(enemy); // Corvus's mark
        if (mark > 0) mult *= 1 + mark / 100;
        // Opportunist (Rogue passive): more damage to poisoned or stunned enemies
        if (this.hasPassive('opportunist') && (this.hasStatus(enemy, 'poison') || this.hasStatus(enemy, 'stun'))) {
            mult *= 1 + (this.passiveT5('opportunist') ? 0.35 : this.passiveValue('opportunist', 0.2));
            this.passiveSignal('opportunist');
        }
        // Ratio mitigation by the enemy's DEF (reduced by armor pierce if supplied), ±10% spread, rounded once (spec 5.2)
        const pierce = Math.min(75, Math.max(0, opts.pierce || 0));
        const effDef = Math.max(0, (enemy.def || 0) * (1 - pierce / 100));
        const dmg = computeHit(rawDmg, effDef, { mult });
        enemy._lastHitDmg = dmg;
        return dmg;
    },

    // [old] 
    applyStatus(entity, type, turns, opts = {}) {
        if (entity === this.player && type === 'chill' && this.relics && this.relics.includes('frost_walker')) return;
        if (entity && entity.type === 'companion' && type === 'blind' && (entity.blindResist || 0) > 0 && Math.random() < entity.blindResist / 100) {
            this.spawnDamageNumber(entity.x, entity.y, 'RESIST', '#7dd3fc');
            return;
        }
        if (!entity.statuses) entity.statuses = [];
        // Elemental Attunement (Mage passive): burn and chill on enemies last longer
        if (entity !== this.player && (type === 'burn' || type === 'chill') && this.hasPassive('elemental_attunement')) {
            turns += Math.ceil(this.passiveValue('elemental_attunement', 2));
            this.passiveSignal('elemental_attunement');
        }
        const isEnemy = !!(entity && entity !== this.player && entity.type !== 'companion');
        const prevTypes = isEnemy ? entity.statuses.map(s => s.type) : [];
        const cleanOpts = { ...opts };
        if (cleanOpts.source === undefined) delete cleanOpts.source;
        const existing = entity.statuses.find(s => s.type === type);
        if (existing && existing.once && !opts.once) delete existing.once;
        if (existing) { existing.turns = Math.max(existing.turns, turns); Object.assign(existing, cleanOpts); }
        else entity.statuses.push({ type, turns, ...cleanOpts });
        if (isEnemy && !entity.dying && entity.hp > 0 && !this._inReaction) {
            const react = findReaction(prevTypes, type);
            if (react) this.triggerElementReaction(entity, react);
        }
    },

    triggerElementReaction(enemy, reaction) {
        this._inReaction = true;
        try {
            enemy.statuses = (enemy.statuses || []).filter(s => s.type !== reaction.clears);
            this.spawnDamageNumber(enemy.x, enemy.y, reaction.name, reaction.color);
            this.fxNova(enemy.x, enemy.y, reaction.color, 1.8, 420);
            this.logMessage(`${reaction.name} erupts on ${enemy.name}!`, 'log-combat-magic');
            if (this.meta) {
                if (!this.meta.stats) this.meta.stats = {};
                this.meta.stats.reactionsTriggered = (this.meta.stats.reactionsTriggered || 0) + 1;
                if (!Array.isArray(this.meta.stats.reactionsSeen)) this.meta.stats.reactionsSeen = [];
                if (!this.meta.stats.reactionsSeen.includes(reaction.id)) this.meta.stats.reactionsSeen.push(reaction.id);
                if (this.saveMeta) this.saveMeta();
                if (this.checkAchievements) this.checkAchievements();
            }
            const atk = this.getPlayerAttack ? this.getPlayerAttack() : 15;
            if (reaction.id === 'shatter') {
                const raw = Math.max(Math.round(atk * 1.2), Math.round((enemy.maxHp || 100) * (enemy.isBoss ? 0.08 : 0.2)));
                const d = this.applyDamageToEnemy(enemy, raw);
                enemy.hp -= d;
                this.triggerHitFlash(enemy); this.resetGhostDelay(enemy);
                this.spawnDamageNumber(enemy.x, enemy.y, `-${d}`, reaction.color);
            } else if (reaction.id === 'superconduct') {
                this.applyStatus(enemy, 'stun', 1, { source: 'Superconduct' });
                const arcRaw = Math.max(6, Math.round(atk * 0.6));
                this.enemies.forEach(o => {
                    if (o.dying || o.hp <= 0 || Math.max(Math.abs(o.x - enemy.x), Math.abs(o.y - enemy.y)) > 2) return;
                    const d = this.applyDamageToEnemy(o, arcRaw);
                    o.hp -= d; o.aware = true;
                    this.triggerHitFlash(o); this.resetGhostDelay(o);
                    this.spawnDamageNumber(o.x, o.y, `-${d}`, reaction.color);
                });
            } else if (reaction.id === 'toxic_flare') {
                const blastRaw = Math.max(6, Math.round(atk * 0.8));
                this.enemies.forEach(o => {
                    if (o.dying || o.hp <= 0 || Math.max(Math.abs(o.x - enemy.x), Math.abs(o.y - enemy.y)) > 2) return;
                    const d = this.applyDamageToEnemy(o, blastRaw);
                    o.hp -= d; o.aware = true;
                    this.triggerHitFlash(o); this.resetGhostDelay(o);
                    this.spawnDamageNumber(o.x, o.y, `-${d}`, reaction.color);
                    if (o !== enemy && o.hp > 0) this.applyStatus(o, 'burn', 2, { source: 'Toxic Flare' });
                });
            } else if (reaction.id === 'hemorrhage') {
                const bleed = (enemy.statuses || []).find(s => s.type === 'bleed');
                if (bleed) bleed.turns = Math.min(12, bleed.turns * 2);
                const raw = Math.max(Math.round(atk * 0.9), Math.round((enemy.maxHp || 100) * (enemy.isBoss ? 0.05 : 0.12)));
                const d = this.applyDamageToEnemy(enemy, raw);
                enemy.hp -= d;
                this.triggerHitFlash(enemy); this.resetGhostDelay(enemy);
                this.spawnDamageNumber(enemy.x, enemy.y, `-${d}`, reaction.color);
            }
            if (enemy.hp <= 0) enemy.killedBy = reaction.id;
        } finally { this._inReaction = false; }
    },

    triggerEnchantHit(enemy, enchantId, { upgradeLevel = 0, sourceName = '', attackerPos = null } = {}) {
        const enc = ENCHANT_MAP[enchantId];
        if (!enc || !enemy || enemy.dying) return;
        const src = sourceName || enc.name;
        if (enchantId === 'fire') {
            this.applyStatus(enemy, 'burn', 3, { source: src });
        } else if (enchantId === 'frost') {
            this.applyStatus(enemy, 'chill', 3, { source: src });
        } else if (enchantId === 'poison') {
            this.applyStatus(enemy, 'poison', 3, { source: src });
        } else if (enchantId === 'void') {
            this.applyStatus(enemy, 'cursed', 4, { source: src });
        } else if (enchantId === 'bloodletter') {
            this.applyStatus(enemy, 'bleed', 4, { source: src });
        } else if (enchantId === 'radiant') {
            const undead = UNDEAD_KEYS.has(enemy.codexKey);
            const heal = Math.max(1, Math.round(this.player.maxHp * (undead ? 0.08 : 0.04)));
            if (this.player && this.player.hp > 0) this.healPlayer(heal);
            if (undead && enemy.hp > 0) {
                const smite = this.applyDamageToEnemy(enemy, Math.max(4, Math.round(this.getPlayerAttack() * 0.25)));
                enemy.hp -= smite;
                this.spawnDamageNumber(enemy.x, enemy.y, `-${smite}`, '#fde68a');
            }
        } else if (enchantId === 'storm') {
            this.applyStatus(enemy, 'shock', 3, { source: src });
            const maxArcs = 1 + Math.max(0, Math.floor(upgradeLevel || 0));
            const nearby = this.enemies
                .filter(o => o !== enemy && !o.dying && o.hp > 0 && Math.max(Math.abs(o.x - enemy.x), Math.abs(o.y - enemy.y)) <= 3)
                .sort((a, b) => Math.hypot(a.x - enemy.x, a.y - enemy.y) - Math.hypot(b.x - enemy.x, b.y - enemy.y))
                .slice(0, maxArcs);
            const arcRaw = Math.max(4, Math.round(this.getPlayerAttack() * 0.35));
            for (const o of nearby) {
                const d = this.applyDamageToEnemy(o, arcRaw);
                o.hp -= d; o.aware = true;
                this.triggerHitFlash(o); this.resetGhostDelay(o);
                if (this.fxBeam) this.fxBeam(enemy.x, enemy.y, o.x, o.y, '#a5f3fc', 260);
                this.spawnDamageNumber(o.x, o.y, `-${d}`, '#a5f3fc');
            }
        } else if (enchantId === 'gale') {
            if (enemy.isBoss || enemy.hp <= 0) return;
            const from = attackerPos || this.player;
            const dx = Math.sign(enemy.x - from.x), dy = Math.sign(enemy.y - from.y);
            if (dx === 0 && dy === 0) return;
            const nx = enemy.x + dx, ny = enemy.y + dy;
            const pushed = this.pushActor(enemy, dx, dy, 'a gust of wind');
            if (pushed === 'blocked' && this.blocksLine(nx, ny)) {
                this.applyStatus(enemy, 'stun', 1, { source: src });
                this.spawnDamageNumber(enemy.x, enemy.y, 'SLAM!', '#7dd3fc');
            }
        }
    },

    // [old] 
    hasStatus(entity, type) {
        return !!(entity.statuses && entity.statuses.find(s => s.type === type));
    },

    // [old] 
    processStatuses(entity) {
        if (!entity.statuses) entity.statuses = [];
        let skipTurn = false;
        for (let i = entity.statuses.length - 1; i >= 0; i--) {
            const s = entity.statuses[i];
            if (s.type === 'stun') {
                skipTurn = true;
            } else if (!entity.under && (s.type === 'burn' || s.type === 'poison' || s.type === 'bleed')) {
                const dmg = s.type === 'burn' ? (3 + Math.ceil((entity.maxHp || 100) * 0.015)) : Math.ceil((entity.maxHp || 20) * 0.05);
                if (entity === this.player) {
                    this.lastAttacker = s.source
                        ? `${s.source} (${s.type})`
                        : (s.type === 'burn' ? 'burning flames' : 'poison');
                    const actual = this.damagePlayer(dmg, { dot: true });
                    this.spawnDamageNumber(entity.x, entity.y, `-${actual}`, s.type === 'burn' ? '#f97316' : s.type === 'bleed' ? '#dc2626' : '#84cc16');
                    this.resetGhostDelay(entity);
                    if (this.player.hp <= 0) {
                        s.turns--;
                        if (s.turns <= 0) entity.statuses.splice(i, 1);
                        break;
                    }
                } else {
                    entity.hp -= dmg;
                    this.spawnDamageNumber(entity.x, entity.y, `-${dmg}`, s.type === 'burn' ? '#f97316' : s.type === 'bleed' ? '#dc2626' : '#84cc16');
                    this.resetGhostDelay(entity);
                    if (entity.hp <= 0) { entity.killedBy = s.source || s.type; entity.killedByType = s.type; }
                }
                const alwaysSpread = entity !== this.player && this.passiveT5('elemental_attunement');
                if (s.type === 'burn' && entity.hp > 0 && (alwaysSpread || Math.random() < 0.25)) this.spreadBurn(entity);
            }
            s.turns--;
            if (s.turns <= 0) entity.statuses.splice(i, 1);
        }
        return skipTurn;
    },

    // [old] 
    spreadBurn(source) {
        const candidates = [];
        if (source !== this.player && Math.abs(this.player.x - source.x) + Math.abs(this.player.y - source.y) === 1 && !this.hasStatus(this.player, 'burn')) candidates.push(this.player);
        this.enemies.forEach(e => { if (e !== source && !e.dying && Math.abs(e.x - source.x) + Math.abs(e.y - source.y) === 1 && !this.hasStatus(e, 'burn')) candidates.push(e); });
        if (candidates.length > 0) {
            const target = candidates[Math.floor(Math.random() * candidates.length)];
            const burn = source.statuses && source.statuses.find(s => s.type === 'burn');
            const origin = (burn && burn.source) || (source !== this.player && source.name) || 'spreading flames';
            this.applyStatus(target, 'burn', 3, { source: origin });
            this.logMessage('The flames spread!', 'log-combat-enemy');
        }
    },

    // opts.shot: 'ranged' (Ranger shot from range) or 'pointblank' (Ranger hitting an adjacent foe at 70%)
    combatRound(enemyIdx, isBonus = false, opts = {}) {
        const enemy = this.enemies[enemyIdx];
        const shot = opts.shot;
        this.lastPlayerTarget = enemy; // Pack Instinct and companion focus
        this.revealActor(this.player);
        this.addGaugeFromPlayerHit(enemy);
        // Unaware target (or Shadowstep Tier V's next hit): guaranteed critical strike
        const isSneak = !isBonus && (enemy.aware === false || !!this.player.sneakReady);
        // Shadowstep V's charge is only spent when it was what made the hit a sneak attack
        if (isSneak && enemy.aware !== false) this.player.sneakReady = false;
        // Enemy DEF is applied once, inside applyDamageToEnemy
        let rawDmg = this.getPlayerAttack();
        const bounce = shot === 'ranged' ? this.shotPath(this.player, enemy, this.getShotRange()).via : null; // off a crystal
        if (bounce) rawDmg *= BOUNCE_MULT;
        if (shot === 'pointblank') rawDmg = Math.round(rawDmg * RANGER_SHOT.pointBlankMult);
        // Kiting (Ranger passive): a shot right after stepping away hits harder
        if (shot === 'ranged' && this.player.kiteReady && this.hasPassive('kiting')) {
            rawDmg *= 1 + (this.passiveT5('kiting') ? 0.5 : this.passiveValue('kiting', 0.3));
            this.player.kiteReady = false;
            this.passiveSignal('kiting', 'KITE');
        }
        let forcedCrit = false;
        if (this.momentumReady) {
            rawDmg = Math.ceil(rawDmg * 1.5);
            this.momentumReady = false;
            // Loaded Dice + Momentum Engine: the post-kill strike always crits
            if (this.relics.includes('lucky_strikes')) forcedCrit = true;
            this.spawnDamageNumber(enemy.x, enemy.y, 'MOMENTUM!', '#38bdf8');
        }
        let isCrit = false;
        if (isSneak) {
            rawDmg *= this.talents.includes('shadow_step') ? 4.5 : 3;
        } else {
            if (this.relics.includes('lucky_strikes')) {
                this.luckyCounter = (this.luckyCounter || 0) + 1;
                if (this.luckyCounter >= 4) { this.luckyCounter = 0; forcedCrit = true; }
            }
            if (forcedCrit || Math.random() < this.getCritChance() / 100) {
                isCrit = true; rawDmg = Math.ceil(rawDmg * (this.hasCursedItem('shattered_crown') ? 2.5 : 2));
                if (shot === 'ranged' && this.hasPassive('steady_aim') && this.stoodStill()) this.passiveSignal('steady_aim');
            }
            // Eagle Eye: a shot from beyond the longbow's base range
            if (shot === 'ranged' && this.hasPassive('eagle_eye') && Math.max(Math.abs(enemy.x - this.player.x), Math.abs(enemy.y - this.player.y)) > RANGER_SHOT.range) this.passiveSignal('eagle_eye');
        }
        let dmg = this.applyDamageToEnemy(enemy, rawDmg);
        const heal = (amount, color) => {
            if (amount <= 0 || !this.canPlayerHeal()) return;
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + amount);
            this.spawnDamageNumber(this.player.x, this.player.y, `+${amount}`, color);
        };

        if (this.talents.includes('vampiric')) heal(Math.floor(dmg * 0.15), '#34d399');
        if (this.activeMutators && this.activeMutators.includes('bloodlust')) heal(Math.floor(dmg * 0.1), '#fb7185');
        if (this.equipped.weapon && this.equipped.weapon.uniqueEffect === 'lifesteal') heal(Math.floor(dmg * 0.15), '#a855f7');
        if (isCrit && this.talents.includes('executioner')) heal(Math.floor(dmg * 0.25), '#34d399');
        // Cinderheart: every strike sets the target alight
        if (this.equipped.weapon && this.equipped.weapon.uniqueEffect === 'burn_on_hit' && enemy.hp > 0) this.applyStatus(enemy, 'burn', 3, { source: this.equipped.weapon.name });
        // Tidebreaker: every strike chills
        if (this.equipped.weapon && this.equipped.weapon.uniqueEffect === 'chill_on_hit' && enemy.hp > 0) this.applyStatus(enemy, 'chill', 2);
        // Arcane Overload (mage talent): critical hits ignite
        if (isCrit && this.talents.includes('arcane_overload')) this.applyStatus(enemy, 'burn', 3, { source: 'Arcane Overload' });
        // Plague Censer (Black Market): every weapon hit spreads poison and bleed
        if (dmg > 0 && this.hasCursedItem('plague_censer')) {
            this.applyStatus(enemy, 'poison', 3, { source: 'Plague Censer' });
            this.applyStatus(enemy, 'bleed', 3, { source: 'Plague Censer' });
        }

        enemy.hp -= dmg;
        enemy.aware = true;
        const calm = !!(shot && this.settings && this.settings.reduceMotion); // Reduce Motion: no lean, shake or hit-stop from shots
        this.triggerHitFlash(enemy); this.resetGhostDelay(enemy);
        if (shot) {
            // Light hit (spec 5.11): knockback 3; ranged = lean back 2px + arrow streak, point-blank = puff
            this.triggerKnockback(enemy, this.player.x, this.player.y, 3);
            if (shot === 'ranged') {
                if (!calm) this.triggerKnockback(this.player, enemy.x, enemy.y, 2);
                if (bounce) {
                    this.spawnArrowShot(this.player.x, this.player.y, bounce.x, bounce.y);
                    this.later(() => this.spawnArrowShot(bounce.x, bounce.y, enemy.x, enemy.y), 25 * Math.max(1, Math.abs(bounce.x - this.player.x), Math.abs(bounce.y - this.player.y)));
                } else this.spawnArrowShot(this.player.x, this.player.y, enemy.x, enemy.y);
            } else {
                this.spawnPointBlankPuff(enemy.x, enemy.y);
            }
        } else {
            this.triggerKnockback(enemy, this.player.x, this.player.y);
            this.spawnAttackSwipe(this.player.x, this.player.y, enemy.x, enemy.y);
        }
        sfx.playHit();
        if (!calm) this.triggerCameraShake(isSneak ? 8 : (isCrit ? 6 : 4), isSneak ? 180 : (isCrit ? 140 : 100));
        this.spawnBloodParticles(enemy.x, enemy.y, '#fb7185');

        // Enchanted weapons have a chance to trigger their elemental effect
        if (this.equipped.weapon && this.equipped.weapon.enchant && Math.random() < 0.3) {
            this.triggerEnchantHit(enemy, this.equipped.weapon.enchant, {
                upgradeLevel: this.equipped.weapon.upgradeLevel || 0,
                sourceName: this.equipped.weapon.name,
                attackerPos: this.player
            });
        }

        if (dmg > 0) {
            if (isSneak) {
                this.spawnDamageNumber(enemy.x, enemy.y, 'SNEAK ATTACK!', '#facc15');
                this.logMessage(`Sneak Attack! You strike ${enemy.name} for ${dmg}.`, 'log-combat-player');
            } else if (isCrit) {
                this.spawnDamageNumber(enemy.x, enemy.y, 'CRIT!', '#fb923c');
                this.logMessage(`Critical hit! You strike ${enemy.name} for ${dmg}.`, 'log-combat-player');
            } else {
                this.logMessage(`You strike ${enemy.name} for ${dmg}.`, 'log-combat-player');
            }
            this.spawnDamageNumber(enemy.x, enemy.y, `-${dmg}`, shot === 'pointblank' ? '#fda4af' : '#fb7185');
        } else {
            this.logMessage(`${enemy.name}'s ward absorbs your strike.`, 'log-system');
        }

        // Weapon traits change how basic attacks behave, not just their numbers
        const trait = this.equipped.weapon && this.equipped.weapon.weaponTrait;
        if (!isBonus && trait === 'cleave') {
            this.enemies.forEach(o => {
                if (o === enemy || o.dying || Math.abs(o.x - enemy.x) > 1 || Math.abs(o.y - enemy.y) > 1) return;
                // Melee cleave also needs the splash target next to you; a shot splashes around its target
                if (!shot && (Math.abs(o.x - this.player.x) > 1 || Math.abs(o.y - this.player.y) > 1)) return;
                const cd = this.applyDamageToEnemy(o, Math.ceil(rawDmg * 0.5));
                o.hp -= cd; o.aware = true;
                this.triggerHitFlash(o); this.resetGhostDelay(o);
                if (cd > 0) this.spawnDamageNumber(o.x, o.y, `-${cd}`, '#fca5a5');
            });
        } else if (!isBonus && trait === 'bounce' && Math.random() < 0.35) {
            const next = this.enemies.find(o => o !== enemy && !o.dying && Math.hypot(o.x - enemy.x, o.y - enemy.y) <= 3 && this.fog[o.y] && this.fog[o.y][o.x] === 2);
            if (next) {
                const bd = this.applyDamageToEnemy(next, Math.ceil(rawDmg * 0.6));
                next.hp -= bd; next.aware = true;
                this.triggerHitFlash(next); this.resetGhostDelay(next);
                this.fxBeam(enemy.x, enemy.y, next.x, next.y, '#fde68a', 300);
                if (bd > 0) this.spawnDamageNumber(next.x, next.y, `-${bd}`, '#fde68a');
                this.logMessage(`Your strike ricochets into ${next.name}!`, 'log-combat-player');
            }
        }

        // Steady Aim Tier V: a critical shot pierces into the next enemy behind the target
        if (shot === 'ranged' && isCrit && this.passiveT5('steady_aim')) this.pierceBehind(enemy, rawDmg);

        if (enemy.hp <= 0 && !calm) { this.hitStop(70); this.triggerCameraShake(10, 150); }
        this.checkEnemyDeaths();

        // Berserker's Fury talent: below 30% HP, chance to immediately strike again
        if (!isBonus && this.talents.includes('berserker') && this.player.hp > 0 && this.player.hp < this.player.maxHp * 0.3 && enemy.hp > 0 && !enemy.dying && Math.random() < 0.3) {
            this.logMessage(`Berserker's Fury! You strike again!`, 'log-combat-player');
            this.combatRound(enemyIdx, true, opts);
        }
    },

    triggerArsenalOnKill(enemy) {
        let blasted = false;
        const p = this.player;
        if (!p || p.hp <= 0) return false;
        for (const it of [this.equipped && this.equipped.weapon, this.equipped && this.equipped.shield]) {
            const k = it && it.arsenalOnKill;
            if (!k) continue;
            if (k.kind === 'explode' && !enemy._noArsenalExplode) {
                const baseDmg = enemy._lastHitDmg || Math.max(10, this.getPlayerAttack());
                this.enemies.forEach(o => {
                    if (o === enemy || o.dying || o.hp <= 0 || Math.max(Math.abs(o.x - enemy.x), Math.abs(o.y - enemy.y)) !== 1) return;
                    const bd = this.applyDamageToEnemy(o, Math.ceil(baseDmg * k.pct / 100), { world: true });
                    o.hp -= bd; o.aware = true;
                    this.triggerHitFlash(o); this.resetGhostDelay(o);
                    if (bd > 0) this.spawnDamageNumber(o.x, o.y, `-${bd}`, '#fb923c');
                    if (o.hp <= 0) { o._noArsenalExplode = true; blasted = true; }
                });
                this.spawnSparks(enemy.x, enemy.y);
            } else if (k.kind === 'healHp') {
                this.healPlayer(Math.max(1, Math.round(p.maxHp * k.pct / 100)));
            } else if (k.kind === 'healMp') {
                const gain = Math.min(p.maxMp - p.mp, k.amount);
                if (gain > 0) { p.mp += gain; this.spawnDamageNumber(p.x, p.y, `+${gain} MP`, '#60a5fa'); }
            } else if (k.kind === 'cdRefund') {
                const cut = k.turns || 1;
                for (const key of ['skillCooldown', 'skillCooldown2', 'skillCooldown3', 'ultimateCooldown']) {
                    if (p[key] > 0) p[key] = Math.max(0, p[key] - cut);
                }
            }
        }
        return blasted;
    },

    checkEnemyDeaths() {
        let blasted = false;
        // A guardian under water keeps its health, whatever reached it
        for (const e of this.enemies) if (e.under && e.hp < e.heldHp) e.hp = e.heldHp;
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const enemy = this.enemies[i];
            if (enemy.hp <= 0 && !enemy.dying) {
                enemy.dying = true;
                enemy.deathTimer = 1.0;
                const xp = this.grantXp(enemy.xpReward);
                this.logMessage(`Vanquished ${enemy.name}! (+${xp} XP)`, 'log-level');
                this.grantCompanionXp(xp);
                this.recordKill(enemy);
                if (this.onKillPassives(enemy)) blasted = true;
                this.spreadPoisonOnDeath(enemy);
                const deathFloor = this.currentFloor && this.currentFloor();
                if (deathFloor && deathFloor.onEnemyDeath) deathFloor.onEnemyDeath(this, enemy); // the Hunter's trophy

                // On-kill relic and talent effects
                const siphon = this.relics.includes('soul_siphon');
                const sigil = this.relics.includes('vampire_sigil');
                const mayHeal = this.canPlayerHeal();
                if (siphon && sigil) {
                    // Vampire Sigil + Soul Siphon synergy: every kill fully restores HP and MP
                    if (mayHeal) this.player.hp = this.player.maxHp;
                    this.player.mp = this.player.maxMp;
                    this.spawnDamageNumber(
                        this.player.x, this.player.y,
                        mayHeal ? 'RESTORED' : 'MP FULL',
                        mayHeal ? '#34d399' : '#60a5fa'
                    );
                } else {
                    if (siphon) this.player.mp = Math.min(this.player.maxMp, this.player.mp + 5);
                    if (sigil && mayHeal) {
                        const heal = Math.ceil(this.player.maxHp * 0.05);
                        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
                        this.spawnDamageNumber(this.player.x, this.player.y, `+${heal}`, '#34d399');
                    }
                }
                if (this.talents.includes('deaths_due')) this.player.mp = Math.min(this.player.maxMp, this.player.mp + 8);
                for (const it of [this.equipped.accessory, this.equipped.shield]) {
                    if (it && it.uniqueEffect === 'soul_heal' && mayHeal) {
                        const heal = Math.ceil(this.player.maxHp * 0.05);
                        this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
                        this.spawnDamageNumber(this.player.x, this.player.y, `+${heal}`, '#a855f7');
                    }
                }
                for (const it of [this.equipped.weapon, this.equipped.shield]) {
                    if (it && it.uniqueEffect === 'mana_on_kill') {
                        const gain = Math.min(this.player.maxMp - this.player.mp, 6);
                        if (gain > 0) {
                            this.player.mp += gain;
                            this.spawnDamageNumber(this.player.x, this.player.y, `+${gain} MP`, '#60a5fa');
                        }
                    }
                }
                if (this.triggerArsenalOnKill(enemy)) blasted = true;
                if (this.relics.includes('momentum')) this.momentumReady = true;

                // Exploders burst on death
                if (enemy.ai === 'exploder') {
                    this.logMessage(`${enemy.name} explodes!`, 'log-combat-enemy');
                    if (Math.abs(this.player.x - enemy.x) <= 1 && Math.abs(this.player.y - enemy.y) <= 1) {
                        this.lastAttacker = enemy.name;
                        const bdmg = this.damagePlayer(this.hazardDamage(15));
                        this.spawnDamageNumber(this.player.x, this.player.y, `-${bdmg}`, '#fb7185');
                        this.triggerHitFlash(this.player); this.resetGhostDelay(this.player); this.triggerCameraShake(10, 200);
                    }
                }
                // Volatile affix: the corpse leaves a hazard behind
                if (enemy.affixes && enemy.affixes.includes('volatile') && this.map[enemy.y] && this.map[enemy.y][enemy.x] === 1) {
                    const biome = this.textures.currentBiome;
                    if (biome === 'forges') this.map[enemy.y][enemy.x] = 7;
                    else if (biome === 'void') this.map[enemy.y][enemy.x] = 8;
                    else this.placeSpike(enemy.x, enemy.y);
                    this.spawnSparks(enemy.x, enemy.y);
                    this.logMessage(`${enemy.name} bursts, scarring the floor.`, 'log-combat-enemy');
                }

                if (enemy.noDrop) {
                    // Lost to the chasm: the XP counts, the loot falls with it
                } else if (enemy.isBoss) {
                    const item = this.generateProceduralItem('legendary');
                    item.x = enemy.x; item.y = enemy.y; item.popZ = 0; item.popVz = 5;
                    this.itemsOnGround.push(item);
                    this.logMessage(`The guardian drops: ${item.name} (LEGENDARY)!`, 'log-loot');
                    this.dropGoldAt(enemy.x, enemy.y, 100 + this.level * 10);
                    this.dropRelicAt(enemy.x, enemy.y);
                    this.recordBossKill(enemy.codexKey);
                    this.guardianFell(enemy);
                    // Its bound helpers fade with it (no XP or loot: they were part of the guardian)
                    let freed = 0;
                    this.enemies.forEach(m => {
                        if (m.boundToBoss && !m.dying) { m.hp = 0; m.dying = true; m.deathTimer = 1.0; freed++; }
                    });
                    if (freed > 0) this.logMessage('With their master fallen, the bound servants crumble to dust.', 'log-system');
                } else if (enemy.codexKey === 'mimic') {
                    this.dropLootAt(enemy.x, enemy.y);
                    this.dropGoldAt(enemy.x, enemy.y, 40 + this.level * 6);
                } else {
                    if (championOf(enemy)) this.dropLootAt(enemy.x, enemy.y, Math.random() < 0.15 ? 'legendary' : 'epic');
                    else if (Math.random() < 0.4 || enemy.elite) this.dropLootAt(enemy.x, enemy.y);
                    if (Math.random() < 0.6) this.dropGoldAt(enemy.x, enemy.y, Math.floor(Math.random() * 10 + this.level * 3));
                    if (enemy.elite && (enemy.isChampion || Math.random() < 0.15)) {
                        this.dropRelicAt(enemy.x, enemy.y);
                        this.logMessage('The champion was hoarding a relic!', 'log-loot');
                    }
                }
                this.foeFell(enemy); // last, so whatever it leaves lands on the settled floor
                this.companionDawn(); // the Dawn Stag: any foe's death, guardians and falls too
                if (!enemy.isBoss && !enemy.noDrop) { this.companionPilfer(enemy); this.companionKillKit(enemy); } // Nyx; Chompers, Sporeling
                // Burst, sound, and shake fire on the pop frame (see popEnemy in the game loop)
                this.checkLevelUp();
            }
        }
        // Corpse Blast may have killed more enemies: process them too
        if (blasted) this.checkEnemyDeaths();
    },

    // [old] 
    explodeBarrel(x, y) {
        this.logMessage('A barrel explodes!', 'log-combat-enemy');
        sfx.playHurt();
        this.triggerCameraShake(14, 250);
        this.spawnDeathBurst({ x, y, color: '#f97316' });

        if (Math.abs(this.player.x - x) <= 1 && Math.abs(this.player.y - y) <= 1) {
            this.lastAttacker = 'an exploding barrel';
            const dmg = this.damagePlayer(this.hazardDamage(18));
            this.triggerHitFlash(this.player); this.resetGhostDelay(this.player);
            this.spawnDamageNumber(this.player.x, this.player.y, `-${dmg}`, '#fb7185');
            if (dmg > 0) this.logMessage(`Caught in the blast for ${dmg}!`, 'log-combat-enemy');
        }

        this.enemies.forEach(e => {
            if (e.dying) return;
            if (Math.abs(e.x - x) <= 1 && Math.abs(e.y - y) <= 1) {
                const dmg = this.applyDamageToEnemy(e, this.hazardDamage(22), { world: true });
                e.hp -= dmg;
                this.triggerHitFlash(e); this.resetGhostDelay(e);
                this.spawnDamageNumber(e.x, e.y, `-${dmg}`, '#fb7185');
            }
        });

        (this.allies || []).forEach(c => {
            if (c.type !== 'companion' || c.down) return;
            if (Math.abs(c.x - x) <= 1 && Math.abs(c.y - y) <= 1) {
                const dmg = this.damageCompanion(c, this.hazardDamage(18), 'an exploding barrel');
                if (dmg > 0) this.spawnDamageNumber(c.x, c.y, `-${dmg}`, '#fb7185');
            }
        });

        // On floors with blastPush (Sundered Span) the blast shoves everyone around it one tile outward
        const blastFloor = this.currentFloor && this.currentFloor();
        if (blastFloor && blastFloor.blastPush) {
            const near = a => a && !a.dying && !a.down && a.hp > 0 && Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) === 1;
            [...this.enemies.filter(near), ...(this.allies || []).filter(near)]
                .forEach(a => this.pushActor(a, Math.sign(a.x - x), Math.sign(a.y - y), 'an exploding barrel'));
        }

        // The blast sets webs alight, breaks crates (chaining barrels) and cracks secret walls open
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const tx = x + dx, ty = y + dy;
                if (tx < 0 || tx >= this.mapWidth || ty < 0 || ty >= this.mapHeight) continue;
                const t = this.map[ty][tx];
                if (this.blastTerrain(tx, ty, 'an exploding barrel')) continue;
                if (t === 4 && BLAST_BREAKS.has(t)) this.breakDestructibleAt(tx, ty, null); // null: a blast, not a bump
                else if (t === 9 && BLAST_BREAKS.has(t)) this.openSecretWallAt(tx, ty);
            }
        }

        this.checkEnemyDeaths();
        if (this.player.hp <= 0) this.handleGameOver();
    },

    processEnemyAI(tickStatuses = true) {
        this._catchUp = !tickStatuses;
        this.enemies.forEach(enemy => {
            if (enemy.dying) return;
            if (tickStatuses) {
                const stunned = this.processStatuses(enemy);
                if (enemy.hp <= 0) return;
                this.guardianTick(enemy, stunned);
                this.foeTick(enemy, stunned);
                if (stunned) { this.logMessage(`${enemy.name} is stunned!`, 'log-system'); return; }

                // Warded affix recharges its shield a few turns after it breaks
                if (enemy.affixes && enemy.affixes.includes('warded') && !enemy.wardCharge) {
                    enemy.wardCooldown = (enemy.wardCooldown || 0) - 1;
                    if (enemy.wardCooldown <= 0) enemy.wardCharge = 1;
                }
            } else {
                if (enemy.hp <= 0 || this.hasStatus(enemy, 'stun')) return;
            }

            // Floors with their own idle rules (Sentry Keep: sleepers, patrols) run unaware foes themselves
            const idleFloor = !enemy.aware && enemy.ai !== 'rooted' && this.currentFloor && this.currentFloor();
            if (idleFloor && idleFloor.unawareTurn && idleFloor.unawareTurn(this, enemy)) return;
            this.loseInGrass(enemy);
            this.updateEnemyAwareness(enemy);
            const tickMoveBleed = (ox, oy) => {
                if ((enemy.x !== ox || enemy.y !== oy) && enemy.hp > 0 && !enemy.dying && this.hasStatus(enemy, 'bleed')) {
                    const bd = Math.max(1, Math.ceil((enemy.maxHp || 20) * 0.04));
                    enemy.hp -= bd;
                    this.spawnDamageNumber(enemy.x, enemy.y, `-${bd}`, '#dc2626');
                    this.resetGhostDelay(enemy);
                    if (enemy.hp <= 0) enemy.killedBy = 'bleed';
                }
            };
            if (!enemy.aware) {
                if (enemy.search && enemy.ai !== 'rooted') { const ox = enemy.x, oy = enemy.y; this.stepSearch(enemy); tickMoveBleed(ox, oy); }
                return;
            }
            delete enemy.search;

            if (tickStatuses) enemy.combatTurns = (enemy.combatTurns || 0) + 1;
            const ox1 = enemy.x, oy1 = enemy.y;
            this.runEnemyAction(enemy);
            tickMoveBleed(ox1, oy1);
            const swift = enemy.affixes && enemy.affixes.includes('swift');
            // Frenzied affix: once a fight drags on, it starts acting twice
            const frenzied = enemy.affixes && enemy.affixes.includes('frenzied') && enemy.combatTurns >= 6;
            if (tickStatuses && frenzied && enemy.combatTurns === 6) this.logMessage(`${enemy.name} works itself into a frenzy!`, 'log-combat-enemy');
            if ((swift || frenzied) && !enemy.dying && enemy.hp > 0 && this.player.hp > 0) {
                const ox2 = enemy.x, oy2 = enemy.y;
                this.runEnemyAction(enemy);
                tickMoveBleed(ox2, oy2);
            }
        });
        this._catchUp = false;
        this.checkEnemyDeaths();
    },

    // [old] 
    updateEnemyAwareness(enemy) {
        if (enemy.aware) return;
        const detectRadius = enemy.elite ? 5 : 3.5;
        const inView = !!(this.fog[enemy.y] && this.fog[enemy.y][enemy.x] === 2);
        if (!inView) return;
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        const candidates = this.partyMode === 'search' && this.getStandingParty
            ? this.getStandingParty()
            : (leader ? [leader] : []);
        for (const m of candidates) {
            // Searching enemies can't spot a hero standing in smoke (spec 5.12)
            if (m === this.player && enemy.search && this.playerInSmoke()) continue;
            if (this.actorHidden(m, enemy)) continue; // tall grass
            const dist = Math.hypot(m.x - enemy.x, m.y - enemy.y);
            if (dist <= detectRadius) {
                enemy.aware = true;
                delete enemy.search;
                this.logMessage(`${enemy.name} notices ${m === this.player ? 'you' : m.name}!`, 'log-combat-enemy');
                return;
            }
        }
    },

    // Searching (spec 5.12): walk to the remembered tile, wait there, then give up.
    // A tile it cannot reach counts as reached, so a searcher never gets stuck.
    stepSearch(enemy) {
        const s = enemy.search;
        // Same movement rules as a normal step: diagonal debt, chill stumbles, snare traps
        if (enemy.diagDebt >= 10) { enemy.diagDebt -= 10; return; }
        if (this.hasStatus(enemy, 'chill') && Math.random() < 0.4) return;
        let walked = false;
        if (enemy.x !== s.x || enemy.y !== s.y) {
            const blockers = this.enemies.filter(e => !e.dying && e !== enemy).concat(this.allies);
            const path = AStar.findPath(
                this.map, this.mapWidth, this.mapHeight, enemy, { x: s.x, y: s.y }, blockers,
                (x, y) => this.map[y][x] === 6, undefined,
                { allowDiagonal: true, isCornerSolid: (x, y) => this.isDiagonalCornerSolid(x, y), tileCost: this.hazardPathCost(enemy) }
            );
            const next = path[0];
            if (next && !(next.x === this.player.x && next.y === this.player.y) && !this.allies.some(a => a.x === next.x && a.y === next.y)) {
                const isDiag = next.x !== enemy.x && next.y !== enemy.y;
                const from = { x: enemy.x, y: enemy.y };
                enemy.x = next.x; enemy.y = next.y;
                if (isDiag) enemy.diagDebt = (enemy.diagDebt || 0) + 4;
                walked = true;
                this.checkPlayerTrapTrigger(enemy);
                this.enterTile(enemy, { from });
            }
        }
        if (!walked && --s.wait <= 0) {
            delete enemy.search;
            if (this.fog[enemy.y] && this.fog[enemy.y][enemy.x] === 2) this.logMessage(`${enemy.name} gives up the search.`, 'log-system');
        }
    },

    // Poison Blade Tier V: a poisoned enemy's death passes the poison to its neighbours
    spreadPoisonOnDeath(enemy) {
        const s = enemy.statuses && enemy.statuses.find(st => st.type === 'poison' && st.spreads);
        if (!s) return;
        this.enemies.forEach(o => {
            if (o === enemy || o.dying || o.hp <= 0 || Math.max(Math.abs(o.x - enemy.x), Math.abs(o.y - enemy.y)) !== 1) return;
            this.applyStatus(o, 'poison', 5, { source: s.source, spreads: true });
            this.fxUplift(o.x, o.y, '#84cc16', 4, 600);
        });
    },

    // A cursed enemy deals 40% less (Curse of Weakness)
    enemyAttackPower(enemy) {
        return enemy.atk * (this.hasStatus(enemy, 'cursed') ? 0.6 : 1) * this.foePower(enemy) * this.chilledFoeMult(enemy);
    },

    // Bone Armor soaks damage first; Tier V shatters outward for the full shield when it breaks
    absorbBoneShield(dmg) {
        const p = this.player;
        if (!(p.boneShield > 0)) return dmg;
        const soak = Math.min(p.boneShield, dmg);
        p.boneShield -= soak;
        if (soak > 0) this.spawnBone(p.x, p.y); // a chip of bone falls with every absorbed hit
        if (p.boneShield <= 0) {
            p.boneShield = 0;
            this.logMessage('Your Bone Armor shatters!', 'log-combat-enemy');
            this.fxNova(p.x, p.y, '#e7e5e4', 1.6, 480);
            if (p.boneShieldT5) {
                const blast = p.boneShieldMax || 0;
                this.enemies.forEach(e => {
                    if (e.dying || Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) !== 1) return;
                    const d = this.applyDamageToEnemy(e, blast, { world: true });
                    e.hp -= d; this.triggerHitFlash(e); this.resetGhostDelay(e);
                    this.spawnDamageNumber(e.x, e.y, `-${d}`, '#e7e5e4');
                });
                this.checkEnemyDeaths();
            }
        }
        return dmg - soak;
    },

    playerInSmoke() {
        const p = this.player;
        return !!(this.smokeClouds && this.smokeClouds.some(c => c.turns > 0 && Math.max(Math.abs(c.x - p.x), Math.abs(c.y - p.y)) <= 1));
    },

    // Smoke clouds (and later zones) count down after the enemies have acted
    tickFieldEffects() {
        const p = this.player;
        this.tickTerrain(); // before immunity runs down, so this turn's shield still counts
        if (p && p.immuneTurns > 0) p.immuneTurns--;
        this.tickTitanWall();
        this.tickPartyBoons();
        // Fire spreads along webs one ring per turn, and burning actors light the web they stand on
        this.tickWildfire();
        this.igniteUnderBurningActors();
        // Holy zones (Consecration) burn every enemy standing inside
        if (this.zones && this.zones.length) {
            this.zones.forEach(z => {
                if (z.sanctuary) { this.tickSanctuary(z); z.turns--; return; }
                if (z.acid) {
                    const age = (this.player.turnNo || 0) - z.born; // by the clock: bile can land during a turn or after it
                    if (age > 0) for (const a of partyOf(this)) if (a.x === z.x && a.y === z.y) this.terrainStrike(a, { base: 5, source: z.source, color: '#bef264', what: 'The acid', verb: 'burns' });
                    z.turns = z.life - age; return;
                }
                if (z.poisonCloud) { this.tickPoisonCloud(z); z.turns--; return; }
                // Wildfire (from terrain) burns the party too; skill-made fire spares it
                if (z.wildfire) {
                    const inZone = a => a && !a.down && Math.abs(a.x - z.x) <= z.r && Math.abs(a.y - z.y) <= z.r;
                    if (inZone(this.player)) this.applyStatus(this.player, 'burn', 3, { source: z.source });
                    (this.allies || []).forEach(a => { if (inZone(a)) this.applyStatus(a, 'burn', 3, { source: z.source }); });
                }
                this.enemies.forEach(e => {
                    if (e.dying || e.hp <= 0 || Math.abs(e.x - z.x) > z.r || Math.abs(e.y - z.y) > z.r) return;
                    if (z.burnFloor) { this.applyStatus(e, 'burn', 3, { source: z.source }); return; }
                    const d = this.applyDamageToEnemy(e, z.dmg, { world: true });
                    e.hp -= d; e.aware = true;
                    this.triggerHitFlash(e); this.resetGhostDelay(e);
                    this.spawnDamageNumber(e.x, e.y, `-${d}`, '#fde68a');
                    if (e.hp <= 0) e.killedBy = z.source;
                });
                z.turns--;
            });
            this.zones = this.zones.filter(z => z.turns > 0);
            this.checkEnemyDeaths();
        }
        if (this.smokeClouds && this.smokeClouds.length) {
            this.smokeClouds.forEach(c => c.turns--);
            this.smokeClouds = this.smokeClouds.filter(c => c.turns > 0);
        }
    },

    pickEnemyTarget(enemy) {
        const taunter = this.tauntTarget ? this.tauntTarget(enemy, true) : null;
        if (taunter) return taunter;
        const party = this.getStandingParty ? this.getStandingParty() : (this.player ? [this.player] : []);
        if (party.length <= 1) return this.player;
        const lost = this.actorHidden(this.player, enemy); // the hero is in tall grass: go for someone it can see
        if (!lost && this.partyMode !== 'search' && !(this.isCompanionLeading && this.isCompanionLeading())) {
            return this.player;
        }
        let best = null;
        let bestDist = Infinity;
        for (const m of party) {
            if (m === this.player && this.playerInSmoke && this.playerInSmoke()) continue;
            if (this.actorHidden(m, enemy)) continue;
            const d = Math.hypot(m.x - enemy.x, m.y - enemy.y);
            if (d < bestDist) { bestDist = d; best = m; }
        }
        return best || this.player;
    },

    // [old] 
    runEnemyAction(enemy) {
        const target = this.pickEnemyTarget(enemy) || this.player;
        const turnFloor = this.currentFloor && this.currentFloor();
        if (turnFloor && turnFloor.enemyTurn && turnFloor.enemyTurn(this, enemy, target)) return; // floor rules (leashes, the Watcher)
        const isCompTarget = target !== this.player;
        const dist = Math.hypot(target.x - enemy.x, target.y - enemy.y);
        const inView = !!(this.fog[enemy.y] && this.fog[enemy.y][enemy.x] === 2);
        const arenaActive = this.isBossArena || this.isEndlessArena;
        if (!arenaActive && !(enemy.aware ? (inView || dist <= 16) : (dist <= 8 && inView))) return; // Out of aggro range or hidden
        const kit = enemy.isBoss ? guardianOf(enemy) : null; // a new biome's guardian, with its own moves
        if (kit && enemy.gs && enemy.gs.move && this.guardianTurn(enemy, target)) return;
        if (enemy.diagDebt >= 10) {
            enemy.diagDebt -= 10;
            return; // diagonal steps cost ~1.4x turns; recover before acting again
        }
        if (this.foeTurn(enemy, target, inView)) return; // a new biome's enemy, with its own trick
        if (enemy.ai === 'rooted' && holdsStill(this, enemy, target)) return;

        if (kit && enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.5) {
            enemy.phase = 2;
            this.logMessage(`${enemy.name} enters a devastating second phase!`, 'log-combat-enemy');
            this.triggerCameraShake(14, 300);
            if (kit.onHalf) kit.onHalf(this, enemy);
            return;
        }
        if (enemy.isBoss && enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.5) {
            enemy.phase = 2;
            this.logMessage(`${enemy.name} enters a devastating second phase!`, 'log-combat-enemy');
            this.triggerCameraShake(14, 300);
            const tide = enemy.codexKey === 'tidemother';
            const minion = tide
                ? { name: 'Brine Spawn', icon: '🦐', color: '#5eead4', codexKey: 'brine_spawn', ...scaleMinion({ hp: 20, atk: 7, def: 1, xp: 25 }, this.level) }
                : { name: 'Bound Wraith', icon: '👻', color: '#a855f7', codexKey: 'bound_wraith', ...scaleMinion({ hp: 30, atk: 8, def: 1, xp: 25 }, this.level) };
            for (let i = 0; i < (tide ? 3 : 2); i++) {
                const sx = enemy.x + (Math.random() < 0.5 ? 2 : -2) + (i === 2 ? 1 : 0);
                const sy = enemy.y + (Math.random() < 0.5 ? 2 : -2);
                if (this.isFreeSpawnTile(sx, sy)) {
                    this.enemies.push({ x: sx, y: sy, visualX: sx, visualY: sy, name: minion.name, hp: minion.hp, maxHp: minion.hp, atk: minion.atk, def: minion.def, xpReward: minion.xp, icon: minion.icon, color: minion.color, codexKey: minion.codexKey, ai: 'melee', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: minion.hp, ghostDelay: 0, dying: false, deathTimer: 0, boundToBoss: true });
                }
            }
            if (tide) {
                // The flood rises: currents spread across the arena floor
                for (let i = 0; i < 6; i++) {
                    const cx = target.x + Math.floor(Math.random() * 9) - 4;
                    const cy = target.y + Math.floor(Math.random() * 9) - 4;
                    if (!(cx === target.x && cy === target.y)) this.placeCurrent(cx, cy, 3);
                }
                this.logMessage('The water surges across the arena floor!', 'log-combat-enemy');
            }
            return;
        }

        if (enemy.isBoss && enemy.phase === 2 && (this.ascensionTier || 0) >= 2 && enemy.hp <= enemy.maxHp * 0.25) {
            enemy.phase = 3;
            this.logMessage(`${enemy.name} sheds its restraint — a third phase begins!`, 'log-combat-enemy');
            this.triggerCameraShake(16, 320);
        }

        if (kit && (!enemy.gs || !enemy.gs.move) && this.guardianTurn(enemy, target)) return;

        if (enemy.ai === 'telegraph' && (inView || enemy.isBoss) && !(kit && enemy.gs.move)) {
            if (enemy.isBoss && enemy.phase === 3 && dist <= 7 && Math.random() < 0.4) {
                for (let dy = -2; dy <= 2; dy++) {
                    for (let dx = -2; dx <= 2; dx++) {
                        if (Math.max(Math.abs(dx), Math.abs(dy)) !== 2) continue;
                        const tx = target.x + dx, ty = target.y + dy;
                        if (tx < 0 || tx >= this.mapWidth || ty < 0 || ty >= this.mapHeight) continue;
                        if (this.map[ty][tx] === 0 || this.map[ty][tx] === 4) continue;
                        this.telegraphs.push({ x: tx, y: ty, turnsLeft: 1, dmg: this.markPower(enemy) * 1.3, spawnTime: Date.now(), thin: true, source: enemy.name, ...(kit ? { clean: true } : {}) });
                    }
                }
                this.logMessage(`${enemy.name} calls down a ring of devastation!`, 'log-combat-enemy');
                return;
            }
            if (enemy.isBoss && !kit && enemy.phase >= 2 && dist <= 6 && Math.random() < 0.35) {
                // Charge: telegraph a line of tiles toward the target, then strike along it
                const dx = Math.sign(target.x - enemy.x), dy = Math.sign(target.y - enemy.y);
                for (let step = 1; step <= 3; step++) {
                    const tx = enemy.x + dx * step, ty = enemy.y + dy * step;
                    if (tx < 0 || tx >= this.mapWidth || ty < 0 || ty >= this.mapHeight || this.map[ty][tx] === 0 || this.map[ty][tx] === 4) break;
                    this.telegraphs.push({x: tx, y: ty, turnsLeft: 1, dmg: this.markPower(enemy) * 1.5, spawnTime: Date.now(), thin: true, source: enemy.name});
                }
                this.logMessage(`${enemy.name} charges forward!`, 'log-combat-enemy');
                return;
            }
            if (dist <= 4 && Math.random() < (enemy.phase >= 2 ? 0.4 : 0.3)) { // Chance to cast AoE if near
                this.telegraphs.push({x: target.x, y: target.y, turnsLeft: 1, dmg: this.markPower(enemy) * 2, spawnTime: Date.now(), source: enemy.name, ...(kit ? { clean: true } : {})});
                this.logMessage(`${enemy.name} begins a massive attack!`, 'log-combat-enemy');
                return;
            }
        }

        // Beside crystals an archer needs a clear line or a bounce; elsewhere its old, looser rule stands
        const refract = enemy.ai === 'ranged' && this.crystals().length ? this.shotPath(enemy, target, ENEMY_BOUNCE_RANGE) : null;
        const bounce = refract ? refract.via : null;
        if (enemy.ai === 'ranged' && (inView || bounce)) {
            const power = bounce && !(foeOf(enemy) && foeOf(enemy).trueBounce) ? BOUNCE_MULT : 1;
            const foe = foeOf(enemy) ? this.foeState(enemy) : null, winded = !!foe && this.player.turnNo - (foe.backed || -9) <= 1; // the new archers can be cornered
            if (dist < 2.5 && !bounce && !winded) {
                // Kite: the target closed the distance, so back off instead of standing and shooting point-blank
                let best = null, bestDist = dist, hemmed = false;
                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        if (dx === 0 && dy === 0) continue;
                        const nx = enemy.x + dx, ny = enemy.y + dy;
                        if (nx < 0 || nx >= this.mapWidth || ny < 0 || ny >= this.mapHeight) continue;
                        if (!STANDABLE.has(this.map[ny][nx])) { if (this.map[ny][nx] >= TILE.ICE) hemmed = true; continue; }
                        if (dx !== 0 && dy !== 0 && this.isDiagonalCornerSolid(nx, enemy.y) && this.isDiagonalCornerSolid(enemy.x, ny)) continue;
                        if (this.player && this.player.x === nx && this.player.y === ny) continue;
                        if (this.enemies.some(e => e !== enemy && !e.dying && e.x === nx && e.y === ny)) continue;
                        if (this.allies.some(a => a.x === nx && a.y === ny)) continue;
                        const nd = Math.hypot(target.x - nx, target.y - ny);
                        if (nd > bestDist) { bestDist = nd; best = { x: nx, y: ny }; }
                    }
                }
                if (best) {
                    if (foe) foe.backed = this.player.turnNo;
                    const isDiag = best.x !== enemy.x && best.y !== enemy.y;
                    this.spawnFootstepDust(enemy.x, enemy.y);
                    const from = { x: enemy.x, y: enemy.y };
                    enemy.x = best.x; enemy.y = best.y;
                    if (isDiag) enemy.diagDebt = (enemy.diagDebt || 0) + 4;
                    this.enterTile(enemy, { from });
                }
                if (best || !hemmed) return; // hemmed in by ice, beams or the like: stand and shoot
            }
            if (refract ? refract.clear || bounce : (dist === Math.floor(dist) || dist < 4)) { // Roughly line of sight
                if (this.enemyShotDazzled(enemy)) return;
                if (isCompTarget) {
                    const shieldedAtFire = target.titanWall > 0;
                    this.flyShot({ x: enemy.visualX, y: enemy.visualY }, { x: target.visualX, y: target.visualY }, bounce, '#d1d5db', () => {
                        if (this.gameOverHandled || !this.player || target.down) return;
                        if (shieldedAtFire) { this.spawnDamageNumber(target.x, target.y, 'IMMUNE', '#a8b59a'); return; }
                        const dmg = this.damageCompanion(target, this.enemyAttackPower(enemy) * power, enemy.name, enemy);
                        this.spawnSparks(target.x, target.y);
                        if (dmg > 0) this.logMessage(`${enemy.name} ${enemy.codexKey === 'siren' ? 'sings at' : 'shoots'} ${target.name} for ${dmg}!`, 'log-combat-enemy');
                        if (enemy.codexKey === 'siren' && Math.random() < 0.35) this.applyStatus(target, 'chill', 2);
                        if (dmg > 0 && !target.down) this.foeShot(enemy, target);
                        if (enemy.affixes && enemy.affixes.includes('vampiric') && dmg > 0) {
                            const heal = Math.floor(dmg * 0.3);
                            enemy.hp = Math.min(enemy.maxHp, enemy.hp + heal);
                            this.spawnDamageNumber(enemy.x, enemy.y, `+${heal}`, '#34d399');
                        }
                        if (!this.worldPhase && !this.partyAlert && this.partyAlertQueue && this.partyAlertQueue.length > 0 && this.surfaceNextPartyAlert) {
                            this.surfaceNextPartyAlert();
                        }
                    });
                    return;
                }
                // Shoot player. Immunity is judged when the arrow is loosed, not when it lands,
                // so a shield that expires mid-flight still blocks it.
                const shieldedAtFire = this.player.immuneTurns > 0 || this.isPlayerImmune();
                this.flyShot({ x: enemy.visualX, y: enemy.visualY }, { x: this.player.visualX, y: this.player.visualY }, bounce, '#d1d5db', () => {
                    if (this.gameOverHandled || !this.player) return;
                    if (shieldedAtFire) { this.spawnDamageNumber(this.player.x, this.player.y, 'IMMUNE', '#fde68a'); return; }
                    if (this.tryAvoidAttack(enemy, false)) return;
                    this.lastAttacker = enemy.name;
                    const dmg = this.damagePlayer(computeHit(this.enemyAttackPower(enemy) * power, this.getPlayerDefense()));
                    this.triggerHitFlash(this.player); this.triggerKnockback(this.player, enemy.x, enemy.y); this.resetGhostDelay(this.player);
                    this.spawnBloodParticles(this.player.x, this.player.y, '#fb7185');
                    this.spawnSparks(this.player.x, this.player.y);
                    this.spawnDamageNumber(this.player.x, this.player.y, `-${dmg}`, '#fb7185');
                    if (dmg > 0) this.logMessage(`${enemy.name} ${enemy.codexKey === 'siren' ? 'sings at' : 'shoots'} you for ${dmg}!`, 'log-combat-enemy');
                    if (enemy.codexKey === 'siren' && Math.random() < 0.35) this.applyStatus(this.player, 'chill', 2);
                    if (dmg > 0) this.foeShot(enemy, this.player);
                    if (enemy.affixes && enemy.affixes.includes('vampiric')) {
                        const heal = Math.floor(dmg * 0.3);
                        enemy.hp = Math.min(enemy.maxHp, enemy.hp + heal);
                        this.spawnDamageNumber(enemy.x, enemy.y, `+${heal}`, '#34d399');
                    }
                    if (this.player.hp <= 0) this.handleGameOver();
                    else if (!this.worldPhase && !this.partyAlert && this.partyAlertQueue && this.partyAlertQueue.length > 0 && this.surfaceNextPartyAlert) {
                        this.surfaceNextPartyAlert();
                    }
                });
                return;
            }
        }

        if (enemy.ai === 'summoner' && (inView || arenaActive) && Math.random() < 0.2) {
            // Summon minion
            let sx = enemy.x + (Math.random() < 0.5 ? 1 : -1);
            let sy = enemy.y + (Math.random() < 0.5 ? 1 : -1);
            if (this.isFreeSpawnTile(sx, sy)) {
                const vs = scaleMinion({ hp: 10, atk: 5, def: 0, xp: 5 }, this.level);
                this.enemies.push({ x: sx, y: sy, visualX: sx, visualY: sy, name: 'Void Spawn', hp: vs.hp, maxHp: vs.hp, atk: vs.atk, def: vs.def, xpReward: vs.xp, icon: '👾', color: '#a855f7', codexKey: 'void_spawn', ai: 'melee', statuses: [], aware: true, elite: false, affixes: [], hitFlash: 0, knockX: 0, knockY: 0, ghostHp: vs.hp, ghostDelay: 0, dying: false, deathTimer: 0 });
                this.logMessage(`${enemy.name} summons a minion!`, 'log-system');
                return;
            }
        }

        if (enemy.ai === 'trapper' && inView && dist > 2 && dist <= 6 && Math.random() < 0.35) {
            // Weave a hex trap near the target instead of closing in
            const tx = target.x + Math.floor(Math.random() * 3) - 1;
            const ty = target.y + Math.floor(Math.random() * 3) - 1;
            if (this.map[ty] && this.map[ty][tx] === 1 && !(tx === target.x && ty === target.y)) {
                this.placeSpike(tx, ty);
                this.logMessage(`${enemy.name} weaves a hex trap!`, 'log-combat-enemy');
                return;
            }
        }

        // Taunted: the taunting companion takes the blow while it stands in reach
        const taunter = this.tauntTarget(enemy);
        if (taunter) { this.enemyHitsCompanion(enemy, taunter); return; }

        if (isCompTarget && dist <= 1.5 && this.hasClearLine(enemy.x, enemy.y, target.x, target.y)) {
            this.enemyHitsCompanion(enemy, target);
            return;
        }

        // A standing companion next to this enemy draws the blow (always when the player is out of reach)
        const nearCompanion = this.companionInReach(enemy);
        const distPlayer = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y);
        if (nearCompanion && (distPlayer > 1.5 || Math.random() < 0.3)) { this.enemyHitsCompanion(enemy, nearCompanion); return; }
        if (!isCompTarget && distPlayer <= 1.5 && this.hasClearLine(enemy.x, enemy.y, this.player.x, this.player.y)) {
            if (this.enemyBlindMiss(enemy)) return;
            if (this.tryAvoidAttack(enemy, true)) return;
            // A devoted companion at your side sometimes takes the hit for you
            const bodyguard = this.companionBodyguard();
            if (bodyguard && Math.random() < 0.15) {
                this.logMessage(`${bodyguard.name} leaps in front of the blow!`, 'log-combat-player');
                this.enemyHitsCompanion(enemy, bodyguard);
                return;
            }
            this.lastAttacker = enemy.name;
            const dmg = this.damagePlayer(computeHit(this.enemyAttackPower(enemy), this.getPlayerDefense()));
            if (this.talents.includes('thorns') || (this.equipped.shield && this.equipped.shield.uniqueEffect === 'thorns')) {
                let thornsPct = 0.25;
                // Shield Wall (warrior talent): reflection grows as your HP drops
                if (this.talents.includes('shield_wall')) thornsPct += 0.25 * (1 - this.player.hp / this.player.maxHp);
                let ret = this.applyDamageToEnemy(enemy, Math.floor(dmg * thornsPct));
                enemy.hp -= ret; this.spawnDamageNumber(enemy.x, enemy.y, `-${ret}`, '#facc15');
                this.triggerHitFlash(enemy); this.resetGhostDelay(enemy);
            }
            this.triggerHitFlash(this.player); this.triggerKnockback(this.player, enemy.x, enemy.y); this.resetGhostDelay(this.player);
            this.spawnAttackSwipe(enemy.x, enemy.y, this.player.x, this.player.y);
            sfx.playHurt(); this.triggerCameraShake(8, 200);
            this.spawnBloodParticles(this.player.x, this.player.y, '#fb7185');
            this.spawnDamageNumber(this.player.x, this.player.y, `-${dmg}`, '#fb7185');
            this.logMessage(dmg > 0 ? `${enemy.name} hits you for ${dmg}!` : `${enemy.name}'s blow can't touch you.`, 'log-combat-enemy');
            if (enemy.codexKey === 'drowned_husk' && Math.random() < 0.3) {
                this.applyStatus(this.player, 'chill', 2);
                this.logMessage('Freezing water seeps into your armor.', 'log-combat-enemy');
            }
            if (enemy.codexKey === 'tide_leech') {
                const drink = Math.floor(dmg * 0.4);
                enemy.hp = Math.min(enemy.maxHp, enemy.hp + drink);
                if (drink > 0) this.spawnDamageNumber(enemy.x, enemy.y, `+${drink}`, '#2dd4bf');
            }
            if (enemy.affixes && enemy.affixes.includes('vampiric')) {
                const heal = Math.floor(dmg * 0.3);
                enemy.hp = Math.min(enemy.maxHp, enemy.hp + heal);
                this.spawnDamageNumber(enemy.x, enemy.y, `+${heal}`, '#34d399');
            }
        } else {
            if (this.hasStatus(enemy, 'chill') && Math.random() < 0.4) return; // Chilled: sometimes fails to close the distance
            const blockers = this.enemies.filter(e => !e.dying).concat(this.allies.filter(a => a !== target));
            const path = AStar.findPath(
                this.map, this.mapWidth, this.mapHeight, enemy, target, blockers,
                (x, y) => this.map[y][x] === 6, undefined,
                { allowDiagonal: true, isCornerSolid: (x, y) => this.isDiagonalCornerSolid(x, y), tileCost: this.hazardPathCost(enemy) }
            );
            if (path.length > 0) {
                const next = path[0];
                if ((this.player.x !== next.x || this.player.y !== next.y) && !this.allies.some(a => a.x === next.x && a.y === next.y)) {
                    const isDiag = next.x !== enemy.x && next.y !== enemy.y;
                    this.spawnFootstepDust(enemy.x, enemy.y);
                    const from = { x: enemy.x, y: enemy.y };
                    enemy.x = next.x; enemy.y = next.y;
                    if (isDiag) enemy.diagDebt = (enemy.diagDebt || 0) + 4;
                    this.checkPlayerTrapTrigger(enemy);
                    this.enterTile(enemy, { from });
                }
            }
        }
    },

    // One step for an enemy moved by a floor rule, with the normal step rules: diagonal debt,
    // the chill stumble, no stepping onto the hero or anyone else, traps and terrain.
    floorEnemyStep(enemy, next) {
        if (!next || enemy.ai === 'rooted') return false;
        if (enemy.diagDebt >= 10) { enemy.diagDebt -= 10; return false; }
        if (this.hasStatus(enemy, 'chill') && Math.random() < 0.4) return false;
        if (this.player.x === next.x && this.player.y === next.y) return false;
        if (this.allies.some(a => a.x === next.x && a.y === next.y)) return false;
        if (this.enemies.some(e => e !== enemy && !e.dying && e.x === next.x && e.y === next.y)) return false;
        const isDiag = next.x !== enemy.x && next.y !== enemy.y;
        this.spawnFootstepDust(enemy.x, enemy.y);
        const from = { x: enemy.x, y: enemy.y };
        enemy.x = next.x; enemy.y = next.y;
        if (isDiag) enemy.diagDebt = (enemy.diagDebt || 0) + 4;
        this.checkPlayerTrapTrigger(enemy);
        this.enterTile(enemy, { from });
        return true;
    },

    // [old] 
    checkPlayerTrapTrigger(enemy) {
        const idx = this.playerTraps.findIndex(t => t.x === enemy.x && t.y === enemy.y);
        if (idx === -1) return;
        const trap = this.playerTraps[idx];
        this.playerTraps.splice(idx, 1);
        if (trap.mine) { this.mineBlast(trap); return; }
        const dmg = this.applyDamageToEnemy(enemy, trap.dmg, { world: true });
        enemy.hp -= dmg;
        this.applyStatus(enemy, 'stun', 2);
        this.triggerHitFlash(enemy); this.resetGhostDelay(enemy);
        this.spawnDamageNumber(enemy.x, enemy.y, `-${dmg}`, '#ca8a04');
        this.spawnShards(enemy.x, enemy.y, '#78350f');
        this.logMessage(`${enemy.name} triggers your snare trap!`, 'log-combat-player');
        sfx.playHit();
        this.checkEnemyDeaths();
    },

    // [new] 
    recruitRescuedAlly(x, y) {
        const pick = CAPTIVE_BARKS[Math.floor(Math.random() * CAPTIVE_BARKS.length)];
        // A companion may stand (or lie) on the captive's tile already
        if (this.allies.some(a => a.x === x && a.y === y)) ({ x, y } = this.freeTileBeside(x, y) || { x, y });
        this.allies.push({ x, y, visualX: x, visualY: y, icon: '🧑‍🤝‍🧑', color: '#facc15', name: pick.name, type: 'rescued', turnsLeft: 40, atk: 6 + this.level, hitFlash: 0, knockX: 0, knockY: 0 });
        this.logMessage(`${pick.name} joins you for the rest of this floor!`, 'log-loot');

        const act = this.level >= 9 ? 3 : (this.level >= 5 ? 2 : 1);
        const actLine = this.settings.storyMode && pick.id && CAPTIVE_ACT_LINES[pick.id] && CAPTIVE_ACT_LINES[pick.id][act];
        if (actLine) {
            if (!this.meta.stats) this.meta.stats = {};
            if (!this.meta.stats.captiveActLinesSeen) this.meta.stats.captiveActLinesSeen = [];
            const seenKey = `${pick.id}_${act}`;
            if (!this.meta.stats.captiveActLinesSeen.includes(seenKey)) {
                this.meta.stats.captiveActLinesSeen.push(seenKey);
                this.saveMeta();
                this.showLoreToast(`🗣️ ${actLine}`);
                this.updateStatsUI();
                this.checkAchievements();
                return;
            }
        }

        const classBark = pick.id && CAPTIVE_CLASS_BARKS[pick.id] && CAPTIVE_CLASS_BARKS[pick.id][this.player.classType];
        this.showLoreToast(classBark ? `🗣️ ${classBark}` : `🗣️ ${pick.name}: "${pick.bark}"`);
        this.updateStatsUI();
        this.checkAchievements();
    },

    // [old] 
    updateAllies() {
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        for (let i = this.allies.length - 1; i >= 0; i--) {
            const a = this.allies[i];
            if (a.type === 'companion') {
                if (this.activeLeaderId === a.cid && !a.down) continue;
                this.companionTurn(a);
                continue;
            }
            if (a.turnsLeft !== undefined && !a.floorLong) {
                a.turnsLeft--;
                if (a.turnsLeft <= 0) {
                    this.logMessage(`${a.name} fades away.`, 'log-system');
                    this.allies.splice(i, 1);
                    this.updateStatsUI();
                    continue;
                }
            }
            if (a.machine) { this.machineTurn(a); continue; }
            const target = this.enemies.find(e => !e.dying && e.hp > 0 && Math.abs(e.x - a.x) + Math.abs(e.y - a.y) <= 1);
            if (target) {
                const dmg = this.applyDamageToEnemy(target, a.atk, { by: a });
                target.hp -= dmg;
                this.triggerHitFlash(target); this.resetGhostDelay(target);
                this.spawnDamageNumber(target.x, target.y, `-${dmg}`, a.color);
                if (target.hp <= 0 && a.spectral) this.spectralKill(a);
                continue;
            }
            const dist = Math.hypot(leader.x - a.x, leader.y - a.y);
            if (dist > 1.5) {
                const blockers = this.enemies.filter(e => !e.dying).concat(this.allies.filter(x => x !== a));
                const path = AStar.findPath(
                    this.map, this.mapWidth, this.mapHeight, a, leader, blockers,
                    (x, y) => this.map[y][x] === 6, undefined,
                    { allowDiagonal: true, isCornerSolid: (x, y) => this.isDiagonalCornerSolid(x, y), tileCost: this.hazardPathCost(a) }
                );
                if (path.length > 0 && !(path[0].x === leader.x && path[0].y === leader.y) && !(path[0].x === this.player.x && path[0].y === this.player.y)) { const from = { x: a.x, y: a.y }; a.x = path[0].x; a.y = path[0].y; this.enterTile(a, { from }); }
            }
        }
        if (this.isCompanionLeading && this.isCompanionLeading() && this.heroAiTurn) {
            this.heroAiTurn();
        }
        this.checkEnemyDeaths();
    },

    // [new] 
    checkChampionTelegraph() {
        if (this.enemies.some(e => e.isBoss && !e.dying && this.fog[e.y] && this.fog[e.y][e.x] === 2)) this.companionBarkAll('boss');
        const champ = this.enemies.find(e => e.isChampion && !e.telegraphed && !e.dying && this.foeVisible(e));
        if (champ) {
            champ.telegraphed = true;
            const names = (champ.affixes || []).map(a => AFFIX_NAMES[a] || a).join(' + ');
            const named = championOf(champ);
            this.showLoreToast(named ? `⚠️ ${champ.name} (${names}). ${named.tip}` : `⚠️ Champion ahead: ${names}`);
            return;
        }
        const elite = this.enemies.find(e => e.elite && !e.dying && this.foeVisible(e));
        if (elite) this.showTutorialTip('elite', 'Elites (named enemies) hit much harder and carry a special affix — worth extra caution or a quick retreat.');
    },

    // Tiles that stop arrows, teleports and sight lines: walls, crates, locked doors, secret and class walls.
    blocksLine(x, y) {
        const t = this.map[y] && this.map[y][x];
        return t === undefined || t === 0 || t === 4 || t === 6 || t === 9 || t === 10;
    },

    // Solid tiles/objects that pinch a diagonal step shut when both orthogonal sides are occupied.
    isDiagonalCornerSolid(x, y) {
        return this.blocksLine(x, y) ||
            this.chests.some(c => !c.opened && c.x === x && c.y === y) ||
            this.shrines.some(s => s.x === x && s.y === y);
    },

    // Grid cells from (x0,y0) toward (x1,y1), start excluded (Bresenham). With maxLen the
    // line keeps going past the end point in the same direction until it has maxLen cells.
    traceLine(x0, y0, x1, y1, maxLen = 0) {
        let dx = x1 - x0, dy = y1 - y0;
        if (dx === 0 && dy === 0) return [];
        if (maxLen > 0) {
            const k = Math.ceil(maxLen / Math.max(Math.abs(dx), Math.abs(dy)));
            dx *= k; dy *= k;
        }
        const ex = x0 + dx, ey = y0 + dy;
        const sx = Math.sign(dx), sy = Math.sign(dy);
        const adx = Math.abs(dx), ady = -Math.abs(dy);
        let err = adx + ady, x = x0, y = y0;
        const cells = [];
        while (x !== ex || y !== ey) {
            const e2 = 2 * err;
            if (e2 >= ady) { err += ady; x += sx; }
            if (e2 <= adx) { err += adx; y += sy; }
            cells.push({ x, y });
            if (maxLen > 0 && cells.length >= maxLen) break;
        }
        return cells;
    },

    // True when nothing solid sits between the two tiles (the end tile itself is not checked),
    // including diagonal steps pinched shut by two solid tiles.
    hasClearLine(x0, y0, x1, y1) {
        const cells = this.traceLine(x0, y0, x1, y1);
        let px = x0, py = y0;
        for (let i = 0; i < cells.length; i++) {
            const c = cells[i];
            if (c.x !== px && c.y !== py && this.blocksLine(c.x, py) && this.blocksLine(px, c.y)) return false;
            if (i < cells.length - 1 && this.blocksLine(c.x, c.y)) return false;
            px = c.x; py = c.y;
        }
        return true;
    },

    // --- Ranger basic attack (spec 5.5) ---
    // A visible enemy 2..range tiles away (Chebyshev) with a clear line. Adjacent foes are point-blank bumps.
    canShootEnemy(enemy) {
        const p = this.player;
        if (!p || p.classType !== 'ranger' || !enemy || enemy.dying || enemy.hp <= 0) return false;
        if (!this.foeVisible(enemy)) return false;
        const d = Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y));
        if (d < 2 || d > this.getShotRange()) return false;
        const path = this.shotPath(p, enemy, this.getShotRange());
        return path.clear || !!path.via;
    },

    // Valid targets, nearest first (Chebyshev, then straight-line distance)
    getShootTargets({ bounce = true } = {}) {
        const p = this.player;
        const cheb = e => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
        return this.enemies.filter(e => this.canShootEnemy(e) && (bounce || this.hasClearLine(p.x, p.y, e.x, e.y)))
            .sort((a, b) => cheb(a) - cheb(b) || Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    },

    // Shoot one enemy; costs a turn like a melee attack. Returns whether the shot fired.
    rangerShoot(enemy) {
        if (!this.canShootEnemy(enemy)) return false;
        this.spellCast = null;
        const idx = this.enemies.indexOf(enemy);
        if (idx === -1) return false;
        this.player.path = [];
        this.combatRound(idx, false, { shot: 'ranged' });
        // Disengage Tier V: the shot after the leap doesn't use the turn
        if (this.player.freeShot) { this.player.freeShot = false; this.updateStatsUI(); this.saveAutosave(); return true; }
        this.postTurnSystems();
        return true;
    },

    // F / LB: shoot the nearest valid target; with none, say so and keep the turn
    shootNearest() {
        const target = this.getShootTargets()[0];
        if (!target) { this.logMessage('No target in range.', 'log-system'); return false; }
        return this.rangerShoot(target);
    },

    // An open floor tile nobody stands on: no living enemy, not the player, no ally.
    // Shove an actor one tile. Onto chasm it falls; onto open ground (hazards included) it moves.
    // The hero and guardians are never shoved. Returns 'moved', 'fell' or 'blocked'.
    pushActor(actor, dx, dy, source = '') {
        if (!actor || actor === this.player || actor.isBoss || actor.dying || actor.down || actor.hp <= 0) return 'blocked';
        if (dx === 0 && dy === 0) return 'blocked';
        const nx = actor.x + dx, ny = actor.y + dy;
        const t = this.map[ny] && this.map[ny][nx];
        if (t === 11) return this.fallIntoChasm(actor, nx, ny, source);
        if (!PUSH_LANDING.has(t)) return 'blocked';
        const taken = (this.player.x === nx && this.player.y === ny)
            || this.enemies.some(e => !e.dying && e.x === nx && e.y === ny)
            || (this.allies || []).some(a => a.x === nx && a.y === ny);
        if (taken) return 'blocked';
        const from = { x: actor.x, y: actor.y };
        actor.x = nx; actor.y = ny;
        if (this.spawnFootstepDust) this.spawnFootstepDust(nx, ny);
        if (!actor.type) this.checkPlayerTrapTrigger(actor);
        this.enterTile(actor, { from });
        return 'moved';
    },

    // Foes die to the fall (XP, no loot). Companions are hauled back up, knocked down, beside the leader.
    fallIntoChasm(actor, x, y, source = '') {
        const visible = this.fog[y] && this.fog[y][x] === 2;
        if (!actor.type) {
            actor.x = x; actor.y = y;
            actor.hp = 0; actor.killedBy = 'a fall'; actor.noDrop = true;
            if (visible) this.logMessage(`${actor.name} falls into the chasm!`, 'log-combat-player');
            return 'fell';
        }
        const leader = (this.getActiveLeader && this.getActiveLeader()) || this.player;
        const spot = this.freeTileBeside(leader.x, leader.y) || { x: leader.x, y: leader.y };
        actor.x = actor.visualX = spot.x; actor.y = actor.visualY = spot.y;
        if (actor.type === 'companion') {
            this.knockDownCompanion(actor, source || 'a fall');
            this.logMessage(`${actor.name} is pulled back up, badly hurt.`, 'log-combat-enemy');
        }
        return 'fell';
    },

    // The nearest free, safe tile: the eight beside (cx, cy) first, then outward over ground that can be crossed.
    freeTileBeside(cx, cy) {
        const seen = new Set([`${cx},${cy}`]);
        let ring = [[cx, cy]];
        for (let depth = 0; depth < 6 && ring.length; depth++) {
            const next = [];
            for (const [rx, ry] of ring) {
                for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
                    const x = rx + dx, y = ry + dy, k = `${x},${y}`;
                    if (seen.has(k) || !this.map[y] || this.map[y][x] === undefined) continue;
                    seen.add(k);
                    if (this.isFreeSpawnTile(x, y)) return { x, y };
                    if (STANDABLE.has(this.map[y][x]) || this.map[y][x] >= TILE.ICE) next.push([x, y]);
                }
            }
            ring = next;
        }
        return null;
    },

    // Floors with a fall cost (Sundered Span): the drop takes a share of max HP, never the last point.
    // The footstep for the tile the hero lands on; the kind is kept for tests and replays.
    playStepFor(tile) {
        const kind = tile === 8 ? 'web' : tile === 15 ? 'water' : tile === 7 ? 'lava' : (tile === 16 || this.floorType === 'span') ? 'bridge' : 'stone';
        this.lastStepKind = kind;
        sfx.playStep(kind);
    },

    // A short buzz on phones; off when the Vibration setting is off or the device has none.
    vibrate(ms) {
        if (!this.settings || this.settings.vibration === false) return false;
        if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
        try { return navigator.vibrate(ms); } catch { return false; }
    },

    applyFloorFallDamage() {
        const floor = this.currentFloor && this.currentFloor();
        if (!floor || !floor.fallDamage) return;
        const loss = Math.round(this.player.maxHp * floor.fallDamage);
        this.player.hp = Math.max(1, this.player.hp - loss);
        this.spawnDamageNumber(this.player.x, this.player.y, `-${loss}`, '#fb7185');
    },

    isFreeSpawnTile(x, y) {
        if (!this.map[y] || !STANDABLE.has(this.map[y][x])) return false;
        if (this.player && this.player.x === x && this.player.y === y) return false;
        if (this.enemies.some(e => !e.dying && e.x === x && e.y === y)) return false;
        return !this.allies.some(a => a.x === x && a.y === y);
    },

    // [new] 
    castFovFrom(ox, oy, radius, rays = 144) {
        if (ox < 0 || ox >= this.mapWidth || oy < 0 || oy >= this.mapHeight) return;
        this.fog[oy][ox] = 2;
        for (let i = 0; i < rays; i++) {
            const dx = Math.cos((i / rays) * Math.PI * 2);
            const dy = Math.sin((i / rays) * Math.PI * 2);
            let rx = ox + 0.5, ry = oy + 0.5;
            for (let step = 0; step < radius; step += 0.25) {
                const tx = Math.floor(rx), ty = Math.floor(ry);
                if (tx < 0 || tx >= this.mapWidth || ty < 0 || ty >= this.mapHeight) break;
                this.fog[ty][tx] = 2;
                const atOrigin = tx === ox && ty === oy; // a light on a solid tile (brazier) still shines out
                if (!atOrigin && (this.map[ty][tx] === 0 || this.map[ty][tx] === 4 || this.map[ty][tx] === 9 || this.map[ty][tx] === 10)) break;
                rx += dx * 0.25; ry += dy * 0.25;
            }
        }
    },

    updateFOV() {
        for (let y = 0; y < this.mapHeight; y++) {
            for (let x = 0; x < this.mapWidth; x++) {
                if (this.fog[y][x] === 2) this.fog[y][x] = 1;
            }
        }
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        if (!leader) return;
        const radius = this.getFovRadius();
        this.castFovFrom(leader.x, leader.y, radius, 144);
        const secondaryRadius = Math.max(3, Math.min(5, radius));
        const party = this.getStandingParty ? this.getStandingParty() : [];
        for (const m of party) {
            if (m === leader) continue;
            const cheb = Math.max(Math.abs(m.x - leader.x), Math.abs(m.y - leader.y));
            if (this.partyMode === 'search' || cheb > 2) {
                this.castFovFrom(m.x, m.y, secondaryRadius, 96);
            }
        }
        if (this.partyAlert && Number.isFinite(this.partyAlert.x) && Number.isFinite(this.partyAlert.y)) {
            this.castFovFrom(this.partyAlert.x, this.partyAlert.y, Math.min(4, secondaryRadius), 72);
        }
        this.reflectSight();
        this.notePlates();
        const fovFloor = this.currentFloor && this.currentFloor();
        if (fovFloor && fovFloor.afterFOV) fovFloor.afterFOV(this); // extra light sources (braziers)
        this.checkChampionTelegraph();
    },

    // [old] 
    executeTurn(dx, dy) {
        if (!this.player) return;
        if (this.isCompanionLeading && this.isCompanionLeading()) {
            const c = this.getActiveLeader();
            if (c.path && c.path.length > 0) c.path = [];
            this.processCompanionAction(c, c.x + dx, c.y + dy);
            return;
        }
        if (this.player.path.length > 0) this.player.path = [];
        this.processAction(this.player.x + dx, this.player.y + dy);
    },

    // [new] 
    // Drowned Depths currents carry an actor up to three tiles downstream, chaining
    // into further current tiles, and stop at walls, enemies and solid objects.
    rideCurrent() { return this.rideCurrentFor(this.player); },

    rideCurrentFor(actor) {
        if (!actor) return;
        const isHero = actor === this.player;
        let moved = 0;
        for (let guard = 0; guard < 8; guard++) {
            const cur = this.currents && this.currents[`${actor.x},${actor.y}`];
            if (!cur) break;
            const nx = actor.x + cur.dx, ny = actor.y + cur.dy;
            const t = this.map[ny] && this.map[ny][nx];
            const blocked = t === undefined || t === 0 || t === 4 || t === 6 || t === 9 || t === 10 || t === 3 ||
                (!isHero && (t === 11 || t === 13 || t === 14)) ||
                this.enemies.some(e => !e.dying && e.x === nx && e.y === ny) ||
                (!isHero && this.player.x === nx && this.player.y === ny) ||
                this.allies.some(a => a !== actor && a.x === nx && a.y === ny) ||
                this.shrines.some(sh => sh.x === nx && sh.y === ny) || this.chests.some(c => !c.opened && c.x === nx && c.y === ny);
            if (blocked) break;
            actor.x = nx; actor.y = ny;
            moved++;
            if (moved >= 3 && this.map[ny][nx] !== 15) break;
            if (this.map[ny][nx] !== 15) break;
        }
        if (moved > 0) {
            actor.path = [];
            this.spawnFootstepDust(actor.x, actor.y);
            const isEnemy = this.enemies.includes(actor);
            if (!isEnemy || (this.fog[actor.y] && this.fog[actor.y][actor.x] === 2)) {
                this.logMessage(isHero ? (moved > 1 ? 'The current drags you along!' : 'The current shoves you aside.') : `The current sweeps ${actor.name} along!`, 'log-system');
            }
            // Only the party picks up loot where the current drops it
            if (!isEnemy && (isHero || actor.type === 'companion') && this.pickupAllAt) this.pickupAllAt(actor.x, actor.y);
        }
    },

    breakDestructibleAt(targetX, targetY, by = this.player) {
        const obj = this.destructibles.find(d => d.x === targetX && d.y === targetY);
        if (obj && this.hitFloorObject && this.hitFloorObject(obj, by)) return;
        const dIdx = this.destructibles.findIndex(d => d.x === targetX && d.y === targetY);
        const isBarrel = dIdx !== -1 && this.destructibles[dIdx].type === 'barrel';
        const under = dIdx !== -1 ? this.destructibles[dIdx].under : undefined;
        if (dIdx !== -1) this.destructibles.splice(dIdx, 1);
        this.map[targetY][targetX] = under !== undefined ? under : 1; // a barrel on mine rail leaves the rail
        if (isBarrel) {
            this.explodeBarrel(targetX, targetY);
        } else {
            this.spawnShards(targetX, targetY, '#92400e');
            this.spawnBloodParticles(targetX, targetY, '#b45309');
            sfx.playHit();
            this.triggerCameraShake(5, 100);
            if (Math.random() < 0.4) this.dropGoldAt(targetX, targetY, 5 + this.level * 2);
        }
    },

    unlockDoorAt(targetX, targetY) {
        if (this.player.keys > 0) {
            this.player.keys--;
            this.map[targetY][targetX] = 1;
            sfx.playLoot();
            this.logMessage('Unlocked the vault door.', 'log-loot');
            this.bumpStat('vaultsOpened', 1);
            this.updateStatsUI();
            return true;
        }
        this.logMessage('The door is locked. You need a key.', 'log-system');
        return false;
    },

    openSecretWallAt(targetX, targetY) {
        const idx = this.secretWalls.findIndex(w => w.x === targetX && w.y === targetY);
        if (idx !== -1) this.secretWalls.splice(idx, 1);
        this.map[targetY][targetX] = 1;
        this.spawnShards(targetX, targetY, '#78716c');
        this.triggerCameraShake(6, 150);
        sfx.playHit();
        const item = this.generateProceduralItem('rare_plus');
        item.x = targetX; item.y = targetY; item.popZ = 0; item.popVz = 4.5;
        this.itemsOnGround.push(item);
        this.logMessage('The wall crumbles, revealing a hidden cache!', 'log-loot');
    },

    interactShrineAt(shrineIndex, targetX, targetY, actor = this.player) {
        const shrine = this.shrines[shrineIndex];
        const isHero = actor === this.player;
        if (!isHero && (shrine.type === 'blood' || shrine.type === 'curse' || shrine.type === 'haste' || shrine.type === 'forge')) {
            this.logMessage('Only your Hero can commune with this altar — switch to Hero (V).', 'log-system');
            return false;
        }
        if (shrine.type === 'merchant') {
            this.showTutorialTip('shrine_merchant', 'Merchant Camps sell potions and gear for the gold you collect. No enemies here — spend freely.');
            this.openShop();
        } else if (shrine.type === 'black_market') {
            this.showTutorialTip('shrine_black_market', 'The Wandering Black Market sells cursed pacts: real power, real costs, for the rest of the run.');
            this.openBlackMarket();
        } else if (shrine.type === 'anvil') {
            this.showTutorialTip('shrine_anvil', 'The Anvil enchants equipment or fuses 3 matching items into a better one. Worth a visit every camp.');
            this.openAnvil();
        } else if (shrine.type === 'blood') {
            this.player.hp = Math.max(1, Math.floor(this.player.hp * 0.7));
            this.addPlayerModifier({ id: this.nextModifierId('blood_altar'), stat: 'atk', type: 'pct', value: 10 });
            this.logMessage('Sacrificed health for power at Blood Altar.', 'log-system');
            this.shrines.splice(shrineIndex, 1);
        } else if (shrine.type === 'purify') {
            const cost = 15 + this.level * 3;
            if (this.player.gold >= cost) {
                this.player.gold -= cost;
                if (isHero) {
                    if (this.canPlayerHeal()) this.player.hp = this.player.maxHp;
                    this.player.mp = this.player.maxMp; this.player.statuses = [];
                    this.logMessage(this.canPlayerHeal() ? `Purified for ${cost} gold! Health and Mana restored.` : `Purified for ${cost} gold! Mana restored — your Blood Oath refuses the healing.`, 'log-level');
                } else {
                    actor.hp = actor.maxHp;
                    actor.statuses = [];
                    this.logMessage(`${actor.name} purified for ${cost} gold! Health restored.`, 'log-level');
                }
                this.shrines.splice(shrineIndex, 1);
                this.updateStatsUI();
            } else {
                this.logMessage(`Not enough gold to purify (needs ${cost}).`, 'log-system');
            }
        } else if (shrine.type === 'haste') {
            this.player.hasteTurns = 50;
            sfx.playMagic();
            this.logMessage('Haste! You move with unnatural speed for 50 turns... but you feel exposed.', 'log-level');
            this.shrines.splice(shrineIndex, 1);
        } else if (shrine.type === 'gamble') {
            const cost = 30 + this.level * 5;
            if (this.player.gold < cost) {
                this.logMessage(`The Gambling Shrine demands ${cost} gold for a roll.`, 'log-system');
            } else {
                this.player.gold -= cost;
                const roll = Math.random();
                if (roll < 0.40) {
                    this.logMessage('The dice betray you. The shrine consumes your offering.', 'log-combat-enemy');
                } else if (roll < 0.70) {
                    const win = cost * 2;
                    this.dropGoldAt(targetX, targetY, win);
                    this.spawnGoldSparkles(targetX, targetY);
                    this.logMessage(`The shrine spits out ${win} gold!`, 'log-loot');
                } else if (roll < 0.90) {
                    this.dropLootAt(targetX, targetY);
                    this.logMessage('The shrine dispenses a mystery prize!', 'log-loot');
                } else {
                    const it = this.generateProceduralItem('rare_plus');
                    it.x = targetX; it.y = targetY; it.popZ = 0; it.popVz = 4;
                    this.itemsOnGround.push(it);
                    this.dropRelicAt(targetX, targetY);
                    this.spawnGoldSparkles(targetX, targetY);
                    this.logMessage('JACKPOT! Treasure pours forth!', 'log-loot');
                    this.bumpStat('gambleJackpots', 1);
                }
                sfx.playLoot();
                this.shrines.splice(shrineIndex, 1);
                this.updateStatsUI();
            }
        } else if (shrine.type === 'well') {
            const cost = 25;
            if (this.player.gold < cost) {
                this.logMessage('Toss in 25 gold to make a wish at the well.', 'log-system');
            } else {
                this.player.gold -= cost;
                const roll = Math.random();
                if (roll < 0.10) {
                    this.dropRelicAt(targetX, targetY);
                    this.logMessage('The well glows — your wish is granted!', 'log-loot');
                } else if (roll < 0.30) {
                    const p = Math.random() < 0.5 ? 'hp' : 'mp';
                    this.player.potions[p]++;
                    this.logMessage(`A ${p === 'hp' ? 'Health' : 'Mana'} Potion floats to the surface.`, 'log-loot');
                } else if (roll < 0.45) {
                    this.dropGoldAt(targetX, targetY, cost * 3);
                    this.logMessage('Coins bubble back up — threefold!', 'log-loot');
                } else {
                    const xp = 8 + this.level * 2;
                    this.logMessage(`The well hums softly. (+${this.grantXp(xp)} XP)`, 'log-system');
                    this.checkLevelUp();
                }
                sfx.playLoot();
                this.shrines.splice(shrineIndex, 1);
                this.updateStatsUI();
            }
        } else if (shrine.type === 'curse') {
            const maxBefore = this.player.maxHp;
            this.addPlayerModifier({ id: this.nextModifierId('curse_shrine'), stat: 'maxHp', type: 'pct', value: -20 });
            const loss = maxBefore - this.player.maxHp;
            const item = this.generateProceduralItem('legendary');
            item.x = targetX; item.y = targetY; item.popZ = 0; item.popVz = 4.5;
            this.itemsOnGround.push(item);
            this.dropRelicAt(targetX, targetY);
            sfx.playHurt(); this.triggerCameraShake(10, 200);
            this.logMessage(`The curse altar takes ${loss} max HP in exchange for forbidden power!`, 'log-loot');
            this.shrines.splice(shrineIndex, 1);
            this.updateStatsUI();
        } else if (shrine.type === 'forge') {
            this.offerForgeSwap(shrineIndex, targetX, targetY);
        }
        this.saveAutosave();
        return false;
    },

    rescueCaptiveAt(captiveIndex, targetX, targetY) {
        const captive = this.captives[captiveIndex];
        captive.rescued = true;
        this.dropGoldAt(targetX, targetY, 30 + this.level * 8);
        const reward = this.generateProceduralItem('rare_plus');
        const stored = this.addItemToInventory(reward);
        if (!stored) {
            reward.x = targetX; reward.y = targetY; reward.popZ = 0; reward.popVz = 4.5;
            this.itemsOnGround.push(reward);
        }
        sfx.playLevelUp();
        this.spawnGoldSparkles(targetX, targetY);
        this.logMessage(`Rescued a captive! They reward you with gold and ${reward.name} (${reward.rarity.toUpperCase()})${stored ? '' : ' — your bag is full, so it lies on the ground'}.`, 'log-loot');
        this.recruitRescuedAlly(targetX, targetY);
    },

    descendStairsAt(targetX, targetY) {
        const stairFloor = this.currentFloor && this.currentFloor();
        const sealedMsg = stairFloor && stairFloor.onStairs && stairFloor.onStairs(this);
        if (sealedMsg) { this.logMessage(sealedMsg, 'log-system'); return false; }
        const guardian = this.isBossArena && this.enemies.find(e => e.isBoss);
        if (guardian) {
            this.logMessage(guardian.dying
                ? 'The seal is breaking... wait for the guardian to fall.'
                : `The way is sealed while ${guardian.name} still lives!`, 'log-system');
            return false;
        }
        sfx.playVictory();
        if (this.bossRushMode) {
            this.startLevelTransition(() => this.advanceBossRush());
        } else if (this.trialMode) {
            this.startLevelTransition(() => this.finishTrial());
        } else {
            this.resolveBounty();
            const nextLevel = this.level + 1;
            const offerChoice = !this.dailyMode && nextLevel % 3 === 0 && nextLevel % GUARDIAN_INTERVAL !== 0 && nextLevel % 4 !== 0;
            const biomes = nextLevel % GUARDIAN_INTERVAL === 1 ? biomeChoices(this.biomePath, nextLevel) : [];
            if (biomes.length) {
                // The hero waits beside the stairs until a pick is made, so a reload offers it again
                this.ui.openModal('route', { nextLevel, biomes, thenFloor: offerChoice });
            } else if (offerChoice) {
                this.ui.openModal('route', { nextLevel, offer: this.buildRouteOffer(nextLevel) });
            } else {
                this.startLevelTransition(() => {
                    this.level++;
                    this.generateLevel();
                });
            }
        }
        return true;
    },

    processAction(targetX, targetY) {
        this.spellCast = null;
        if (this.player) this.player.freeShot = false; // Disengage V's free shot lasts one action
        if (targetX < 0 || targetX >= this.mapWidth || targetY < 0 || targetY >= this.mapHeight) return false;
        // One tile per action, ever
        if (Math.max(Math.abs(targetX - this.player.x), Math.abs(targetY - this.player.y)) > 1) return false;

        const stepDx = targetX - this.player.x, stepDy = targetY - this.player.y;
        if (stepDx !== 0 || stepDy !== 0) {
            if (Math.abs(stepDx) > Math.abs(stepDy)) this.player.facing = stepDx > 0 ? 'right' : 'left';
            else this.player.facing = stepDy > 0 ? 'down' : 'up';
        }

        const tile = this.map[targetY][targetX];
        if (tile === 0) return false;
        if (tile === 11 && !this.chasmFalling) {
            this.dropPartyToNextFloor('The floor gives way beneath you!');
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
            const verb = CLASS_WALL_VERBS[this.player.classType] || 'You force your way through the crumbling wall!';
            const cidx = this.classLockedWalls.findIndex(w => w.x === targetX && w.y === targetY);
            if (cidx !== -1) this.classLockedWalls.splice(cidx, 1);
            this.map[targetY][targetX] = 1;
            this.spawnShards(targetX, targetY, '#78716c');
            this.triggerCameraShake(6, 150);
            sfx.playHit();
            const item = this.generateProceduralItem('rare_plus');
            item.x = targetX; item.y = targetY; item.popZ = 0; item.popVz = 4.5;
            this.itemsOnGround.push(item);
            this.logMessage(verb, 'log-loot');
            this.postTurnSystems();
            return true;
        }

        let enemyIndex = this.enemies.findIndex(e => e.x === targetX && e.y === targetY && !e.dying);
        if (enemyIndex !== -1 && this.enemies[enemyIndex].under) {
            this.logMessage(`${this.enemies[enemyIndex].name} is under water here. Go around.`, 'log-system');
            return false;
        }
        if (enemyIndex !== -1) {
            this.combatRound(enemyIndex, false, this.player.classType === 'ranger' ? { shot: 'pointblank' } : {});
            this.postTurnSystems();
            return true;
        }

        let shrineIndex = this.shrines.findIndex(s => s.x === targetX && s.y === targetY);
        if (shrineIndex !== -1) {
            return this.interactShrineAt(shrineIndex, targetX, targetY, this.player);
        }

        let chestIndex = this.chests.findIndex(c => c.x === targetX && c.y === targetY && !c.opened);
        if (chestIndex !== -1) {
            this.showTutorialTip('chest', 'Chests drop gear or gold. A rare few bite back — mimics look identical until opened.');
            this.openChest(chestIndex);
            this.postTurnSystems();
            return true;
        }

        let captiveIndex = this.captives.findIndex(c => c.x === targetX && c.y === targetY && !c.rescued);
        if (captiveIndex !== -1) {
            this.rescueCaptiveAt(captiveIndex, targetX, targetY);
            this.postTurnSystems();
            return true;
        }

        // Diagonal steps can't squeeze through a gap pinched shut by two solid tiles
        // (walls, crates, locked doors, chests, shrines). Attacks and interactions above
        // still reach across, matching enemy melee.
        if (stepDx !== 0 && stepDy !== 0) {
            const solid = (x, y) => this.blocksLine(x, y) ||
                this.chests.some(c => !c.opened && c.x === x && c.y === y) ||
                this.shrines.some(s => s.x === x && s.y === y);
            if (solid(targetX, this.player.y) && solid(this.player.x, targetY)) return false;
        }

        if (this.hasStatus(this.player, 'root')) {
            this.logMessage('The roots hold you. You tear free.', 'log-system');
            this.postTurnSystems();
            return true;
        }

        this.pickupAllAt(targetX, targetY);

        if (targetX === this.stairs.x && targetY === this.stairs.y) {
            return this.descendStairsAt(targetX, targetY);
        }

        if (this.hasStatus(this.player, 'chill') && Math.random() < 0.4) {
            this.logMessage('Chilled! You struggle to move through the frost.', 'log-system');
            this.postTurnSystems();
            return true;
        }

        const prevX = this.player.x, prevY = this.player.y;
        this.notePlayerStep(prevX, prevY, targetX, targetY);
        const swapAlly = this.allies.find(a => a.x === targetX && a.y === targetY);
        this.spawnFootstepDust(prevX, prevY);
        this.player.x = targetX;
        this.player.y = targetY;
        if (swapAlly) {
            swapAlly.x = prevX;
            swapAlly.y = prevY;
            this.logMessage(`You swap places with ${swapAlly.name}.`, 'log-system');
            this.enterTile(swapAlly, { from: { x: targetX, y: targetY } });
            for (const a of this.allies) { // anyone else on that tile steps aside
                if (a === swapAlly || a.x !== targetX || a.y !== targetY) continue;
                const spot = this.freeTileBeside(targetX, targetY);
                if (spot) { a.x = spot.x; a.y = spot.y; }
            }
        }
        this.playStepFor(this.map[targetY][targetX]);

        const steppedTile = this.map[targetY][targetX];
        if (steppedTile !== 12 && steppedTile !== 13 && steppedTile !== 14) {
            this.enterTile(this.player, { from: { x: prevX, y: prevY } }); // hazards, and floor rules (pads, cracks, puffcaps) on any tile
            if (this.chasmFalling) return true; // already falling: like a step into a chasm, foes get no turn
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
                this.player.x = link.x; this.player.y = link.y;
                this.player.visualX = link.x; this.player.visualY = link.y;
                sfx.playStep();
                this.logMessage(steppedTile === 13 ? 'You climb down into the dark below.' : 'You climb back up to the main floor.', 'log-system');
                this.camX = null; this.camY = null;
                if (this.focusCamera) this.focusCamera({ immediate: true });
                this.updateFOV();
            }
        }

        const landed = t => !t.spawned && ((t.x === targetX && t.y === targetY) || (steppedTile === TILE.ICE && t.x === this.player.x && t.y === this.player.y));
        const ambush = this.ambushTriggers.find(landed);
        if (ambush) this.spawnAmbush(ambush);

        const horde = this.hordeTriggers.find(landed);
        if (horde) this.startHorde(horde);

        const isDiagStep = stepDx !== 0 && stepDy !== 0;
        if (isDiagStep) this.player.diagDebt = (this.player.diagDebt || 0) + 4;
        const waded = this.floorWadeAt(this.player, targetX, targetY);

        this.postTurnSystems();

        // Diagonal steps cover ~1.4x Euclidean distance: once +4/10 debt reaches 10, enemies take a catch-up turn.
        const canCatchUp = () => this.player && this.player.hp > 0 && !this.gameOverHandled && !this.transition;
        if (isDiagStep && canCatchUp() && this.player.diagDebt >= 10) {
            this.player.diagDebt -= 10;
            this.runCatchUpTurn();
        }
        if (waded && canCatchUp()) this.runCatchUpTurn(); // flooded ground costs an extra turn (Rising Tide)
        return true;
    },

    // The enemies' extra turn after a slow step (a diagonal's debt, wading through flood).
    runCatchUpTurn() {
        const hasteSkipped = this.player.hasteTurns > 0 && Math.random() < 0.5;
        if (!hasteSkipped) this.processEnemyAI(false);
        this.updateFOV();
        this.updateStatsUI();
        this.drawMinimap();
        if (this.player.hp <= 0) this.handleGameOver();
        this.saveAutosave();
    },

    // True when this step lands on ground the floor makes slow (stepCost 1); notes it once per floor.
    floorWadeAt(actor, x, y) {
        if (actor.x === x && actor.y === y && this.map[y][x] === TILE.RUBBLE) {
            if (!this.rubbleNoted) { this.rubbleNoted = true; this.logMessage('You pick your way over the rubble. Every step here costs an extra turn.', 'log-system'); }
            return true;
        }
        const floor = this.currentFloor && this.currentFloor();
        if (!floor || !floor.stepCost || actor.x !== x || actor.y !== y || !floor.stepCost(this, actor, x, y)) return false;
        if (!this.floorState.waded) {
            this.floorState.waded = true;
            this.logMessage('You wade through the flood. Every step here costs an extra turn.', 'log-system');
        }
        return true;
    },

    // The whole party drops one floor (a chasm step, a collapsing floor). Once per fall; the hero
    // loses the floor's fall share of max HP (never the last point) unless fallDamage is false.
    dropPartyToNextFloor(message, { fallDamage = true } = {}) {
        if (this.chasmFalling) return false;
        this.chasmFalling = true;
        this.logMessage(message, 'log-system');
        if (fallDamage) this.applyFloorFallDamage();
        this.vibrate(120);
        this.triggerCameraShake(10, 250);
        sfx.playHurt();
        this.startLevelTransition(() => {
            this.chasmFalling = false;
            this.level++;
            this.generateLevel();
        });
        return true;
    },

    // [new] 
    postTurnSystems() {
        // Kills from here on (enemy phase, DoTs, allies, zones) are the world's, not the last spell's
        this.worldPhase = true;
        this.player.turnNo = (this.player.turnNo || 0) + 1;
        if (this.player.skillCooldown > 0) this.player.skillCooldown--;
        if (this.player.skillCooldown2 > 0) this.player.skillCooldown2--;
        if (this.player.skillCooldown3 > 0) this.player.skillCooldown3--;
        if (this.player.ultimateCooldown > 0) this.player.ultimateCooldown--;
        if (this.player.battleCryTurns > 0) this.player.battleCryTurns--;
        if (this.player.luckTurns > 0) {
            this.player.luckTurns--;
            if (this.player.luckTurns === 0) this.logMessage('Your Elixir of Luck wears off.', 'log-system');
        }

        if (this.activeBounty) {
            if (this.activeBounty.id === 'speed') {
                this.activeBounty.turns++;
                if (this.activeBounty.turns > 40) this.activeBounty.failed = true;
            }
            this.updateBountyBadge();
        }

        Object.keys(this.trapStates).forEach(key => {
            const t = this.trapStates[key];
            t.timer--;
            if (t.timer <= 0) { t.active = !t.active; t.timer = 2 + Math.floor(Math.random() * 3); }
        });

        const floorMod = this.currentFloor && this.currentFloor();
        if (floorMod && floorMod.onTurn) floorMod.onTurn(this);

        this.processStatuses(this.player);
        if (this.player.hp <= 0) { this.worldPhase = false; this.updateStatsUI(); this.handleGameOver(); return; }
        if (this.isCompanionLeading && this.isCompanionLeading() && this.tickActiveCompanionLeader) {
            this.tickActiveCompanionLeader(this.getActiveLeader());
        }
        this.auraTick();
        this.passiveTurnSignals();

        this.settleGuardianMoves();
        this.settleFoeMoves();
        this.tickWarnings();
        for (let i = this.telegraphs.length - 1; i >= 0; i--) {
            const t = this.telegraphs[i];
            if (!t || t.kind) continue; // cleared by its guardian's death, or handled above
            t.turnsLeft--;
            if (t.turnsLeft <= 0) {
                const inBlast = ent => t.thin ? (ent.x === t.x && ent.y === t.y) : (Math.abs(ent.x - t.x) <= 1 && Math.abs(ent.y - t.y) <= 1);
                if (inBlast(this.player)) {
                    this.lastAttacker = t.source || 'a telegraphed blast';
                    const dmg = this.damagePlayer(computeHit(t.dmg, this.getPlayerDefense()));
                    this.triggerHitFlash(this.player); this.resetGhostDelay(this.player);
                    if (dmg > 0) this.logMessage(`Struck by a telegraphed attack for ${dmg}!`, 'log-combat-enemy');
                    sfx.playHurt();
                    this.triggerCameraShake(8, 200);
                    this.spawnDamageNumber(this.player.x, this.player.y, `-${dmg}`, '#fb7185');
                }
                for (const c of (this.companions ? this.companions() : [])) {
                    if (c.down || !inBlast(c)) continue;
                    const cdmg = this.damageCompanion(c, t.dmg, t.source || 'a telegraphed blast');
                    if (cdmg > 0) this.logMessage(`${c.name} is struck by a telegraphed attack for ${cdmg}!`, 'log-combat-enemy');
                }
                this.spawnBloodParticles(t.x, t.y, '#9333ea');
                if (this.isBossArena && !t.thin && !t.clean) {
                    const biome = this.textures.currentBiome;
                    if (biome === 'forges') this.placeLavaPatch(t.x, t.y);
                    else if (biome === 'void') this.placeWebPatch(t.x, t.y);
                    else if (this.map[t.y] && this.map[t.y][t.x] === 1) this.placeSpike(t.x, t.y);
                }
                const at = this.telegraphs.indexOf(t);
                if (at >= 0) this.telegraphs.splice(at, 1);
            }
        }

        let skipEnemyTurn = false;
        if (this.player.hasteTurns > 0) {
            this.player.hasteTurns--;
            if (Math.random() < 0.5) skipEnemyTurn = true;
        }

        // Floors with their own enemy rules (the Watcher) must judge this turn's vision, not last turn's.
        const aiFloor = this.currentFloor && this.currentFloor();
        if (aiFloor && aiFloor.enemyTurn) this.updateFOV();
        if (!skipEnemyTurn) this.processEnemyAI();
        this.updateAllies();
        this.tickFieldEffects();
        this.updateUnstableFloor();
        this.updateFOV();
        if (this.tickAllAlertMemories) this.tickAllAlertMemories();
        if (this.surfaceNextPartyAlert) this.surfaceNextPartyAlert();
        this.updateStatsUI();
        this.drawMinimap();

        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        const musicCombat = this.enemies.some(e => !e.dying && e.aware && Math.hypot(e.x - leader.x, e.y - leader.y) <= 10);
        music.setTarget(musicCombat ? 1 : 0);

        this.worldPhase = false;
        if (this.player.hp <= 0) this.handleGameOver();
        this.saveAutosave();
    },

    // [old] 
    usePotion(type) {
        if (!this.player || this.player.hp <= 0 || this.transition || this.paused || this.isMenuOverlayOpen()) return;
        this.spellCast = null; // a potion closes Arcane Flow's refund window
        if (this.activeMutators && this.activeMutators.includes('iron_will')) {
            this.logMessage('Iron Will forbids potions.', 'log-system');
            return;
        }
        const heal = 50 + (this.relics.includes('alchemist_stone') ? 25 : 0);
        if (type === 'hp') {
            if (this.player.potions.hp > 0) {
                if (this.isCompanionLeading && this.isCompanionLeading()) {
                    const c = this.getActiveLeader();
                    if (c.hp >= c.maxHp) {
                        this.logMessage(`${c.name} is already at full health!`, 'log-system');
                        return;
                    }
                    this.player.potions.hp--;
                    sfx.playLoot();
                    const gained = Math.min(c.maxHp - c.hp, heal);
                    c.hp += gained;
                    this.spawnDamageNumber(c.x, c.y, `+${gained}`, '#34d399');
                    this.logMessage(`${c.name} drank a Health Potion. Restored ${gained} HP.`, 'log-combat-player');
                    this.failPotionBounty();
                    this.updateStatsUI();
                    return;
                }
                if (!this.canPlayerHeal()) {
                    this.logMessage('Your Blood Oath refuses the potion.', 'log-system');
                    return;
                }
                if (this.player.hp >= this.player.maxHp) {
                    this.logMessage(`Already at full health!`, 'log-system');
                    return;
                }
                this.player.potions.hp--;
                sfx.playLoot();
                this.healPlayer(heal);
                this.logMessage(`Drank a Health Potion. Restored ${heal} HP.`, 'log-combat-player');
                this.failPotionBounty();
                this.updateStatsUI();
            } else {
                this.logMessage(`No Health Potions remaining!`, 'log-combat-enemy');
            }
        } else if (type === 'mp') {
            if (this.player.potions.mp > 0) {
                if (this.player.mp >= this.player.maxMp) {
                    this.logMessage(`Already at full mana!`, 'log-system');
                    return;
                }
                this.player.potions.mp--;
                this.player.mp = Math.min(this.player.maxMp, this.player.mp + heal);
                sfx.playMagic();
                this.spawnDamageNumber(this.player.x, this.player.y, `+${heal} MP`, '#3b82f6');
                this.logMessage(`Drank a Mana Potion. Restored ${heal} MP.`, 'log-combat-player');
                this.failPotionBounty();
                this.updateStatsUI();
            } else {
                this.logMessage(`No Mana Potions remaining!`, 'log-combat-enemy');
            }
        }
    },

    // [old] 
    failPotionBounty() {
        if (this.activeBounty && this.activeBounty.id === 'no_potion' && !this.activeBounty.failed) {
            this.activeBounty.failed = true;
            this.updateBountyBadge();
        }
    },
};
