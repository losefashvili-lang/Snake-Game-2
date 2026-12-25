// Signing in from the game's page. The leaderboard tests the rest of it.
import { expect, test } from 'vitest';
import { dialog, open, reads } from './support/browser.js';

test('the name at the top of Snake opens the player’s dialog, and shows who signed in', async () => {
  const page = await open('/');
  await page.click('#btn-player');
  const [window] = await Promise.all([
    page.waitForEvent('popup'),
    dialog(page).getByRole('button', { name: /Google/ }).click(),
  ]);

  // The leaderboard keeps its players from one run of these tests to the next, and
  // no two who are signed in have the same name.
  const name = `Snaker ${crypto.randomUUID().slice(0, 8)}`;
  await window.getByRole('button', { name: /Google/ }).click();
  await window.waitForURL(/stand-in-google/);
  await window.getByRole('textbox').fill(`${name.replace(' ', '.')}@example.com`);
  await window.getByRole('button', { name: 'Sign in' }).click();
  await window.locator('#name').fill(name);
  await window.locator('button').click();

  await reads(page, '#hud-player-name', name);
  await expect.poll(() => window.isClosed()).toBe(true);
});
