import { test, expect } from 'bun:test';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import baseline from '../scripts/release/production-baseline.json';
import { checkRemovals, contentRevision } from '../scripts/check-content.mjs';
import { digest } from '../scripts/release/manifest.mjs';
import { verifyArchiveData } from '../scripts/release/archive-data.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('push checks protect content added since the release baseline', () => {
  const workflow = Bun.YAML.parse(readFileSync(join(root, '.github/workflows/check.yml'), 'utf8'));
  const prepare = workflow.jobs.fast.steps.find(step => step.run === 'bun run release:prepare');
  expect(prepare.env.SITE_BASE).toContain('github.event.pull_request.base.sha || github.event.before');
  const pushedFrom = 'b'.repeat(40);
  expect(contentRevision(pushedFrom)).toBe(pushedFrom);
  expect(contentRevision('0'.repeat(40))).toBe(baseline.commit);
  expect(() => contentRevision('main')).toThrow('baseline commit SHA');
  const current = { articles: ['original'] };
  const previous = { articles: [...current.articles, 'new-a', 'new-b'] };
  expect(() => checkRemovals(contentRevision(pushedFrom), previous, current)).toThrow('Review removed content');
});

test('a deletion review must match the exact baseline and removed IDs', () => {
  const before = { articles: ['one', 'two', 'three'], projects: ['/work'] };
  const after = { ...before, articles: ['one', 'four', 'five'] };
  const review = { base: 'abc', removed: ['articles/three', 'articles/two'] };
  expect(() => checkRemovals('abc', before, after)).toThrow(/Review removed content/);
  expect(() => checkRemovals('abc', before, { ...before, projects: [] })).toThrow(/Review removed content/);
  expect(() => checkRemovals('abc', before, { ...before, articles: ['two', 'three'] })).not.toThrow();
  expect(() => checkRemovals('def', before, after, review)).toThrow(/Review removed content/);
  expect(() => checkRemovals('abc', before, after, { ...review, removed: [] })).toThrow(/Review removed content/);
  expect(checkRemovals('abc', before, after, review)).toEqual(review);
});

test('empty, single and larger collections publish accurate counts and retain the original archive', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-data-'));
  const stage = join(dir, 'dist');
  const read = name => readFileSync(join(stage, name), 'utf8');
  const fixture = JSON.parse(readFileSync(join(root, 'tests/fixtures/archive-sample.json'), 'utf8'));
  const data = JSON.parse(readFileSync(join(root, 'src/data/projects.json'), 'utf8'));
  const row = (href, index) => ({
    number: '0' + (index + 1), cat: 'lab', href, title: 'Demo', summary: 'Summary', type: 'Sample',
  });
  try {
    for (const file of ['src', 'scripts', 'package.json']) cpSync(join(root, file), join(dir, file), { recursive: true });
    symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
    for (const size of [0, 1, 4]) {
      const index = ['/product', '/archive', '/work', '/blog'].slice(0, size).map(row);
      writeFileSync(join(dir, 'src/data/projects.json'), JSON.stringify({ hubs: data.hubs, index, workCases: [] }));
      const books = index.map((_, i) => ({ ...fixture.books[0], id: 'B00' + (i + 1) }));
      const source = 'window.ARCHIVE_DATA = ' + JSON.stringify({ books, thoughts: [], resources: [] }) + ';';
      writeFileSync(join(dir, 'src/pages/archive/archive-data.js'), source);
      const result = Bun.spawnSync([process.execPath, 'scripts/build.mjs'], { cwd: dir });
      if (result.exitCode !== 0) throw Error(result.stderr.toString());
      expect(read('project.html')).toContain('id="po-count" aria-live="polite">0' + size + ' 项内容');
      expect(read('project.html').match(/class="po-row"/g) || []).toHaveLength(size);
      expect(read('project.html').includes('id="po-empty" hidden')).toBe(Boolean(size));
      expect(read('work.html')).toContain('class="work-empty"');
      const bytes = new Bun.Transpiler({ loader: 'js', minifyWhitespace: true, deadCodeElimination: false }).transformSync(source);
      const path = verifyArchiveData(stage, digest(bytes));
      expect(path).toMatch(/^assets\/archive-data-[0-9a-f]{12}\.js$/);
      expect(read(path)).toBe(bytes);
      const html = read('archive.html');
      writeFileSync(join(stage, 'archive.html'), html + '<script src="/archive-data.js"></script>');
      expect(() => verifyArchiveData(stage, digest(bytes))).toThrow(/exactly one/);
      writeFileSync(join(stage, 'archive.html'), html);
      writeFileSync(join(stage, path), 'changed');
      expect(() => verifyArchiveData(stage, digest(bytes))).toThrow(/differs from source/);
      writeFileSync(join(stage, 'archive-data.js'), 'changed');
      expect(() => verifyArchiveData(stage, digest(bytes))).toThrow(/Published archive data changed/);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 30000);
