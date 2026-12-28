// Where everything goes, on screens of every size.
import { expect, test } from 'vitest';
import { giveName, openSnake } from './support/browser.js';

const box = (page, selector) => page.locator(selector).boundingBox();
const under = (a, b) => b.y >= a.y + a.height;
const inside = ({ width, height }, { x, y, width: w, height: h }) => x >= 0 && y >= 0 && x + w <= width && y + h <= height;

test.each([
  ['phone', { width: 390, height: 844 }],
  ['small phone', { width: 320, height: 568 }],
  ['tablet', { width: 768, height: 1024 }],
  ['laptop', { width: 1280, height: 720 }],
])('everything has a place on a %s', async (name, viewport) => {
  const page = await openSnake('/', undefined, { viewport });
  const images = page.locator('#logos img');
  const atSide = (a, b) => b.x >= a.x + a.width && Math.abs(a.y - b.y) < 1;

  // The menu is on the screen with the logos, and the board opens in it.
  await expect.poll(() => page.locator('#btn-start-game').isEnabled()).toBe(true);
  for (const selector of ['#logos', '#menu', '#btn-start-game']) expect(inside(viewport, await box(page, selector)), selector).toBe(true);
  expect(await page.locator('#board').isVisible()).toBe(false);
  await page.click('#btn-board');
  await page.locator('lb-board header').scrollIntoViewIfNeeded();
  expect(await page.locator('lb-board header').isVisible()).toBe(true);
  const [logos, menu, board] = await Promise.all(['#logos', '#menu', '#board'].map((selector) => box(page, selector)));
  if (name !== 'laptop') expect(under(logos, menu)).toBe(true);
  expect(board.x + board.width).toBeLessThanOrEqual(menu.x + menu.width);

  // In the game the logos are side by side, on a phone between the time and the snake.
  await page.click('#btn-start-game');
  await giveName(page, 'Nino');
  await page.locator('#hud').waitFor();
  const [first, second] = [await images.nth(0).boundingBox(), await images.nth(1).boundingBox()];
  expect(atSide(first, second)).toBe(true);
  expect(inside(viewport, first) && inside(viewport, second)).toBe(true);
  if (name !== 'laptop') expect(under(await box(page, '#clock'), first)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
});
