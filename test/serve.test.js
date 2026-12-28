// The local server, and the leaderboard that it points the game at.
import { afterEach, expect, test } from 'vitest';
import { serve } from '../serve.mjs';

const LIVE = 'https://scores.feastables.com.ge';
const LOCAL = 'http://localhost:8787';

const sites = [];
// Starts a server, and gives the function that asks it for a file.
async function start(options) {
  const site = await serve({ port: 0, ...options });
  sites.push(site);
  return (path) => fetch(site.origin + path);
}
afterEach(() => sites.splice(0).forEach((site) => site.close()));

test.each(['/', '/index.html'])('%s asks the live leaderboard, unless the server is told of another', async (page) => {
  const fromLive = await start();
  const live = await (await fromLive(page)).text();
  expect(live).toContain(`${LIVE}/v1/sdk.js`);

  const fromLocal = await start({ service: LOCAL });
  const local = await (await fromLocal(page)).text();
  expect(local).toContain(`${LOCAL}/v1/sdk.js`);
  expect(local).not.toContain(LIVE);
});

test('the game’s own page allows its own files and the leaderboard, and nothing else', async () => {
  const get = await start({ service: LOCAL });
  const policy = (await get('/')).headers.get('Content-Security-Policy');
  expect(policy).toBe("default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; "
    + `script-src 'self' ${LOCAL}; connect-src 'self' ${LOCAL}; frame-src ${LOCAL}`);
});

test('files come with their type, and what is not there is a 404', async () => {
  const get = await start();
  const types = await Promise.all(['/', '/js/game.js', '/styles.css', '/assets/sprites/milk.png', '/assets/bars/milk.webp',
    '/assets/rays.svg', '/assets/sounds/bite.mp3', '/assets/fonts/SS-GEO-HAKUNA-Regular.otf']
    .map(async (path) => (await get(path)).headers.get('Content-Type')));
  expect(types).toEqual([
    'text/html; charset=utf-8', 'text/javascript; charset=utf-8', 'text/css; charset=utf-8', 'image/png', 'image/webp',
    'image/svg+xml', 'audio/mpeg', 'font/otf',
  ]);
  expect((await get('/nothing.js')).status).toBe(404);
  expect((await get('/js')).status).toBe(404);
});
