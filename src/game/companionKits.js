// Companions Phase 2: shared kit mechanics the seven new companions build on.
// Personalities, the blind / marked / taunted statuses, Titan Wall immunity, the Sanctuary zone
// and risen allies. Combat keeps only one-line hooks into these methods.
import { COMPANION_DB, COMPANION_HUNT_RANGE, GAUGE_MAX } from './companionData.js';

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
// Debuffs a Sanctuary cleanses, one per turn, in this order.
const SANCTUARY_CLEANSE = ['burn', 'poison', 'bleed', 'chill', 'stun', 'cursed'];
const PURIFY_TYPES = ['burn', 'poison', 'bleed', 'chill', 'stun', 'cursed'];
export const MARK_DEFAULT_PCT = 10;

export const companionKitMethods = {
    // ---------------------------------------------------------------- personalities

    personalityOf(c) {
        const def = c && COMPANION_DB[c.cid];
        return (def && def.personality) || 'steady';
    },

    // How far from the player a companion will go after an aware foe. Guardians and skittish
    // companions only fight what is already next to them.
    huntRange(c) {
        const p = this.personalityOf(c);
        return p === 'guardian' || p === 'skittish' ? 0 : COMPANION_HUNT_RANGE;
    },

    // HP fraction below which a companion with a foe next to it backs off toward the player.
    retreatAt(c) { return this.personalityOf(c) === 'skittish' ? 0.5 : 0.3; },

    // ---------------------------------------------------------------- statuses

    // Blind: the enemy's melee blow misses (player or companion). Returns true when it missed.
    enemyBlindMiss(enemy) {
        const blind = enemy.statuses && enemy.statuses.find(st => st.type === 'blind');
        if (!blind) return false;
        // Murder of Crows, Tier V: half the time the blind blow lands on a neighbouring enemy instead
        if (blind.blindFrenzy && Math.random() < 0.5) {
            const mates = this.enemies.filter(e => e !== enemy && !e.dying && e.hp > 0 && cheb(e, enemy) === 1);
            const victim = mates[Math.floor(Math.random() * mates.length)];
            if (victim) {
                const dmg = this.applyDamageToEnemy(victim, this.enemyAttackPower(enemy));
                victim.hp -= dmg;
                victim.aware = true;
                this.triggerHitFlash(victim); this.resetGhostDelay(victim);
                this.spawnAttackSwipe(enemy.x, enemy.y, victim.x, victim.y);
                this.spawnDamageNumber(victim.x, victim.y, `-${dmg}`, '#cbd5e1');
                this.logMessage(`${enemy.name} flails blindly and hits ${victim.name} for ${dmg}!`, 'log-combat-player');
                return true;
            }
        }
        this.spawnDamageNumber(enemy.x, enemy.y, 'MISS', '#cbd5e1');
        this.logMessage(`${enemy.name} swings blindly and misses.`, 'log-combat-player');
        return true;
    },

    // Marked: +pct % damage taken from every source that goes through applyDamageToEnemy.
    markPct(enemy) {
        const s = enemy && enemy.statuses && enemy.statuses.find(st => st.type === 'marked');
        if (!s) return 0;
        return typeof s.pct === 'number' ? s.pct : MARK_DEFAULT_PCT;
    },

    // Taunted { by: cid }: the taunting companion, if it stands and the enemy can reach it
    // (companionInReach rules). null means the enemy acts normally.
    tauntTarget(enemy) {
        const s = enemy.statuses && enemy.statuses.find(st => st.type === 'taunted');
        if (!s || !s.by) return null;
        const c = this.companions().find(m => m.cid === s.by && !m.down);
        if (!c || cheb(c, enemy) !== 1 || !this.hasClearLine(enemy.x, enemy.y, c.x, c.y)) return null;
        return c;
    },

    // ---------------------------------------------------------------- Titan Wall

    isPlayerImmune() { return !!(this.player && this.player.titanWall > 0); },

    // Once per player turn (end-of-turn tick).
    tickTitanWall() {
        const p = this.player;
        if (p && p.titanWall > 0 && --p.titanWall === 0) this.endTitanWall();
    },

    // ---------------------------------------------------------------- Sanctuary

    addSanctuary(x, y, turns, opts = {}) {
        if (!this.zones) this.zones = [];
        const z = { x, y, r: 3, turns, sanctuary: true, healPct: typeof opts.healPct === 'number' ? opts.healPct : 10, floorOne: !!opts.floorOne };
        if (opts.source) z.source = opts.source;
        this.zones.push(z);
        return z;
    },

    inSanctuary(o, floorOneOnly = false) {
        return !!(this.zones && this.zones.some(z => z.sanctuary && z.turns > 0 && (!floorOneOnly || z.floorOne) && cheb(z, o) <= z.r));
    },

    // One turn of a Sanctuary: heal and cleanse the player inside, heal standing companions inside.
    tickSanctuary(z) {
        const p = this.player;
        if (p && p.hp > 0 && cheb(z, p) <= z.r) {
            const heal = Math.min(p.maxHp - p.hp, Math.ceil(p.maxHp * z.healPct / 100));
            if (heal > 0) { p.hp += heal; this.spawnDamageNumber(p.x, p.y, `+${heal}`, '#fde68a'); }
            const st = p.statuses && SANCTUARY_CLEANSE.map(t => p.statuses.find(s => s.type === t)).find(Boolean);
            if (st) p.statuses.splice(p.statuses.indexOf(st), 1);
        }
        for (const c of this.companions()) {
            if (c.down || cheb(z, c) > z.r) continue;
            const heal = Math.min(c.maxHp - c.hp, Math.ceil(c.maxHp * z.healPct / 100));
            if (heal > 0) { c.hp += heal; this.spawnDamageNumber(c.x, c.y, `+${heal}`, '#fde68a'); }
        }
    },

    // ---------------------------------------------------------------- risen allies

    // A summoned ally like the spectral wolves. turnsLeft counts down in updateAllies; floorLong
    // allies have no timer and are cleared when the next floor is generated.
    addRisenAlly({ x, y, name, icon, color, atk, turnsLeft, owner, floorLong = false }) {
        if (!this.isFreeSpawnTile(x, y)) return null;
        const a = { x, y, visualX: x, visualY: y, type: 'summon', risen: true, owner, name, icon, color, atk, hitFlash: 0, knockX: 0, knockY: 0 };
        if (floorLong) a.floorLong = true;
        else a.turnsLeft = turnsLeft;
        this.allies.push(a);
        return a;
    },

    ownedSummons(cid) { return (this.allies || []).filter(a => a.type === 'summon' && a.owner === cid); },

    // ---------------------------------------------------------------- per-turn kit hooks

    // Floor start for one companion: Stoneskin charges refill, the Wisp's Flare is ready again.
    companionKitFloorStart(c) {
        const def = COMPANION_DB[c.cid];
        if (def.passive.id === 'stoneskin') c.stoneskin = this.passiveAmount(c);
        if (def.skill.id === 'flare') c.skillCd = 0;
        // Omen: a warning when the floor holds an elite
        if (def.passive.id === 'omen' && !c.down && this.enemies.some(e => e.elite && !e.dying && e.hp > 0)) {
            this.showLoreToast(`${c.icon} ${c.name} caws: something strong waits on this floor.`);
        }
    },

    // Pilfer (Nyx): a kill may drop an extra loot item. Bosses are excluded (fixed loot).
    companionPilfer(enemy) {
        if (enemy.isBoss) return;
        const n = this.companions().find(c => !c.down && COMPANION_DB[c.cid].passive.id === 'pilfer');
        if (!n || Math.random() * 100 >= this.passiveAmount(n)) return;
        this.dropLootAt(enemy.x, enemy.y);
        this.logMessage(`${n.name} pilfers something extra.`, 'log-loot');
    },

    // Once per player turn for a standing companion: Glimmer and Purify.
    tickCompanionKit(c) {
        const pid = COMPANION_DB[c.cid].passive.id;
        const p = this.player;
        if (pid === 'glimmer') {
            const every = this.passiveAmount(c);
            c.glimmerT = (c.glimmerT || 0) + 1;
            if (c.glimmerT >= every) {
                c.glimmerT = 0;
                if (p.mp < p.maxMp) { p.mp = Math.min(p.maxMp, p.mp + 1); this.spawnDamageNumber(p.x, p.y, '+1 MP', '#60a5fa'); }
            }
        } else if (pid === 'purify') {
            // The count waits at "ready" until there is a debuff to lift
            c.purifyT = Math.min(this.passiveAmount(c), (c.purifyT || 0) + 1);
            if (c.purifyT >= this.passiveAmount(c)) {
                const st = (p.statuses || []).find(s => PURIFY_TYPES.includes(s.type));
                if (st) {
                    p.statuses.splice(p.statuses.indexOf(st), 1);
                    c.purifyT = 0;
                    this.spawnDamageNumber(p.x, p.y, 'Purified', '#fde68a');
                    this.logMessage(`${c.name} cleanses your ${st.type}.`, 'log-system');
                }
            }
        }
    },

    // Does this companion's ultimate fire by itself once its gauge is full?
    // Default rule: an aware foe in view within 4 tiles. Kits override per companion.
    companionAutoUlt(c) {
        const p = this.player;
        switch (c.cid) {
            case 'golem':
                return p.hp < p.maxHp * 0.5 && this.enemies.some(e => !e.dying && e.hp > 0 && e.aware && cheb(e, p) <= 2);
            case 'wisp': {
                let total = 0, seen = 0;
                for (let y = 0; y < this.mapHeight; y++) for (let x = 0; x < this.mapWidth; x++) {
                    const t = this.map[y][x];
                    if (t === 0 || t === 9 || t === 10) continue;
                    total++; if (this.fog[y][x] > 0) seen++;
                }
                return (total > 0 && seen / total < 0.6) || p.mp < p.maxMp * 0.3;
            }
            case 'moth':
                return p.hp < p.maxHp * 0.5;
            case 'nyx':
                return this.ultimateTargets(c).length >= 2;
            default:
                return this.ultimateTargets(c, 4).length > 0;
        }
    },

    // ---------------------------------------------------------------- Bulwark Golem

    // A standing golem with Stoneskin charges eats the hit. Returns true when it blocked.
    stoneskinBlock() {
        const g = this.companions().find(c => !c.down && c.stoneskin > 0);
        if (!g) return false;
        g.stoneskin--;
        return true;
    },

    companionIntercept(c) {
        if (!this.foesAdjacentTo(this.player).some(e => e.aware)) return false;
        const foes = this.enemies.filter(e => !e.dying && e.hp > 0 && e.aware && cheb(c, e) <= 3);
        if (foes.length === 0) return false;
        const mods = this.companionSkillMods(c);
        // statuses tick before the enemy acts: N+1 gives N enemy actions
        const turns = 2 + 1 + mods.extra;
        this.logMessage(`${c.name} bellows a challenge!`, 'log-combat-player');
        for (const e of foes) {
            this.applyStatus(e, 'taunted', turns, { by: c.cid });
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.2, 360);
        return true;
    },

    ultTitanWall(c, mods) {
        const turns = 3 + mods.extra;
        this.player.titanWall = Math.max(this.player.titanWall || 0, turns);
        c.reflect = 50;
        this.logMessage(`${c.name} raises a Titan Wall around you!`, 'log-combat-player');
        if (this.fxShieldRipple) this.fxShieldRipple(this.player.x, this.player.y);
    },

    // The wall is down: reflection ends; at Tier V it breaks in a shockwave.
    endTitanWall() {
        for (const c of this.companions()) {
            if (!(c.reflect > 0)) continue;
            c.reflect = 0;
            if (c.down || this.companionTier(c) < 5) continue;
            this.logMessage(`${c.name}'s wall breaks in a shockwave!`, 'log-combat-player');
            if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.6, 420);
            if (!this.calmMotion()) this.triggerCameraShake(8, 200);
            for (const e of this.enemies) {
                if (e.dying || e.hp <= 0 || cheb(c, e) > 2) continue;
                this.applyStatus(e, 'stun', 2); // 1 enemy action (statuses tick before the enemy acts)
            }
        }
    },

    // ---------------------------------------------------------------- Lantern Wisp

    // Tiles within r of a point that are still fog 0 and not solid rock (a real unexplored area).
    unexploredNear(o, r) {
        let n = 0;
        for (let y = Math.max(0, o.y - r); y <= Math.min(this.mapHeight - 1, o.y + r); y++) {
            for (let x = Math.max(0, o.x - r); x <= Math.min(this.mapWidth - 1, o.x + r); x++) {
                const t = this.map[y][x];
                if (this.fog[y][x] === 0 && t !== 0 && t !== 9 && t !== 10) n++;
            }
        }
        return n;
    },

    companionFlare(c) {
        const R = 6;
        const hidden = (this.secretWalls || []).filter(w => !w.revealed && cheb(c, w) <= R);
        if (this.unexploredNear(c, R) === 0 && hidden.length === 0) return false;
        for (let y = Math.max(0, c.y - R); y <= Math.min(this.mapHeight - 1, c.y + R); y++) {
            for (let x = Math.max(0, c.x - R); x <= Math.min(this.mapWidth - 1, c.x + R); x++) {
                if (this.fog[y][x] === 0) this.fog[y][x] = 1;
            }
        }
        for (const w of hidden) w.revealed = true;
        this.logMessage(`${c.name} throws up a flare.`, 'log-combat-player');
        if (hidden.length > 0) this.logMessage("The wisp's flare shows a hidden passage.", 'log-loot');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 2, 500);
        return true;
    },

    ultSoulbloom(c, mods) {
        const tier5 = this.companionTier(c) >= 5;
        for (let y = 0; y < this.mapHeight; y++) for (let x = 0; x < this.mapWidth; x++) if (this.fog[y][x] === 0) this.fog[y][x] = 1;
        const p = this.player;
        const gain = Math.min(p.maxMp - p.mp, Math.ceil(p.maxMp * 0.5));
        if (gain > 0) { p.mp += gain; this.spawnDamageNumber(p.x, p.y, `+${gain} MP`, '#60a5fa'); }
        this.logMessage(`${c.name} blooms and the whole floor lights up.`, 'log-combat-player');
        if (tier5) {
            for (const e of this.ultimateTargets(c)) this.applyStatus(e, 'stun', 2); // 1 enemy action
        }
    },

    // ---------------------------------------------------------------- Seraph Moth

    companionMendingDust(c) {
        const p = this.player;
        if (p.hp <= 0 || p.hp >= p.maxHp * 0.6) return false;
        const mods = this.companionSkillMods(c);
        const heal = Math.min(p.maxHp - p.hp, Math.ceil(p.maxHp * (20 + mods.dmgPct) / 100));
        if (heal <= 0) return false;
        p.hp += heal;
        this.spawnDamageNumber(p.x, p.y, `+${heal}`, '#34d399');
        this.logMessage(`${c.name} sprinkles mending dust over you.`, 'log-combat-player');
        return true;
    },

    ultSanctuary(c, mods) {
        const p = this.player;
        this.addSanctuary(p.x, p.y, 5 + mods.extra, { floorOne: this.companionTier(c) >= 5, source: c.cid });
        this.logMessage(`${c.name} raises a Sanctuary!`, 'log-combat-player');
    }
};

// ---------------------------------------------------------------- Nyx and Corvus (batch B)
Object.assign(companionKitMethods, {
    companionShadowSwap(c) {
        const p = this.player;
        if (p.hp >= p.maxHp * 0.4 || cheb(c, p) > 4 || !this.hasClearLine(c.x, c.y, p.x, p.y)) return false;
        const foes = this.foesAdjacentTo(p).filter(e => e.aware);
        if (foes.length < 2) return false;
        const mods = this.companionSkillMods(c);
        const [px, py] = [p.x, p.y];
        this.spawnFootstepDust(c.x, c.y);
        p.x = c.x; p.y = c.y; p.visualX = p.x; p.visualY = p.y;
        c.x = px; c.y = py; c.visualX = px; c.visualY = py;
        this.logMessage(`${c.name} swaps places with you in a swirl of shadow!`, 'log-combat-player');
        // taunt 1 enemy action (statuses tick before the enemy acts: pass 2)
        for (const e of foes) {
            this.applyStatus(e, 'taunted', 2 + mods.extra, { by: c.cid });
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.2, 360);
        this.updateFOV();
        return true;
    },

    ultNineShadows(c, mods) {
        const tier5 = this.companionTier(c) >= 5;
        this.logMessage(`${c.name} splits into nine shadows!`, 'log-combat-player');
        let from = c, kills = 0;
        for (let i = 0; i < 9 + mods.extra; i++) { // each point of gear extra adds a strike
            const e = this.ultimateTargets(c)
                .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))[0];
            if (!e) break;
            if (this.fxBeam) this.fxBeam(from.x, from.y, e.x, e.y, c.color, 240);
            this.companionAttack(c, e, 0.8 * mods.mult, { forceCrit: true });
            if (e.hp > 0) for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
            else kills++;
            from = e;
        }
        // the strikes do not charge the gauge: it stays at the 0 the ultimate set, plus Tier V refunds
        c.gauge = tier5 ? Math.min(GAUGE_MAX, kills * 10) : 0;
    },

    companionPeck(c) {
        const e = this.companionSkillTargets(c, 3)[0];
        if (!e) return false;
        const mods = this.companionSkillMods(c);
        this.logMessage(`${c.name} pecks at ${e.name}'s eyes!`, 'log-combat-player');
        this.companionAttack(c, e, mods.mult);
        if (e.hp > 0) {
            this.applyStatus(e, 'blind', 2 + 1 + mods.extra, { source: c.name }); // 2 missed blows
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        return true;
    },

    ultMurderOfCrows(c, mods) {
        const tier5 = this.companionTier(c) >= 5;
        this.logMessage(`${c.name} calls a murder of crows!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 2, 500);
        for (const e of this.ultimateTargets(c)) {
            // blind 3 turns (+1: statuses tick before the enemy acts), bleed for the stated 4
            this.applyStatus(e, 'blind', 3 + 1 + mods.extra, tier5 ? { source: c.name, blindFrenzy: true } : { source: c.name });
            this.applyStatus(e, 'bleed', 4, { source: c.name });
            // gear damage bonuses peck on top (nothing extra at base strength)
            if (mods.mult > 1) this.companionAttack(c, e, mods.mult - 1);
            if (e.hp > 0) for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        c.gauge = 0; // bonus pecks must not recharge the gauge
    }
});
