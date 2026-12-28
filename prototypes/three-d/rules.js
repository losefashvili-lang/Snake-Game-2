// PROTOTYPE, throwaway: how the night plays, and its made-up sounds, on top of the real engine.
const DAY = 30000;
const NIGHT = 45000;
const DUSK = 2500; // the end of the day
const DAWN = 900;
const FASTER = 1.05; // the snake at night
const NIGHT_BARS = 3;
const NIGHT_POINTS = 30; // a bar at night, on every difficulty
const DECOYS = 8;
export const LIGHT = { circle: 4, beam: 8, spread: 0.42 };

export class NightAudio extends RetroAudio {
  constructor() {
    super();
    this.night = false;
    this.musicEnabled = true;
  }
  dusk() { this.owl(); }
  nightfall() {}
  owl() { [0, 0.34, 0.5].forEach((at, i) => this.playTone(i === 1 ? 420 : 390, i === 2 ? 0.45 : 0.2, 'sine', 0.2, at, 330)); }
  yuck() { this.playTone(210, 0.4, 'sawtooth', 0.12, 0, 55); this.playCrunchNoise(0.3, 0.12, 0.05); }
  burp() { this.playTone(120, 0.28, 'sawtooth', 0.13, 0.2, 62); }
  dawn() { [523, 659, 784].forEach((note, i) => this.playTone(note, 0.12, 'triangle', 0.09, i * 0.09)); }
  startMusic() {
    if (!this.musicEnabled || this.musicTimer) return;
    this.ensureContext();
    const day = [523, 0, 659, 784, 659, 0, 587, 523, 440, 0, 523, 659, 587, 0, 494, 0];
    const dayBass = [131, 0, 196, 0, 131, 0, 196, 0, 110, 0, 165, 0, 147, 0, 196, 0];
    const dark = [220, 0, 0, 262, 0, 0, 247, 0, 208, 0, 0, 247, 0, 0, 220, 0];
    const heart = [55, 55, 0, 0, 0, 0, 0, 0, 55, 55, 0, 0, 0, 0, 0, 0];
    const note = (frequency, type, volume) => {
      if (!frequency) return;
      const now = this.ctx.currentTime;
      const tone = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      tone.type = type;
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      tone.connect(gain).connect(this.ctx.destination);
      tone.start(now);
      tone.stop(now + 0.17);
    };
    this.musicTimer = setInterval(() => {
      if (this.ctx?.state !== 'running') return;
      const i = this.musicStep++ % 16;
      note((this.night ? dark : day)[i], this.night ? 'triangle' : 'square', this.night ? 0.06 : 0.024);
      note((this.night ? heart : dayBass)[i], this.night ? 'sine' : 'triangle', this.night ? 0.3 : 0.04);
    }, 170);
  }
}

export class NightGame extends ChocolateSnakeGame {
  bars = [this.food]; // all on the board. The engine's own `food` is the one that this step can eat.
  decoys = [];
  bulges = [];
  ticks = 0;
  night = false;
  dusk = false;
  sick = 0;
  shown = 0; // how dark it is on the screen
  beamAngle = 0;

  start(run) {
    Object.assign(this, { food: null, bars: [], decoys: [], bulges: [], ticks: 0, night: false, dusk: false, sick: 0, shown: 0, beamAngle: 0, nights: 0, touched: 0 });
    this.audio.night = false;
    super.start(run);
  }

  getStepMs() { return super.getStepMs() / (this.night ? FASTER : 1); }

  // The night clock counts steps, so a pause stops it too.
  clock(ticks) {
    const step = super.getStepMs();
    const nightStep = step / FASTER;
    const day = Math.round(DAY / step);
    const cycle = day + Math.round(NIGHT / nightStep);
    const at = ticks % cycle;
    if (at >= day) return { night: true, dusk: false, dark: 1, left: (cycle - at) * nightStep, of: NIGHT };
    const left = (day - at) * step;
    let dark = 0;
    if (left < DUSK) dark = (1 - left / DUSK) ** 1.6;
    else if (ticks >= cycle && at * step < DAWN) dark = 1 - at * step / DAWN;
    return { night: false, dusk: left <= DUSK, dark, left, of: DAY };
  }

  getPointsPerBar() { return this.night ? NIGHT_POINTS : super.getPointsPerBar(); }

  _spawnFood() { // in the place of the bar that was eaten, and never on another one or on a decoy
    const { snake } = this;
    this.bars = this.bars.filter((bar) => bar !== this.food);
    this.snake = [...snake, ...this.bars, ...this.decoys];
    super._spawnFood();
    this.snake = snake;
    this.bars.push(this.food);
  }

  _nightfall() {
    while (this.bars.length < NIGHT_BARS) {
      this.food = null;
      this._spawnFood();
    }
    const [head] = this.snake;
    const taken = [...this.snake, ...this.bars];
    const cells = [];
    for (let y = 0; y < this.gridSize; y++) {
      for (let x = 0; x < this.gridSize; x++) {
        if (Math.max(Math.abs(x - head.x), Math.abs(y - head.y)) >= 5 && !taken.some((c) => c.x === x && c.y === y)) cells.push({ x, y });
      }
    }
    while (this.decoys.length < DECOYS && cells.length) {
      this.decoys.push(...cells.splice(Math.floor(this.run.random() * cells.length), 1));
    }
  }

  // The decoys go, and of the bars the one nearest to the head stays.
  _dawn() {
    const [head] = this.snake;
    const far = (bar) => Math.abs(bar.x - head.x) + Math.abs(bar.y - head.y);
    this.bars = [this.bars.reduce((best, bar) => (far(bar) < far(best) ? bar : best))];
    this.decoys = [];
  }

  _step() {
    const { night, dusk } = this.clock(this.ticks);
    if (dusk && !this.dusk) { this.audio.dusk(); shout('ღამე მოდის...'); }
    if (night && !this.night) { this.nights++; this._nightfall(); this.audio.night = true; this.audio.nightfall(); shout(this.say('nightfall')); }
    if (!night && this.night) { this._dawn(); this.audio.night = false; this.audio.dawn(); shout('გათენდა!'); }
    Object.assign(this, { night, dusk });
    this.ticks++;
    const { x, y } = DIR_VECTORS[this.inputQueue[0] ?? this.direction];
    this.food = this.bars.find((bar) => bar.x === this.snake[0].x + x && bar.y === this.snake[0].y + y) ?? this.bars[0];
    const eaten = this.barsEaten;
    super._step();
    if (this.barsEaten > eaten) {
      this.bulges.push(0);
      if (this.barsEaten % 5 === 0) { this.audio.burp(); shout('ბუუჰ!'); }
    }
    if (this.state !== 'running') return;
    const [head] = this.snake;
    const hit = this.decoys.findIndex((d) => d.x === head.x && d.y === head.y);
    if (hit < 0) return;
    this.decoys.splice(hit, 1);
    this.touched++;
    const lost = DIFFICULTY_CONFIG[this.difficulty].pointsPerBar * 2;
    this.score = Math.max(0, this.score - lost);
    this.sick = 2;
    this.audio.yuck();
    this._spawnEatEffects(head.x, head.y, { crumbs: ['#7ac943', '#3f7d1a', '#b06ad4'], accent: '' }, 0);
    Object.assign(this.popups.at(-1), { text: `−${lost}`, color: '#b8ff7a' });
    this._triggerShake(0.3, 8);
    shout(this.say('decoy'));
    this.callbacks.onScoreChange(this.score, this.barsEaten);
  }

  _triggerGameOver(cleared) {
    this.joke = this.say('death');
    this.audio.night = false;
    super._triggerGameOver(cleared);
  }

  _update(dt) {
    super._update(dt);
    this.sick = Math.max(0, this.sick - dt);
    this.bulges = this.bulges.map((at) => at + dt * 13).filter((at) => at < this.snake.length + 2);
    const now = this.clock(this.ticks + this.accumulator / this.getStepMs());
    if (this.state === 'gameover') this.shown = Math.max(0, this.shown - dt * 2.5); // shows what it was
    else this.shown = this.state === 'idle' ? 0 : now.dark;
    const { x, y } = DIR_VECTORS[this.direction];
    const turn = Math.atan2(y, x) - this.beamAngle;
    this.beamAngle += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 16);
    showClock(now, this.shown, this.state);
  }

  _danger() {
    const [head] = this.snake;
    const { x, y } = DIR_VECTORS[this.direction];
    return [1, 2].some((far) => {
      const at = { x: head.x + x * far, y: head.y + y * far };
      return Math.min(at.x, at.y) < 0 || Math.max(at.x, at.y) >= this.gridSize
        || this.snake.slice(0, -far).some((part) => part.x === at.x && part.y === at.y);
    });
  }
}
