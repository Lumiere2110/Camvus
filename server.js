// 自分のパソコンで Camvus を開くための小さなサーバー（追加のインストールは不要）
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url)), port = Number(process.env.PORT) || 8773, url = `http://localhost:${port}/`;
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
const openBrowser = () => { if (process.argv.includes('--open')) spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref(); };
const server = http.createServer(async (q, r) => {
  try {
    let p = decodeURIComponent(new URL(q.url, url).pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p);
    if (!f.startsWith(root + path.sep) || /[\\/]\./.test(f.slice(root.length))) throw 0;
    const b = await readFile(f); r.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); r.end(b);
  } catch { r.writeHead(404); r.end('not found'); }
});
server.on('error', e => { if (e.code === 'EADDRINUSE') { console.log('Camvus はもう開いています'); openBrowser(); } else throw e; });
server.listen(port, '127.0.0.1', () => { console.log(`Camvus: ${url}\nこの画面を閉じると終わります`); openBrowser(); });
