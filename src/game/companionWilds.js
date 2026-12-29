// Stage 5B: what the ten biome companions do. Data is in companionRoster.js; the shared rules
// (Energy, slots, targets, `manual`) are those of companionSkills.js and companions.js.
import { COMPANION_DB } from './companionData.js';
import { TILE } from './terrain.js';

const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const alive = e => !!e && !e.dying && !e.under && e.hp > 0;
// Guardians and rooted foes are never moved
const movable = e => alive(e) && !e.isBoss && e.ai !== 'rooted';
const isElite = e => !!(e.isBoss || e.elite || e.isChampion);
const strongest = list => [...list].sort((a, b) => isElite(b) - isElite(a) || b.maxHp - a.maxHp || b.hp - a.hp)[0];
const MACHINE_CAP = 2, MINE_CAP = 2;
const BOONS = { blessTurns: 0, tailwindTurns: 0, refractTurns: 0, bubble: null };
const TIMERS = { frenzyTurns: 0, chargeTurns: 0, stormTurns: 0, thunderTurns: 0, holdTurns: 0 };

export const WILD_SKILL_HANDLERS = {
    bone_throw: 'companionBoneThrow', shield_bash: 'companionShieldBash', second_wind: 'companionSecondWind',
    turret: 'companionTurret', shrapnel_mine: 'companionShrapnelMine', overclock: 'companionOverclock',
    ice_gust: 'companionIceGust', icicle: 'companionIcicle', frost_ring: 'companionFrostRing',
    bubble: 'companionBubble', undertow: 'companionUndertow', shell_up: 'companionShellUp',
    tongue_lash: 'companionTongueLash', bile_spit: 'companionBileSpit', belly_flop: 'companionBellyFlop',
    radiant_charge: 'companionRadiantCharge', blessing: 'companionBlessing', judgement: 'companionJudgement',
    quill_burst: 'companionQuillBurst', curl_up: 'companionCurlUp', refraction: 'companionRefraction',
    chain_bolt: 'companionChainBolt', static_charge: 'companionStaticCharge', tailwind: 'companionTailwind',
    drain: 'companionDrain', blood_pact: 'companionBloodPact', frenzy: 'companionFrenzy',
    banish: 'companionBanish', gravity_well: 'companionGravityWell', echo: 'companionEcho'
};
export const WILD_ULT_HANDLERS = {
    risen_guard: 'ultRisenGuard', siege_engine: 'ultSiegeEngine', whiteout: 'ultWhiteout', great_wave: 'ultGreatWave', swallow_whole: 'ultSwallowWhole',
    daybreak: 'ultDaybreak', shard_storm: 'ultShardStorm', thunderhead: 'ultThunderhead', crimson_feast: 'ultCrimsonFeast', event_horizon: 'ultEventHorizon'
};

export const companionWildMethods = {
    // ---------------------------------------------------------------- shared pieces

    companionPassiveIs(c, id) { return COMPANION_DB[c.cid].passive.id === id; },

    // A blow that belongs to an ultimate or a passive: it never charges the bond gauge.
    quietStrike(c, e, mult, opts) {
        const gauge = c.gauge;
        const dmg = this.companionAttack(c, e, mult, opts);
        c.gauge = gauge;
        return dmg;
    },

    addGearStatuses(c, e, mods) {
        if (alive(e)) for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
    },

    // Puts a foe on a free tile, with whatever that tile does to it.
    relocateFoe(e, spot) {
        this.spawnFootstepDust(e.x, e.y);
        e.x = spot.x; e.y = spot.y;
        this.checkPlayerTrapTrigger(e);
        this.enterTile(e);
    },

    // Drags a foe up to `steps` tiles toward a point; stops beside it or at whatever is in the way.
    dragFoe(e, to, steps, source) {
        for (let i = 0; i < steps && movable(e) && cheb(e, to) > 1; i++) {
            const dx = Math.sign(to.x - e.x), dy = Math.sign(to.y - e.y);
            const ways = [[dx, dy], ...(dx && dy ? [[dx, 0], [0, dy]] : [])];
            if (!ways.some(([x, y]) => this.pushActor(e, x, y, source) !== 'blocked')) return;
        }
    },

    pushFoe(e, from, steps, source) {
        const dx = Math.sign(e.x - from.x), dy = Math.sign(e.y - from.y);
        for (let i = 0; i < steps && movable(e); i++) if (this.pushActor(e, dx, dy, source) === 'blocked') return;
    },

    healHero(pct) {
        const p = this.player;
        if (!p || p.hp <= 0 || !this.canPlayerHeal()) return 0;
        return this.healActorBy(p, Math.ceil(p.maxHp * pct / 100));
    },

    healActorBy(a, amount) {
        const heal = Math.min(a.maxHp - a.hp, amount);
        if (!(heal > 0)) return 0;
        a.hp += heal;
        this.spawnDamageNumber(a.x, a.y, `+${heal}`, '#34d399');
        return heal;
    },

    // ---------------------------------------------------------------- boons on the hero

    // A shield soaks any damage. The bigger one stays. turns null: until it breaks or the floor ends.
    shieldHero(hp, turns = null) {
        const p = this.player, amount = Math.round(hp);
        if (p.bubble && p.bubble.hp > amount) return false;
        p.bubble = { hp: amount, turns: turns === null ? null : turns + (this.worldPhase ? 1 : 0) };
        if (this.fxShieldRipple) this.fxShieldRipple(p.x, p.y);
        return true;
    },

    absorbBubble(dmg) {
        const b = this.player.bubble;
        if (!b) return dmg;
        const soak = Math.min(b.hp, dmg);
        b.hp -= soak;
        if (soak > 0) this.spawnDamageNumber(this.player.x, this.player.y, `(${soak})`, '#5eead4');
        if (b.hp <= 0) this.player.bubble = null;
        return dmg - soak;
    },

    // The AI casts just before this turn's countdown: such a boon gets one turn more.
    heroBoon(key, turns) {
        this.player[key] = turns + (this.worldPhase ? 1 : 0);
        if (this.fxShieldRipple) this.fxShieldRipple(this.player.x, this.player.y);
    },

    tickPartyBoons() {
        const p = this.player;
        if (!p) return;
        for (const k of ['blessTurns', 'tailwindTurns', 'refractTurns']) if (p[k] > 0) p[k]--;
        if (p.bubble && p.bubble.turns !== null && --p.bubble.turns <= 0) p.bubble = null;
    },

    clearPartyBoons() { if (this.player) Object.assign(this.player, BOONS); },

    // Refraction: the next hit is blocked and a shard answers. Returns true when it blocked.
    refractBlock() {
        const p = this.player;
        if (!(p.refractTurns > 0)) return false;
        const c = this.standingWithPassive('glass_spines');
        p.refractTurns = 0;
        const e = c && this.enemies.filter(f => alive(f) && f.aware && this.hasClearLine(p.x, p.y, f.x, f.y)).sort((a, b) => cheb(a, p) - cheb(b, p))[0];
        if (e) { if (this.fxBeam) this.fxBeam(p.x, p.y, e.x, e.y, c.color, 240); this.quietStrike(c, e, 1); }
        return true;
    },

    // ---------------------------------------------------------------- hooks from the shared code

    wildFloorStart(c) {
        this.wildReset(c);
        c.rose = false; c.arcN = 0;
        if (this.companionPassiveIs(c, 'tide_shell') && !c.down) this.shieldHero(this.player.maxHp * this.passiveAmount(c) / 100);
    },

    wildReset(c) { this.releaseHeld(c); Object.assign(c, TIMERS); },

    // Rise Again: true when he got straight back up.
    companionRises(c) {
        if (!this.companionPassiveIs(c, 'rise_again') || c.rose) return false;
        c.rose = true;
        Object.assign(c, { down: false, statuses: [], hp: Math.max(1, Math.round(c.maxHp * this.passiveAmount(c) / 100)) });
        this.spawnDamageNumber(c.x, c.y, 'RISES!', c.color);
        this.logMessage(`${c.name} falls apart, and puts himself back together!`, 'log-combat-player');
        return true;
    },

    // Echo's memory: the first foe the hero hurts in a turn, by weapon or spell. Splashes come after it.
    noteHeroBlow(enemy) {
        const turn = this.player ? this.player.turnNo || 0 : 0;
        if (this.worldPhase || (this.struckTurn === turn && this.lastStruck && this.enemies.includes(this.lastStruck))) return;
        this.lastStruck = enemy; this.struckTurn = turn;
    },

    // Rimeguard: how hard a chilled foe still hits.
    chilledFoeMult(enemy) {
        const c = this.hasStatus(enemy, 'chill') && this.companions && this.standingWithPassive('rimeguard');
        return c ? 1 - this.passiveAmount(c) / 100 : 1;
    },

    // The strength behind a guardian's marked blows: a chilled one marks softer ones.
    markPower(boss) { return boss.atk * this.chilledFoeMult(boss); },

    // Phase: an attack passes through. The steered companion stays where the player put it.
    companionPhases(c, attacker) {
        if (!attacker || !this.companionPassiveIs(c, 'phase') || Math.random() * 100 >= this.passiveAmount(c)) return false;
        this.spawnDamageNumber(c.x, c.y, 'PHASE', c.color);
        if (this.activeLeaderId !== c.cid) {
            const spot = this.freeTileBeside(this.player.x, this.player.y);
            if (spot) { c.x = c.visualX = spot.x; c.y = c.visualY = spot.y; }
        }
        return true;
    },

    companionSpines(c) {
        return this.companionPassiveIs(c, 'glass_spines') ? this.passiveAmount(c) * (c.ward && c.ward.spikes ? 2 : 1) : 0;
    },

    companionDamageMult(c) { return c.frenzyTurns > 0 ? 1.4 : 1; },

    // After any blow of a companion that hurt: Shared Blood and Slow Venom.
    companionAfterHit(c, enemy, dmg, opts) {
        if (this.companionPassiveIs(c, 'shared_blood')) {
            const own = Math.round(dmg * this.passiveAmount(c) / 100 * (opts.drink || 1));
            this.healActorBy(c, own);
            if (this.player.hp > 0 && this.canPlayerHeal()) this.healActorBy(this.player, Math.round(own / 2));
        }
        if (this.companionPassiveIs(c, 'slow_venom') && enemy.hp > 0 && Math.random() < 0.25) this.toadPoison(c, enemy, 2);
    },

    // Arc Feathers: counts basic attacks that hurt, and jumps to a second foe.
    companionArc(c, enemy, dmg) {
        if (!(dmg > 0) || !this.companionPassiveIs(c, 'arc_feathers')) return;
        c.arcN = (c.arcN || 0) + 1;
        const charged = c.chargeTurns > 0;
        if (!charged && c.arcN < this.passiveAmount(c)) return;
        const next = this.arcTarget(enemy, [enemy]);
        if (!next) return;
        c.arcN = 0;
        if (this.fxBeam) this.fxBeam(enemy.x, enemy.y, next.x, next.y, c.color, 200);
        this.quietStrike(c, next, 0.6 * (charged ? 1.3 : 1));
    },

    arcTarget(from, skip) {
        return this.enemies.filter(e => alive(e) && e.aware && !skip.includes(e) && cheb(e, from) <= 3 && this.hasClearLine(from.x, from.y, e.x, e.y))
            .sort((a, b) => cheb(a, from) - cheb(b, from))[0] || null;
    },

    // Once a turn for a standing companion.
    tickCompanionWilds(c) {
        if (c.stormTurns > 0) { c.stormTurns--; this.shardVolley(c); }
        if (c.thunderTurns > 0) { c.thunderTurns--; this.thunderStrike(c); }
        if (c.holdTurns > 0) this.biteHeld(c);
        for (const k of ['frenzyTurns', 'chargeTurns']) if (c[k] > 0) c[k]--;
    },

    // Does its ultimate fire by itself? undefined: the default rule.
    wildAutoUlt(c) {
        const p = this.player;
        if (c.cid === 'turtle') { const n = this.ultimateTargets(c, 5).length; return n >= 2 || (n > 0 && p.hp < p.maxHp * 0.6); }
        if (c.cid === 'toad') return this.companionSkillTargets(c, 4).length > 0;
        if (c.cid === 'cogwick') return this.ultimateTargets(c, 4).length > 0 && ADJ.some(([dx, dy]) => this.isFreeSpawnTile(c.x + dx, c.y + dy) && this.hasClearLine(c.x, c.y, c.x + dx, c.y + dy));
        if (c.cid === 'voidling') return this.ultimateTargets(c, 6).length >= 2 || this.ultimateTargets(c, 4).some(e => e.isBoss);
        return undefined;
    },

    // ---------------------------------------------------------------- Rattles

    companionBoneThrow(c, { manual = false } = {}) {
        const e = this.companionSkillTargets(c, 4)[0];
        if (!e || (!manual && !this.worthASkill(c, e))) return false;
        const mods = this.companionSkillMods(c);
        this.logMessage(`${c.name} throws a bone at ${e.name}!`, 'log-combat-player');
        if (this.fxBeam) this.fxBeam(c.x, c.y, e.x, e.y, c.color, 200);
        this.companionAttack(c, e, 1.1 * mods.mult);
        this.addGearStatuses(c, e, mods);
        return true;
    },

    companionShieldBash(c, { manual = false } = {}) {
        const e = this.companionAdjacentFoes(c).find(f => manual || this.worthASkill(c, f));
        if (!e) return false;
        this.logMessage(`${c.name} bashes ${e.name} with his shield!`, 'log-combat-player');
        this.companionAttack(c, e);
        if (e.hp > 0) this.applyStatus(e, 'stun', 1);
        return true;
    },

    companionSecondWind(c, { manual = false } = {}) {
        if (c.hp >= c.maxHp * (manual ? 1 : 0.6)) return false;
        this.healActorBy(c, Math.ceil(c.maxHp * 0.3));
        this.logMessage(`${c.name} finds a few more ribs.`, 'log-combat-player');
        return true;
    },

    ultRisenGuard(c, mods) {
        const want = this.companionTier(c) >= 5 ? 3 : 2;
        let made = 0;
        for (let i = 0; i < want; i++) {
            const spot = this.freeTileBeside(c.x, c.y);
            if (spot && this.addRisenAlly({ ...spot, name: 'Skeleton Guard', icon: '💀', color: c.color, atk: Math.round(c.atk * 0.6 * mods.mult), turnsLeft: 12 + mods.extra + 1, owner: c.cid })) made++;
        }
        this.logMessage(`${made} skeleton${made === 1 ? '' : 's'} rise${made === 1 ? 's' : ''} to ${c.name}'s call!`, 'log-combat-player');
        for (const e of this.ultimateTargets(c, 4)) this.addGearStatuses(c, e, mods);
    },

    // ---------------------------------------------------------------- Cogwick

    // Machines are summons that stay put and shoot. They cannot be hurt.
    buildMachine(c, { name, icon, mult, range, turns, blast = false, double = false }) {
        const near = this.companionSkillTargets(c, range)[0] || this.ultimateTargets(c, range)[0];
        const spots = ADJ.map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy })).filter(s => this.isFreeSpawnTile(s.x, s.y) && this.hasClearLine(c.x, c.y, s.x, s.y));
        if (near) spots.sort((a, b) => Math.hypot(a.x - near.x, a.y - near.y) - Math.hypot(b.x - near.x, b.y - near.y));
        if (!spots.length) return null;
        const m = this.addRisenAlly({ ...spots[0], name, icon, color: c.color, atk: Math.round(c.atk * mult), turnsLeft: turns + this.passiveAmount(c) + 1, owner: c.cid }); // +1: summons count down before they act
        if (m) m.machine = { range, blast, double };
        return m;
    },

    machinesOf(c) { return this.ownedSummons(c.cid).filter(a => a.machine); },

    machineTurn(a) {
        const { range, blast, double } = a.machine;
        let shots = double ? 2 : 1;
        if (a.overTurns > 0) { a.overTurns--; shots *= 2; }
        for (let i = 0; i < shots; i++) {
            const t = this.enemies.filter(e => alive(e) && e.aware && cheb(a, e) <= range && this.hasClearLine(a.x, a.y, e.x, e.y))
                .sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0];
            if (!t) return;
            if (this.fxBeam) this.fxBeam(a.x, a.y, t.x, t.y, a.color, 200);
            const beside = blast ? this.enemies.filter(e => e !== t && alive(e) && cheb(e, t) <= 1) : [];
            this.machineHit(a, t, a.atk);
            for (const e of beside) this.machineHit(a, e, a.atk / 2);
        }
    },

    machineHit(a, e, raw) {
        const dmg = this.applyDamageToEnemy(e, raw, { by: a });
        e.hp -= dmg; e.aware = true;
        if (e.hp <= 0) e.killedBy = a.name;
        this.triggerHitFlash(e); this.resetGhostDelay(e);
        this.spawnDamageNumber(e.x, e.y, `-${dmg}`, a.color);
    },

    companionTurret(c, { manual = false } = {}) {
        if (this.machinesOf(c).filter(a => !a.machine.blast).length >= MACHINE_CAP || (!manual && this.companionSkillTargets(c, 4).length === 0)) return false;
        const mods = this.companionSkillMods(c);
        if (!this.buildMachine(c, { name: 'Turret', icon: '🗼', mult: 0.5 * mods.mult, range: 4 + mods.extraRadius, turns: 8 + mods.extra })) return false;
        this.logMessage(`${c.name} bolts a turret together.`, 'log-combat-player');
        return true;
    },

    companionOverclock(c, { manual = false } = {}) {
        const machines = this.machinesOf(c).filter(a => !(a.overTurns > 0));
        if (!machines.length || (!manual && this.ultimateTargets(c, 6).length === 0)) return false;
        for (const a of machines) { a.overTurns = 4; this.spawnDamageNumber(a.x, a.y, 'FASTER!', c.color); }
        this.logMessage(`${c.name} overclocks its machines!`, 'log-combat-player');
        return true;
    },

    companionShrapnelMine(c) {
        const laid = this.playerTraps.filter(t => t.mine);
        for (const e of this.companionSkillTargets(c, 5)) {
            if (cheb(c, e) < 2 || e.ai === 'rooted') continue;
            const spot = this.traceLine(e.x, e.y, c.x, c.y).find(s => this.isFreeSpawnTile(s.x, s.y) && !this.playerTraps.some(t => t.x === s.x && t.y === s.y));
            if (!spot) continue;
            if (laid.length >= MINE_CAP) this.playerTraps.splice(this.playerTraps.indexOf(laid[0]), 1); // the oldest makes room
            this.playerTraps.push({ ...spot, dmg: 0, mine: { raw: Math.round(c.atk * 1.3), by: c.name } });
            this.logMessage(`${c.name} rolls a mine into ${e.name}'s path.`, 'log-combat-player');
            return true;
        }
        return false;
    },

    mineBlast(trap) {
        this.logMessage('The mine bursts in a hail of shrapnel!', 'log-combat-player');
        if (this.fxNova) this.fxNova(trap.x, trap.y, '#f59e0b', 1.4, 360);
        for (const e of this.enemies.filter(f => alive(f) && cheb(f, trap) <= 1 && this.hasClearLine(trap.x, trap.y, f.x, f.y))) {
            const dmg = this.applyDamageToEnemy(e, trap.mine.raw, { world: true });
            e.hp -= dmg; e.aware = true;
            if (e.hp <= 0) e.killedBy = trap.mine.by;
            this.triggerHitFlash(e); this.resetGhostDelay(e);
            this.spawnDamageNumber(e.x, e.y, `-${dmg}`, '#f59e0b');
        }
        this.checkEnemyDeaths();
    },

    ultSiegeEngine(c, mods) {
        const m = this.buildMachine(c, { name: 'Siege Engine', icon: '🏰', mult: 1.2 * mods.mult, range: 6 + mods.extraRadius, turns: 8 + mods.extra, blast: true, double: this.companionTier(c) >= 5 });
        this.logMessage(m ? `${c.name} raises a Siege Engine!` : `${c.name} finds no room to build.`, 'log-combat-player');
        if (!m) return false;
        for (const e of this.ultimateTargets(c, 6)) this.addGearStatuses(c, e, mods);
    },

    // ---------------------------------------------------------------- Hoarfrost Owl

    companionIceGust(c, { manual = false } = {}) {
        const mods = this.companionSkillMods(c), foes = this.companionSkillTargets(c, 3 + mods.extraRadius), t = foes[0];
        if (!t) return false;
        const tx = t.x - c.x, ty = t.y - c.y, tl = Math.hypot(tx, ty);
        const hits = foes.filter(e => ((e.x - c.x) * tx + (e.y - c.y) * ty) / (Math.hypot(e.x - c.x, e.y - c.y) * tl) >= 0.7);
        if (!manual && hits.length < 2 && !this.worthASkill(c, t)) return false;
        this.logMessage(`${c.name} beats out a gust of ice!`, 'log-combat-player');
        if (this.fxBeam) this.fxBeam(c.x, c.y, t.x, t.y, c.color, 320);
        for (const e of hits) {
            this.companionAttack(c, e, 0.8 * mods.mult);
            if (e.hp > 0) this.applyStatus(e, 'chill', 3 + 1 + mods.extra, { source: c.name });
            this.addGearStatuses(c, e, mods);
        }
        return true;
    },

    companionIcicle(c, { manual = false } = {}) {
        const foes = this.companionSkillTargets(c, 5).filter(f => manual || this.worthASkill(c, f));
        const e = foes.find(f => this.hasStatus(f, 'chill')) || foes[0];
        if (!e) return false;
        this.logMessage(`An icicle drops on ${e.name}!`, 'log-combat-player');
        this.companionAttack(c, e, this.hasStatus(e, 'chill') ? 1.8 : 1.2);
        return true;
    },

    companionFrostRing(c) {
        const p = this.player, foes = this.foesAdjacentTo(p).filter(e => e.aware);
        if (!foes.length) return false;
        if (this.fxNova) this.fxNova(p.x, p.y, '#7dd3fc', 1.4, 380);
        for (const e of foes) {
            this.applyStatus(e, 'chill', 3 + 1, { source: c.name });
            this.pushFoe(e, p, 1, c.name);
        }
        this.logMessage(`Frost leaps up around you and throws ${foes.length > 1 ? 'your foes' : foes[0].name} back!`, 'log-combat-player');
        return true;
    },

    ultWhiteout(c, mods) {
        const tier5 = this.companionTier(c) >= 5;
        this.logMessage(`${c.name} calls down a Whiteout!`, 'log-combat-player');
        for (const e of this.ultimateTargets(c)) {
            if (tier5 || mods.mult > 1) this.quietStrike(c, e, (tier5 ? 1 : 0) + mods.mult - 1);
            if (!alive(e)) continue;
            this.applyStatus(e, 'stun', e.isBoss ? 1 : 2);
            this.applyStatus(e, 'chill', 4 + 1 + mods.extra, { source: c.name });
            this.addGearStatuses(c, e, mods);
        }
    },

    // ---------------------------------------------------------------- Tidehome Turtle

    companionBubble(c, { manual = false } = {}) {
        if (!manual && !this.foeNearHero(2)) return false;
        const mods = this.companionSkillMods(c), p = this.player, hp = p.maxHp * 0.12 * mods.mult;
        // The AI keeps a shield that lasts until it breaks, while half as much as this one is left of it
        if (!manual && p.bubble && p.bubble.turns === null && p.bubble.hp >= hp / 2) return false;
        if (p.hp <= 0 || !this.shieldHero(hp, 5 + mods.extra)) return false;
        this.logMessage(`${c.name} wraps you in a bubble.`, 'log-combat-player');
        for (const e of mods.statuses.length ? this.foesAdjacentTo(p) : []) this.addGearStatuses(c, e, mods);
        return true;
    },

    companionUndertow(c, { manual = false } = {}) {
        const foes = this.companionSkillTargets(c, 3).filter(e => manual || !this.hasStatus(e, 'chill'));
        if (!this.crowdIsWorthIt(foes, manual)) return false;
        this.logMessage(`${c.name} pulls the water out from under its foes.`, 'log-combat-player');
        for (const e of foes) {
            this.applyStatus(e, 'chill', 2 + 1, { source: c.name });
            this.dragFoe(e, c, 1, c.name);
        }
        return true;
    },

    companionShellUp(c, { manual = false } = {}) {
        if (c.ward || (!manual && this.companionAdjacentFoes(c).length === 0)) return false;
        this.companionWard(c, 3, 60, false, manual);
        this.healActorBy(c, Math.ceil(c.maxHp * 0.15));
        this.logMessage(`${c.name} draws into its shell.`, 'log-combat-player');
        return true;
    },

    ultGreatWave(c, mods) {
        this.logMessage(`${c.name} brings the sea down on its foes!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 2.4, 520);
        for (const e of this.ultimateTargets(c, 5 + mods.extraRadius).sort((a, b) => cheb(c, b) - cheb(c, a))) { // far ones first: they make room
            this.quietStrike(c, e, 1.2 * mods.mult);
            if (!alive(e)) continue;
            this.applyStatus(e, 'chill', 3 + 1 + mods.extra, { source: c.name });
            this.addGearStatuses(c, e, mods);
            this.pushFoe(e, c, 2, c.name);
        }
        if (this.companionTier(c) >= 5) this.shieldHero(this.player.maxHp * 0.2, 5);
    },

    // ---------------------------------------------------------------- Bog Toad

    toadPoison(c, e, turns) { if (alive(e)) this.applyStatus(e, 'poison', turns + this.passiveAmount(c), { source: c.name }); },

    // Brings a foe to a free tile beside the toad. False: it cannot be moved, or there is no room.
    toadPull(c, e) {
        if (!movable(e)) return false;
        if (cheb(c, e) <= 1) return true;
        const spot = ADJ.map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }))
            .filter(s => this.isFreeSpawnTile(s.x, s.y) && this.hasClearLine(c.x, c.y, s.x, s.y))
            .sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
        if (!spot) return false;
        this.relocateFoe(e, spot);
        return true;
    },

    companionTongueLash(c, { manual = false } = {}) {
        const mods = this.companionSkillMods(c);
        const foes = this.companionSkillTargets(c, 4 + mods.extraRadius).filter(e => manual || this.worthASkill(c, e));
        const e = foes.find(f => cheb(c, f) > 1 && movable(f)) || foes[0];
        if (!e) return false;
        this.logMessage(`${c.name} lashes out its tongue at ${e.name}!`, 'log-combat-player');
        if (this.fxBeam) this.fxBeam(c.x, c.y, e.x, e.y, '#f472b6', 240);
        this.toadPull(c, e);
        if (alive(e)) this.companionAttack(c, e, mods.mult);
        this.addGearStatuses(c, e, mods);
        return true;
    },

    companionBileSpit(c, { manual = false } = {}) {
        const foes = this.companionSkillTargets(c, 4);
        const e = foes.find(f => !this.hasStatus(f, 'poison') && (manual || this.worthASkill(c, f))) || (manual ? foes[0] : null);
        if (!e) return false;
        this.logMessage(`${c.name} spits bile at ${e.name}!`, 'log-combat-player');
        if (this.fxBeam) this.fxBeam(c.x, c.y, e.x, e.y, '#84cc16', 240);
        this.companionAttack(c, e, 0.8);
        this.toadPoison(c, e, 4);
        return true;
    },

    companionBellyFlop(c, { manual = false } = {}) {
        const near = this.companionSkillTargets(c, 3);
        if (!this.crowdIsWorthIt(near, manual)) return false;
        if (!near.some(e => this.companionLeapTo(c, e))) return false;
        this.logMessage(`${c.name} comes down with a splat!`, 'log-combat-player');
        if (!this.calmMotion()) this.triggerCameraShake(6, 160);
        for (const e of this.companionAdjacentFoes(c)) this.companionAttack(c, e, 0.9);
        return true;
    },

    ultSwallowWhole(c, mods) {
        const e = strongest(this.companionSkillTargets(c, 4 + mods.extraRadius));
        if (!e) { this.logMessage(`${c.name} snaps at nothing.`, 'log-system'); return false; }
        this.toadPull(c, e);
        if (!alive(e)) return;
        this.releaseHeld(c);
        const turns = e.isBoss ? 1 : 3 + mods.extra;
        e.held = c.cid; e.aware = true;
        c.holdTurns = turns; c.holdMult = mods.mult; c.holdNear = cheb(c, e) <= 1;
        this.applyStatus(e, 'stun', turns);
        this.addGearStatuses(c, e, mods);
        this.logMessage(`${c.name} clamps its jaws around ${e.name}!`, 'log-combat-player');
    },

    // One bite a turn; after the last the foe is spat away.
    biteHeld(c) {
        const e = this.enemies.find(f => f.held === c.cid && alive(f));
        if (!e) { c.holdTurns = 0; return; }
        if (c.holdNear && cheb(c, e) > 1) { // one of them was moved away
            this.releaseHeld(c);
            this.logMessage(`${e.name} slips out of ${c.name}'s jaws.`, 'log-system');
            return;
        }
        this.quietStrike(c, e, c.holdMult || 1);
        if (this.companionTier(c) >= 5) this.healHero(5);
        if (--c.holdTurns > 0 && alive(e)) return;
        c.holdTurns = 0; delete e.held;
        if (!alive(e)) return;
        this.pushFoe(e, c, 2, c.name);
        this.logMessage(`${c.name} spits ${e.name} out.`, 'log-combat-player');
    },

    // The toad fell or the floor changed: whoever it held is free.
    releaseHeld(c) {
        for (const e of this.enemies || []) {
            if (e.held !== c.cid) continue;
            delete e.held;
            e.statuses = (e.statuses || []).filter(s => s.type !== 'stun');
        }
        c.holdTurns = 0;
    },

    // ---------------------------------------------------------------- Dawn Stag

    // Gentle Dawn
    companionDawn() {
        const stag = this.standingWithPassive('gentle_dawn');
        if (stag) this.healHero(this.passiveAmount(stag));
    },

    companionRadiantCharge(c, { manual = false } = {}) {
        const mods = this.companionSkillMods(c), far = 4 + mods.extraRadius;
        const occupied = (x, y) => (this.player.x === x && this.player.y === y) || this.allies.some(a => a.x === x && a.y === y);
        const run = e => {
            const hits = []; let end = null, at = c;
            for (const cell of this.traceLine(c.x, c.y, e.x, e.y, far)) {
                const { x, y } = cell;
                if (!this.hasClearLine(at.x, at.y, x, y)) break; // two walls pinch the step
                at = cell;
                const foe = this.enemies.find(f => !f.dying && f.x === x && f.y === y);
                if (foe && alive(foe)) hits.push(foe);
                else if (this.isFreeSpawnTile(x, y)) end = { x, y };
                else if (!occupied(x, y)) break;
            }
            return { hits, end };
        };
        const best = this.companionSkillTargets(c, far).map(run).sort((a, b) => b.hits.length - a.hits.length)[0];
        if (!best || !best.hits.length || (!manual && best.hits.length < 2 && !this.worthASkill(c, best.hits[0]))) return false;
        this.logMessage(`${c.name} charges in a blaze of light!`, 'log-combat-player');
        const { end } = best;
        if (end) {
            if (this.fxBeam) this.fxBeam(c.x, c.y, end.x, end.y, c.color, 320);
            this.spawnFootstepDust(c.x, c.y);
            c.x = end.x; c.y = end.y;
        }
        for (const e of best.hits) {
            if (!alive(e)) continue;
            this.companionAttack(c, e, 1.2 * mods.mult);
            this.addGearStatuses(c, e, mods);
        }
        return true;
    },

    companionBlessing(c, { manual = false } = {}) {
        if (this.player.blessTurns > 0 || (!manual && this.ultimateTargets(c, 5).length === 0)) return false;
        this.heroBoon('blessTurns', 3);
        this.logMessage(`${c.name} blesses the party: every blow lands harder.`, 'log-combat-player');
        return true;
    },

    companionJudgement(c, { manual = false } = {}) {
        const e = strongest(this.companionSkillTargets(c, 5));
        if (!e || (!manual && !isElite(e) && e.hp <= c.atk * 1.5)) return false;
        this.logMessage(`Light falls on ${e.name}!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(e.x, e.y, c.color, 1.2, 320);
        this.companionAttack(c, e, isElite(e) ? 2 : 1.5);
        return true;
    },

    ultDaybreak(c, mods) {
        this.logMessage(`${c.name} brings the Daybreak!`, 'log-combat-player');
        for (const e of this.ultimateTargets(c)) {
            this.quietStrike(c, e, mods.mult);
            if (alive(e)) this.applyStatus(e, 'burn', 4 + mods.extra, { source: c.name });
            this.addGearStatuses(c, e, mods);
        }
        this.healHero(20);
        for (const m of this.companions()) if (!m.down) this.healActorBy(m, Math.ceil(m.maxHp * 0.2));
        if (this.companionTier(c) >= 5) {
            const m = this.companions().find(a => a.down);
            if (m) {
                m.down = false;
                this.refreshCompanionStats(m);
                m.hp = Math.max(1, Math.ceil(m.maxHp * 0.3));
                this.logMessage(`${m.name} gets up in the morning light.`, 'log-system');
                this.companionBark(m, 'revived');
            }
        }
    },

    // ---------------------------------------------------------------- Quillstone

    companionQuillBurst(c, { manual = false } = {}) {
        const mods = this.companionSkillMods(c), foes = this.companionSkillTargets(c, 2 + mods.extraRadius);
        if (!this.crowdIsWorthIt(foes, manual)) return false;
        this.logMessage(`${c.name} bursts into flying quills!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.6, 360);
        for (const e of foes) {
            if (!alive(e)) continue;
            this.companionAttack(c, e, 0.8 * mods.mult);
            this.addGearStatuses(c, e, mods);
        }
        return true;
    },

    companionCurlUp(c, { manual = false } = {}) {
        if (c.ward || (!manual && this.companionAdjacentFoes(c).length === 0)) return false;
        this.companionWard(c, 3, 50, false, manual);
        c.ward.spikes = true;
        this.logMessage(`${c.name} curls into a ball of glass.`, 'log-combat-player');
        return true;
    },

    companionRefraction(c, { manual = false } = {}) {
        if (this.player.refractTurns > 0 || (!manual && !this.foeNearHero(3))) return false;
        this.heroBoon('refractTurns', 4);
        this.logMessage(`${c.name} bends the light around you: the next hit will miss.`, 'log-combat-player');
        return true;
    },

    shardVolley(c) {
        const tier5 = this.companionTier(c) >= 5;
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 2, 420);
        for (const e of this.companionSkillTargets(c, 4)) {
            if (!alive(e)) continue;
            this.quietStrike(c, e, 0.7 * (c.stormMult || 1));
            if (tier5 && alive(e)) this.applyStatus(e, 'bleed', 3, { source: c.name });
        }
    },

    ultShardStorm(c, mods) {
        this.logMessage(`${c.name} spins up a Shard Storm!`, 'log-combat-player');
        c.stormMult = mods.mult; c.stormTurns = 2 + mods.extra;
        this.shardVolley(c);
        for (const e of this.companionSkillTargets(c, 4)) this.addGearStatuses(c, e, mods);
    },

    // ---------------------------------------------------------------- Stormwing

    companionChainBolt(c, { manual = false } = {}) {
        const mods = this.companionSkillMods(c), first = this.companionSkillTargets(c, 5)[0];
        if (!first || (!manual && !this.worthASkill(c, first) && !this.arcTarget(first, [first]))) return false;
        this.logMessage(`${c.name} looses a chain of lightning!`, 'log-combat-player');
        const hit = [];
        let from = c;
        for (let e = first; e && hit.length < 3 + mods.extra; e = this.arcTarget(from, hit)) {
            if (this.fxBeam) this.fxBeam(from.x, from.y, e.x, e.y, c.color, 240);
            hit.push(e); from = e;
            this.companionAttack(c, e, 0.7 * mods.mult);
            this.addGearStatuses(c, e, mods);
        }
        return true;
    },

    companionStaticCharge(c, { manual = false } = {}) {
        if (c.chargeTurns > 0 || (!manual && this.companionAdjacentFoes(c).length === 0)) return false;
        c.chargeTurns = 4 + 1; // counted down once before the next attack
        this.logMessage(`${c.name} crackles with charge.`, 'log-combat-player');
        return true;
    },

    companionTailwind(c, { manual = false } = {}) {
        if (this.player.tailwindTurns > 0 || (!manual && !this.foeNearHero(3))) return false;
        this.heroBoon('tailwindTurns', 4);
        this.logMessage(`${c.name} beats up a wind at your back.`, 'log-combat-player');
        return true;
    },

    heroTailwindDodge(enemy) {
        if (!(this.player.tailwindTurns > 0) || Math.random() >= 0.25) return false;
        this.spawnDamageNumber(this.player.x, this.player.y, 'DODGE', '#7aa7ff');
        this.logMessage(`The wind carries you clear of ${enemy.name}'s attack!`, 'log-combat-player');
        return true;
    },

    thunderStrike(c) {
        for (let i = this.companionTier(c) >= 5 ? 2 : 1, hit = []; i > 0; i--) {
            const foes = this.ultimateTargets(c).filter(e => !hit.includes(e));
            if (!foes.length) return;
            const e = foes[Math.floor(Math.random() * foes.length)];
            hit.push(e);
            if (this.fxNova) this.fxNova(e.x, e.y, c.color, 1.1, 280);
            this.quietStrike(c, e, 1.2 * (c.stormMult || 1));
        }
    },

    ultThunderhead(c, mods) {
        this.logMessage(`${c.name} gathers a Thunderhead!`, 'log-combat-player');
        c.stormMult = mods.mult; c.thunderTurns = 4 + mods.extra;
        this.thunderStrike(c);
        for (const e of this.ultimateTargets(c)) this.addGearStatuses(c, e, mods);
    },

    // ---------------------------------------------------------------- Sanguine

    companionDrain(c, { manual = false } = {}) {
        const mods = this.companionSkillMods(c), e = this.companionSkillTargets(c, 3 + mods.extraRadius).find(f => manual || this.worthASkill(c, f));
        if (!e) return false;
        this.logMessage(`${c.name} drinks from ${e.name}!`, 'log-combat-player');
        if (this.fxBeam) this.fxBeam(e.x, e.y, c.x, c.y, c.color, 300);
        this.companionAttack(c, e, 1.1 * mods.mult, { drink: 2 });
        this.addGearStatuses(c, e, mods);
        return true;
    },

    companionBloodPact(c, { manual = false } = {}) {
        const p = this.player, cost = Math.ceil(c.maxHp * 0.2);
        if (p.hp <= 0 || !this.canPlayerHeal() || c.hp <= cost || p.hp >= p.maxHp * (manual ? 1 : 0.6) || (!manual && c.hp <= c.maxHp * 0.5)) return false;
        c.hp -= cost;
        this.spawnDamageNumber(c.x, c.y, `-${cost}`, '#fca5a5');
        this.healHero(12);
        this.logMessage(`${c.name} gives you its blood.`, 'log-combat-player');
        return true;
    },

    companionFrenzy(c, { manual = false } = {}) {
        if (c.frenzyTurns > 0 || (!manual && this.companionAdjacentFoes(c).length === 0)) return false;
        c.frenzyTurns = 4 + 1; // counted down once before the next attack
        this.logMessage(`${c.name} goes into a frenzy!`, 'log-combat-player');
        return true;
    },

    ultCrimsonFeast(c, mods) {
        const tier5 = this.companionTier(c) >= 5;
        let total = 0;
        this.logMessage(`${c.name} begins the Crimson Feast!`, 'log-combat-player');
        for (const e of this.ultimateTargets(c)) {
            if (this.fxBeam) this.fxBeam(e.x, e.y, c.x, c.y, c.color, 320);
            total += Math.max(0, this.quietStrike(c, e, mods.mult));
            if (tier5 && alive(e)) this.applyStatus(e, 'bleed', 4, { source: c.name });
            this.addGearStatuses(c, e, mods);
        }
        const p = this.player, share = a => Math.min(Math.round(total / 4), Math.round(a.maxHp * 0.3));
        this.healActorBy(c, share(c));
        if (p.hp > 0 && this.canPlayerHeal()) this.healActorBy(p, share(p));
    },

    // ---------------------------------------------------------------- Null

    // A free tile 6 to 10 steps from the foe that it could have walked to, or null.
    banishSpot(e) {
        const seen = new Set([`${e.x},${e.y}`]), out = [];
        let ring = [[e.x, e.y]];
        for (let step = 1; step <= 10 && ring.length; step++) {
            const next = [];
            for (const [rx, ry] of ring) for (const [dx, dy] of ADJ) {
                const x = rx + dx, y = ry + dy, k = `${x},${y}`;
                if (seen.has(k) || this.blocksLine(x, y) || this.map[y][x] === TILE.CHASM || !this.hasClearLine(rx, ry, x, y)) continue;
                seen.add(k); next.push([x, y]);
                if (step >= 6 && this.isFreeSpawnTile(x, y)) out.push({ x, y });
            }
            ring = next;
        }
        return out.length ? out[Math.floor(Math.random() * out.length)] : null;
    },

    companionBanish(c, { manual = false } = {}) {
        const mods = this.companionSkillMods(c), p = this.player;
        const e = this.companionSkillTargets(c, 4 + mods.extraRadius).filter(f => movable(f) && (manual || this.worthASkill(c, f)))
            .sort((a, b) => (cheb(b, p) <= 1) - (cheb(a, p) <= 1))[0];
        const spot = e && this.banishSpot(e);
        if (!spot) return false;
        this.logMessage(`${c.name} folds ${e.name} out of the way!`, 'log-combat-player');
        this.companionAttack(c, e, 0.6 * mods.mult);
        this.addGearStatuses(c, e, mods);
        if (!alive(e)) return true;
        if (this.fxNova) this.fxNova(e.x, e.y, c.color, 1.1, 300);
        this.relocateFoe(e, spot);
        e.visualX = e.x; e.visualY = e.y;
        return true;
    },

    companionGravityWell(c, { manual = false } = {}) {
        const foes = this.companionSkillTargets(c, 4), core = foes[0];
        if (!core || (!manual && foes.length < 2)) return false;
        this.logMessage(`${c.name} opens a gravity well!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(core.x, core.y, c.color, 1.8, 420);
        for (const e of foes) {
            if (e !== core) this.dragFoe(e, core, 2, c.name);
            if (alive(e)) this.companionAttack(c, e, 0.5);
        }
        return true;
    },

    companionEcho(c, { manual = false } = {}) {
        const near = e => this.enemies.includes(e) && alive(e) && cheb(c, e) <= 6 && this.hasClearLine(c.x, c.y, e.x, e.y);
        const e = [this.lastStruck, this.lastPlayerTarget, c.lastTarget].find(near);
        if (!e || (!manual && !this.worthASkill(c, e))) return false;
        this.logMessage(`Your last blow happens to ${e.name} again!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(e.x, e.y, c.color, 1, 280);
        this.companionAttack(c, e, 1.5);
        return true;
    },

    ultEventHorizon(c, mods) {
        const foes = this.ultimateTargets(c, 6 + mods.extraRadius), core = strongest(foes);
        this.logMessage(`${c.name} tears open an Event Horizon!`, 'log-combat-player');
        if (!core) return;
        if (this.fxNova) this.fxNova(core.x, core.y, c.color, 2.4, 560);
        for (const e of foes.filter(f => f !== core).sort((a, b) => cheb(a, core) - cheb(b, core))) this.dragFoe(e, core, 4, c.name);
        const mult = (1.2 + 0.2 * foes.length) * mods.mult;
        for (const e of foes) {
            if (!alive(e)) continue;
            this.quietStrike(c, e, mult);
            if (this.companionTier(c) >= 5 && alive(e)) this.applyStatus(e, 'stun', 1);
            this.addGearStatuses(c, e, mods);
        }
    }
};
