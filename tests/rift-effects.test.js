import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), 'utf8');

test('new-rift ships with synchronized cache versions and excludes all 8001 preview hooks', () => {
  const html = read('index.html');
  const riftJs = read('assets/rift-v1/rift.js');
  const playJs = read('assets/hog-v1/play.js');

  expect(html).toContain('/assets/rift-v1/rift.css?v=20261225-rift5');
  expect(html).toContain('/assets/rift-v1/rift.js?v=20261225-collapse2');
  expect(riftJs).toContain('./discovery.js?v=20261217-riftcopy');

  expect(riftJs).not.toMatch(/hogrush:demo-(aftershock|reset-crack|jump)/);
  expect(playJs).not.toContain('hogrush:demo-rush');
});

test('hog wall-impact and aftershock-ready events stay wired between play.js and rift.js', () => {
  const riftJs = read('assets/rift-v1/rift.js');
  const playJs = read('assets/hog-v1/play.js');

  expect(playJs).toContain('hogrush:wall-impact');
  expect(playJs).toContain('hogrush:aftershock-ready');
  expect(riftJs).toContain('hogrush:wall-impact');
  expect(riftJs).toContain('hogrush:aftershock-ready');
});

test('new-rift follows modern performance, accessibility, and reduced-motion practices', () => {
  const riftJs = read('assets/rift-v1/rift.js');
  const riftCss = read('assets/rift-v1/rift.css');
  const discoveryJs = read('assets/rift-v1/discovery.js');

  // Event-based scroll lock + early landing handoff (no overflow reflow)
  expect(riftJs).toContain('lockScroll');
  expect(riftJs).toContain('settleLanding');
  expect(riftJs).not.toContain('root.style.overflow');

  // On-demand background loop (zero idle timer in origin universe)
  expect(riftJs).toContain('syncBgLoop');

  // Accessible polite live region and keyboard focus indicator
  expect(riftJs).toContain('aria-live');
  expect(riftCss).toContain('#rift-return:focus-visible');
  expect(riftCss).toContain('.rift-sr{');

  // Reduced-motion gentle jump path & motion-safe CSS gating
  expect(riftJs).toContain('gentleTick');
  expect(riftCss).toMatch(/@media\s*\(prefers-reduced-motion:no-preference\)/);
  expect(riftCss).toMatch(/@media\s*\(prefers-reduced-motion:reduce\)/);

  // Clean animation cancellation in discovery
  expect(discoveryJs).toContain('oncancel');
});

test('six-shard shatter and returning-world transitions ship without preview hooks', () => {
  const riftJs = read('assets/rift-v1/rift.js');
  const riftCss = read('assets/rift-v1/rift.css');

  expect(riftCss).toContain('.rift-shatter-svg .rift-shard-piece');
  expect(riftCss).toContain('.rift-shatter-svg .shard-tm');
  expect(riftCss).toContain('.rift-shatter-svg .shard-bm');
  expect(riftCss).toContain('.rift-chips');
  expect(riftCss).toContain('html[data-returning]');
  expect(riftJs).toContain('shard-tm');
  expect(riftJs).toContain('shard-bm');
  expect(riftJs).toContain('data-returning');
});

test('timeline collapse engine ships with synchronized versions and no preview hooks', () => {
  const html = read('index.html');
  const riftJs = read('assets/rift-v1/rift.js');
  const collapseJs = read('assets/rift-v1/rift-collapse.js');
  const collapseCss = read('assets/rift-v1/rift-collapse.css');

  expect(html).toContain('/assets/rift-v1/rift-collapse.css?v=20261225-collapse2');
  expect(riftJs).toContain('./rift-collapse.js?v=20261225-collapse1');
  expect(riftJs).not.toMatch(/lab-1225|__rift1225|peak=1/);
  expect(collapseJs).not.toMatch(/__rift1225|home-1225|lab-1225/);
  expect(collapseCss).not.toMatch(/lab-1225-dock|lab1225/);
  expect(collapseCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  expect(collapseJs).toContain('prefers-reduced-motion');
  expect(collapseJs).not.toMatch(/\/home-1225\//);
});
