import { expectedPages } from '../scripts/regression/articles.mjs';
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const files = readdirSync(dist, { recursive: true })
  .filter(path => statSync(dist + path).isFile())
  .map(path => path.split(sep).join('/'));
const pages = files.filter(file => file.endsWith('.html'));
const read = file => readFileSync(dist + file, 'utf8');

test('every visit starts from the system theme instead of a stored light/dark preference', () => {
  expect(pages.slice().sort()).toEqual(expectedPages);
  for (const file of pages) {
    const html = read(file);
    expect(html).not.toContain("localStorage.getItem('theme')");
    expect(html).toContain("localStorage.removeItem('theme')");
  }
  const script = read('script.js');
  expect(script).not.toMatch(/getItem\(['"]theme['"]\)/);
  expect(script).not.toMatch(/setItem\(['"]theme['"]/);
  expect(script).toMatch(/removeItem\(['"]theme['"]\)/);
});
