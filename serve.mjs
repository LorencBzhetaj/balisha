// Server statik lokal për staging: node serve.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(dirname(fileURLToPath(import.meta.url)), 'dist');
const PORT = Number(process.argv[2] || process.env.PORT || 4321);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };

// Të njëjtat header-a si në Vercel, që CSP të provohet edhe lokalisht
const RULES = JSON.parse(await readFile(new URL('./vercel.json', import.meta.url), 'utf8')).headers.map((r) => [new RegExp(`^${r.source}$`), r.headers]);

createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = normalize(join(DIST, url));
  if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
  for (const [re, hs] of RULES) if (re.test(url)) for (const h of hs) if (!['Strict-Transport-Security', 'Cache-Control'].includes(h.key)) res.setHeader(h.key, h.value);
  try {
    if ((await stat(file)).isDirectory()) {
      if (!url.endsWith('/')) { res.writeHead(301, { Location: url + '/' }).end(); return; }
      file = join(file, 'index.html');
    }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch {
    const page = await readFile(join(DIST, '404.html')).catch(() => '404');
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  }
}).listen(PORT, () => console.log(`Staging: http://localhost:${PORT}/`));
