// Synthesized SFX + adaptive biome music (Web Audio).
// ============================================================================
// --- SYNTHESIZED WEB AUDIO & MUSIC ENGINE ---
// ============================================================================

export class SoundEngine {
    constructor() {
        this.ctx = null;
        this.muted = false;
        this.volume = 1;
    }

    init() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
            if (this.ctx) {
                // SFX bus: every effect feeds one gain -> compressor chain, so a multi-kill
                // (many overlapping voices) gets squeezed instead of clipping the output.
                this.limiter = this.ctx.createDynamicsCompressor();
                this.limiter.threshold.value = -14;
                this.limiter.knee.value = 8;
                this.limiter.ratio.value = 6;
                this.limiter.attack.value = 0.003;
                this.limiter.release.value = 0.15;
                this.limiter.connect(this.ctx.destination);
                this.bus = this.ctx.createGain();
                this.bus.connect(this.limiter);
            }
        }
    }

    // Output node for SFX voices (falls back to the destination before init)
    out() { return this.bus || this.ctx.destination; }

    ready() {
        if (this.muted || this.volume <= 0) return false;
        this.init();
        if (!this.ctx) return false;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return true;
    }

    // Small random pitch spread so repeated kills don't sound machine-gunned
    vary(spread = 0.06) { return 1 + (Math.random() * 2 - 1) * spread; }

    // Scheduled tone voice: `when` is seconds from now (sample-accurate, unlike setTimeout)
    voiceTone({ freq, to = null, type = 'sine', duration, volume, when = 0, attack = 0.004 }) {
        const t0 = this.ctx.currentTime + when;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + duration);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * this.volume), t0 + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        osc.connect(g); g.connect(this.out());
        osc.start(t0); osc.stop(t0 + duration + 0.02);
    }

    // Scheduled filtered-noise voice with a cutoff sweep
    voiceNoise({ duration, volume, filter = 'lowpass', from = 1200, to = null, q = 1, when = 0 }) {
        const t0 = this.ctx.currentTime + when;
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource(); src.buffer = buf;
        const f = this.ctx.createBiquadFilter();
        f.type = filter; f.Q.value = q;
        f.frequency.setValueAtTime(from, t0);
        if (to !== null) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + duration);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(volume * this.volume, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        src.connect(f); f.connect(g); g.connect(this.out());
        src.start(t0); src.stop(t0 + duration + 0.02);
    }

    // Voice limiting for death sounds: an AoE that kills 8 enemies in one frame plays at most
    // 4 staggered, progressively quieter voices instead of 8 stacked ones.
    claimDeathVoice() {
        const now = this.ctx.currentTime;
        this._deathVoices = (this._deathVoices || []).filter(t => now - t < 0.18);
        const n = this._deathVoices.length;
        if (n >= 4) return null;
        this._deathVoices.push(now);
        return { when: n * 0.045, gain: 1 / (1 + n * 0.45) };
    }

    playTone(freq, type, duration, volume, sweepFreq = null) {
        if (this.muted || this.volume <= 0) return;
        this.init();
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();

        const osc = this.ctx.createOscillator();
        const gainNode = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        if (sweepFreq !== null) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(1, sweepFreq), this.ctx.currentTime + duration);
        }
        gainNode.gain.setValueAtTime(volume * this.volume, this.ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
        osc.connect(gainNode);
        gainNode.connect(this.out());
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    playNoise(duration, volume, sweep = false) {
        if (this.muted || this.volume <= 0) return;
        this.init();
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();

        const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noiseNode = this.ctx.createBufferSource();
        noiseNode.buffer = buffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(sweep ? 1000 : 400, this.ctx.currentTime);
        if (sweep) {
            filter.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + duration);
        }
        const gainNode = this.ctx.createGain();
        gainNode.gain.setValueAtTime(volume * this.volume, this.ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
        noiseNode.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(this.out());
        noiseNode.start();
        noiseNode.stop(this.ctx.currentTime + duration);
    }

    // kind: 'stone' | 'web' | 'water' | 'lava' | 'bridge'; no kind keeps the original step.
    playStep(kind) {
        if (kind === 'web') { this.playNoise(0.09, 0.025, true); return; }
        if (kind === 'water') { this.playTone(320, 'sine', 0.08, 0.03, 180); this.playNoise(0.07, 0.02, true); return; }
        if (kind === 'lava') { this.playNoise(0.12, 0.04, true); this.playTone(90, 'sawtooth', 0.1, 0.03, 60); return; }
        if (kind === 'bridge') { this.playTone(140, 'triangle', 0.06, 0.05, 110); this.playNoise(0.04, 0.02); return; }
        this.playNoise(0.06, 0.03);
    }
    playHit() { this.playTone(300, 'triangle', 0.12, 0.15, 80); this.playNoise(0.1, 0.08); }
    playHurt() { this.playTone(180, 'sawtooth', 0.25, 0.25, 40); this.playNoise(0.2, 0.15, true); }
    playLoot() { this.playTone(400, 'sine', 0.1, 0.1, 800); }
    // Two low thumps: lub-dub. Goes through playTone, so mute and the volume setting apply.
    playHeartbeat() {
        this.playTone(55, 'sine', 0.12, 0.35, 45);
        setTimeout(() => this.playTone(50, 'sine', 0.1, 0.25, 40), 170);
    }
    playLevelUp() {
        [261.63, 329.63, 392.00, 523.25].forEach((f, i) => {
            setTimeout(() => this.playTone(f, 'triangle', 0.15, 0.1), i * 60);
        });
    }
    playDefeat() {
        [293.66, 277.18, 261.63, 220.00].forEach((f, i) => {
            setTimeout(() => this.playTone(f, 'sawtooth', 0.3, 0.2), i * 180);
        });
    }
    playVictory() {
        [523.25, 659.25, 783.99, 1046.50].forEach((f, i) => {
            setTimeout(() => this.playTone(f, 'sine', 0.2, 0.1), i * 100);
        });
    }
    playMagic() { this.playTone(600, 'sine', 0.3, 0.1, 1200); }

    // Enemy death: a bubble "pop" (bone, metal, spirit, magic)
    playPop(big = false) {
        if (!this.ready()) return;
        const v = this.claimDeathVoice(); if (!v) return;
        const p = this.vary() * (big ? 0.6 : 1);
        const { when, gain } = v;
        this.voiceTone({ freq: 380 * p, to: 1500 * p, type: 'sine', duration: 0.07, volume: 0.22 * gain, when });
        this.voiceNoise({ duration: 0.06, volume: 0.12 * gain, filter: 'bandpass', from: 3200 * p, q: 2.5, when });
        this.voiceTone({ freq: 1900 * p, type: 'square', duration: 0.025, volume: 0.05 * gain, when: when + 0.01 });
        if (big) {
            this.voiceTone({ freq: 120, to: 45, type: 'sine', duration: 0.35, volume: 0.3 * gain, when });
            this.voiceNoise({ duration: 0.4, volume: 0.15 * gain, from: 2400, to: 200, when: when + 0.02 });
        }
    }

    // Enemy death: a wet "splash" (flesh, slime, water, magma) with droplets landing after
    playSplash(big = false) {
        if (!this.ready()) return;
        const v = this.claimDeathVoice(); if (!v) return;
        const p = this.vary() * (big ? 0.7 : 1);
        const { when, gain } = v;
        this.voiceTone({ freq: 260 * p, to: 90 * p, type: 'triangle', duration: 0.12, volume: 0.2 * gain, when });
        this.voiceNoise({ duration: big ? 0.55 : 0.32, volume: 0.22 * gain, from: 2600 * p, to: 180, q: 0.8, when });
        const drops = big ? 6 : 3;
        for (let i = 0; i < drops; i++) {
            const f = (900 + Math.random() * 900) * p;
            this.voiceTone({ freq: f, to: f * 1.6, type: 'sine', duration: 0.04, volume: 0.06 * gain, when: when + 0.09 + i * (0.05 + Math.random() * 0.06) });
        }
        if (big) this.voiceTone({ freq: 90, to: 35, type: 'sine', duration: 0.5, volume: 0.32 * gain, when });
    }

    // Boss fuse: ticks that speed up over `secs` plus a rising whine, ending at detonation
    playFuse(secs) {
        if (!this.ready()) return;
        let t = 0, gap = 0.16;
        while (t < secs - 0.03) {
            const k = t / secs;
            this.voiceTone({ freq: 1400 + k * 900, type: 'square', duration: 0.03, volume: 0.05 + k * 0.05, when: t });
            t += gap; gap = Math.max(0.035, gap * 0.84);
        }
        this.voiceTone({ freq: 220, to: 1100, type: 'sawtooth', duration: secs, volume: 0.06, when: 0, attack: secs * 0.8 });
        this.voiceNoise({ duration: secs, volume: 0.05, filter: 'bandpass', from: 400, to: 3000, q: 1.5 });
    }

    // Boss detonation: sharp crack, deep boom with a long tail, then debris rattling down
    playExplosion() {
        if (!this.ready()) return;
        this.voiceNoise({ duration: 0.08, volume: 0.45, filter: 'highpass', from: 2500 });
        this.voiceTone({ freq: 95, to: 28, type: 'sine', duration: 1.1, volume: 0.6 });
        this.voiceTone({ freq: 60, to: 22, type: 'triangle', duration: 1.4, volume: 0.35, when: 0.02 });
        this.voiceNoise({ duration: 1.5, volume: 0.4, from: 3200, to: 90, q: 0.7 });
        let t = 0.25;
        for (let i = 0; i < 9; i++) {
            const f = 500 + Math.random() * 1400;
            this.voiceNoise({ duration: 0.04, volume: 0.06 * (1 - i / 10), filter: 'bandpass', from: f, q: 4, when: t });
            t += 0.06 + Math.random() * 0.12;
        }
    }

    // Player death: heavy impact, a falling shimmer as the body dissolves, then the dirge
    playPlayerDeath() {
        if (!this.ready()) return;
        this.voiceTone({ freq: 120, to: 32, type: 'sine', duration: 0.6, volume: 0.4 });
        this.voiceNoise({ duration: 0.3, volume: 0.25, from: 1800, to: 120 });
        this.voiceTone({ freq: 880, to: 110, type: 'sawtooth', duration: 1.3, volume: 0.05, when: 0.12, attack: 0.2 });
        this.voiceTone({ freq: 1320, to: 165, type: 'sine', duration: 1.3, volume: 0.06, when: 0.12, attack: 0.2 });
        this.voiceNoise({ duration: 1.2, volume: 0.08, filter: 'highpass', from: 6000, to: 800, when: 0.2 });
        [293.66, 277.18, 261.63, 220.00].forEach((f, i) => {
            this.voiceTone({ freq: f, type: 'sawtooth', duration: 0.35, volume: 0.16, when: 1.05 + i * 0.18, attack: 0.01 });
        });
    }
}

export const sfx = new SoundEngine();

// Adaptive procedural ambient pad + rhythmic combat layer
export class MusicEngine {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.padGain = null;
        this.pulseGain = null;
        this.padNodes = [];
        this.pulseTimer = null;
        this.step = 0;
        this.lastNote = 0;
        this.volume = 0.4;
        this.intensity = 0;
        this.target = 0;
        this.biome = null;
        this.running = false;
        this.ducked = false;
        this.configs = {
            catacombs: { pad: [55, 110, 164.81], padType: 'sine', padLevel: 0.30, filter: 320, bpm: 72, notes: [110, 130.81, 164.81, 98], pulseType: 'triangle' },
            forges:    { pad: [49, 98, 146.83], padType: 'sawtooth', padLevel: 0.10, filter: 480, bpm: 96, notes: [98, 116.54, 146.83, 87.31], pulseType: 'square' },
            drowned:   { pad: [51.91, 77.78, 103.83], padType: 'sine', padLevel: 0.28, filter: 260, bpm: 64, notes: [103.83, 123.47, 155.56, 92.5], pulseType: 'sine' },
            void:      { pad: [58.27, 82.41, 116.54], padType: 'triangle', padLevel: 0.26, filter: 300, bpm: 58, notes: [82.41, 116.54, 61.74, 123.47], pulseType: 'sine' },
            frostbound: { pad: [61.74, 123.47, 185], padType: 'sine', padLevel: 0.24, filter: 520, bpm: 60, notes: [123.47, 185, 146.83, 220], pulseType: 'sine' },
            fungal:     { pad: [46.25, 92.5, 138.59], padType: 'triangle', padLevel: 0.28, filter: 280, bpm: 70, notes: [92.5, 110, 138.59, 82.41], pulseType: 'triangle' },
            hallowed:   { pad: [65.41, 98, 130.81], padType: 'triangle', padLevel: 0.24, filter: 420, bpm: 66, notes: [130.81, 155.56, 196, 116.54], pulseType: 'triangle' },
            prism:      { pad: [69.3, 103.83, 174.61], padType: 'sine', padLevel: 0.26, filter: 600, bpm: 76, notes: [138.59, 174.61, 207.65, 233.08], pulseType: 'sine' },
            storm:      { pad: [43.65, 87.31, 130.81], padType: 'sawtooth', padLevel: 0.10, filter: 400, bpm: 100, notes: [87.31, 103.83, 130.81, 77.78], pulseType: 'square' },
            flesh:      { pad: [41.2, 61.74, 87.31], padType: 'sawtooth', padLevel: 0.09, filter: 260, bpm: 84, notes: [82.41, 87.31, 73.42, 65.41], pulseType: 'triangle' }
        };
    }

    init() {
        if (this.ctx) return;
        sfx.init();
        this.ctx = sfx.ctx;
        if (!this.ctx) return;
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
        this.padGain = this.ctx.createGain();
        this.padGain.gain.value = 0.5;
        this.padGain.connect(this.master);
        this.pulseGain = this.ctx.createGain();
        this.pulseGain.gain.value = 0;
        this.pulseGain.connect(this.master);
    }

    start() {
        this.init();
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') this.ctx.resume();
        this.running = true;
        if (this.biome) this.buildPad(this.biome);
        if (!this.pulseTimer) this.pulseTimer = setInterval(() => this.tickPulse(), 90);
    }

    stop() {
        this.running = false;
        this.teardownPad();
        if (this.pulseTimer) {
            clearInterval(this.pulseTimer);
            this.pulseTimer = null;
        }
        this.intensity = 0;
        this.target = 0;
        if (this.pulseGain) this.pulseGain.gain.value = 0;
    }

    setBiome(b) {
        if (this.biome === b) return;
        this.biome = b;
        if (this.running) this.buildPad(b);
    }

    setVolume(v) { this.volume = v; }
    setTarget(t) { this.target = t; }
    duck(d) { this.ducked = d; }

    buildPad(biome) {
        this.teardownPad();
        const cfg = this.configs[biome];
        if (!cfg || !this.ctx) return;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = cfg.filter;
        filter.connect(this.padGain);

        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 0.08;
        const lfoGain = this.ctx.createGain();
        lfoGain.gain.value = 0.12;
        lfo.connect(lfoGain);
        lfoGain.connect(this.padGain.gain);
        lfo.start();
        this.padNodes.push(lfo, lfoGain, filter);

        cfg.pad.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            osc.type = cfg.padType;
            osc.frequency.value = freq;
            osc.detune.value = (i - 1) * 4;
            const g = this.ctx.createGain();
            g.gain.value = cfg.padLevel;
            osc.connect(g);
            g.connect(filter);
            osc.start();
            this.padNodes.push(osc, g);
        });
    }

    teardownPad() {
        this.padNodes.forEach(n => {
            try {
                if (n.stop) n.stop();
                n.disconnect();
            } catch (e) {}
        });
        this.padNodes = [];
    }

    tickPulse() {
        if (!this.ctx || !this.running || this.intensity < 0.05 || document.hidden) return;
        const cfg = this.configs[this.biome];
        if (!cfg) return;
        const now = performance.now();
        const stepMs = 30000 / cfg.bpm;
        if (now - this.lastNote < stepMs) return;
        this.lastNote = now;
        this.step++;
        const pattern = [0, null, 1, null, 0, 2, null, 3];
        const noteIdx = pattern[this.step % pattern.length];
        if (noteIdx === null) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = cfg.pulseType;
        osc.frequency.value = cfg.notes[noteIdx];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        osc.connect(g);
        g.connect(this.pulseGain);
        osc.start(t);
        osc.stop(t + 0.3);
    }

    update(dt) {
        if (!this.ctx || !this.running) return;
        this.intensity += (this.target - this.intensity) * Math.min(1, dt / 1200);
        if (this.pulseGain) this.pulseGain.gain.value = this.intensity * 0.8;
        const vol = this.volume * (this.ducked ? 0.25 : 1);
        if (this.master && Math.abs(this.master.gain.value - vol) > 0.001) {
            this.master.gain.value += (vol - this.master.gain.value) * 0.1;
        }
    }
}

export const music = new MusicEngine();
