import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8');
const dir = 'assets/blog-draw-v1/';

test('the draw is scoped to the blog and ships without the forced preview mode', () => {
  const blog = read('blog.html');
  expect(blog).toContain('id="draw"');
  expect(blog).toContain('aria-haspopup="dialog" hidden');
  expect(blog).toContain('/' + dir + 'deck-c19d523c5406.js?v=');
  expect(read('index.html')).not.toContain(dir);
  expect(read(dir + 'deck-c19d523c5406.js')).not.toMatch(/localhost|URLSearchParams|[?]joker/);
});

test('the Joker reveal ships the Jinx layer without preview-only hooks', () => {
  const blog = read('blog.html');
  const js = read(dir + 'deck-c19d523c5406.js');
  expect(blog).toContain('id="jinx-echo"');
  expect(blog).toContain('aria-hidden="true"');
  expect(blog).not.toContain('draw-joker');
  expect(blog).not.toContain('crown-wave.png');
  expect(blog).not.toMatch(/rel="preload"[^>]*crown/);
  expect(js).toContain('/assets/blog-draw-v1/crown-toon-768.webp');
  expect(js).not.toMatch(/draw-joker|forceJoker|URLSearchParams/);
  const css = read(dir + 'deck-mobile-20261229.css');
  expect(css).toContain('#jinx-echo');
  expect(css).not.toMatch(/infinite/);
  expect(blog).toContain('/assets/blog-draw-v1/crown-toon-768.webp');
});

test('the Joker art stays lazy, compressed, and retires the old plates', () => {
  const art = readFileSync(new URL('../dist/' + dir + 'crown-toon-768.webp', import.meta.url));
  expect(art.toString('ascii', 0, 4)).toBe('RIFF');
  expect(art.toString('ascii', 8, 12)).toBe('WEBP');
  expect(art.byteLength).toBeLessThan(200000);
  expect(read('blog.html')).toContain('/assets/blog-draw-v1/crown-toon-768.webp');
  expect(read('blog.html')).toContain('/assets/blog-draw-v1/deck-mobile-20261229.css?v=b6ff8a69c0a8');
  expect(read('blog.html')).toContain('/assets/blog-draw-v1/deck-c19d523c5406.js?v=c19d523c5406');
  expect(read(dir + 'deck-c19d523c5406.js')).toContain('/assets/blog-draw-v1/crown-toon-768.webp');
  expect(read(dir + 'deck-mobile-20261229.css')).toContain('crown-toon-768.webp');
  for (const file of ['crown-toon.webp', 'crown.webp', 'crown-wave.webp']) {
    expect(existsSync(new URL('../dist/' + dir + file, import.meta.url))).toBe(false);
  }
  expect(existsSync(new URL('../dist/assets/hogrush-logo-464.webp', import.meta.url))).toBe(false);
});

test('built selectors still target controls inside the draw dialog', () => {
  const css = read(dir + 'deck-mobile-20261229.css');
  expect(css).toMatch(/#table \*?:focus-visible/);
  expect(css).toMatch(/#table\.leaving \*?:is\(/);
  expect(css).toMatch(/#table:has\(#secret:not\(\[hidden\]\)\)\s*>\s*:is\(#pack/);
});

test('sound samples match the PCM format read by the card player', () => {
  for (const name of ['cut', 'tap', 'riffle', 'flip', 'turn', 'fan', 'chime']) {
    const data = readFileSync(new URL('../dist/' + dir + 'sounds/' + name + '.wav', import.meta.url));
    expect(data.toString('ascii', 0, 4)).toBe('RIFF');
    expect(data.readUInt16LE(20)).toBe(1);
    expect(data.readUInt16LE(22)).toBe(1);
    expect(data.readUInt32LE(24)).toBe(44100);
    expect(data.readUInt16LE(34)).toBe(16);
    expect(data.toString('ascii', 36, 40)).toBe('data');
    expect(data.readUInt32LE(40)).toBe(data.length - 44);
  }
});

test('result actions use 44px capsule buttons and semantic subtitle lines', () => {
  const css = read(dir + 'deck-mobile-20261229.css');
  expect(css).toContain('.card-sub-line{');
  expect(css).toMatch(/#actions #read,#actions #again\{[^}]*border-radius:999px/);
  expect(css).toMatch(/#actions #read,#actions #again\{[^}]*min-height:44px/);
  expect(css).toContain('.royal #actions #again{background:#23070d75');
});
