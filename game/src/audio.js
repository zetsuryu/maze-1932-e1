// Procedural WebAudio sound for Lanternwick Hollow: no audio files,
// every chime is a few oscillators. The context only starts after the
// player's first gesture, and M (or the speaker button) mutes it all.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.stepFlip = false;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.startNightPad();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  // A very quiet two-note night pad, detuned sines through a slow LFO.
  startNightPad() {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    gain.connect(filter);
    filter.connect(this.master);
    for (const freq of [196, 293.66, 392]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.detune.value = (freq % 7) - 3;
      osc.connect(gain);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.014;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start();
  }

  tone(freq, seconds, type = "sine", volume = 0.18, delay = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  noiseBurst(seconds, volume = 0.08, delay = 0, filterFreq = 900) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(start);
  }

  footstep() {
    this.stepFlip = !this.stepFlip;
    this.noiseBurst(0.05, 0.028, 0, this.stepFlip ? 640 : 540);
  }

  bump() {
    this.tone(92, 0.09, "triangle", 0.1, 0, 64);
    this.noiseBurst(0.06, 0.05, 0, 380);
  }

  firefly(combo = 0) {
    const scale = [659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const note = scale[Math.min(combo, scale.length - 1)];
    this.tone(note, 0.34, "sine", 0.16);
    this.tone(note * 2, 0.2, "sine", 0.05, 0.02);
  }

  brassKey() {
    this.tone(1174.66, 0.22, "triangle", 0.16);
    this.tone(1567.98, 0.34, "triangle", 0.14, 0.09);
    this.noiseBurst(0.08, 0.04, 0.02, 3200);
  }

  oilFlask() {
    this.tone(392, 0.18, "sine", 0.13, 0, 587.33);
    this.tone(783.99, 0.24, "sine", 0.1, 0.1);
  }

  chalkMark() {
    this.noiseBurst(0.07, 0.06, 0, 2100);
  }

  hintChime() {
    this.tone(880, 0.4, "sine", 0.1);
    this.tone(1318.51, 0.5, "sine", 0.07, 0.12);
  }

  gateUnlocked() {
    for (const [i, freq] of [523.25, 659.25, 783.99, 1046.5].entries()) {
      this.tone(freq, 0.5, "triangle", 0.15, i * 0.11);
    }
    this.noiseBurst(0.35, 0.05, 0.05, 700);
  }

  gateLocked() {
    this.tone(220, 0.16, "square", 0.05);
    this.tone(185, 0.22, "square", 0.05, 0.12);
  }

  levelClear() {
    for (const [i, freq] of [523.25, 659.25, 783.99, 1046.5, 1318.51].entries()) {
      this.tone(freq, 0.55, "triangle", 0.16, i * 0.12);
    }
  }

  gameWon() {
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51, 1567.98];
    melody.forEach((freq, i) => this.tone(freq, 0.6, "triangle", 0.16, i * 0.16));
    this.noiseBurst(0.8, 0.03, 0.2, 2600);
  }

  uiClick() {
    this.tone(740, 0.07, "triangle", 0.08);
  }
}
