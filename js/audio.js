// 32-Bit Retro Arcade Audio Synthesizer (Web Audio API — zero external dependencies)

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.musicEnabled = false;
    this.musicTimer = null;
    this.musicStep = 0;

    // Load saved audio preferences
    try {
      const savedSfx = localStorage.getItem('feastables_snake_sfx');
      const savedMusic = localStorage.getItem('feastables_snake_music');
      if (savedSfx !== null) this.sfxEnabled = savedSfx === 'true';
      if (savedMusic !== null) this.musicEnabled = savedMusic === 'true';
    } catch (_) {}
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setSfx(enabled) {
    this.sfxEnabled = enabled;
    try { localStorage.setItem('feastables_snake_sfx', String(enabled)); } catch (_) {}
    if (enabled) this.playClick();
  }

  setMusic(enabled) {
    this.musicEnabled = enabled;
    try { localStorage.setItem('feastables_snake_music', String(enabled)); } catch (_) {}
    if (enabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  playTone(freq, duration, type = 'square', volume = 0.08, delay = 0, slideTo = null) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCrunchNoise(duration = 0.075, volume = 0.11, delay = 0) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Bit-crushed retro crunch noise
    let hold = 0;
    for (let i = 0; i < bufferSize; i++) {
      if (i % 6 === 0) hold = Math.random() * 2 - 1;
      data[i] = hold * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + duration + 0.01);
  }

  playClick() {
    this.playTone(580, 0.045, 'square', 0.055, 0, 760);
  }

  playTurn() {
    this.playTone(260, 0.025, 'triangle', 0.03, 0, 310);
  }

  playEat(flavorIndex = 0) {
    // Crisp chocolate bite crunch + bright 32-bit pickup chime
    const baseNotes = [523.25, 587.33, 659.25, 698.46];
    const base = baseNotes[flavorIndex % baseNotes.length];
    this.playCrunchNoise(0.065, 0.13, 0);
    this.playTone(base, 0.07, 'square', 0.075, 0.02);
    this.playTone(base * 1.25, 0.08, 'square', 0.075, 0.075);
    this.playTone(base * 1.5, 0.13, 'triangle', 0.09, 0.13);
  }

  playStart() {
    const notes = [392.0, 523.25, 659.25, 783.99];
    notes.forEach((n, i) => {
      this.playTone(n, 0.09, 'square', 0.065, i * 0.065);
    });
  }

  playGameOver() {
    this.playCrunchNoise(0.18, 0.16, 0);
    const notes = [392.0, 349.23, 311.13, 261.63, 196.0];
    notes.forEach((n, i) => {
      this.playTone(n, 0.16, 'sawtooth', 0.07, i * 0.11, n * 0.94);
    });
  }

  playNewRecord() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.08, 0.16, 0.24, 0.36, 0.45];
    const durs = [0.08, 0.08, 0.08, 0.12, 0.08, 0.26];
    notes.forEach((n, i) => {
      this.playTone(n, durs[i], 'square', 0.075, delays[i]);
      this.playTone(n / 2, durs[i], 'triangle', 0.06, delays[i]);
    });
  }

  startMusic() {
    if (!this.musicEnabled || this.musicTimer) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Upbeat 32-bit arcade chiptune loop (16-step pattern in C major / playful chocolate factory vibe)
    const melody = [
      523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
      440.00, 0, 523.25, 659.25, 587.33, 0, 493.88, 0,
      523.25, 0, 659.25, 783.99, 880.00, 0, 783.99, 659.25,
      587.33, 659.25, 523.25, 0, 392.00, 0, 0, 0,
    ];
    const bass = [
      130.81, 0, 196.00, 0, 130.81, 0, 196.00, 0,
      110.00, 0, 164.81, 0, 146.83, 0, 196.00, 0,
      130.81, 0, 196.00, 0, 174.61, 0, 130.81, 0,
      146.83, 0, 196.00, 0, 130.81, 0, 196.00, 0,
    ];

    const stepMs = 170;
    this.musicTimer = setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.musicStep % melody.length;
      const mFreq = melody[idx];
      const bFreq = bass[idx];
      const now = this.ctx.currentTime;

      if (mFreq > 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(mFreq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.024, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      }

      if (bFreq > 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bFreq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
      }

      this.musicStep++;
    }, stepMs);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

window.RetroAudio = RetroAudio;
