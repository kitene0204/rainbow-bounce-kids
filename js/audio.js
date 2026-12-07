/**
 * Web Audio API synthesizer tailored for kindergarten classroom play.
 * Soft, cheerful marimba/glockenspiel tones with zero harsh buzzers.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  isMuted() {
    return this.muted;
  }

  _tone({ freq = 523.25, endFreq = null, type = 'sine', duration = 0.14, gain = 0.18, delay = 0 }) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPop(combo = 1) {
    const idx = Math.min(this.pentatonic.length - 1, Math.max(0, combo - 1));
    const base = this.pentatonic[idx];
    this._tone({ freq: base, endFreq: base * 1.12, type: 'triangle', duration: 0.15, gain: 0.19 });
    this._tone({ freq: base * 2, type: 'sine', duration: 0.1, gain: 0.07, delay: 0.01 });
  }

  playFrostCrack() {
    this._tone({ freq: 987.77, endFreq: 1318.51, type: 'sine', duration: 0.11, gain: 0.13 });
    this._tone({ freq: 1479.98, type: 'triangle', duration: 0.09, gain: 0.08, delay: 0.03 });
  }

  playCloudBoing() {
    this._tone({ freq: 240, endFreq: 420, type: 'sine', duration: 0.14, gain: 0.18 });
    this._tone({ freq: 380, endFreq: 310, type: 'triangle', duration: 0.14, gain: 0.1, delay: 0.05 });
  }

  playWallTap() {
    this._tone({ freq: 340, endFreq: 280, type: 'sine', duration: 0.06, gain: 0.055 });
  }

  playBridgeBounce() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone({ freq: f, type: 'sine', duration: 0.14, gain: 0.1, delay: i * 0.03 });
    });
  }

  playStarBomb() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this._tone({ freq: f, endFreq: f * 1.05, type: 'triangle', duration: 0.22, gain: 0.14, delay: i * 0.032 });
    });
  }

  playItemPickup(type) {
    if (type === 'heart') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this._tone({ freq: f, type: 'sine', duration: 0.18, gain: 0.15, delay: i * 0.055 });
      });
      return;
    }
    if (type === 'super' || type === 'giant') {
      [392.0, 523.25, 659.25, 783.99].forEach((f, i) => {
        this._tone({ freq: f, type: 'triangle', duration: 0.16, gain: 0.16, delay: i * 0.045 });
      });
      return;
    }
    if (type === 'slow') {
      [659.25, 587.33, 523.25].forEach((f, i) => {
        this._tone({ freq: f, type: 'sine', duration: 0.18, gain: 0.13, delay: i * 0.07 });
      });
      return;
    }
    // Cheerful general sparkle chime
    [587.33, 739.99, 880.0, 1174.66].forEach((f, i) => {
      this._tone({ freq: f, type: 'sine', duration: 0.16, gain: 0.14, delay: i * 0.045 });
    });
  }

  playGentleMiss() {
    this._tone({ freq: 440, endFreq: 260, type: 'sine', duration: 0.28, gain: 0.12 });
    this._tone({ freq: 330, endFreq: 210, type: 'triangle', duration: 0.28, gain: 0.07, delay: 0.08 });
  }

  playLaunch() {
    this._tone({ freq: 392.0, endFreq: 783.99, type: 'sine', duration: 0.18, gain: 0.15 });
  }

  playStageClear() {
    const melody = [523.25, 659.25, 783.99, 880.0, 1046.5];
    melody.forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', duration: 0.24, gain: 0.17, delay: i * 0.085 });
    });
    this._tone({ freq: 523.25, type: 'sine', duration: 0.48, gain: 0.1, delay: 0.38 });
    this._tone({ freq: 783.99, type: 'sine', duration: 0.48, gain: 0.1, delay: 0.38 });
    this._tone({ freq: 1046.5, type: 'sine', duration: 0.55, gain: 0.12, delay: 0.38 });
  }

  playCelebrateEnd() {
    const melody = [523.25, 587.33, 659.25, 783.99, 1046.5];
    melody.forEach((f, i) => {
      this._tone({ freq: f, type: 'sine', duration: 0.25, gain: 0.14, delay: i * 0.1 });
    });
  }
}
