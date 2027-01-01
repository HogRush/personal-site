import { srcURL } from '../paths.mjs';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Exercise the production pointer handlers, keeping the animation renderer out of this test.
const source = readFileSync(new URL('effects/home/hog-v1/play.js', srcURL), 'utf8');
const handlers = source.slice(source.indexOf('btn.onpointerdown ='), source.indexOf('btn.onkeydown ='));
function gesture(move, up, { cancel = false, width = 390 } = {}) {
  const noop = () => {};
  const btn = { style: {}, setPointerCapture: noop };
  const calls = [];
  runInNewContext(handlers, {
    btn, note: { style: {} }, innerWidth: width, run: false, blocked: () => false,
    nap: { active: false }, guide: { pull: noop, release: noop, stop: noop },
    prepareRift: noop, clearFace: noop, clearCues: noop, restoreTitle: noop, say: noop, tr: noop,
    performance: { now: () => 0 }, rush: (p) => calls.push(p), asleep: false, drag: null, skip: 0,
  });
  const event = ([dx, dy]) => ({ pointerId: 1, button: 0, isPrimary: true, clientX: 200 - dx, clientY: 200 + dy });
  btn.onpointerdown(event([0, 0]));
  if (move) btn.onpointermove(event(move));
  if (cancel) btn.onpointercancel();
  btn.onpointerup(event(up));
  return calls;
}

test('a quick left flick uses its release point even when the last move was short or missing', () => {
  for (const width of [390, 1280]) {
    for (const move of [null, [8, 1]]) {
      expect(gesture(move, [108, 2], { width })).toEqual([108 / Math.min(125, width * 0.28)]);
    }
  }
});

test('a tap, right flick, vertical swipe, retracted pull or cancelled pull never charges', () => {
  for (const [move, up] of [[null, [2, 0]], [null, [-110, 0]], [null, [60, 100]], [[80, 0], [2, 0]]]) {
    expect(gesture(move, up)).toEqual([]);
  }
  expect(gesture([80, 0], [110, 0], { cancel: true })).toEqual([]);
});

test('release prompt commits the held pull until explicit retraction or cancellation', () => {
  const noop = () => {};
  for (const mode of ['stale', 'mouseMoveUp', 'retract', 'cancel', 'ordinary']) {
    const btn = { style: {}, setPointerCapture: noop };
    const calls = [];
    runInNewContext(handlers, {
      btn, note: { style: {} }, innerWidth: 1440, run: false, blocked: () => false,
      nap: { active: false }, guide: { pull: noop, release: noop, stop: noop },
      prepareRift: noop, clearFace: noop, clearCues: noop, restoreTitle: noop, say: noop, tr: noop,
      performance: { now: () => 0 }, rush: (p) => calls.push(p), asleep: false, drag: null, skip: 0,
    });
    const event = (type, x, buttons) => ({ type, pointerType:'mouse', pointerId:1, buttons,
      button:0, isPrimary:true, clientX:x, clientY:200 });
    btn.onpointerdown(event('pointerdown', 500, 1));
    btn.onpointermove(event('pointermove', 305, 1));
    if (mode === 'retract') btn.onpointermove(event('pointermove', 498, 1));
    if (mode === 'cancel') btn.onpointercancel(event('pointercancel', 305, 0));
    if (mode === 'mouseMoveUp') btn.onpointermove(event('pointermove', 305, 0));
    btn.onpointerup(event('pointerup', ['stale','retract'].includes(mode) ? 500 : 305, 0));
    btn.onpointerup(event('pointerup', 305, 0));
    expect(calls).toEqual(['cancel','retract'].includes(mode) ? [] : [1]);
  }
});

test('passive charge warmup waits for load and the intro, but a real gesture wins', () => {
  const warmup = source.slice(source.indexOf('function warmCharge()'), source.indexOf('// A horizontal pull'));
  function visit({ intro = true, ready = false, reduced = false } = {}) {
    const calls = [];
    const window = new EventTarget();
    const btn = new EventTarget();
    const opening = new EventTarget();
    opening.classList = { contains: () => ready };
    const document = { readyState: 'interactive', querySelector: () => intro ? opening : null };
    runInNewContext(warmup, {
      window, document, btn, reduce: { matches: reduced }, blocked: () => false,
      loadCharge: (priority = 'low') => calls.push(priority),
    });
    return {
      calls,
      load() { document.readyState = 'complete'; window.dispatchEvent(new Event('load')); },
      intro(event = 'flightready') { opening.dispatchEvent(new Event(event)); },
      focus() { btn.dispatchEvent(new Event('focus')); },
    };
  }
  for (const event of ['flightready', 'close']) {
    const page = visit();
    page.intro(event);
    expect(page.calls).toEqual([]);
    page.load();
    expect(page.calls).toEqual(['low']);
  }
  const delayed = visit();
  delayed.load();
  expect(delayed.calls).toEqual([]);
  delayed.intro();
  expect(delayed.calls).toEqual(['low']);
  for (const config of [{ intro: false }, { ready: true }]) {
    const page = visit(config);
    expect(page.calls).toEqual([]);
    page.focus();
    expect(page.calls).toEqual(['high']);
  }
  const reduced = visit({ reduced: true });
  reduced.intro();
  reduced.load();
  reduced.focus();
  expect(reduced.calls).toEqual([]);
});
