// The new biomes' guardians (spec: 2026-12-27-stage4a-biome-guardians-design.md). One module each:
// { id, biome, name, icon, color, hint, every: [phase 1, phase 2] turns between signature moves,
//   arena?(g, cx, cy), start(g, boss, target) => boolean, step(g, boss, target) => boolean,
//   beforeStrike?(g, boss) just before a move's warnings land, idle?(g, boss, target) => boolean between moves,
//   alt? the second guardian of an old biome, onBreak?(g, boss) when a stun ends its move,
//   onTurn?(g, boss) every turn, stunned or not, onHalf?(g, boss), onDeath?(g, boss) }
// start opens the signature by setting boss.gs.move; step runs once a turn until it clears gs.move.
// Live state is plain JSON on the enemy (gs), so it is saved with the run.
import { computeHit } from '../progression.js';
import { sfx } from '../audio.js';
import { healRoom, holdsStill } from './shared.js';
import { rime } from './rime.js';
import { mycelia } from './mycelia.js';
import { saint } from './saint.js';
import { prism } from './prism.js';
import { storm } from './storm.js';
import { maw } from './maw.js';
import { bishop } from './bishop.js';
import { anvil } from './anvil.js';
import { leviathan } from './leviathan.js';
import { hollow } from './hollow.js';

export const GUARDIANS = [rime, mycelia, saint, prism, storm, maw, bishop, anvil, leviathan, hollow];
export const FIRST_MOVE = 3;        // turns before the first signature
export const EXPOSED_MULT = 1.25;

export const guardianFor = biome => GUARDIANS.find(m => m.biome === biome && !m.alt) || null;
export const altGuardianFor = biome => GUARDIANS.find(m => m.biome === biome && m.alt) || null;
// Who holds the gate for a roll of 0..1: the alternate half the time where there is one. null: an old guardian.
export const pickGuardian = (biome, roll) => (roll < 0.5 && altGuardianFor(biome)) || guardianFor(biome);
export const guardianOf = enemy => (enemy && GUARDIANS.find(m => m.id === enemy.codexKey)) || null;
export const newGuardianState = () => ({ cd: FIRST_MOVE, healed: 0, n: 0 });

export const guardianMethods = {
    guardianRegistry() { return GUARDIANS; },

    // A module guardian's turn. True when it used the turn; false lets it walk, strike or slam.
    guardianTurn(boss, target) {
        const m = guardianOf(boss);
        if (!m) return false;
        const gs = boss.gs || (boss.gs = newGuardianState());
        if (this._catchUp) return !!gs.move; // extra enemy turns never hurry a move past its warning
        if (gs.move) {
            const used = m.step(this, boss, target);
            if (!gs.move) gs.cd = m.every[boss.phase >= 2 ? 1 : 0];
            return used;
        }
        const idle = () => !!m.idle && m.idle(this, boss, target);
        if (--gs.cd > 0) return idle();
        if (!m.start(this, boss, target)) { gs.cd = 1; return idle(); }
        gs.n++;
        if (!gs.move) gs.cd = m.every[boss.phase >= 2 ? 1 : 0]; // over at once
        if (!gs.hinted) { gs.hinted = true; this.logMessage(m.hint, 'log-system'); }
        return holdsStill(this, boss, target);
    },

    // Bookkeeping at the start of a guardian's turn, stunned or not.
    guardianTick(boss, stunned) {
        const m = guardianOf(boss);
        if (!m) return;
        if (boss.exposed > 0) boss.exposed--;
        if (m.onTurn) m.onTurn(this, boss);
        if (stunned) this.breakGuardianMove(boss);
    },

    // Before the warnings land: a stun lands before the blow it interrupts, and a move can lose its marks.
    settleGuardianMoves() {
        for (const e of this.enemies) {
            const m = e.dying ? null : guardianOf(e);
            if (!m || !e.gs || !e.gs.move) continue;
            if (this.hasStatus(e, 'stun')) this.breakGuardianMove(e);
            else if (m.beforeStrike) m.beforeStrike(this, e);
        }
    },

    // A stun ends the move and takes its warnings with it.
    breakGuardianMove(boss) {
        const m = guardianOf(boss);
        if (!m || !boss.gs || !boss.gs.move) return;
        boss.gs.move = null;
        boss.gs.cd = m.every[boss.phase >= 2 ? 1 : 0];
        this.clearWarnings();
        if (m.onBreak) m.onBreak(this, boss);
        this.logMessage(`${boss.name}'s attack is broken!`, 'log-combat-player');
    },

    guardianFell(boss) {
        const m = guardianOf(boss);
        if (!m) return;
        this.clearWarnings();
        if (m.onDeath) m.onDeath(this, boss);
    },

    exposeGuardian(boss, turns, why) {
        boss.exposed = Math.max(boss.exposed || 0, turns);
        this.spawnDamageNumber(boss.x, boss.y, 'EXPOSED', '#facc15');
        this.logMessage(`${why} ${boss.name} is exposed!`, 'log-combat-player');
    },

    guardianHeal(boss, amount) {
        const got = Math.max(0, Math.min(Math.round(amount), healRoom(boss)));
        if (!got) return 0;
        boss.hp += got;
        boss.gs.healed = (boss.gs.healed || 0) + got;
        this.spawnDamageNumber(boss.x, boss.y, `+${got}`, '#34d399');
        return got;
    },

    // Mark one tile. `kind` picks the drawn mark: charge, light, shard, storm, pull, spore. dmg 0 only marks.
    warn(x, y, { dmg = 0, turns = 1, source = '', kind = 'charge', burn = 0, dx = 1, dy = 0, owner = 0 } = {}) {
        const same = this.telegraphs.find(t => t.kind === kind && t.x === x && t.y === y && t.turnsLeft === turns && (t.owner || 0) === owner);
        if (same) { same.dmg = Math.max(same.dmg, dmg); return; }
        this.telegraphs.push({ x, y, dmg, turnsLeft: turns, source, kind, burn, dx, dy, ...(owner ? { owner } : {}), thin: true, spawnTime: Date.now() });
    },

    clearWarnings() { this.telegraphs = this.telegraphs.filter(t => t.owner || (!t.kind && !t.clean)); }, // an enemy's own marks stay

    // Count the marks down and strike those due. They leave the list first: a blow can kill the guardian
    // (a shattering shield), which clears its warnings, and then the rest of its marks never land.
    tickWarnings() {
        const marks = this.telegraphs.filter(t => t.kind);
        if (!marks.length) return;
        marks.forEach(t => { t.turnsLeft--; });
        this.telegraphs = this.telegraphs.filter(t => !t.kind || t.turnsLeft > 0);
        const struck = new Set(); // one signature hits each of the party once a turn
        for (const t of marks) {
            if (t.turnsLeft > 0 || t.owner) continue;
            if (!this.enemies.some(e => !e.dying && e.hp > 0 && guardianOf(e))) break;
            this.strikeWarning(t, struck);
        }
        this.strikeFoeMarks(marks.filter(t => t.owner && t.turnsLeft <= 0));
    },

    // A guardian's mark comes due. `struck` holds everyone already hit this turn: one signature, one hit.
    strikeWarning(t, struck) {
        if (!(t.dmg > 0)) return;
        const p = this.player;
        if (p.x === t.x && p.y === t.y && p.hp > 0 && !struck.has(p)) {
            struck.add(p);
            this.lastAttacker = t.source || 'a guardian';
            const dmg = this.damagePlayer(computeHit(t.dmg, this.getPlayerDefense()));
            this.triggerHitFlash(p); this.resetGhostDelay(p);
            if (dmg > 0) this.logMessage(`${t.source} strikes you for ${dmg}!`, 'log-combat-enemy');
            sfx.playHurt(); this.triggerCameraShake(8, 200);
            this.spawnDamageNumber(p.x, p.y, `-${dmg}`, '#fb7185');
            if (t.burn && dmg > 0) this.applyStatus(p, 'burn', t.burn, { source: t.source });
        }
        for (const c of this.companions ? this.companions() : []) {
            if (c.down || c.x !== t.x || c.y !== t.y || struck.has(c)) continue;
            struck.add(c);
            const dmg = this.damageCompanion(c, t.dmg, t.source);
            if (dmg > 0) this.logMessage(`${t.source} strikes ${c.name} for ${dmg}!`, 'log-combat-enemy');
            if (t.burn && dmg > 0 && !c.down) this.applyStatus(c, 'burn', t.burn, { source: t.source });
        }
    },
};
