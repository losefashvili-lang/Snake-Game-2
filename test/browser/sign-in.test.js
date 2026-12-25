// Signing in from the game's own page, and from inside a store page.
import { expect, test } from 'vitest';
import { dialog, gameIn, open, reads } from './support/browser.js';

// The leaderboard keeps its players from one run of these tests to the next, and
// no two who are signed in have the same name.
const newName = () => `Snaker ${crypto.randomUUID().slice(0, 8)}`;

async function throughGoogle(window, name, { cutLink } = {}) {
  await window.getByRole('button', { name: /Google/ }).click();
  await window.waitForURL(/stand-in-google/);
  if (cutLink) await window.getByRole('link', { name: 'Cut the link' }).click();
  await window.getByRole('textbox').fill(`${name.replace(' ', '.')}@example.com`);
  await window.getByRole('button', { name: 'Sign in' }).click();
  await window.locator('#name').fill(name);
  await window.locator('button').click();
}

const askGoogle = async (game) => {
  await game.click('#btn-player');
  await dialog(game).getByRole('button', { name: /Google/ }).click();
};
const store = '/shopify-build/embed-test.html';

test('the name at the top of Snake opens the player’s dialog', async () => {
  const page = await open('/');
  const [window] = await Promise.all([page.waitForEvent('popup'), askGoogle(page)]);
  const name = newName();
  await throughGoogle(window, name);
  await reads(page, '#hud-player-name', name);
});

test.each([
  ['through the window', {}],
  ['with the link between the windows cut', { cutLink: true }],
])('it works inside a srcdoc iframe, %s', async (_, options) => {
  const page = await open(store);
  const [window] = await Promise.all([page.waitForEvent('popup'), askGoogle(await gameIn(page))]);
  const name = newName();
  await throughGoogle(window, name, options);
  await reads(await gameIn(page), '#hud-player-name', name);
  await expect.poll(() => window.isClosed()).toBe(true);
});

test('and with the window blocked, when the store’s page makes the trip', async () => {
  const page = await open(store, {
    prepare: (visitor) => visitor.addInitScript(() => { window.open = () => null; }),
  });
  const address = page.url();
  await askGoogle(await gameIn(page));
  await page.waitForURL('**/signin?**');
  const name = newName();
  await throughGoogle(page, name);
  await page.waitForURL(address);
  await reads(await gameIn(page), '#hud-player-name', name);
});
