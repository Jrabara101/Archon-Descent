// Companions Phase 2: shared kit mechanics the seven new companions build on.
// Personalities, the blind / marked / taunted statuses, Titan Wall immunity, the Sanctuary zone
// and risen allies. Combat keeps only one-line hooks into these methods.
import { COMPANION_DB, COMPANION_HUNT_RANGE } from './companionData.js';

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
// Debuffs a Sanctuary cleanses, one per turn, in this order.
const SANCTUARY_CLEANSE = ['burn', 'poison', 'bleed', 'chill', 'stun', 'cursed'];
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
        if (!this.hasStatus(enemy, 'blind')) return false;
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
        if (p && p.titanWall > 0) p.titanWall--;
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

    ownedSummons(cid) { return (this.allies || []).filter(a => a.type === 'summon' && a.owner === cid); }
};
