/**
 * Servidor estático mínimo para testar o build web (dist/) localmente,
 * imitando hospedagens estáticas: /rota -> /rota.html, e rotas dinâmicas
 * do Expo Router (/vehicles/123 -> /vehicles/[id].html), como o Expo Hosting.
 */
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.css': 'text/css',
};

const isFile = (f) => existsSync(f) && statSync(f).isFile();
const isDir = (f) => existsSync(f) && statSync(f).isDirectory();
const dynamicEntries = (dir, suffix = '') =>
  isDir(dir) ? readdirSync(dir).filter((n) => /^\[[^\]]+\]/.test(n) && n.endsWith(suffix)) : [];

/** Resolve segmentos dinâmicos ([id]) quando não há arquivo estático exato. */
function resolveDynamic(dir, segments) {
  const [head, ...rest] = segments;
  if (head === undefined) return isFile(path.join(dir, 'index.html')) ? path.join(dir, 'index.html') : null;
  if (rest.length === 0) {
    for (const name of [`${head}.html`, ...dynamicEntries(dir, '.html')]) if (isFile(path.join(dir, name))) return path.join(dir, name);
  }
  for (const name of [head, ...dynamicEntries(dir).filter((n) => !n.endsWith('.html'))]) {
    const sub = path.join(dir, name);
    if (isDir(sub)) {
      const found = resolveDynamic(sub, rest);
      if (found) return found;
    }
  }
  return null;
}

export function serveDist(root, port = 0) {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const candidates = [url, `${url}.html`, path.join(url, 'index.html')];
    for (const c of candidates) {
      const file = path.join(root, c);
      if (!file.startsWith(root)) break;
      if (existsSync(file) && statSync(file).isFile()) {
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
        createReadStream(file).pipe(res);
        return;
      }
    }
    const dynamic = resolveDynamic(root, url.split('/').filter(Boolean));
    if (dynamic) {
      res.writeHead(200, { 'Content-Type': TYPES['.html'] });
      createReadStream(dynamic).pipe(res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/html' });
    createReadStream(path.join(root, '+not-found.html')).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
