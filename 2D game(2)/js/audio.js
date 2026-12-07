(function (global) {
  "use strict";

  class HydraSoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.waterStarted = false;
      this.waterGain = null;
      this.lastSlideMs = 0;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (!this.waterStarted) {
        this.startWaterAmbience();
      }
      return this.ctx;
    }

    startWaterAmbience() {
      if (!this.ctx || this.waterStarted) return;
      this.waterStarted = true;
      const bufferSize = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 420;
      filter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.value = this.muted ? 0 : 0.035;

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start();
      this.waterGain = gain;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.waterGain && this.ctx) {
        this.waterGain.gain.setTargetAtTime(this.muted ? 0 : 0.035, this.ctx.currentTime, 0.05);
      }
      return this.muted;
    }

    tone(freq, dur = 0.15, type = "sine", vol = 0.09, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    playMetronomeTick(accent = false) {
      this.tone(accent ? 980 : 720, 0.045, "triangle", accent ? 0.075 : 0.045);
    }

    playSlideTick() {
      const now = performance.now();
      if (now - this.lastSlideMs < 55) return;
      this.lastSlideMs = now;
      this.tone(280, 0.04, "sine", 0.03);
    }

    playLaunch() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.14);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    }

    playMetallicRebound() {
      this.tone(660, 0.18, "triangle", 0.11, 0);
      this.tone(1320, 0.14, "sine", 0.07, 0.01);
    }

    playFloodgateWarn() {
      this.tone(420, 0.1, "sawtooth", 0.045, 0);
    }

    playSiltHit() {
      this.tone(140, 0.22, "sawtooth", 0.09, 0);
      this.tone(95, 0.28, "triangle", 0.09, 0.05);
    }

    playSyncSuccess() {
      this.tone(523.25, 0.35, "sine", 0.11, 0);
      this.tone(659.25, 0.4, "triangle", 0.1, 0.06);
      this.tone(783.99, 0.5, "sine", 0.11, 0.12);
    }

    playOffBeat() {
      this.tone(220, 0.18, "sawtooth", 0.065, 0);
      this.tone(207, 0.2, "sawtooth", 0.065, 0.05);
    }

    playLevelWin() {
      [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
        this.tone(f, 0.48, "triangle", 0.1, i * 0.09);
      });
    }

    playGameOver() {
      [260, 220, 175, 130].forEach((f, i) => {
        this.tone(f, 0.3, "sawtooth", 0.08, i * 0.11);
      });
    }
  }

  global.HydraAudio = new HydraSoundEngine();
})(window);
