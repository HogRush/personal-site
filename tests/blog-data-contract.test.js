import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBlogAdapter, loadBlogData, validateBlogData } from '../scripts/data/blog.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sample = JSON.parse(readFileSync(join(root, 'tests/fixtures/blog-sample.json'), 'utf8'));
const origin = 'https://hogrush.cc';

function withBlog(size, run) {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-blog-data-'));
  const options = {
    pageFile: join(dir, 'blog.html'), articlesDir: join(dir, 'articles'),
    sitemapFile: join(dir, 'sitemap.xml'), routesFile: join(dir, '_routes.json'),
  };
  try {
    mkdirSync(options.articlesDir);
    const cards = [];
    const urls = [origin + '/blog'];
    for (let i = 0; i < size; i++) {
      const slug = i ? 'sample-' + i : sample.slug;
      const url = origin + '/blog/' + slug;
      cards.push(`<article class="blog-card${i ? '' : ' blog-card--pinned'}">
        <a class="blog-card-link" href="/blog/${slug}">${sample.title}</a>
        <p class="blog-card-summary">${sample.summary}</p>
        <span class="blog-tag">${sample.tag}</span>
        <time class="blog-date" datetime="${sample.date}"></time>
        <span class="blog-time">${sample.readingTime}</span>
      </article>`);
      urls.push(url);
      writeFileSync(join(options.articlesDir, slug + '.html'), `<link rel="canonical" href="${url}">
        <meta property="article:published_time" content="${sample.date}">`);
    }
    const page = cards.join('\n') || '<ul class="blog-list"><li class="blog-empty">暂时没有公开文章。</li></ul>';
    const map = urls.map(url => '<url><loc>' + url + '</loc></url>').join('\n');
    writeFileSync(options.pageFile, page);
    writeFileSync(options.sitemapFile, map);
    writeFileSync(options.routesFile, '{"include":[]}');
    run(options, page, map);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('published blog links, article files and sitemap are a single set', () => {
  const adapter = createBlogAdapter();
  const list = adapter.list();
  const articles = join(root, 'src/pages/blog/articles');
  const files = existsSync(articles) ? readdirSync(articles).filter(name => name.endsWith('.html')) : [];
  expect(validateBlogData().ok).toBe(true);
  expect(list.map(item => item.slug + '.html').sort()).toEqual(files.sort());
  expect(new Set(list.map(item => item.slug)).size).toBe(list.length);
  for (const item of list) {
    expect(Object.isFrozen(item)).toBe(true);
    expect(adapter.get(item.slug)).toEqual(item);
    expect(adapter.get(item.path + '/')).toEqual(item);
    expect(adapter.resolve(item.path + '/')).toBe(item.path);
  }
  expect(adapter.resolve('/blog/')).toBe('/blog');
  expect(adapter.get('/blog/missing/path')).toBe(null);
  expect(adapter.resolve('/project')).toBe(null);
  expect(adapter.sitemapUrls()).toEqual([origin + '/blog', ...list.map(item => origin + item.path)]);
});

for (const size of [0, 1, 8, 50]) {
  test(`blog handles ${size} posts without a growing list of prefetch hints`, () => withBlog(size, options => {
    const adapter = createBlogAdapter(options);
    expect(adapter.list()).toHaveLength(size);
    expect(adapter.prefetchPaths()).toEqual([]);
    expect(adapter.sitemapUrls()).toHaveLength(size + 1);
    if (size) expect(adapter.list()[0]).toEqual(sample);
  }));
}

test('static hints are optional but each one must be unique and refer to a live post', () => withBlog(8, (options, page) => {
  const hint = '<link rel="prefetch" href="/blog/sample-2" />';
  writeFileSync(options.pageFile, hint + page);
  expect(createBlogAdapter(options).prefetchPaths()).toEqual(['/blog/sample-2']);
  writeFileSync(options.pageFile, hint + hint + page);
  expect(loadBlogData(options).report.errors.join('\n')).toMatch(/duplicate prefetch/);
  writeFileSync(options.pageFile, hint.replace('sample-2', 'retired') + page);
  expect(loadBlogData(options).report.errors.join('\n')).toMatch(/prefetch link is not listed/);
}));

test('broken cards, missing articles, sitemap drift and retired routes fail validation', () => withBlog(2, (options, page, map) => {
  const errors = () => loadBlogData(options).report.errors.join('\n');
  for (const [broken, message] of [
    [page.replace('sample-1', sample.slug), /duplicate blog slug/],
    [page.replace(sample.summary, ''), /missing summary/],
    [page.replace(sample.date, '2026-02-31'), /invalid date/],
    [page.replace(sample.date, '2026-01-01'), /does not match listing date/],
    [page.replace(sample.slug, 'ghost'), /missing article file for ghost/],
    [page.replace(sample.slug, 'Not-Valid'), /href must be/],
    [page + '<li class="blog-empty">空</li>', /cannot coexist/],
    ['<html></html>', /no blog-card items/],
  ]) {
    writeFileSync(options.pageFile, broken);
    expect(errors()).toMatch(message);
  }
  writeFileSync(options.pageFile, page);
  writeFileSync(options.sitemapFile, map.replace(sample.slug, 'removed'));
  expect(errors()).toMatch(/sitemap is missing/);
  expect(errors()).toMatch(/sitemap lists an unlisted blog URL/);
  writeFileSync(options.sitemapFile, map);
  writeFileSync(options.routesFile, JSON.stringify({ include: [sample.path] }));
  expect(errors()).toMatch(/retired blog route shadows/);
}));
