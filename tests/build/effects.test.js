import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { distURL } from '../paths.mjs';
import { effectDestination } from '../../scripts/build/effects.mjs';
import { isBuildSource } from '../../scripts/build/site-sources.mjs';

test('effect grouping keeps the original module, sheet and theme URLs', () => {
  for (const [source, output] of [
    ['rift/collapse/peak-glass.js', 'rift-v1/peak-glass.js'],
    ['rift/worlds/bit-icons.svg', 'rift-v1/bit-icons.svg'],
    ['rift/worlds/logos/hog-neo.webp', 'rift-v1/logos/hog-neo.webp'],
    ['rift/time-slip/time-slip.js', 'rift-v1/time-slip.js'],
    ['rift/time-slip/time-slip-atlas.js', 'rift-v1/time-slip-atlas.js'],
    ['home/hog-v1/play.js', 'hog-v1/play.js'],
    ['infinity/power-turn.webp', 'power-turn.webp'],
  ]) expect(effectDestination(source)).toBe('assets/' + output);
  expect(() => effectDestination('rift/experiment/preview.js')).toThrow(/Unregistered/);
  expect(() => effectDestination('unregistered/test.js')).toThrow(/Unregistered/);
});

test('authoring instructions and local lint settings never become public assets', () => {
  expect(isBuildSource('AGENTS.md')).toBe(true);
  expect(isBuildSource('effects/rift/eslint.config.mjs')).toBe(true);
  expect(isBuildSource('effects/rift/AGENTS.md')).toBe(true);
  expect(isBuildSource('effects/rift/rift.js')).toBe(false);
  const files = readdirSync(distURL, { recursive: true });
  expect(files.filter(name => /AGENTS\.md|eslint\.config\.mjs/.test(name))).toEqual([]);
});
