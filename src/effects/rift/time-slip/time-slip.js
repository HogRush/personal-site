import { frames, sheets } from './time-slip-atlas.js?v=20261230-1';

const firstDelay = 800;
const loopDelay = 2000;
const fps = 60;

// Page motion only. Time is the playback position of the original 134-frame shot.
// [onset, peak, settle, strength] in milliseconds. Leave the missing frames still.
const beats = [
  [  95,  167,  298, .29],
  [ 376,  465,  560, .35],
  [ 562,  669,  897, .81],
  [ 897,  975, 1118, .47],
  [1240, 1321, 1418, .74],
  [1425, 1491, 1672, .55],
  [1684, 1770, 2010, .66]
];

function recoil(t) {
  const ms = t * 1000;
  for (const [begin, peak, end, strength] of beats) {
    if (ms < begin) break;
    if (ms >= end) continue;
    const u = (ms - peak) / (ms < peak ? peak - begin : end - peak);
    const envelope = Math.cos(Math.PI * .5 * u) ** 2;
    const amount = 3.45 * strength * envelope;
    const x = amount * (.70 * Math.sin(93*t) + .30 * Math.cos(137*t));
    const y = amount * .82 * (.70 * Math.cos(89*t) + .30 * Math.sin(121*t));
    return [x, y];
  }
  return [0, 0];
}

const pulls = [
  // onset, full extension, release, settled, strength
  [ 6, 12, 13, 18, .48],
  [22, 29, 30, 34, .73],
  [33, 40, 46, 57, 1],
  [56, 61, 63, 68, .70],
  [74, 79, 80, 84, .82],
  [83, 89, 93, 103, 1],
  [102, 106, 108, 116, .51]
];
function inkAt(frame) {
  for (const [start, hit, release, end, strength] of pulls) {
    if (frame <= start || frame >= end) continue;
    const t = Math.min((frame - start) / (hit - start), 1, (end - frame) / (end - release));
    return strength * t * t * (3 - 2 * t);
  }
  return 0;
}

function loadStyle() {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./time-slip.css?v=20261230-2', import.meta.url).href;
    link.onload = resolve;
    link.onerror = () => { link.remove(); reject(); };
    document.head.append(link);
  });
}

// Preserve original crops and packing. The first 650 ms already touch all
// five sheets, so prime in first-use order and gate playback on all decodes.
const order = [...new Set(frames.filter(Boolean).map(frame => frame[0]))];
const hints = [];
let expiry;
function releaseHints() {
  clearTimeout(expiry);
  for (const hint of hints.splice(0)) hint.remove();
}
function prefetchSheets() {
  if (hints.length) return true;
  if (!document.createElement('link').relList.supports?.('preload')) return false;
  for (const page of order) {
    const hint = document.createElement('link');
    hint.rel = 'preload';
    hint.as = 'image';
    hint.fetchPriority = 'low';
    hint.href = new URL(sheets[page], import.meta.url).href;
    document.head.append(hint);
    hints.push(hint);
  }
  return true;
}

export function warm() {
  const root = document.documentElement;
  if (root.hasAttribute('data-rift-stage') || document.hidden ||
      root.matches('[data-world],[data-jumping],[data-returning],[data-zero],[data-infinity-finale]') ||
      matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches ||
      navigator.connection?.saveData || !prefetchSheets()) return;
  // A cancelled run may never reach the first fracture.
  clearTimeout(expiry);
  expiry = setTimeout(() => {
    if (!root.hasAttribute('data-rift-stage')) releaseHints();
  }, 8000);
}

export function mount(peakAt) {
  const root = document.documentElement;
  const mark = document.getElementById('hero-hog-btn');
  const logo = mark.querySelector('.hero-logo');
  const hero = mark.closest('.hero-inner');
  const main = document.getElementById('main');
  const header = document.querySelector('.site-header');
  const bar = header.querySelector('.header-inner');
  const toggle = document.getElementById('theme-toggle');
  const nav = document.getElementById('site-nav');
  const glove = document.querySelector('[data-infinity]');
  const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const phone = matchMedia('(max-width: 600px)');
  const canvas = document.createElement('canvas');
  canvas.className = 'time-slip';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('data-snap-ignore', '');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let images, loading, style, failedStage;
  let away = false, lost = false, moving = false;
  let timer = null, frame = null, check = null;
  let due = null, restUntil = 0, origin, drawn = -1, density;

  function prime() {
    return !away && !document.hidden && !motion.matches && !lost &&
      root.hasAttribute('data-rift-stage') &&
      !root.matches('[data-world],[data-jumping],[data-returning],[data-zero],[data-infinity-finale]') &&
      glove.dataset.stage === '0' && glove.dataset.mode === 'idle';
  }

  function visible() {
    if (root.dataset.riftStage !== '4' || toggle.dataset.crack !== '4' || toggle.dataset.charge !== '3' ||
        nav.classList.contains('is-open') || mark.matches('.hog-hidden,.napping,.ear-active,:active') ||
        mark.style.transform || logo.hasAttribute('data-snap-gone') || mark.closest('[inert]')) return false;

    // Intersection alone includes pixels behind the sticky header. Check
    // the actual centre of the logo, also when the user zooms or pans.
    const view = window.visualViewport;
    const top = view?.offsetTop ?? 0;
    const left = view?.offsetLeft ?? 0;
    const box = logo.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (!box.width || !box.height || scrollY >= innerHeight ||
        x <= left || x >= left + (view?.width ?? innerWidth) ||
        y <= Math.max(top, header.getBoundingClientRect().bottom) || y >= top + (view?.height ?? innerHeight)) return false;
    const css = getComputedStyle(logo);
    return css.visibility === 'visible' && (canvas.isConnected || Number(css.opacity) > 0) &&
      Number(getComputedStyle(mark).opacity) > 0 && mark.contains(document.elementFromPoint(x, y));
  }

  function steady() {
    if (!moving) return;
    main.style.removeProperty('translate');
    bar.style.removeProperty('translate');
    moving = false;
  }

  function shake(at) {
    const [x, y] = recoil(at / fps);
    if (!x && !y) return steady();
    const gain = phone.matches ? .62 : 1;
    const offset = k => (k * x).toFixed(3) + 'px ' + (k * y).toFixed(3) + 'px';
    main.style.translate = offset(gain);
    bar.style.translate = offset(gain * .42);
    moving = true;
  }

  function fit() {
    const size = Math.min(2, devicePixelRatio * mark.offsetWidth / 266);
    if (!size || size === density) return;
    density = size;
    canvas.width = Math.round(760 * size);
    canvas.height = Math.round(480 * size);
    ctx.imageSmoothingQuality = 'high';
    drawn = -1;
  }

  function ink(strength) {
    hero.toggleAttribute('data-slip-ink', strength > 0);
    if (strength) hero.style.setProperty('--slip-ink', strength.toFixed(3));
    else hero.style.removeProperty('--slip-ink');
  }

  function draw(i) {
    if (drawn === i) return;
    drawn = i;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Empty frames are the intentional disappearance between the two pulls.
    if (frames[i]) {
      const [page, x, y, w, h, left, top] = frames[i];
      ctx.drawImage(images[page], x, y, w, h,
        (380 + left) * density, (302 + top) * density, w * density, h * density);
    }
    ink(inkAt(i));
  }

  function clear() {
    if (timer !== null) clearTimeout(timer);
    if (frame !== null) cancelAnimationFrame(frame);
    timer = frame = due = null;
    if (!canvas.parentNode) return;
    canvas.remove();
    mark.removeAttribute('data-time-slip');
    ink(0);
    steady();
    drawn = -1;
  }

  function step(now) {
    frame = null;
    if (!prime()) return clear();
    const at = Math.max(0, now - origin) * fps / 1000;
    if (at >= frames.length - 1) {
      clear();
      restUntil = due = performance.now() + loopDelay;
      sync();
      return;
    }
    draw(Math.round(at));
    shake(at);
    frame = requestAnimationFrame(step);
  }

  function begin() {
    timer = null;
    if (!prime() || !visible()) return clear();
    fit();
    origin = performance.now();
    draw(0);
    mark.append(canvas);
    mark.setAttribute('data-time-slip', '');
    frame = requestAnimationFrame(step);
  }

  // Warm during the fracture sequence, never on an ordinary page load.
  // A failed sheet leaves the native logo untouched. Retry on the next stage.
  async function prepare() {
    const stage = root.dataset.riftStage;
    if (loading || failedStage === stage) return;
    loading = true;
    try {
      style ??= loadStyle().catch(() => { style = null; throw Error('Missing time-slip styles'); });
      const decoded = [];
      const artwork = Promise.all(order.map(async page => {
        const image = new Image();
        image.fetchPriority = 'low';
        image.src = new URL(sheets[page], import.meta.url).href;
        await image.decode();
        decoded[page] = image;
      }));
      await Promise.all([style, artwork]);
      if (root.hasAttribute('data-rift-stage')) images = decoded;
    } catch {
      failedStage = stage;
    } finally {
      loading = false;
    }
    sync();
  }

  function sync() {
    if (!prime()) {
      peakAt = undefined;
      if (!root.hasAttribute('data-rift-stage')) {
        images = failedStage = null;
        releaseHints();
        restUntil = 0;
      }
      return clear();
    }
    if (!images && (root.dataset.riftStage !== '1' || !prefetchSheets())) prepare();
    if (!visible()) {
      peakAt = undefined;
      return clear();
    }
    if (canvas.isConnected) return;
    // The 800 ms starts at entry, not after the last image decodes.
    due ??= Math.max(restUntil, (peakAt ?? performance.now()) + firstDelay);
    peakAt = undefined;
    if (images && timer === null) timer = setTimeout(begin, Math.max(0, due - performance.now()));
  }

  // Re-check after scroll, zoom, resize and interaction, never on every
  // animation frame. The glass engine already animates the parent's transform.
  function layout() {
    if (root.dataset.riftStage !== '4' || check !== null) return;
    check = requestAnimationFrame(() => {
      check = null;
      sync();
      if (canvas.isConnected) fit();
    });
  }

  const state = new MutationObserver(sync);
  const watch = (el, attributeFilter) => state.observe(el, { attributes: true, attributeFilter });
  watch(root, ['data-rift-stage', 'data-world', 'data-jumping', 'data-returning', 'data-zero', 'data-infinity-finale']);
  watch(toggle, ['data-charge', 'data-crack']);
  watch(nav, ['class']);
  // Mobile navigation still covers the logo while its closing transition
  // runs. Recheck the hit target when the menu is actually hidden.
  nav.addEventListener('transitionend', event => {
    if (event.target === nav && event.propertyName === 'visibility') layout();
  });
  watch(glove, ['data-mode', 'data-stage']);
  watch(main, ['inert']);
  watch(mark, ['class', 'style', 'hidden']);
  watch(logo, ['data-snap-gone', 'hidden', 'style']);
  if ('IntersectionObserver' in window) new IntersectionObserver(sync).observe(mark);
  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(mark);
  for (const target of [window, window.visualViewport]) {
    target?.addEventListener('scroll', layout, { passive: true });
    target?.addEventListener('resize', layout);
  }
  for (const name of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) {
    mark.addEventListener(name, layout, { passive: true });
  }
  motion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { away = true; sync(); });
  window.addEventListener('pageshow', () => { away = false; sync(); });
  canvas.addEventListener('contextlost', () => { lost = true; sync(); });
  canvas.addEventListener('contextrestored', () => { lost = false; density = 0; sync(); });
  sync();
}
