import { test, expect } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
const dist = new URL('../dist/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), 'utf8');
const files = readdirSync(dist, { recursive: true });

test('compiled CSS keeps functional pseudo-classes including the time-stop hit target', () => {
  for (const path of files.filter((file) => file.endsWith('.css'))) {
    expect(read(path)).not.toMatch(/:(not|has|is|where)\s+\(/);
  }
  expect(read('assets/home-fx-v1.css')).toMatch(/#zero-guide:not\(:disabled\)\{pointer-events:auto/);
});

test('the hog effects are homepage-only and exclude preview controls and alternative artwork', () => {
  for (const file of files.filter((file) => file.endsWith('.html'))) {
    expect(read(file).includes('/assets/hog-v1/')).toBe(file === 'index.html');
  }
  const html = read('index.html');
  expect(html).toContain('data-hand="B"');
  expect(html).not.toMatch(/data-hand="A"|彩蛋试播|id="desk"/);
  expect(html).toContain('prefers-reduced-motion: reduce');
  expect(html).toContain("sessionStorage.getItem('hog.flight')");
  expect(read('assets/hog-v1/play.js')).not.toMatch(/再敲我|天怎么在转|点点金色的字/);
});

test('all module and artwork dependencies ship under the versioned effect directory', () => {
  const dir = 'assets/hog-v1/';
  const entries = files.filter((file) => file.startsWith(dir));
  expect(entries).toContain(dir + 'boar.webp');
  expect(entries).toContain(dir + 'charge-coat.webp');
  expect(read(dir + 'play.js')).not.toMatch(/cue-bar|rush-preview|rush-cue|0\.4× 慢放/);
  for (const file of entries.filter((file) => file.endsWith('.js'))) {
    for (const [, dependency] of read(file).matchAll(/from\s*['"]\.\/([^'"]+)['"]/g)) {
      expect(entries).toContain(dir + dependency.split('?')[0]);
    }
  }
});
