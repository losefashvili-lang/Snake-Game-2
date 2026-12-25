// Where the board goes, on screens of every size.
import { expect, test } from 'vitest';
import { open } from './support/browser.js';

test.each([
  ['phone', { width: 390, height: 844 }, 'below'],
  ['small phone', { width: 320, height: 568 }, 'below'],
  ['tablet', { width: 768, height: 1024 }, 'below'],
  ['laptop', { width: 1280, height: 720 }, 'beside'],
])('the board has a place on a %s', async (_, viewport, where) => {
  const page = await open('/', { viewport });
  await page.locator('#board').scrollIntoViewIfNeeded();
  await page.locator('lb-board header').waitFor();
  await page.evaluate(() => scrollTo(0, 0));

  const [hud, arena, pad, board] = await Promise.all(['.hud-bar', '.arena-section', '.dpad-section', '#board']
    .map((selector) => page.locator(selector).boundingBox()));
  expect(hud.y).toBeGreaterThanOrEqual(0); // the top of the page is in reach
  if (where === 'below') expect(board.y).toBeGreaterThanOrEqual((pad ?? arena).y + (pad ?? arena).height);
  else expect(board.x).toBeGreaterThanOrEqual(arena.x + arena.width);
  expect(board.x + board.width).toBeLessThanOrEqual(viewport.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
});
