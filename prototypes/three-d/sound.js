// PROTOTYPE: the recorded sounds. What has no file, or does not load, keeps its made-up sound.
import { NightAudio } from './rules.js';

const MUSIC = 0.35; // of the effects, which have the same loudness
const CROSSFADE = 1.5;
const MUTED = 'feastables_snake_muted';
const other = { bite: 'bite-2', 'bite-2': 'bite' };

export class FileAudio extends NightAudio {
  constructor({ names, loops }) {
    super();
    this.loops = loops;
    this.buffers = {};
    this.playing = {};
    this.wanted = false; // whether the game wants music now
    try {
      this.muted = localStorage.getItem(MUTED) === 'true';
      this.musicEnabled = localStorage.getItem('feastables_snake_music') !== 'false';
    } catch { this.muted = false; }
    this.sfxEnabled = !this.muted;
    // Decodes before the first touch, which only the playing has to wait for.
    const decoder = new OfflineAudioContext(2, 1, 44100);
    this.ready = Promise.all([...names, ...Object.keys(loops)].map(async (name) => {
      try {
        const file = await fetch(`${name}.mp3`);
        if (!file.ok) throw new Error(file.status);
        this.buffers[name] = await decoder.decodeAudioData(await file.arrayBuffer());
        if (loops[name]) this._music();
      } catch (error) { console.warn(`no sound: ${name}`, error); }
    }));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.ctx?.suspend(); else if (this.ctx) this.ensureContext();
    });
  }

  ensureContext() {
    super.ensureContext();
    if (this.ctx && !this.out) {
      this.out = new GainNode(this.ctx, { gain: this.muted ? 0 : 1 });
      this.music = new GainNode(this.ctx, { gain: 0 });
      this.music.connect(this.out).connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); // iPhones also say "interrupted"
    return this.ctx;
  }

  play(name, { rate = 1, volume = 1, delay = 0 } = {}) {
    const buffer = this.buffers[name];
    if (!buffer) return false;
    if (this.muted || !this.ensureContext()) return true;
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
    source.connect(new GainNode(this.ctx, { gain: volume })).connect(this.out);
    source.start(this.ctx.currentTime + delay);
    return true;
  }

  playEat(flavor) {
    const bite = Math.random() < 0.5 ? 'bite' : 'bite-2';
    if (!this.play(bite, { rate: 0.92 + Math.random() * 0.16 })) { super.playEat(flavor); return; }
    // Without break.mp3 the other bite stands in for it, lower.
    if (!this.play('break', { delay: 0.06, volume: 0.8 })) this.play(other[bite], { delay: 0.06, volume: 0.5, rate: 0.72 });
  }
  burp() { if (!this.play('burp', { delay: 0.35 })) super.burp(); }
  yuck() { if (!this.play('yuck')) super.yuck(); }
  owl(volume = 0.9) { if (!this.play('owl', { volume })) super.owl(); }
  dusk() { [392, 330, 262].forEach((note, i) => this.playTone(note, 0.3, 'triangle', 0.1, i * 0.16)); }

  setMuted(muted) {
    this.muted = muted;
    this.sfxEnabled = !muted;
    try { localStorage.setItem(MUTED, String(muted)); } catch { /* it is not kept */ }
    this.ensureContext();
    this._to(this.out.gain, muted ? 0 : 1, 0.05);
  }
  setMusic(on) {
    this.musicEnabled = on;
    try { localStorage.setItem('feastables_snake_music', String(on)); } catch { /* it is not kept */ }
    this._music();
  }

  get night() { return this.isNight; }
  set night(night) {
    if (this.isNight === night) return;
    this.isNight = night;
    if (night) this._restart('night');
    this._music(CROSSFADE);
  }
  startMusic({ fresh = false } = {}) {
    this.wanted = true;
    this.ensureContext();
    if (fresh) this._restart('day');
    this._music();
  }
  stopMusic() {
    this.wanted = false;
    this._music();
  }

  _to(gain, value, seconds) {
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(value, now + seconds);
  }
  _restart(name) {
    const old = this.playing[name];
    if (!old) return;
    this._to(old.gain.gain, 0, 0.1);
    old.source.stop(this.ctx.currentTime + 0.15);
    delete this.playing[name];
  }
  // Both loops go on all the time, and only how loud they are changes.
  _music(seconds = 0.3) {
    if (!this.music) return;
    for (const [name, { start, length }] of Object.entries(this.loops)) {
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
      this._to(this.playing[name].gain.gain, (name === 'night') === Boolean(this.isNight) ? 1 : 0, seconds);
    }
    this._to(this.music.gain, this.wanted && this.musicEnabled ? MUSIC : 0, 0.3);
  }
}
