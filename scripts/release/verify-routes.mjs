import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './manifest.mjs';
import { previewRedirects } from '../preview/redirects.mjs';
import { createPreviewServer } from '../preview/server.mjs';

export async function verifyRoutes(root, origin) {
  const read = path => readFileSync(join(root, path));
  const redirect = previewRedirects(root);
  const retired = new Set(JSON.parse(read('_routes.json')).include);
  const documents = new Map([['/', 'index.html'], ['/archive/reading', 'archive.html'], ['/404', '404.html'],
    ['/not-found-preview-404', '404.html']]);
  const routes = [...documents.keys(), '/Archive/reading', '/visor', '/assets/compass-v1/three.js',
    '/assets/thordata-visor/three.js', ...retired];
  const checks = [];
  async function get(path) {
    const res = await fetch(origin + path, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 HogRush Release Check' } });
    const data = Buffer.from(await res.arrayBuffer());
    const cache = res.headers.get('cache-control') || '';
    checks.push({ path, status: res.status, cache, sha256: digest(data) });
    return { res, data, cache };
  }
  for (const path of routes) {
    for (const query of path === '/' ? [''] : ['', '?test=preview']) {
      const rule = redirect(path, query);
      const { res, data, cache } = await get(path + query);
      if (retired.has(path)) {
        assert.equal(res.status, 410, path);
        assert.equal(data.length, 0, path);
        assert.match(cache, /no-store/);
      } else if (rule && rule.status >= 300) {
        assert.equal(res.status, rule.status, path);
        assert.equal(new URL(res.headers.get('location'), origin).href, origin + rule.location);
        assert.equal(data.toString(), 'Redirecting to ' + rule.location);
      } else {
        const missing = path === '/not-found-preview-404';
        assert.equal(res.status, missing ? 404 : 200, path);
        if (missing) assert.match(cache, /no-store/);
        assert.equal(digest(data), digest(read(documents.get(path))), path);
      }
    }
  }
  // Compare actual HTML entry URLs including the query string, never bare aliases.
  const versions = new Set();
  for (const name of ['index.html', 'archive.html', 'work/thordata.html', 'blog.html', 'project.html', 'product.html']) {
    const html = read(name).toString();
    for (const [, url] of html.matchAll(/\b(?:href|src)="(\/[^"\s]+\.(?:css|js)(?:\?v=[\w.-]+)?)"/g)) versions.add(url);
  }
  for (const path of versions) {
    const { res, data, cache } = await get(path);
    assert.equal(res.status, 200, path);
    assert.equal(digest(data), digest(read(path.slice(1).split('?')[0])), path);
    assert.match(cache, /immutable/, path);
  }
  console.log('Routes and versioned entries verified', origin, checks.length);
  return checks;
}

export async function rehearse(root) {
  const server = createPreviewServer(root);
  try { return await verifyRoutes(root, server.url.origin); }
  finally { server.stop(true); }
}
