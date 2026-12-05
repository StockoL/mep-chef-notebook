/**
 * The storage-compatibility boundary (D136), tested against real builds.
 *
 * Serves several builds on ONE origin (so they share IndexedDB, as an installed
 * app's old and new versions do). `GET /__build/<name>` chooses which build's pages
 * new tabs get; hashed assets are served from whichever build has them, so a tab
 * keeps running the build it loaded while another tab runs a different one.
 *
 *   node e2e/compat/server.mjs <port> name=dir [name=dir …]
 * Test infrastructure only; never deployed.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const [port, ...pairs] = process.argv.slice(2);
const builds = Object.fromEntries(pairs.map((p) => p.split(/=(.*)/s).slice(0, 2)));
let active = Object.keys(builds)[0];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain' };

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname.startsWith('/__build/')) {
    const name = url.pathname.slice('/__build/'.length);
    if (!builds[name]) return void res.writeHead(404).end('unknown build');
    active = name;
    return void res.writeHead(200, { 'content-type': 'text/plain' }).end(name);
  }
  const path = normalize(decodeURIComponent(url.pathname)).replace(/^([\/])+/, '');
  const hashed = path.startsWith('assets');
  const order = hashed ? [active, ...Object.keys(builds).filter((b) => b !== active)] : [active];
  for (const name of order) {
    const file = join(builds[name], path);
    if (path && existsSync(file) && statSync(file).isFile()) {
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      return void res.end(readFileSync(file));
    }
  }
  if (hashed) return void res.writeHead(404).end();
  // An app route: the active build's page.
  res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' });
  res.end(readFileSync(join(builds[active], 'index.html')));
}).listen(Number(port), () => console.log(`compat server on ${port}: ${Object.keys(builds).join(', ')}`));
