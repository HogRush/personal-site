import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { distURL } from '../paths.mjs';

const bytes = file => readFileSync(new URL(file, distURL));
const html = bytes('index.html').toString();
const entry = html.match(/<script src="(\/assets\/entries\/[^"]+\/infinity-v1\.js)\?v=\w+" defer>/)[1];
const effect = bytes(entry.slice(1)).toString();

test('production ships only the wind contour, with no lab controls or selection overrides', () => {
  expect(html + effect).not.toMatch(/rewind-review|data-preview-choice|ash-review|preview:scene|data-ash-step|ashScope|ashVersion|\/home\/runtime\/|ash-compare|整页顺序|试放响指/);
  expect(effect).not.toContain('location.search');
  expect(effect).toContain('function ashContour(');
  expect(effect).toContain('function cardField(');
  expect(effect).toContain('function paintWind(');
  expect(html).toContain('mask-image: var(--inf-nav-fade, none)');
});

test('gesture fallback files match the original audio bank byte for byte', () => {
  const bank = JSON.parse(bytes('assets/infinity-audio-v1.json'));
  expect(bank.ash).toHaveLength(6);
  for (const key of ['snap', 'rewind']) {
    const path = effect.match(new RegExp('/assets/' + key + '-[a-f0-9]{10}\\.mp3'))[0];
    expect(bytes(path.slice(1)).equals(Buffer.from(bank[key], 'base64'))).toBe(true);
  }
});
