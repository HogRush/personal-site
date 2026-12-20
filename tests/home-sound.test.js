import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), 'utf8');

test('the homepage foley bank ships as one hashed asset with its CC0 credits', () => {
  const clips = read('assets/hog-v1/clips.js');
  const file = clips.match(/file\s*=\s*"([^"]+\.mp3)"/)?.[1];
  expect(file).toMatch(/^foley-[0-9a-f]{10}\.mp3$/);
  expect(existsSync(new URL('assets/hog-v1/' + file, dist))).toBe(true);
  const credits = read('assets/hog-v1/foley-credits.txt');
  expect(credits).toContain('CC0 1.0');
  expect(credits).toContain('freesound.org');
});

test('the homepage entry bundle includes the sound module and keeps relative imports out', () => {
  const html = read('index.html');
  const play = html.match(/assets\/hog-v1\/play-[0-9a-f]+\.js/)[0];
  const bundle = read(play);
  expect(bundle).toContain('hogrush.home.foley');
  expect(bundle).toContain('hogrush:glass-split');
  expect(bundle).not.toMatch(/\bfrom\s*['"]\.\//);
});
