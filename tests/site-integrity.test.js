import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const files = new Set(readdirSync(dist, { recursive: true })
  .filter(path => statSync(dist + path).isFile())
  .map(path => path.split(sep).join('/')));
const pages = [...files].filter(file => file.endsWith('.html'));
const origin = 'https://hogrush.cc';
const read = file => readFileSync(dist + file, 'utf8');
const route = file => file === 'index.html' ? '/' : '/' + file.slice(0, -5);

test('crawler and sharing metadata use the public domain', () => {
  expect(read('robots.txt')).toContain('Sitemap: ' + origin + '/sitemap.xml');
  for (const file of pages) {
    const html = read(file);
    expect(html).not.toContain('hogrush.pages.dev');
    if (file !== '404.html') {
      expect(html).toContain('property="og:url" content="' + origin + route(file) + '"');
    }
  }
});

test('sitemap contains each public page exactly once and excludes 404', () => {
  const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  expect(urls.sort()).toEqual(pages.filter(f => f !== '404.html').map(f => origin + route(f)).sort());
});

test('rendered markup has valid local links, image attributes, IDs and cache versions', async () => {
  const errors = [];
  const versions = new Map();
  const headers = read('_headers');
  const ids = new Map();
  const anchors = [];
  for (const file of pages) {
    const path = route(file);
    const pageIds = new Set();
    ids.set(path, pageIds);
    const problem = msg => errors.push(file + ': ' + msg);
    const check = value => {
      const url = new URL(value, origin + path);
      if (url.origin !== origin) return;
      const target = url.pathname.slice(1);
      if (/^archive\/(reading|thought|ai|tools)$/.test(target)) return;
      if (target && !files.has(target) && !files.has(target + '.html')) problem(value);
      if (url.hash && !/\.[a-z]+$/i.test(target)) anchors.push([file, url.pathname, url.hash.slice(1)]);
      if (/\.(css|js)$/.test(target)) {
        const version = url.searchParams.get('v');
        const rule = target.startsWith('assets/') ? '/assets/*' : '/' + target;
        if (!headers.includes(rule + '\n  Cache-Control: public, max-age=31536000, immutable')) problem(rule);
        const fingerprint = target.match(/^assets\/pilot\/[a-z]+-([a-f0-9]{12})\.(css|js)$/);
        if (fingerprint) {
          const bytes = files.has(target) ? readFileSync(dist + target) : '';
          if (createHash('sha256').update(bytes).digest('hex').slice(0, 12) !== fingerprint[1]) problem(value);
        } else {
          if (!version || (versions.has(target) && versions.get(target) !== version)) problem(value);
          versions.set(target, version);
        }
      }
    };
    const parser = new HTMLRewriter().on('*', {
      element(el) {
        const attr = key => el.getAttribute(key);
        const id = attr('id');
        if (id && pageIds.has(id)) problem('duplicate id ' + id);
        if (id) pageIds.add(id);
        if (el.tagName === 'img' && attr('alt') === null) problem('missing alt ' + attr('src'));
        if (attr('loading') !== null && !['eager', 'lazy'].includes(attr('loading'))) problem(attr('loading'));
        if (attr('rel') === 'canonical' && attr('href') !== origin + path) problem('canonical');
        for (const key of ['src', 'href', 'poster']) if (attr(key)) check(attr(key));
        if (attr('srcset')) for (const item of attr('srcset').split(',')) check(item.trim().split(/\s+/)[0]);
      },
    });
    await parser.transform(new Response(read(file))).text();
  }
  for (const [file, path, id] of anchors) {
    if (!ids.get(path)?.has(id)) errors.push(file + ': ' + path + '#' + id);
  }
  expect(errors).toEqual([]);
});

test('homepage loads time-stop dependencies before the Infinity effect', () => {
  const scripts = [...read('index.html').matchAll(/<script src="([^"?]+)\?[^"]+" defer>/g)].map(m => m[1]);
  const order = ['/assets/zero-minute-v1/clock.js', '/assets/zero-minute-v1/fx.js', '/assets/entries/mobile-20261229/infinity-v1.js'];
  expect(scripts.filter(src => order.includes(src))).toEqual(order);
});

test('case studies publish rendered pages without editable source documents', () => {
  expect([...files].filter(file => /\.(docx?|xlsx?|pptx?)$/i.test(file))).toEqual([]);
  const html = read('work/thordata.html');
  const cards = [...html.matchAll(/<[^>]+\bdata-doc-card\b[^>]*>/g)];
  expect(cards.length).toBeGreaterThan(0);
  for (const [card] of cards) {
    const directory = card.match(/data-dir="\.\.\/(.*?)"/)?.[1];
    const count = Number(card.match(/data-pages="(\d+)"/)?.[1]);
    expect(count).toBeGreaterThan(0);
    for (let i = 1; i <= count; i++) {
      expect(files).toContain(directory + '/p' + String(i).padStart(2, '0') + '.webp');
    }
  }
});

test('Thordata preview cards offer a lock interaction only, without badge labels or file links', () => {
  const html = read('work/thordata.html');
  const actions = [...html.matchAll(/<div class="cs-doc-actions">([\s\S]*?)<\/div>/g)];
  expect(actions).toHaveLength(2);
  for (const [, controls] of actions) {
    expect(controls).toContain('class="cs-doc-primary"');
    expect(controls).toContain('<button type="button" class="cs-doc-dl"');
    expect(controls).not.toMatch(/<a\b|\bhref=|\bdownload\b/);
  }
  expect(html).not.toContain('cs-doc-badge');
});

test('only retired document and unpublished blog URLs use the non-cacheable Gone response', async () => {
  const routes = JSON.parse(read('_routes.json'));
  const retiredDocs = ['/assets/docs/seo-social-tools.xlsx', '/assets/docs/thordata-blog-handbook.docx'];
  expect(routes.version).toBe(1);
  expect(routes.exclude).toEqual([]);
  expect(routes.include).toEqual(expect.arrayContaining(retiredDocs));
  for (const path of routes.include) {
    expect(retiredDocs.includes(path) || /^\/blog\/[a-z0-9-]+$/.test(path)).toBe(true);
  }
  const worker = (await import('../dist/_worker.js')).default;
  for (const path of routes.include) {
    expect(files.has(path.slice(1))).toBe(false);
    expect(files.has(path.slice(1) + '.html')).toBe(false);
    for (const method of ['GET', 'HEAD']) {
      const response = await worker.fetch(new Request(origin + path, { method }));
      expect(response.status).toBe(410);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.body).toBeNull();
    }
  }
});
