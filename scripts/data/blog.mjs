import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeHtml, findElement, findElements, findTags, hasClass, stripTags } from './html.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const defaults = {
  pageFile: join(root, 'src/pages/blog/blog.html'),
  articlesDir: join(root, 'src/pages/blog/articles'),
  sitemapFile: join(root, 'src/config/seo/sitemap.xml'),
  routesFile: join(root, 'src/config/cloudflare/_routes.json'),
};

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const origin = 'https://hogrush.cc';

function isValidDate(value) {
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function parseBlogPage(html) {
  const records = [];
  const errors = [];
  const cards = findElements(html, 'article').filter(element => hasClass(element.attrs, 'blog-card'));
  if (!cards.length && !findElement(html, 'li', 'blog-empty')) {
    errors.push('blog page has no blog-card items or explicit empty state');
  }
  if (cards.length && findElement(html, 'li', 'blog-empty')) errors.push('published articles and empty state cannot coexist');

  cards.forEach((card, index) => {
    const label = `blog item ${index + 1}`;
    const link = findElement(card.inner, 'a', 'blog-card-link');
    const href = link?.attrs.href || '';
    const hrefMatch = href.match(/^\/blog\/([^/?#]+)$/);
    const slug = hrefMatch ? hrefMatch[1] : '';
    const title = link ? stripTags(link.inner) : '';
    const summary = stripTags(findElement(card.inner, 'p', 'blog-card-summary')?.inner || '');
    const tag = stripTags(findElement(card.inner, 'span', 'blog-tag')?.inner || '');
    const dateTag = findElement(card.inner, 'time', 'blog-date');
    const date = dateTag?.attrs.datetime || '';
    const readingTime = stripTags(findElement(card.inner, 'span', 'blog-time')?.inner || '');
    const pinned = hasClass(card.attrs, 'blog-card--pinned');

    if (!link) errors.push(`${label}: missing blog-card-link`);
    else if (!hrefMatch || !slugPattern.test(slug)) errors.push(`${label}: href must be /blog/<slug>, got ${href || 'nothing'}`);
    if (!title) errors.push(`${label}: missing title`);
    if (!summary) errors.push(`${label}: missing summary`);
    if (!tag) errors.push(`${label}: missing tag`);
    if (!isValidDate(date)) errors.push(`${label}: invalid date ${date || 'nothing'}`);
    if (!readingTime) errors.push(`${label}: missing reading time`);

    records.push({
      slug,
      path: slug ? `/blog/${slug}` : '',
      href,
      title,
      summary,
      tag,
      date,
      readingTime,
      pinned,
    });
  });

  const seen = new Map();
  for (const record of records) {
    if (!record.slug) continue;
    seen.set(record.slug, (seen.get(record.slug) || 0) + 1);
  }
  for (const [slug, count] of seen) {
    if (count > 1) errors.push(`duplicate blog slug: ${slug}`);
  }
  return { records, errors };
}

function readFileSafe(file, errors, label) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    errors.push(`missing ${label}: ${file}`);
    return '';
  }
}

export function loadBlogData(options = {}) {
  const pageFile = options.pageFile || defaults.pageFile;
  const articlesDir = options.articlesDir || defaults.articlesDir;
  const sitemapFile = options.sitemapFile || defaults.sitemapFile;
  const routesFile = options.routesFile || defaults.routesFile;
  const errors = [];
  const pageHtml = readFileSafe(pageFile, errors, 'blog page');
  if (!pageHtml) return { report: { ok: false, errors }, records: [], derived: { prefetchPaths: [], sitemapUrls: [] } };

  const parsed = parseBlogPage(pageHtml);
  errors.push(...parsed.errors);
  const records = parsed.records;
  const slugs = new Set(records.map(record => record.slug).filter(Boolean));
  const derived = {
    prefetchPaths: [],
    sitemapUrls: [`${origin}/blog`, ...records.filter(record => record.slug).map(record => `${origin}/blog/${record.slug}`)],
  };

  let files = [];
  try {
    files = readdirSync(articlesDir).filter(name => name.endsWith('.html')).sort();
  } catch (error) {
    // Git does not store the empty articles/ directory after the last unpublish.
    if (records.length || error.code !== 'ENOENT') errors.push(`missing articles directory: ${articlesDir}`);
  }
  for (const file of files) {
    const slug = file.slice(0, -5);
    if (!slugs.has(slug)) errors.push(`article file is not linked from the blog listing: ${file}`);
  }

  for (const record of records) {
    if (!record.slug) continue;
    const file = record.slug + '.html';
    if (!files.includes(file)) {
      errors.push(`missing article file for ${record.slug}: ${file}`);
      continue;
    }
    const article = readFileSync(join(articlesDir, file), 'utf8');
    const canonical = findTags(article, 'link').find(tag => tag.attrs.rel === 'canonical')?.attrs.href;
    if (canonical !== `${origin}/blog/${record.slug}`) {
      errors.push(`article ${file}: canonical must be ${origin}/blog/${record.slug}`);
    }
    const published = findTags(article, 'meta').find(tag => tag.attrs.property === 'article:published_time')?.attrs.content;
    if (published !== record.date) {
      errors.push(`article ${file}: article:published_time ${published || 'missing'} does not match listing date ${record.date || 'missing'}`);
    }
  }

  const links = findTags(pageHtml, 'link');
  const prefetch = links
    .filter(tag => tag.attrs.rel === 'prefetch' && (tag.attrs.href || '').startsWith('/blog/'))
    .map(tag => tag.attrs.href);
  if (new Set(prefetch).size !== prefetch.length) errors.push('blog page has duplicate prefetch links');
  // Static hints are optional. Native speculation rules select individual links
  // on intent and never need a second list of all published slugs.
  derived.prefetchPaths = prefetch;
  const listedPaths = new Set(records.map(record => record.path));
  for (const href of prefetch) {
    if (!listedPaths.has(href)) errors.push(`prefetch link is not listed in blog cards: ${href}`);
  }

  const sitemap = readFileSafe(sitemapFile, errors, 'sitemap');
  if (sitemap) {
    const locs = [...sitemap.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map(match => decodeHtml(match[1].trim()));
    const expected = new Set(derived.sitemapUrls);
    const actual = new Set(locs.filter(loc => loc === `${origin}/blog` || loc.startsWith(`${origin}/blog/`)));
    if (locs.length !== new Set(locs).size) errors.push('sitemap has duplicate URLs');
    for (const loc of expected) {
      if (!actual.has(loc)) errors.push(`sitemap is missing ${loc}`);
    }
    for (const loc of actual) {
      if (!expected.has(loc)) errors.push(`sitemap lists an unlisted blog URL: ${loc}`);
    }
  }

  const routesText = readFileSafe(routesFile, errors, 'Cloudflare routes');
  if (routesText) {
    try {
      const routes = JSON.parse(routesText);
      const retired = (Array.isArray(routes.include) ? routes.include : [])
        .filter(route => typeof route === 'string' && route.startsWith('/blog/'));
      for (const route of retired) {
        const slug = route.slice('/blog/'.length).replace(/\/+$/, '');
        if (slugs.has(slug)) errors.push(`retired blog route shadows a published article: ${route}`);
      }
    } catch {
      errors.push(`invalid Cloudflare routes JSON: ${routesFile}`);
    }
  }

  return { report: { ok: errors.length === 0, errors }, records, derived };
}

export function validateBlogData(options) {
  const { report } = loadBlogData(options);
  if (!report.ok) {
    throw new Error('Blog data contract failed:\n' + report.errors.map(error => '  - ' + error).join('\n'));
  }
  return report;
}

export function createBlogAdapter(options) {
  const { records, report, derived } = loadBlogData(options);
  if (!report.ok) {
    throw new Error('Blog data contract failed:\n' + report.errors.map(error => '  - ' + error).join('\n'));
  }
  const frozen = Object.freeze(records.map(record => Object.freeze({ ...record })));
  const bySlug = new Map(frozen.map(record => [record.slug, record]));
  const prefetchPaths = Object.freeze(derived.prefetchPaths.slice());
  const sitemapUrls = Object.freeze(derived.sitemapUrls.slice());
  return Object.freeze({
    list: () => frozen.slice(),
    prefetchPaths: () => prefetchPaths.slice(),
    sitemapUrls: () => sitemapUrls.slice(),
    get(input) {
      if (typeof input !== 'string') return null;
      let value = input.trim().split(/[?#]/)[0].replace(/\/+$/, '');
      if (value.startsWith('/blog/')) value = value.slice('/blog/'.length);
      else if (value.startsWith('blog/')) value = value.slice('blog/'.length);
      if (!value || value.includes('/')) return null;
      return bySlug.get(value) || null;
    },
    resolve(pathname) {
      if (typeof pathname !== 'string') return null;
      const path = pathname.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
      if (path === '/blog') return '/blog';
      const match = path.match(/^\/blog\/([^/]+)$/);
      if (match && bySlug.has(match[1])) return `/blog/${match[1]}`;
      return null;
    },
  });
}
