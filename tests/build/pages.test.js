import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { pages, pageCatalog } from '../../scripts/build/pages.mjs';
import { renderPage } from '../../scripts/build/site-sources.mjs';
import { distURL } from '../paths.mjs';

test('fixed pages retain their published paths and layout contracts', () => {
  for (const file of pages.files) expect(existsSync(new URL(file, distURL))).toBe(true);
  expect(pages.destination('home/index.html')).toBe('index.html');
  expect(pages.destination('work/thordata/thordata.html')).toBe('work/thordata.html');
  expect(pages.destination('work/thordata/case.css')).toBe('work/case.css');
  expect(pages.layoutFor('work/thordata.html')).toBe('theme');
  expect(pages.layoutFor('blog.html')).toBe('standalone');
  expect(renderPage('<p>plain</p>', 'blog/a.html')).toBe('<p>plain</p>');
  expect(() => renderPage('<p>missing template</p>', 'work.html')).toThrow(/layout/);
});

test('a new section declares its page, assets and layout once', () => {
  const entry = { source: 'notes/notes.html', layout: 'theme', directory: 'lab/' };
  const catalog = pageCatalog([entry]);
  expect(catalog.files).toEqual(['lab/notes.html']);
  expect(catalog.layoutFor('lab/notes.html')).toBe('theme');
  expect(catalog.destination('notes/notes.js')).toBe('lab/notes.js');
  expect(() => catalog.destination('notes/extra.html')).toThrow(/Unregistered/);
  expect(() => catalog.destination('unlisted/notes.js')).toThrow(/Unregistered/);
  expect(() => pageCatalog([entry, { ...entry, source: 'other/notes.html' }])).toThrow(/Conflicting/);
  expect(() => pageCatalog([{ ...entry, directory: '../' }])).toThrow(/Invalid/);
  expect(() => pageCatalog([{ ...entry, layout: 'typo' }])).toThrow(/Invalid/);
  expect(() => pageCatalog([{ ...entry, directory: 'blog/' }])).toThrow(/Conflicting/);
});
