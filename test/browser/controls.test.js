// What the buttons and keys do around a run that is still being started.
import { expect, test } from 'vitest';
import { dialog, giveName, openSnake } from './support/browser.js';

const state = (page) => page.evaluate(() => window.caughtGame.state);

test('a paused game can be neither resumed nor left while a new run is on its way', async () => {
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
  await page.click('#btn-pause-restart');
  await asked;
  for (const press of [
    () => page.keyboard.press('p'),
    () => page.evaluate(() => { document.activeElement.blur(); }).then(() => page.keyboard.press(' ')),
    () => page.click('#btn-resume'),
    () => page.click('#btn-pause-menu'),
  ]) {
    await press();
    expect(await state(page)).toBe('paused');
  }

  answer();
  await expect.poll(() => state(page)).toBe('running');
  expect(await page.evaluate(() => window.caughtGame.run !== window.oldRun)).toBe(true);
  await page.keyboard.press('p'); // and everything works again
  expect(await state(page)).toBe('paused');
  await page.click('#btn-pause-menu');
  expect(await state(page)).toBe('idle');
});

test('Enter and Space press the button that has the focus, and start a run from anywhere else', async () => {
  const page = await openSnake();
  const easy = page.locator('[data-diff="easy"]');
  await easy.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => easy.getAttribute('class')).toContain('active');
  await page.locator('[data-diff="hard"]').focus();
  await page.keyboard.press(' ');
  await expect.poll(() => page.locator('[data-diff="hard"]').getAttribute('class')).toContain('active');
  expect(await dialog(page).isVisible()).toBe(false);

  await page.evaluate(() => { document.activeElement.blur(); });
  await page.keyboard.press('Enter');
  await expect.poll(() => dialog(page).isVisible()).toBe(true);
});
