// The music and the sounds. An effect without its file, or whose file does not
// load, has a made-up sound instead.
const NAMES = ['bite', 'bite-2', 'burp', 'yuck', 'owl', 'day', 'night'];
// The music goes on past both ends of its loop, because MP3 adds silence at the
// ends of a file. In seconds.
const LOOPS = { day: { start: 0.125, length: 96 }, night: { start: 0.125, length: 40.4 } };
const MUSIC = 0.35; // of the effects, which have the same loudness
const CROSSFADE = 1.5;
const MUTED = 'feastables_snake_muted';
const WITH_MUSIC = 'feastables_snake_music';

const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const remember = (key, value) => { try { localStorage.setItem(key, String(value)); } catch { /* it is not kept */ } };

export class Sound {
  constructor() {
    this.muted = recall(MUTED) === 'true';
    this.withMusic = recall(WITH_MUSIC) !== 'false';
    this.night = false;
    this.wanted = false; // whether the game wants music now
    this.buffers = {};
    this.playing = {};
    this.load();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.ctx?.suspend(); else if (this.ctx) this.wake();
    });
  }

  // Decodes before the first touch, which only the playing has to wait for.
  load() {
    const decoder = new OfflineAudioContext(2, 1, 44100);
    for (const name of NAMES) {
      fetch(`assets/sounds/${name}.mp3`)
        .then((file) => { if (!file.ok) throw new Error(`${file.status}`); return file.arrayBuffer(); })
        .then((bytes) => decoder.decodeAudioData(bytes))
        .then((buffer) => { this.buffers[name] = buffer; if (LOOPS[name]) this.mix(); })
        .catch((error) => console.warn(`no sound: ${name}`, error));
    }
  }

  // Phones allow sound from the first touch on, so this is called in one.
  wake() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = new GainNode(this.ctx, { gain: this.muted ? 0 : 1 });
      this.music = new GainNode(this.ctx, { gain: 0 });
      this.music.connect(this.out).connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); // iPhones also say "interrupted"
  }

  setMuted(muted) {
    this.muted = muted;
    remember(MUTED, muted);
    this.wake();
    this.fade(this.out.gain, muted ? 0 : 1, 0.05);
  }
  setMusic(on) {
    this.withMusic = on;
    remember(WITH_MUSIC, on);
    this.wake();
    this.mix();
  }

  // ---------- effects ----------
  play(name, { rate = 1, volume = 1, delay = 0 } = {}) {
    const buffer = this.buffers[name];
    if (!buffer) return false;
    if (this.muted) return true;
    this.wake();
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
    source.connect(new GainNode(this.ctx, { gain: volume })).connect(this.out);
    source.start(this.ctx.currentTime + delay);
    return true;
  }
  tone(frequency, seconds, type, volume, delay = 0, slideTo = frequency) {
    if (this.muted) return;
    this.wake();
    const at = this.ctx.currentTime + delay;
    const tone = new OscillatorNode(this.ctx, { type, frequency });
    const gain = new GainNode(this.ctx, { gain: 0.001 });
    tone.frequency.setValueAtTime(frequency, at);
    tone.frequency.exponentialRampToValueAtTime(slideTo, at + seconds);
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    tone.connect(gain).connect(this.out);
    tone.start(at);
    tone.stop(at + seconds + 0.02);
  }
  tones(notes, seconds, type, volume, every) {
    notes.forEach((note, i) => this.tone(note, seconds, type, volume, i * every));
  }

  bite() { // one of two, never quite the same, and the other one deep below it for the chocolate that breaks
    const [first, other] = Math.random() < 0.5 ? ['bite', 'bite-2'] : ['bite-2', 'bite'];
    if (!this.play(first, { rate: 0.92 + Math.random() * 0.16 })) return this.tones([523, 659, 784], 0.08, 'square', 0.075, 0.05);
    this.play(other, { delay: 0.06, volume: 0.5, rate: 0.72 });
  }
  burp() { if (!this.play('burp', { delay: 0.35 })) this.tone(120, 0.28, 'sawtooth', 0.13, 0.2, 62); }
  yuck() { if (!this.play('yuck')) this.tone(210, 0.4, 'sawtooth', 0.12, 0, 55); }
  owl(volume = 0.9) { if (!this.play('owl', { volume })) this.tones([390, 420, 390], 0.25, 'sine', 0.2, 0.3); }
  click() { this.tone(580, 0.045, 'square', 0.055, 0, 760); }
  turn() { this.tone(260, 0.025, 'triangle', 0.03, 0, 310); }
  count(last) { this.tone(last ? 880 : 440, last ? 0.35 : 0.12, 'square', 0.07); }
  dusk() { this.tones([392, 330, 262], 0.3, 'triangle', 0.1, 0.16); }
  dawn() { this.tones([523, 659, 784], 0.12, 'triangle', 0.09, 0.09); }
  gameOver() { this.tones([392, 349, 311, 262, 196], 0.16, 'sawtooth', 0.07, 0.11); }
  record() { this.tones([523, 659, 784, 1047, 784, 1047], 0.12, 'square', 0.075, 0.09); }

  // ---------- music ----------
  startMusic({ fresh = false } = {}) {
    this.wanted = true;
    this.wake();
    if (fresh) this.rewind('day');
    this.mix();
  }
  stopMusic() {
    this.wanted = false;
    this.mix();
  }
  setNight(night) {
    if (this.night === night) return;
    this.night = night;
    if (night) this.rewind('night');
    this.mix(CROSSFADE);
  }

  fade(gain, value, seconds) {
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(value, now + seconds);
  }
  rewind(name) {
    const old = this.playing[name];
    if (!old) return;
    this.fade(old.gain.gain, 0, 0.1);
    old.source.stop(this.ctx.currentTime + 0.15);
    delete this.playing[name];
  }
  // Both loops go on all the time, and only how loud they are changes.
  mix(seconds = 0.3) {
    if (!this.ctx) return;
    for (const [name, { start, length }] of Object.entries(LOOPS)) {
      const buffer = this.buffers[name];
      if (!buffer) continue;
      if (!this.playing[name]) {
        if (!this.wanted) continue;
        const source = new AudioBufferSourceNode(this.ctx, { buffer, loop: true, loopStart: start, loopEnd: start + length });
        const gain = new GainNode(this.ctx, { gain: 0 });
        source.connect(gain).connect(this.music);
        source.start(0, start * 2); // where the music itself starts
        this.playing[name] = { source, gain };
      }
      this.fade(this.playing[name].gain.gain, (name === 'night') === this.night ? 1 : 0, seconds);
    }
    this.fade(this.music.gain, this.wanted && this.withMusic ? MUSIC : 0, 0.3);
  }
}
