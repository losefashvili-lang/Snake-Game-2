// 32-Bit High-Quality Chocolate Snake Game Engine

const FLAVORS = [
  {
    id: 'milk',
    nameKa: 'რძიანი შოკოლადი',
    spritePath: 'assets/sprites/milk.png',
    accent: '#ef3f8d',
    glow: 'rgba(239, 63, 141, 0.35)',
    crumbs: ['#5a2b13', '#7c4020', '#ef3f8d', '#ff9ec7'],
  },
  {
    id: 'peanut',
    nameKa: 'არაქისის კარაქი',
    spritePath: 'assets/sprites/peanut.png',
    accent: '#ff6a13',
    glow: 'rgba(255, 106, 19, 0.35)',
    crumbs: ['#5a2b13', '#c97b32', '#ff6a13', '#ffbe6b'],
  },
  {
    id: 'white',
    nameKa: 'თეთრი შოკოლადი',
    spritePath: 'assets/sprites/white.png',
    accent: '#3e2723',
    glow: 'rgba(255, 250, 235, 0.65)',
    crumbs: ['#fff7e1', '#e8d8b5', '#2d1a12', '#5a3a29'],
  },
  {
    id: 'crunch',
    nameKa: 'ხრაშუნა რძიანი',
    spritePath: 'assets/sprites/crunch.png',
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
