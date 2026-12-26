import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const types = {
  '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.woff2': 'font/woff2',
  '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain'
};

export function serve(port = 0) {
  const root = resolve('dist');
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const file = resolve(root, /^(\/war-games\/?|\/)$/.test(path) ? 'war-games.html' : path.slice(1));
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    if (!file.startsWith(root + '/') || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', path.startsWith('/assets/war-games/build/') ?
      'public, max-age=31536000, immutable' : 'no-cache');
    createReadStream(file).pipe(res);
  });
  return new Promise(done => server.listen(port, '127.0.0.1', () =>
    done({ server, url: 'http://127.0.0.1:' + server.address().port + '/war-games' })));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await serve(Number(process.env.PORT ?? 4173));
  console.log(url);
}
