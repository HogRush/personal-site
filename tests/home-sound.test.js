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

test('the foley bank retries failed decodes and shares one result per sample rate', async () => {
  const { createFoleyCache } = await import('../src/effects/home/hog-v1/foley-cache.js');
  const cache = createFoleyCache('data:application/octet-stream;base64,AAEC');
  let calls = 0;
  const decoder = {
    sampleRate: 24000,
    decodeAudioData(bytes) {
      expect(bytes.byteLength).toBe(3);
      if (!calls++) throw Error('cannot decode');
      return { sampleRate: this.sampleRate };
    },
  };
  await expect(cache.load(decoder)).rejects.toThrow('cannot decode');
  const first = cache.load(decoder);
  expect(cache.load({ ...decoder })).toBe(first);
  expect((await first).sampleRate).toBe(24000);
  expect(cache.load(decoder)).toBe(first);
  expect((await cache.load({ ...decoder, sampleRate: 48000 })).sampleRate).toBe(48000);
  expect(calls).toBe(3);
});
