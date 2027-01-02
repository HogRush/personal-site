import { assembleShared } from '../../scripts/build/site-sources.mjs';
import { minifyCss } from '../../scripts/build/minify-css.mjs';
import { distURL as dist } from '../paths.mjs';
import { test, expect } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
const read = (file) => readFileSync(new URL(file, dist), 'utf8');
const files = readdirSync(dist, { recursive: true });

test('compiled CSS keeps functional pseudo-classes including the time-stop hit target', () => {
  for (const path of files.filter((file) => file.endsWith('.css'))) {
    expect(read(path)).not.toMatch(/:(not|has|is|where)\s+\(/);
  }
  expect(read('assets/home-fx-v1.css')).toMatch(/#zero-guide:not\(:disabled\)\{pointer-events:auto/);
});

test('the hog effects are homepage-only and exclude preview controls and alternative artwork', () => {
  for (const file of files.filter((file) => file.endsWith('.html'))) {
    expect(read(file).includes('/assets/hog-v1/')).toBe(file === 'index.html');
  }
  const html = read('index.html');
  expect(html).toContain('data-hand="B"');
  expect(html).not.toMatch(/data-hand="A"|彩蛋试播|id="desk"/);
  expect(html).toContain('prefers-reduced-motion: reduce');
  expect(html).toContain("sessionStorage.getItem('hogrush.home.intro')");
  expect(html).toContain("sessionStorage.setItem('hogrush.home.intro'");
  expect(html).toContain('document.referrer');
  expect(html).not.toContain("'hog.flight'");
  expect(read('assets/hog-v1/play-entry-20270102.js')).not.toMatch(/再敲我|天怎么在转|点点金色的字/);
});

test('all module and artwork dependencies ship under the versioned effect directory', () => {
  const dir = 'assets/hog-v1/';
  const entries = files.filter((file) => file.startsWith(dir));
  expect(entries).toContain(dir + 'boar.webp');
  expect(entries).toContain(dir + 'charge-coat.webp');
  expect(read(dir + 'play-entry-20270102.js')).not.toMatch(/cue-bar|rush-preview|rush-cue|0\.4× 慢放/);
  for (const file of entries.filter((file) => file.endsWith('.js'))) {
    for (const [, dependency] of read(file).matchAll(/from\s*['"]\.\/([^'"]+)['"]/g)) {
      expect(entries).toContain(dir + dependency.split('?')[0]);
    }
  }
});

test('home keeps compiled effect styles in cascade order without extra blocking links', () => {
  const html = read('index.html');
  const main = html.indexOf('<style>' + minifyCss(assembleShared('home.css')) + '</style>');
  const ux = html.indexOf('<style>' + read('assets/entries/mobile-20261229/home-ux.css') + '</style>');
  expect(html).not.toMatch(/<link rel="stylesheet" href="[^"]*\/(?:styles|home-ux)\.css/);
  const fx = html.indexOf('<style>' + read('assets/home-fx-v1.css') + '</style>');
  const worlds = html.indexOf('href="/assets/rift-v1/rift-20261229.css');
  const hog = html.indexOf('<style>' + read('assets/hog-v1/home.css') + '</style>');
  expect(main).toBeGreaterThan(0);
  expect(html).toContain('.card--live .card-link:after');
  expect(html).not.toContain('.article-body .article-quote');
  expect(fx).toBeGreaterThan(main);
  expect(worlds).toBeGreaterThan(fx);
  expect(hog).toBeGreaterThan(worlds);
  expect(ux).toBeGreaterThan(hog);
  for (const [, dependency] of read('assets/rift-v1/rift-20270101.js').matchAll(/from\s*['"]\.\/([^'"]+)['"]/g)) {
    expect(html).toContain('rel="modulepreload" href="/assets/rift-v1/' + dependency + '"');
  }
  expect(html).not.toContain('data-inline');
});

test('cold intro fetches both assets before styles and uses one shared charge module', () => {
  const html = read('index.html');
  const head = html.slice(0, html.indexOf('<style>'));
  expect(head).toContain("sessionStorage.getItem('hogrush.home.intro')");
  expect(head).toContain('intro=1');
  expect(head).toContain('/assets/hog-v1/boar.webp');
  const flight = head.match(/assets\/hog-v1\/flight-[a-f0-9]+\.js/)[0];
  expect(read(flight)).toBe(read('assets/hog-v1/flight-entry-20270102.js'));
  const play = html.match(/assets\/hog-v1\/play-[a-f0-9]+\.js/)[0];
  expect(read(play)).not.toMatch(/\bfrom\s*['"]\.\//);
  expect(read(play)).toContain('charge-coat.webp');
  expect(html).toContain('script.src = flight.href');
  const gait = file => read('assets/hog-v1/' + file).match(/gait-20270101\.js\?v=[\w-]+/)?.[0];
  expect(gait('play-entry-20270102.js')).toBeTruthy();
  expect(gait('play-entry-20270102.js')).toBe(gait('gallop-20270101.js'));
});

test('world medallion tip, capsule hint, and image-only breathing stay protected', () => {
  const fx = read('assets/home-fx-v1.css');
  const inf = read('assets/entries/fast-20270102/infinity-v1.js');

  expect(fx).toContain('content:"THE WORLD"');
  expect(fx).toContain('transform:scale(.58)');
  expect(fx).toContain('#zero-guide.world-in img{animation:4.6s ease-in-out .54s infinite zero-breathe}');
  expect(fx).not.toMatch(/#zero-guide\.world-in\{animation:[^}]*infinite zero-breathe/);
  expect(fx).toContain('border-left:2.5px solid var(--bubble-accent)');
  expect(fx).toContain('#hero-hog-btn:has(>.hero-logo[data-snap-gone]) .hog-face');
  expect(fx).toContain('#hero-hog-btn:has(>.hero-logo[data-snap-gone]) .hog-nap');
  expect(fx).toContain('#hero-hog-btn:has(>.hero-logo[data-snap-clipping]) .hog-nap');
  expect(inf).toContain('function hogFace');
  expect(inf).toContain('nightCap');
  expect(inf).toContain('world.webp?v=20261225-matte1');
});
