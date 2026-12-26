/** Compare an anonymous production response with the current npm run build. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

const usage = 'Usage: node scripts/release-check.mjs https://krishvmehta.com/war-games';
assert(process.argv.length === 3 && URL.canParse(process.argv[2]), usage);
const site = new URL(process.argv[2]);
const local = ['127.0.0.1', 'localhost', '[::1]'].includes(site.hostname);
assert(site.protocol === 'https:' || (local && site.protocol === 'http:'), usage);
assert(site.href === site.origin + '/war-games', usage);

const dist = new URL('../dist/', import.meta.url);
const assets = '/assets/war-games/build/';
const files = new Map();
const chunks = new Map();
const aliases = new Map();
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const versioned = /^[\w.-]+-[\w-]{8,}\.(?:mjs|css|woff2|webp|bin|mp3|svg|txt)$/;
assert.deepEqual(readdirSync(dist).sort(), ['assets', 'war-games.html']);
assert.deepEqual(readdirSync(new URL('assets/', dist)), ['war-games']);
assert.deepEqual(readdirSync(new URL('assets/war-games/', dist)), ['build']);
const expectedPage = digest(readFileSync(new URL('war-games.html', dist)));

for (const entry of readdirSync(new URL(assets.slice(1), dist), { withFileTypes: true })) {
  const name = entry.name;
  assert(entry.isFile() && versioned.test(name), 'Unexpected release asset ' + name);
  const bytes = readFileSync(new URL(assets.slice(1) + name, dist));
  const hash = digest(bytes);
  if (name.endsWith('.bin')) assert(name.endsWith('-' + hash.slice(0, 16) + '.bin'), 'Incorrect pack hash ' + name);
  files.set(name, hash);
  const chunk = name.match(/^([\w.-]+)-[\w-]{8}(\.mjs|\.css)$/);
  if (chunk) {
    const label = chunk[1] + chunk[2];
    assert(!chunks.has(label), 'Ambiguous Vite chunk ' + label);
    chunks.set(label, name);
  }
}

const directives = ['noindex', 'nofollow', 'noarchive'];
async function get(path, page = false, identity = false) {
  const response = await fetch(site.origin + path, {
    credentials: 'omit',
    redirect: 'manual',
    headers: identity ? { 'Accept-Encoding': 'identity' } : {},
    signal: AbortSignal.timeout(45000)
  });
  assert.equal(response.status, 200, path + ' returned HTTP ' + response.status);
  const header = key => response.headers.get(key)?.toLowerCase() ?? '';
  const robots = header('x-robots-tag').split(/\s*,\s*/);
  for (const value of directives) assert(robots.includes(value), path + ' missing X-Robots-Tag ' + value);
  assert(
    !robots.some(key => ['index', 'follow', 'archive', 'all'].includes(key)),
    path + ' has conflicting crawler rules'
  );
  const cache = header('cache-control').split(/\s*,\s*/);
  if (page) {
    assert.match(header('content-type'), /^text\/html\b/, path);
    assert(!cache.includes('immutable'), path + ' must revalidate');
  } else {
    for (const value of ['public', 'max-age=31536000', 'immutable']) {
      assert(cache.includes(value), path + ' missing Cache-Control ' + value);
    }
    assert(!cache.some(key => /^(private|no-cache|no-store)\b/.test(key)), path + ' has conflicting cache rules');
    assert(
      cache.every(key => !key.startsWith('max-age=') || key === 'max-age=31536000'),
      path + ' has conflicting cache lifetimes'
    );
    if (path.endsWith('.mjs')) assert.match(header('content-type'), /^(application|text)\/javascript\b/, path);
    if (path.endsWith('.css')) assert.match(header('content-type'), /^text\/css\b/, path);
    if (path.endsWith('.mp3')) assert.match(header('content-type'), /^audio\/(mpeg|mp3)\b/, path);
  }
  if (identity) assert.match(header('content-encoding'), /^(identity)?$/, path + ' ignored Accept-Encoding');
  return Buffer.from(await response.arrayBuffer());
}

// Rolldown chunk IDs can differ across platforms. Map only Vite-generated JS
// and CSS references. Every other byte, including code and media, must match.
function compareText(bytes, expected, path) {
  const references = /((?:\/assets\/war-games\/)?build\/|\.\/)([\w.-]+)-[\w-]{8}(\.(?:mjs|css))(?=["'\x60)])/g;
  const text = bytes.toString().replace(references, (match, prefix, stem, extension) => {
    const name = chunks.get(stem + extension);
    assert(name, path + ' contains unknown chunk ' + match);
    const remote = match.slice(prefix.length);
    if (aliases.has(name)) assert.equal(aliases.get(name), remote, 'Inconsistent references to ' + name);
    aliases.set(name, remote);
    return prefix + name;
  });
  assert.equal(digest(text), expected, path + ' differs from the local production build');
  const linked = /["'\x60(](?:\/assets\/war-games\/)?build\/([^"'\x60)]+)["'\x60)]/g;
  for (const [, name] of text.matchAll(linked)) assert(files.has(name), path + ' references a missing asset ' + name);
  return text;
}

const page = await get(site.pathname, true);
const html = compareText(page, expectedPage, site.pathname);
for (const name of ['robots', 'googlebot']) {
  assert(html.includes('<meta name="' + name + '" content="' + directives.join(', ') + '">'), 'Missing ' + name);
}
assert(html.includes('src="' + assets), 'Missing game entry point');
for (const [, path] of html.matchAll(/\s(?:src|href)=["']([^"']+)["']/g)) {
  assert(path.startsWith(assets) && files.has(path.slice(assets.length)), 'Unexpected page asset ' + path);
}
const slash = await get(site.pathname + '/', true);
assert.equal(digest(slash), digest(page), 'The trailing slash serves a different page');
console.log(site.href, 'and /war-games/ returned 200 with SHA-256', digest(page));

let total = page.length;
// The entry module adds any lazy imports to this map as we walk it.
for (const [name, remote] of aliases) {
  const path = assets + remote;
  const bytes = await get(path);
  compareText(bytes, files.get(name), path);
  if (remote === name) assert.equal(digest(bytes), files.get(name), 'Changed bytes at immutable URL ' + path);
  else console.log('Verified', remote, 'against', name, 'after matching Vite references');
  if (name.endsWith('.mjs')) {
    const plain = await get(path, false, true);
    assert.equal(digest(plain), digest(bytes), path + ' varies by encoding');
  }
  total += bytes.length;
}
assert.equal(aliases.size, chunks.size, 'The page did not reference all local code and styles');

const queue = [...files.keys()].filter(name => !aliases.has(name));
async function checkAssets() {
  while (queue.length) {
    const name = queue.shift();
    const bytes = await get(assets + name);
    assert.equal(digest(bytes), files.get(name), name + ' differs from the local production build');
    total += bytes.length;
  }
}

await Promise.all(Array.from({ length: 4 }, checkAssets));
console.log('Verified anonymous access, crawler headers, caching and SHA-256 for', files.size, 'assets');
console.log(total, 'bytes including the page');
