import { SKILL_DB, tierPower, tierCooldownCut } from './skillData.js';
import { SKILL_ACTIONS } from './skillActions.js';

// Cooldown field, max field and HUD icon id per slot
const SLOT_FIELDS = {
    0: ['skillCooldown', 'maxSkillCooldown', 'ability-1'],
    1: ['skillCooldown2', 'maxSkillCooldown2', 'ability-2'],
    2: ['skillCooldown3', 'maxSkillCooldown3', 'ability-3'],
    ult: ['ultimateCooldown', 'maxUltimateCooldown', 'ability-ult'],
};
const SLOTS = [0, 1, 2, 'ult'];
export const SLOT_KEYS = ['ability-1', 'ability-2', 'ability-3', 'ability-ult'];

export const skillMethods = {
    // --- Slot dispatcher (spec 5.6). Slots: 0 = key 1, 1 = key 4, 2 = key 6, 'ult' = key 5. ---
    getSlotSkill(slot) {
        const l = this.loadout;
        if (!l) return null;
        return slot === 'ult' ? (l.ultimate || null) : ((l.actives && l.actives[slot]) || null);
    },

    // Early Awakening (Phase 4 hub rank) lowers Skill 3 and Ultimate by 1 level per rank, max 3
    getSlotUnlockLevel(slot) {
        const awakening = Math.min(3, this.hubRank('awakening'));
        if (slot === 2) return 7 - awakening;
        if (slot === 'ult') return 10 - awakening;
        return 1;
    },

    isSlotLocked(slot) {
        return !this.player || this.player.lvl < this.getSlotUnlockLevel(slot);
    },

    effectiveMpCost(id) {
        const s = SKILL_DB[id];
        const base = s ? (s.mp || 0) : 0;
        if (!base) return 0;
        // Devotion (Paladin passive): cheaper skills
        if (this.hasPassive('devotion')) return Math.ceil(base * (1 - (this.passiveT5('devotion') ? 0.4 : this.passiveValue('devotion', 0.25))));
        return base;
    },

    // Each slot's max cooldown follows the skill in it: data cooldown, −1 at Tier III, −1 for Battle Rhythm (not the Ultimate)
    refreshSkillCooldowns() {
        const p = this.player;
        if (!p) return;
        const rhythm = !!(this.relics && this.relics.includes('battle_rhythm'));
        for (const slot of SLOTS) {
            const [cdKey, maxKey] = SLOT_FIELDS[slot];
            const id = this.getSlotSkill(slot);
            const base = id ? SKILL_DB[id].cooldown : (slot === 'ult' ? 20 : 5);
            const flow = this.passiveT5('arcane_flow') ? 1 : 0; // Arcane Flow Tier V: −1 to all cooldowns
            const hourglass = this.hasCursedItem && this.hasCursedItem('void_hourglass') ? 2 : 0; // Void Hourglass pact
            const cut = (id ? tierCooldownCut(this.skillTier(id)) : 0) + (rhythm && slot !== 'ult' ? 1 : 0) + flow + hourglass;
            p[maxKey] = Math.max(1, base - cut);
            if (!(p[cdKey] > 0)) p[cdKey] = 0;
            if (p[cdKey] > p[maxKey]) p[cdKey] = p[maxKey];
        }
    },

    // Fires the skill in a slot. Refused (no MP, no turn) when locked, empty, cooling, blocked or short on MP.
    useSlot(slot) {
        const p = this.player;
        if (!p || this.transition || this.paused || this.isMenuOverlayOpen()) return false;
        if (this.isSlotLocked(slot)) return false;
        p.freeShot = false; // pressing a skill key spends Disengage V's free shot window
        const id = this.getSlotSkill(slot);
        const action = id && SKILL_ACTIONS[id];
        if (!action) return false;
        const [cdKey, maxKey, iconId] = SLOT_FIELDS[slot];
        if (p[cdKey] > 0) return false;
        let cost = this.effectiveMpCost(id);
        // Blink Tier V: the next spell is free
        const freeSpell = !!(p.freeSpell && cost > 0 && id !== 'blink');
        if (freeSpell) cost = 0;
        if (p.mp < cost) { this.logMessage('Not enough mana!', 'log-system'); return false; }
        const tier = this.skillTier(id);
        const arsenalMods = [this.equipped && this.equipped.weapon, this.equipped && this.equipped.shield]
            .map(it => it && it.arsenalSkillMod)
            .filter(m => m && m.skill === id);
        const arsenalPower = 1 + arsenalMods.reduce((s, m) => s + (m.bonusPowerPct || 0), 0) / 100;
        // MP and cooldown are charged before the skill resolves so a synchronous kill (Arcane Flow / cdRefund) can refund into them
        p.mp -= cost;
        p[cdKey] = p[maxKey];
        this.spellCast = { id, cost, refunded: false };
        // Tier visuals (spec 5.11): every effect, shake and hit-stop drawn by this cast reads the tier's modifiers
        this.fxMods = this.tierFx(tier);
        let fired;
        try { fired = action.call(this, { tier, power: tierPower(tier) * arsenalPower, t5: tier >= 5, slot }); }
        finally { this.fxMods = null; }
        if (!fired) { p.mp += cost; p[cdKey] = 0; this.spellCast = null; return false; }
        p.lastSkill = id; // the Hollow King echoes it
        if (id !== 'smoke_bomb') this.revealActor(p); // a skill gives away a hero hiding in tall grass
        for (const m of arsenalMods) {
            if (m.bonusHealPct) this.healPlayer(Math.max(1, Math.round(p.maxHp * m.bonusHealPct / 100)));
            if (m.bonusMp) {
                const gain = Math.min(p.maxMp - p.mp, m.bonusMp);
                if (gain > 0) {
                    p.mp += gain;
                    this.spawnDamageNumber(p.x, p.y, `+${gain} MP`, '#60a5fa');
                }
            }
        }
        // Void Hourglass curse: every cast bleeds 8% of max HP (never below 1)
        if (this.hasCursedItem && this.hasCursedItem('void_hourglass') && p.hp > 1) {
            const drain = Math.min(p.hp - 1, Math.max(1, Math.ceil(p.maxHp * 0.08)));
            p.hp -= drain;
            this.spawnDamageNumber(p.x, p.y, `-${drain}`, '#a78bfa');
        }
        this.snapIfCalm();
        if (freeSpell) p.freeSpell = false;
        if (cost > 0 && this.hasPassive('devotion')) this.passiveSignal('devotion'); // the cheaper cast is Devotion's doing
        if (this.resetSlotCooldown) { p[cdKey] = 0; this.resetSlotCooldown = false; } // Death Mark Tier V
        this.pulseSkillIcon(iconId);
        this.postTurnSystems();
        return true;
    },

    slotHud(slot, cd, max) {
        const id = this.getSlotSkill(slot);
        const s = id && SKILL_DB[id];
        return { cd, max, locked: this.isSlotLocked(slot), unlock: this.getSlotUnlockLevel(slot), skill: id, name: s ? s.name : null, tier: id ? this.skillTier(id) : 0 };
    },

    useSkill() { return this.useSlot(0); },
    useSkill2() { return this.useSlot(1); },
    useSkill3() { return this.useSlot(2); },
    useUltimate() { return this.useSlot('ult'); },

    // The SVG layer is rendered by React directly above the canvas (see GameStage).
    initSkillFXLayer() {
        const layer = this.fxLayer;
        if (!layer) return;
        layer.innerHTML = `
            <defs>
                <radialGradient id="fx-glow-grad">
                    <stop offset="0%" stop-color="#fff" stop-opacity="1"/>
                    <stop offset="45%" stop-color="#fff" stop-opacity="0.45"/>
                    <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
                </radialGradient>
                <mask id="fx-glow-mask" maskContentUnits="objectBoundingBox">
                    <circle cx="0.5" cy="0.5" r="0.5" fill="url(#fx-glow-grad)"/>
                </mask>
            </defs>`;
        this.fxWorld = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        layer.appendChild(this.fxWorld);
        this.resizeSkillFXLayer();
    },

    resizeSkillFXLayer() {
        if (!this.fxLayer || !this.canvas) return;
        const w = this.canvas.width, h = this.canvas.height;
        this.fxLayer.setAttribute('width', w);
        this.fxLayer.setAttribute('height', h);
        this.fxLayer.setAttribute('viewBox', `0 0 ${w} ${h}`);
    },

    // [new] 
    syncSkillFXCamera(ox, oy, zoom = 1, shakeX = 0, shakeY = 0) {
        if (this.fxWorld) {
            this.fxWorld.setAttribute('transform', `translate(${shakeX} ${shakeY}) scale(${zoom}) translate(${ox} ${oy})`);
        }
    },

    // [new] 
    addWorldFX(markup, lifeMs) {
        if (!this.fxWorld) return null;
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        const mods = this.fxMods;
        g.setAttribute('class', mods && mods.bright ? 'fx-node fx--bright' : 'fx-node');
        g.innerHTML = markup;
        // Tier III+: moving strokes leave a fainter, slightly late copy behind them
        if (mods && mods.trails && /fx-(beam|bolt|knife|leap|spin|slash|afterimage)/.test(markup)) {
            const trail = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            trail.setAttribute('class', 'fx-node fx-trail');
            trail.innerHTML = markup;
            this.fxWorld.appendChild(trail);
            setTimeout(() => { if (trail.parentNode) trail.parentNode.removeChild(trail); }, lifeMs + 60);
        }
        this.fxWorld.appendChild(g);
        setTimeout(() => { if (g.parentNode) g.parentNode.removeChild(g); }, lifeMs);
        return g;
    },

    // [new] 
    tileCenter(x, y) {
        return { cx: (x + 0.5) * this.tileSize, cy: (y + 0.5) * this.tileSize };
    },

    // [new] 
    fxNova(x, y, color, radiusTiles = 3, ms = 620) {
        const { cx, cy } = this.tileCenter(x, y);
        const r = radiusTiles * this.tileSize * this.fxK();
        this.addWorldFX(`
            <circle class="fx-nova-ring" cx="${cx}" cy="${cy}" r="${r}"
                    stroke="${color}" style="--fx-ms:${ms}ms"/>
            <circle class="fx-nova-glow" cx="${cx}" cy="${cy}" r="${r}"
                    fill="${color}" mask="url(#fx-glow-mask)" style="--fx-ms:${ms}ms"/>`, ms + 60);
    },

    // [new] 
    fxCastCircle(x, y, color, ms = 900) {
        const { cx, cy } = this.tileCenter(x, y);
        const r = this.tileSize * 1.15 * this.fxK();
        this.addWorldFX(`
            <g class="fx-cast-circle" style="--fx-ms:${ms}ms"
               transform="translate(${cx} ${cy})">
                <circle r="${r}" stroke="${color}" class="fx-cast-outer"/>
                <circle r="${r * 0.66}" stroke="${color}" class="fx-cast-inner"/>
                <path class="fx-cast-runes" stroke="${color}"
                      d="M${-r} 0h${r * 0.3}M${r * 0.7} 0h${r * 0.3}M0 ${-r}v${r * 0.3}M0 ${r * 0.7}v${r * 0.3}"/>
            </g>`, ms + 60);
    },

    // [new] 
    fxBeam(fromX, fromY, toX, toY, color, ms = 420) {
        const a = this.tileCenter(fromX, fromY);
        const b = this.tileCenter(toX, toY);
        this.addWorldFX(`
            <line class="fx-beam-glow" x1="${a.cx}" y1="${a.cy}" x2="${b.cx}" y2="${b.cy}"
                  stroke="${color}" style="--fx-ms:${ms}ms"/>
            <line class="fx-beam-core" x1="${a.cx}" y1="${a.cy}" x2="${b.cx}" y2="${b.cy}"
                  stroke="${color}" style="--fx-ms:${ms}ms"/>`, ms + 60);
    },

    // [new] 
    fxSlash(fromX, fromY, toX, toY, color, ms = 340) {
        const a = this.tileCenter(fromX, fromY);
        const b = this.tileCenter(toX, toY);
        const angle = Math.atan2(b.cy - a.cy, b.cx - a.cx) * 180 / Math.PI;
        const r = this.tileSize * 0.9 * this.fxK();
        this.addWorldFX(`
            <g class="fx-slash" style="--fx-ms:${ms}ms"
               transform="translate(${b.cx} ${b.cy}) rotate(${angle})">
                <path stroke="${color}" d="M${-r * 0.2} ${-r} A ${r} ${r} 0 0 1 ${-r * 0.2} ${r}"/>
            </g>`, ms + 60);
    },

    // [new] 
    fxImpact(x, y, color, ms = 380) {
        const { cx, cy } = this.tileCenter(x, y);
        const r = this.tileSize * 0.75 * this.fxK();
        let spokes = '';
        for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2;
            spokes += `<line x1="${Math.cos(ang) * r * 0.3}" y1="${Math.sin(ang) * r * 0.3}"
                             x2="${Math.cos(ang) * r}" y2="${Math.sin(ang) * r}" stroke="${color}"/>`;
        }
        this.addWorldFX(`
            <g class="fx-impact" style="--fx-ms:${ms}ms" transform="translate(${cx} ${cy})">
                ${spokes}
            </g>`, ms + 60);
    },

    // [new] 
    fxUplift(x, y, color, count = 7, ms = 780) {
        const { cx, cy } = this.tileCenter(x, y);
        let motes = '';
        count = this.particleCount(count); // halved under Reduce Motion
        for (let i = 0; i < count; i++) {
            const dx = (Math.random() - 0.5) * this.tileSize * 1.4;
            const delay = Math.random() * 220;
            const rise = this.tileSize * (1.2 + Math.random() * 0.8);
            motes += `<circle class="fx-mote" cx="${cx + dx}" cy="${cy + this.tileSize * 0.4}"
                              r="${(2 + Math.random() * 2.5) * (this.fxMods && this.fxMods.big ? 1.5 : 1)}" fill="${color}"
                              style="--fx-ms:${ms}ms; --fx-delay:${delay}ms; --fx-rise:${rise}px"/>`;
        }
        this.addWorldFX(motes, ms + 300);
    },

    // [new] 
    fxSkyfall(x, y, color, ms = 520) {
        const { cx, cy } = this.tileCenter(x, y);
        const w = this.tileSize * 0.55 * this.fxK();
        const h = this.tileSize * 6;
        this.addWorldFX(`
            <g class="fx-skyfall" style="--fx-ms:${ms}ms">
                <rect x="${cx - w / 2}" y="${cy - h}" width="${w}" height="${h}"
                      fill="${color}" class="fx-skyfall-beam"/>
            </g>`, ms + 60);
        this.later(() => this.fxNova(x, y, color, 1.6, Math.round(ms * 0.8)), Math.round(ms * 0.55));
    },
};
