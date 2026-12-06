(function (global) {
  "use strict";

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastPluckTime = 0;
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
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playTone(freq, duration = 0.2, type = "triangle", gainVal = 0.12, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playStringPluck(t) {
      const nowMs = performance.now();
      if (nowMs - this.lastPluckTime < 65) return;
      this.lastPluckTime = nowMs;
      const base = 220;
      const f1 = base / Math.max(0.12, t);
      const f2 = base / Math.max(0.12, 1 - t);
      this.playTone(Math.min(1100, f1 * 0.5), 0.14, "sine", 0.055);
      this.playTone(Math.min(1100, f2 * 0.5), 0.14, "triangle", 0.045);
    }

    playHarmonicLock() {
      this.playTone(329.63, 0.35, "triangle", 0.11, 0);
      this.playTone(440.0, 0.4, "sine", 0.11, 0.06);
      this.playTone(659.25, 0.55, "sine", 0.1, 0.12);
    }

    playDissonance() {
      this.playTone(185, 0.22, "sawtooth", 0.065, 0);
      this.playTone(196, 0.24, "sawtooth", 0.065, 0.04);
    }

    playJump() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(430, now + 0.13);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    playTileCrack() {
      this.playTone(145, 0.09, "square", 0.045, 0);
    }

    playTileCollapse() {
      this.playTone(110, 0.22, "sawtooth", 0.08, 0);
      this.playTone(74, 0.28, "triangle", 0.09, 0.06);
    }

    playPredatorWarn() {
      this.playTone(540, 0.12, "sine", 0.06, 0);
      this.playTone(680, 0.16, "sine", 0.06, 0.09);
    }

    playDamage() {
      this.playTone(160, 0.25, "sawtooth", 0.11, 0);
      this.playTone(115, 0.3, "sawtooth", 0.11, 0.08);
    }

    playPortalWin() {
      [392, 493.88, 587.33, 783.99].forEach((freq, idx) => {
        this.playTone(freq, 0.45, "sine", 0.1, idx * 0.08);
      });
    }
  }

  global.ChameleonAudio = new SoundEngine();
})(window);
