import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import vm from 'node:vm';
import baseline from './release/production-baseline.json';
import { createArchiveAdapter } from './data/archive.mjs';
import { createBlogAdapter } from './data/blog.mjs';
import { createProjectAdapter } from './data/projects.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const reviewFile = join(root, 'docs/content-removals.json');

function inventory(articles, projects, archive) {
  return {
    articles, projects: projects.map(item => item.href),
    books: archive.books.map(item => item.id),
    thoughts: archive.thoughts.map(item => item.id),
    resources: archive.resources.map(item => item.id),
  };
}

function previous(base) {
  const text = path => git('show', base + ':' + path);
  const articles = git('ls-tree', '-r', '--name-only', base, '--', 'src/pages/blog/articles')
    .split('\n').filter(path => path.endsWith('.html')).map(path => path.split('/').at(-1).slice(0, -5));
  const window = {};
  vm.runInNewContext(text('src/pages/archive/archive-data.js'), { window }, { timeout: 1000 });
  return inventory(articles, JSON.parse(text('src/data/projects.json')).index, window.ARCHIVE_DATA);
}

function current() {
  const store = createArchiveAdapter();
  return inventory(createBlogAdapter().list().map(article => article.slug), createProjectAdapter().listIndex(), {
    books: store.listBooks('reading'), thoughts: store.listBooks('thought'), resources: store.listResources(),
  });
}

// Compare stable identifiers, not just totals: adding a replacement cannot hide deletions.
export function checkRemovals(base, before, after, review) {
  const removed = [];
  let emptied = false;
  for (const [category, ids] of Object.entries(before)) {
    const live = new Set(after[category]);
    if (ids.length && !live.size) emptied = true;
    for (const id of ids) if (!live.has(id)) removed.push(category + '/' + id);
  }
  const expected = { base, removed: removed.sort() };
  if ((emptied || removed.length >= 2) && !isDeepStrictEqual(review, expected)) {
    throw Error('Review removed content. If intentional, include this exact change in docs/content-removals.json:\n' +
      JSON.stringify(expected, null, 2));
  }
  return expected;
}

// New refs have no previous commit. Never silently fall back for a malformed
// revision or an unavailable nonzero commit: those need an explicit review.
export function contentRevision(revision) {
  if (/^0{40}$/.test(revision)) return baseline.commit;
  if (!/^[0-9a-f]{7,40}$/.test(revision || '')) throw Error('Expected a baseline commit SHA');
  return revision;
}

if (import.meta.main) {
  const revision = contentRevision(process.argv[2]);
  const base = git('rev-parse', '--verify', revision + '^{commit}');
  const review = existsSync(reviewFile) ? JSON.parse(readFileSync(reviewFile, 'utf8')) : null;
  const report = checkRemovals(base, previous(base), current(), review);
  console.log('Content checked against', base, 'removed', report.removed);
}
