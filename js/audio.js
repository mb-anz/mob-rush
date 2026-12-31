class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.lastPopAt = 0;
    this.lastHitAt = 0;
    this.lastFireAt = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
  }

  _tone({ type = 'sine', freq = 440, endFreq = null, duration = 0.08, gain = 0.08, delay = 0 }) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playFire() {
    const now = performance.now();
    if (now - this.lastFireAt < 55) return;
    this.lastFireAt = now;
    this._tone({ type: 'triangle', freq: 240, endFreq: 130, duration: 0.055, gain: 0.05 });
  }

  playGate(positive = true) {
    const now = performance.now();
    if (now - this.lastPopAt < 45) return;
    this.lastPopAt = now;
    if (positive) {
      const pitch = 520 + Math.random() * 180;
      this._tone({ type: 'sine', freq: pitch, endFreq: pitch * 1.45, duration: 0.07, gain: 0.06 });
    } else {
      this._tone({ type: 'sawtooth', freq: 200, endFreq: 95, duration: 0.1, gain: 0.055 });
    }
  }

  playHit() {
    const now = performance.now();
    if (now - this.lastHitAt < 65) return;
    this.lastHitAt = now;
    this._tone({ type: 'square', freq: 140 + Math.random() * 40, endFreq: 70, duration: 0.045, gain: 0.032 });
  }

  playChampion() {
    this._tone({ type: 'sawtooth', freq: 180, endFreq: 360, duration: 0.18, gain: 0.09, delay: 0 });
    this._tone({ type: 'triangle', freq: 360, endFreq: 540, duration: 0.22, gain: 0.09, delay: 0.1 });
  }

  playBaseBoom() {
    this._tone({ type: 'sawtooth', freq: 150, endFreq: 38, duration: 0.35, gain: 0.12 });
    this._tone({ type: 'triangle', freq: 440, endFreq: 880, duration: 0.18, gain: 0.08, delay: 0.08 });
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._tone({ type: 'triangle', freq: n, duration: 0.22, gain: 0.09, delay: idx * 0.09 });
    });
  }

  playDefeat() {
    const notes = [330, 277, 220, 165];
    notes.forEach((n, idx) => {
      this._tone({ type: 'sawtooth', freq: n, duration: 0.22, gain: 0.07, delay: idx * 0.11 });
    });
  }

  playUpgrade() {
    this._tone({ type: 'sine', freq: 587, endFreq: 880, duration: 0.12, gain: 0.08 });
    this._tone({ type: 'sine', freq: 880, endFreq: 1175, duration: 0.14, gain: 0.08, delay: 0.08 });
  }
}

export const sound = new SoundEngine();
