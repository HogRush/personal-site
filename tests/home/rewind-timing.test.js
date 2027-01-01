import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { srcURL } from '../paths.mjs';

const source = readFileSync(new URL('effects/infinity/infinity-v1.js', srcURL), 'utf8');
const between = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
// Exercise the actual continuous cut times. Whole milliseconds would already
// lose the distinctions this check is meant to catch.
const handoff = runInNewContext([
  between('function rewindDelay(', 'function renderRewind('),
  between('function rewindHandoff(', 'const choiceInk'),
  'rewindHandoff',
].join('\n'), {
  REWIND_HANDOFF: .8, REWIND_DURATION: 2350 / 1.3, REWIND_STAGGER: 32 / 1.3, DUST: 5900,
  prepareAsh() {}, b: {}, f: {}, motion: { matches: false }, CSS: { supports: () => true },
  clamp: (x, min, max) => Math.min(max, Math.max(min, x)),
  attachment: (field, x, y) => ({ threshold: field[Math.floor(y / 6)][Math.floor(x / 6)] }),
});

test('time buckets preserve the exact area-weighted handoff for cards, wind, paired navigation and footer', () => {
  for (let seed = 1; seed <= 24; seed++) {
    let random = seed;
    const cells = [];
    let area = 0;
    const tracks = [1, 2, 3, 4, 5].map((size, i) => {
      const nav = i < 2, followFooter = i === 3, projectCard = i === 4;
      const delay = (i === 0 ? 1 : i) * (32 / 1.3) + (followFooter ? 240 : 0);
      const width = projectCard ? 6.25 : 6;
      const field = Array.from({ length: size * 2 }, () => Array.from({ length: size }, () => {
        random = (1664525 * random + 1013904223) >>> 0;
        const threshold = seed % 3 ? 210 + random / 4294967296 * 4100 : 1860.625;
        cells.push({ time: delay + (2350 / 1.3) * (1 - threshold / 5900), area: width * 6 });
        area += width * 6;
        return threshold;
      }));
      return { el: { dataset: { infNavPart: nav } }, followFooter, projectCard,
        w: size * width, h: size * 12, field, rows: field };
    });
    let restored = 0;
    const expected = cells.sort((a, b) => a.time - b.time).find(item => (restored += item.area) >= area * .8);
    expect(handoff(tracks)).toBe(expected.time);
  }
});
