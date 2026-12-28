// The new biomes' enemies (spec: 2026-12-28-stage4b-biome-enemies-design.md). One module each:
// { id, biome, weight, base, every? turns between special moves,
//   turn?(g, e, target, dist) => boolean (true when it used the turn), land?(g, e, hit, tiles) when its marks strike,
//   onShot?(g, e, victim), onDeath?(g, e), onTick?(g, e) each turn, power?(g, e) => attack multiplier }
// A foe marks tiles with foeMark; the marks carry its id, so they strike on time and vanish with it.
// Live state is plain JSON on the enemy (fs), so it is saved with the run.
import { computeHit } from '../progression.js';
import { canEscape, cheb, key, solidAt } from './shared.js';
import { steered } from '../guardians/shared.js';
import { frost } from './frost.js';
import { forge } from './forge.js';
import { fungal } from './fungal.js';
import { hallowed } from './hallowed.js';
import { prism } from './prism.js';
import { storm } from './storm.js';
import { flesh } from './flesh.js';
import { CHAMPIONS } from './champions.js';

export const FOES = [...frost, ...fungal, ...hallowed, ...prism, ...storm, ...flesh, ...forge];
const BY_ID = new Map([...FOES, ...CHAMPIONS].map(m => [m.id, m]));
const DRIVE = 1.2; // a Bellows Smith's push
const REFLECT = 0.3, REFLECT_CAP = 0.15; // share of the blow, and of the hero's max HP

// The Watcher keeps the key of the foe it was made from, but none of its tricks.
export const foeOf = enemy => (enemy && !enemy.watcher && BY_ID.get(enemy.codexKey)) || null;
export const foesFor = biome => FOES.filter(m => m.biome === biome);

export const championFor = biome => CHAMPIONS.find(m => m.biome === biome) || null;
export const championOf = enemy => (enemy && enemy.isChampion && CHAMPIONS.find(m => m.id === enemy.codexKey)) || null;

// The enemy for a roll of 0..1, or null when the roll is left to the biome's older roster.
export function pickFoe(biome, roll) {
    let at = 0;
    return foesFor(biome).find(m => roll < (at += m.weight / 100)) || null;
}

export const foeMethods = {
    foeRegistry() { return FOES; },
    championRegistry() { return CHAMPIONS; },

    foeState(e) {
        if (!e.fs) e.fs = {};
        if (!e.fs.id) e.fs.id = 1 + Math.max(0, ...this.enemies.map(o => (o.fs && o.fs.id) || 0), ...this.telegraphs.map(t => t.owner || 0));
        return e.fs;
    },

    foeTick(e, stunned) {
        const m = foeOf(e);
        if (!m || stunned) return;
        const fs = this.foeState(e);
        if (fs.cd > 0) fs.cd--;
        if (m.onTick) m.onTick(this, e);
    },

    // True when the enemy's trick used its turn; false lets it walk, shoot or strike as usual.
    foeTurn(e, target, inView) {
        const m = foeOf(e);
        if (!m) return false;
        const fs = this.foeState(e);
        if (fs.move || fs.landed === this.player.turnNo) return true; // winding up, or it has just struck
        return !!(m.turn && inView && m.turn(this, e, target, cheb(e, target)));
    },

    // Mark tiles for next turn (or `turns` ahead). Refused when anyone the player steers could not step clear.
    foeMark(e, tiles, { dmg = 0, turns = 1, kind = 'charge', burn = 0, dx = 1, dy = 0 } = {}) {
        const open = tiles.filter(t => !solidAt(this, t.x, t.y));
        if (!open.length || this.hasStatus(this.player, 'root')) return false;
        const marks = open.map(t => ({ x: t.x, y: t.y, turnsLeft: turns }));
        for (const t of this.telegraphs) {
            const r = t.kind || t.thin ? 0 : 1;
            for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) marks.push({ x: t.x + x, y: t.y + y, turnsLeft: t.turnsLeft });
        }
        if (!steered(this).every(a => canEscape(this, a, marks))) return false;
        const fs = this.foeState(e);
        for (const t of open) this.warn(t.x, t.y, { dmg, turns, source: e.name, kind, burn, dx, dy, owner: fs.id });
        fs.move = { from: key(e.x, e.y) };
        return true;
    },

    // Before the blows land: a stunned or displaced enemy loses its attack.
    settleFoeMoves() {
        for (const e of this.enemies) {
            if (e.dying || !e.fs || !e.fs.move) continue;
            if (!this.hasStatus(e, 'stun') && e.fs.move.from === key(e.x, e.y)) continue;
            this.dropFoeMarks(e);
            this.endFoeMove(e);
            this.logMessage(`${e.name}'s attack is broken!`, 'log-combat-player');
        }
    },

    endFoeMove(e) {
        const m = foeOf(e);
        e.fs.move = null;
        if (championOf(e)) e.fs.glint = false; // the Twin shines only while it gathers
        e.fs.cd = (m && m.every) || 0;
    },

    dropFoeMarks(e) { if (e.fs && e.fs.id) this.telegraphs = this.telegraphs.filter(t => t.owner !== e.fs.id); },

    // Due marks, already off the list: each owner strikes everyone on them once, then finishes its move.
    strikeFoeMarks(due) {
        for (const id of new Set(due.map(t => t.owner))) {
            const e = this.enemies.find(o => o.fs && o.fs.id === id && !o.dying && o.hp > 0);
            if (!e) continue;
            const tiles = due.filter(t => t.owner === id), hit = new Set(), alive = () => !e.dying && e.hp > 0;
            for (const t of tiles) if (alive()) this.strikeWarning(t, hit);
            if (!alive()) continue;
            this.endFoeMove(e);
            e.fs.landed = this.player.turnNo; // the blow was its turn
            const m = foeOf(e);
            if (m && m.land) m.land(this, e, hit, tiles);
        }
    },

    foeShot(e, victim) { const m = foeOf(e); if (m && m.onShot) m.onShot(this, e, victim); },

    foeFell(e) {
        this.dropFoeMarks(e);
        const m = foeOf(e);
        if (m && m.onDeath && !e.noDrop) m.onDeath(this, e);
    },

    // Attack multiplier: its own trick, and any Bellows Smith beside it (never more than one).
    foePower(e) {
        const m = foeOf(e);
        return (m && m.power ? m.power(this, e) : 1) * (this.foeDriven(e) ? DRIVE : 1);
    },

    foeDriven(e) {
        return !e.isBoss && !e.boundToBoss && this.enemies.some(o => o !== e && !o.dying && o.hp > 0 && foeOf(o) && foeOf(o).aura
            && cheb(o, e) <= foeOf(o).aura.reach);
    },

    // Who is shining now: a bolt in flight is judged by the moment it was cast.
    shiningFoes() { return new Set(this.enemies.filter(e => e.fs && e.fs.glint)); },

    foeWouldReflect(e, { by = this.player, world = false, shone = null } = {}) {
        return !world && !!by && (shone ? shone.has(e) : !!(e.fs && e.fs.glint)) && cheb(by, e) > 1;
    },

    // A glinting Mirror Wraith: a blow from 2+ tiles away does nothing, and the hero's own comes back at them.
    foeReflects(e, rawDmg, opts = {}) {
        if (!this.foeWouldReflect(e, opts)) return false;
        const by = opts.by || this.player;
        this.spawnDamageNumber(e.x, e.y, 'REFLECTED', '#a5f3fc');
        const p = this.player;
        if (by !== p || this.worldPhase || e.fs.back === (p.turnNo || 0) + 1) return true;
        e.fs.back = (p.turnNo || 0) + 1;
        this.lastAttacker = e.name;
        const dmg = this.damagePlayer(computeHit(Math.min(rawDmg * REFLECT, p.maxHp * REFLECT_CAP), this.getPlayerDefense()));
        this.triggerHitFlash(p); this.resetGhostDelay(p);
        this.spawnDamageNumber(p.x, p.y, `-${dmg}`, '#a5f3fc');
        this.logMessage(`${e.name} throws your attack back at you for ${dmg}!`, 'log-combat-enemy');
        return true;
    },
};
