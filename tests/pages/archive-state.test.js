import { distURL } from '../paths.mjs';
import { test, expect } from 'bun:test';
import { existsSync } from 'node:fs';
import {
  readerAction, archiveRoute, pathFor, isArchivePath, resolveBookmark, pageAtPosition, pageNumber, reflowPosition
} from '../../src/pages/archive/reader-state.mjs';

const store = {
  getBook(id) {
    if (typeof id !== 'string') return null;
    if (id.toUpperCase() === 'B111') return { id: 'B111', group: 'reading', chapters: [{}, {}] };
    if (id.toUpperCase() === 'M999') return { id: 'M999', group: 'thought', chapters: [{}] };
    return null;
  },
};
const pages = [
  { index: 0, chapter: 0, offset: 0 },
  { index: 1, chapter: 0, offset: 80 },
  { index: 2, chapter: 1, offset: 0 },
  { index: 3, chapter: 1, offset: 20 },
];

test('archive routes resolve canonical groups and distinguish unavailable books from other paths', () => {
  for (const group of ['reading', 'thought', 'tools', 'ai']) {
    const route = archiveRoute('/Archive/' + group.toUpperCase() + '/?x=1', store);
    expect(pathFor(route)).toBe('/archive/' + group);
  }
  expect(archiveRoute('/archive/book/b111.html', store)).toEqual({ view: 'reading', book: 'B111' });
  expect(archiveRoute('/archive/book/M999', store)).toEqual({ view: 'thought', book: 'M999' });
  expect(pathFor(archiveRoute('/archive/book/m999/', store))).toBe('/archive/book/M999');
  for (const path of ['/archive/book', '/archive/book/a-b', '/archive/book/B404', '/archive/book/b111/extra']) {
    expect(archiveRoute(path, store).missingBook).toBe(true);
  }
  expect(archiveRoute('/archive/index', store).missingBook).toBe(false);
  expect(isArchivePath('/archive.html')).toBe(true);
  expect(isArchivePath('/archiveX')).toBe(false);
  expect(existsSync(new URL('reader-state.mjs', distURL))).toBe(false);
});

test('invalid or stale local bookmarks are ignored and chapter offsets survive repagination', () => {
  const mark = { id: 'B111', chapter: 1, offset: 12 };
  expect(resolveBookmark(mark, store)).toEqual(mark);
  for (const invalid of [null, { ...mark, id: 'X' }, { ...mark, chapter: 2 }, { ...mark, offset: -1 }, { ...mark, offset: 2.1 }]) {
    expect(resolveBookmark(invalid, store)).toBeNull();
  }
  expect(pageAtPosition(pages, mark)).toBe(2);
  expect(pageAtPosition(pages, { ...mark, offset: 20 })).toBe(3);
  expect(pageAtPosition([], mark)).toBe(0);
  expect(pageNumber(null)).toBe(1);
  expect(pageNumber(pages[3])).toBe(5);
  const position = { cursor: 1, anchor: 1, directory: true };
  const old = [pages[0], { ...mark, offset: 24 }];
  expect(reflowPosition(position, old, pages, [0, 2])).toEqual({ cursor: 3, anchor: 2, directory: true });
  expect(reflowPosition(position, [], [], [])).toEqual({ cursor: 0, anchor: 0, directory: true });
  expect(position.cursor).toBe(1);
});

test('browser navigation can reverse a closing book without pushing a duplicate history entry', () => {
  const open = store.getBook('B111');
  const book = archiveRoute('/archive/book/B111', store);
  const shelf = archiveRoute('/archive/reading', store);
  expect(readerAction(book, null, false)).toBe('open');
  expect(readerAction(book, open, false)).toBe('keep');
  expect(readerAction(shelf, open, false)).toBe('return');
  expect(readerAction(shelf, open, true)).toBe('finishing');
  expect(readerAction(book, open, true)).toBe('reverse');
  expect(readerAction(archiveRoute('/archive/tools', store), open, true)).toBe('view');
  expect(readerAction(archiveRoute('/archive/book/M999', store), open, false)).toBe('open');
});
