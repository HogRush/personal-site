import { test, expect } from 'bun:test';
import { readFileSync, existsSync } from 'node:fs';

const css = readFileSync(new URL('../dist/assets/entries/mobile-20261229/styles.css', import.meta.url), 'utf8');
const headers = () => readFileSync(new URL('../dist/_headers', import.meta.url), 'utf8');
const blog = readFileSync(new URL('../dist/blog.html', import.meta.url), 'utf8');
const articles = [...blog.matchAll(/<a class="blog-card-link" href="(\/blog\/[^"#]+)"/g)]
  .map(match => readFileSync(new URL(`../dist${match[1]}.html`, import.meta.url), 'utf8'));

test('blog list uses the compact header with a native home link', () => {
  const header = blog.match(/<header class="site-header article-topbar">([\s\S]*?)<\/header>/)?.[1] || '';
  expect(header).toMatch(/class="article-back" href="\/"/);
  expect(header.indexOf('class="article-back"')).toBeLessThan(header.indexOf('class="brand"'));
  expect(header).toContain('id="theme-toggle"');
  expect(header).toContain('id="nav-toggle"');
  expect(blog).toContain('<noscript><style>.article-topbar .header-actions { display: none; }</style></noscript>');
});

test('each article puts the back-to-blog link in its compact header', () => {
  if (!articles.length) expect(blog).toContain('class="blog-empty"');
  for (const article of articles) {
    const header = article.match(/<header class="site-header article-topbar">([\s\S]*?)<\/header>/)?.[1] || '';
    expect(header).toMatch(/class="article-back" href="\/blog"/);
    expect(header.indexOf('class="article-back"')).toBeLessThan(header.indexOf('class="brand"'));
    expect(header).toContain('id="theme-toggle"');
    expect(header).toContain('id="nav-toggle"');
    expect((article.match(/class="article-back"/g) || []).length).toBe(1);
  }
});

test('published blog articles wait for intent and keep short-lived browser freshness', () => {
  const prefetched = [...blog.matchAll(/<link rel="prefetch" href="(\/blog\/[^"#]+)"/g)].map(match => match[1]);
  expect(prefetched).toEqual([]);
  const rules = JSON.parse(blog.match(/<script type="speculationrules">([\s\S]*?)<\/script>/)[1]);
  expect(rules.prefetch).toEqual([{ where: { and: [{ href_matches: '/blog/*' }, { selector_matches: 'a.blog-card-link' }] }, eagerness: 'moderate' }]);
  expect(headers()).toMatch(/\/blog\/\*\s+Cache-Control:\s*public,\s*max-age=60/);
});

test('blog entry is animated without waiting for scroll observers', () => {
  expect(css).toMatch(/@keyframes blog-enter/);
  expect(/\.blog-page[^{}]*\.reveal[^{}]*\{[^}]*animation:[^}]*blog-enter/s.test(css)).toBe(true);
  expect(/\.article-page[^{}]*\.reveal[^{}]*\{[^}]*animation:[^}]*blog-enter/s.test(css)).toBe(true);
  expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*no-preference\)/);
  expect(/\.blog-item:nth-child\(2\)\s*\{\s*animation-delay:\s*(?:110ms|\.11s)/.test(css)).toBe(true);
});

test('blog listing and published articles share a compact footer with a native return-to-top link', () => {
  const getFooter = page => page.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0];
  const footer = getFooter(blog);
  expect(footer).toMatch(/<div class="blog-footer-row">\s*<p[^>]+>© <span id="year">\d{4}<\/span> HogRush<\/p>\s*<p[^>]+>Written by HogRush<\/p>/);
  expect(footer).toContain('https://www.linkedin.com/in/stephen-lee-work');
  expect(footer).toMatch(/href="#top"\s+aria-label="返回顶部"/);
  expect(footer).not.toContain('footer-nav');
  expect(footer).not.toContain('footer-bottom');
  for (const page of [blog, ...articles]) {
    expect(page).toContain('<body id="top"');
    expect(getFooter(page)).toBe(footer);
  }
});

test('homepage footer places the copyright and motto beside the existing social links, without footer navigation', () => {
  const homepage = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  const footer = homepage.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0];
  expect(footer).toMatch(/© <span id="year">\d{4}<\/span> HogRush<\/p>\s*<p[^>]+>保持好奇，把想法做出来<\/p>/);
  expect(footer).not.toMatch(/footer-nav|footer-bottom|brand-name/);
  expect(footer).toContain('https://www.linkedin.com/in/stephen-lee-work');
});

test('blog articles end without the mail invitation card', () => {
  for (const article of articles) {
    expect(article).not.toContain('article-invite');
    expect(article).not.toContain('有想法，随时来信。');
  }
});

test('shared CSS and JavaScript have immutable versioned caching', () => {
  expect(existsSync(new URL('../dist/_headers', import.meta.url))).toBe(true);
  expect(headers()).toMatch(/\/styles\.css\s+Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/);
  expect(headers()).toMatch(/\/script\.js\s+Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/);
});
