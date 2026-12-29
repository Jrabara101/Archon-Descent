// Stage 5A: the companions' second and third skills, and the Energy that pays for them.
// A handler returns whether the skill was used; when it returns false nothing is spent.
// `manual` means the player is steering: the AI also waits until a skill helps right then.
import { COMPANION_DB, ENERGY_MAX, ENERGY_REGEN, ENERGY_PER_HIT, SKILL_UNLOCK_LEVEL, SKILL2_UNLOCK_LEVEL, companionSkill } from './companionData.js';

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const DEBUFFS = ['burn', 'poison', 'bleed', 'chill', 'stun', 'cursed', 'blind', 'root'];
const SCENT_PCT = 25;
export const SLOT_COOLDOWN = ['skillCd', 'skill2Cd'];
export const SLOT_LEVEL = [SKILL_UNLOCK_LEVEL, SKILL2_UNLOCK_LEVEL];
export const EXTRA_SKILL_HANDLERS = {
    rend: 'companionRend', blood_scent: 'companionBloodScent', tail_sweep: 'companionTailSweep', molten_scales: 'companionMoltenScales',
    ground_slam: 'companionGroundSlam', stone_ward: 'companionStoneWard', dazzle: 'companionDazzle', kindle: 'companionKindle',
    shadow_strike: 'companionShadowStrike', cutpurse: 'companionCutpurse', cleansing_breeze: 'companionCleansingBreeze', silk_ward: 'companionSilkWard',
    feather_volley: 'companionFeatherVolley', grave_chill: 'companionGraveChill', chomp: 'companionChomp', lid_lock: 'companionLidLock',
    spore_puff: 'companionSporePuff', nutrient_spores: 'companionNutrientSpores'
};

export const companionSkillMethods = {
    // ---------------------------------------------------------------- slots and Energy

    // The skill in slot 0 or 1. A run saved before the slots existed brings only the signature.
    companionSlotSkill(c, slot = 0) {
        const id = Array.isArray(c.skills) ? c.skills[slot] : (slot === 0 ? COMPANION_DB[c.cid].skill.id : null);
        return companionSkill(c.cid, id);
    },

    companionEnergy(c) { return typeof c.energy === 'number' ? c.energy : ENERGY_MAX; },

    addEnergy(c, n) { if (!c.down) c.energy = Math.min(ENERGY_MAX, this.companionEnergy(c) + n); },

    // Once per turn for a standing companion: skills recharge, Energy comes back.
    tickCompanionSkills(c) {
        for (const k of SLOT_COOLDOWN) if (c[k] > 0) c[k]--;
        this.addEnergy(c, ENERGY_REGEN);
    },

    // An ordinary attack, the only kind that gives Energy.
    companionBasicAttack(c, enemy) {
        const dmg = this.companionAttack(c, enemy, c.chargeTurns > 0 ? 1.3 : 1);
        if (dmg > 0) this.addEnergy(c, ENERGY_PER_HIT);
        this.companionArc(c, enemy, dmg);
        return dmg;
    },

    // The AI's choice: slot 1, then slot 2, whichever is ready and helps now.
    companionAutoSkill(c) {
        return SLOT_COOLDOWN.some((k, slot) => c.level >= SLOT_LEVEL[slot] && !(c[k] > 0) && this.useCompanionSkill(c, { slot }));
    },

    // ---------------------------------------------------------------- shared pieces

    companionAdjacentFoes(c) {
        return this.foesAdjacentTo(c).filter(e => e.aware).sort((a, b) => (b === this.lastPlayerTarget) - (a === this.lastPlayerTarget));
    },

    // Worth more than a basic bite: the AI does not spend Energy on a foe about to fall anyway.
    worthASkill(c, e) { return e.isBoss || e.hp > c.atk; },

    foeNearHero(r = 1) { return this.enemies.some(e => !e.dying && !e.under && e.hp > 0 && e.aware && cheb(e, this.player) <= r && this.hasClearLine(e.x, e.y, this.player.x, this.player.y)); },

    // Crowd skills: with the AI, two foes or one that threatens the hero.
    crowdIsWorthIt(foes, manual) { return foes.length > 0 && (manual || foes.length >= 2 || foes.some(e => e.isBoss || cheb(e, this.player) <= 1)); },

    // Less damage for some enemy turns. The leader's turn ticks before the enemies act, an AI companion's after.
    companionWard(c, turns, pct, burn, manual) { c.ward = { turns: turns + (manual ? 1 : 0), pct, burn }; },

    tickCompanionWards(c) {
        if (c.ward && --c.ward.turns <= 0) delete c.ward;
        if (c.silkTurns > 0) c.silkTurns--;
    },

    // ---------------------------------------------------------------- Spirit Wolf

    companionRend(c, { manual = false } = {}) {
        const e = this.companionAdjacentFoes(c).find(f => manual || this.worthASkill(c, f));
        if (!e) return false;
        this.logMessage(`${c.name} rends ${e.name}!`, 'log-combat-player');
        this.companionAttack(c, e, 1.3);
        if (e.hp > 0) this.applyStatus(e, 'bleed', 4, { source: c.name });
        return true;
    },

    companionBloodScent(c, { manual = false } = {}) {
        const e = this.companionSkillTargets(c, 6).find(f => this.markPct(f) < SCENT_PCT && (manual || f.isBoss || f.hp > c.atk * 2));
        if (!e) return false;
        this.applyStatus(e, 'marked', 4 + 1, { pct: SCENT_PCT }); // statuses tick before the foe acts
        this.spawnDamageNumber(e.x, e.y, 'MARKED', c.color);
        this.logMessage(`${c.name} has ${e.name}'s scent. Everyone hits it harder!`, 'log-combat-player');
        return true;
    },

    // ---------------------------------------------------------------- Ember Hatchling

    companionTailSweep(c, { manual = false } = {}) {
        const foes = this.companionAdjacentFoes(c);
        if (!this.crowdIsWorthIt(foes, manual)) return false;
        this.logMessage(`${c.name} sweeps its tail!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.2, 320);
        for (const e of foes) {
            if (e.dying || e.hp <= 0) continue;
            this.companionAttack(c, e, 0.9);
            if (e.hp > 0 && !e.dying) this.pushActor(e, Math.sign(e.x - c.x), Math.sign(e.y - c.y), c.name);
        }
        return true;
    },

    companionMoltenScales(c, { manual = false } = {}) {
        if (c.ward || (!manual && this.companionAdjacentFoes(c).length === 0)) return false;
        this.companionWard(c, 4, 40, true, manual);
        this.logMessage(`${c.name}'s scales glow white hot.`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1, 320);
        return true;
    },

    // ---------------------------------------------------------------- Bulwark Golem

    companionGroundSlam(c, { manual = false } = {}) {
        const foes = this.companionAdjacentFoes(c);
        if (!this.crowdIsWorthIt(foes, manual)) return false;
        this.logMessage(`${c.name} slams the ground!`, 'log-combat-player');
        if (!this.calmMotion()) this.triggerCameraShake(6, 160);
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.2, 360);
        for (const e of foes) {
            if (e.dying || e.hp <= 0) continue;
            this.companionAttack(c, e);
            if (e.hp > 0) this.applyStatus(e, 'stun', 1);
        }
        return true;
    },

    companionStoneWard(c, { manual = false } = {}) {
        if ((c.stoneskin || 0) >= this.passiveAmount(c) || (!manual && this.ultimateTargets(c, 6).length === 0)) return false;
        c.stoneskin = (c.stoneskin || 0) + 1;
        this.logMessage(`${c.name} readies its stone skin: it will block a hit on you.`, 'log-combat-player');
        if (this.fxShieldRipple) this.fxShieldRipple(this.player.x, this.player.y);
        return true;
    },

    // ---------------------------------------------------------------- Lantern Wisp

    companionDazzle(c, { manual = false } = {}) {
        const foes = this.companionSkillTargets(c, 3).filter(e => !this.hasStatus(e, 'blind'));
        if (!this.crowdIsWorthIt(foes, manual)) return false;
        for (const e of foes) this.applyStatus(e, 'blind', 4 + 1, { source: c.name, once: true }); // until it misses once, 4 turns at most
        this.logMessage(`${c.name} flashes: ${foes.length} foe${foes.length > 1 ? 's' : ''} blinded!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.8, 420);
        return true;
    },

    companionKindle(c, { manual = false } = {}) {
        const p = this.player;
        if (p.hp <= 0 || p.mp >= p.maxMp * (manual ? 1 : 0.6)) return false;
        const gain = Math.min(p.maxMp - p.mp, Math.ceil(p.maxMp * 0.1));
        p.mp += gain;
        this.spawnDamageNumber(p.x, p.y, `+${gain} MP`, '#60a5fa');
        this.logMessage(`${c.name} kindles your mana.`, 'log-combat-player');
        return true;
    },

    // ---------------------------------------------------------------- Nyx

    companionShadowStrike(c, { manual = false } = {}) {
        for (const e of this.companionSkillTargets(c, 5)) {
            if (!manual && !this.worthASkill(c, e)) continue;
            if (!this.companionLeapTo(c, e)) continue;
            this.logMessage(`${c.name} steps out of ${e.name}'s shadow!`, 'log-combat-player');
            this.companionAttack(c, e, 1.2, { forceCrit: true });
            return true;
        }
        return false;
    },

    companionCutpurse(c) {
        const e = this.companionAdjacentFoes(c).find(f => !f.robbed);
        if (!e) return false;
        const gold = 5 + 2 * this.level;
        e.robbed = true;
        this.companionAttack(c, e, 0.8);
        this.player.gold += gold;
        this.spawnDamageNumber(c.x, c.y, `+${gold}g`, '#facc15');
        this.logMessage(`${c.name} cuts ${e.name}'s purse: +${gold} gold.`, 'log-loot');
        return true;
    },

    // ---------------------------------------------------------------- Seraph Moth

    companionCleansingBreeze(c) {
        const party = [this.player, ...this.companions().filter(m => !m.down)];
        const sick = party.filter(m => (m.statuses || []).some(s => DEBUFFS.includes(s.type)));
        if (sick.length === 0) return false;
        for (const m of sick) {
            m.statuses = m.statuses.filter(s => !DEBUFFS.includes(s.type));
            this.spawnDamageNumber(m.x, m.y, 'Cleansed', '#fde68a');
        }
        this.logMessage(`${c.name}'s breeze blows every ailment away.`, 'log-combat-player');
        return true;
    },

    companionSilkWard(c, { manual = false } = {}) {
        if (c.silkTurns > 0 || (!manual && !this.foeNearHero(2))) return false;
        c.silkTurns = 3 + (manual ? 1 : 0);
        this.logMessage(`${c.name} wraps you in silk.`, 'log-combat-player');
        if (this.fxShieldRipple) this.fxShieldRipple(this.player.x, this.player.y);
        return true;
    },

    // ---------------------------------------------------------------- Corvus

    companionFeatherVolley(c, { manual = false } = {}) {
        const foes = this.companionSkillTargets(c, 4).slice(0, 3);
        if (!this.crowdIsWorthIt(foes, manual)) return false;
        this.logMessage(`${c.name} looses a volley of feathers!`, 'log-combat-player');
        for (const e of foes) {
            if (e.dying || e.hp <= 0) continue;
            if (this.fxBeam) this.fxBeam(c.x, c.y, e.x, e.y, c.color, 240);
            this.companionAttack(c, e, 0.6);
            if (e.hp > 0) this.applyStatus(e, 'bleed', 2, { source: c.name });
        }
        return true;
    },

    companionGraveChill(c, { manual = false } = {}) {
        const foes = this.companionSkillTargets(c, 3).filter(e => !this.hasStatus(e, 'chill'));
        if (!this.crowdIsWorthIt(foes, manual)) return false;
        for (const e of foes) this.applyStatus(e, 'chill', 2 + 1, { source: c.name }); // two enemy turns
        this.logMessage(`${c.name} croaks, and the air turns to ice.`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, '#7dd3fc', 1.8, 420);
        return true;
    },

    // ---------------------------------------------------------------- Chompers

    companionChomp(c, { manual = false } = {}) {
        const e = this.companionAdjacentFoes(c).find(f => manual || this.worthASkill(c, f));
        if (!e) return false;
        this.logMessage(`${c.name} chomps ${e.name}!`, 'log-combat-player');
        this.companionAttack(c, e, 1.6);
        const heal = e.hp <= 0 || e.dying ? Math.min(c.maxHp - c.hp, Math.ceil(c.maxHp * 0.25)) : 0;
        if (heal > 0) { c.hp += heal; this.spawnDamageNumber(c.x, c.y, `+${heal}`, '#34d399'); }
        return true;
    },

    companionLidLock(c, { manual = false } = {}) {
        const foes = this.companionSkillTargets(c, 2);
        if (c.ward || foes.length === 0 || (!manual && foes.length < 2 && !this.foeNearHero())) return false;
        this.companionWard(c, 2, 50, false, manual);
        for (const e of foes) this.applyStatus(e, 'taunted', 2 + 1, { by: c.cid, reach: 4 }); // comes for him, not only when adjacent
        this.logMessage(`${c.name} snaps his lid shut and rattles at everyone.`, 'log-combat-player');
        return true;
    },

    // ---------------------------------------------------------------- Sporeling

    companionSporePuff(c) {
        const foes = this.companionSkillTargets(c, 2).filter(e => !this.hasStatus(e, 'poison'));
        if (foes.length === 0) return false;
        for (const e of foes) this.applyStatus(e, 'poison', 3, { source: c.name });
        this.logMessage(`${c.name} puffs out a cloud of spores.`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, '#84cc16', 1.4, 380);
        return true;
    },

    companionNutrientSpores(c, { manual = false } = {}) {
        const p = this.player;
        const hurt = [...(p.hp > 0 && this.canPlayerHeal() ? [p] : []), ...this.companions().filter(m => !m.down)]
            .filter(m => m.hp < m.maxHp * (manual ? 1 : 0.6))
            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (!hurt) return false;
        const heal = Math.min(hurt.maxHp - hurt.hp, Math.ceil(hurt.maxHp * 0.15));
        hurt.hp += heal;
        this.spawnDamageNumber(hurt.x, hurt.y, `+${heal}`, '#34d399');
        this.logMessage(`${c.name}'s spores mend ${hurt === p ? 'you' : hurt.name}.`, 'log-combat-player');
        return true;
    }
};
