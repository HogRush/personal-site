import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const read = path => readFileSync(new URL(path, dist), 'utf8');

test('grace assets are scoped to the archive and ship without lab controls', () => {
  const html = read('archive.html');
  expect(html.indexOf('/archive-grace.js?')).toBeGreaterThan(0);
  expect(html.indexOf('/archive-grace.js?')).toBeLessThan(html.indexOf('/archive.js?'));
  expect(html).toContain('/archive-grace.css?');
  for (const file of readdirSync(dist, { recursive: true })) {
    if (file.endsWith('.html') && file !== 'archive.html') {
      expect(read(file)).not.toContain('/archive-grace.');
    }
  }
  const script = read('archive-grace.js');
  expect(script).not.toMatch(/localhost|resetGrace|重播赐福|特效总览|preview=rest/);
  const audio = script.match(/new Audio\(["']\/([^"']+\.mp3)/)?.[1];
  expect(audio).toBe('assets/grace-v1/lightfall.mp3');
  expect(readFileSync(new URL(audio, dist)).length).toBeGreaterThan(10000);
});
