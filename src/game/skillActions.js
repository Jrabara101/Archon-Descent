// ============================================================================
// --- SKILL ACTIONS (spec §4, Approach C) ---
// One function per active / ultimate, keyed by skill id and called with the
// engine as `this`. Each returns true when the skill fired (a turn is spent).
// The slot dispatcher (skills.js useSlot) owns MP, cooldown, icon pulse and the
// end of the turn. ctx = { tier, power, t5, slot }: power multiplies damage and
// healing (Tier II/IV), t5 switches on the skill's signature bonus.
// ============================================================================
import { SKILL_TUNING } from './data.js';
import { sfx } from './audio.js';

import { KNOCK } from './motion.js';
import { BOUNCE_MULT } from './terrainNew.js';
import { STANDABLE } from './terrain.js';

const ORTHO = [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }];
const AROUND = [...ORTHO, { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 }];

// Nearest visible living enemy strictly within `range` (Euclidean), as the original skills searched
function nearestVisible(g, range, extra = () => true) {
    let target = null, minDist = 999;
    g.enemies.forEach(e => {
        if (e.dying) return;
        const dist = Math.hypot(e.x - g.player.x, e.y - g.player.y);
        if (dist < range && g.foeVisible(e) && dist < minDist && extra(e)) { target = e; minDist = dist; }
    });
    return target;
}

// Tier IV Arsenal addStatus mods attached to equipped weapon or off-hand shield
function applyArsenalSkillStatus(g, skillId, enemy) {
    if (!enemy || enemy.dying) return;
    for (const it of [g.equipped && g.equipped.weapon, g.equipped && g.equipped.shield]) {
        const mod = it && it.arsenalSkillMod;
        if (mod && mod.skill === skillId && mod.addStatus) {
            g.applyStatus(enemy, mod.addStatus.type, mod.addStatus.turns, { source: it.name });
        }
    }
}

export const SKILL_ACTIONS = {
    // ---------------- Warrior ----------------
    shield_slam(ctx) {
        let hit = false;
        ORTHO.forEach(n => {
            const tx = this.player.x + n.x; const ty = this.player.y + n.y;
            const enemy = this.enemies.find(e => e.x === tx && e.y === ty && !e.dying);
            if (enemy) {
                this.applyStatus(enemy, 'stun', ctx.t5 ? 3 : 2);
                applyArsenalSkillStatus(this, 'shield_slam', enemy);
                enemy.hp -= this.applyDamageToEnemy(enemy, this.getPlayerAttack() * ctx.power);
                this.triggerHitFlash(enemy); this.triggerKnockback(enemy, this.player.x, this.player.y, KNOCK.heavy); this.resetGhostDelay(enemy);
                this.spawnDamageNumber(tx, ty, 'SLAM!', '#facc15');
                this.fxImpact(tx, ty, '#facc15');
                if (ctx.t5) this.fxCrack(tx, ty, n.x, n.y); // Tier V: the floor cracks gold
                hit = true;
            }
        });
        if (!hit) return false;
        sfx.playHit(); this.triggerCameraShake(10, 200);
        this.fxNova(this.player.x, this.player.y, '#facc15', 2.2, 560);
        this.logMessage(`You used Shield Slam!`, 'log-combat-player');
        this.checkEnemyDeaths();
        return true;
    },

    battle_cry(ctx) {
        this.player.battleCryTurns = 8;
        if (ctx.t5) this.healPlayer(Math.round(this.player.maxHp * 0.15));
        sfx.playLevelUp();
        this.spawnLevelUpParticles();
        this.fxNova(this.player.x, this.player.y, '#ef4444', 2.6, 460);
        const bx = this.player.x, by = this.player.y;
        this.later(() => this.fxNova(bx, by, '#fca5a5', 3.2, 440), 120);
        this.fxUplift(this.player.x, this.player.y, '#ef4444', 8, 780);
        this.logMessage('Battle Cry! Attack and Defense bolstered.', 'log-combat-player');
        return true;
    },

    titans_wrath(ctx) {
        let hitCount = 0;
        const R = ctx.t5 ? 3 : 2;
        for (let dy = -R; dy <= R; dy++) {
            for (let dx = -R; dx <= R; dx++) {
                if (Math.abs(dx) + Math.abs(dy) > R) continue;
                const tx = this.player.x + dx, ty = this.player.y + dy;
                const enemy = this.enemies.find(e => e.x === tx && e.y === ty && !e.dying);
                if (enemy) {
                    const dmg = this.applyDamageToEnemy(enemy, this.getPlayerAttack() * 2 * ctx.power);
                    enemy.hp -= dmg;
                    this.applyStatus(enemy, 'stun', 2);
                    this.triggerHitFlash(enemy); this.triggerKnockback(enemy, this.player.x, this.player.y, KNOCK.heavy); this.resetGhostDelay(enemy);
                    this.spawnDamageNumber(tx, ty, `-${dmg}`, '#facc15');
                    hitCount++;
                }
            }
        }
        this.player.battleCryTurns = Math.max(this.player.battleCryTurns, 6);
        sfx.playHit(); this.triggerCameraShake(16, 300); this.hitStop(100);
        this.spawnLevelUpParticles();
        this.fxImpact(this.player.x, this.player.y, '#facc15', 520);
        const wx = this.player.x, wy = this.player.y;
        this.playTimeline([0, 130, 260].map((d, i) => ({ at: d, dur: 560, run: () => this.fxNova(wx, wy, i % 2 ? '#fde68a' : '#ef4444', 2.4 + i * 0.9, 560) })));
        this.logMessage(`TITAN'S WRATH! ${hitCount} enemies crushed!`, 'log-combat-player');
        this.checkEnemyDeaths();
        return true;
    },

    // ---------------- Mage ----------------
    fireball(ctx) {
        // Beside crystals the bolt needs a clear line or a bounce; elsewhere it finds any visible foe, as always
        const crystals = this.crystals().length > 0;
        const reach = e => this.shotPath(this.player, e, 7);
        const target = nearestVisible(this, 7, e => { if (!crystals) return true; const s = reach(e); return s.clear || !!s.via; });
        if (!target) return false;
        const via = crystals ? reach(target).via : null;
        const power = ctx.power * (via ? BOUNCE_MULT : 1);
        sfx.playMagic();
        this.spawnCastWindup(this.player);
        this.fxCastCircle(this.player.x, this.player.y, '#f97316', 540);
        const shone = this.shiningFoes();
        this.flyShot({ x: this.player.visualX, y: this.player.visualY }, { x: target.x, y: target.y }, via, '#f97316', () => {
            if (!this.player || !target || target.hp <= 0 || target.dying) return;
            const fireballDmg = this.applyDamageToEnemy(target, this.getPlayerAttack() * SKILL_TUNING.fireballMult * power, { shone });
            target.hp -= fireballDmg;
            if (!this.foeWouldReflect(target, { shone })) {
                this.applyStatus(target, 'burn', 3, { source: 'Fireball' });
                applyArsenalSkillStatus(this, 'fireball', target);
            }
            if (ctx.t5) this.enemies.forEach(o => {
                // Tier V: the blast splashes the 8 tiles around the target for half damage
                if (o === target || o.dying || Math.max(Math.abs(o.x - target.x), Math.abs(o.y - target.y)) !== 1) return;
                const sd = this.applyDamageToEnemy(o, this.getPlayerAttack() * SKILL_TUNING.fireballMult * power * 0.5, { shone });
                o.hp -= sd; o.aware = true;
                this.triggerHitFlash(o); this.resetGhostDelay(o);
                this.spawnDamageNumber(o.x, o.y, `-${sd}`, '#fb923c');
            });
            this.triggerHitFlash(target); this.triggerKnockback(target, this.player.x, this.player.y); this.resetGhostDelay(target);
            this.spawnBloodParticles(target.x, target.y, '#f97316');
            this.spawnSparks(target.x, target.y);
            this.spawnDamageNumber(target.x, target.y, `-${fireballDmg}`, '#f97316');
            this.fxNova(target.x, target.y, '#f97316', 2, 520);
            this.fxImpact(target.x, target.y, '#fbbf24');
            this.logMessage(`Fireball hits ${target.name}!`, 'log-combat-magic');
            if (target.hp <= 0) { this.hitStop(70); this.triggerCameraShake(10, 150); }
            this.checkEnemyDeaths();
        });
        return true;
    },

    frost_nova(ctx) {
        AROUND.forEach(n => {
            const enemy = this.enemies.find(e => e.x === this.player.x + n.x && e.y === this.player.y + n.y && !e.dying);
            if (enemy) {
                const dmg = this.applyDamageToEnemy(enemy, this.getPlayerAttack() * SKILL_TUNING.frostNovaMult * ctx.power);
                enemy.hp -= dmg;
                this.applyStatus(enemy, 'chill', 4);
                if (ctx.t5) this.applyStatus(enemy, 'stun', 1); // freeze
                applyArsenalSkillStatus(this, 'frost_nova', enemy);
                this.triggerHitFlash(enemy); this.resetGhostDelay(enemy);
                this.spawnDamageNumber(enemy.x, enemy.y, `-${dmg}`, '#60a5fa');
                this.fxImpact(enemy.x, enemy.y, '#bfdbfe', 340);
            }
        });
        this.spawnBloodParticles(this.player.x, this.player.y, '#60a5fa');
        this.fxCastCircle(this.player.x, this.player.y, '#60a5fa', 500);
        this.fxNova(this.player.x, this.player.y, '#60a5fa', 1.8, 540);
        sfx.playMagic();
        this.logMessage('Frost Nova!', 'log-combat-magic');
        this.checkEnemyDeaths();
        return true;
    },

    meteor_storm(ctx) {
        const target = nearestVisible(this, 8);
        if (!target) return false;
        sfx.playMagic(); this.triggerCameraShake(16, 300); this.hitStop(100);
        let hitCount = 0;
        const struck = new Set();
        const strike = (cx, cy) => {
        this.enemies.forEach(e => {
            if (e.dying || struck.has(e) || Math.hypot(e.x - cx, e.y - cy) > 2) return;
            struck.add(e);
            const dmg = this.applyDamageToEnemy(e, Math.floor(this.getPlayerAttack() * 2.5 * ctx.power));
            e.hp -= dmg;
            this.applyStatus(e, 'burn', 4, { source: 'Meteor Storm' });
            this.triggerHitFlash(e); this.triggerKnockback(e, cx, cy, KNOCK.medium); this.resetGhostDelay(e);
            this.spawnDamageNumber(e.x, e.y, `-${dmg}`, '#f97316');
            hitCount++;
        });
        this.spawnDeathBurst({ x: cx, y: cy, color: '#f97316' });
        this.fxSkyfall(cx, cy, '#f97316', 560);
        // Scattered secondary strikes around the epicentre.
        [[-1, -1], [1, -1], [-1, 1], [1, 1], [2, 0], [-2, 0]].forEach(([ox, oy], i) =>
            this.later(() => this.fxSkyfall(cx + ox, cy + oy, '#fb923c', 340), 100 + i * 40));
        };
        strike(target.x, target.y);
        // Tier V: a second meteor falls on the next-nearest enemy the first one missed
        if (ctx.t5) {
            const second = nearestVisible(this, 8, e => !struck.has(e));
            if (second) { strike(second.x, second.y); this.fxMeteorRing(second.x, second.y); }
        }
        this.logMessage(`METEOR STORM! ${hitCount} enemies burning!`, 'log-combat-magic');
        this.checkEnemyDeaths();
        return true;
    },

    // ---------------- Rogue ----------------
    shadowstep(ctx) {
        const options = [];
        for (let y = this.player.y - 3; y <= this.player.y + 3; y++) {
            for (let x = this.player.x - 3; x <= this.player.x + 3; x++) {
                if (x === this.player.x && y === this.player.y) continue;
                if (!this.isFreeSpawnTile(x, y) || !this.fog[y] || this.fog[y][x] !== 2) continue;
                if (this.chests.some(c => !c.opened && c.x === x && c.y === y) || this.shrines.some(s => s.x === x && s.y === y) ||
                    this.captives.some(c => !c.rescued && c.x === x && c.y === y)) continue;
                if (this.hasClearLine(this.player.x, this.player.y, x, y)) options.push({ x, y });
            }
        }
        if (options.length === 0) { this.logMessage('No shadow to step into.', 'log-system'); return false; }
        const choice = options[Math.floor(Math.random() * options.length)];
        const fromX = this.player.x, fromY = this.player.y;
        this.player.x = choice.x; this.player.y = choice.y;
        sfx.playMagic();
        this.fxNova(fromX, fromY, '#34d399', 1.4, 460);
        this.fxBeam(fromX, fromY, choice.x, choice.y, '#34d399', 360);
        this.fxNova(choice.x, choice.y, '#34d399', 1.4, 460);
        this.logMessage(`Shadowstep!`, 'log-combat-player');
        if (ctx.t5) this.player.sneakReady = true; // Tier V: the next hit is a sneak attack
        this.pickupAllAt(choice.x, choice.y);
        return true;
    },

    poison_blade(ctx) {
        let hit = false;
        ORTHO.forEach(n => {
            if (hit) return;
            const enemy = this.enemies.find(e => e.x === this.player.x + n.x && e.y === this.player.y + n.y && !e.dying);
            if (enemy) {
                const dmg = this.applyDamageToEnemy(enemy, Math.round(this.getPlayerAttack() * SKILL_TUNING.poisonBladeMult * ctx.power));
                enemy.hp -= dmg;
                this.applyStatus(enemy, 'poison', 5, { source: 'Poison Blade', spreads: !!ctx.t5 });
                applyArsenalSkillStatus(this, 'poison_blade', enemy);
                this.triggerHitFlash(enemy); this.triggerKnockback(enemy, this.player.x, this.player.y); this.resetGhostDelay(enemy);
                this.spawnDamageNumber(enemy.x, enemy.y, `-${dmg}`, '#84cc16');
                this.fxSlash(this.player.x, this.player.y, enemy.x, enemy.y, '#84cc16');
                this.fxUplift(enemy.x, enemy.y, '#84cc16', 5, 900);
                this.logMessage(`Poison Blade strikes ${enemy.name}!`, 'log-combat-player');
                hit = true;
            }
        });
        if (!hit) return false;
        sfx.playHit();
        this.checkEnemyDeaths();
        return true;
    },

    death_mark(ctx) {
        let target = null, minHp = Infinity;
        this.enemies.forEach(e => { if (e.dying) return; const dist = Math.hypot(e.x - this.player.x, e.y - this.player.y); if (dist < 10 && this.foeVisible(e) && e.hp < minHp) { target = e; minHp = e.hp; } });
        if (!target) return false;
        const spots = ORTHO.map(d => ({ x: target.x + d.x, y: target.y + d.y })).filter(s => this.map[s.y] && STANDABLE.has(this.map[s.y][s.x]) && !this.enemies.some(e => e.x === s.x && e.y === s.y));
        if (spots.length === 0) return false;
        const spot = spots[Math.floor(Math.random() * spots.length)];
        const markFromX = this.player.x, markFromY = this.player.y;
        this.player.x = spot.x; this.player.y = spot.y;
        this.fxBeam(markFromX, markFromY, spot.x, spot.y, '#34d399', 320);
        const dmg = this.applyDamageToEnemy(target, Math.round(this.getPlayerAttack() * SKILL_TUNING.deathMarkMult * ctx.power));
        target.hp -= dmg;
        this.triggerHitFlash(target); this.resetGhostDelay(target);
        sfx.playMagic(); this.triggerCameraShake(14, 250); this.hitStop(100);
        this.fxSlash(spot.x, spot.y, target.x, target.y, '#fb7185', 380);
        this.fxImpact(target.x, target.y, '#fb7185', 520);
        this.fxNova(target.x, target.y, '#fb7185', 2, 620);
        if (ctx.t5 && target.hp <= 0) this.resetSlotCooldown = true; // Tier V: a kill resets the cooldown
        this.spawnDamageNumber(target.x, target.y, 'DEATH MARK!', '#facc15');
        this.spawnDamageNumber(target.x, target.y, `-${dmg}`, '#fb7185');
        this.logMessage(`Death Mark obliterates ${target.name}!`, 'log-combat-player');
        this.checkEnemyDeaths();
        return true;
    },

    // ---------------- Paladin ----------------
    holy_strike(ctx) {
        let hit = false;
        ORTHO.forEach(n => {
            if (hit) return;
            const tx = this.player.x + n.x; const ty = this.player.y + n.y;
            const enemy = this.enemies.find(e => e.x === tx && e.y === ty && !e.dying);
            if (enemy) {
                const dmg = this.applyDamageToEnemy(enemy, Math.round(this.getPlayerAttack() * SKILL_TUNING.holyStrikeMult * ctx.power));
                enemy.hp -= dmg;
                applyArsenalSkillStatus(this, 'holy_strike', enemy);
                const heal = Math.floor(dmg * (ctx.t5 ? 0.5 : 0.3));
                this.triggerHitFlash(enemy); this.triggerKnockback(enemy, this.player.x, this.player.y, KNOCK.medium); this.resetGhostDelay(enemy);
                this.spawnAttackSwipe(this.player.x, this.player.y, tx, ty);
                this.fxSlash(this.player.x, this.player.y, tx, ty, '#facc15');
                this.fxImpact(tx, ty, '#fde68a');
                this.fxUplift(this.player.x, this.player.y, '#34d399', 5, 700);
                this.spawnDamageNumber(tx, ty, `-${dmg}`, '#facc15');
                this.healPlayer(heal);
                this.logMessage(`Holy Strike smites ${enemy.name}!`, 'log-combat-player');
                hit = true;
            }
        });
        if (!hit) return false;
        sfx.playHit(); this.triggerCameraShake(6, 150);
        this.checkEnemyDeaths();
        return true;
    },

    lay_on_hands(ctx) {
        const layHeal = Math.round(this.player.maxHp * (this.talents.includes('sacred_vigor') ? SKILL_TUNING.sacredVigorPct : SKILL_TUNING.layOnHandsPct) / 100 * ctx.power);
        this.player.statuses = [];
        this.healPlayer(layHeal);
        if (ctx.t5) this.player.immuneTurns = Math.max(this.player.immuneTurns || 0, 3);
        sfx.playLevelUp();
        this.spawnLevelUpParticles();
        this.fxCastCircle(this.player.x, this.player.y, '#facc15', 560);
        this.fxUplift(this.player.x, this.player.y, '#34d399', 12, 900);
        this.logMessage('Lay on Hands! Wounds close, curses lift.', 'log-level');
        return true;
    },

    divine_judgment(ctx) {
        const healPct = this.talents.includes('sacred_vigor') ? 0.75 : 0.5;
        const heal = Math.ceil(this.player.maxHp * healPct * ctx.power);
        this.player.statuses = [];
        let hitCount = 0;
        const R = ctx.t5 ? 2 : 1;
        for (let dy = -R; dy <= R; dy++) {
            for (let dx = -R; dx <= R; dx++) {
                const tx = this.player.x + dx, ty = this.player.y + dy;
                const enemy = this.enemies.find(e => e.x === tx && e.y === ty && !e.dying);
                if (enemy) {
                    const dmg = this.applyDamageToEnemy(enemy, Math.floor(this.getPlayerAttack() * 1.8 * ctx.power));
                    enemy.hp -= dmg;
                    this.triggerHitFlash(enemy); this.triggerKnockback(enemy, this.player.x, this.player.y, KNOCK.medium); this.resetGhostDelay(enemy);
                    this.spawnDamageNumber(tx, ty, `-${dmg}`, '#facc15');
                    this.fxSkyfall(tx, ty, '#facc15', 480);
                    hitCount++;
                }
            }
        }
        this.healPlayer(heal); // after the smite, so Retribution finds survivors
        sfx.playLevelUp(); this.triggerCameraShake(12, 250); this.spawnLevelUpParticles();
        this.fxSkyfall(this.player.x, this.player.y, '#fde68a', 620);
        this.fxCastCircle(this.player.x, this.player.y, '#facc15', 820);
        if (ctx.t5) [[0, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]].forEach(([dx, dy]) => this.fxPillar(this.player.x + dx, this.player.y + dy, '#fde68a', 520)); // Tier V: light pillars
        this.fxUplift(this.player.x, this.player.y, '#34d399', 14, 900);
        this.logMessage(`DIVINE JUDGMENT! Healed and smote ${hitCount} foes!`, 'log-level');
        this.checkEnemyDeaths();
        return true;
    },

    // ---------------- Necromancer ----------------
    raise_skeleton(ctx) {
        let spot = null;
        for (let tries = 0; tries < 12; tries++) {
            const dx = Math.floor(Math.random() * 3) - 1, dy = Math.floor(Math.random() * 3) - 1;
            const sx = this.player.x + dx, sy = this.player.y + dy;
            if (this.isFreeSpawnTile(sx, sy)) { spot = { x: sx, y: sy }; break; }
        }
        if (!spot) return false;
        // Bone Lord (Necromancer passive) keeps +1 raised skeleton (+2 at Tier V); the oldest crumbles first
        const keep = 1 + (this.hasPassive('bone_lord') ? (this.passiveT5('bone_lord') ? 2 : 1) : 0);
        const raised = this.allies.filter(a => a.type === 'summon' && a.raisedSingle);
        const drop = raised.slice(0, Math.max(0, raised.length - (keep - 1)));
        this.allies = this.allies.filter(a => !drop.includes(a));
        const boneLordAtk = this.hasPassive('bone_lord') ? this.passiveValue('bone_lord', 1) : 1;
        if (this.hasPassive('bone_lord')) this.passiveSignal('bone_lord');
        this.allies.push({ x: spot.x, y: spot.y, visualX: spot.x, visualY: spot.y, icon: '💀', color: '#a78bfa', name: 'Raised Skeleton', type: 'summon', raisedSingle: true, turnsLeft: ctx.t5 ? 9999 : 60, permanent: !!ctx.t5, atk: Math.round((SKILL_TUNING.skeletonBaseAtk + SKILL_TUNING.skeletonAtkShare * this.getPlayerAttack()) * ctx.power * boneLordAtk), hitFlash: 0, knockX: 0, knockY: 0 });
        sfx.playMagic();
        this.spawnLevelUpParticles();
        this.fxCastCircle(this.player.x, this.player.y, '#a78bfa', 560);
        this.fxUplift(spot.x, spot.y, '#a78bfa', 9, 820);
        this.logMessage('You raise a skeleton to fight at your side!', 'log-combat-player');
        this.checkAchievements();
        return true;
    },

    drain_life(ctx) {
        const target = nearestVisible(this, 7);
        if (!target) return false;
        sfx.playMagic();
        this.spawnCastWindup(this.player);
        this.fxCastCircle(this.player.x, this.player.y, '#7c3aed', 540);
        const shone = this.shiningFoes();
        this.particles.push({ x: this.player.visualX * this.tileSize, y: this.player.visualY * this.tileSize, tx: target.x * this.tileSize, ty: target.y * this.tileSize, life: 1, decay: 0.1, type: 'projectile', color: '#7c3aed', trailTimer: 0, cb: () => {
            if (!this.player || this.player.hp <= 0 || this.gameOverHandled) return;
            if (!target || target.hp <= 0 || target.dying) return;
            const dmg = this.applyDamageToEnemy(target, Math.round(this.getPlayerAttack() * SKILL_TUNING.drainLifeMult * ctx.power), { shone });
            target.hp -= dmg;
            if (!this.foeWouldReflect(target, { shone })) applyArsenalSkillStatus(this, 'drain_life', target);
            const heal = this.canPlayerHeal() ? Math.floor(dmg * (ctx.t5 ? 0.7 : 0.4)) : 0;
            if (heal > 0) this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
            this.triggerHitFlash(target); this.triggerKnockback(target, this.player.x, this.player.y); this.resetGhostDelay(target);
            this.spawnBloodParticles(target.x, target.y, '#7c3aed');
            this.spawnDamageNumber(target.x, target.y, `-${dmg}`, '#7c3aed');
            // Siphon reads target -> caster, the opposite of the bolt.
            this.fxBeam(target.x, target.y, this.player.x, this.player.y, '#7c3aed', 520);
            if (heal > 0) {
                this.spawnDamageNumber(this.player.x, this.player.y, `+${heal}`, '#34d399');
                this.fxUplift(this.player.x, this.player.y, '#34d399', 6, 700);
            }
            this.logMessage(`Drain Life siphons ${target.name}!`, 'log-combat-magic');
            if (target.hp <= 0) { this.hitStop(70); this.triggerCameraShake(10, 150); }
            this.checkEnemyDeaths();
        }});
        return true;
    },

    army_of_the_dead(ctx) {
        // Companion-owned allies (Sporeling minis, risen mushrooms) are not the Necromancer's to recall
        this.allies = this.allies.filter(a => a.type !== 'summon' || a.owner);
        let count = 0;
        const want = ctx.t5 ? 5 : 3;
        for (let tries = 0; tries < 40 && count < want; tries++) {
            const dx = Math.floor(Math.random() * 5) - 2, dy = Math.floor(Math.random() * 5) - 2;
            const sx = this.player.x + dx, sy = this.player.y + dy;
            if (this.isFreeSpawnTile(sx, sy)) {
                this.allies.push({ x: sx, y: sy, visualX: sx, visualY: sy, icon: '💀', color: '#a78bfa', name: 'Raised Skeleton', type: 'summon', turnsLeft: 60, atk: Math.round((SKILL_TUNING.skeletonBaseAtk + SKILL_TUNING.skeletonAtkShare * this.getPlayerAttack()) * ctx.power), hitFlash: 0, knockX: 0, knockY: 0 });
                const n = count;
                this.later(() => { this.fxNova(sx, sy, '#a78bfa', 1.2, 440); this.fxUplift(sx, sy, '#a78bfa', 8, 600); }, n * 90);
                count++;
            }
        }
        sfx.playMagic(); this.triggerCameraShake(10, 200); this.spawnLevelUpParticles();
        this.fxCastCircle(this.player.x, this.player.y, '#a78bfa', 840);
        this.logMessage(`ARMY OF THE DEAD! ${count} skeletons rise!`, 'log-combat-player');
        this.checkAchievements();
        return true;
    },

    // ---------------- Ranger ----------------
    piercing_shot(ctx) {
        const range = this.getFovRadius();
        const target = nearestVisible(this, range, e => this.hasClearLine(this.player.x, this.player.y, e.x, e.y));
        if (!target) { this.logMessage('No clear shot.', 'log-system'); return false; }
        sfx.playHit();
        let tx = this.player.x, ty = this.player.y, hitAny = false;
        for (const cell of this.traceLine(this.player.x, this.player.y, target.x, target.y, Math.ceil(range))) {
            if (cell.x < 0 || cell.x >= this.mapWidth || cell.y < 0 || cell.y >= this.mapHeight || this.blocksLine(cell.x, cell.y)) break;
            tx = cell.x; ty = cell.y;
            const hitEnemy = this.enemies.find(e => !e.dying && e.x === tx && e.y === ty);
            if (hitEnemy) {
                const dmg = this.applyDamageToEnemy(hitEnemy, Math.round(this.getPlayerAttack() * SKILL_TUNING.piercingShotMult * ctx.power));
                hitEnemy.hp -= dmg;
                if (ctx.t5 && !hitAny) this.applyStatus(hitEnemy, 'stun', 2); // Tier V: pins the first enemy
                applyArsenalSkillStatus(this, 'piercing_shot', hitEnemy);
                this.triggerHitFlash(hitEnemy); this.triggerKnockback(hitEnemy, this.player.x, this.player.y, KNOCK.light); this.resetGhostDelay(hitEnemy);
                this.spawnDamageNumber(hitEnemy.x, hitEnemy.y, `-${dmg}`, '#14b8a6');
                this.fxImpact(hitEnemy.x, hitEnemy.y, '#14b8a6');
                hitAny = true;
            }
        }
        this.spawnAttackSwipe(this.player.x, this.player.y, target.x, target.y);
        this.fxBeam(this.player.x, this.player.y, tx, ty, '#14b8a6', 400);
        if (hitAny) { this.triggerCameraShake(5, 120); this.logMessage('Piercing Shot rips through your foes!', 'log-combat-player'); }
        this.checkEnemyDeaths();
        return true;
    },

    snare_trap(ctx) {
        if (!STANDABLE.has(this.map[this.player.y][this.player.x])) return false;
        const trapDmg = Math.round(this.getPlayerAttack() * SKILL_TUNING.snareTrapMult * ctx.power);
        this.playerTraps.push({ x: this.player.x, y: this.player.y, dmg: trapDmg });
        if (ctx.t5) {
            // Tier V: a second trap on a free floor tile next to you
            const spot = AROUND.map(n => ({ x: this.player.x + n.x, y: this.player.y + n.y }))
                .find(s => this.isFreeSpawnTile(s.x, s.y) && !this.playerTraps.some(t => t.x === s.x && t.y === s.y));
            if (spot) this.playerTraps.push({ x: spot.x, y: spot.y, dmg: trapDmg });
        }
        sfx.playHit();
        this.spawnShards(this.player.x, this.player.y, '#78350f');
        this.fxNova(this.player.x, this.player.y, '#a16207', 1.2, 480);
        this.fxImpact(this.player.x, this.player.y, '#a16207', 420);
        this.logMessage('You lay a snare trap.', 'log-combat-player');
        return true;
    },

    rain_of_arrows(ctx) {
        const range = this.getFovRadius();
        const targets = this.enemies.filter(e => !e.dying && this.foeVisible(e) && Math.hypot(e.x - this.player.x, e.y - this.player.y) <= range);
        if (targets.length === 0) return false;
        targets.forEach((t, i) => {
            const dmg = this.applyDamageToEnemy(t, Math.floor(this.getPlayerAttack() * 1.4 * ctx.power));
            t.hp -= dmg;
            if (ctx.t5) this.applyStatus(t, 'chill', 2);
            applyArsenalSkillStatus(this, 'rain_of_arrows', t);
            this.triggerHitFlash(t); this.resetGhostDelay(t);
            this.spawnDamageNumber(t.x, t.y, `-${dmg}`, '#14b8a6');
            this.later(() => this.fxSkyfall(t.x, t.y, '#14b8a6', 440), i * 70);
        });
        sfx.playHit(); this.triggerCameraShake(12, 250); this.hitStop(80);
        this.logMessage(`RAIN OF ARROWS! ${targets.length} enemies struck!`, 'log-combat-player');
        this.checkEnemyDeaths();
        return true;
    },
    // ---------------- New actives (Phase 3, spec 5.7) ----------------
    whirlwind(ctx) {
        const p = this.player;
        const hits = AROUND.map(n => this.enemies.find(e => !e.dying && e.x === p.x + n.x && e.y === p.y + n.y)).filter(Boolean);
        if (!hits.length) { this.logMessage('Nothing in reach to spin into.', 'log-system'); return false; }
        hits.forEach(enemy => {
            const dmg = this.applyDamageToEnemy(enemy, this.getPlayerAttack() * 1.2 * ctx.power);
            enemy.hp -= dmg;
            if (ctx.t5) this.applyStatus(enemy, 'stun', 1);
            applyArsenalSkillStatus(this, 'whirlwind', enemy);
            this.triggerHitFlash(enemy); this.triggerKnockback(enemy, p.x, p.y, KNOCK.medium); this.resetGhostDelay(enemy);
            this.spawnDamageNumber(enemy.x, enemy.y, `-${dmg}`, '#f87171');
        });
        sfx.playHit(); this.triggerCameraShake(9, 180);
        this.skillFx('whirlwind', ctx, { at: { x: p.x, y: p.y }, targets: hits.map(e => ({ x: e.x, y: e.y })) });
        this.logMessage(`Whirlwind! ${hits.length} ${hits.length === 1 ? 'enemy' : 'enemies'} cut down.`, 'log-combat-player');
        this.checkEnemyDeaths();
        return true;
    },

    charge(ctx) {
        const p = this.player;
        let best = null;
        for (const n of AROUND) {
            for (let k = 1; k <= 3; k++) {
                const x = p.x + n.x * k, y = p.y + n.y * k;
                if (!this.map[y] || this.blocksLine(x, y)) break;
                const enemy = this.enemies.find(e => !e.dying && e.x === x && e.y === y);
                if (enemy) {
                    if (this.foeVisible(enemy) && (!best || k < best.k)) best = { enemy, n, k };
                    break;
                }
                if (!this.isFreeSpawnTile(x, y)) break;
            }
        }
        if (!best) { this.logMessage('No enemy in a straight line within 3 tiles.', 'log-system'); return false; }
        const { enemy, n, k } = best;
        const fromX = p.x, fromY = p.y;
        p.x = fromX + n.x * (k - 1); p.y = fromY + n.y * (k - 1);
        const dmg = this.applyDamageToEnemy(enemy, this.getPlayerAttack() * 1.5 * ctx.power);
        enemy.hp -= dmg;
        if (ctx.t5) this.applyStatus(enemy, 'stun', 2);
        applyArsenalSkillStatus(this, 'charge', enemy);
        // Heavy knockback: the enemy is shoved one tile back if there is room
        if (enemy.hp > 0 && !enemy.isBoss) this.pushActor(enemy, n.x, n.y, 'your charge');
        this.triggerHitFlash(enemy); this.triggerKnockback(enemy, p.x, p.y, KNOCK.heavy); this.resetGhostDelay(enemy);
        this.spawnDamageNumber(enemy.x, enemy.y, `-${dmg}`, '#ef4444');
        this.skillFx('charge', ctx, { from: { x: fromX, y: fromY }, to: { x: p.x, y: p.y }, hit: { x: enemy.x, y: enemy.y } });
        sfx.playHit(); this.triggerCameraShake(12, 220);
        this.logMessage(`You charge into ${enemy.name}!`, 'log-combat-player');
        this.checkEnemyDeaths();
        return true;
    },

    chain_lightning(ctx) {
        const first = nearestVisible(this, 7);
        if (!first) return false;
        const hit = [first];
        const jumps = ctx.t5 ? 4 : 2;
        let last = first;
        for (let j = 0; j < jumps; j++) {
            let next = null, nd = 999;
            this.enemies.forEach(e => {
                if (e.dying || hit.includes(e) || !this.foeVisible(e)) return;
                const d = Math.hypot(e.x - last.x, e.y - last.y);
                if (d <= 3 && d < nd) { next = e; nd = d; }
            });
            if (!next) break;
            hit.push(next); last = next;
        }
        let from = this.player;
        hit.forEach((e, i) => {
            const dmg = this.applyDamageToEnemy(e, this.getPlayerAttack() * (i === 0 ? 1.3 : 0.8) * ctx.power);
            e.hp -= dmg;
            applyArsenalSkillStatus(this, 'chain_lightning', e);
            this.triggerHitFlash(e); this.triggerKnockback(e, from.x, from.y, KNOCK.light); this.resetGhostDelay(e);
            this.spawnDamageNumber(e.x, e.y, `-${dmg}`, '#a5f3fc');
            from = e;
        });
        sfx.playMagic(); this.triggerCameraShake(6, 140);
        this.skillFx('chain_lightning', ctx, { chain: [this.player, ...hit].map(e => ({ x: e.x, y: e.y })) });
        this.logMessage(`Chain Lightning arcs through ${hit.length} ${hit.length === 1 ? 'enemy' : 'enemies'}!`, 'log-combat-magic');
        this.checkEnemyDeaths();
        return true;
    },

    blink(ctx) {
        const p = this.player;
        const foe = nearestVisible(this, 99);
        if (!foe) { this.logMessage('Nothing to blink away from.', 'log-system'); return false; }
        const dx = Math.sign(p.x - foe.x), dy = Math.sign(p.y - foe.y);
        let spot = null;
        for (let k = 3; k >= 1 && !spot; k--) {
            const x = p.x + dx * k, y = p.y + dy * k;
            if (this.isFreeSpawnTile(x, y)) spot = { x, y };
        }
        if (!spot) { this.logMessage('No room to blink.', 'log-system'); return false; }
        const fromX = p.x, fromY = p.y;
        p.x = spot.x; p.y = spot.y; p.path = [];
        if (ctx.t5) p.freeSpell = true;
        sfx.playMagic();
        this.skillFx('blink', ctx, { from: { x: fromX, y: fromY }, to: { ...spot } });
        this.logMessage('Blink!', 'log-combat-magic');
        this.pickupAllAt(spot.x, spot.y);
        return true;
    },

    fan_of_knives(ctx) {
        const p = this.player;
        const reach = ctx.t5 ? 3 : 2;
        const hits = this.enemies.filter(e => !e.dying && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= reach && this.foeVisible(e));
        if (!hits.length) { this.logMessage('No one close enough for the knives.', 'log-system'); return false; }
        hits.forEach(enemy => {
            const dmg = this.applyDamageToEnemy(enemy, this.getPlayerAttack() * 0.8 * ctx.power);
            enemy.hp -= dmg;
            this.applyStatus(enemy, 'poison', 3, { source: 'Fan of Knives' });
            applyArsenalSkillStatus(this, 'fan_of_knives', enemy);
            this.triggerHitFlash(enemy); this.triggerKnockback(enemy, p.x, p.y, KNOCK.light); this.resetGhostDelay(enemy);
            this.spawnDamageNumber(enemy.x, enemy.y, `-${dmg}`, '#84cc16');
        });
        sfx.playHit();
        this.skillFx('fan_of_knives', ctx, { at: { x: p.x, y: p.y }, reach, targets: hits.map(e => ({ x: e.x, y: e.y })) });
        this.logMessage(`Fan of Knives hits ${hits.length} ${hits.length === 1 ? 'enemy' : 'enemies'}!`, 'log-combat-player');
        this.checkEnemyDeaths();
        return true;
    },

    // Enemies within 3 lose track of you and go searching where you stood (spec 5.12)
    smoke_bomb(ctx) {
        const p = this.player;
        const caught = this.enemies.filter(e => !e.dying && !e.isBoss && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= 3);
        caught.forEach(e => {
            e.aware = false;
            e.search = { x: p.x, y: p.y, wait: 2 };
            if (ctx.t5) this.applyStatus(e, 'stun', 1);
        });
        if (!this.smokeClouds) this.smokeClouds = [];
        this.smokeClouds.push({ x: p.x, y: p.y, turns: 2 });
        sfx.playMagic();
        this.skillFx('smoke_bomb', ctx, { at: { x: p.x, y: p.y }, caught: caught.map(e => ({ x: e.x, y: e.y })) });
        this.logMessage(caught.length ? `Smoke Bomb! ${caught.length} ${caught.length === 1 ? 'enemy loses' : 'enemies lose'} sight of you.` : 'Smoke Bomb!', 'log-combat-player');
        return true;
    },
    consecration(ctx) {
        const p = this.player;
        if (!this.zones) this.zones = [];
        const r = ctx.t5 ? 2 : 1;
        this.zones.push({ x: p.x, y: p.y, r, turns: 5, dmg: this.getPlayerAttack() * 0.5 * ctx.power, source: 'Consecration' });
        sfx.playLevelUp();
        this.skillFx('consecration', ctx, { at: { x: p.x, y: p.y }, r });
        this.logMessage('Consecration! The ground burns with holy light.', 'log-combat-player');
        return true;
    },

    divine_shield(ctx) {
        const p = this.player;
        p.immuneTurns = Math.max(p.immuneTurns || 0, ctx.t5 ? 3 : 2);
        sfx.playLevelUp();
        this.skillFx('divine_shield', ctx, { at: { x: p.x, y: p.y } });
        this.logMessage('Divine Shield! Nothing can harm you for a moment.', 'log-level');
        return true;
    },

    curse_of_weakness(ctx) {
        const target = nearestVisible(this, 7.01);
        if (!target) { this.logMessage('No enemy within 7 tiles to curse.', 'log-system'); return false; }
        const victims = [target];
        if (ctx.t5) this.enemies.forEach(e => {
            if (e !== target && !e.dying && Math.max(Math.abs(e.x - target.x), Math.abs(e.y - target.y)) <= 2) victims.push(e);
        });
        victims.forEach(e => {
            this.applyStatus(e, 'cursed', 5);
            applyArsenalSkillStatus(this, 'curse_of_weakness', e);
            e.aware = true;
            this.spawnDamageNumber(e.x, e.y, 'CURSED', '#c4b5fd');
        });
        sfx.playMagic();
        this.skillFx('curse_of_weakness', ctx, { at: { x: this.player.x, y: this.player.y }, victims: victims.map(e => ({ x: e.x, y: e.y })) });
        this.logMessage(`Curse of Weakness grips ${victims.length === 1 ? target.name : `${victims.length} enemies`}!`, 'log-combat-magic');
        this.checkEnemyDeaths();
        return true;
    },

    bone_armor(ctx) {
        const p = this.player;
        const skeletons = this.allies.filter(a => a.type === 'summon' && !a.owner && (a.turnsLeft === undefined || a.turnsLeft > 0)).length;
        const shield = Math.round(p.maxHp * (0.2 + 0.05 * skeletons) * ctx.power);
        p.boneShield = shield; p.boneShieldMax = shield; p.boneShieldT5 = !!ctx.t5;
        sfx.playMagic();
        this.skillFx('bone_armor', ctx, { at: { x: p.x, y: p.y } });
        this.spawnDamageNumber(p.x, p.y, `🦴 ${shield}`, '#e7e5e4');
        this.logMessage(`Bone Armor forms around you (${shield}).`, 'log-combat-player');
        return true;
    },

    disengage(ctx) {
        const p = this.player;
        const foe = nearestVisible(this, 99);
        if (!foe) { this.logMessage('Nothing to leap away from.', 'log-system'); return false; }
        const dx = Math.sign(p.x - foe.x), dy = Math.sign(p.y - foe.y);
        let spot = null;
        for (let k = 1; k <= 3; k++) {
            const x = p.x + dx * k, y = p.y + dy * k;
            if (!this.isFreeSpawnTile(x, y)) break; // a leap can't pass walls or bodies
            spot = { x, y };
        }
        if (!spot) { this.logMessage('No room to leap.', 'log-system'); return false; }
        const fromX = p.x, fromY = p.y;
        p.x = spot.x; p.y = spot.y; p.path = [];
        this.applyStatus(foe, 'chill', 2);
        if (ctx.t5) p.freeShot = true;
        sfx.playHit();
        this.skillFx('disengage', ctx, { from: { x: fromX, y: fromY }, to: { ...spot }, foe: { x: foe.x, y: foe.y } });
        this.logMessage(`You leap clear and chill ${foe.name}.`, 'log-combat-player');
        this.pickupAllAt(spot.x, spot.y);
        this.checkEnemyDeaths();
        return true;
    },

    multishot(ctx) {
        const targets = this.getShootTargets({ bounce: false }).slice(0, ctx.t5 ? 5 : 3);
        if (!targets.length) { this.logMessage('No target in range.', 'log-system'); return false; }
        targets.forEach(t => {
            const dmg = this.applyDamageToEnemy(t, this.getPlayerAttack() * 0.9 * ctx.power);
            t.hp -= dmg; t.aware = true;
            applyArsenalSkillStatus(this, 'multishot', t);
            this.triggerHitFlash(t); this.triggerKnockback(t, this.player.x, this.player.y, KNOCK.light); this.resetGhostDelay(t);
            this.spawnDamageNumber(t.x, t.y, `-${dmg}`, '#14b8a6');
        });
        sfx.playHit(); this.triggerCameraShake(5, 120);
        this.skillFx('multishot', ctx, { at: { x: this.player.x, y: this.player.y }, targets: targets.map(e => ({ x: e.x, y: e.y })) });
        this.logMessage(`Multishot hits ${targets.length} ${targets.length === 1 ? 'enemy' : 'enemies'}!`, 'log-combat-player');
        this.checkEnemyDeaths();
        return true;
    },
};
