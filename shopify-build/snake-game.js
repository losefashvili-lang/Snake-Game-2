/* ---- audio.js ---- */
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

/* ---- game.js ---- */
// 32-Bit High-Quality Chocolate Snake Game Engine

const FLAVORS = [
  {
    id: 'milk',
    nameKa: 'რძიანი შოკოლადი',
    spritePath: (window.SNAKE_ASSETS && window.SNAKE_ASSETS.milk) || 'assets/sprites/milk.png',
    accent: '#ef3f8d',
    glow: 'rgba(239, 63, 141, 0.35)',
    crumbs: ['#5a2b13', '#7c4020', '#ef3f8d', '#ff9ec7'],
  },
  {
    id: 'peanut',
    nameKa: 'არაქისის კარაქი',
    spritePath: (window.SNAKE_ASSETS && window.SNAKE_ASSETS.peanut) || 'assets/sprites/peanut.png',
    accent: '#ff6a13',
    glow: 'rgba(255, 106, 19, 0.35)',
    crumbs: ['#5a2b13', '#c97b32', '#ff6a13', '#ffbe6b'],
  },
  {
    id: 'white',
    nameKa: 'თეთრი შოკოლადი',
    spritePath: (window.SNAKE_ASSETS && window.SNAKE_ASSETS.white) || 'assets/sprites/white.png',
    accent: '#3e2723',
    glow: 'rgba(255, 250, 235, 0.65)',
    crumbs: ['#fff7e1', '#e8d8b5', '#2d1a12', '#5a3a29'],
  },
  {
    id: 'crunch',
    nameKa: 'ხრაშუნა რძიანი',
    spritePath: (window.SNAKE_ASSETS && window.SNAKE_ASSETS.crunch) || 'assets/sprites/crunch.png',
    accent: '#e62e2d',
    glow: 'rgba(230, 46, 45, 0.35)',
    crumbs: ['#5a2b13', '#e62e2d', '#f5d491', '#8a4c28'],
  },
];

const DIFFICULTY_CONFIG = {
  easy: { labelKa: 'მარტივი', stepMs: 155, pointsPerBar: 5 },
  medium: { labelKa: 'საშუალო', stepMs: 112, pointsPerBar: 10 },
  hard: { labelKa: 'რთული', stepMs: 76, pointsPerBar: 15 },
};

const DIR_VECTORS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const CLOCKWISE = { UP: 'RIGHT', RIGHT: 'DOWN', DOWN: 'LEFT', LEFT: 'UP' };

const OPPOSITE_DIR = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

class ChocolateSnakeGame {
  // The rules below, as the leaderboard knows them. A change to how the game
  // plays needs a new version there first. It is said here and not in the page,
  // so that an old copy of this file cannot pass for a new one.
  static RULES = 'snake-1';

  constructor(canvas, audio, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.callbacks = callbacks;

    this.gridSize = 18;
    this.difficulty = 'medium';
    this.state = 'idle'; // idle | running | paused | gameover

    this.snake = [];
    this.prevSnake = [];
    this.direction = 'RIGHT';
    this.inputQueue = [];

    this.score = 0;
    this.barsEaten = 0;

    // Shuffled bag of 4 Feastables flavors
    this.flavorBag = [];
    this.food = null; // { x, y, flavorIndex }

    // Visual effects
    this.particles = [];
    this.popups = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.eatPulse = 0;

    // Timing
    this.lastFrameTime = 0;
    this.accumulator = 0;
    this.elapsedTime = 0;
    this.rafId = null;

    // Preload Feastables bar sprites
    this.sprites = {};
    this._loadSprites();

    this.resize();
    this._initIdlePreview();
    this._startLoop();
  }

  _loadSprites() {
    FLAVORS.forEach((flavor) => {
      const img = new Image();
      img.src = flavor.spritePath;
      this.sprites[flavor.id] = img;
    });
  }

  resize() {
    const parent = this.canvas.parentElement;
    const size = Math.max(260, Math.floor(Math.min(parent.clientWidth, parent.clientHeight || parent.clientWidth)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.boardPx = size;
    this.cellPx = size / this.gridSize;
    this.canvas.width = Math.floor(size * dpr);
    this.canvas.height = Math.floor(size * dpr);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setDifficulty(diff) {
    if (DIFFICULTY_CONFIG[diff]) {
      this.difficulty = diff;
    }
  }

  getStepMs() {
    return DIFFICULTY_CONFIG[this.difficulty].stepMs;
  }

  getPointsPerBar() {
    return DIFFICULTY_CONFIG[this.difficulty].pointsPerBar;
  }

  _initIdlePreview() {
    const midY = Math.floor(this.gridSize / 2);
    this.snake = [
      { x: 9, y: midY },
      { x: 8, y: midY },
      { x: 7, y: midY },
      { x: 6, y: midY },
    ];
    this.prevSnake = this.snake.map((s) => ({ ...s }));
    this.direction = 'RIGHT';
    this.inputQueue = [];
    this.flavorBag = [];
    this.food = { x: 13, y: midY, flavorIndex: 0 };
  }

  // `run` is the leaderboard's: chance comes from it, and it hears of every step.
  start(run) {
    this.run = run;
    const midY = Math.floor(this.gridSize / 2);
    this.snake = [
      { x: 6, y: midY },
      { x: 5, y: midY },
      { x: 4, y: midY },
    ];
    this.prevSnake = this.snake.map((s) => ({ ...s }));
    this.direction = 'RIGHT';
    this.inputQueue = [];
    this.score = 0;
    this.barsEaten = 0;
    this.particles = [];
    this.popups = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.eatPulse = 0;
    this.accumulator = 0;
    this.flavorBag = [];
    this._spawnFood();

    this.state = 'running';
    this.audio.playStart();
    if (this.callbacks.onScoreChange) {
      this.callbacks.onScoreChange(this.score, this.barsEaten, FLAVORS[this.food.flavorIndex]);
    }
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(this.state);
    }
  }

  togglePause() {
    if (this.state === 'running') {
      this.state = 'paused';
      this.audio.playClick();
      if (this.callbacks.onStateChange) this.callbacks.onStateChange(this.state);
    } else if (this.state === 'paused') {
      this.state = 'running';
      this.lastFrameTime = performance.now();
      this.audio.playClick();
      if (this.callbacks.onStateChange) this.callbacks.onStateChange(this.state);
    }
  }

  setIdle() {
    this.state = 'idle';
    this._initIdlePreview();
    if (this.callbacks.onStateChange) this.callbacks.onStateChange(this.state);
  }

  queueDirection(newDir) {
    if (this.state !== 'running') return;
    if (!DIR_VECTORS[newDir]) return;

    const lastPlanned = this.inputQueue.length > 0
      ? this.inputQueue[this.inputQueue.length - 1]
      : this.direction;

    if (newDir === lastPlanned || OPPOSITE_DIR[lastPlanned] === newDir) {
      return;
    }

    if (this.inputQueue.length < 2) {
      this.inputQueue.push(newDir);
      this.audio.playTurn();
    }
  }

  _nextFlavorIndex() {
    if (this.flavorBag.length === 0) {
      // Shuffled bag of all 4 flavors so they appear one by one in random order
      this.flavorBag = [0, 1, 2, 3];
      for (let i = this.flavorBag.length - 1; i > 0; i--) {
        const j = Math.floor(this.run.random() * (i + 1));
        [this.flavorBag[i], this.flavorBag[j]] = [this.flavorBag[j], this.flavorBag[i]];
      }
    }
    return this.flavorBag.pop();
  }

  _spawnFood() {
    const occupied = new Set(this.snake.map((s) => `${s.x},${s.y}`));
    const freeCells = [];
    for (let y = 0; y < this.gridSize; y++) {
      for (let x = 0; x < this.gridSize; x++) {
        if (!occupied.has(`${x},${y}`)) {
          freeCells.push({ x, y });
        }
      }
    }

    if (freeCells.length === 0) {
      // Player filled the entire board — legendary win!
      this._triggerGameOver(true);
      return;
    }

    const chosen = freeCells[Math.floor(this.run.random() * freeCells.length)];
    const flavorIndex = this._nextFlavorIndex();
    this.food = { x: chosen.x, y: chosen.y, flavorIndex };
  }

  _step() {
    let turn; // 1 clockwise, 0 the other way, undefined for no turn
    if (this.inputQueue.length > 0) {
      const next = this.inputQueue.shift();
      turn = CLOCKWISE[this.direction] === next ? 1 : 0;
      this.direction = next;
    }
    this.run.step(turn);

    // Snapshot previous positions for smooth 60fps interpolation
    this.prevSnake = this.snake.map((s) => ({ ...s }));

    const vec = DIR_VECTORS[this.direction];
    const head = this.snake[0];
    const nextHead = { x: head.x + vec.x, y: head.y + vec.y };

    // Classic wall collision check
    if (
      nextHead.x < 0 ||
      nextHead.x >= this.gridSize ||
      nextHead.y < 0 ||
      nextHead.y >= this.gridSize
    ) {
      this._triggerGameOver(false);
      return;
    }

    const willEat = this.food && nextHead.x === this.food.x && nextHead.y === this.food.y;

    // Self collision check (ignore tail tip if not growing this tick)
    const bodyLimit = willEat ? this.snake.length : this.snake.length - 1;
    for (let i = 0; i < bodyLimit; i++) {
      if (this.snake[i].x === nextHead.x && this.snake[i].y === nextHead.y) {
        this._triggerGameOver(false);
        return;
      }
    }

    // Advance snake
    this.snake.unshift(nextHead);

    if (willEat) {
      // Points depend on difficulty: Easy +5, Medium +10, Hard +15; grow by 1 segment
      const eatenFlavorIdx = this.food.flavorIndex;
      const eatenFlavor = FLAVORS[eatenFlavorIdx];
      const points = this.getPointsPerBar();
      this.score += points;
      this.barsEaten += 1;
      this.eatPulse = 1.0;

      // Duplicate tail in prevSnake so growth interpolates smoothly
      this.prevSnake.push({ ...this.prevSnake[this.prevSnake.length - 1] });

      this.audio.playEat(eatenFlavorIdx);
      this._spawnEatEffects(nextHead.x, nextHead.y, eatenFlavor, points);
      this._triggerShake(0.11, 3.2);

      this._spawnFood();
      if (this.callbacks.onScoreChange && this.food) {
        this.callbacks.onScoreChange(this.score, this.barsEaten, FLAVORS[this.food.flavorIndex]);
      }
    } else {
      this.snake.pop();
    }
  }

  _triggerGameOver(boardCleared = false) {
    this.state = 'gameover';
    this.audio.playGameOver();
    this._triggerShake(0.32, 9.5);

    // Chocolate shatter particles from head
    if (this.snake.length > 0) {
      const h = this.snake[0];
      const cx = (h.x + 0.5) * this.cellPx;
      const cy = (h.y + 0.5) * this.cellPx;
      const colors = ['#4a2310', '#6b3519', '#9a5a32', '#2d1306', '#ff6a13'];
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.4;
        const speed = 70 + Math.random() * 170;
        this.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          size: 3 + Math.random() * 5,
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.9,
          gravity: 340,
        });
      }
    }

    if (this.callbacks.onGameOver) {
      this.callbacks.onGameOver({
        score: this.score,
        barsEaten: this.barsEaten,
        difficulty: this.difficulty,
        boardCleared,
      });
    }
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(this.state);
    }
  }

  _spawnEatEffects(gx, gy, flavor, points = 10) {
    const cx = (gx + 0.5) * this.cellPx;
    const cy = (gy + 0.5) * this.cellPx;

    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 130;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 3 + Math.random() * 4.5,
        color: flavor.crumbs[Math.floor(Math.random() * flavor.crumbs.length)],
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
        gravity: 260,
      });
    }

    this.popups.push({
      x: cx,
      y: cy - this.cellPx * 0.25,
      text: `+${points}`,
      color: flavor.accent === '#3e2723' ? '#ffffff' : '#fff8e7',
      outline: '#3a1a0a',
      life: 0.72,
      maxLife: 0.72,
    });
  }

  _triggerShake(duration, intensity) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  _startLoop() {
    this.lastFrameTime = performance.now();
    const loop = (now) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      const dt = Math.min(rawDt, 0.1);
      this.lastFrameTime = now;
      this.elapsedTime += dt;

      this._update(dt);
      this._render();

      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  _update(dt) {
    if (this.state === 'running') {
      const stepMs = this.getStepMs();
      this.accumulator += dt * 1000;
      let steps = 0;
      while (this.accumulator >= stepMs && steps < 3 && this.state === 'running') {
        this._step();
        this.accumulator -= stepMs;
        steps++;
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // Update popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y -= 36 * dt;
    }

    // Decay screen shake & eat pulse
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }
    if (this.eatPulse > 0) {
      this.eatPulse = Math.max(0, this.eatPulse - dt * 4.5);
    }
  }

  _render() {
    const ctx = this.ctx;
    const size = this.boardPx;
    const cell = this.cellPx;

    ctx.save();

    // Screen shake transform
    if (this.shakeTime > 0) {
      const mag = this.shakeIntensity * (this.shakeTime / 0.32);
      const sx = (Math.random() - 0.5) * 2 * mag;
      const sy = (Math.random() - 0.5) * 2 * mag;
      ctx.translate(sx, sy);
    }

    // 1. Background #c8e8f9 with crisp subtle 32-bit checkerboard
    ctx.fillStyle = '#c8e8f9';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#bce2f7';
    for (let y = 0; y < this.gridSize; y++) {
      for (let x = 0; x < this.gridSize; x++) {
        if ((x + y) % 2 === 1) {
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    // Subtle inner pixel vignette around classic walls
    ctx.strokeStyle = 'rgba(74, 35, 16, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);

    // 2. Render Feastables Chocolate Bar collectible
    if (this.food) {
      this._renderFood(ctx, cell);
    }

    // 3. Render 32-bit Chocolate Snake
    const alpha = this.state === 'running'
      ? Math.min(1, this.accumulator / this.getStepMs())
      : 1;
    this._renderChocolateSnake(ctx, cell, alpha);

    // 4. Render Particles
    for (const p of this.particles) {
      const opacity = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = opacity;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), Math.round(p.size), Math.round(p.size));
    }
    ctx.globalAlpha = 1;

    // 5. Render Floating +10 Popups
    for (const pop of this.popups) {
      const opacity = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.font = `bold ${Math.round(cell * 0.62)}px "SS GEO HAKUNA", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = pop.outline;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }

  _renderFood(ctx, cell) {
    const { x, y, flavorIndex } = this.food;
    const flavor = FLAVORS[flavorIndex];
    const sprite = this.sprites[flavor.id];

    const cx = (x + 0.5) * cell;
    const cy = (y + 0.5) * cell;
    const bob = Math.sin(this.elapsedTime * 5.2) * (cell * 0.08);
    const tilt = Math.sin(this.elapsedTime * 3.1) * 0.07;

    // Soft ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(42, 22, 10, 0.22)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + cell * 0.36, cell * 0.36, cell * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle flavor aura ring
    const pulse = 0.85 + Math.sin(this.elapsedTime * 6) * 0.15;
    ctx.fillStyle = flavor.glow;
    ctx.beginPath();
    ctx.arc(cx, cy + bob, cell * 0.48 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Draw Feastables chocolate bar sprite
    const drawSize = cell * 1.42;
    ctx.translate(cx, cy + bob);
    ctx.rotate(tilt);

    if (sprite && sprite.complete && sprite.naturalWidth > 0) {
      ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    } else {
      // Fallback mini chocolate bar if image hasn't finished loading
      ctx.fillStyle = '#00a8e8';
      ctx.fillRect(-cell * 0.38, -cell * 0.22, cell * 0.76, cell * 0.44);
      ctx.fillStyle = flavor.accent;
      ctx.fillRect(-cell * 0.38, -cell * 0.22, cell * 0.12, cell * 0.44);
      ctx.fillRect(cell * 0.26, -cell * 0.22, cell * 0.12, cell * 0.44);
    }

    // Tiny retro 32-bit sparkle glint
    const sparklePhase = (this.elapsedTime * 2.5) % 1;
    if (sparklePhase < 0.6) {
      const s = Math.sin((sparklePhase / 0.6) * Math.PI) * (cell * 0.16);
      const sx = cell * 0.28;
      const sy = -cell * 0.28;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - s, sy - 1.2, s * 2, 2.4);
      ctx.fillRect(sx - 1.2, sy - s, 2.4, s * 2);
    }

    ctx.restore();
  }

  _getInterpolatedPoints(cell, alpha) {
    const pts = [];
    for (let i = 0; i < this.snake.length; i++) {
      const cur = this.snake[i];
      const prev = this.prevSnake[i] || cur;
      const ix = prev.x + (cur.x - prev.x) * alpha;
      const iy = prev.y + (cur.y - prev.y) * alpha;
      pts.push({
        x: (ix + 0.5) * cell,
        y: (iy + 0.5) * cell,
      });
    }
    return pts;
  }

  _renderChocolateSnake(ctx, cell, alpha) {
    if (this.snake.length === 0) return;
    const pts = this._getInterpolatedPoints(cell, alpha);
    const bodyThick = cell * 0.84;

    // Pass 1: Soft chocolate drop shadow beneath entire snake
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(42, 18, 6, 0.22)';
    ctx.lineWidth = bodyThick * 0.96;
    ctx.beginPath();
    ctx.moveTo(pts[0].x + 2, pts[0].y + 4);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x + 2, pts[i].y + 4);
    }
    ctx.stroke();
    ctx.restore();

    // Pass 2: Seamless melted-chocolate underbody connector (outer cocoa outline + rich milk chocolate core)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = '#2a1004';
    ctx.lineWidth = bodyThick + 3;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#532610';
    ctx.lineWidth = bodyThick - 1;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
    ctx.restore();

    // Pass 3: 32-bit Molded Chocolate Bar Segments (tail to neck)
    for (let i = pts.length - 1; i >= 1; i--) {
      const p = pts[i];
      const isTail = i === pts.length - 1;
      const scale = isTail ? 0.72 : (1 - (i / Math.max(pts.length * 4, 16)) * 0.08);
      const segSize = cell * 0.82 * scale;
      this._drawChocolateSegment(ctx, p.x, p.y, segSize, isTail, i);
    }

    // Pass 4: Expressive 32-bit Chocolate Head
    const head = pts[0];
    const neck = pts[1] || { x: head.x - cell, y: head.y };
    const headAngle = Math.atan2(head.y - neck.y, head.x - neck.x);
    this._drawChocolateHead(ctx, head.x, head.y, cell, headAngle);
  }

  _drawChocolateSegment(ctx, cx, cy, size, isTail, idx) {
    const half = size / 2;
    const r = Math.max(3, size * 0.22);

    ctx.save();
    ctx.translate(cx, cy);

    // Outer dark cocoa rounded chocolate piece
    this._roundRectPath(ctx, -half, -half, size, size, r);
    const grad = ctx.createLinearGradient(-half, -half, half, half);
    grad.addColorStop(0, '#783f20');
    grad.addColorStop(0.45, '#592912');
    grad.addColorStop(1, '#361607');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#260e03';
    ctx.stroke();

    if (!isTail) {
      // Classic embossed chocolate bar pillow bevel (32-bit retro high-res detail)
      const inset = size * 0.17;
      const inner = size - inset * 2;
      const ir = Math.max(2, inner * 0.18);

      // Top-left bright cocoa bevel
      ctx.strokeStyle = 'rgba(176, 112, 68, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-half + inset, half - inset);
      ctx.lineTo(-half + inset, -half + inset);
      ctx.lineTo(half - inset, -half + inset);
      ctx.stroke();

      // Bottom-right deep chocolate bevel
      ctx.strokeStyle = 'rgba(30, 10, 2, 0.65)';
      ctx.beginPath();
      ctx.moveTo(half - inset, -half + inset);
      ctx.lineTo(half - inset, half - inset);
      ctx.lineTo(-half + inset, half - inset);
      ctx.stroke();

      // Inner molded chocolate plateau
      this._roundRectPath(ctx, -inner / 2, -inner / 2, inner, inner, ir);
      ctx.fillStyle = idx % 2 === 0 ? '#653117' : '#5e2c14';
      ctx.fill();

      // Glossy tempered chocolate specular highlight
      ctx.fillStyle = 'rgba(232, 178, 134, 0.42)';
      ctx.fillRect(-inner * 0.34, -inner * 0.34, inner * 0.28, Math.max(2, inner * 0.14));
      ctx.fillRect(-inner * 0.34, -inner * 0.34, Math.max(2, inner * 0.14), inner * 0.28);
    } else {
      // Glossy dot on tapered tail tip
      ctx.fillStyle = 'rgba(220, 160, 112, 0.38)';
      ctx.beginPath();
      ctx.arc(-half * 0.22, -half * 0.22, size * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawChocolateHead(ctx, cx, cy, cell, angle) {
    const pulseScale = 1 + this.eatPulse * 0.13;
    const w = cell * 0.96 * pulseScale;
    const h = cell * 0.92 * pulseScale;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Cute flickering tongue when close to a Feastables bar
    if (this.food && this.state === 'running') {
      const fx = (this.food.x + 0.5) * cell;
      const fy = (this.food.y + 0.5) * cell;
      const dist = Math.hypot(fx - cx, fy - cy);
      if (dist < cell * 3.8 && Math.sin(this.elapsedTime * 18) > -0.2) {
        const tongueLen = cell * (0.28 + Math.sin(this.elapsedTime * 22) * 0.08);
        ctx.strokeStyle = '#ff3b6b';
        ctx.lineWidth = Math.max(2, cell * 0.085);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.44, 0);
        ctx.lineTo(w * 0.44 + tongueLen, 0);
        ctx.lineTo(w * 0.44 + tongueLen + cell * 0.1, -cell * 0.09);
        ctx.moveTo(w * 0.44 + tongueLen, 0);
        ctx.lineTo(w * 0.44 + tongueLen + cell * 0.1, cell * 0.09);
        ctx.stroke();
      }
    }

    // Sculpted glossy chocolate head
    this._roundRectPath(ctx, -w / 2, -h / 2, w, h, h * 0.38);
    const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    grad.addColorStop(0, '#854724');
    grad.addColorStop(0.5, '#5d2b13');
    grad.addColorStop(1, '#341507');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#240d03';
    ctx.stroke();

    // Glossy forehead sheen (32-bit chocolate highlight)
    ctx.fillStyle = 'rgba(240, 190, 148, 0.36)';
    this._roundRectPath(ctx, -w * 0.28, -h * 0.34, w * 0.46, h * 0.18, 4);
    ctx.fill();

    // Eyes (blink periodically, pupils look slightly toward food)
    const isBlinking = (this.elapsedTime % 4.2) > 4.08 && this.state !== 'gameover';
    const eyeX = w * 0.16;
    const eyeY = h * 0.24;
    const eyeR = Math.max(3.2, cell * 0.155);

    let lookX = 0.8;
    let lookY = 0;
    if (this.food) {
      const fx = (this.food.x + 0.5) * cell;
      const fy = (this.food.y + 0.5) * cell;
      const worldAngle = Math.atan2(fy - cy, fx - cx) - angle;
      lookX = Math.cos(worldAngle) * (eyeR * 0.32);
      lookY = Math.sin(worldAngle) * (eyeR * 0.32);
    }

    [-eyeY, eyeY].forEach((ey) => {
      if (this.state === 'gameover') {
        // Classic retro X_X eyes on წაგება
        ctx.strokeStyle = '#fff5e4';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        const s = eyeR * 0.72;
        ctx.beginPath();
        ctx.moveTo(eyeX - s, ey - s);
        ctx.lineTo(eyeX + s, ey + s);
        ctx.moveTo(eyeX + s, ey - s);
        ctx.lineTo(eyeX - s, ey + s);
        ctx.stroke();
      } else if (isBlinking) {
        ctx.strokeStyle = '#240d03';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(eyeX - eyeR * 0.7, ey);
        ctx.lineTo(eyeX + eyeR * 0.7, ey);
        ctx.stroke();
      } else {
        // White sclera
        ctx.fillStyle = '#fffdf8';
        ctx.beginPath();
        ctx.arc(eyeX, ey, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#240d03';
        ctx.stroke();

        // Dark chocolate pupil
        ctx.fillStyle = '#1b0b04';
        ctx.beginPath();
        ctx.arc(eyeX + lookX, ey + lookY, eyeR * 0.54, 0, Math.PI * 2);
        ctx.fill();

        // Crisp 32-bit catchlight
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(eyeX + lookX - eyeR * 0.18, ey + lookY - eyeR * 0.18, eyeR * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Subtle snout nostrils
    ctx.fillStyle = '#2a1004';
    ctx.beginPath();
    ctx.arc(w * 0.38, -h * 0.1, Math.max(1.2, cell * 0.042), 0, Math.PI * 2);
    ctx.arc(w * 0.38, h * 0.1, Math.max(1.2, cell * 0.042), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}

window.FLAVORS = FLAVORS;
window.DIFFICULTY_CONFIG = DIFFICULTY_CONFIG;
window.ChocolateSnakeGame = ChocolateSnakeGame;

/* ---- app.js ---- */
// App Controller: Georgian UI, HUD, menus & controls

// Without its script the leaderboard is missing, and the game still plays.
window.leaderboard ??= {
  startRun: async () => ({ random: Math.random, step() {}, finish() {} }),
  onPlayer() {},
  mountBoard() {},
  openPlayer() {},
};

(function () {
  const audio = new window.RetroAudio();

  // DOM references
  const canvas = document.getElementById('game-canvas');
  const canvasWrapper = document.getElementById('canvas-wrapper');

  const hudPlayerName = document.getElementById('hud-player-name');
  const hudScore = document.getElementById('hud-score');
  const hudRecord = document.getElementById('hud-record');
  const hudBars = document.getElementById('hud-bars');

  const flavorIcon = document.getElementById('flavor-icon');
  const flavorName = document.getElementById('flavor-name');

  const btnPlayer = document.getElementById('btn-player');
  const btnPause = document.getElementById('btn-pause');
  const btnSfx = document.getElementById('btn-sfx');
  const btnMusic = document.getElementById('btn-music');

  // Overlays
  const overlayStart = document.getElementById('overlay-start');
  const overlayPause = document.getElementById('overlay-pause');
  const overlayGameOver = document.getElementById('overlay-gameover');

  // Start Overlay controls
  const btnStartGame = document.getElementById('btn-start-game');
  const diffButtons = document.querySelectorAll('.diff-btn');

  // Pause Overlay controls
  const btnResume = document.getElementById('btn-resume');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnPauseMenu = document.getElementById('btn-pause-menu');

  // Game Over Overlay controls
  const newRecordBadge = document.getElementById('new-record-badge');
  const gameoverTitle = document.getElementById('gameover-title');
  const goScore = document.getElementById('go-score');
  const goBars = document.getElementById('go-bars');
  const goBest = document.getElementById('go-best');
  const goMessage = document.getElementById('go-message');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnGoMenu = document.getElementById('btn-go-menu');

  const DIFFICULTY_KEY = 'feastables_snake_difficulty_v1';
  let currentDifficulty = loadDifficulty();
  let best = 0; // the player's best score this week

  // Initialize Game Engine
  const game = new window.ChocolateSnakeGame(canvas, audio, {
    onScoreChange(score, barsEaten, nextFlavor) {
      hudScore.textContent = String(score);
      hudBars.textContent = String(barsEaten);
      hudRecord.textContent = String(Math.max(score, best));

      if (nextFlavor) {
        flavorIcon.src = nextFlavor.spritePath;
        flavorName.textContent = nextFlavor.nameKa;
      }
    },
    onStateChange(state) {
      overlayStart.classList.toggle('visible', state === 'idle');
      overlayPause.classList.toggle('visible', state === 'paused');
      overlayGameOver.classList.toggle('visible', state === 'gameover');

      btnPause.disabled = state !== 'running' && state !== 'paused';
      btnPause.textContent = state === 'paused' ? '▶' : '⏸';
    },
    onGameOver({ score, barsEaten, boardCleared }) {
      const bestBefore = best;
      gameoverTitle.textContent = boardCleared ? 'გამარჯვება!' : 'წაგება';
      goScore.textContent = String(score);
      goBars.textContent = String(barsEaten);
      goBest.textContent = String(Math.max(score, best));
      newRecordBadge.classList.add('hidden');

      game.run.finish(score, ({ message }) => {
        goMessage.textContent = message;
        goBest.textContent = String(best);
        if (best > bestBefore) {
          newRecordBadge.classList.remove('hidden');
          setTimeout(() => audio.playNewRecord(), 380);
        }
      });
    },
  });

  // Sync UI Helpers
  function showPlayer(player) {
    hudPlayerName.textContent = player ? player.name : 'მოთამაშე';
    best = player ? player.best : 0;
    hudRecord.textContent = String(best);
  }

  function syncDifficultyUI() {
    diffButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === currentDifficulty);
    });
  }

  function syncAudioUI() {
    btnSfx.classList.toggle('active', audio.sfxEnabled);
    btnSfx.textContent = audio.sfxEnabled ? '🔊' : '🔇';
    btnMusic.classList.toggle('active', audio.musicEnabled);
    btnMusic.textContent = audio.musicEnabled ? '🎵' : '🎶';
  }

  function loadDifficulty() {
    try {
      const saved = localStorage.getItem(DIFFICULTY_KEY);
      if (Object.hasOwn(window.DIFFICULTY_CONFIG, saved)) return saved;
    } catch (_) {}
    return 'medium';
  }

  function saveDifficulty() {
    try {
      localStorage.setItem(DIFFICULTY_KEY, currentDifficulty);
    } catch (_) {}
  }

  // While a new run is on its way, the old game can be neither resumed nor left: the
  // new one would replace whatever the player went on with.
  let starting = false;
  const unlessStarting = (act) => () => { if (!starting) act(); };

  // Start Game Handler
  async function handleStartGame() {
    if (starting) return;
    audio.ensureContext();
    // The run is for this difficulty, whatever is picked while it is on its way.
    const difficulty = currentDifficulty;
    starting = true;
    let run;
    try {
      run = await leaderboard.startRun({ rules: window.ChocolateSnakeGame.RULES, difficulty });
    } finally {
      starting = false;
    }
    if (!run) return; // the player closed the dialog

    if (audio.musicEnabled) {
      audio.startMusic();
    }

    hudScore.textContent = '0';
    hudBars.textContent = '0';
    game.setDifficulty(difficulty);
    game.start(run);
  }

  // Event Listeners
  btnStartGame.addEventListener('click', handleStartGame);
  diffButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playClick();
      currentDifficulty = btn.dataset.diff;
      saveDifficulty();
      syncDifficultyUI();
    });
  });

  btnPlayer.addEventListener('click', () => {
    if (game.state === 'running') game.togglePause();
    leaderboard.openPlayer();
  });

  btnPause.addEventListener('click', unlessStarting(() => game.togglePause()));
  btnResume.addEventListener('click', unlessStarting(() => game.togglePause()));
  btnPauseRestart.addEventListener('click', () => handleStartGame());
  btnPauseMenu.addEventListener('click', unlessStarting(() => {
    audio.playClick();
    game.setIdle();
  }));

  btnPlayAgain.addEventListener('click', () => handleStartGame());
  btnGoMenu.addEventListener('click', unlessStarting(() => {
    audio.playClick();
    game.setIdle();
  }));

  btnSfx.addEventListener('click', () => {
    audio.ensureContext();
    audio.setSfx(!audio.sfxEnabled);
    syncAudioUI();
  });

  btnMusic.addEventListener('click', () => {
    audio.ensureContext();
    audio.setMusic(!audio.musicEnabled);
    syncAudioUI();
  });

  // Keyboard Controls (Arrow keys + WASD + Space/P Pause + Enter Restart)
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    const map = {
      arrowup: 'UP',
      w: 'UP',
      arrowdown: 'DOWN',
      s: 'DOWN',
      arrowleft: 'LEFT',
      a: 'LEFT',
      arrowright: 'RIGHT',
      d: 'RIGHT',
    };

    if (map[key]) {
      e.preventDefault();
      game.queueDirection(map[key]);
      return;
    }

    if (starting) return;

    if (key === 'p' || key === 'escape') {
      if (game.state === 'running' || game.state === 'paused') {
        e.preventDefault();
        game.togglePause();
      }
      return;
    }

    if (key === ' ' || key === 'enter') {
      if (e.target.closest?.('button, a')) return; // the key presses that button
      if (game.state === 'gameover') {
        e.preventDefault();
        handleStartGame();
      } else if (game.state === 'paused') {
        e.preventDefault();
        game.togglePause();
      } else if (game.state === 'idle') {
        e.preventDefault();
        handleStartGame();
      }
    }
  });

  // Touch Swipe Controls on Canvas
  let touchStartX = 0;
  let touchStartY = 0;

  canvasWrapper.addEventListener('touchstart', (e) => {
    if (game.state !== 'running') return;
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  }, { passive: true });

  canvasWrapper.addEventListener('touchmove', (e) => {
    if (game.state !== 'running') return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    const threshold = 22;

    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
      if (Math.abs(dx) > Math.abs(dy)) {
        game.queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
      } else {
        game.queueDirection(dy > 0 ? 'DOWN' : 'UP');
      }
      touchStartX = t.clientX;
      touchStartY = t.clientY;
    }
  }, { passive: true });

  // Mobile D-Pad Buttons
  document.querySelectorAll('.dpad-btn').forEach((btn) => {
    const dir = btn.dataset.dir;
    const trigger = (e) => {
      e.preventDefault();
      game.queueDirection(dir);
    };
    btn.addEventListener('touchstart', trigger, { passive: false });
    btn.addEventListener('mousedown', trigger);
  });

  // Responsive Resize
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => game.resize(), 80);
  });

  // Initial Sync
  leaderboard.onPlayer(showPlayer);
  leaderboard.mountBoard(document.getElementById('board'));
  syncDifficultyUI();
  syncAudioUI();
})();

