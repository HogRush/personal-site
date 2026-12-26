import { expect, test } from 'bun:test';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const read = file => readFileSync(dist + file, 'utf8');
const exists = file => statSync(dist + file).isFile();

test('infinite-void ships only on its article with versioned same-origin assets', () => {
  const html = read('blog/ai-era-infinite-void.html');
  expect(html).toContain('最近越来越觉得，我们正在经历某种现实意义上的<button type="button" class="iv-term" aria-haspopup="dialog"');
  expect(html).toContain('/assets/infinite-void-v1/infinite-void.css?v=20261223-min1');
  expect(html).toContain('/assets/infinite-void-v1/infinite-void.js?v=20261226-fix1');
  expect(read('index.html')).not.toContain('infinite-void-v1');
  for (const asset of [
    'infinite-void.css',
    'infinite-void.js',
    'void-open.mp3',
    'void-loop.mp3',
    'void-close.mp3',
  ]) {
    expect(exists('assets/infinite-void-v1/' + asset)).toBe(true);
  }
  const js = read('assets/infinite-void-v1/infinite-void.js');
  const audio = [...js.matchAll(/\/assets\/infinite-void-v1\/([a-z-]+\.mp3)/g)].map(m => m[1]);
  expect(audio).toEqual(['void-open.mp3', 'void-loop.mp3', 'void-close.mp3']);
  for (const file of audio) {
    expect(exists('assets/infinite-void-v1/' + file)).toBe(true);
  }
});

test('overlay Japanese glyphs share one Mincho stack so 900 does not split across STSong', () => {
  const css = read('assets/infinite-void-v1/infinite-void.css');
  const js = read('assets/infinite-void-v1/infinite-void.js');
  expect((css.match(/Hiragino Mincho ProN/g) || []).length).toBeGreaterThanOrEqual(2);
  expect(js).toContain('Hiragino Mincho ProN');
});

test('domain overlay uses a native dialog with reduced-motion and background-pause guards', () => {
  const js = read('assets/infinite-void-v1/infinite-void.js');
  const css = read('assets/infinite-void-v1/infinite-void.css');
  expect(js).toContain('createElement("dialog")');
  expect(js).toContain('showModal()');
  expect(js).toContain('addEventListener("cancel"');
  expect(js).toContain('prefers-reduced-motion: reduce');
  expect(js).toContain('visibilitychange');
  expect(js).toContain('AbortController');
  expect(js).not.toContain('role="button"');
  expect(css).toContain('@media (prefers-reduced-motion:reduce)');
  expect(css).toMatch(/@media \((?:max-width:\s*640px|width<=640px)\)/);
  expect(css).not.toContain('outline:none');
});
