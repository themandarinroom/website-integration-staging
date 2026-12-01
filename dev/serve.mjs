// Local static server for reviewing Pinyin Management (127.0.0.1 only, GET/HEAD only, no caching).
// http://localhost is a secure context, so the browser allows the microphone after the teacher's permission.
// Usage: node dev/serve.mjs [port]  →  http://localhost:<port>/dev/pinyin-recorder-review.html  (simulated sign-in)
//                                       http://localhost:<port>/dist/pinyin-recorder.html          (real Staging sign-in)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || 8852);
const types = {'.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.txt': 'text/plain', '.pdf': 'application/pdf', '.json': 'application/json'};
http.createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
  let rel = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, path.normalize(rel));
  if (!file.startsWith(root + path.sep) || /[\\/]\.(git|firebase)([\\/]|$)/.test(file)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, {'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}).listen(port, '127.0.0.1', () => console.log(`Pinyin Management review: http://localhost:${port}/dev/pinyin-recorder-review.html`));
