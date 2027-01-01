import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { srcURL } from '../paths.mjs';

const source = readFileSync(new URL('effects/infinity/infinity-v1.js', srcURL), 'utf8');
const between = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

test('rewind samples every box before clipping, even as a track leaves or re-enters the viewport', () => {
  const events = [];
  const draw = runInNewContext([
    between('function measureTrack(', 'function settleScene('),
    between('function rewindDelay(', 'function rewindScene('),
    'renderRewind',
  ].join('\n'), {
    run: { kind: 'rewind' }, width: 390, height: 844, clamp,
    REWIND_DURATION: 1000, REWIND_STAGGER: 25, DUST: 2000,
    prepareAsh(t) { events.push('sample ' + t.name); },
    cut(t) { events.push('clip ' + t.name + ' ' + t.time); },
    dust(t, r) { events.push('paint ' + t.name + ' ' + r.top); },
  });
  const box = (name, top) => ({
    name, el: { dataset: {}, top, getBoundingClientRect() {
      events.push('read ' + name);
      return { top: this.top, bottom: this.top + 40, left: 10, right: 300 };
    } },
  });
  const scene = { tracks: [box('A', 10), box('B', 120), box('C', 1300)], duration: 1050 };
  expect(draw(scene, 500)).toBe(false);
  expect(events).toEqual([
    'read A', 'sample A', 'read B', 'sample B', 'read C',
    'clip A 1000', 'paint A 10', 'clip B 1050', 'paint B 120', 'clip C 2000',
  ]);
  events.length = 0;
  scene.tracks[0].el.top = -250;
  scene.tracks[2].el.top = 753;
  expect(draw(scene, 550)).toBe(false);
  expect(events).toContain('paint C 753');
  expect(events).not.toContain('paint A 10');
  expect(events).toContain('clip A 2000');
  events.length = 0;
  expect(draw(scene, 1050)).toBe(true);
  expect(events).toEqual(['read A', 'read B', 'read C', 'clip A 0', 'clip B 0', 'clip C 0']);
});

test('a grain outside the viewport still paints its visible haze and green rewind trail', () => {
  const ops = [];
  const b = {
    beginPath() {}, moveTo() {}, quadraticCurveTo() {}, stroke() { ops.push('trail'); },
    save() {}, translate() {}, rotate() {}, restore() {},
    drawImage(img) { ops.push(img); },
  };
  const dust = runInNewContext([
    between('function grainInView(', 'function ashHaze('), 'dust',
  ].join('\n'), {
    b, width: 390, height: 844, scale: 1.5, run: { kind: 'rewind' },
    smooth: v => (v = clamp(v), v * v * (3 - 2 * v)),
    ashHaze: () => 'haze', sprite: () => 'grain', ashColors: () => ['ink'],
  });
  const particle = {
    flake: true, phase: -3.5, threshold: 0, life: 100, x: -9, y: 100,
    dx: 0, dy: 0, size: 5, variant: 0, alpha: 1, turn: 0,
  };
  const track = { projectCard: true, time: 50, dust: [particle] };
  dust(track, { top: 0, left: 0 });
  expect(ops).toEqual(['haze', 'trail']);
  ops.length = 0;
  dust(track, { top: 0, left: 8 });
  expect(ops).toEqual(['haze', 'trail', 'grain']);
  expect(b.globalAlpha).toBe(1);
});
