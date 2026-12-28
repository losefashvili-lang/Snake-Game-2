// The rules of Chocolate Snake, and nothing to see or hear: app.js and scene.js
// listen to what happens here, through the callbacks.

const FLAVORS = [
  { id: 'milk', accent: '#ef3f8d', crumbs: ['#5a2b13', '#7c4020', '#ef3f8d', '#ff9ec7'] },
  { id: 'peanut', accent: '#ff6a13', crumbs: ['#5a2b13', '#c97b32', '#ff6a13', '#ffbe6b'] },
  { id: 'white', accent: '#3e2723', crumbs: ['#fff7e1', '#e8d8b5', '#2d1a12', '#5a3a29'] },
  { id: 'crunch', accent: '#e62e2d', crumbs: ['#5a2b13', '#e62e2d', '#f5d491', '#8a4c28'] },
];

const DIFFICULTY_CONFIG = {
  easy: { stepMs: 155, pointsPerBar: 5 },
  medium: { stepMs: 112, pointsPerBar: 10 },
  hard: { stepMs: 76, pointsPerBar: 15 },
};

// A run goes from day to night and back, and starts with a day.
const DAY_MS = 30000;
const NIGHT_MS = 45000;
const DUSK_MS = 2500; // the end of the day, with a warning
const NIGHT_SPEED = 1.05;
const NIGHT_BARS = 3;
const NIGHT_POINTS = 30; // a bar at night, on every difficulty
const DECOYS = 8;
const DECOY_DISTANCE = 5; // squares from the head at nightfall, at least

const DIR_VECTORS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};
const CLOCKWISE = { UP: 'RIGHT', RIGHT: 'DOWN', DOWN: 'LEFT', LEFT: 'UP' };
const OPPOSITE_DIR = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };

const sameCell = (a) => (b) => a.x === b.x && a.y === b.y;

class ChocolateSnakeGame {
  // The rules below, as the leaderboard knows them. A change to how the game
  // plays needs a new version there first. It is said here and not in the page,
  // so that an old copy of this file cannot pass for a new one.
  static RULES = 'snake-2';

  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.gridSize = 18;
    this.difficulty = 'medium';
    this.state = 'idle'; // idle | paused | running | gameover
    this._reset([9, 8, 7, 6]);
    this.bars = [{ x: 13, y: 9, flavorIndex: 0 }];
  }

  _reset(columns) {
    const y = this.gridSize / 2;
    this.snake = columns.map((x) => ({ x, y }));
    this.prevSnake = this.snake;
    this.direction = 'RIGHT';
    this.inputQueue = [];
    this.bars = []; // { x, y, flavorIndex }
    this.decoys = []; // { x, y }
    this.flavorBag = [];
    this.score = 0;
    this.barsEaten = 0;
    this.nights = 0;
    this.ticks = 0;
    this.night = false;
    this.dusk = false;
    this.accumulator = 0;
  }

  _tell(what, ...details) { this.callbacks[what]?.(...details); }

  _setState(state) {
    this.state = state;
    this._tell('onStateChange', state);
  }

  setDifficulty(difficulty) { this.difficulty = difficulty; }

  // Puts a new run on the board, where it waits for resume(). `run` is the
  // leaderboard's: chance comes from it, and it hears of every step.
  start(run) {
    this.run = run;
    this._reset([6, 5, 4]);
    this._addBar();
    this._setState('paused');
    this._tell('onScoreChange', this.score);
  }
  resume() { if (this.state === 'paused') this._setState('running'); }
  pause() { if (this.state === 'running') this._setState('paused'); }

  queueDirection(direction) {
    if (this.state !== 'running') return;
    const planned = this.inputQueue.at(-1) ?? this.direction;
    if (direction === planned || direction === OPPOSITE_DIR[planned] || this.inputQueue.length === 2) return;
    this.inputQueue.push(direction);
    this._tell('onTurn');
  }

  getStepMs() { return DIFFICULTY_CONFIG[this.difficulty].stepMs / (this.night ? NIGHT_SPEED : 1); }

  // What time it is before this step. It counts steps, so a pause stops it too.
  clock(ticks = this.ticks) {
    const { stepMs } = DIFFICULTY_CONFIG[this.difficulty];
    const day = Math.round(DAY_MS / stepMs);
    const cycle = day + Math.round(NIGHT_MS * NIGHT_SPEED / stepMs);
    const at = ticks % cycle;
    if (at >= day) return { night: true, dusk: false, left: (cycle - at) * stepMs / NIGHT_SPEED, of: NIGHT_MS };
    const left = (day - at) * stepMs;
    return { night: false, dusk: left <= DUSK_MS, left, of: DAY_MS };
  }

  update(seconds) {
    if (this.state !== 'running') return;
    this.accumulator += seconds * 1000;
    for (let steps = 0; steps < 3 && this.state === 'running'; steps++) {
      const stepMs = this.getStepMs();
      if (this.accumulator < stepMs) return;
      this.step();
      this.accumulator -= stepMs;
    }
  }

  _freeCells() { // row by row
    const taken = new Set([...this.snake, ...this.bars, ...this.decoys].map(({ x, y }) => y * this.gridSize + x));
    const cells = [];
    for (let y = 0; y < this.gridSize; y++) {
      for (let x = 0; x < this.gridSize; x++) if (!taken.has(y * this.gridSize + x)) cells.push({ x, y });
    }
    return cells;
  }

  _addBar() {
    const cells = this._freeCells();
    if (cells.length === 0) return; // at night the decoys can fill the last ones
    const cell = cells[Math.floor(this.run.random() * cells.length)];
    this.bars.push({ ...cell, flavorIndex: this._nextFlavor() });
  }

  _nextFlavor() { // from a shuffled bag, so that each comes as often
    if (this.flavorBag.length === 0) {
      this.flavorBag = [0, 1, 2, 3];
      for (let i = 3; i > 0; i--) {
        const j = Math.floor(this.run.random() * (i + 1));
        [this.flavorBag[i], this.flavorBag[j]] = [this.flavorBag[j], this.flavorBag[i]];
      }
    }
    return this.flavorBag.pop();
  }

  _nightfall() {
    this.nights++;
    while (this.bars.length < NIGHT_BARS && this._freeCells().length > 0) this._addBar();
    const [head] = this.snake;
    const cells = this._freeCells()
      .filter(({ x, y }) => Math.max(Math.abs(x - head.x), Math.abs(y - head.y)) >= DECOY_DISTANCE);
    while (this.decoys.length < DECOYS && cells.length > 0) {
      this.decoys.push(...cells.splice(Math.floor(this.run.random() * cells.length), 1));
    }
  }

  // The decoys go, and of the bars the one nearest to the head stays.
  _daybreak() {
    this.decoys = [];
    if (this.bars.length === 0) return this._addBar();
    const [head] = this.snake;
    const far = ({ x, y }) => Math.abs(x - head.x) + Math.abs(y - head.y);
    this.bars = [this.bars.reduce((best, bar) => (far(bar) < far(best) ? bar : best))];
  }

  step() {
    const before = { night: this.night, dusk: this.dusk };
    const { night, dusk } = this.clock();
    if (night && !before.night) this._nightfall();
    if (!night && before.night) this._daybreak();
    Object.assign(this, { night, dusk });
    if (dusk && !before.dusk) this._tell('onDusk');
    if (night !== before.night) this._tell(night ? 'onNight' : 'onDay');
    this.ticks++;

    let turn; // 1 clockwise, 0 the other way, undefined for no turn
    if (this.inputQueue.length > 0) {
      const next = this.inputQueue.shift();
      turn = CLOCKWISE[this.direction] === next ? 1 : 0;
      this.direction = next;
    }
    this.run.step(turn);
    this.prevSnake = [...this.snake]; // to draw what is between two steps

    const [{ x, y }] = this.snake;
    const head = { x: x + DIR_VECTORS[this.direction].x, y: y + DIR_VECTORS[this.direction].y };
    if (Math.min(head.x, head.y) < 0 || Math.max(head.x, head.y) >= this.gridSize) return this._end();
    const bar = this.bars.find(sameCell(head));
    // The tail moves out of the way, unless the snake grows on this step.
    if (this.snake.slice(0, bar ? undefined : -1).some(sameCell(head))) return this._end();

    this.snake.unshift(head);
    if (bar) return this._eat(bar);
    this.snake.pop();
    const decoy = this.decoys.find(sameCell(head));
    if (decoy) this._touch(decoy);
  }

  _eat(bar) {
    const points = this.night ? NIGHT_POINTS : DIFFICULTY_CONFIG[this.difficulty].pointsPerBar;
    this.score += points;
    this.barsEaten++;
    this.prevSnake.push(this.prevSnake.at(-1)); // the new part grows out of the tail
    this.bars = this.bars.filter((other) => other !== bar);
    this._tell('onEat', bar, points);
    this._tell('onScoreChange', this.score);
    if (this.snake.length === this.gridSize ** 2) this._end(true);
    else this._addBar();
  }

  // Costs what two bars give by day. The snake neither grows nor dies.
  _touch(decoy) {
    const lost = DIFFICULTY_CONFIG[this.difficulty].pointsPerBar * 2;
    this.score = Math.max(0, this.score - lost);
    this.decoys = this.decoys.filter((other) => other !== decoy);
    this._tell('onDecoy', decoy, lost);
    this._tell('onScoreChange', this.score);
  }

  _end(boardCleared = false) {
    this._setState('gameover');
    const { score, barsEaten, nights } = this;
    this._tell('onGameOver', { score, barsEaten, nights, boardCleared });
  }
}

window.FLAVORS = FLAVORS;
window.DIFFICULTY_CONFIG = DIFFICULTY_CONFIG;
window.DIR_VECTORS = DIR_VECTORS;
window.ChocolateSnakeGame = ChocolateSnakeGame;
