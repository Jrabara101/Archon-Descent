// ============================================================================
// --- MOTION (spec 5.11). Shared rules for combat feedback: Reduce Motion,
// hit-stop limits, knockback presets, tier scaling, and a small timeline runner
// whose steps are cancelled when the run ends, so no visual fires into the next one.
// Visuals only: damage is always applied by the skill action itself, synchronously.
// ============================================================================

export const KNOCK = { light: 3, medium: 5, heavy: 9 };

export const motionMethods = {
    calmMotion() { return !!(this.settings && this.settings.reduceMotion); },

    // Size multiplier of the tier currently drawing (1 outside a cast)
    fxK() { return (this.fxMods && this.fxMods.scale) || 1; },

    // Impact hit-stop, 50-110 ms; none under Reduce Motion
    hitStop(ms) {
        if (this.calmMotion()) return;
        if (this.fxMods && this.fxMods.big) ms += 20; // Tier IV+: heavier impacts
        this.hitStopTimer = Math.max(50, Math.min(110, ms));
    },

    particleCount(n) { return this.calmMotion() ? Math.max(1, Math.round(n / 2)) : n; },

    // Tier visuals: II brighter and 10% larger, III trails, IV bigger particles and harder hits
    tierFx(tier = 1) {
        return {
            scale: tier >= 2 ? 1.1 : 1,
            bright: tier >= 2,
            trails: tier >= 3,
            big: tier >= 4,
            shakeMul: tier >= 4 ? 1.4 : 1,
            t5: tier >= 5,
        };
    },

    // Run visual steps at set times ({ at, dur, run }). Returns the timeline's length in ms (last at + dur).
    playTimeline(steps) {
        if (!this.fxTimers) this.fxTimers = new Set();
        let end = 0;
        for (const step of steps || []) {
            const at = Math.max(0, step.at || 0);
            const mods = this.fxMods; // a delayed step keeps the tier it was cast at
            end = Math.max(end, at + Math.max(0, step.dur || 0));
            const id = setTimeout(() => {
                this.fxTimers.delete(id);
                const prev = this.fxMods; this.fxMods = mods;
                try { if (step.run) step.run(); }
                catch (e) { if (!this.fxErrorLogged) { this.fxErrorLogged = true; console.warn('[fx] timeline step failed', e); } }
                finally { this.fxMods = prev; }
            }, at);
            this.fxTimers.add(id);
        }
        return end;
    },

    // A tracked one-off delay (same cancellation as timelines)
    later(fn, ms) { return this.playTimeline([{ at: ms, run: fn }]); },

    // Drop every pending visual and clear the SVG layer: called whenever a run or floor ends or starts
    cancelVisuals() {
        if (this.fxTimers) { this.fxTimers.forEach(id => clearTimeout(id)); this.fxTimers.clear(); }
        if (this.fxWorld) while (this.fxWorld.firstChild) this.fxWorld.removeChild(this.fxWorld.firstChild);
    },

    // Eased dash: an afterimage on every tile passed. Reduce Motion: fade out here, fade in there.
    fxDash(from, to, color, ms = 260) {
        if (this.calmMotion()) {
            const a = this.tileCenter(from.x, from.y), b = this.tileCenter(to.x, to.y);
            const r = this.tileSize * 0.45;
            this.addWorldFX(`
                <circle class="fx-fade-dash fx-fade-dash--out" cx="${a.cx}" cy="${a.cy}" r="${r}" fill="${color}" style="--fx-ms:${ms}ms"/>
                <circle class="fx-fade-dash fx-fade-dash--in" cx="${b.cx}" cy="${b.cy}" r="${r}" fill="${color}" style="--fx-ms:${ms}ms"/>`, ms + 60);
            return ms;
        }
        const steps = Math.max(1, Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)));
        let marks = '';
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const ease = 1 - Math.pow(1 - t, 3); // ease-out cubic: fast start, soft landing
            const { cx, cy } = this.tileCenter(from.x + (to.x - from.x) * ease, from.y + (to.y - from.y) * ease);
            marks += `<circle class="fx-afterimage" cx="${cx}" cy="${cy}" r="${this.tileSize * 0.38}" fill="${color}"
                        style="--fx-ms:${ms}ms; --fx-delay:${Math.round(t * ms * 0.6)}ms"/>`;
        }
        this.addWorldFX(marks, ms + 120);
        return ms;
    },
    // Hero half-visible while hidden in smoke (spec 5.11)
    heroAlpha() {
        const p = this.player;
        if (!p || !this.playerInSmoke) return 1;
        // Tall grass: half-visible too, solid again while an attack gives you away
        return this.playerInSmoke() || (this.actorHidden && this.actorHidden(p, { x: -9, y: -9 })) ? 0.5 : 1;
    },

    // A brief squash on the hero sprite (crouch before a spin, a slam) — eased back by the renderer
    heroSquash(ms = 100) { if (this.player && !this.calmMotion()) this.player.squashUntil = this.fxNow() + ms; },

    // Wall-clock time for short visual timers stored on saved entities (squash, ❗). performance.now()
    // restarts on every page load, so a saved value from an old session would last for ages after Continue.
    fxNow() { return Date.now(); },

    // Reduce Motion: a skill that moved the hero (blink, dash, leap, teleport) places the sprite at once — no slide
    snapIfCalm() {
        const p = this.player;
        if (p && this.calmMotion()) { p.visualX = p.x; p.visualY = p.y; }
    },

    // Run skill `id`'s visual recipe; returns the timeline's length in ms (0 if it has none)
    skillFx(id, ctx, info) {
        const recipe = SKILL_FX[id];
        return recipe ? this.playTimeline(recipe.call(this, ctx || {}, info || {})) : 0;
    },

    // ---- SVG primitives for the recipes (all live on the world FX layer, all CSS-animated) ----
    fxSpin(x, y, color, ms = 360) {
        const { cx, cy } = this.tileCenter(x, y), r = this.tileSize * 1.25 * this.fxK();
        this.addWorldFX(`<g transform="translate(${cx} ${cy})"><g class="fx-spin" style="--fx-ms:${ms}ms">
            <path stroke="${color}" d="M${r} 0 A ${r} ${r} 0 0 1 ${-r * 0.5} ${r * 0.87}"/>
            <path stroke="${color}" d="M${-r} 0 A ${r} ${r} 0 0 1 ${r * 0.5} ${-r * 0.87}"/></g></g>`, ms + 60);
    },
    fxBolt(a, b, color, ms = 240) {
        const A = this.tileCenter(a.x, a.y), B = this.tileCenter(b.x, b.y);
        const len = Math.hypot(B.cx - A.cx, B.cy - A.cy) || 1, nx = -(B.cy - A.cy) / len, ny = (B.cx - A.cx) / len;
        let frames = '';
        for (let f = 0; f < 3; f++) {
            let pts = `${A.cx},${A.cy}`;
            for (let k = 1; k < 6; k++) {
                const j = (Math.random() - 0.5) * this.tileSize * 0.6;
                pts += ` ${A.cx + (B.cx - A.cx) * k / 6 + nx * j},${A.cy + (B.cy - A.cy) * k / 6 + ny * j}`;
            }
            frames += `<polyline class="fx-bolt__f" style="--i:${f}" points="${pts} ${B.cx},${B.cy}" stroke="${color}"/>`;
        }
        this.addWorldFX(`<g class="fx-bolt" style="--fx-ms:${ms}ms">${frames}</g>`, ms + 60);
    },
    fxPop(x, y, color, radiusTiles = 1, ms = 360) {
        const { cx, cy } = this.tileCenter(x, y);
        this.addWorldFX(`<circle class="fx-pop" cx="${cx}" cy="${cy}" r="${radiusTiles * this.tileSize * this.fxK()}" stroke="${color}" style="--fx-ms:${ms}ms"/>`, ms + 60);
    },
    fxKnives(x, y, reach, color, ms = 420) {
        const { cx, cy } = this.tileCenter(x, y), d = reach * this.tileSize;
        let knives = '';
        for (let i = 0; i < 8; i++) {
            knives += `<g transform="translate(${cx} ${cy}) rotate(${i * 45})"><g class="fx-knife" style="--fx-ms:${ms}ms; --fx-dist:${d}px">
                <path class="fx-knife__blade" fill="${color}" d="M-7 -2 L7 0 L-7 2 Z"/></g></g>`;
        }
        this.addWorldFX(knives, ms + 60);
    },
    fxBomb(x, y, color, ms = 220) {
        const { cx, cy } = this.tileCenter(x, y);
        this.addWorldFX(`<circle class="fx-bomb" cx="${cx}" cy="${cy}" r="${this.tileSize * 0.18}" fill="${color}" style="--fx-ms:${ms}ms; --fx-rise:${-this.tileSize}px"/>`, ms + 60);
    },
    fxGlyph(x, y, radiusTiles, color, ms = 460) {
        const { cx, cy } = this.tileCenter(x, y), r = radiusTiles * this.tileSize * this.fxK();
        this.addWorldFX(`<g transform="translate(${cx} ${cy})"><g class="fx-glyph" style="--fx-ms:${ms}ms" stroke="${color}">
            <circle r="${r}"/><rect x="${-r * 0.7}" y="${-r * 0.7}" width="${r * 1.4}" height="${r * 1.4}"/>
            <rect x="${-r * 0.7}" y="${-r * 0.7}" width="${r * 1.4}" height="${r * 1.4}" transform="rotate(45)"/></g></g>`, ms + 60);
    },
    fxSigil(x, y, color, ms = 420) {
        const { cx, cy } = this.tileCenter(x, y), r = this.tileSize * 0.55 * this.fxK();
        const pt = i => `${cx + Math.sin(i * Math.PI * 4 / 5) * r},${cy + 6 - Math.cos(i * Math.PI * 4 / 5) * r}`;
        this.addWorldFX(`<path class="fx-sigil" pathLength="1" stroke="${color}" style="--fx-ms:${ms}ms"
            d="M${pt(0)} L${pt(1)} L${pt(2)} L${pt(3)} L${pt(4)} Z"/>`, ms + 60);
    },
    // An arcing leap: a drawn arc and a body that follows it. Reduce Motion: the dash fade.
    fxLeap(from, to, color, ms = 260) {
        if (this.calmMotion()) return this.fxDash(from, to, color, ms);
        const a = this.tileCenter(from.x, from.y), b = this.tileCenter(to.x, to.y);
        const mx = (a.cx + b.cx) / 2, my = Math.min(a.cy, b.cy) - this.tileSize * 1.4;
        this.addWorldFX(`<path class="fx-leap" pathLength="1" stroke="${color}" style="--fx-ms:${ms}ms"
            d="M${a.cx} ${a.cy} Q ${mx} ${my} ${b.cx} ${b.cy}"/>`, ms + 60);
        return ms;
    },
    // Tier V: three stars circling a stunned head
    fxStars(x, y, ms = 520) {
        const { cx, cy } = this.tileCenter(x, y);
        let stars = '';
        for (let i = 0; i < 3; i++) stars += `<path class="fx-stars__star" style="--i:${i}" fill="#fde047" d="M0 -5 L1.5 -1.5 L5 0 L1.5 1.5 L0 5 L-1.5 1.5 L-5 0 L-1.5 -1.5 Z"/>`;
        this.addWorldFX(`<g transform="translate(${cx} ${cy - this.tileSize * 0.55})"><g class="fx-stars" style="--fx-ms:${ms}ms">${stars}</g></g>`, ms + 60);
    },
    // Tier V Shield Slam: a gold crack running across the floor from the struck tile
    fxCrack(x, y, dx, dy, ms = 460) {
        const { cx, cy } = this.tileCenter(x, y), T = this.tileSize;
        let d = `M${cx - dx * T * 0.5} ${cy - dy * T * 0.5}`;
        for (let k = 1; k <= 4; k++) d += ` L${cx + dx * T * (k * 0.45 - 0.5) + (k % 2 ? 1 : -1) * dy * 6} ${cy + dy * T * (k * 0.45 - 0.5) + (k % 2 ? 1 : -1) * dx * 6}`;
        this.addWorldFX(`<path class="fx-crack" pathLength="1" stroke="#facc15" style="--fx-ms:${ms}ms" d="${d}"/>`, ms + 60);
    },
    // Tier V Divine Judgment / Consecration: a column of light
    fxPillar(x, y, color, ms = 440) {
        const { cx, cy } = this.tileCenter(x, y), w = this.tileSize * 0.5, h = this.tileSize * 3;
        this.addWorldFX(`<rect class="fx-pillar" x="${cx - w / 2}" y="${cy - h + this.tileSize * 0.4}" width="${w}" height="${h}" fill="${color}" style="--fx-ms:${ms}ms"/>`, ms + 60);
    },
    // Tier V Meteor Storm: the second meteor's own gold ring
    fxMeteorRing(x, y, ms = 520) {
        const { cx, cy } = this.tileCenter(x, y);
        this.addWorldFX(`<circle class="fx-nova-ring fx-meteor-ring" cx="${cx}" cy="${cy}" r="${this.tileSize * 2.6}" stroke="#fde68a" style="--fx-ms:${ms}ms"/>`, ms + 60);
    },
    fxShieldRipple(x, y) {
        const { cx, cy } = this.tileCenter(x, y);
        this.addWorldFX(`<circle class="fx-shield-ripple" cx="${cx}" cy="${cy}" r="${this.tileSize * 0.7}" stroke="#fde68a" style="--fx-ms:360ms"/>`, 420);
    },
    // One falling bone chip when Bone Armor absorbs a hit (gravity + bounce on the canvas)
    spawnBone(x, y) {
        const a = Math.random() * Math.PI * 2;
        this.particles.push({ x: (x + 0.5) * this.tileSize, y: (y + 0.5) * this.tileSize, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 0.6,
            z: 10, vz: 1.5, gravity: 0.25, bounce: 0.45, friction: 0.94, life: 1, decay: 0.018, color: '#e7e5e4', size: 5,
            rot: Math.random() * Math.PI, rotSpeed: 0.15, type: 'bone' });
    },
};

// Per-skill timelines for the Phase 3 actives (spec 5.11). `info` carries plain {x, y} positions
// copied at cast time, so a step that fires after an enemy dies or the run ends reads nothing stale.
const SKILL_FX = {
    whirlwind(ctx, { at, targets = [] }) {
        return [
            { at: 0, dur: 100, run: () => this.heroSquash(100) },
            { at: 100, dur: 360, run: () => { this.fxSpin(at.x, at.y, '#f87171', 360); targets.forEach(t => this.fxSlash(at.x, at.y, t.x, t.y, '#f87171', 260)); } },
            { at: 100, dur: 420, run: () => this.fxNova(at.x, at.y, '#d6d3d1', 1.8, 420) },
            ...(ctx.t5 ? [{ at: 100, dur: 520, run: () => targets.forEach(t => this.fxStars(t.x, t.y, 440)) }] : []),
        ];
    },
    charge(ctx, { from, to, hit }) {
        return [
            { at: 0, run: () => this.fxUplift(from.x, from.y, '#a8a29e', 5, 400) },
            { at: 0, dur: 220, run: () => this.fxDash(from, to, '#ef4444', 220) },
            { at: 220, dur: 340, run: () => { this.fxImpact(hit.x, hit.y, '#fca5a5', 340); this.hitStop(90); } },
            ...(ctx.t5 ? [{ at: 220, dur: 340, run: () => this.fxStars(hit.x, hit.y, 340) }] : []),
        ];
    },
    chain_lightning(ctx, { chain = [] }) {
        const steps = [{ at: 0, dur: 440, run: () => this.fxCastCircle(chain[0].x, chain[0].y, '#67e8f9', 440) }];
        for (let i = 0; i + 1 < chain.length; i++) {
            steps.push({ at: i * 90, dur: 240, run: () => this.fxBolt(chain[i], chain[i + 1], '#67e8f9', 240) });
            steps.push({ at: i * 90 + 40, dur: 160, run: () => this.fxImpact(chain[i + 1].x, chain[i + 1].y, '#ffffff', 160) });
        }
        return steps;
    },
    blink(ctx, { from, to }) {
        return [
            { at: 0, run: () => this.fxUplift(from.x, from.y, '#93c5fd', 7, 500) },
            { at: 0, dur: 200, run: () => this.fxDash(from, to, '#93c5fd', 200) },
            { at: 120, dur: 360, run: () => this.fxPop(to.x, to.y, '#93c5fd', 1.1, 360) },
        ];
    },
    fan_of_knives(ctx, { at, reach, targets = [] }) {
        return [
            { at: 0, dur: 420, run: () => this.fxKnives(at.x, at.y, reach, '#bef264', 420) },
            { at: 160, dur: 260, run: () => targets.forEach(t => this.fxImpact(t.x, t.y, '#84cc16', 260)) },
        ];
    },
    smoke_bomb(ctx, { at, caught = [] }) {
        return [
            { at: 0, dur: 200, run: () => this.fxBomb(at.x, at.y, '#4b5563', 200) },
            { at: 200, dur: 360, run: () => { this.fxNova(at.x, at.y, '#9ca3af', 2.4, 360); this.fxUplift(at.x, at.y, '#9ca3af', 8, 500); } },
            ...(ctx.t5 ? [{ at: 200, dur: 360, run: () => caught.forEach(c => this.fxStars(c.x, c.y, 360)) }] : []),
        ];
    },
    consecration(ctx, { at, r }) {
        return [
            { at: 0, dur: 260, run: () => { this.heroSquash(120); this.fxImpact(at.x, at.y, '#facc15', 260); } },
            { at: 120, dur: 440, run: () => this.fxGlyph(at.x, at.y, r + 0.5, '#facc15', 440) },
            ...(ctx.t5 ? [{ at: 120, dur: 440, run: () => [[-r, -r], [r, -r], [-r, r], [r, r]].forEach(([dx, dy]) => this.fxPillar(at.x + dx, at.y + dy, '#fde68a', 440)) }] : []),
        ];
    },
    divine_shield(ctx, { at }) {
        return [{ at: 0, dur: 380, run: () => { this.fxPop(at.x, at.y, '#fde68a', 0.9, 380); this.fxUplift(at.x, at.y, '#fde68a', 8, 500); } }];
    },
    curse_of_weakness(ctx, { at, victims = [] }) {
        return [
            { at: 0, dur: 300, run: () => this.fxBeam(at.x, at.y, victims[0].x, victims[0].y, '#7c3aed', 300) },
            { at: 0, dur: 420, run: () => victims.forEach(v => this.fxSigil(v.x, v.y, '#a78bfa', 420)) },
        ];
    },
    bone_armor(ctx, { at }) {
        return [{ at: 0, dur: 420, run: () => { this.fxNova(at.x, at.y, '#e7e5e4', 1.4, 420); this.fxUplift(at.x, at.y, '#d6d3d1', 8, 500); } }];
    },
    disengage(ctx, { from, to, foe }) {
        return [
            { at: 0, dur: 300, run: () => this.fxImpact(foe.x, foe.y, '#bfdbfe', 300) },
            { at: 0, dur: 260, run: () => this.fxLeap(from, to, '#5eead4', 260) },
            { at: 260, dur: 240, run: () => this.fxNova(to.x, to.y, '#5eead4', 0.9, 240) },
        ];
    },
    multishot(ctx, { at, targets = [] }) {
        return targets.map((t, i) => ({ at: i * 40, dur: 200, run: () => { this.spawnArrowShot(at.x, at.y, t.x, t.y); this.fxBeam(at.x, at.y, t.x, t.y, '#5eead4', 200); } }));
    },
};

