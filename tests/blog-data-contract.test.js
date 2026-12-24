import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBlogAdapter, loadBlogData, validateBlogData } from '../scripts/data/blog.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const file = name => join(root, 'src/pages/blog', name);
const sample = JSON.parse(readFileSync(join(root, 'tests/fixtures/blog-sample.json'), 'utf8'));
const pageHtml = () => readFileSync(file('blog.html'), 'utf8');

function withTemp(files, run) {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-blog-data-'));
  try {
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('blog adapter lists published posts and resolves article paths', () => {
  const adapter = createBlogAdapter();
  const list = adapter.list();
  expect(list).toHaveLength(7);
  expect(list[0]).toEqual(sample);
  expect(Object.isFrozen(list[0])).toBe(true);
  expect(new Set(list.map(item => item.slug)).size).toBe(7);
  expect(adapter.get('why-i-created-hogrush')).toEqual(sample);
  expect(adapter.get('/blog/why-i-created-hogrush/')).toEqual(sample);
  expect(adapter.get('missing')).toBe(null);
  expect(adapter.get('/blog/missing')).toBe(null);
  expect(adapter.get('a-snap-and-a-hello')).toBe(null);
  expect(adapter.resolve('/blog')).toBe('/blog');
  expect(adapter.resolve('/blog/')).toBe('/blog');
  expect(adapter.resolve('/blog/why-i-created-hogrush/')).toBe('/blog/why-i-created-hogrush');
  expect(adapter.resolve('/blog/missing')).toBe(null);
  expect(adapter.resolve('/project')).toBe(null);
  expect(new Set(adapter.prefetchPaths())).toEqual(new Set(list.map(item => item.path)));
  expect(adapter.sitemapUrls()).toEqual([
    'https://hogrush.cc/blog',
    ...list.map(item => 'https://hogrush.cc' + item.path),
  ]);
  expect(loadBlogData().derived.prefetchPaths).toHaveLength(7);
});

test('blog data contract accepts real content and reports broken source data', () => {
  expect(loadBlogData().report).toEqual({ ok: true, errors: [] });
  expect(validateBlogData().ok).toBe(true);

  let result = withTemp({
    'blog.html': pageHtml().replaceAll('/blog/recent-tools-and-workflow', '/blog/why-i-created-hogrush'),
  }, dir => loadBlogData({ pageFile: join(dir, 'blog.html') }));
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/duplicate blog slug: why-i-created-hogrush/);

  result = withTemp({
    'blog.html': pageHtml().replace('<p class="blog-card-summary">把想法做出来，把过程留下来。</p>', '<p class="blog-card-summary"></p>'),
  }, dir => loadBlogData({ pageFile: join(dir, 'blog.html') }));
  expect(result.report.errors.join('\n')).toMatch(/missing summary/);

  result = withTemp({
    'blog.html': pageHtml().replace('datetime="2026-08-09"', 'datetime="2026-02-31"'),
  }, dir => loadBlogData({ pageFile: join(dir, 'blog.html') }));
  expect(result.report.errors.join('\n')).toMatch(/invalid date 2026-02-31/);

  result = withTemp({
    'blog.html': pageHtml().replace('<link rel="prefetch" href="/blog/why-i-created-hogrush" />\n', ''),
  }, dir => loadBlogData({ pageFile: join(dir, 'blog.html') }));
  expect(result.report.errors.join('\n')).toMatch(/missing prefetch: \/blog\/why-i-created-hogrush/);

  result = withTemp({
    'blog.html': pageHtml().replaceAll('/blog/why-i-created-hogrush', '/blog/ghost'),
  }, dir => loadBlogData({ pageFile: join(dir, 'blog.html') }));
  expect(result.report.errors.join('\n')).toMatch(/missing article file for ghost: ghost\.html/);

  result = withTemp({
    'sitemap.xml': readFileSync(join(root, 'src/config/seo/sitemap.xml'), 'utf8')
      .replace('<loc>https://hogrush.cc/blog/why-i-created-hogrush</loc>', '<loc>https://hogrush.cc/blog/removed-from-list</loc>'),
  }, dir => loadBlogData({ sitemapFile: join(dir, 'sitemap.xml') }));
  expect(result.report.errors.join('\n')).toMatch(/sitemap is missing https:\/\/hogrush\.cc\/blog\/why-i-created-hogrush/);
  expect(result.report.errors.join('\n')).toMatch(/sitemap lists an unlisted blog URL: https:\/\/hogrush\.cc\/blog\/removed-from-list/);

  result = withTemp({
    'routes.json': JSON.stringify({ version: 1, include: ['/blog/why-i-created-hogrush'], exclude: [] }),
  }, dir => loadBlogData({ routesFile: join(dir, 'routes.json') }));
  expect(result.report.errors.join('\n')).toMatch(/retired blog route shadows a published article: \/blog\/why-i-created-hogrush/);

  result = withTemp({
    'blog.html': pageHtml().replace('<a class="blog-card-link" href="/blog/why-i-created-hogrush">', '<a class="blog-card-link" href="/blog/Not-Valid">'),
  }, dir => loadBlogData({ pageFile: join(dir, 'blog.html') }));
  expect(result.report.errors.join('\n')).toMatch(/href must be \/blog\/<slug>/);

  result = withTemp({ 'blog.html': '<html><body></body></html>' }, dir => loadBlogData({ pageFile: join(dir, 'blog.html') }));
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/blog page has no blog-card items/);

  expect(readFileSync(join(root, 'src/config/cloudflare/_routes.json'), 'utf8')).toContain('/blog/a-snap-and-a-hello');
});
