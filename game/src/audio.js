// Ember Ridge GP — all sound is synthesized with WebAudio: an engine hum
// whose pitch follows the player's speed, wind noise, skid hiss, countdown
// beeps and a finish fanfare. No audio files, no network. Audio only starts
// after the player's first gesture, and never in screenshot mode.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windGain = null;
    this.skidGain = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.enabled || this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        this.enabled = false;
        return;
      }
      this.ctx = new AC();
      const ctx = this.ctx;
      // Engine: two detuned saws through a low-pass, gain by throttle.
      this.engineOsc = ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc2.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      this.engineOsc2.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();
      // Wind: looped noise buffer, gain by speed.
      const len = ctx.sampleRate * 1;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const wind = ctx.createBufferSource();
      wind.buffer = buf;
      wind.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      wind.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(ctx.destination);
      wind.start();
      // Skid: high noise through a high-pass.
      const skid = ctx.createBufferSource();
      skid.buffer = buf;
      skid.loop = true;
      skid.playbackRate.value = 0.7;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'highpass';
      skidFilter.frequency.value = 1400;
      this.skidGain = ctx.createGain();
      this.skidGain.gain.value = 0;
      skid.connect(skidFilter);
      skidFilter.connect(this.skidGain);
      this.skidGain.connect(ctx.destination);
      skid.start();
    } catch {
      this.enabled = false;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.ctx.suspend().catch(() => {});
    if (!m) this.resume();
  }

  // Called every frame while racing: speed 0..1, drifting flag.
  update(speedNorm, drifting, throttle) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = 52 + speedNorm * 165;
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(base * 1.5 + 3, t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.02 + throttle * 0.045 + speedNorm * 0.02, t, 0.09);
    this.windGain.gain.setTargetAtTime(speedNorm * speedNorm * 0.05, t, 0.15);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.035 : 0, t, 0.05);
  }

  beep(freq, dur, when = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime + when;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch {
      // Sound is garnish; never let it break the game.
    }
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.18);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, 0.34, i * 0.13));
  }
}
