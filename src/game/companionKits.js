// Companions Phase 2: shared kit mechanics the seven new companions build on.
// Personalities, the blind / marked / taunted statuses, Titan Wall immunity, the Sanctuary zone
// and risen allies. Combat keeps only one-line hooks into these methods.
import { COMPANION_DB, COMPANION_HUNT_RANGE, GAUGE_MAX } from './companionData.js';
import { SLOT_COOLDOWN } from './companionSkills.js';

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
// Debuffs a Sanctuary cleanses, one per turn, in this order.
const SANCTUARY_CLEANSE = ['burn', 'poison', 'bleed', 'chill', 'stun', 'cursed'];
const PURIFY_TYPES = ['burn', 'poison', 'bleed', 'chill', 'stun', 'cursed'];
export const MARK_DEFAULT_PCT = 10;
// Timer for a risen ally summoned with neither turnsLeft nor floorLong
const RISEN_DEFAULT_TURNS = 10;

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
        if (blind.once) enemy.statuses = enemy.statuses.filter(st => st !== blind); // Dazzle spoils one attack
        // Murder of Crows, Tier V: half the time the blind blow lands on a neighbouring enemy instead
        if (blind.blindFrenzy && Math.random() < 0.5) {
            const mates = this.enemies.filter(e => e !== enemy && !e.dying && e.hp > 0 && cheb(e, enemy) === 1);
            const victim = mates[Math.floor(Math.random() * mates.length)];
            if (victim) {
                const dmg = this.applyDamageToEnemy(victim, this.enemyAttackPower(enemy), { world: true });
                victim.hp -= dmg;
                if (victim.hp <= 0) victim.killedBy = blind.source || enemy.name; // reaped by checkEnemyDeaths after the enemy phase
                victim.aware = true;
                this.triggerHitFlash(victim); this.resetGhostDelay(victim);
                this.spawnAttackSwipe(enemy.x, enemy.y, victim.x, victim.y);
                this.spawnDamageNumber(victim.x, victim.y, `-${dmg}`, '#cbd5e1');
                this.logMessage(`${enemy.name} flails blindly and hits ${victim.name} for ${dmg}!`, 'log-combat-player');
                return true;
            }
        }
        this.spawnDamageNumber(enemy.x, enemy.y, 'MISS', '#cbd5e1');
        this.logMessage(`${enemy.name} ${enemy.ai === 'ranged' ? 'shoots' : 'swings'} blindly and misses.`, 'log-combat-player');
        return true;
    },

    // Dazzle also spoils a shot; the older blinds only make melee blows miss.
    enemyShotDazzled(enemy) {
        return !!(enemy.statuses && enemy.statuses.some(st => st.type === 'blind' && st.once)) && this.enemyBlindMiss(enemy);
    },

    // Marked: +pct % damage taken from every source that goes through applyDamageToEnemy.
    markPct(enemy) {
        const s = enemy && enemy.statuses && enemy.statuses.find(st => st.type === 'marked');
        if (!s) return 0;
        return typeof s.pct === 'number' ? s.pct : MARK_DEFAULT_PCT;
    },

    // Taunted { by: cid }: the taunting companion, if it stands and the enemy can reach it
    // (companionInReach rules). null means the enemy acts normally.
    // `reach` (Lid Lock) also makes a foe farther away come for the taunter.
    tauntTarget(enemy, far = false) {
        const s = enemy.statuses && enemy.statuses.find(st => st.type === 'taunted');
        if (!s || !s.by) return null;
        const c = this.companions().find(m => m.cid === s.by && !m.down);
        if (!c || cheb(c, enemy) > (far ? s.reach || 1 : 1) || !this.hasClearLine(enemy.x, enemy.y, c.x, c.y)) return null;
        return c;
    },

    // ---------------------------------------------------------------- Titan Wall

    isPlayerImmune() { return !!(this.player && this.player.titanWall > 0); },

    // Once per player turn (end-of-turn tick).
    tickTitanWall() {
        const p = this.player;
        for (const c of (this.companions ? this.companions() : [])) {
            if (c._titanWallFresh) { delete c._titanWallFresh; continue; }
            if (c.titanWall > 0) c.titanWall--;
        }
        if (p && p._titanWallFresh) { delete p._titanWallFresh; return; }
        if (p && p.titanWall > 0 && --p.titanWall === 0) this.endTitanWall();
    },

    // ---------------------------------------------------------------- Sanctuary

    addSanctuary(x, y, turns, opts = {}) {
        if (!this.zones) this.zones = [];
        const r = typeof opts.r === 'number' ? opts.r : 3;
        const z = { x, y, r, turns, sanctuary: true, healPct: typeof opts.healPct === 'number' ? opts.healPct : 10, floorOne: !!opts.floorOne };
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
            // Deliberately not healPlayer: like every companion heal (Mending Dust, ult heals) it respects
            // Blood Oath but does not trigger the hero's own on-heal passives such as Retribution.
            const heal = this.canPlayerHeal() ? Math.min(p.maxHp - p.hp, Math.ceil(p.maxHp * z.healPct / 100)) : 0;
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
        else if (Number.isFinite(turnsLeft) && turnsLeft > 0) a.turnsLeft = turnsLeft;
        else {
            // Neither a timer nor floorLong: NaN would never count down, so fall back to a short timer
            console.warn(`addRisenAlly: ${name} has no turnsLeft and is not floorLong; using ${RISEN_DEFAULT_TURNS} turns`);
            a.turnsLeft = RISEN_DEFAULT_TURNS;
        }
        this.allies.push(a);
        return a;
    },

    ownedSummons(cid) { return (this.allies || []).filter(a => a.type === 'summon' && a.owner === cid); },

    // ---------------------------------------------------------------- per-turn kit hooks

    // Floor start for one companion: Stoneskin charges refill, the Wisp's Flare is ready again.
    companionKitFloorStart(c) {
        const def = COMPANION_DB[c.cid];
        if (def.passive.id === 'stoneskin') c.stoneskin = this.passiveAmount(c);
        SLOT_COOLDOWN.forEach((k, slot) => { const sk = this.companionSlotSkill(c, slot); if (sk && sk.id === 'flare') c[k] = 0; });
        delete c.ward; c.silkTurns = 0;
        this.wildFloorStart(c);
        c.fungalTurns = 0; // the Fungal Bloom rise window never carries to a new floor
        // Omen: a warning when the floor holds an elite
        if (def.passive.id === 'omen' && !c.down && this.enemies.some(e => e.elite && !e.dying && e.hp > 0)) {
            this.showLoreToast(`${c.icon} ${c.name} caws: something strong waits on this floor.`);
        }
    },

    // Pilfer (Nyx): a kill may drop an extra loot item. Bosses are excluded (fixed loot): the only
    // caller, checkEnemyDeaths, runs the non-boss kill hooks (this and companionKillKit) behind one isBoss check.
    companionPilfer(enemy) {
        const n = this.companions().find(c => !c.down && COMPANION_DB[c.cid].passive.id === 'pilfer');
        if (!n || Math.random() * 100 >= this.passiveAmount(n)) return;
        this.dropLootAt(enemy.x, enemy.y);
        this.logMessage(`${n.name} pilfers something extra.`, 'log-loot');
    },

    // Once per player turn for a standing companion: Glimmer and Purify.
    tickCompanionKit(c) {
        const pid = COMPANION_DB[c.cid].passive.id;
        const p = this.player;
        this.tickCompanionWards(c);
        this.tickCompanionWilds(c);
        if (c.fungalTurns > 0) c.fungalTurns--;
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
        const p = this.player, wild = this.wildAutoUlt(c);
        if (wild !== undefined) return wild;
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

    companionIntercept(c, { manual = false } = {}) {
        if (!manual && !this.foesAdjacentTo(this.player).some(e => e.aware)) return false;
        const mods = this.companionSkillMods(c);
        const r = 3 + (mods.extraRadius || 0);
        const foes = this.enemies.filter(e => !e.dying && e.hp > 0 && e.aware && cheb(c, e) <= r);
        if (foes.length === 0) return false;
        // statuses tick before the enemy acts: N+1 gives N enemy actions
        const turns = 2 + 1 + (mods.extra || 0);
        this.logMessage(`${c.name} bellows a challenge!`, 'log-combat-player');
        for (const e of foes) {
            this.applyStatus(e, 'taunted', turns, { by: c.cid });
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.2, 360);
        return true;
    },

    ultTitanWall(c, mods) {
        const turns = 3 + (mods.extra || 0);
        this.player.titanWall = Math.max(this.player.titanWall || 0, turns);
        if (this.worldPhase) this.player._titanWallFresh = true;
        if (this.isCompanionLeading && this.isCompanionLeading() && this.getActiveLeader() === c) {
            c.titanWall = Math.max(c.titanWall || 0, turns);
            if (this.worldPhase) c._titanWallFresh = true;
        }
        c.reflect = Math.round(50 * mods.mult);
        this.logMessage(`${c.name} raises a Titan Wall around you!`, 'log-combat-player');
        if (mods.statuses.length) {
            for (const e of this.enemies) {
                if (e.dying || e.hp <= 0 || !e.aware || cheb(c, e) > 2 + (mods.extraRadius || 0)) continue;
                for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
            }
        }
        if (this.fxShieldRipple) this.fxShieldRipple(this.player.x, this.player.y);
    },

    // The wall is down: reflection ends; at Tier V it breaks in a shockwave.
    endTitanWall() {
        for (const c of this.companions()) {
            c.titanWall = 0;
            if (!(c.reflect > 0)) continue;
            c.reflect = 0;
            if (c.down || this.companionTier(c) < 5) continue;
            this.logMessage(`${c.name}'s wall breaks in a shockwave!`, 'log-combat-player');
            if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1.6, 420);
            if (!this.calmMotion()) this.triggerCameraShake(8, 200);
            for (const e of this.enemies) {
                if (e.dying || e.hp <= 0 || cheb(c, e) > 2) continue;
                this.applyStatus(e, 'stun', 1); // stun sets skipTurn before s.turns--, so 1 skips 1 enemy action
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

    companionFlare(c, { manual = false } = {}) {
        const mods = this.companionSkillMods(c);
        const R = 6 + (mods.extraRadius || 0) + (mods.extra || 0);
        const hidden = (this.secretWalls || []).filter(w => !w.revealed && cheb(c, w) <= R);
        if (!manual && this.unexploredNear(c, R) === 0 && hidden.length === 0) return false;
        for (let y = Math.max(0, c.y - R); y <= Math.min(this.mapHeight - 1, c.y + R); y++) {
            for (let x = Math.max(0, c.x - R); x <= Math.min(this.mapWidth - 1, c.x + R); x++) {
                if (this.fog[y][x] === 0) this.fog[y][x] = 1;
            }
        }
        for (const w of hidden) w.revealed = true;
        if (mods.statuses.length) {
            for (const e of this.enemies) {
                if (e.dying || e.hp <= 0 || !e.aware || cheb(c, e) > R) continue;
                for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
            }
        }
        if (mods.dmgPct > 0 && this.player && this.player.mp < this.player.maxMp) {
            const mp = Math.min(this.player.maxMp - this.player.mp, Math.ceil(this.player.maxMp * mods.dmgPct / 100));
            if (mp > 0) { this.player.mp += mp; this.spawnDamageNumber(this.player.x, this.player.y, `+${mp} MP`, '#60a5fa'); }
        }
        this.logMessage(`${c.name} throws up a flare.`, 'log-combat-player');
        if (hidden.length > 0) this.logMessage("The wisp's flare shows a hidden passage.", 'log-loot');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 2, 500);
        return true;
    },

    ultSoulbloom(c, mods) {
        const tier5 = this.companionTier(c) >= 5;
        for (let y = 0; y < this.mapHeight; y++) for (let x = 0; x < this.mapWidth; x++) if (this.fog[y][x] === 0) this.fog[y][x] = 1;
        const p = this.player;
        const pct = 0.5 * mods.mult + (mods.extra || 0) * 0.1;
        const gain = Math.min(p.maxMp - p.mp, Math.ceil(p.maxMp * pct));
        if (gain > 0) { p.mp += gain; this.spawnDamageNumber(p.x, p.y, `+${gain} MP`, '#60a5fa'); }
        this.logMessage(`${c.name} blooms and the whole floor lights up.`, 'log-combat-player');
        const targets = this.ultimateTargets(c);
        for (const e of targets) {
            if (tier5) this.applyStatus(e, 'stun', 1 + (mods.extra || 0)); // stun skips N enemy actions directly
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
    },

    // ---------------------------------------------------------------- Seraph Moth

    companionMendingDust(c, { manual = false } = {}) {
        const p = this.player;
        const mods = this.companionSkillMods(c);
        if (manual) {
            const candidates = [];
            if (p.hp > 0 && p.hp < p.maxHp && this.canPlayerHeal()) candidates.push({ actor: p, ratio: p.hp / p.maxHp, isHero: true });
            for (const m of this.companions()) {
                if (!m.down && m.hp < m.maxHp) candidates.push({ actor: m, ratio: m.hp / (m.maxHp || 1), isHero: false });
            }
            candidates.sort((a, b) => a.ratio - b.ratio || (a.isHero ? -1 : 1));
            const pick = candidates[0];
            if (!pick) return false;
            const target = pick.actor;
            const heal = Math.min(target.maxHp - target.hp, Math.ceil(target.maxHp * (20 + mods.dmgPct) / 100));
            if (heal <= 0) return false;
            target.hp += heal;
            this.spawnDamageNumber(target.x, target.y, `+${heal}`, '#34d399');
            this.logMessage(`${c.name} sprinkles mending dust over ${pick.isHero ? 'you' : target.name}.`, 'log-combat-player');
            return true;
        }
        if (p.hp <= 0 || p.hp >= p.maxHp * 0.6 || !this.canPlayerHeal()) return false;
        const heal = Math.min(p.maxHp - p.hp, Math.ceil(p.maxHp * (20 + mods.dmgPct) / 100));
        if (heal <= 0) return false;
        p.hp += heal;
        this.spawnDamageNumber(p.x, p.y, `+${heal}`, '#34d399');
        this.logMessage(`${c.name} sprinkles mending dust over you.`, 'log-combat-player');
        return true;
    },

    ultSanctuary(c, mods) {
        const leader = this.getActiveLeader ? this.getActiveLeader() : this.player;
        const anchor = (c === leader) ? c : this.player;
        const r = 3 + (mods.extraRadius || 0);
        const healPct = Math.round(10 * mods.mult);
        this.addSanctuary(anchor.x, anchor.y, 5 + (mods.extra || 0), { r, healPct, floorOne: this.companionTier(c) >= 5, source: c.cid });
        if (mods.statuses.length) {
            for (const e of this.enemies) {
                if (e.dying || e.hp <= 0 || !e.aware || cheb(anchor, e) > r) continue;
                for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
            }
        }
        this.logMessage(`${c.name} raises a Sanctuary!`, 'log-combat-player');
    }
};

// ---------------------------------------------------------------- Nyx and Corvus (batch B)
Object.assign(companionKitMethods, {
    companionShadowSwap(c, { manual = false } = {}) {
        const p = this.player;
        const maxDist = manual ? 6 : 4;
        if (cheb(c, p) > maxDist || !this.hasClearLine(c.x, c.y, p.x, p.y)) return false;
        const foes = this.foesAdjacentTo(p).filter(e => e.aware);
        if (!manual && (p.hp >= p.maxHp * 0.4 || foes.length < 2)) return false;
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
        for (let i = 0; i < 9 + (mods.extra || 0); i++) { // each point of gear extra adds a strike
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
            this.applyStatus(e, 'blind', 3 + 1 + (mods.extra || 0), tier5 ? { source: c.name, blindFrenzy: true } : { source: c.name });
            this.applyStatus(e, 'bleed', 4, { source: c.name });
            // gear damage bonuses peck on top (nothing extra at base strength)
            if (mods.mult > 1) this.companionAttack(c, e, mods.mult - 1);
            if (e.hp > 0) for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        c.gauge = 0; // bonus pecks must not recharge the gauge
    }
});

// ---------------------------------------------------------------- Chompers and Sporeling (batch B)
const SPORELING_CAP = 6;
// How far from the player a gold pile may lie for Chompers to fetch it
const GOLD_LEASH = 4;
// Which companion stat a devoured bag item feeds, by item type
const DEVOUR_STAT = { weapon: 'atk', armor: 'def', shield: 'def', accessory: 'hp' };
const DEVOUR_LABEL = { atk: 'ATK', def: 'DEF', hp: 'HP' };

Object.assign(companionKitMethods, {
    // A standing companion with this passive, or null.
    standingWithPassive(pid) {
        return this.companions().find(c => !c.down && COMPANION_DB[c.cid].passive.id === pid) || null;
    },

    // Deep Pockets: extra bag slots once per run, right after the party is spawned. bagBonus is
    // saved with the run, and the saved inventory already holds the slots, so a resume adds nothing.
    applyDeepPockets() {
        if (this.bagBonus > 0) return;
        const ch = this.companions().find(c => COMPANION_DB[c.cid].passive.id === 'deep_pockets');
        if (!ch) { this.bagBonus = 0; return; }
        const n = this.passiveAmount(ch);
        for (let i = 0; i < n; i++) this.inventory.push(null);
        this.bagBonus = n;
        this.updateInventoryUI();
    },

    // Non-boss kill hooks: Chompers' spat coin, Sporeling's fungal rise.
    companionKillKit(enemy) {
        const stag = this.standingWithPassive('gentle_dawn');
        if (stag) this.healHero(this.passiveAmount(stag));
        const ch = this.standingWithPassive('deep_pockets');
        if (ch && cheb(ch, enemy) <= 3) {
            const p = COMPANION_DB[ch.cid].passive;
            const chance = this.companionTier(ch) >= 4 ? p.t4SpitChance : p.spitChance;
            if (Math.random() * 100 < chance) {
                this.dropGoldAt(enemy.x, enemy.y, 5 + this.level);
                this.logMessage(`${ch.name} spits out a coin!`, 'log-loot');
            }
        }
        this.companionFungalRise(enemy);
    },

    // Greedy: with no aware foe in view, Chompers walks to the nearest gold pile within 4 tiles and
    // collects it for the player when he steps onto it. Piles must also lie within 4 tiles of the
    // player, so chasing one pile after another never drags him away from the party. Returns whether he acted.
    companionFetchGold(c) {
        if (this.personalityOf(c) !== 'greedy' || this.ultimateTargets(c).length > 0) return false;
        const pile = (this.itemsOnGround || [])
            .filter(i => i.isGold && cheb(c, i) <= 4 && cheb(this.player, i) <= GOLD_LEASH)
            .sort((a, b) => cheb(c, a) - cheb(c, b) || Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
        if (!pile) return false;
        let moved = false;
        if (cheb(c, pile) === 1) {
            const diagonalPinched = pile.x !== c.x && pile.y !== c.y && this.isDiagonalCornerSolid(pile.x, c.y) && this.isDiagonalCornerSolid(c.x, pile.y);
            if (this.isFreeSpawnTile(pile.x, pile.y) && !diagonalPinched) { c.x = pile.x; c.y = pile.y; moved = true; }
        } else {
            moved = this.companionStep(c, pile);
        }
        if (!moved) return false;
        for (let i = this.itemsOnGround.length - 1; i >= 0; i--) {
            const it = this.itemsOnGround[i];
            if (it.isGold && it.x === c.x && it.y === c.y) this.pickupItem(i);
        }
        return true;
    },

    // Devour: out of a fight (or manually when piloted), once per floor, eats the lowest-value Common bag item
    // that is not equipped and not arsenal gear, and keeps 25% of its bonus (rounded up, at least +1).
    companionDevour(c, { manual = false } = {}) {
        if (c.devouredFloor === this.level || (!manual && this.ultimateTargets(c).length > 0)) return false;
        const equippedIds = new Set(Object.values(this.equipped || {}).filter(Boolean).map(it => it.id));
        const equippedRefs = new Set(Object.values(this.equipped || {}).filter(Boolean));
        let idx = -1;
        this.inventory.forEach((it, i) => {
            if (!it || it.rarity !== 'common' || it.arsenalId || equippedRefs.has(it) || equippedIds.has(it.id)) return;
            if (idx === -1 || (it.statBonus || 0) < (this.inventory[idx].statBonus || 0)) idx = i;
        });
        if (idx === -1) return false;
        const item = this.inventory[idx];
        const mods = this.companionSkillMods(c);
        const stat = DEVOUR_STAT[item.type] || 'hp';
        const gain = Math.max(1, Math.ceil((item.statBonus || 0) * 0.25 * mods.mult));
        this.inventory[idx] = null;
        c.devoured = { atk: 0, def: 0, hp: 0, ...(c.devoured || {}) };
        c.devoured[stat] += gain;
        c.devouredFloor = this.level;
        this.refreshCompanionStats(c);
        this.logMessage(`${c.name} devours ${item.name} (+${gain} ${DEVOUR_LABEL[stat]}).`, 'log-loot');
        this.spawnDamageNumber(c.x, c.y, `+${gain} ${DEVOUR_LABEL[stat]}`, c.color);
        this.updateInventoryUI();
        return true;
    },

    // Jackpot: swallow the strongest aware foe in view within 4 (an elite first, then a boss, then the
    // toughest normal foe; spec: "swallow an elite (or boss HP chunk)"). A non-boss dies outright and its
    // loot is spat out; a boss loses 20% max HP.
    ultJackpot(c, mods) {
        const extra = mods.extra || 0;
        const rank = (e) => (e.elite && !e.isBoss ? 2 : e.isBoss ? 1 : 0);
        const e = this.ultimateTargets(c, 4 + extra)
            .sort((a, b) => rank(b) - rank(a) || b.maxHp - a.maxHp || b.hp - a.hp)[0];
        if (!e) { this.logMessage(`${c.name} snaps at nothing.`, 'log-system'); return; }
        if (this.fxBeam) this.fxBeam(c.x, c.y, e.x, e.y, c.color, 360);
        c.lastTarget = e;
        if (e.isBoss) {
            const dmg = Math.max(1, Math.round(e.maxHp * 0.2 * mods.mult));
            e.hp -= dmg; e.aware = true;
            this.triggerHitFlash(e); this.resetGhostDelay(e);
            this.spawnDamageNumber(e.x, e.y, `-${dmg}`, c.color);
            this.logMessage(`${c.name} takes a huge bite out of ${e.name} (${dmg})!`, 'log-combat-player');
            if (e.hp > 0) for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
            else e.killedBy = c.name;
            return;
        }
        e.hp = 0; e.killedBy = c.name;
        this.spawnDamageNumber(e.x, e.y, 'JACKPOT!', '#facc15');
        this.logMessage(`${c.name} swallows ${e.name} whole and spits out the loot!`, 'log-combat-player');
        // Tier V: 10% legendary roll; gear extra adds +5% per rank
        const legChance = (this.companionTier(c) >= 5 ? 0.1 : 0) + extra * 0.05;
        const rarity = legChance > 0 && Math.random() < legChance ? 'legendary' : null;
        this.dropLootAt(e.x, e.y, rarity);
    },

    // Rot Cloud: a falling Sporeling poisons the foes around it. Its rise window closes.
    companionKnockedDownKit(c) {
        if (COMPANION_DB[c.cid].passive.id !== 'rot_cloud') return;
        c.fungalTurns = 0;
        const r = this.passiveAmount(c);
        let n = 0;
        for (const e of this.enemies) {
            if (e.dying || e.hp <= 0 || cheb(c, e) > r) continue;
            this.applyStatus(e, 'poison', 3, { source: c.name });
            n++;
        }
        if (n > 0) this.logMessage(`${c.name} bursts in a rot cloud, poisoning ${n} foe${n > 1 ? 's' : ''}.`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, '#84cc16', 1 + r * 0.4, 400);
    },

    // Room left under the Sporeling summon cap.
    sporelingRoom() { return Math.max(0, SPORELING_CAP - this.ownedSummons('sporeling').length); },

    companionBloom(c, { manual = false } = {}) {
        if (!manual && !this.enemies.some(e => !e.dying && e.hp > 0 && e.aware && cheb(c, e) <= 2)) return false;
        const want = Math.min(3, this.sporelingRoom());
        if (want === 0) return false;
        const mods = this.companionSkillMods(c);
        let made = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
            if (made >= want) break;
            if (this.addRisenAlly({ x: c.x + dx, y: c.y + dy, name: 'Sporeling Mini', icon: '🍄', color: c.color, atk: Math.round(c.atk * 0.4 * mods.mult), turnsLeft: 10 + mods.extra, owner: 'sporeling' })) made++;
        }
        if (made === 0) return false;
        this.logMessage(`${c.name} splits off ${made} mini${made > 1 ? 's' : ''}!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, c.color, 1, 320);
        return true;
    },

    ultFungalBloom(c, mods) {
        this.logMessage(`${c.name} bursts into a Fungal Bloom!`, 'log-combat-player');
        if (this.fxNova) this.fxNova(c.x, c.y, '#84cc16', 2.2, 520);
        for (const e of this.ultimateTargets(c, 5)) {
            this.applyStatus(e, 'poison', 4 + mods.extra, { source: c.name });
            this.applyStatus(e, 'chill', 2 + 1, { source: c.name }); // 2 enemy turns: statuses tick before the enemy acts
            for (const s of mods.statuses) this.applyStatus(e, s.type, s.turns, { source: c.name });
        }
        c.fungalTurns = 6 + mods.extra;
        c.fungalMult = mods.mult;
    },

    // A poisoned foe dying inside the Fungal Bloom window rises as an allied Mushroom.
    companionFungalRise(enemy) {
        const s = this.companions().find(c => !c.down && c.fungalTurns > 0);
        if (!s) return;
        // The final poison tick removes the status before the death check, and its killedBy is the
        // poison's source (Plague Censer, an enchant, ...), so the tick's damage type is checked too.
        const poisoned = this.hasStatus(enemy, 'poison') || enemy.killedByType === 'poison' || enemy.killedBy === 'poison' || enemy.killedBy === s.name;
        if (!poisoned || this.sporelingRoom() === 0) return;
        const floorLong = this.companionTier(s) >= 5;
        const a = this.addRisenAlly({
            x: enemy.x, y: enemy.y, name: 'Mushroom', icon: '🍄', color: '#a3b18a',
            atk: Math.round(s.atk * 0.5 * (s.fungalMult || 1)), owner: 'sporeling',
            ...(floorLong ? { floorLong: true } : { turnsLeft: 10 })
        });
        if (a) this.logMessage(`${enemy.name} rises as a mushroom!`, 'log-combat-player');
    }
});
