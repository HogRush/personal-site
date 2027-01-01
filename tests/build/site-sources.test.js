import { distURL as dist, srcURL as src } from '../paths.mjs';
import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { renderPage } from '../../scripts/build/site-sources.mjs';

const read = (root, path) => readFileSync(new URL(path, root), 'utf8');

test('shared source parts keep core interactive and scope homepage controls to the home entry', () => {
  const css = read(dist, 'assets/entries/mobile-20261229/styles.css');
  const js = read(dist, 'assets/entries/perf-20270101/script.js');
  expect(existsSync(new URL('shared/style-parts/base.css', src))).toBe(true);
  expect(existsSync(new URL('shared/script-parts/footer-paper.inc', src))).toBe(true);
  expect(css).toContain('.po-hero.reveal');
  expect(css).toContain('blog-enter');
  const home = read(dist, 'assets/entries/perf-20270101/home.js');
  const html = read(dist, 'index.html');
  expect(js).toContain('function syncToggle');
  expect(js).not.toMatch(/initHeroHog|footerPaperPlayed/);
  expect(home).toContain('hero-hog-btn');
  expect(home).toContain('footerPaperPlayed');
  const themeAt = html.indexOf('/assets/entries/perf-20270101/script.js?');
  expect(themeAt).toBeGreaterThan(0);
  expect(themeAt).toBeLessThan(html.indexOf('/assets/entries/perf-20270101/home.js?'));
  for (const path of readdirSync(dist, { recursive: true }).filter(path => path.endsWith('.html'))) {
    const page = read(dist, path);
    expect(page).toContain('/assets/entries/perf-20270101/script.js?');
    expect(page.includes('/assets/entries/perf-20270101/home.js?')).toBe(path === 'index.html');
    if (path !== 'index.html') expect(page).toContain('data-no-paper');
  }
  expect(js).toContain('function initLocalDevIndicator');
  expect(css + js).not.toContain('@include');
  expect(readdirSync(dist)).not.toContain('partials');
  expect(readdirSync(dist)).not.toContain('style-parts');
  expect(readdirSync(dist)).not.toContain('script-parts');
});

test('page includes are opt-in, allowlisted and never published as files', () => {
  for (const name of ['product', 'project', 'work']) {
    const html = read(dist, `${name}.html`);
    const source = read(src, `pages/${name}/${name}.html`);
    expect(source).toContain('<!-- @layout page-header');
    expect(html).not.toContain('<!-- @layout');
    expect(html).toContain('<header class="site-header" data-nav="dual">');
    expect(html).toContain('<footer class="site-footer home-footer">');
    expect(html.includes('aria-current="page">项目</a>')).toBe(name === 'project');
    expect(html.includes('罗盘音效署名')).toBe(name === 'project');
  }
  expect(existsSync(new URL('layouts/', dist))).toBe(false);
  expect(existsSync(new URL('data/', dist))).toBe(false);
  expect(readdirSync(dist)).not.toContain('projects.json');
  expect(() => renderPage('<!-- @layout ../config/seo/robots.txt -->', 'project.html')).toThrow(/layout/i);
  expect(() => renderPage('<!-- @layout page-header -->', 'blog/post.html')).toThrow(/layout/i);
});

test('project data source is build-only and absent from the published tree', () => {
  expect(existsSync(new URL('data/projects.json', src))).toBe(true);
  expect(existsSync(new URL('data/projects.json', dist))).toBe(false);
  const published = readdirSync(dist, { recursive: true }).map(path => String(path).replaceAll('\\', '/'));
  expect(published.filter(path => path.includes('projects.json') || path.startsWith('data/'))).toEqual([]);
});

test('blog index and article HTML are still copied byte for byte', () => {
  const directory = new URL('pages/blog/articles/', src);
  const articles = existsSync(directory) ? readdirSync(directory).filter(file => file.endsWith('.html')) : [];
  if (!articles.length) expect(read(dist, 'blog.html')).toContain('class="blog-empty"');
  for (const file of articles) expect(read(dist, 'blog/' + file)).toBe(read(src, 'pages/blog/articles/' + file));
  expect(read(dist, 'blog.html')).toBe(read(src, 'pages/blog/blog.html'));
});