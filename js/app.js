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
