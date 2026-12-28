// The page around the game: the menu, the keys and swipes, and the leaderboard.
import { JOKES } from './jokes.js';
import { Sound } from './sound.js';

const $ = (id) => document.getElementById(id);
const { ChocolateSnakeGame, DIFFICULTY_CONFIG } = window;

// Without its script the leaderboard is missing, and the game still plays.
const leaderboard = window.leaderboard ?? {
  startRun: async () => ({ random: Math.random, step() {}, finish() {} }),
  onPlayer() {},
  mountBoard() {},
  openPlayer() {},
};

const picture = await import('./scene.js').catch((error) => {
  console.error(error); // no 3D on this device, or a file that did not come
  $('title').textContent = 'თამაში ვერ ჩაიტვირთა. განაახლე გვერდი.';
  return null;
});
if (picture) play();

function play() {
  const sound = new Sound();
  let best = 0; // the player's best score this week
  let owlAt = Infinity; // the step at which the owl calls once more
  let starting = false; // a new run is on its way
  let counting; // the timer of the countdown

  const game = new ChocolateSnakeGame({
    onScoreChange(score) { $('hud-score').textContent = score; },
    onStateChange(state) { $('btn-pause').disabled = state !== 'running'; },
    onTurn() { sound.turn(); },
    onEat(bar, points) {
      picture.eat(bar, points);
      sound.bite();
      if (game.barsEaten % 5 > 0) return;
      sound.burp();
      say('ბუუჰ!');
    },
    onDecoy(decoy, lost) {
      picture.touchDecoy(decoy, lost);
      sound.yuck();
      say(joke('decoy'));
    },
    onDusk() {
      sound.dusk();
      say('ღამე მოდის...');
    },
    onNight() {
      sound.setNight(true);
      sound.owl();
      owlAt = Math.random() < 0.5 ? game.ticks + (6000 + Math.random() * 5000) / game.getStepMs() : Infinity;
      say(joke('nightfall'));
    },
    onDay() {
      sound.setNight(false);
      sound.dawn();
      say('გათენდა!');
    },
    onGameOver,
  });

  // ---------- what is on the screen ----------
  let quiet;
  function say(text) {
    $('say').textContent = text;
    clearTimeout(quiet);
    quiet = setTimeout(() => { $('say').textContent = ''; }, 2000);
  }

  // Any line of its kind, but never the same one twice in a row.
  function joke(kind) {
    const key = `feastables_snake_said_${kind}`;
    let last = null;
    try { last = localStorage.getItem(key); } catch { /* it is not kept */ }
    const lines = JOKES[kind].filter((line) => line !== last);
    const line = lines[Math.floor(Math.random() * lines.length)];
    try { localStorage.setItem(key, line); } catch { /* it is not kept */ }
    return line;
  }

  let clockShown;
  function eachFrame() {
    const { night, left, of } = game.clock(game.ticks + game.accumulator / game.getStepMs());
    $('fill').style.transform = `scaleX(${Math.min(1, left / of)})`;
    const seconds = Math.ceil(Math.min(left, of) / 1000);
    const isNight = night && game.state !== 'gameover';
    if (`${seconds} ${isNight}` !== clockShown) {
      clockShown = `${seconds} ${isNight}`;
      $('when').textContent = seconds;
      $('clock').classList.toggle('night', isNight);
      $('night-points').hidden = !isNight;
    }
    if (game.night && game.state === 'running' && game.ticks >= owlAt) {
      owlAt = Infinity;
      sound.owl(0.45);
    }
  }

  // The same menu for the start, a pause and the end.
  function openMenu(title) {
    $('title').textContent = title;
    $('result').hidden = game.state !== 'gameover';
    $('btn-resume').hidden = game.state !== 'paused';
    $('btn-start-game').textContent = game.state === 'idle' ? 'თამაშის დაწყება' : 'თავიდან თამაში';
    showBoard(game.state === 'gameover');
    $('menu').hidden = false;
    $('menu').scrollTop = 0;
    picture.arrange();
  }
  function showBoard(open) {
    $('board').hidden = !open;
    $('btn-board').setAttribute('aria-expanded', open);
  }

  // ---------- a run ----------
  async function startRun() {
    if (starting) return;
    sound.wake();
    // The run is for this difficulty, whatever is picked while it is on its way.
    const { difficulty } = chosen;
    starting = true;
    let run;
    try {
      run = await leaderboard.startRun({ rules: ChocolateSnakeGame.RULES, difficulty });
    } finally {
      starting = false;
    }
    if (!run) return; // the player closed the dialog

    owlAt = Infinity;
    sound.setNight(false);
    sound.startMusic({ fresh: true });
    game.setDifficulty(difficulty);
    game.start(run);
    picture.startRun();
    countDown(() => say(matchMedia('(pointer: coarse)').matches ? 'გაუსვი თითი სადაც გინდა' : 'მართე ისრებით'));
  }

  // The snake stands still until the last word is over.
  function countDown(then) {
    $('menu').hidden = true;
    picture.arrange();
    const words = ['ერთი', 'ორი', 'წავიდა!'];
    const next = () => {
      const word = words.shift();
      if (!word) {
        stopCounting();
        then?.();
        game.resume();
        return;
      }
      $('count').hidden = false;
      $('count').replaceChildren(Object.assign(document.createElement('span'), { textContent: word }));
      sound.count(words.length === 0);
    };
    stopCounting();
    counting = setInterval(next, 1000);
    next();
  }
  function stopCounting() {
    clearInterval(counting);
    counting = undefined;
    $('count').hidden = true;
  }

  function pause() {
    stopCounting();
    game.pause();
    if (game.state !== 'paused' || !$('menu').hidden) return;
    sound.stopMusic();
    openMenu('პაუზა');
  }
  function resume() {
    if (starting || game.state !== 'paused') return; // the new run would replace this one
    sound.startMusic();
    countDown();
  }

  function onGameOver({ score, barsEaten, nights, boardCleared }) {
    const bestBefore = best;
    picture.crash();
    sound.gameOver();
    sound.stopMusic();
    sound.setNight(false);
    $('joke').textContent = boardCleared ? '' : joke('death');
    $('go-score').textContent = score;
    $('go-bars').textContent = barsEaten;
    $('go-nights').textContent = nights;
    $('go-message').textContent = '';
    $('new-record-badge').hidden = true;
    game.run.finish(score, ({ message }) => {
      $('go-message').textContent = message;
      if (best <= bestBefore) return;
      $('new-record-badge').hidden = false;
      setTimeout(() => sound.record(), 380);
    });
    setTimeout(() => {
      if (game.state === 'gameover') openMenu(boardCleared ? 'გამარჯვება!' : 'წაგება');
    }, 1500); // time to see the snake break
  }

  // ---------- the menu ----------
  const DIFFICULTY_KEY = 'feastables_snake_difficulty_v1';
  const CAMERA_KEY = 'feastables_snake_camera';
  const recall = (key, known, otherwise) => {
    try {
      const saved = localStorage.getItem(key);
      if (known.includes(saved)) return saved;
    } catch { /* it was not kept */ }
    return otherwise;
  };
  const chosen = {
    difficulty: recall(DIFFICULTY_KEY, Object.keys(DIFFICULTY_CONFIG), 'medium'),
    camera: recall(CAMERA_KEY, ['far', 'close'], 'far'),
  };
  function choose(what, value) {
    chosen[what] = value;
    for (const button of $(what).children) button.setAttribute('aria-pressed', button.dataset[what] === value);
    if (what === 'camera') picture.setCamera(value === 'close');
  }
  for (const [what, key] of [['difficulty', DIFFICULTY_KEY], ['camera', CAMERA_KEY]]) {
    $(what).addEventListener('click', ({ target }) => {
      const value = target.dataset[what];
      if (!value) return;
      choose(what, value);
      sound.click();
      try { localStorage.setItem(key, value); } catch { /* it is not kept */ }
    });
    choose(what, chosen[what]);
  }

  $('btn-start-game').addEventListener('click', startRun);
  $('btn-resume').addEventListener('click', resume);
  $('btn-pause').addEventListener('click', pause);
  $('btn-player').addEventListener('click', () => leaderboard.openPlayer());
  $('btn-board').addEventListener('click', () => showBoard($('board').hidden));
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  function showSound() {
    $('btn-sound').setAttribute('aria-pressed', !sound.muted);
    $('btn-music').setAttribute('aria-pressed', sound.withMusic);
  }
  $('btn-sound').addEventListener('click', () => { sound.setMuted(!sound.muted); showSound(); });
  $('btn-music').addEventListener('click', () => { sound.setMusic(!sound.withMusic); showSound(); });

  leaderboard.onPlayer((player) => {
    $('hud-player-name').textContent = player ? player.name : 'მოთამაშე';
    best = player ? player.best : 0;
    $('hud-record').textContent = best;
  });
  leaderboard.mountBoard($('board'));

  // ---------- keys and swipes ----------
  const KEYS = { arrowup: 'UP', w: 'UP', arrowdown: 'DOWN', s: 'DOWN', arrowleft: 'LEFT', a: 'LEFT', arrowright: 'RIGHT', d: 'RIGHT' };
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const inMenu = !$('menu').hidden;
    if (KEYS[key] && !inMenu) {
      event.preventDefault();
      if (!event.repeat) game.queueDirection(KEYS[key]);
    } else if (key === 'p' || key === 'escape') {
      if (inMenu) resume(); else if (game.state === 'running') pause();
    } else if ((key === ' ' || key === 'enter') && inMenu) {
      if (event.target.closest?.('button, a')) return; // the key presses that button
      event.preventDefault();
      if (game.state === 'paused') resume(); else startRun();
    }
  });

  let from;
  document.addEventListener('touchstart', ({ touches: [touch] }) => { from = touch; }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (game.state !== 'running') return;
    event.preventDefault();
    const [touch] = event.touches;
    const [x, y] = [touch.clientX - from.clientX, touch.clientY - from.clientY];
    if (Math.max(Math.abs(x), Math.abs(y)) < 20) return;
    game.queueDirection(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'RIGHT' : 'LEFT') : (y > 0 ? 'DOWN' : 'UP'));
    from = touch; // the next turn of the same swipe
  }, { passive: false });

  showSound();
  picture.show(game, eachFrame);
  $('btn-start-game').disabled = false;
}
