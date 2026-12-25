// Serves the game on this computer:
//
//   npm start                                  with the live leaderboard
//   SERVICE=http://localhost:8787 npm start    with one that runs here
//
// PORT is 8000, unless it is set.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

// The live leaderboard's address, from the script tag of the game's page.
const [, LIVE] = /src="([^"]+)\/v1\/sdk\.js"/.exec(readFileSync(path.join(import.meta.dirname, 'index.html'), 'utf8'));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.otf': 'font/otf',
  '.woff2': 'font/woff2',
};

export async function serve({ port, service = LIVE }) {
  // For the game's own page, as strict as it can be: its own files, the leaderboard,
  // and nothing inline. The pages that stand in for the store have none.
  const policy = [
    "default-src 'none'", "img-src 'self'", "style-src 'self'", "font-src 'self'",
    `script-src 'self' ${service}`, `connect-src ${service}`, `frame-src ${service}`,
  ].join('; ');

  const server = http.createServer(async (request, response) => {
    let { pathname } = new URL(request.url, 'http://localhost');
    if (pathname === '/') pathname = '/index.html';
    if (pathname === '/favicon.ico') return response.writeHead(204).end();
    const type = TYPES[path.extname(pathname)];
    try {
      let body = await readFile(path.join(import.meta.dirname, pathname));
      if (/\.(html|js)$/.test(pathname)) body = String(body).replaceAll(LIVE, () => service);
      const headers = { 'Content-Type': type ?? 'application/octet-stream', 'Cache-Control': 'no-cache' };
      if (pathname === '/index.html') headers['Content-Security-Policy'] = policy;
      response.writeHead(200, headers).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  // This computer only. Signing in works on `localhost` and not on 127.0.0.1.
  await new Promise((resolve, reject) => { server.once('error', reject).listen(port, 'localhost', resolve); });
  return {
    origin: `http://localhost:${server.address().port}`,
    close: () => { server.close(); server.closeAllConnections(); },
  };
}

if (process.argv[1] === import.meta.filename) {
  const { PORT = 8000, SERVICE = LIVE } = process.env;
  const service = new URL(SERVICE).origin;
  const { origin } = await serve({ port: Number(PORT), service });
  console.log(`Snake is at ${origin}, with the leaderboard at ${service}`);
  if (service === LIVE) console.log('That one is live: runs here count, and players see them.');
}
