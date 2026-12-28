// What the buttons and keys do around a run that is still being started.
import { expect, test } from 'vitest';
import { dialog, giveName, openSnake } from './support/browser.js';

const state = (page) => page.evaluate(() => window.caughtGame.state);

test('a paused game cannot be resumed while a new run is on its way', async () => {
  const page = await openSnake();
  await page.click('#btn-start-game');
  await giveName(page, 'Nino');
  await expect.poll(() => state(page)).toBe('running');
  await page.keyboard.press('p');
  expect(await state(page)).toBe('paused');
  await page.evaluate(() => { window.oldRun = window.caughtGame.run; });

  let answer;
  const held = new Promise((resolve) => { answer = resolve; });
  await page.route('**/v1/runs', async (route) => { await held; await route.continue(); });
  const asked = page.waitForRequest('**/v1/runs');
  await page.click('#btn-start-game');
  await asked;
  for (const press of [
    () => page.keyboard.press('p'),
    () => page.evaluate(() => { document.activeElement.blur(); }).then(() => page.keyboard.press(' ')),
    () => page.click('#btn-resume'),
  ]) {
    await press();
    expect(await page.locator('#btn-resume').isVisible()).toBe(true);
    expect(await state(page)).toBe('paused');
  }

  answer();
  await expect.poll(() => state(page)).toBe('running');
  expect(await page.evaluate(() => window.caughtGame.run !== window.oldRun)).toBe(true);
  await page.keyboard.press('p'); // and everything works again
  expect(await state(page)).toBe('paused');
});

test('Enter and Space press the button that has the focus, and start a run from anywhere else', async () => {
  const page = await openSnake();
  const easy = page.locator('[data-difficulty="easy"]');
  await easy.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => easy.getAttribute('aria-pressed')).toBe('true');
  await page.locator('[data-difficulty="hard"]').focus();
  await page.keyboard.press(' ');
  await expect.poll(() => page.locator('[data-difficulty="hard"]').getAttribute('aria-pressed')).toBe('true');
  expect(await dialog(page).isVisible()).toBe(false);

  await page.evaluate(() => { document.activeElement.blur(); });
  await page.keyboard.press('Enter');
  await expect.poll(() => dialog(page).isVisible()).toBe(true);
});

test('the snake waits for the countdown, at the start and after a pause', async () => {
  const page = await openSnake();
  const word = () => page.locator('#count').textContent();
  await page.click('#btn-start-game');
  await giveName(page, 'Nino');
  for (const said of ['ერთი', 'ორი', 'წავიდა!']) {
    await expect.poll(word).toBe(said);
    expect(await page.evaluate(() => [window.caughtGame.state, window.caughtGame.ticks])).toEqual(['paused', 0]);
  }
  await expect.poll(() => state(page)).toBe('running');

  // Leaving the page pauses, also in the middle of a countdown.
  const leave = () => page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  await leave();
  expect(await state(page)).toBe('paused');
  await page.click('#btn-resume');
  await expect.poll(word).toBe('ორი');
  await leave();
  await page.locator('#btn-resume').waitFor();
  expect(await page.locator('#count').isVisible()).toBe(false);
  await page.keyboard.press('p');
  await expect.poll(() => state(page)).toBe('running');
});

test('swipes anywhere on a phone turn the snake', async () => {
  const page = await openSnake('/', undefined, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.tap('#btn-start-game');
  await giveName(page, 'Nino');
  await expect.poll(() => state(page)).toBe('running');
  const finger = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => finger.send('Input.dispatchTouchEvent', { type, touchPoints });
  for (const [x, y, way] of [[0, 60, 'DOWN'], [-60, 0, 'LEFT'], [0, -60, 'UP'], [60, 0, 'RIGHT']]) {
    await touch('touchStart', { x: 195, y: 740 });
    await touch('touchMove', { x: 195 + x, y: 740 + y });
    await touch('touchEnd');
    await expect.poll(() => page.evaluate(() => window.caughtGame.direction)).toBe(way);
  }
});
