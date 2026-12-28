// Runs in Snake's page, before its scripts: gets hold of the game, so that a
// test can see the board that a player sees.
export function catchGame() {
  Object.defineProperty(window, 'ChocolateSnakeGame', {
    configurable: true,
    set(Game) {
      const Caught = class extends Game {
        constructor(...args) {
          super(...args);
          window.caughtGame = this;
        }
      };
      Object.defineProperty(window, 'ChocolateSnakeGame', { value: Caught });
    },
  });
}

// Runs in Snake's page: eats this many bars with the arrow keys, then lets go
// and gives the score once the snake has hit something.
export function eatAndCrash(bars) {
  const game = window.caughtGame;
  const KEYS = { UP: [0, -1], RIGHT: [1, 0], DOWN: [0, 1], LEFT: [-1, 0] };
  const free = ({ x, y }) => x >= 0 && x < game.gridSize && y >= 0 && y < game.gridSize
    && !game.snake.some((part) => part.x === x && part.y === y);
  const distance = ({ x, y }) => Math.abs(x - game.bars[0].x) + Math.abs(y - game.bars[0].y);

  return new Promise((resolve) => {
    let seen; // the head of the last step that was looked at
    const look = () => {
      if (game.state === 'gameover') return resolve(game.score);
      const [head] = game.snake;
      if (head !== seen && game.barsEaten < bars) {
        seen = head;
        const [way] = Object.entries(KEYS)
          .map(([name, [dx, dy]]) => ({ name, x: head.x + dx, y: head.y + dy }))
          .filter(free)
          .sort((a, b) => distance(a) - distance(b));
        if (way && way.name !== game.direction) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: `Arrow${way.name}`, cancelable: true }));
        }
      }
      requestAnimationFrame(look);
    };
    look();
  });
}
