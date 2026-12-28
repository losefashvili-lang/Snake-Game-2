// PROTOTYPE, throwaway: night, headlights, decoys and the silly snake, on top of the real engine.
{
const $ = (id) => document.getElementById(id);
FLAVORS.forEach((flavor) => { flavor.spritePath = SPRITES[flavor.id]; });

const LIGHTS = {
  A: { circle: 4, beam: 8, spread: 0.42, about: 'Headlights: 4 squares around, and a beam 8 ahead. What we agreed.' },
  B: { circle: 2, beam: 11, spread: 0.36, about: 'Spooky: only 2 squares around, but a long beam 11 ahead.' },
  C: { circle: 5, beam: 0, spread: 0, about: 'Lantern: 5 squares around, and no beam.' },
};
const NIGHT = 15000;
const EVERY = 45000;
const DUSK = 2500;
const DAWN = 900;
const DECOYS = 3;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const JOKES = {
  wall: ['კედელი უფრო მაგარი აღმოჩნდა!', 'კედელი შოკოლადი არ არის!'],
  self: ['საკუთარი კუდი არ იჭმევა!', 'საკუთარ თავს უკბინე!'],
  night: ['სიბნელემ გაჯობა!', 'ღამით ფრთხილად!'],
};

class NightAudio extends RetroAudio {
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

class NightGame extends ChocolateSnakeGame {
  light = LIGHTS.A;
  firstNight = 20000;
  decoys = [];
  bulges = [];
  ticks = 0;
  night = false;
  dusk = false;
  sick = 0;
  shown = 0; // how dark it is on the screen
  beamAngle = 0;
  shade = document.createElement('canvas');

  start(run) {
    Object.assign(this, { decoys: [], bulges: [], ticks: 0, night: false, dusk: false, sick: 0, shown: 0, beamAngle: 0, nights: 0, touched: 0 });
    this.audio.night = false;
    super.start(run);
  }

  // The night clock counts steps, so a pause stops it too.
  clock(ticks) {
    const ms = ticks * this.getStepMs() - this.firstNight;
    const at = ms < 0 ? ms + EVERY : ms % EVERY; // 0 is nightfall
    const night = ms >= 0 && at < NIGHT;
    const toNight = ms < 0 ? -ms : EVERY - at;
    let dark = 0;
    if (night) dark = 1;
    else if (ms >= 0 && at < NIGHT + DAWN) dark = 1 - (at - NIGHT) / DAWN;
    else if (toNight < DUSK) dark = (1 - toNight / DUSK) ** 1.6;
    return { night, dark, dusk: !night && toNight < DUSK, left: night ? NIGHT - at : toNight, of: night ? NIGHT : (ms < 0 ? this.firstNight : EVERY - NIGHT) };
  }

  getPointsPerBar() { return super.getPointsPerBar() * (this.night ? 2 : 1); }

  _spawnFood() { // never on a decoy
    const { snake } = this;
    this.snake = [...snake, ...this.decoys];
    super._spawnFood();
    this.snake = snake;
  }

  _placeDecoys() {
    const [head] = this.snake;
    const taken = [...this.snake, this.food];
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

  _step() {
    const { night, dusk } = this.clock(this.ticks);
    if (dusk && !this.dusk) { this.audio.dusk(); shout('ღამე მოდის...'); }
    if (night && !this.night) { this.nights++; this._placeDecoys(); this.audio.night = true; this.audio.nightfall(); shout(this.say('nightfall')); }
    if (!night && this.night) { this.decoys = []; this.audio.night = false; this.audio.dawn(); shout('გათენდა!'); }
    Object.assign(this, { night, dusk });
    this.ticks++;
    const bars = this.barsEaten;
    super._step();
    if (this.barsEaten > bars) {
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

  say(kind, wall) {
    if (kind === 'nightfall') return 'ორმაგი ქულა! ფრთხილად, ყალბი ფილები!';
    if (kind === 'decoy') return pick(['ფუუ! ყალბი ფილა!', 'ფუ, რა საზიზღრობაა!']);
    return pick(this.night && Math.random() < 0.5 ? JOKES.night : wall ? JOKES.wall : JOKES.self);
  }

  _triggerGameOver(cleared) {
    const [head] = this.snake;
    const { x, y } = DIR_VECTORS[this.direction];
    const wall = [head.x + x, head.y + y].some((at) => at < 0 || at >= this.gridSize);
    this.joke = this.say('death', wall);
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

  _render() {
    const { ctx, boardPx: size, cellPx: cell, shown } = this;
    ctx.save();
    if (this.shakeTime > 0) {
      const by = this.shakeIntensity * (this.shakeTime / 0.32);
      ctx.translate((Math.random() - 0.5) * 2 * by, (Math.random() - 0.5) * 2 * by);
    }
    for (let y = 0; y < this.gridSize; y++) {
      for (let x = 0; x < this.gridSize; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#bce2f7' : '#c8e8f9';
        ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
      }
    }
    this.decoys.forEach((decoy) => this._drawDecoy(ctx, cell, decoy));
    if (this.food) this._renderFood(ctx, cell);
    const alpha = ['running', 'paused'].includes(this.state) ? Math.min(1, this.accumulator / this.getStepMs()) : 1;
    this._renderChocolateSnake(ctx, cell, alpha);
    if (shown > 0) this._drawNight(ctx, size, cell, alpha);

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    for (const pop of this.popups) {
      ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      ctx.font = `${Math.round(cell * (this.night ? 1.1 : 0.85))}px Hakuna, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = pop.outline;
      const x = Math.min(size - cell * 1.5, Math.max(cell * 1.5, pop.x));
      const y = Math.max(cell, pop.y);
      ctx.strokeText(pop.text, x, y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, x, y);
    }
    ctx.restore();
  }

  // All that shows in the dark is drawn on the shade, and the lights cut through it.
  _drawNight(board, size, cell, alpha) {
    const { shade, canvas, shown } = this;
    if (shade.width !== canvas.width) shade.width = shade.height = canvas.width;
    const ctx = shade.getContext('2d');
    const scale = canvas.width / size;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#060819';
    ctx.fillRect(0, 0, size, size);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#4a5aa8';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);

    const points = this._getInterpolatedPoints(cell, alpha);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [width, colour] of [[0.84, '#4a5aa8'], [0.66, '#0b0e28']]) {
      ctx.lineWidth = cell * width;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      points.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.stroke();
    }
    // A bar and a decoy look the same until the light is on them.
    for (const { x, y } of [this.food, ...this.decoys]) {
      const long = cell * (0.3 + 0.16 * Math.sin(this.elapsedTime * 4 + x * 7 + y * 3));
      ctx.fillStyle = '#ffe9a3';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? long * 0.25 : long;
        ctx.lineTo((x + 0.5) * cell + Math.cos(i * Math.PI / 4) * r, (y + 0.5) * cell + Math.sin(i * Math.PI / 4) * r);
      }
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'destination-out';
    const [head] = points;
    this._lights(ctx, cell, head, 1, '0,0,0');
    board.save();
    board.globalAlpha = shown;
    board.setTransform(1, 0, 0, 1, 0, 0);
    board.drawImage(shade, 0, 0);
    board.restore();
    this._lights(board, cell, head, 0.2 * shown, '255,214,90');

    board.save(); // the eyes
    board.globalAlpha = shown;
    board.translate(head.x, head.y);
    board.rotate(this.beamAngle);
    board.shadowColor = '#ffd65a';
    board.shadowBlur = cell * 0.8;
    board.fillStyle = '#fff6c9';
    for (const side of [-1, 1]) {
      board.beginPath();
      board.arc(cell * 0.17, side * cell * 0.23, cell * 0.19, 0, Math.PI * 2);
      board.fill();
    }
    board.restore();
  }

  _lights(ctx, cell, head, strength, colour) {
    const { circle, beam, spread } = this.light;
    const glow = (radius, solid, much) => {
      const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, radius);
      g.addColorStop(0, `rgba(${colour},${much})`);
      g.addColorStop(solid, `rgba(${colour},${much})`);
      g.addColorStop(1, `rgba(${colour},0)`);
      return g;
    };
    const far = (circle + 0.9) * cell;
    ctx.fillStyle = glow(far, 0.8, strength);
    ctx.beginPath();
    ctx.arc(head.x, head.y, far, 0, Math.PI * 2);
    ctx.fill();
    if (!beam) return;
    const reach = (beam + 0.9) * cell;
    for (const part of [1, 0.85, 0.7]) { // soft at the sides
      ctx.fillStyle = glow(reach, 0.75, strength * 0.6);
      ctx.beginPath();
      ctx.moveTo(head.x, head.y);
      ctx.arc(head.x, head.y, reach, this.beamAngle - spread * part, this.beamAngle + spread * part);
      ctx.fill();
    }
  }

  _drawDecoy(ctx, cell, { x, y }) {
    ctx.save();
    ctx.translate((x + 0.5) * cell, (y + 0.5) * cell);
    ctx.rotate(1 + Math.sin(this.elapsedTime * 14 + x) * 0.09);
    this._roundRectPath(ctx, -cell * 0.62, -cell * 0.33, cell * 1.24, cell * 0.66, cell * 0.1);
    ctx.fillStyle = '#7ac943';
    ctx.fill();
    ctx.fillStyle = '#8e3fb8';
    ctx.fillRect(-cell * 0.62, -cell * 0.33, cell * 0.16, cell * 0.66);
    ctx.fillRect(cell * 0.46, -cell * 0.33, cell * 0.16, cell * 0.66);
    ctx.lineWidth = Math.max(1.5, cell * 0.08);
    ctx.strokeStyle = '#1f3d0c';
    ctx.stroke();
    ctx.rotate(-1);
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(side * cell * 0.17, -cell * 0.05, cell * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b0b04';
      ctx.beginPath();
      ctx.arc(side * cell * 0.17 + Math.sin(this.elapsedTime * 3) * cell * 0.07, -cell * 0.05, cell * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawChocolateSegment(ctx, cx, cy, size, isTail, i) {
    const fat = Math.max(0, ...this.bulges.map((at) => 1 - Math.abs(at - i) / 1.4));
    const big = size * (1 + fat * 0.5);
    super._drawChocolateSegment(ctx, cx, cy, big, isTail, i);
    this._green(ctx, cx, cy, big);
  }

  _green(ctx, cx, cy, size) {
    if (!this.sick) return;
    ctx.save();
    ctx.globalAlpha = Math.min(0.6, this.sick);
    ctx.fillStyle = '#6fd126';
    this._roundRectPath(ctx, cx - size / 2, cy - size / 2, size, size, size * 0.25);
    ctx.fill();
    ctx.restore();
  }

  _drawChocolateHead(ctx, cx, cy, cell, angle) {
    const { food } = this;
    if (this.shown > 0.5) this.food = null; // its eyes and tongue would give the real bar away
    super._drawChocolateHead(ctx, cx, cy, cell, angle);
    this.food = food;
    this._green(ctx, cx, cy, cell * 0.96);
    if (this.state !== 'running' || !this._danger()) return;
    ctx.save(); // panic
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(cell * 0.12, side * cell * 0.3, cell * 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b0b04';
      ctx.beginPath();
      ctx.arc(cell * 0.17, side * cell * 0.3, cell * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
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

let quiet;
function shout(text) {
  $('pad').textContent = text;
  clearTimeout(quiet);
  quiet = setTimeout(() => { $('pad').textContent = ''; }, 2200);
}
function showClock({ night, left, of }, dark, state) {
  $('sky').style.opacity = dark * 0.93;
  document.body.classList.toggle('dark', dark > 0.45);
  $('clock').className = night ? 'night' : '';
  $('fill').style.transform = `scaleX(${state === 'idle' ? 1 : Math.min(1, left / of)})`;
  $('when').textContent = `${night ? 'გათენებამდე' : 'ღამემდე'} ${Math.ceil(left / 1000)}`;
}

const audio = new NightAudio();
const game = new NightGame($('canvas'), audio, {
  onScoreChange(score) { $('score').textContent = score; },
  onStateChange(state) { $('pause').disabled = state !== 'running'; },
  onGameOver({ score, barsEaten }) {
    audio.stopMusic();
    setTimeout(() => openMenu('წაგება', game.joke, [['ქულა', score], ['ფილა', barsEaten], ['ღამე', game.nights], ['ყალბი', game.touched]]), 1100);
  },
});
window.nightGame = game;

function openMenu(title, joke, stats) {
  $('title').textContent = title;
  $('joke').textContent = joke ?? '';
  $('joke').hidden = !joke;
  $('logo').hidden = Boolean(stats);
  $('stats').hidden = !stats;
  $('stats').innerHTML = (stats ?? []).map(([name, value]) => `<span><b>${value}</b>${name}</span>`).join('');
  $('resume').hidden = game.state !== 'paused';
  $('start').textContent = game.state === 'idle' ? 'თამაშის დაწყება' : 'თავიდან თამაში';
  $('menu').hidden = false;
}

const chosen = { difficulty: 'medium', light: 'A', first: '20000' };
function choose(group, value) {
  chosen[group] = value;
  for (const button of $(group).children) button.setAttribute('aria-pressed', button.dataset.v === value);
  game.light = LIGHTS[chosen.light];
  $('about').textContent = game.light.about;
}
for (const group of Object.keys(chosen)) {
  $(group).addEventListener('click', ({ target }) => { if (target.dataset.v) choose(group, target.dataset.v); });
  choose(group, chosen[group]);
}

$('start').addEventListener('click', () => {
  audio.ensureContext();
  audio.startMusic();
  $('menu').hidden = true;
  shout('გაუსვი თითი სადაც გინდა');
  game.setDifficulty(chosen.difficulty);
  game.firstNight = Number(chosen.first);
  game.resize();
  game.start({ random: Math.random, step() {}, finish() {} }); // no leaderboard
});

let counting;
function pause() {
  clearInterval(counting);
  $('count').hidden = true;
  if (game.state === 'running') game.togglePause();
  if (game.state !== 'paused') return;
  audio.stopMusic();
  openMenu('პაუზა');
}
function resume() {
  $('menu').hidden = true;
  $('count').hidden = false;
  $('count').textContent = 3;
  clearInterval(counting);
  counting = setInterval(() => {
    const left = $('count').textContent - 1;
    $('count').textContent = left;
    if (left) return audio.playClick();
    clearInterval(counting);
    $('count').hidden = true;
    audio.startMusic();
    game.togglePause();
  }, 700);
}
$('pause').addEventListener('click', pause);
$('resume').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('music').addEventListener('click', () => {
  audio.musicEnabled = !audio.musicEnabled;
  $('music').setAttribute('aria-pressed', audio.musicEnabled);
  if (audio.musicEnabled && game.state === 'running') audio.startMusic(); else audio.stopMusic();
});

// Swipes anywhere on the screen.
let from;
document.addEventListener('touchstart', ({ touches: [t] }) => { from = t; }, { passive: true });
document.addEventListener('touchmove', (event) => {
  if (game.state !== 'running') return;
  event.preventDefault();
  const [t] = event.touches;
  const x = t.clientX - from.clientX;
  const y = t.clientY - from.clientY;
  if (Math.max(Math.abs(x), Math.abs(y)) < 20) return;
  game.queueDirection(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'RIGHT' : 'LEFT') : (y > 0 ? 'DOWN' : 'UP'));
  from = t;
}, { passive: false });
const KEYS = { ArrowUp: 'UP', KeyW: 'UP', ArrowDown: 'DOWN', KeyS: 'DOWN', ArrowLeft: 'LEFT', KeyA: 'LEFT', ArrowRight: 'RIGHT', KeyD: 'RIGHT' };
addEventListener('keydown', (event) => {
  if (game.state !== 'running') return;
  if (KEYS[event.code]) { event.preventDefault(); game.queueDirection(KEYS[event.code]); }
  if (event.code === 'KeyP' || event.code === 'Escape') pause();
});
addEventListener('resize', () => game.resize());
}
