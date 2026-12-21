import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8');
const dir = 'assets/blog-draw-v1/';

test('the draw is scoped to the blog and ships without the forced preview mode', () => {
  const blog = read('blog.html');
  expect(blog).toContain('id="draw"');
  expect(blog).toContain('aria-haspopup="dialog" hidden');
  expect(blog).toContain('/' + dir + 'deck.js?v=');
  expect(read('index.html')).not.toContain(dir);
  expect(read(dir + 'deck.js')).not.toMatch(/localhost|URLSearchParams|[?]joker/);
});

test('the Joker reveal ships the Jinx layer without preview-only hooks', () => {
  const blog = read('blog.html');
  const js = read(dir + 'deck.js');
  expect(blog).toContain('id="jinx-echo"');
  expect(blog).toContain('aria-hidden="true"');
  expect(blog).not.toContain('draw-joker');
  expect(blog).not.toContain('crown-wave.png');
  expect(blog).not.toMatch(/rel="preload"[^>]*crown/);
  expect(js).toContain('/assets/blog-draw-v1/crown-toon.webp');
  expect(js).not.toMatch(/draw-joker|forceJoker|URLSearchParams/);
  const css = read(dir + 'deck.css');
  expect(css).toContain('#jinx-echo');
  expect(css).not.toMatch(/infinite/);
  expect(blog).toContain('/assets/blog-draw-v1/crown-toon.webp');
});

test('the Joker art stays lazy and compressed for page speed', () => {
  const art = readFileSync(new URL('../dist/' + dir + 'crown-toon.webp', import.meta.url));
  expect(art.toString('ascii', 0, 4)).toBe('RIFF');
  expect(art.toString('ascii', 8, 12)).toBe('WEBP');
  expect(art.byteLength).toBeLessThan(600000);
  expect(read(dir + 'deck.css')).toContain('crown-toon.webp');
});

test('built selectors still target controls inside the draw dialog', () => {
  const css = read(dir + 'deck.css');
  expect(css).toContain('#table *:focus-visible');
  expect(css).toContain('#table.leaving *:is(');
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
