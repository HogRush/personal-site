import { srcURL } from '../paths.mjs';
import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('effects/home/hog-v1/flight.js', srcURL), 'utf8');

function simulateFlight({ reduce = false, decodeError = false } = {}) {
  const surface = { width: 0, height: 0 }, trail = { width: 0, height: 0 };
  const rider = { style: {}, querySelector: () => ({ setAttribute() {} }) };
  const title = { style: {} };
  const cover = new EventTarget();
  const document = new EventTarget();
  const motion = Object.assign(new EventTarget(), { matches: reduce });
  const window = new EventTarget();
  const frames = new Map();
  let clock = 0, nextFrame = 1;
  let visiblePaper = false, visibleStars = false;
  let requestedImage, start, end, paperOut, starsOut;
  let everPaper = false, everStars = false;
  let joinedTemplate = false;

  surface.getContext = () => ({
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: ({ data }) => {
      visiblePaper = data.some((value, i) => i % 4 === 3 && value > 0);
    },
  });
  trail.getContext = () => ({
    globalAlpha: 1,
    setTransform() {},
    clearRect() { visibleStars = false; },
    save() {}, translate() {}, rotate() {}, beginPath() {}, roundRect() {}, stroke() {},
    fillText() {}, lineTo() {}, closePath() {}, restore() {},
    fill() { visibleStars ||= this.globalAlpha > 0; },
  });
  Object.assign(cover, {
    open: true,
    append() { joinedTemplate = true; },
    querySelector: (selector) => ({
      '#rider': rider,
      '#rush': title,
      template: { content: {} },
    })[selector],
    querySelectorAll: () => [surface, trail],
    classList: { add() {} },
    close() {
      if (!this.open) return;
      this.open = false;
      end = clock;
      this.dispatchEvent(new Event('close'));
    },
  });
  Object.assign(document, { hidden: false, querySelector: () => cover });
  runInNewContext(source, {
    document, window, Event, AbortController,
    innerWidth: 72, innerHeight: 48, devicePixelRatio: 1,
    matchMedia: () => motion,
    requestAnimationFrame: (callback) => {
      const id = nextFrame++;
      frames.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id) => frames.delete(id),
    Image: class {
      set src(value) { requestedImage = value; }
      decode() { return decodeError ? Promise.reject(Error('decode failed')) : Promise.resolve(); }
    },
  });
  async function step() {
    clock += 16;
    const ready = [...frames.values()];
    frames.clear();
    ready.forEach((callback) => callback(clock));
    for (let i = 0; i < 3; i++) await Promise.resolve();
    if (cover.open && rider.style.opacity === 1) {
      start ??= clock;
      everPaper ||= visiblePaper;
      everStars ||= visibleStars;
      if (everPaper && !visiblePaper) paperOut ??= clock - start;
      if (everStars && !visibleStars) starsOut ??= clock - start;
    }
  }
  return {
    cover, document, motion, step, surface, trail,
    result: () => ({
      requestedImage, joinedTemplate, width: surface.width, trailWidth: trail.width,
      start, paperOut, starsOut, total: start === undefined ? undefined : end - start,
      pendingFrames: frames.size,
    }),
  };
}

async function finish(flight) {
  for (let i = 0; flight.cover.open && i < 300; i++) await flight.step();
  expect(flight.cover.open).toBe(false);
  return flight.result();
}

test('flight preserves the rider and clears the curtain and stars before its 2.4 s close', async () => {
  const run = await finish(simulateFlight());
  expect(run.requestedImage).toBe('/assets/hog-v1/boar.webp');
  expect(run.total).toBeGreaterThanOrEqual(2400);
  expect(run.total).toBeLessThanOrEqual(2450);
  expect(run.paperOut).toBeWithin(2000, 2110);
  expect(run.starsOut).toBeWithin(2250, 2330);
  expect(run.paperOut).toBeLessThan(run.starsOut);
  expect(run.starsOut).toBeLessThan(run.total);
  expect(run.width).toBe(0);
  expect(run.trailWidth).toBe(0);
});

test('the landing flight cleans up without drawing if motion is reduced or artwork fails', async () => {
  for (const options of [{ reduce: true }, { decodeError: true }]) {
    const run = await finish(simulateFlight(options));
    expect(run.start).toBeUndefined();
    expect(run.pendingFrames).toBe(0);
    expect(run.width).toBe(0);
    expect(run.trailWidth).toBe(0);
  }
});

test('a hidden document, skipped dialog or reduced-motion change stops the active frame loop', async () => {
  for (const stop of [
    (flight) => { flight.document.hidden = true; flight.document.dispatchEvent(new Event('visibilitychange')); },
    (flight) => flight.cover.close(),
    (flight) => { flight.motion.matches = true; flight.motion.dispatchEvent(new Event('change')); },
  ]) {
    const flight = simulateFlight();
    for (let i = 0; flight.result().start === undefined && i < 30; i++) await flight.step();
    expect(flight.result().start).toBeDefined();
    stop(flight);
    expect(flight.cover.open).toBe(false);
    expect(flight.result().pendingFrames).toBe(0);
    expect(flight.result().width).toBe(0);
    expect(flight.result().trailWidth).toBe(0);
  }
});
