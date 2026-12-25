// One headless browser with a profile of its own, and the game's site, for one
// test file. The leaderboard is one that runs on this computer:
//
//   SERVICE=http://127.0.0.1:8787 BROWSER=brave npm test
import path from 'node:path';
import { chromium } from 'playwright-core';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';
import { serve } from '../../../serve.mjs';
import { catchGame } from './player.js';

const PATHS = {
  chrome: undefined, // Playwright finds it
  brave: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
};
const choice = process.env.BROWSER ?? 'chrome';

// On 127.0.0.1, and the game on localhost: to a browser these are two different
// sites, as in real life.
const service = new URL(process.env.SERVICE ?? 'http://127.0.0.1:8787').origin;
const SHOPIFY = path.join(import.meta.dirname, '../../../shopify-build');

let browser;
let site;
const contexts = [];
const complaints = []; // what a page wrote to the console as an error

beforeAll(async () => {
  await findService();
  site = await serve({ port: 0, service });
  browser = await chromium.launch(choice === 'chrome' ? { channel: 'chrome' } : { executablePath: PATHS[choice] });
});
afterAll(async () => {
  await browser?.close();
  site?.close();
});
afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  // This is also where a broken security policy shows.
  expect(complaints.splice(0)).toEqual([]);
});

async function findService() {
  // The tests make up players and scores.
  if (!['localhost', '127.0.0.1'].includes(new URL(service).hostname)) {
    throw new Error(`The tests play only against a leaderboard on this computer, not ${service}`);
  }
  const answer = await fetch(`${service}/v1/sdk.js`).catch(() => null);
  if (!answer?.ok || !answer.headers.get('Content-Type')?.includes('javascript')) {
    throw new Error(`No leaderboard answers at ${service}. Start one with \`npm run dev\` in the repo `
      + 'pluggable-leaderboard, and give its address in SERVICE if it is another.');
  }
}

// Opens a page of the game's site in a browser that has never been here.
// `prepare` gets that browser before the page does.
export async function open(address, { prepare, ...options } = {}) {
  const visitor = await browser.newContext(options);
  contexts.push(visitor);
  visitor.setDefaultTimeout(10_000);
  visitor.on('console', (message) => { if (message.type() === 'error') complaints.push(message.text()); });
  visitor.on('weberror', (error) => complaints.push(String(error.error())));
  // Shopify's servers, played by the files that are meant to be uploaded there.
  await visitor.route('https://cdn.shopify.com/**', async (route) => {
    const file = path.join(SHOPIFY, path.basename(new URL(route.request().url()).pathname));
    await route.fulfill({ path: file, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await prepare?.(visitor);
  const page = await visitor.newPage();
  await page.goto(site.origin + address);
  return page;
}

// The same, with the game itself in reach as `caughtGame`.
export const openSnake = (address = '/', prepare) => open(address, {
  prepare: async (visitor) => {
    await visitor.addInitScript(catchGame);
    await prepare?.(visitor);
  },
});

// The game in a page that stands in for the store.
export const gameIn = async (page) => (await page.waitForSelector('iframe')).contentFrame();

// For a test in which the page is right to complain: forgets the complaints
// that match, and fails if there are none.
export function expectComplaint(pattern) {
  const [match, rest] = [complaints.filter((c) => pattern.test(c)), complaints.filter((c) => !pattern.test(c))];
  expect(match).not.toEqual([]);
  complaints.splice(0, Infinity, ...rest);
}

export const dialog = (page) => page.locator('lb-dialog dialog');

// Waits until the element says this. `text` is a string or a pattern.
export async function reads(page, selector, text) {
  await expect.poll(() => page.locator(selector).textContent(), { timeout: 8000 })
    [typeof text === 'string' ? 'toBe' : 'toMatch'](text);
}

export async function giveName(page, name) {
  await dialog(page).getByRole('textbox').fill(name);
  await dialog(page).locator('button.main').click();
}
