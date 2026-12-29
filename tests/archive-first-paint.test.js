import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const read = path => readFileSync(new URL(path, dist), 'utf8');

test('archive subroutes settle the view before first paint', () => {
  const html = read('archive.html');
  const head = html.slice(0, html.indexOf('</head>'));
  expect(head).toContain('data-archive-boot');
  expect(head).toContain('/^\\/archive\\/(reading|thought|ai|tools|book\\/[a-z0-9]+)$/i');
  expect(head).toContain('data-archive-ready');
  expect(head).toMatch(/removeAttribute\(["']data-archive-boot["']\)/);
  expect(head).toContain('4000');

  const afterHeader = html.slice(html.indexOf('</header>'));
  expect(afterHeader).toMatch(/^[\s\S]{0,700}article-topbar/);
  expect(afterHeader).toMatch(/^[\s\S]{0,900}archive-back/);

  expect(html).toContain('/assets/entries/mobile-20261229/archive.css?v=9f2e335ffbfd');
  expect(html).toContain('/archive-store.js?v=20261223-stage3');
  expect(html).toContain('/assets/entries/mobile-20261229/archive.js?v=01c1c16412b2');
  expect(html).toContain('id="archive-boot"');
  expect(html).toContain('class="archive-boot-book"');

  const css = read('assets/entries/mobile-20261229/archive.css');
  expect(css).toContain('html[data-archive-boot] #view-overview');
  expect(css).toContain('html[data-archive-boot] #archive-footer');
  expect(css).toContain('html[data-archive-boot] .archive-boot{display:block}');
  expect(css).toContain('archive-boot-pulse');
  expect(css).toContain('prefers-reduced-motion:no-preference');

  const js = read('assets/entries/mobile-20261229/archive.js');
  expect(js).toMatch(/removeAttribute\(["']data-archive-boot["']\)/);
});
