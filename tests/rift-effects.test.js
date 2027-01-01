import { test, expect } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), 'utf8');

test('new-rift ships with synchronized cache versions and excludes all 8001 preview hooks', () => {
  const html = read('index.html');
  const riftJs = read('assets/rift-v1/rift-20270101.js');
  const playJs = read('assets/hog-v1/play-entry-20261229b.js');

  expect(html).toContain('/assets/rift-v1/rift-20261229.css?v=a73f9bca90a3');
  expect(html).toContain('/assets/rift-v1/rift-20270101.js?v=20270101-world1');
  expect(riftJs).toContain('./discovery.js?v=deda1f0967fa');
  expect(riftJs).toContain('./ruins.js?v=6fdd4d3997ae');

  expect(riftJs).not.toMatch(/hogrush:demo-(aftershock|reset-crack|jump)/);
  expect(playJs).not.toContain('hogrush:demo-rush');
});

test('hog wall-impact and aftershock-ready events stay wired between play.js and rift.js', () => {
  const riftJs = read('assets/rift-v1/rift-20270101.js');
  const playJs = read('assets/hog-v1/play-entry-20261229b.js');

  expect(playJs).toContain('hogrush:wall-impact');
  expect(playJs).toContain('hogrush:aftershock-ready');
  expect(riftJs).toContain('hogrush:wall-impact');
  expect(riftJs).toContain('hogrush:aftershock-ready');
});

test('new-rift follows modern performance, accessibility, and reduced-motion practices', () => {
  const riftJs = read('assets/rift-v1/rift-20270101.js');
  const riftCss = read('assets/rift-v1/rift-20261229.css');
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
  expect(discoveryJs).not.toMatch(/rift-whisper|切换深浅模式|切换世界线/);
  expect(riftCss).not.toContain('.rift-whisper');
  expect(riftJs).not.toMatch(/裂纹已出现，点击继续充能|RETURNING TO PRIME TIMELINE/);
  expect(riftJs).toContain('正在返回主宇宙');
});

test('six-shard shatter and returning-world transitions ship without preview hooks', () => {
  const riftJs = read('assets/rift-v1/rift-20270101.js');
  const riftCss = read('assets/rift-v1/rift-20261229.css');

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
  const riftJs = read('assets/rift-v1/rift-20270101.js');
  const collapseJs = read('assets/rift-v1/rift-collapse-20261229.js');
  const collapseCss = read('assets/rift-v1/rift-collapse.css');

  expect(html).toContain('/assets/rift-v1/rift-collapse.css?v=20261225-collapse2');
  expect(riftJs).toContain('./rift-collapse-20261229.js?v=20261229-glass3');
  expect(riftJs).not.toMatch(/lab-1225|__rift1225|peak=1/);
  expect(collapseJs).not.toMatch(/__rift1225|home-1225|lab-1225/);
  expect(collapseCss).not.toMatch(/lab-1225-dock|lab1225/);
  expect(collapseCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  expect(collapseJs).toContain('prefers-reduced-motion');
  expect(collapseJs).not.toMatch(/\/home-1225\//);
});

test('parallel-universe logo set and return flow ship without 8001 preview hooks', () => {
  const html = read('index.html');
  const riftJs = read('assets/rift-v1/rift-20270101.js');
  const riftCss = read('assets/rift-v1/rift-20261229.css');
  const worlds = read('assets/rift-v1/rift-worlds-20261229.js');
  expect(riftJs).toContain('./rift-worlds-20261229.js?v=20261229-world3');
  const worldNav = read('assets/rift-v1/world-nav.css');

  expect(html).toContain('/assets/rift-v1/world-nav.css?v=20261226-return1');
  for (const id of ['crt', 'win', 'neo', 'void', 'ink', 'manga']) {
    expect(existsSync(new URL(`assets/rift-v1/logos/hog-${id}.webp`, dist))).toBe(true);
  }
  expect(worlds).toContain('/assets/rift-v1/logos/hog-neo.webp?v=20261226-return1');
  expect(worlds).toContain('/assets/rift-v1/logos/hog-manga.webp?v=20261226-return1');
  expect(riftJs).not.toMatch(/__lab|data-lab-hat|lab:world-changed/);
  expect(riftCss).not.toMatch(/data-lab-hat|data-legacy-logo/);
  expect(riftCss).toContain('[data-world=neo] .hog-face [data-part=hat]');
  expect(riftCss).toContain('html[data-world] #hero-hog-btn');
  expect(worldNav).toContain('[data-world=ink] .brand-mark');
});

test('Home glass peak, dusk signal and finale choice ship without preview-only hooks', () => {
  const html = read('index.html');
  const riftJs = read('assets/rift-v1/rift-20270101.js');
  const riftCss = read('assets/rift-v1/rift-20261229.css');
  const collapseJs = read('assets/rift-v1/rift-collapse-20261229.js');
  const infinityJs = read('assets/entries/perf-20270101/infinity-v1.js');
  const choiceCss = read('assets/choice.css');

  expect(html).toContain('<style>' + choiceCss + '</style>');
  expect(html).not.toContain('href="/assets/choice.css');
  expect(html).toContain('/assets/crystal-turn.js?v=20261227-turn1');
  expect(html).toContain('/assets/entries/perf-20270101/infinity-v1.js?v=20270101perf1');
  expect(html).toContain('<div id="rift-dusk" aria-hidden="true" data-snap-ignore data-html2canvas-ignore></div>');
  expect(html).toContain('<button class="inf-end-destroy" type="button" data-infinity-pick-power disabled>');
  expect(html).not.toMatch(/review\.js|__lab|data-legacy-logo|preview:scene/);

  expect(collapseJs).toContain('./peak-glass.js?v=20261227-glass1');
  expect(collapseJs).toContain('updateGlass(peakPlane');
  expect(collapseJs).toContain('prepareHeader(headerEl');
  expect(riftJs).toContain('function trackTimelineLight()');
  expect(riftCss).toContain(':is(#theme-toggle,#rift-signal)');
  expect(choiceCss).not.toContain('#review');
  expect(infinityJs).toContain('function choosePower()');
  expect(infinityJs).toContain('function confirmFinale()');
  expect(infinityJs).not.toContain('preview:scene');
  for (const asset of ['time-still.webp', 'power-still.webp', 'time-turn.webp', 'power-turn.webp']) {
    expect(existsSync(new URL(`assets/${asset}`, dist))).toBe(true);
  }
  expect(existsSync(new URL('assets/rift-v1/peak-glass.js', dist))).toBe(true);
  expect(existsSync(new URL('assets/crystal-turn.js', dist))).toBe(true);
});

test('peak time slip ships the complete 134-frame atlas without preview controls', async () => {
  const html = read('index.html');
  const path = 'assets/rift-v1/';
  expect(html).toContain("import('/assets/rift-v1/time-slip-20270101.js?v=20270101-stage1')");
  expect(html + read(path + 'time-slip-20270101.js')).not.toMatch(/slip-(tools|play|seek|slow|detail)/);
  const { frames, sheets } = await import(new URL(path + 'time-slip-atlas.js', dist).href);
  expect(frames).toHaveLength(134);
  expect(frames[71]).toBeNull();
  expect(frames.filter(Boolean).every(([page]) => sheets[page])).toBe(true);
  for (const sheet of sheets) {
    const bytes = readFileSync(new URL(path + sheet, dist));
    expect(sheet).toEndWith('-' + Bun.SHA256.hash(bytes, 'hex').slice(0, 12) + '.webp');
  }
});
