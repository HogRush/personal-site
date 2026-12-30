import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createPreviewServer } from '../scripts/preview/server.mjs';

test('preview serves the archive, redirects, error page and retired responses including queries', async () => {
  const root = fileURLToPath(new URL('../dist/', import.meta.url));
  const server = createPreviewServer(root);
  const get = (name, method = 'GET') => fetch(new URL(name, server.url), { method, redirect: 'manual' });
  try {
    for (const [path, code, to] of [
      ['/Archive', 301, '/archive'], ['/Archive/reading?x=1', 301, '/archive/reading?x=1'],
      ['/visor', 302, '/work/thordata?visor=1'], ['/index.html', 308, '/'],
    ]) {
      const response = await get(path);
      expect(response.status).toBe(code);
      expect(response.headers.get('Location')).toBe(to);
    }
    for (const path of ['/archive/tools', '/archive/book/B001']) {
      expect(await (await get(path)).text()).toBe(await (await get('/archive')).text());
    }
    for (const path of JSON.parse(readFileSync(root + '_routes.json', 'utf8')).include) {
      for (const method of ['GET', 'HEAD']) for (const suffix of ['', '?v=old']) {
        const response = await get(path + suffix, method);
        expect(response.status).toBe(410);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('x-robots-tag')).toBe('noindex');
        expect(await response.text()).toBe('');
      }
    }
    for (const path of ['/_worker.js', '/_headers', '/_routes.json', '/missing', '/drafts/blog']) {
      expect((await get(path)).status).toBe(404);
    }
  } finally {
    server.stop(true);
  }
});
