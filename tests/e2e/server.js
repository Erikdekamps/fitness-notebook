/**
 * A tiny static file server for the browser tests, so the app runs over http like on GitHub Pages.
 *
 *   node tests/e2e/server.js      # http://127.0.0.1:4173/index.html
 *   APP_ROOT=some/dir PORT=4183 node tests/e2e/server.js   # another copy of the app, on another port
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// APP_ROOT serves another copy of the app, such as main for the screenshot check (tests/screens/).
const ROOT = process.env.APP_ROOT ? resolve(process.env.APP_ROOT) + sep : fileURLToPath(new URL('../..', import.meta.url));
const PORT = Number(process.env.PORT) || 4173;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  const file = join(ROOT, path || 'index.html');
  if (!file.startsWith(ROOT) || file.includes(`${sep}node_modules${sep}`) || req.method !== 'GET') {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Serving ${ROOT} on http://127.0.0.1:${PORT}`));
