// What goes online: Cloudflare's own program serves the folder here as it will there.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { serve } from '../serve.mjs';

const ROOT = path.join(import.meta.dirname, '..');

let cloudflare;
let origin;
beforeAll(async () => {
  cloudflare = spawn(process.execPath, [
    path.join(ROOT, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--ip', '127.0.0.1', '--port', '0', '--inspector-port', '0',
  ], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1', NO_COLOR: '1' } });
  origin = await new Promise((resolve, reject) => {
    let output = '';
    const listen = (chunk) => {
      output += chunk;
      const [, address] = /Ready on (http:\/\/127\.0\.0\.1:\d+)/.exec(output) ?? [];
      if (address) resolve(address);
    };
    cloudflare.stdout.on('data', listen);
    cloudflare.stderr.on('data', listen);
    cloudflare.on('exit', () => reject(new Error(`it did not start: ${output}`)));
  });
});
afterAll(async () => {
  cloudflare.kill();
  if (cloudflare.exitCode === null) await once(cloudflare, 'exit');
});

test('the game is there, with every file of its own', async () => {
  expect(await (await fetch(`${origin}/`)).text()).toContain('id="game-canvas"');
  const files = (await readdir(path.join(ROOT, 'public'), { recursive: true, withFileTypes: true }))
    .filter((file) => file.isFile() && file.name !== '_headers')
    .map((file) => path.relative(path.join(ROOT, 'public'), path.join(file.parentPath, file.name)));
  expect(files).toContain('js/game.js');
  for (const file of files) expect((await fetch(`${origin}/${file}`)).status, file).toBe(200);
});

test.each([
  '/README.md', '/package.json', '/serve.mjs', '/wrangler.jsonc', '/test/serve.test.js', '/.git/config', '/_headers',
])('%s is not', async (file) => {
  expect((await fetch(origin + file)).status).toBe(404);
});

test('the page has the same security policy as with `npm start`', async () => {
  const local = await serve({ port: 0 });
  const [here, there] = await Promise.all([`${local.origin}/`, `${origin}/`]
    .map(async (page) => (await fetch(page)).headers.get('Content-Security-Policy')));
  local.close();
  expect(there).toMatch(/^default-src 'none'; .*https:\/\/scores\.feastables\.com\.ge/);
  expect(there).toBe(here);
});

// A change of the rules depends on it: a browser must not go on with an old engine.
test.each(['/', '/js/game.js'])('a browser asks for %s again each time', async (file) => {
  expect((await fetch(origin + file)).headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');
});
