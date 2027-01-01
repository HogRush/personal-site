import { distURL as dist } from '../paths.mjs';
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = path => readFileSync(new URL(path, dist), 'utf8');
const has = path => existsSync(fileURLToPath(new URL(path, dist)));

test('project page ships the hanging compass as a progressive enhancement', () => {
  const html = read('project.html');
  expect(html).toContain('class="po-hero-main hanging"');
  expect(html).toContain('<span id="stroke">变</span>');
  expect(html).toContain('id="discover"');
  expect(html).toContain('/assets/compass-v1/compass-still.webp');
  expect(html).toContain('<link rel="preload" href="/assets/compass-v1/compass-still.webp" as="image" type="image/webp" fetchpriority="high" />');
  expect(html).toContain("classList.add('still-ready')");
  expect(html).toContain('/assets/compass-v1/cord.css?v=20261226-compass4');
  expect(html).toContain('/assets/compass-v1/compass-20270101.js?v=20270101-texture2');
  expect(html).toContain('/assets/compass-v1/compass-audio.txt');
  expect(html).not.toContain('po-random');
  expect(html).toMatch(/\/assets\/pilot\/project-[a-f0-9]{12}\.js/);
  expect(read('project.js')).not.toContain('po-random');
  expect(read('project.js')).not.toContain('randomBtn');
  expect(html).not.toContain('three.js');
  expect(html).not.toContain('罗盘预览');
  expect(html).not.toContain('compass-06');
  expect(html).not.toContain('data:image/webp');
});

test('the compass entry loads WebGL on intent and keeps its fallbacks', () => {
  const entry = read('assets/compass-v1/compass-20270101.js');
  expect(entry).not.toMatch(/from\s*["']\.\/cord(?:-[\w-]+)?\.js/);
  expect(entry).toMatch(/import\(["']\.\/cord-20270101\.js\?v=20270101-texture2/);
  expect(entry).toMatch(/from\s*["']\.\/gesture\.js\?v=20261226-gesture1["']/);
  const cord = read('assets/compass-v1/cord-20270101.js');
  expect(cord).toMatch(/async function mount/);
  expect(cord).toContain('compileAsync');
  expect(cord).toContain('./studio-20270101.js?v=20270101-texture2');
  expect(read('assets/compass-v1/studio-20270101.js')).toContain('./model-20270101.js?v=20270101-texture2');
  // An open project tab can still start the previous module graph on hover.
  expect(read('assets/compass-v1/compass.js')).toContain('./cord.js?v=20261225-physics2');
  expect(read('assets/compass-v1/cord.js')).toContain('./studio.js?v=20261225-physics2');
  expect(read('assets/compass-v1/studio.js')).toContain('./model.js?v=20261225-physics2');
  expect(entry).toContain('prefers-reduced-motion');
  const cordCss = read('assets/compass-v1/cord.css');
  expect(cordCss).toContain('.js .hanging #discover:not(.still-ready){visibility:hidden}');
  for (const file of ['compass-20270101.js', 'cord-20270101.js', 'gesture.js', 'studio-20270101.js', 'model-20270101.js', 'sound.js', 'cord.css', 'compass-still.webp', 'compass-audio.txt', 'LICENSE-three']) {
    expect(has('assets/compass-v1/' + file)).toBe(true);
  }
  expect(read('assets/compass-v1/cord-20270101.js')).toMatch(/\/assets\/vendor\/three-[a-f0-9]{12}\.js/);
  // Input must not wait for Three.js: the gesture module is local-only and
  // cord.js is the only module that drags the renderer in.
  const gesture = read('assets/compass-v1/gesture.js');
  expect(gesture).not.toContain('assets/vendor/three');
  expect(gesture).toContain('pointerdown');
  expect(gesture).toContain('keydown');
});

test('compass pendulum physics keeps bounded torque and realistic damping', () => {
  const gesture = read('assets/compass-v1/gesture.js');
  for (const token of ['PITCH_MIN', 'PITCH_MAX', 'SWING_MAX', 'gOverL=34', 'swingVel', 'yawVel']) {
    expect(gesture).toContain(token);
  }
  expect(gesture).toMatch(/1\.68\*swingVel/);
});
