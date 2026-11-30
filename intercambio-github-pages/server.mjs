import http from 'node:http';
import { Readable } from 'node:stream';
import { organizerKey } from './organizer-key.mjs';
import { readFile } from 'node:fs/promises';
import { createApi } from './api.mjs';
import { openStore } from './store.mjs';
const store = await openStore();
const handle = createApi({ store, organizerSecret: await organizerKey(), publicBaseUrl: process.env.PUBLIC_BASE_URL || null });
const assets = new Map([['/config.mjs', ['config.mjs', 'text/javascript; charset=utf-8']], ['/import.mjs', ['import.mjs', 'text/javascript; charset=utf-8']], ['/', ['index.html', 'text/html; charset=utf-8']], ['/app.js', ['app.js', 'text/javascript; charset=utf-8']], ['/share.mjs', ['share.mjs', 'text/javascript; charset=utf-8']], ['/style.css', ['style.css', 'text/css; charset=utf-8']], ['/fonts/dm-sans-latin-wght-normal.woff2', ['fonts/dm-sans-latin-wght-normal.woff2', 'font/woff2']], ['/fonts/manrope-latin-wght-normal.woff2', ['fonts/manrope-latin-wght-normal.woff2', 'font/woff2']]]);
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (req.method === 'GET' && assets.has(url.pathname)) {
      const [file, type] = assets.get(url.pathname); const content = await readFile(new URL(`./public/${file}`, import.meta.url));
      res.writeHead(200, { 'Content-Type': type }); return res.end(content);
    }
    const request = new Request(url, { method: req.method, headers: req.headers, ...(!['GET', 'HEAD'].includes(req.method) ? { body: Readable.toWeb(req), duplex: 'half' } : {}) });
    const response = await handle(request);
    res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
  } catch { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'No se pudo atender la solicitud.' })); }
});
const port = Number(process.env.PORT || 3000); const host = process.env.HOST || '127.0.0.1';
server.listen(port, host, () => console.log(`Intercambio: http://${host}:${server.address().port} · ${store.kind}`));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => { store.close(); process.exit(0); }));
