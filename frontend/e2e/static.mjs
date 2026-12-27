// Serves the exported site the way GitHub Pages does: files only, under /bloodbridge/, with 404.html for the rest.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../out', import.meta.url));
const base = (process.env.BASE_PATH ?? '/bloodbridge').replace(/\/$/, '');
const port = Number(process.env.PORT ?? 4180);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const send = (status, body, type, extra = {}) => {
    const zip = /text|javascript|json|svg/.test(type) && /gzip/.test(req.headers['accept-encoding'] ?? '');
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'max-age=600', ...(zip ? { 'Content-Encoding': 'gzip' } : {}), ...extra });
    res.end(zip ? gzipSync(body) : body);
  };
  if (path === '/' || path === base) return send(301, '', 'text/plain', { Location: `${base}/` });
  const file = normalize(path.slice(base.length));
  if (path.startsWith(`${base}/`) && !file.includes('..')) {
    try { return send(200, await readFile(join(root, file.endsWith('/') || file.endsWith('\\') ? `${file}index.html` : file)), types[extname(file)] ?? types['.html']); } catch { /* try a folder, then 404 */ }
    if (!extname(file)) try { await readFile(join(root, file, 'index.html')); return send(301, '', 'text/plain', { Location: `${path}/` }); } catch { /* 404 */ }
  }
  send(404, await readFile(join(root, '404.html')), types['.html']);
}).listen(port, () => console.log(`http://localhost:${port}${base}/`));
