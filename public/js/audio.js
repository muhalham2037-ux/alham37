// Efek suara & musik latar sepenuhnya disintesis dengan Web Audio API.
// Tidak ada file audio eksternal, jadi situs tetap ringan.

const STORAGE_KEY = 'pacu-kuda-sound';

class GameAudio {
  constructor() {
    this.enabled = true;
    try {
      this.enabled = localStorage.getItem(STORAGE_KEY) !== 'off';
    } catch {
      this.enabled = true;
    }
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.noiseBuffer = null;
    this.musicTimer = null;
    this.musicPlaying = false;
    this.musicDesired = false;
    this.nextNoteTime = 0;
    this.musicStep = 0;
    this.lastHoof = 0;
    this.hoofFlip = false;
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.85;
      this.sfxBus.connect(this.master);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.62;
      this.musicBus.connect(this.master);

      const len = Math.floor(this.ctx.sampleRate * 1.2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled ? 'on' : 'off');
    } catch {
      /* abaikan */
    }
    if (!this.enabled) {
      this.stopMusic();
      if (this.master) this.master.gain.value = 0;
    } else {
      const ctx = this.ensure();
      if (ctx && this.master) this.master.gain.value = 0.9;
      if (this.musicDesired) this.startMusic();
      this.click();
    }
  }

  // ---------- Primitif ----------
  tone({ freq = 440, type = 'sine', dur = 0.15, vol = 0.2, when = 0, attack = 0.006, slideTo = null, bus = 'sfx' }) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(bus === 'music' ? this.musicBus : this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  noise({ when = 0, dur = 0.15, vol = 0.2, type = 'lowpass', freq = 800, freqTo = null, q = 0.8, bus = 'sfx' }) {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (freqTo != null) filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t0 + dur);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.02, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus === 'music' ? this.musicBus : this.sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  // ---------- SFX ----------
  click() {
    if (!this.ensure()) return;
    this.tone({ freq: 560, type: 'triangle', dur: 0.07, vol: 0.07, slideTo: 760 });
  }

  error() {
    if (!this.ensure()) return;
    this.tone({ freq: 200, type: 'square', dur: 0.11, vol: 0.06 });
    this.tone({ freq: 160, type: 'square', dur: 0.14, vol: 0.06, when: 0.11 });
  }

  hoof(perfect = true) {
    if (!this.ensure()) return;
    const now = performance.now();
    if (now - this.lastHoof < 38) return;
    this.lastHoof = now;
    this.hoofFlip = !this.hoofFlip;
    const base = this.hoofFlip ? 118 : 104;
    const v = perfect ? 1 : 0.6;
    this.tone({ freq: base, type: 'sine', dur: 0.075, vol: 0.13 * v, slideTo: 52, attack: 0.004 });
    this.noise({ dur: 0.055, vol: 0.11 * v, type: 'bandpass', freq: 420 + Math.random() * 180, q: 1.1 });
  }

  fumble() {
    if (!this.ensure()) return;
    this.tone({ freq: 210, type: 'sawtooth', dur: 0.22, vol: 0.11, slideTo: 80 });
    this.noise({ dur: 0.14, vol: 0.1, type: 'lowpass', freq: 500, freqTo: 160 });
  }

  beep(final = false) {
    if (!this.ensure()) return;
    if (final) {
      this.tone({ freq: 392, type: 'sawtooth', dur: 0.55, vol: 0.15, attack: 0.01 });
      this.tone({ freq: 523.25, type: 'triangle', dur: 0.55, vol: 0.15, attack: 0.01 });
      this.tone({ freq: 783.99, type: 'sine', dur: 0.5, vol: 0.11, attack: 0.01, when: 0.02 });
      this.noise({ dur: 0.45, vol: 0.12, type: 'bandpass', freq: 500, freqTo: 2600, q: 0.6 });
    } else {
      this.tone({ freq: 660, type: 'triangle', dur: 0.16, vol: 0.16 });
      this.tone({ freq: 990, type: 'sine', dur: 0.1, vol: 0.06, when: 0.01 });
    }
  }

  ready() {
    if (!this.ensure()) return;
    [880, 1174.66, 1567.98].forEach((f, i) => {
      this.tone({ freq: f, type: 'sine', dur: 0.3, vol: 0.14, when: i * 0.075 });
      this.tone({ freq: f * 2, type: 'sine', dur: 0.2, vol: 0.04, when: i * 0.075 });
    });
  }

  boost() {
    if (!this.ensure()) return;
    this.noise({ dur: 0.5, vol: 0.2, type: 'bandpass', freq: 350, freqTo: 3200, q: 1.1 });
    [392, 523.25, 659.25, 783.99].forEach((f, i) => {
      this.tone({ freq: f, type: 'sawtooth', dur: 0.45, vol: 0.06, when: i * 0.035, slideTo: f * 1.06 });
      this.tone({ freq: f * 2, type: 'triangle', dur: 0.35, vol: 0.055, when: i * 0.035 });
    });
  }

  exhaust() {
    if (!this.ensure()) return;
    this.noise({ dur: 0.38, vol: 0.13, type: 'lowpass', freq: 900, freqTo: 220 });
    this.tone({ freq: 180, type: 'triangle', dur: 0.32, vol: 0.08, slideTo: 95 });
  }

  finish() {
    if (!this.ensure()) return;
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.28, vol: 0.14, when: i * 0.075 });
    });
  }

  fanfare() {
    if (!this.ensure()) return;
    const seq = [
      [523.25, 0.0], [659.25, 0.13], [783.99, 0.26], [1046.5, 0.39],
      [783.99, 0.62], [1046.5, 0.75], [1318.51, 0.9],
    ];
    for (const [f, at] of seq) {
      this.tone({ freq: f, type: 'sawtooth', dur: 0.5, vol: 0.055, when: at });
      this.tone({ freq: f, type: 'triangle', dur: 0.55, vol: 0.11, when: at });
    }
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => {
      this.tone({ freq: f, type: 'triangle', dur: 1.4, vol: 0.07, when: 0.9 });
    });
    this.noise({ dur: 0.7, vol: 0.09, type: 'bandpass', freq: 1800, freqTo: 5200, q: 0.7, when: 0.9 });
  }

  // ---------- Musik latar bernuansa gamelan modern ----------
  startMusic() {
    this.musicDesired = true;
    const ctx = this.ensure();
    if (!ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    this.musicStep = 0;
    this.nextNoteTime = ctx.currentTime + 0.12;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 95);
  }

  stopMusic() {
    this.musicDesired = false;
    this.musicPlaying = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  scheduleMusic() {
    const ctx = this.ctx;
    if (!ctx || !this.musicPlaying) return;
    if (this.nextNoteTime < ctx.currentTime - 0.25) {
      this.nextNoteTime = ctx.currentTime + 0.06;
    }
    const stepDur = 0.295;
    while (this.nextNoteTime < ctx.currentTime + 0.32) {
      this.playMusicStep(this.musicStep, this.nextNoteTime - ctx.currentTime);
      this.musicStep = (this.musicStep + 1) % 32;
      this.nextNoteTime += stepDur;
    }
  }

  playMusicStep(step, when) {
    // Skala pelog-ish D E F# A B
    const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99];
    const melody = [
      0, -1, 2, 3, 4, 3, 2, -1,
      1, 2, 3, -1, 5, 4, 3, 2,
      0, 2, 3, 4, 5, -1, 4, 3,
      2, 3, 4, 2, 1, 0, 2, -1,
    ];
    const note = melody[step];
    if (note >= 0) {
      const f = scale[note];
      const accent = step % 8 === 0 ? 1.15 : 0.85;
      // Pluk marimba/gender
      this.pluck(f, when, 0.075 * accent);
      this.pluck(f * 2, when, 0.022 * accent, 'sine', 0.18);
      if (step % 8 === 4) this.pluck(f * 1.5, when + 0.02, 0.026);
    }
    // Bas lembut tiap 8 langkah
    if (step % 8 === 0) {
      const bass = step === 0 || step === 16 ? 73.42 : 110.0;
      this.pad(bass, when, 1.25, 0.085);
      this.pad(bass * 1.5, when, 1.1, 0.035);
    }
    // Kendang: dhung di ketukan, tak di sela
    if (step % 4 === 0) {
      this.tone({ freq: 96, type: 'sine', dur: 0.2, vol: 0.12, when, slideTo: 52, bus: 'music' });
      this.noise({ when, dur: 0.08, vol: 0.035, type: 'lowpass', freq: 380, bus: 'music' });
    }
    if (step % 4 === 2) {
      this.noise({ when, dur: 0.045, vol: 0.028, type: 'bandpass', freq: 1650, q: 1.6, bus: 'music' });
      this.tone({ freq: 420, type: 'triangle', dur: 0.04, vol: 0.022, when, slideTo: 300, bus: 'music' });
    }
    if (step % 8 === 3) {
      this.noise({ when, dur: 0.035, vol: 0.02, type: 'bandpass', freq: 2300, q: 1.8, bus: 'music' });
    }
  }

  pluck(freq, when, vol, type = 'triangle', dur = 0.42) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2.01;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 5, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 1.6), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0003, vol), t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;
    osc.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    osc.start(t0);
    osc2.start(t0);
    osc.stop(t0 + dur + 0.05);
    osc2.stop(t0 + dur + 0.05);
  }

  pad(freq, when, dur, vol) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0003, vol), t0 + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.musicBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
}

export const audio = new GameAudio();
