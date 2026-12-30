import { pages } from '../build/pages.mjs';
import { createBlogAdapter } from '../data/blog.mjs';
import baseline from '../release/production-baseline.json';

// The editor may withdraw any article, including the last one. Derive the
// expected pages from validated source data, never from the build being tested.
export const articles = createBlogAdapter().list().map(({ slug }) => 'blog/' + slug + '.html');
// Keep previously published pages in the expectation even if a catalog entry is removed.
export const expectedPages = [...new Set([
  ...pages.files,
  ...Object.keys(baseline.files).filter(file => file.endsWith('.html') && !file.startsWith('blog/')),
  ...articles,
])].sort();

export const voidArticle = 'blog/ai-era-infinite-void.html';
export const voidPublished = articles.includes(voidArticle);
// Keep exercising the actual JS, CSS and sound paths while its article is
// offline. No article text or draft is needed and the fixture never ships.
export const voidFixture = `<!doctype html><meta charset="utf-8">
  <link rel="stylesheet" href="/assets/infinite-void-v1/infinite-void.css?v=20261223-min1">
  <button type="button" class="iv-term" aria-haspopup="dialog">Test</button>
  <script src="/assets/infinite-void-v1/infinite-void-20261229.js?v=20261229-session1" defer></script>`;
