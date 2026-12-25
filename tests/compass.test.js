import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const read = path => readFileSync(new URL(path, dist), 'utf8');
const has = path => existsSync(fileURLToPath(new URL(path, dist)));

test('project page ships the hanging compass as a progressive enhancement', () => {
  const html = read('project.html');
  expect(html).toContain('class="po-hero-main hanging"');
  expect(html).toContain('<span id="stroke">变</span>');
  expect(html).toContain('id="discover"');
  expect(html).toContain('/assets/compass-v1/compass-still.webp');
  expect(html).toContain('/assets/compass-v1/cord.css?v=20261224-compass3');
  expect(html).toContain('/assets/compass-v1/compass.js?v=20261225-physics1');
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
  const entry = read('assets/compass-v1/compass.js');
  expect(entry).not.toMatch(/from\s*["']\.\/cord\.js/);
  expect(entry).toMatch(/import\(["']\.\/cord\.js\?v=20261225-physics1["']\)/);
  expect(entry).toContain('prefers-reduced-motion');
  for (const file of ['compass.js', 'cord.js', 'studio.js', 'model.js', 'sound.js', 'cord.css', 'compass-still.webp', 'compass-audio.txt', 'LICENSE-three']) {
    expect(has('assets/compass-v1/' + file)).toBe(true);
  }
  expect(read('assets/compass-v1/cord.js')).toMatch(/\/assets\/vendor\/three-[a-f0-9]{12}\.js/);
});

test('compass pendulum physics keeps bounded torque and realistic damping', () => {
  const cord = read('assets/compass-v1/cord.js');
  for (const token of ['PITCH_MIN', 'PITCH_MAX', 'SWING_MAX', 'gOverL=34', 'swingVel', 'yawVel']) {
    expect(cord).toContain(token);
  }
  expect(cord).toMatch(/1\.68\*swingVel/);
});
