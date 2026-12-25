// The game, played with the keyboard in the browser, in real time.
import { expect, test } from 'vitest';
import { dialog, expectComplaint, gameIn, giveName, openSnake, reads } from './support/browser.js';
import { eatAndCrash } from './support/player.js';

// Every player here is a guest, and Snake has prizes.
const GUEST = 'პრიზისთვის შემდეგ თამაშამდე შედი Google-ით.';
const START = '**/v1/runs';
const RULES = /RULES = 'snake-\d+'/; // in the engine

// Plays to the end and gives the score. `game` is the page or the frame that Snake is in.
async function playToTheEnd(game, bars) {
  await expect.poll(() => game.evaluate(() => window.caughtGame.state)).toBe('running');
  return game.evaluate(eatAndCrash, bars);
}

// The same, and gives the service's reply too.
async function playAndSubmit(page, game, bars) {
  const reply = page.waitForResponse('**/v1/runs/submit', { timeout: 30_000 });
  const score = await playToTheEnd(game, bars);
  return { score, result: await (await reply).json() };
}

test('a run played in the page comes back verified', { timeout: 60_000 }, async () => {
  const page = await openSnake('/');
  expect(await page.locator('input').count()).toBe(0); // Snake asks for nothing itself

  await page.click('[data-diff="hard"]');
  await page.click('#btn-start-game');
  await expect.poll(() => dialog(page).isVisible()).toBe(true);
  // Every one of these keys means something to Snake.
  await page.keyboard.type('Wasd P');
  expect(await dialog(page).getByRole('textbox').inputValue()).toBe('Wasd P');
  await page.keyboard.press('Enter');

  const first = await playAndSubmit(page, page, 3);
  expect(first.score).toBeGreaterThanOrEqual(45);
  expect(first.result).toMatchObject({ verdict: 'verified', score: first.score, isBest: true });
  await reads(page, '#go-message', `შენი საუკეთესო ამ კვირაში: #${first.result.place} დაფაზე. ${GUEST}`);
  await reads(page, 'lb-board .wide .mine bdi', 'Wasd P');
  await reads(page, 'lb-board .wide .mine .score', String(first.score));
  expect(await page.locator('#new-record-badge').isVisible()).toBe(true);
  await reads(page, '#hud-player-name', 'Wasd P');
  await reads(page, '#hud-record', String(first.score));

  await page.click('#btn-play-again');
  const second = await playAndSubmit(page, page, 1);
  expect(second.result).toMatchObject({ verdict: 'verified', score: second.score });

  // Nothing is left of the list of players that Snake kept.
  expect(await page.evaluate(() => Object.keys(localStorage).sort()))
    .toEqual(['feastables_snake_difficulty_v1', 'lb:best:snake', 'lb:board:snake', 'lb:player']);
});

test.each([
  ['made by its script', 'embed-test2.html'],
  ['written in the page', 'embed-test.html'],
])('so does one in Shopify’s srcdoc iframe, %s', { timeout: 60_000 }, async (_, file) => {
  const page = await openSnake(`/shopify-build/${file}`);
  const frame = await gameIn(page);
  await frame.waitForFunction(() => window.caughtGame);

  await frame.click('#btn-start-game');
  await giveName(frame, 'ნინო');
  const { score, result } = await playAndSubmit(page, frame, 2);

  expect(result).toMatchObject({ verdict: 'verified', score });
  await reads(frame, '#go-message', `შენი საუკეთესო ამ კვირაში: #${result.place} დაფაზე. ${GUEST}`);
  expect(await frame.locator('lb-board .wide .mine').isVisible()).toBe(true);
});

test('an engine with old rules says so itself, and the player is told to reload', async () => {
  const page = await openSnake('/', (visitor) => visitor.route('**/js/game.js', async (route) => {
    const response = await route.fetch();
    const engine = await response.text();
    expect(engine).toMatch(RULES);
    await route.fulfill({ response, body: engine.replace(RULES, "RULES = 'snake-0'") });
  }));
  await page.click('#btn-start-game');
  await giveName(page, 'Nino');
  await reads(page, 'lb-dialog h1', 'ამ გვერდზე თამაშის ძველი ვერსიაა');
  expectComplaint(/409/);
});

test('a practice run goes to the end and says that it was one', { timeout: 40_000 }, async () => {
  const page = await openSnake('/', (visitor) => visitor.route(START, (route) => route.abort('internetdisconnected')));
  await page.click('#btn-start-game');
  await giveName(page, 'Nino');
  await dialog(page).getByRole('button', { name: 'თამაში დაფის გარეშე', exact: true }).click();
  expect(await playToTheEnd(page, 1)).toBeGreaterThan(0);
  expect(await page.locator('#overlay-gameover').isVisible()).toBe(true);
  await reads(page, '#go-message', 'ეს თამაში დაფის გარეშე იყო.');
  expect(await page.locator('#new-record-badge').isVisible()).toBe(false);
  expectComplaint(/ERR_INTERNET_DISCONNECTED/);
});

test('without the leaderboard’s script Snake still plays to the end', { timeout: 40_000 }, async () => {
  const page = await openSnake('/', (visitor) => visitor.route('**/v1/sdk.js', (route) => route.abort()));
  expect(await page.locator('#board').isVisible()).toBe(false);
  await page.click('#btn-start-game');
  expect(await playToTheEnd(page, 1)).toBeGreaterThan(0);
  expect(await page.locator('#overlay-gameover').isVisible()).toBe(true);
  expectComplaint(/ERR_FAILED/);
});
