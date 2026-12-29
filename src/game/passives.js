// ============================================================================
// --- PASSIVES (spec 5.7). One per run, from the loadout. Each is checked at a
// fixed hook point (stats, damage taken/dealt, kills, heals, turns, shots).
// Tier III: every passive number +20%. Tier V: the passive's signature bonus.
// ============================================================================
import { passiveScale } from './skillData.js';
import { RANGER_SHOT } from './data.js';

// How each passive shows itself on the hero when it fires (spec 5.11)
export const PASSIVE_FX = {
    bulwark: { shape: 'glint', color: '#facc15' },              // shield glint
    unbreakable: { shape: 'aura', color: '#94a3b8' },           // steel-grey aura
    bloodrage: { shape: 'pulse', color: '#ef4444' },            // red pulse
    mana_shield: { shape: 'hex', color: '#60a5fa' },            // blue hex flicker
    elemental_attunement: { shape: 'pulse', color: '#fb923c' }, // ember flare
    arcane_flow: { shape: 'ring', color: '#818cf8' },           // mana swirl
    evasion: { shape: 'after', color: '#a7f3d0' },              // afterimage
    opportunist: { shape: 'glint', color: '#84cc16' },          // venom glint
    cutpurse: { shape: 'coins', color: '#fbbf24' },             // coin sparkle
    aura_of_light: { shape: 'halo', color: '#fde68a' },         // gold halo
    retribution: { shape: 'ring', color: '#fde68a' },           // gold flare
    devotion: { shape: 'halo', color: '#facc15' },              // prayer halo
    soul_harvest: { shape: 'wisp', color: '#a78bfa' },          // soul wisp
    bone_lord: { shape: 'ring', color: '#e7e5e4' },             // bone ring
    corpse_blast: { shape: 'pulse', color: '#a78bfa' },         // grave burst
    eagle_eye: { shape: 'cross', color: '#5eead4' },            // crosshair glow
    kiting: { shape: 'after', color: '#5eead4' },               // step-back trail
    steady_aim: { shape: 'cross', color: '#14b8a6' },           // crosshair glow
};
// Always-on passives would otherwise flash every turn: they signal at most once every 3 turns
const SIGNAL_GAP = { unbreakable: 3, aura_of_light: 3, bloodrage: 3 };

const AROUND8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

export const passiveMethods = {
    hasPassive(id) { return !!(this.loadout && this.loadout.passive === id); },
    passiveTier(id) { return this.hasPassive(id) ? this.skillTier(id) : 0; },
    passiveT5(id) { return this.passiveTier(id) >= 5; },
    // The passive's number, +20% from Tier III (spec 5.8)
    passiveValue(id, base) { return base * passiveScale(this.passiveTier(id)); },

    // Pulse the passive slot and float a short label over the hero
    // A passive fired: float its label, pulse the belt slot and draw its effect on the hero.
    // At most once per turn per passive (once per 3 turns for always-on auras); the label always floats.
    passiveSignal(id, label) {
        const p = this.player;
        if (!p) return;
        const fx = PASSIVE_FX[id] || { shape: 'ring', color: '#fde68a' };
        if (label) this.spawnDamageNumber(p.x, p.y, label, fx.color);
        const turn = p.turnNo || 0;
        if (!p.passiveSig) p.passiveSig = {};
        const last = p.passiveSig[id];
        if (last !== undefined && turn - last < (SIGNAL_GAP[id] || 1)) return;
        p.passiveSig[id] = turn;
        this.pulseSkillIcon('passive');
        this.fxPassive(id, fx);
    },

    fxPassive(id, fx) {
        if (!this.tileCenter) return;
        const { cx, cy } = this.tileCenter(this.player.x, this.player.y), T = this.tileSize, c = fx.color;
        const shapes = {
            glint: `<path fill="${c}" d="M${cx + T * 0.3} ${cy - T * 0.55} l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 Z"/>`,
            aura: `<circle cx="${cx}" cy="${cy}" r="${T * 0.7}" fill="none" stroke="${c}" stroke-width="3"/>`,
            pulse: `<circle cx="${cx}" cy="${cy}" r="${T * 0.6}" fill="${c}" opacity="0.45"/>`,
            hex: `<polygon fill="none" stroke="${c}" stroke-width="2" points="${[0, 1, 2, 3, 4, 5].map(i => `${cx + Math.cos(i * Math.PI / 3) * T * 0.7},${cy + Math.sin(i * Math.PI / 3) * T * 0.7}`).join(' ')}"/>`,
            ring: `<circle cx="${cx}" cy="${cy}" r="${T * 0.55}" fill="none" stroke="${c}" stroke-width="2.5"/>`,
            after: `<circle cx="${cx - T * 0.35}" cy="${cy}" r="${T * 0.38}" fill="${c}" opacity="0.35"/><circle cx="${cx + T * 0.35}" cy="${cy}" r="${T * 0.38}" fill="${c}" opacity="0.25"/>`,
            coins: [0, 1, 2].map(i => `<circle cx="${cx - 8 + i * 8}" cy="${cy - T * 0.45 - (i % 2) * 5}" r="3" fill="${c}"/>`).join(''),
            halo: `<ellipse cx="${cx}" cy="${cy - T * 0.62}" rx="${T * 0.34}" ry="${T * 0.11}" fill="none" stroke="${c}" stroke-width="2.5"/>`,
            wisp: `<circle cx="${cx}" cy="${cy - T * 0.3}" r="4" fill="${c}"/><circle cx="${cx}" cy="${cy - T * 0.3}" r="8" fill="${c}" opacity="0.3"/>`,
            cross: `<g stroke="${c}" stroke-width="2" fill="none"><circle cx="${cx}" cy="${cy}" r="${T * 0.5}"/><path d="M${cx - T * 0.7} ${cy}h${T * 0.35}M${cx + T * 0.35} ${cy}h${T * 0.35}M${cx} ${cy - T * 0.7}v${T * 0.35}M${cx} ${cy + T * 0.35}v${T * 0.35}"/></g>`,
        };
        this.addWorldFX(`<g class="fx-passive fx-passive--${id} fx-passive-shape--${fx.shape}" style="--fx-ms:520ms">${shapes[fx.shape] || shapes.ring}</g>`, 580);
    },

    // End of turn: always-on passives remind you they are working (throttled by passiveSignal)
    passiveTurnSignals() {
        const p = this.player;
        if (!p || p.hp <= 0) return;
        const frac = p.hp / (p.maxHp || 1);
        if (this.hasPassive('unbreakable') && frac < 0.3) this.passiveSignal('unbreakable');
        if (this.hasPassive('bloodrage') && frac < 0.7) this.passiveSignal('bloodrage');
    },

    // ATK/DEF percent buffs from Unbreakable and Bloodrage, read by getDerivedStats
    passiveStatBuffs() {
        const p = this.player;
        const out = { atkPct: 0, defPct: 0 };
        if (!p || !this.loadout) return out;
        const frac = p.maxHp > 0 ? Math.max(0, p.hp) / p.maxHp : 1;
        if (this.hasPassive('unbreakable') && frac < 0.3) {
            out.defPct += this.passiveValue('unbreakable', 25);
            if (this.passiveT5('unbreakable')) out.atkPct += 15;
        }
        if (this.hasPassive('bloodrage')) out.atkPct += this.passiveValue('bloodrage', (1 - frac) * 100 / 2);
        return out;
    },

    // Ranger basic-shot range: 4, Eagle Eye 5, Eagle Eye Tier V 6
    getShotRange() {
        if (!this.hasPassive('eagle_eye')) return RANGER_SHOT.range;
        return RANGER_SHOT.range + (this.passiveT5('eagle_eye') ? 2 : 1);
    },

    // Every player heal from skills and potions goes through here (Retribution reads it)
    healPlayer(amount, color = '#34d399') {
        const p = this.player;
        if (!p || amount <= 0) return 0;
        if (this.canPlayerHeal && !this.canPlayerHeal()) return 0; // Blood Oath: no healing of any kind
        const before = p.hp;
        p.hp = Math.min(p.maxHp, p.hp + amount);
        const healed = Math.round(p.hp - before);
        if (healed > 0) {
            this.spawnDamageNumber(p.x, p.y, `+${healed}`, color);
            if (this.hasPassive('retribution')) this.retributionStrike(healed);
        }
        return healed;
    },

    retributionStrike(healed) {
        const dmg = Math.floor(healed * this.passiveValue('retribution', 0.5));
        if (dmg <= 0) return;
        const p = this.player;
        const adjacent = this.enemies.filter(e => !e.dying && !e.under && e.hp > 0 && Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) === 1);
        const targets = this.passiveT5('retribution') ? adjacent : adjacent.slice(0, 1);
        if (!targets.length) return;
        targets.forEach(e => {
            e.hp -= dmg;
            this.triggerHitFlash(e); this.resetGhostDelay(e);
            this.spawnDamageNumber(e.x, e.y, `-${dmg}`, '#fde68a');
            this.fxImpact(e.x, e.y, '#fde68a', 320);
        });
        this.passiveSignal('retribution');
        this.checkEnemyDeaths();
    },

    // Bulwark (melee only) and Evasion. Returns true when the attack is avoided entirely.
    tryAvoidAttack(enemy, melee) {
        if (melee && this.hasPassive('bulwark') && Math.random() < this.passiveValue('bulwark', 0.15)) {
            this.passiveSignal('bulwark', 'BLOCK');
            this.fxImpact(this.player.x, this.player.y, '#facc15', 320);
            if (this.passiveT5('bulwark')) this.applyStatus(enemy, 'stun', 1);
            this.logMessage(`You block ${enemy.name}'s blow!`, 'log-combat-player');
            return true;
        }
        if (this.hasPassive('evasion') && Math.random() < this.passiveValue('evasion', 0.15)) {
            this.passiveSignal('evasion', 'DODGE');
            if (this.passiveT5('evasion')) {
                const p = this.player;
                ['skillCooldown', 'skillCooldown2', 'skillCooldown3', 'ultimateCooldown'].forEach(k => { if (p[k] > 0) p[k]--; });
            }
            this.logMessage(`You slip past ${enemy.name}'s attack!`, 'log-combat-player');
            return true;
        }
        return this.heroTailwindDodge(enemy);
    },

    // Mana Shield: part of the hit is paid from MP. Returns the HP part.
    manaShieldSplit(dmg) {
        if (!this.hasPassive('mana_shield')) return dmg;
        const pct = this.passiveT5('mana_shield') ? 0.4 : this.passiveValue('mana_shield', 0.25);
        const part = Math.min(Math.max(0, Math.floor(this.player.mp)), Math.round(dmg * pct));
        if (part <= 0) return dmg;
        this.player.mp -= part;
        this.passiveSignal('mana_shield');
        return dmg - part;
    },

    // Called once per enemy death (checkEnemyDeaths). Returns true when a Corpse Blast went off.
    onKillPassives(enemy) {
        const p = this.player;
        if (this.hasPassive('bloodrage') && this.passiveT5('bloodrage')) { this.healPlayer(Math.ceil(p.maxHp * 0.05)); this.passiveSignal('bloodrage'); }
        if (this.hasPassive('soul_harvest')) {
            p.mp = Math.min(p.maxMp, p.mp + Math.round(this.passiveValue('soul_harvest', 5)));
            if (this.passiveT5('soul_harvest')) this.healPlayer(Math.ceil(p.maxHp * 0.03), '#a78bfa');
            this.passiveSignal('soul_harvest');
        }
        if (this.hasPassive('cutpurse')) {
            const chance = this.passiveT5('cutpurse') ? 0.2 : this.passiveValue('cutpurse', 0.1);
            if (Math.random() < chance) {
                const type = Math.random() < 0.5 ? 'hp' : 'mp';
                p.potions[type] = (p.potions[type] || 0) + 1;
                this.passiveSignal('cutpurse', type === 'hp' ? '+HP POTION' : '+MP POTION');
                this.logMessage(`Cutpurse: you lift a ${type === 'hp' ? 'Health' : 'Mana'} Potion from ${enemy.name}.`, 'log-loot');
            }
        }
        if (this.hasPassive('arcane_flow') && !this.worldPhase && this.spellCast && this.spellCast.cost > 0 && !this.spellCast.refunded) {
            this.spellCast.refunded = true;
            const refund = Math.floor(this.spellCast.cost * this.passiveValue('arcane_flow', 0.5));
            p.mp = Math.min(p.maxMp, p.mp + refund);
            this.passiveSignal('arcane_flow', `+${refund} MP`);
        }
        if (this.hasPassive('corpse_blast')) {
            const dmg = Math.round((enemy.maxHp || 0) * (this.passiveT5('corpse_blast') ? 0.5 : this.passiveValue('corpse_blast', 0.3)));
            let hit = false;
            AROUND8.forEach(([dx, dy]) => {
                const o = this.enemies.find(e => e !== enemy && !e.dying && e.hp > 0 && e.x === enemy.x + dx && e.y === enemy.y + dy);
                if (!o || dmg <= 0) return;
                const d = this.applyDamageToEnemy(o, dmg, { world: true });
                o.hp -= d; o.aware = true;
                this.triggerHitFlash(o); this.resetGhostDelay(o);
                this.spawnDamageNumber(o.x, o.y, `-${d}`, '#a78bfa');
                if (o.hp <= 0) o.killedBy = 'Corpse Blast';
                hit = true;
            });
            if (hit) { this.fxNova(enemy.x, enemy.y, '#a78bfa', 1.6, 480); this.passiveSignal('corpse_blast'); }
            return hit;
        }
        return false;
    },

    // Aura of Light: regenerate a little HP at the end of every turn
    auraTick() {
        const p = this.player;
        if (!this.hasPassive('aura_of_light') || p.hp <= 0 || p.hp >= p.maxHp || !this.canPlayerHeal()) return;
        const pct = this.passiveT5('aura_of_light') ? 0.02 : this.passiveValue('aura_of_light', 0.01);
        p.hp = Math.min(p.maxHp, p.hp + Math.max(1, Math.round(p.maxHp * pct)));
        this.passiveSignal('aura_of_light');
    },

    // Kiting and Steady Aim read the hero's last step. Called on every walked step.
    notePlayerStep(fromX, fromY, toX, toY) {
        const p = this.player;
        p.lastMoveTurn = p.turnNo || 0;
        if (!this.hasPassive('kiting')) return;
        const foes = this.enemies.filter(e => !e.dying && e.hp > 0 && this.fog[e.y] && this.fog[e.y][e.x] === 2);
        if (!foes.length) { p.kiteReady = false; return; }
        const nearest = (x, y) => Math.min(...foes.map(e => Math.max(Math.abs(e.x - x), Math.abs(e.y - y))));
        p.kiteReady = nearest(toX, toY) > nearest(fromX, fromY);
    },

    // Steady Aim Tier V: the first living enemy on the line beyond the target takes the same hit
    pierceBehind(target, rawDmg) {
        const p = this.player;
        const fx = target.x + (target.x - p.x) * 4, fy = target.y + (target.y - p.y) * 4;
        let passed = false;
        for (const cell of this.traceLine(p.x, p.y, fx, fy, this.getShotRange() + 1)) {
            if (!this.map[cell.y] || this.blocksLine(cell.x, cell.y)) break;
            if (Math.max(Math.abs(cell.x - p.x), Math.abs(cell.y - p.y)) > this.getShotRange()) break;
            if (cell.x === target.x && cell.y === target.y) { passed = true; continue; }
            if (!passed) continue;
            const o = this.enemies.find(e => !e.dying && e.hp > 0 && e.x === cell.x && e.y === cell.y);
            if (!o) continue;
            const d = this.applyDamageToEnemy(o, rawDmg);
            o.hp -= d; o.aware = true;
            this.triggerHitFlash(o); this.resetGhostDelay(o);
            this.spawnDamageNumber(o.x, o.y, `-${d}`, '#5eead4');
            this.passiveSignal('steady_aim', 'PIERCE');
            return;
        }
    },

    // Steady Aim: the hero didn't walk on the previous turn
    stoodStill() {
        const p = this.player;
        return p.lastMoveTurn === undefined || p.lastMoveTurn !== (p.turnNo || 0) - 1;
    },
};
