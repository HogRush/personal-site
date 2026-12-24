import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createArchiveAdapter, loadArchiveData } from '../scripts/data/archive.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const storeSource = readFileSync(join(root, 'src/pages/archive/archive-store.js'), 'utf8');
const sandbox = {};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(storeSource, sandbox, { filename: 'archive-store.js' });
const { validate, create } = sandbox.ArchiveStore;
const fixture = () => JSON.parse(readFileSync(join(root, 'tests/fixtures/archive-sample.json'), 'utf8'));

test('archive data adapter exposes read-only list/get/resolve over real content', () => {
  const store = createArchiveAdapter();
  expect(store.listBooks('reading').map(book => book.id)).toEqual(['B001', 'B002', 'B003']);
  expect(store.listBooks('thought').map(book => book.id)).toEqual(['J001', 'J002', 'J003', 'J004', 'J005', 'J006']);
  expect(store.listBooks().map(book => book.id)).toHaveLength(9);
  expect(store.listBooks('missing')).toEqual([]);
  expect(store.getBook('b001').title).toBe('系统之美');
  expect(store.getBook('missing')).toBe(null);
  expect(store.resolveBookId('b002')).toBe('B002');
  expect(store.resolveBookId('j006')).toBe('J006');
  expect(store.resolveBookId('missing')).toBe(null);
  expect(store.listResources('ai').map(item => item.id)).toEqual(['A001', 'A002', 'A003']);
  expect(store.listResources('tools').map(item => item.id)).toEqual(['T001', 'T002', 'T003']);
  expect(store.listResources()).toHaveLength(6);
  expect(store.getResource('t002').title).toBe('个人知识管理工具');
  expect(store.resolveResourceId('a003')).toBe('A003');
  expect(store.counts()).toEqual({ reading: 3, thought: 6, ai: 3, tools: 3 });
});

test('archive data contract accepts the real-content fixture and rejects broken data', () => {
  const sample = fixture();
  expect(validate(sample)).toEqual({ ok: true, errors: [] });
  expect(create(sample)).not.toBe(null);

  const cases = [
    ['missing field', data => { delete data.books[0].title; }, /books\[0\]: missing text field title/],
    ['duplicate id', data => { data.thoughts[0].id = 'B001'; }, /duplicate id B001/],
    ['wrong book group', data => { data.books[0].group = 'thought'; }, /books\[0\]: group must be reading/],
    ['bad chapter blocks', data => { data.books[0].chapters[0].blocks = []; }, /blocks must be a non-empty array/],
    ['unknown block type', data => { data.books[0].chapters[0].blocks[0].type = 'video'; }, /unknown block type video/],
    ['bad resource group', data => { data.resources[0].group = 'reading'; }, /resources\[0\]: group must be ai or tools/],
    ['empty notes', data => { data.resources[1].notes = []; }, /resources\[1\]: notes must be a non-empty array/],
    ['bad dimensions', data => { data.books[0].w = '50'; }, /w must be a positive number/],
  ];
  for (const [name, mutate, pattern] of cases) {
    const data = fixture();
    mutate(data);
    const report = validate(data);
    expect({ name, ok: report.ok }).toEqual({ name, ok: false });
    expect(report.errors.join('\n')).toMatch(pattern);
    expect(create(data)).toBe(null);
  }
  expect(validate(null).ok).toBe(false);
});

test('build-side archive validation reads the shared contract module', () => {
  const real = loadArchiveData();
  expect(real.report.ok).toBe(true);
  expect(real.store.listBooks()).toHaveLength(9);

  const dir = mkdtempSync(join(tmpdir(), 'hogrush-archive-'));
  try {
    const broken = join(dir, 'archive-data.js');
    writeFileSync(broken, "window.ARCHIVE_DATA = { books: [{ id: 'B001', group: 'reading' }], thoughts: [], resources: [] };");
    const result = loadArchiveData({ dataFile: broken });
    expect(result.report.ok).toBe(false);
    expect(result.store).toBe(null);
    expect(result.report.errors.join('\n')).toContain('missing text field title');

    const empty = join(dir, 'archive-empty.js');
    writeFileSync(empty, 'window.ARCHIVE_DATA = { books: [], thoughts: [], resources: [] };');
    const emptyResult = loadArchiveData({ dataFile: empty });
    expect(emptyResult.report).toEqual({ ok: true, errors: [] });
    expect(emptyResult.store.counts()).toEqual({ reading: 0, thought: 0, ai: 0, tools: 0 });

    const unparsable = join(dir, 'archive-broken.js');
    writeFileSync(unparsable, 'window.ARCHIVE_DATA = {');
    const brokenResult = loadArchiveData({ dataFile: unparsable });
    expect(brokenResult.report.ok).toBe(false);
    expect(brokenResult.store).toBe(null);
    expect(brokenResult.report.errors.join('\n')).toMatch(/invalid archive data/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('archive page renders through the adapter instead of raw data collections', () => {
  const page = readFileSync(join(root, 'src/pages/archive/archive.js'), 'utf8');
  const grace = readFileSync(join(root, 'src/pages/archive/archive-grace.js'), 'utf8');
  expect(page).toContain('ArchiveStore.create(window.ARCHIVE_DATA)');
  expect(page).not.toMatch(/\bDATA\.(books|thoughts|resources)\b/);
  expect(grace).not.toContain('window.ARCHIVE_DATA');
  expect(grace).toContain('store.getBook');
});
