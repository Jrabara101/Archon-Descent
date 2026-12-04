// ============================================================================
// --- MOTION (spec 5.11). Shared rules for combat feedback: Reduce Motion,
// hit-stop limits, knockback presets, tier scaling, and a small timeline runner
// whose steps are cancelled when the run ends, so no visual fires into the next one.
// Visuals only: damage is always applied by the skill action itself, synchronously.
// ============================================================================

export const KNOCK = { light: 3, medium: 5, heavy: 9 };

export const motionMethods = {
    calmMotion() { return !!(this.settings && this.settings.reduceMotion); },

    // Impact hit-stop, 50-110 ms; none under Reduce Motion
    hitStop(ms) {
        if (this.calmMotion()) return;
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

    // Run visual steps at set times. Returns the timeline's length in ms.
    playTimeline(steps) {
        if (!this.fxTimers) this.fxTimers = new Set();
        let end = 0;
        for (const step of steps || []) {
            const at = Math.max(0, step.at || 0);
            end = Math.max(end, at);
            const id = setTimeout(() => {
                this.fxTimers.delete(id);
                try { if (step.run) step.run(); }
                catch (e) { if (!this.fxErrorLogged) { this.fxErrorLogged = true; console.warn('[fx] timeline step failed', e); } }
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
};
