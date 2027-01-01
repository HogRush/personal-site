'use strict';
import { worlds, WORLD_LOGOS, sparkColors, worldAssets, shuffleWorlds } from './rift-worlds-20261229.js?v=20261229-world3';
import { nextChargeState, collapseStage, suspendForInfinity } from './rift-state.js?v=20261229-state1';
import { discovery } from './discovery.js?v=deda1f0967fa';


const $ = (id) => document.getElementById(id),
  root = document.documentElement,
  sky = $('sky'),
  stage = $('stage'),
  film = $('film'),
  read = $('readout'),
  earth = $('earth'),
  back = $('rift-return');

let W, H, D, c, k, current = 0, mode = '', raf, track, collapse = null;
const { PI, sin, cos, min, max, floor, abs, hypot } = Math,
  tau = PI * 2,
  cl = (x) => max(0, min(1, x)),
  smooth = (x) => cl(x) ** 2 * (3 - 2 * cl(x)),
  rnd = (i) => {
    let x = sin(i * 53.57 + 9.32) * 43758;
    return x - floor(x);
  };

function size() {
  W = innerWidth;
  H = innerHeight;
  D = min(2, devicePixelRatio, 2000 / max(W, H));
  fitBuffers(mode || current);
}

// Only the viewport resize handler should change the fracture geometry.
// A charge can temporarily extend mobile layout beyond the viewport.
function fitBuffers(active) {
  [k, c] = [sky, film].map((el) => {
    el.width = active ? W * D : 1;
    el.height = active ? H * D : 1;
    let ctx = el.getContext('2d');
    ctx.scale(D, D);
    return ctx;
  });
}

// At full charge, use idle time before the last tap to size the two buffers.
// A rapid jump still prepares them synchronously. Discharge is also part of
// begin(), so wait until it sets mode before releasing a cancelled charge.
function scheduleBuffers() {
  function sync() {
    if (mode || current) return;
    const ready = charge === 3 && !document.hidden;
    if (ready !== (sky.width > 1)) fitBuffers(ready);
  }
  if (charge !== 3 || document.hidden) queueMicrotask(sync);
  else if (window.requestIdleCallback) window.requestIdleCallback(sync);
  else setTimeout(sync, 240);
}

function line(g, x, y, u, v, color, width = 1) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(u, v);
  g.stroke();
}

function circle(g, x, y, r, color, width = 1, a = 0, b = tau) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, max(0.1, r), a, b);
  g.stroke();
}

function glow(g, x, y, r, color) {
  let grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'transparent');
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function background(t) {
  let id = worlds[current][0],
    g = k;
  g.clearRect(0, 0, W, H);
  g.save();
  if (id === 'crt') {
    g.font = '14px monospace';
    for (let i = 0; i < W / 19; i++)
      for (let j = 0; j < 26; j++) {
        g.fillStyle = 'rgba(51,255,134,' + (0.32 - j * 0.012) + ')';
        g.fillText(
          String.fromCharCode(0x30a0 + floor(rnd(i * 67 + j + floor(t * 3)) * 86)),
          i * 19,
          ((rnd(i) * H + t * (50 + rnd(i) * 85)) % (H + 420)) - j * 16,
        );
      }
    for (let y = 0; y < H; y += 4) line(g, 0, y, W, y, '#67ffa819');
  } else if (id === 'neo') {
    glow(g, W * 0.8, H * 0.45, H * 0.7, '#fd00b570');
    glow(g, W * 0.1, H * 0.3, H * 0.64, '#154afa70');
    for (let i = 0; i < 90; i++) {
      let x = rnd(i) * W,
        y = H * (0.68 - rnd(i + 6) * 0.42 * abs(x / W - 0.5) * 2),
        w = rnd(i + 10) * 62 + 12;
      g.fillStyle = '#100c2b';
      g.fillRect(x, y, w, H - y);
      line(g, x, y, x + w, y, i % 2 ? '#fc41b8' : '#57e2ff');
      for (let j = 0; j < 13; j++) {
        g.fillStyle = j % 2 ? '#ff4ca555' : '#38dbff55';
        g.fillRect(x + 4, y + 8 + j * 10, w * rnd(j + i) * 0.68, 2);
      }
    }
    g.fillStyle = '#0b0726';
    g.fillRect(0, H * 0.68, W, H * 0.32);
    for (let i = -24; i <= 24; i++) line(g, W / 2 + i * 16, H * 0.68, W / 2 + i * 115, H, '#6455fd88');
    for (let i = 0; i < 18; i++) {
      let y = H * (0.68 + 0.32 * ((i + (t % 1)) / 18) ** 3);
      line(g, 0, y, W, y, '#ed49ff77');
    }
  } else if (id === 'ink') {
    g.fillStyle = '#b53528cc';
    g.beginPath();
    g.arc(W * 0.78, H * 0.23, min(W, H) * 0.068, 0, tau);
    g.fill();
    for (let i = 0; i < 9; i++) {
      g.fillStyle = 'rgba(28,48,53,' + (0.045 + i * 0.022) + ')';
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W + 2; x += 2) {
        let u = (x / W) * 8 + i * 11;
        g.lineTo(
          x,
          H * (0.64 + i * 0.045 - abs(x / W - 0.5) * (0.49 + 0.27 * cos(u) + 0.15 * sin(4 * u) + 0.06 * sin(12 * u)) + 0.012 * rnd(x + i)),
        );
      }
      g.lineTo(W, H);
      g.fill();
    }
    for (let i = 0; i < 15000; i++) {
      g.fillStyle = '#36211116';
      g.fillRect(rnd(i) * W, rnd(i + 22) * H, 1, 1);
    }
  } else if (id === 'manga') {
    for (let x = 0; x < W; x += 7)
      for (let y = 0; y < H; y += 7) {
        g.fillStyle = '#aaa';
        g.fillRect(x, y, 2, 2);
      }
    g.translate(W / 2, H / 2);
    for (let i = 0; i < 300; i++) {
      g.rotate(tau / 300);
      g.fillStyle = '#0b0b0b';
      g.beginPath();
      g.moveTo(W * (0.19 + rnd(i) * 0.25), 0);
      g.lineTo(W + H, 0);
      g.lineTo(W + H, rnd(i + 1) * 36);
      g.fill();
    }
  } else if (id === 'void') {
    drawRuins(g, W, H, t);
  } else if (id === 'bit') {
    for (let i = 0; i < 380; i++) {
      let x = rnd(i) * W,
        y = ((1 + rnd(i + 91)) * H - t * (8 + 26 * rnd(i))) % H;
      if (y < 0) y += H;
      g.fillStyle = '#ffe8a599';
      g.fillRect(floor(x / 3) * 3, floor(y / 3) * 3, (i % 4) + 1, (i % 4) + 1);
    }
    for (let x = 0; x < W; x += 16)
      for (let j = 0; j < 3; j++) {
        let y = H - 16 * floor(3 + j + abs(x / W - 0.5) * 10 * (1 + cos(x / 94 + j)));
        g.fillStyle = ['#8559ce', '#362269', '#19133a'][j];
        g.fillRect(x, y, 16, H - y);
      }
  } else if (id === 'win') {
    g.fillStyle = 'silver';
    g.fillRect(0, H - 32, W, 32);
    g.fillStyle = 'black';
    g.font = 'bold 14px system-ui';
    g.fillText('▣  开始', 14, H - 10);
    g.fillText('09:58', W - 64, H - 10);
  }
  g.restore();
}

let origLogoImg = null;
function world(n) {
  current = n;
  let [id, , , bg, ink, hot] = worlds[n];
  for (const [i, key] of ['--spark-a', '--spark-b'].entries()) {
    if (n) root.style.setProperty(key, sparkColors[id][i]);
    else root.style.removeProperty(key);
  }
  const logo = document.querySelector('.hero-logo');
  const brandMark = document.querySelector('.brand-mark');
  if (logo && !logo.dataset.original) {
    logo.dataset.original = logo.getAttribute('src') || logo.src;
    logo.dataset.sizeset = logo.getAttribute('srcset') || '';
  }
  if (brandMark && !brandMark.dataset.original) {
    brandMark.dataset.original = brandMark.getAttribute('src') || brandMark.src;
    brandMark.dataset.sizeset = brandMark.getAttribute('srcset') || '';
  }
  const restoreOriginal = (el) => {
    if (!el || !el.dataset.original) return;
    if (el.getAttribute('src') !== el.dataset.original) {
      if (el.dataset.sizeset) el.setAttribute('srcset', el.dataset.sizeset);
      el.setAttribute('src', el.dataset.original);
    }
  };
  const customLogoSrc = n ? WORLD_LOGOS[id] : '';
  if (n === 4 && logo) {
    /* Bit 王国：保留实时 28x28 像素化（始终从原版猪头采样） */
    const drawBit = (srcImg) => {
      const pix = document.createElement('canvas');
      pix.width = pix.height = 28;
      const pctx = pix.getContext('2d');
      pctx.drawImage(srcImg, 0, 0, 28, 28);
      if (root.hasAttribute('data-hog-night')) {
        const bitHat = getBitNightCap();
        if (bitHat && bitHat.complete && bitHat.naturalWidth) {
          pctx.drawImage(bitHat, 0, 0, 28, 28);
        } else if (bitHat) {
          bitHat.addEventListener('load', () => { if (current === 4) drawBit(srcImg); }, { once: true });
        } else if (window.__hogNightCap && window.__hogNightCap.naturalWidth) {
          pctx.drawImage(window.__hogNightCap, 0, 0, 28, 28);
        }
      }
      logo.removeAttribute('srcset');
      logo.src = pix.toDataURL();
    };
    if (!origLogoImg) {
      origLogoImg = new Image();
      origLogoImg.src = logo.dataset.original;
    }
    const orig = origLogoImg;
    if (orig.complete && orig.naturalWidth) drawBit(orig);
    else orig.addEventListener('load', () => { if (current === 4) drawBit(orig); }, { once: true });
    restoreOriginal(brandMark);
  } else if (customLogoSrc) {
    const customSrc = customLogoSrc;
    if (logo) {
      logo.setAttribute('src', customSrc);
      logo.removeAttribute('srcset');
    }
    if (brandMark) {
      brandMark.setAttribute('src', customSrc);
      brandMark.removeAttribute('srcset');
    }
  } else {
    restoreOriginal(logo);
    restoreOriginal(brandMark);
  }
  if (!n) for (const key of ['--paper', '--ink', '--hot']) root.style.removeProperty(key);
  if (n) {
    root.dataset.world = id;
    ['--paper', '--ink', '--hot'].forEach((v, i) => root.style.setProperty(v, [bg, ink, hot][i]));
  } else delete root.dataset.world;
  background(performance.now() / 1000);
  syncBgLoop();
  back.hidden = (mode === 'jump' && !landed) || !n;
}

/* 仅在动态背景平行宇宙且页面可见、未开启减少动态效果时运行背景定时器，原宇宙零后台空转 */
let bgTimer = 0;
function syncBgLoop() {
  const need = !document.hidden && !reduced.matches && [1, 3, 4, 5].includes(current);
  if (need && !bgTimer) {
    bgTimer = setInterval(() => {
      if (!document.hidden && [1, 3, 4, 5].includes(current)) background(performance.now() / 1000);
    }, 66);
  } else if (!need && bgTimer) {
    clearInterval(bgTimer);
    bgTimer = 0;
  }
}

const main = document.querySelector('main');
let savedY = 0;
let scrollLocked = false;
let landed = false;

// 过场中只有舞台上的退出键可用。仅恢复本次锁定的区域，保留响指及签名自身的 inert。
const transitExit = document.createElement('button');
transitExit.id = 'rift-exit';
transitExit.type = 'button';
transitExit.setAttribute('aria-keyshortcuts', 'Escape');
transitExit.addEventListener('click', cancelTransit);
stage.append(transitExit);
let lockedRegions = [];

function focusTransit() {
  lockedRegions = [...document.querySelectorAll('body > :is(.skip-link, .site-header, main, .site-footer, [data-infinity])')]
    .filter(region => !region.inert);
  for (const region of lockedRegions) region.inert = true;
  transitExit.textContent = mode === 'return' ? '立即返回原宇宙 · Esc' : '取消穿越 · Esc';
  transitExit.focus({ preventScroll: true });
}

function cancelTransit() {
  if (!mode || landed) return;
  stop();
  announce('已返回原宇宙');
}

// 同步准备或动画帧异常时也要释放滚动和焦点锁。
function guardTransit(fn) {
  return (...args) => {
    try {
      return fn(...args);
    } catch (error) {
      cancelTransit();
      throw error;
    }
  };
}

/* 用事件拦截代替修改 html.style.overflow，避免滚动条隐藏/恢复造成导航栏与页面水平重排顿挫 */
const SCROLL_KEYS = new Set([' ', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
function preventScroll(e) {
  e.preventDefault();
}
function preventScrollKey(e) {
  if (e.key === 'Tab') {
    e.preventDefault();
    transitExit.focus({ preventScroll: true });
  } else if (SCROLL_KEYS.has(e.key) && !(e.key === ' ' && e.target === transitExit)) e.preventDefault();
  if (e.repeat && e.key === 'Enter') e.preventDefault();
}
function lockScroll() {
  if (scrollLocked) return;
  scrollLocked = true;
  window.addEventListener('wheel', preventScroll, { passive: false });
  window.addEventListener('touchmove', preventScroll, { passive: false });
  window.addEventListener('keydown', preventScrollKey, { passive: false });
}
function unlockScroll() {
  if (!scrollLocked) return;
  scrollLocked = false;
  window.removeEventListener('wheel', preventScroll);
  window.removeEventListener('touchmove', preventScroll);
  window.removeEventListener('keydown', preventScrollKey);
}

/* 落地收尾：在穿越动画主镜结束（power 归零）时提前释放 transform 合成层与导航栏透明度，
   让「已抵达平行宇宙」铭牌独立淡出，铭牌消失时页面零跳变、零顿挫 */
function settleLanding() {
  if (landed) return;
  landed = true;
  stage.hidden = true;
  stage.style.cursor = '';
  earth.className = '';
  earth.style.cssText = read.style.cssText = '';
  earth.innerHTML = read.innerHTML = '';
  main.style.transform = '';
  main.style.filter = '';
  main.style.opacity = '';
  sky.style.opacity = '';
  root.removeAttribute('data-jumping');
  root.removeAttribute('data-returning');
  root.style.removeProperty('--eye');
  unlockScroll();
  if (abs(scrollY - savedY) > 1) window.scrollTo({ top: savedY, behavior: 'instant' });
  back.hidden = !current;
  for (const region of lockedRegions) region.inert = false;
  lockedRegions = [];
  // 主题键在所有世界都存在，返回键则在回到原宇宙时消失。
  toggle.focus({ preventScroll: true });
}

function stop(reset = true, heal = false) {
  clearNotice();
  discharge(heal);
  cancelAnimationFrame(raf);
  fadeReturn?.();
  fadeReturn = null;
  if (track) {
    track.pause();
    track.currentTime = 0;
  }
  const wasActive = !!mode;
  if (wasActive && !landed) settleLanding();
  mode = '';
  landed = false;
  if (reset) world(0);
  if (reset && sky.width !== 1) fitBuffers(false);
  back.hidden = !current;
  clues.reset();
}

function begin() {
  const shouldHeal = crackLevel > 0 && !reduced.matches;
  collapse?.shatterIntoJump();
  stop(false, shouldHeal);
  savedY = scrollY;
  landed = false;
  lockScroll();
  mode = 'jump';
  if (!current && sky.width === 1) fitBuffers(true);
  stage.hidden = false;
  back.hidden = true;
  c.clearRect(0, 0, W, H);
  warmTrack();
  track.volume = 0.62;
}

function warmTrack() {
  if (track) return;
  track = new Audio(new URL('./breach.mp3', import.meta.url).href);
  track.preload = 'auto';
}

function play(fn) {
  // 音频在冷连接下可能稍晚启动，绝不回退已渲染的画面帧。
  const start = performance.now();
  track
    .play()
    .then(() => {
      if (!mode || track.paused) return;
      const elapsed = (performance.now() - start) / 1000;
      if (elapsed - track.currentTime > 0.12 && elapsed < track.duration) track.currentTime = elapsed;
    })
    .catch(() => {});
  const tick = guardTransit(now => {
    if (fn(max(0, now - start) / 1000) !== false) raf = requestAnimationFrame(tick);
  });
  raf = requestAnimationFrame(tick);
}

// 青、品红与黑版刻意错位套印。
const inks = [
  ['#15112e', '#4351ff', '#ff1559', '#ffdf47'],
  ['#06192a', '#007a84', '#28faae', '#eeff51'],
  ['#171148', '#143ece', '#01d5d5', '#ff5157'],
  ['#1a073c', '#6b1fff', '#fc126f', '#1cf9ff'],
  ['#220d45', '#7347fc', '#ff8c47', '#ffe144'],
  ['#190b1b', '#8d1043', '#ff311c', '#ffcb76'],
  ['#152537', '#327581', '#e95543', '#fae7b4'],
  ['#110e16', '#dcd9d1', '#fffdf0', '#ff264c'],
  ['#17132c', '#387eff', '#fa265a', '#ffd950'],
];
const paper = '#fff4d8',
  black = '#0c0819';

function polygon(pts, fill, stroke, width = 1) {
  c.beginPath();
  for (let [x, y] of pts) c.lineTo(x, y);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

function tile(size, draw) {
  const a = document.createElement('canvas');
  a.width = a.height = size;
  draw(a.getContext('2d'));
  return c.createPattern(a, 'repeat');
}

// The jump stamp uses the original 133px source even when srcset picks
// the 266px hero. Don't let this second copy block the opening sequence.
const logo = new Image();
const stampURL = document.querySelector('.hero-logo').src;
function warmStamp() {
  if (!logo.src) logo.src = stampURL;
}
if (document.readyState === 'complete') warmStamp();
else window.addEventListener('load', warmStamp, { once: true });

function plates() {
  const dots = tile(12, (g) => {
    g.fillStyle = '#04001988';
    for (let i of [3, 9]) {
      g.beginPath();
      g.arc(i, i, 2.45, 0, tau);
      g.fill();
    }
  });
  const hatch = tile(8, (g) => {
    for (let i of [-8, 0, 8]) line(g, i, 8, i + 8, 0, '#0b0429aa', 2);
  });
  const grit = tile(170, (g) => {
    for (let i = 0; i < 5800; i++) {
      g.fillStyle = i % 2 ? '#fff2bf30' : '#0a062b38';
      g.fillRect(rnd(i) * 170, rnd(i + 2) * 170, 1 + rnd(i + 9) * 2, 1);
    }
  });
  // Read the logo and night cap once. putImageData copies its input, so
  // the three ink plates can share the same buffer and unchanged alpha.
  const pig = Array.from({ length: 4 }, () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 340;
    return canvas;
  });
  const g = pig[3].getContext('2d');
  if (logo.naturalWidth) g.drawImage(logo, 0, 0, 340, 340);
  const hatImg = root.hasAttribute('data-hog-night') ? window.__hogNightCap : null;
  if (hatImg && hatImg.naturalWidth) g.drawImage(hatImg, 0, 0, 340, 340);
  const img = g.getImageData(0, 0, 340, 340), d = img.data;
  const paper = [255, 239, 180], gold = [255, 181, 54], red = [255, 75, 54], dark = [24, 8, 36];
  for (let i = 0; i < d.length; i += 4) {
    const val = d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1;
    const rgb = val > 176 ? paper : val > 139 ? gold : val > 104 ? red : dark;
    d[i] = rgb[0];
    d[i + 1] = rgb[1];
    d[i + 2] = rgb[2];
  }
  g.putImageData(img, 0, 0);
  const inks = [[11, 7, 28], [0, 238, 255], [255, 0, 95]];
  inks.forEach(([r, green, b], index) => {
    for (let i = 0; i < d.length; i += 4) {
      d[i] = r;
      d[i + 1] = green;
      d[i + 2] = b;
    }
    pig[index].getContext('2d').putImageData(img, 0, 0);
  });
  return { dots, hatch, grit, pig };
}

function stamp(tex, x, y, w, a, k = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(w / 340, w / 340);
  for (let [i, dx, dy] of [
    [1, -18 * k, -5],
    [2, 16 * k, 6],
    [0, 0, 6],
    [0, -5, -4],
    [0, 4, -3],
    [3, 0, 0],
  ]) {
    c.drawImage(tex.pig[i], dx - 170, dy - 170);
  }
  c.restore();
}

function city(tex, colors, t, side, m) {
  let [dark, mid, hot, light] = colors;
  c.save();
  c.scale(side, 1);
  for (let row = 0; row < 2; row++) {
    let base = W * 0.5 + m * 0.05;
    for (let j = -1; j < 14; j++) {
      let seed = j + row * 40 + side * 5,
        v = ((j / 12 + t * (0.14 + row * 0.09) + 1.2) % 1.2) - 0.6;
      let y = H * v,
        h = H * (0.06 + rnd(seed + 7) * 0.062),
        x = max(m * 0.28, base - m * (0.13 + rnd(seed + 6) * 0.29 - row * 0.17));
      let face = m * (0.022 + 0.054 * rnd(seed + 32)),
        d = y * 0.3;
      polygon(
        [
          [x, y],
          [x + face, y + d * 0.29],
          [base, y + d],
          [base, y + h + d],
          [x + face, y + h + d * 0.29],
          [x, y + h],
        ],
        row ? dark : mid,
        black,
        2,
      );
      polygon(
        [
          [x, y],
          [x + face, y + d * 0.29],
          [x + face, y + h + d * 0.29],
          [x, y + h],
        ],
        row ? mid : hot,
        black,
        2,
      );
      for (let k = 0; k < 5; k++) {
        let top = y + (k * h) / 5;
        line(c, x + 4, top, x + face, top + d * 0.29, black, 1);
        if (rnd(k + seed * 9) > 0.32) line(c, x + face + 4, top + d * 0.29, base, top + d, k === 2 ? light : hot, 1 + rnd(k) * 2);
      }
    }
  }
  c.restore();
}

function burst(x, y, r, fill, s, points = 16) {
  let pts = [];
  for (let i = 0; i < points * 2; i++) {
    let a = (i * PI) / points,
      b = r * (i % 2 ? 0.59 : 0.82 + rnd(i + s) * 0.29);
    pts.push([x + b * cos(a), y + b * sin(a)]);
  }
  polygon(pts, fill, black, 3);
}

function aperture(r, angle, torn, seed) {
  let pts = [];
  for (let i = 0; i < 6; i++) {
    let a = angle + (i * PI) / 3,
      b = a + PI / 3;
    for (let j = 0; j < 12; j++) {
      let q = j / 12,
        k = r + torn * (rnd(i * 29 + j + seed) - 0.5);
      pts.push([k * (cos(a) * (1 - q) + cos(b) * q), k * (sin(a) * (1 - q) + sin(b) * q)]);
    }
  }
  if (current === 4 || current === 2) {
    const step = max(6, Math.round(r / 21)),
      out = [];
    for (const [x, y] of pts) {
      const u = Math.round(x / step) * step,
        v = Math.round(y / step) * step;
      if (out.length) out.push([u, out[out.length - 1][1]]);
      out.push([u, v]);
    }
    out.push([out[0][0], out[out.length - 1][1]]);
    return out;
  }
  return pts;
}

function transit(tex, t, n, beat, power) {
  let m = min(W, H),
    R = hypot(W, H),
    [dark, mid, hot, light] = inks[current],
    frame = floor(t * 12),
    inkTime = frame / 12;
  let a = 0.16 * sin(t * 3) + n * 0.21,
    dist = m * ((W < H ? 0.49 : 0.389) - beat * 0.084 + 0.022 * cos(t * 5));
  let cx = W * 0.5 + sin(t * 4) * m * 0.029,
    cy = H * 0.48 + cos(t * 3) * m * 0.023;
  c.save();
  c.translate(cx, cy);
  c.lineJoin = 'bevel';
  if (current === 6) {
    c.fillStyle = '#ede0bc';
    c.fillRect(-W, -H, W * 2, H * 2);
    c.fillStyle = '#db3d2e';
    c.beginPath();
    c.arc(W * 0.32, -H * 0.21, m * 0.119, 0, tau);
    c.fill();
    for (let i = 0; i < 9; i++) {
      const bank = [[-W, H]];
      for (let j = -150; j <= 150; j++) {
        let x = (j * W) / 130,
          s = (x / W) * 13 + i * 11 + t * 0.7;
        bank.push([x, H * (-0.16 + i * 0.069 + sin(s) * 0.097 + cos(s * 4) * 0.033 + rnd(j + i) * 0.023)]);
      }
      bank.push([W, H]);
      polygon(bank, i % 2 ? '#13233454' : '#2944545c');
    }
    for (let j = 0; j < 21; j++) {
      let a0 = rnd(j) * tau - t * 0.5,
        r = dist * (0.96 + rnd(j + 4) * 0.53);
      circle(c, 0, 0, r, j % 6 ? '#101825bc' : '#bc2119', rnd(j + 45) * 14, a0, a0 + rnd(j + 128) * 1.7);
    }
    for (let i = 0; i < 360; i++) {
      let r = dist * (1 + rnd(i + 21) ** 2),
        u = tau * rnd(i) + t * 0.15;
      c.fillStyle = i % 9 ? '#0b1d28bb' : '#af251a';
      c.beginPath();
      c.ellipse(r * cos(u), r * sin(u), 0.7 + 5 * rnd(i) ** 5, 0.8 + 9 * rnd(i + 38) ** 4, u, 0, tau);
      c.fill();
    }
  } else if (current === 7) {
    c.fillStyle = paper;
    c.fillRect(-W, -H, W * 2, H * 2);
    c.fillStyle = tex.dots;
    c.fillRect(-W, -H, W * 2, H * 2);
    for (let i = 0; i < 280; i++) {
      let u = tau * rnd(i) + inkTime * 0.11,
        r = dist * (0.86 + rnd(i + 1) ** 2 * 0.76),
        w = 0.0005 + rnd(i + 7) ** 3 * 0.033;
      polygon(
        [
          [r * cos(u), r * sin(u)],
          [R * cos(u - w), R * sin(u - w)],
          [R * cos(u + w), R * sin(u + w)],
        ],
        i % 21 ? black : light,
      );
    }
  } else {
    c.fillStyle = dark;
    c.fillRect(-W, -H, W * 2, H * 2);
    for (let i = 0; i < 48; i++) {
      let u = (tau * i) / 48 + a,
        b = u + tau / 48 + 0.001;
      let tri = [
        [0, 0],
        [R * cos(u), R * sin(u)],
        [R * cos(b), R * sin(b)],
      ];
      polygon(tri, [dark, mid, hot, mid, dark, mid][i % 6]);
      if (i % 3) polygon(tri, i % 2 ? tex.hatch : tex.dots);
    }
    for (let side of [-1, 1]) city(tex, inks[current], t, side, m);
    for (let j = 0; j < 6; j++) {
      let q = (j / 6 + t * 0.62 + 0.025 * n) % 1,
        rad = dist * (1 + q * q * 2.1),
        tilt = a + q * 0.53;
      let ring = aperture(rad, tilt, 3 + j * 0.2, j + floor(t * 6));
      polygon(ring, null, j % 2 ? black : dark, 5 + q * 20);
      polygon(ring, null, [light, hot, paper][j % 3], 1 + q * 6);
    }
    for (let i = 0; i < 135; i++) {
      let u = rnd(i + 5) * tau + a,
        q = (rnd(i * 5) + t * (0.38 + 0.66 * rnd(i))) % 1;
      let r = dist * (0.9 + q * q * 1.8),
        l = m * (0.04 + 0.47 * rnd(i + 7)),
        w = 0.001 + 0.007 * rnd(i + 9);
      polygon(
        [
          [r * cos(u), r * sin(u)],
          [(r + l) * cos(u - w), (r + l) * sin(u - w)],
          [(r + l) * cos(u + w), (r + l) * sin(u + w)],
        ],
        [black, light, hot, paper][i % 4],
      );
    }
  }
  let boundary = aperture(dist, a, m * (current === 6 ? 0.084 : 0.018), frame);
  for (let [x, y, col, w] of [
    [0, 0, black, 35],
    [-9, -3, '#00efff', 18],
    [9, 3, '#ff164e', 17],
    [0, 0, paper, 11],
    [0, 0, black, 3],
  ]) {
    c.save();
    c.translate(x, y);
    polygon(boundary, null, current === 6 ? (x < 0 ? '#962217' : x > 0 ? '#1c2834' : col) : col, w);
    c.restore();
  }
  c.fillStyle = tex.grit;
  c.fillRect(-W, -H, W * 2, H * 2);
  c.globalCompositeOperation = 'destination-out';
  polygon(boundary, black);
  c.globalCompositeOperation = 'source-over';
  c.restore();
  c.save();
  c.globalAlpha = 0.09 + 0.26 * beat;
  c.fillStyle = tex.dots;
  c.fillRect(0, 0, W, H);
  c.restore();
  if (W > 670 && current !== 6) {
    let side = n % 2 ? 1 : -1,
      x = W * 0.5 + side * W * (0.34 + 0.04 * beat),
      y = H * (0.52 + 0.11 * sin(t * 3));
    c.save();
    c.translate(x, y);
    c.rotate(0.14 * side + 0.07 * sin(inkTime * 4));
    c.scale(-side, 1);
    burst(0, 0, m * 0.143, light, frame, 13);
    stamp(tex, 0, 0, m * 0.189, -0.2, 1 + beat);
    c.restore();
  }
  if (beat > 0.15) {
    for (let i = 0; i < 7; i++) {
      let y = rnd(frame + i) * H,
        h = 1 + rnd(frame * 2 + i) * H * 0.025;
      c.drawImage(film, 0, y * D, W * D, h * D, (rnd(i) - 0.5) * beat * W * 0.28, y, W, h);
    }
  }
  film.style.opacity = power;
}

function impact(tex, t, final) {
  let m = min(W, H),
    r = hypot(W, H),
    f = floor(t * 12);
  c.save();
  c.translate(W / 2, H * 0.48);
  c.rotate(-0.11 + 0.024 * sin(f * 17));
  c.fillStyle = black;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  for (let j = -1; j <= 1; j++) {
    c.save();
    let w = W * 0.35;
    c.transform(1, 0, -0.22, 1, w * j, 0);
    c.fillStyle = ['#08dbe3', '#ffdc3d', '#ff1c58'][j + 1];
    c.fillRect(-w * 0.48, -H, w * 0.96, H * 2);
    c.beginPath();
    c.rect(-w * 0.48, -H, w * 0.96, H * 2);
    c.clip();
    c.fillStyle = j ? tex.hatch : tex.dots;
    c.fillRect(-w, -H, w * 2, H * 2);
    c.transform(1, 0, 0.22, 1, 0, 0);
    let y = j * H * 0.13;
    burst(0, y, m * 0.36, j ? paper : '#ff5226', f, 21);
    stamp(tex, 0, y, m * (0.63 + (f % 3) * 0.035), j * 0.27, 1.3);
    c.restore();
  }
  c.fillStyle = tex.grit;
  c.fillRect(-r, -r, r * 2, r * 2);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const fs = min(W * 0.162, H * 0.24);
  c.font = 'italic 1000 ' + fs + 'px Impact,Arial Black,system-ui';
  const word = final ? 'RUSH!!' : 'ZAP!';
  c.lineWidth = fs * 0.12;
  c.strokeStyle = black;
  c.strokeText(word, 3, m * 0.23 + 7);
  c.fillStyle = '#ff0856';
  c.fillText(word, 3, m * 0.23 + 7);
  c.strokeText(word, 0, m * 0.23);
  c.fillStyle = paper;
  c.fillText(word, 0, m * 0.23);
  c.restore();
}

const notice = $("rift-notice");
let homeNoticeTimer = 0;
function ensureReturnNotice() {
  let el = notice.querySelector(".returning");
  if (el) return el;
  el = document.createElement("div");
  el.className = "returning";
  el.innerHTML =
    "<em>EARTH–001</em><div><small>已返回主时间线</small><b>原宇宙</b></div>";
  notice.appendChild(el);
  return el;
}
function clearNotice() {
  clearTimeout(homeNoticeTimer);
  homeNoticeTimer = 0;
  notice.hidden = true;
  notice.removeAttribute("data-cue");
  notice.classList.remove("is-leaving");
  notice.style.cssText = "";
}
function showHomeNotice() {
  ensureReturnNotice();
  clearTimeout(homeNoticeTimer);
  notice.hidden = false;
  notice.dataset.cue = "home";
  notice.classList.remove("is-leaving");
  notice.style.cssText = "";
  homeNoticeTimer = setTimeout(() => {
    notice.classList.add("is-leaving");
    homeNoticeTimer = setTimeout(() => {
      if (notice.dataset.cue === "home") clearNotice();
    }, 360);
  }, 1450);
}
let __returnReverbIR = null, fadeReturn = null;
function getReturnReverbIR(audioCtx) {
  if (__returnReverbIR && __returnReverbIR.sampleRate === audioCtx.sampleRate) {
    return __returnReverbIR;
  }
  const sr = audioCtx.sampleRate;
  const dur = 1.05;
  const len = Math.ceil(sr * dur);
  const ir = audioCtx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const decay = Math.pow(1 - u, 2.55);
      const wn = (Math.random() * 2 - 1) * decay;
      lp += (wn - lp) * (0.26 - 0.14 * u);
      data[i] = lp * (ch === 0 ? 1 : 0.96);
    }
  }
  __returnReverbIR = ir;
  return ir;
}

function returnSound() {
  if (foley && !foley.enabled) return;
  try {
    ctx ??= new AudioContext();
    ctx.resume().catch(() => {});
    const now = ctx.currentTime + 0.015;
    const sr = ctx.sampleRate;

    /* 总线：动态保护 + 立体声空气混响 */
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.62, now);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    master.connect(comp).connect(ctx.destination);

    const wetBus = ctx.createGain();
    wetBus.gain.value = 0.36;
    const conv = ctx.createConvolver();
    conv.buffer = getReturnReverbIR(ctx);
    const wetHp = ctx.createBiquadFilter();
    wetHp.type = "highpass";
    wetHp.frequency.value = 220;
    wetBus.connect(conv).connect(wetHp).connect(master);

    /* ============================================================
     * 第一 + 二幕（0 ~ 1168ms）：脱离平行宇宙 → 时空逆行通道抽吸
     * 在 1168ms 戛然而止，留 22ms 呼吸真空迎接 1190ms 归零落锁
     * ============================================================ */
    const transitEnd = 1.168;
    const wLen = Math.ceil(sr * transitEnd);
    const wBuf = ctx.createBuffer(2, wLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = wBuf.getChannelData(ch);
      let b0 = 0, b1 = 0;
      for (let i = 0; i < wLen; i++) {
        const u = i / wLen;
        const wn = Math.random() * 2 - 1;
        b0 = 0.89 * b0 + wn * 0.11;
        b1 = 0.965 * b1 + wn * 0.035;
        /* 前 0.18s 柔和起势，中段稳定穿越，后段加速倒吸攀升并在末尾 20ms 利落收口 */
        const fadeIn = Math.min(1, u / 0.14);
        const cut = u > 0.975 ? (1 - u) / 0.025 : 1;
        const swell = 0.24 + 0.76 * Math.pow(u, 2.05);
        d[i] = (b0 * 0.62 + b1 * 0.52) * fadeIn * swell * cut * 0.48;
      }
    }
    const wSrc = ctx.createBufferSource();
    wSrc.buffer = wBuf;
    const wBp = ctx.createBiquadFilter();
    wBp.type = "bandpass";
    wBp.Q.value = 1.5;
    wBp.frequency.setValueAtTime(190, now);
    wBp.frequency.exponentialRampToValueAtTime(620, now + 0.605);
    wBp.frequency.exponentialRampToValueAtTime(2400, now + transitEnd * 0.96);
    const wG = ctx.createGain();
    wG.gain.value = 0.56;
    wSrc.connect(wBp).connect(wG).connect(master);
    wG.connect(wetBus);
    wSrc.start(now);

    /* 立体声时空倒流双谐波滑音（从容爬升，包裹感强、不刺耳） */
    const warpLp = ctx.createBiquadFilter();
    warpLp.type = "lowpass";
    warpLp.Q.value = 2.0;
    warpLp.frequency.setValueAtTime(220, now);
    warpLp.frequency.exponentialRampToValueAtTime(680, now + 0.605);
    warpLp.frequency.exponentialRampToValueAtTime(2150, now + transitEnd * 0.96);
    warpLp.connect(master);
    warpLp.connect(wetBus);

    for (const [f0, fMid, f1, type, amp, pan] of [
      [164.81, 246.94, 392.0, "triangle", 0.062, -0.3],
      [246.94, 369.99, 587.33, "sine", 0.048, 0.3],
      [329.63, 493.88, 783.99, "sine", 0.024, 0.0],
    ]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      osc.type = type;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(fMid, now + 0.605);
      osc.frequency.exponentialRampToValueAtTime(f1, now + transitEnd);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(amp * 0.65, now + 0.35);
      g.gain.exponentialRampToValueAtTime(amp, now + transitEnd * 0.94);
      g.gain.exponentialRampToValueAtTime(0.0001, now + transitEnd + 0.01);
      if (panner) {
        panner.pan.value = pan;
        osc.connect(g).connect(panner).connect(warpLp);
      } else {
        osc.connect(g).connect(warpLp);
      }
      osc.start(now);
      osc.stop(now + transitEnd + 0.02);
    }

    /* 亚低频引力托底（0 ~ 1.32s 缓慢下潜，增加电影厚重感） */
    const subOsc = ctx.createOscillator();
    const subG = ctx.createGain();
    subOsc.type = "sine";
    subOsc.frequency.setValueAtTime(92, now);
    subOsc.frequency.exponentialRampToValueAtTime(44, now + transitEnd);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.exponentialRampToValueAtTime(0.1, now + 0.5);
    subG.gain.exponentialRampToValueAtTime(0.115, now + transitEnd * 0.92);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + transitEnd + 0.012);
    subOsc.connect(subG).connect(master);
    subOsc.start(now);
    subOsc.stop(now + transitEnd + 0.025);

    /* 坐标倒拨刻度微响（第二幕 0.64s ~ 1.15s：5 声清脆克制的回拨滴答） */
    for (const [offset, freq, pan] of [
      [0.64, 740, -0.24],
      [0.74, 830, 0.2],
      [0.85, 932, -0.16],
      [0.96, 1046, 0.14],
      [1.09, 1174, 0.0],
    ]) {
      const tTick = now + offset;
      const tOsc = ctx.createOscillator();
      const tG = ctx.createGain();
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      tOsc.type = "sine";
      tOsc.frequency.setValueAtTime(freq, tTick);
      tG.gain.setValueAtTime(0.0001, tTick);
      tG.gain.exponentialRampToValueAtTime(0.026, tTick + 0.004);
      tG.gain.exponentialRampToValueAtTime(0.0001, tTick + 0.048);
      if (panner) {
        panner.pan.value = pan;
        tOsc.connect(tG).connect(panner).connect(master);
        panner.connect(wetBus);
      } else {
        tOsc.connect(tG).connect(master);
        tG.connect(wetBus);
      }
      tOsc.start(tTick);
      tOsc.stop(tTick + 0.06);
    }

    /* ============================================================
     * 第三幕（1190ms）：坐标归零 EARTH-001 磁吸落锁 + 水平校准微光
     * ============================================================ */
    const lockAt = now + 1.19;

    const lockOsc = ctx.createOscillator();
    const lockG = ctx.createGain();
    lockOsc.type = "triangle";
    lockOsc.frequency.setValueAtTime(128, lockAt);
    lockOsc.frequency.exponentialRampToValueAtTime(42, lockAt + 0.16);
    lockG.gain.setValueAtTime(0.0001, lockAt);
    lockG.gain.exponentialRampToValueAtTime(0.22, lockAt + 0.008);
    lockG.gain.exponentialRampToValueAtTime(0.0001, lockAt + 0.22);
    lockOsc.connect(lockG).connect(master);
    lockOsc.start(lockAt);
    lockOsc.stop(lockAt + 0.24);

    for (const [fStart, fEnd, amp, dur, pan] of [
      [1318.51, 1174.66, 0.038, 0.34, -0.22],
      [1975.53, 1567.98, 0.025, 0.38, 0.22],
    ]) {
      const pOsc = ctx.createOscillator();
      const pG = ctx.createGain();
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      pOsc.type = "sine";
      pOsc.frequency.setValueAtTime(fStart, lockAt);
      pOsc.frequency.exponentialRampToValueAtTime(fEnd, lockAt + 0.065);
      pG.gain.setValueAtTime(0.0001, lockAt);
      pG.gain.exponentialRampToValueAtTime(amp, lockAt + 0.005);
      pG.gain.exponentialRampToValueAtTime(0.0001, lockAt + dur);
      if (panner) {
        panner.pan.value = pan;
        pOsc.connect(pG).connect(panner).connect(master);
        panner.connect(wetBus);
      } else {
        pOsc.connect(pG).connect(master);
        pG.connect(wetBus);
      }
      pOsc.start(lockAt);
      pOsc.stop(lockAt + dur + 0.02);
    }

    /* ============================================================
     * 第四幕（1390ms 起）：六边形光圈从容展开 + 暖纸 Cadd9 归家和弦
     * ============================================================ */
    const openAt = now + 1.39;

    const aDur = 0.55;
    const aLen = Math.ceil(sr * aDur);
    const aBuf = ctx.createBuffer(2, aLen, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = aBuf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < aLen; i++) {
        const u = i / aLen;
        lp += ((Math.random() * 2 - 1) - lp) * 0.13;
        d[i] = lp * Math.pow(1 - u, 1.65) * Math.min(1, u / 0.1) * 0.26;
      }
    }
    const aSrc = ctx.createBufferSource();
    aSrc.buffer = aBuf;
    const aLp = ctx.createBiquadFilter();
    aLp.type = "lowpass";
    aLp.frequency.setValueAtTime(1150, openAt);
    aLp.frequency.exponentialRampToValueAtTime(300, openAt + aDur);
    const aG = ctx.createGain();
    aG.gain.value = 0.28;
    aSrc.connect(aLp).connect(aG).connect(master);
    aSrc.start(openAt);

    const padLp = ctx.createBiquadFilter();
    padLp.type = "lowpass";
    padLp.frequency.setValueAtTime(1750, openAt);
    padLp.frequency.exponentialRampToValueAtTime(520, openAt + 1.05);
    padLp.connect(master);
    padLp.connect(wetBus);

    for (const [freq, delay, dur, amp, pan] of [
      [261.63, 0.0, 0.9, 0.044, -0.18],
      [392.0, 0.03, 0.94, 0.038, 0.18],
      [587.33, 0.065, 0.88, 0.024, -0.32],
      [659.25, 0.1, 0.85, 0.019, 0.32],
    ]) {
      const t0 = openAt + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(amp, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      if (panner) {
        panner.pan.value = pan;
        osc.connect(g).connect(panner).connect(padLp);
      } else {
        osc.connect(g).connect(padLp);
      }
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }

    setTimeout(() => {
      try {
        master.disconnect();
        comp.disconnect();
        wetBus.disconnect();
        conv.disconnect();
        wetHp.disconnect();
      } catch {}
    }, 3600);
    // Only an interrupted return fades out early. Preserve the normal reverb tail.
    return () => {
      const t = master.context.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + 0.03);
    };
  } catch {}
}
function showNotice(name) {
  if (notice.dataset.cue === name) return;
  notice.hidden = false;
  notice.dataset.cue = name;
  notice.classList.remove("is-leaving");
  notice.style.cssText = "";
}
function flightNotice(t, n, beat, cut) {
  if (n === 0 || cut || n > 9) {
    clearNotice();
    return;
  }
  showNotice('transit');
  const kick = reduced.matches ? 0 : beat;
  const shift = kick * (n % 2 ? -1 : 1);
  notice.style.setProperty('--kick', 1 + 0.095 * kick);
  notice.style.setProperty('--dx', shift * 10 + 'px');
  notice.style.setProperty('--offset', shift * (2 + n * 0.45) + 'px');
  $('flight-count').textContent = '0' + n + ' / 09';
}
function landNotice(t) {
  showNotice('land');
  const age = t - 6.76;
  if ($('landing-name').textContent !== worlds[current][2]) {
    $('landing-id').textContent = 'EARTH–' + worlds[current][1];
    $('landing-name').textContent = worlds[current][2];
  }
  const fade = smooth(age / 0.23) * (1 - smooth((age - 1.78) / 0.32));
  notice.style.opacity = String(fade);
  notice.style.setProperty('--rise', (reduced.matches ? 0 : (fade - 1) * 20) + 'px');
}

const jump = guardTransit((origin, pool) => {
  begin();
  /* 尊重系统「减少动态效果」：跳过高速闪切与剧烈缩放，直接温和抵达目标平行宇宙 */
  if (reduced.matches) {
    const target = pool[0];
    world(target);
    settleLanding();
    announce('已抵达平行宇宙：' + worlds[target][2]);
    const start = performance.now();
    function gentleTick(now) {
      if (!mode) return;
      const age = max(0, now - start) / 1000;
      landNotice(6.76 + age);
      if (age > 2.1) {
        stop(false);
        return;
      }
      raf = requestAnimationFrame(gentleTick);
    }
    raf = requestAnimationFrame(gentleTick);
    return;
  }
  // transform-origin 相对于 main 自身计算，而不是整个文档。
  const top = main.getBoundingClientRect().top;
  root.style.setProperty('--eye', H * 0.5 - top + 'px');
  let offset = 0,
    fit = 0.82;
  const tex = plates(),
    times = [0, 1.1, 1.96, 2.71, 3.36, 3.92, 4.4, 4.8, 5.14, 5.42, 5.98];
  let seq = [current, ...pool, ...pool];
  seq[10] = pool.find((i) => i !== seq[9]);
  let last = -1;
  clearNotice();
  root.setAttribute('data-jumping', '');
  focusTransit();
  play((t) => {
    if (!landed && reduced.matches) {
      cancelTransit();
      return false;
    }
    let n = times.findLastIndex((v) => v <= t),
      dt = t - times[n],
      beat = n ? Math.exp(-dt * 8) : 0;
    let power = smooth((t - 0.18) / 0.86) * (1 - smooth((t - 6.02) / 0.8));
    if (n !== last) {
      last = n;
      if (n !== 0) world(seq[n]);
      main.style.transform = 'none';
      const box = main.querySelector('.hero-inner').getBoundingClientRect();
      offset = scrollY < 80 ? box.top + box.height * 0.5 - H * 0.5 : 0;
      fit = scrollY < 80 ? min(0.82, (min(H, W) * (W < H ? 0.72 : 0.54)) / box.height) : 0.82;
      let w = worlds[current];
      const em = document.createElement('em');
      em.textContent = 'EARTH–' + w[1];
      const bEl = document.createElement('b');
      bEl.textContent = w[2];
      earth.replaceChildren(em, bEl);
      read.textContent = n === 10 ? '落地！' : n ? 'HOG RUSH  /  0' + n : 'HOG RUSH  /  00';
      if (n === 10) announce('已抵达平行宇宙：' + w[2]);
    }
    const cut = (t > 0.92 && t < 1.1) || (t > 5.57 && t < 5.98);
    if (t < 6.76) flightNotice(t, n, beat, cut);
    if (t >= 6.76) landNotice(t);

    /* 穿越主画面在 t >= 6.84 已完全归位（power=0, beat<0.0011），
       立即完成落地交接，平滑恢复导航栏透明度并释放 main 合成层，
       此后仅剩铭牌在独立层淡出，彻底消除铭牌结束瞬间的整页顿挫。 */
    if (!landed && t >= 6.84) {
      settleLanding();
    }

    if (!landed) {
      earth.style.opacity = read.style.opacity = cut
        ? '0'
        : String(smooth((t - 0.72) / 0.18) * (1 - smooth((t - 6.64) / 0.76)));
      if (n < 10) read.style.opacity = '0';
      if (n === 10) earth.style.opacity = read.style.opacity = '0';
      earth.style.transform = 'translateX(-50%) rotate(-6deg) scale(' + (1 + beat * 0.16) + ')';
      const scale = 1 - power * (1 - fit) + beat * 0.22;
      const lift = -(offset * scale + H * 0.02) * power;
      main.style.transform =
        'translateY(' + lift + 'px) scale(' + scale + ') rotate(' + sin(t * 4) * power * 3 + 'deg)';
      main.style.filter =
        beat > 0.05
          ? 'drop-shadow(' + beat * 11 + 'px 0 #00ebff) drop-shadow(-' + beat * 15 + 'px 0 #ff005c)'
          : '';
      c.clearRect(0, 0, W, H);
      film.style.opacity = 1;
      if (cut) impact(tex, t, t > 5);
      else if (power > 0) transit(tex, t, n, beat, power);
      if (origin?.x != null && t < 0.32) {
        if (!power) film.style.opacity = 1;
        releaseBolt(t, origin);
      }
    }

    if (t > 8.86) {
      stop(false);
      return false;
    }
  });
});

/* 从平行宇宙返回（四幕 2.19s）：脱离当前平行宇宙 → 时空逆行通道 & 坐标倒拨 → 归零水平校准锁定 → 推镜展开落回原宇宙。 */
const leaveWorld = guardTransit(() => {
  if (!current) return;
  if (mode === "return") return;
  if (mode === "jump" && !landed) {
    stop();
    announce("已返回原宇宙");
    return;
  }
  if (mode === "jump") {
    cancelAnimationFrame(raf);
    if (track) {
      track.pause();
      track.currentTime = 0;
    }
    mode = "";
  }
  if (reduced.matches) {
    stop();
    toggle.focus({ preventScroll: true });
    showHomeNotice();
    announce("已返回原宇宙");
    return;
  }
  // A charged parallel world must not arm the next ordinary theme click at home.
  // Clear the fracture before return takes ownership of the stage and Escape.
  if (charge || crackLevel) discharge();
  clearNotice();
  const fromWorld = worlds[current] || ["neo", "2077", "霓虹都市", "#090823", "#ddffff", "#29f6ff"];
  const fromId = fromWorld[0];
  const fromCode = fromWorld[1];
  const fromName = fromWorld[2];
  const fromHot = fromWorld[5] || "#d4a574";
  const fromSparkA = sparkColors[fromId]?.[0] || "#40efff";
  const fromSparkB = sparkColors[fromId]?.[1] || "#ff479a";
  const isDark = root.classList.contains("dark");
  const paperRGB = isDark ? "14,12,11" : "245,243,237";
  const inkRGB = isDark ? "244,238,228" : "36,28,22";
  const edgeRGB = isDark ? "32,24,18" : "216,198,170";
  const goldRGB = isDark ? "238,196,128" : "168,108,38";
  const sheenRGB = isDark ? "255,244,218" : "255,252,244";

  const grain = tile(128, (g) => {
    for (let i = 0; i < 2000; i++) {
      g.fillStyle = isDark
        ? i % 2
          ? "rgba(255,240,218,.034)"
          : "rgba(0,0,0,.042)"
        : i % 2
          ? "rgba(130,92,48,.03)"
          : "rgba(255,255,255,.042)";
      g.fillRect(rnd(i * 7 + 1) * 128, rnd(i * 13 + 5) * 128, 1.2, 1.2);
    }
  });

  /* 56 条向心汇聚的逆向光丝（外 → 内持续倒流，建立清晰“返回”方向感） */
  const streaks = Array.from({ length: 56 }, (_, i) => ({
    angle: (tau * i) / 56 + (rnd(i * 19 + 3) - 0.5) * 0.1,
    phase: rnd(i * 29 + 7),
    len: 0.08 + rnd(i * 13 + 5) * 0.19,
    speed: 0.95 + rnd(i * 37 + 11) * 0.65,
    width: 0.9 + rnd(i * 7 + 2) * 1.45,
    tint: i % 3 === 0 ? "hot" : i % 3 === 1 ? "gold" : "sheen",
  }));

  /* 展开后的细腻暖金微尘 */
  const dust = Array.from({ length: 28 }, (_, i) => ({
    angle: rnd(i * 31 + 2) * tau,
    dist: 0.14 + rnd(i * 17 + 9) * 0.54,
    r: 1.1 + rnd(i * 11 + 4) * 1.9,
    warm: i % 3 !== 0,
  }));

  /* 坐标倒拨序列：当前世界 → 途经残影坐标 → 归零 EARTH-001 */
  const rewindCodes = [
    fromCode,
    worlds[(current % 7) + 1]?.[1] || "404",
    "089",
    "024",
    "007",
    "001",
  ];

  const hexPath = (x0, y0, r, rot) => {
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (i * PI) / 3;
      const x = x0 + cos(a) * r;
      const y = y0 + sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
  };

  const easeInOutCubic = (x) => {
    const u = cl(x);
    return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
  };
  const easeOutQuart = (x) => 1 - (1 - cl(x)) ** 4;

  savedY = scrollY;
  mode = "return";
  landed = false;
  lockScroll();
  stage.hidden = false;
  stage.style.cursor = "default";
  back.hidden = true;
  root.setAttribute("data-returning", "");
  focusTransit();
  cancelAnimationFrame(raf);
  c.clearRect(0, 0, W, H);
  film.style.opacity = "1";
  fadeReturn = returnSound();

  /* 四幕黄金时长（总计 2190ms）：让用户清清楚楚经历脱离、逆行、归零与回家 */
  const start = performance.now(),
    pullDur = 605,     // 第一幕：脱离当前平行宇宙，向心收束
    tunnelDur = 585,   // 第二幕：时空逆行通道，坐标倒拨回 EARTH-001
    lockDur = 215,     // 第三幕：主时间线归零，水平校准光束锁定
    unfoldDur = 785,   // 第四幕：六边形光圈从容展开，推镜落回原宇宙
    tTunnel = pullDur,
    tLock = pullDur + tunnelDur,
    tUnfold = tLock + lockDur,
    total = tUnfold + unfoldDur;

  const cx = W * 0.5,
    cy = H * 0.48,
    maxR = hypot(W, H) * 0.94;
  let swapped = false,
    noticed = false;

  function drawWarmVignette(alpha) {
    if (alpha <= 0.01) return;
    const vig = c.createRadialGradient(cx, cy, min(W, H) * 0.16, cx, cy, maxR * 0.88);
    vig.addColorStop(0, `rgba(${edgeRGB},0)`);
    vig.addColorStop(1, `rgba(${edgeRGB},${(0.42 * alpha).toFixed(3)})`);
    c.fillStyle = vig;
    c.fillRect(0, 0, W, H);
  }

  // 复用穿越字幕层，文字不受特效画布的 2000px 分辨率上限影响。
  const hudY = Math.round(cy + min(H * 0.18, 128));
  read.style.top = hudY - 16 + "px";
  earth.style.top = hudY + "px";
  earth.style.color = `rgba(${inkRGB},0.96)`;

  function drawReturnHud(alpha, kicker, codeText, nameText, progress, locked) {
    read.style.opacity = earth.style.opacity = String(cl(alpha));
    if (alpha <= 0.01) return;
    if (read.textContent !== kicker) {
      read.textContent = kicker;
      read.style.color = locked ? `rgb(${goldRGB})` : `rgba(${inkRGB},0.76)`;
    }
    const label = `EARTH–${codeText}  ·  ${nameText}`;
    if (earth.textContent !== label) earth.textContent = label;

    c.save();
    c.globalAlpha = cl(alpha);
    const barW = min(W * 0.44, 240);

    /* 极细归航进度条 */
    const barY = hudY + 22;
    c.fillStyle = `rgba(${inkRGB},0.14)`;
    c.fillRect(cx - barW * 0.5, barY, barW, 1.8);
    c.fillStyle = locked
      ? `rgba(${goldRGB},0.98)`
      : `rgba(${goldRGB},0.85)`;
    c.fillRect(cx - barW * 0.5, barY, barW * cl(progress), 1.8);
    /* 进度条末端微光点 */
    const tipX = cx - barW * 0.5 + barW * cl(progress);
    c.fillStyle = `rgba(${sheenRGB},0.95)`;
    c.beginPath();
    c.arc(tipX, barY + 0.9, locked ? 3 : 2.2, 0, tau);
    c.fill();
    c.restore();
  }

  /* 绘制持续向心流动的逆向时空光丝 */
  function drawInwardStreaks(tSec, intensity, hotMix) {
    if (intensity <= 0.01) return;
    c.save();
    c.lineCap = "round";
    for (const s of streaks) {
      const cycle = (s.phase + tSec * s.speed * 1.15) % 1;
      /* 1 -> 0：严格从外缘飞速吸入中心 */
      const headR = maxR * (1.04 - cycle * 0.98);
      const tailR = headR + maxR * s.len * (0.45 + 0.65 * intensity);
      const edgeFade = sin(PI * cycle);
      const a = intensity * edgeFade * 0.72;
      if (a <= 0.02) continue;
      const x1 = cx + cos(s.angle) * tailR,
        y1 = cy + sin(s.angle) * tailR;
      const x2 = cx + cos(s.angle) * headR,
        y2 = cy + sin(s.angle) * headR;
      if (s.tint === "hot" && hotMix > 0.05) {
        c.strokeStyle = fromHot;
        c.globalAlpha = a * hotMix * 0.7;
      } else {
        c.globalAlpha = 1;
        c.strokeStyle =
          s.tint === "gold"
            ? `rgba(${goldRGB},${a.toFixed(3)})`
            : `rgba(${sheenRGB},${(a * 0.85).toFixed(3)})`;
      }
      c.lineWidth = s.width * (0.7 + 0.45 * intensity);
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    }
    c.restore();
  }

  const frame = guardTransit(now => {
    if (reduced.matches) return cancelTransit();
    const t = now - start;
    const tSec = t / 1000;
    c.clearRect(0, 0, W, H);

    /* ============================================================
     * 第一幕（0 ~ 605ms）：脱离当前平行宇宙，向心收束
     * ============================================================ */
    if (t < tTunnel) {
      const p = cl(t / pullDur);
      const u = easeInOutCubic(p);

      /* 平行宇宙画面从容向纵深抽离 + 轻度克制时空微色散 */
      const pullScale = 1 - 0.2 * u;
      const chroma = sin(PI * p) ** 1.2 * 4.8;
      main.style.transform = `scale(${pullScale.toFixed(4)})`;
      main.style.opacity = String((1 - 0.92 * u).toFixed(3));
      main.style.filter =
        chroma > 0.35
          ? `blur(${(u * 2.8).toFixed(2)}px) drop-shadow(${chroma.toFixed(1)}px 0 ${fromSparkA}99) drop-shadow(${(-chroma).toFixed(1)}px 0 ${fromSparkB}99)`
          : `blur(${(u * 2.8).toFixed(2)}px)`;
      sky.style.opacity = String((1 - 0.96 * u).toFixed(3));

      /* 主宇宙底色幕布沿着六边形光圈从四周向中心合拢 */
      const apertureR = max(14, maxR * (1.1 * (1 - u) + 0.08 * u));
      const rot = -0.34 * u;
      c.save();
      c.fillStyle = `rgba(${paperRGB},${(0.99 * cl(0.14 + u * 0.92)).toFixed(3)})`;
      c.fillRect(0, 0, W, H);
      c.globalAlpha = cl(u * 0.85);
      c.fillStyle = grain;
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
      c.globalCompositeOperation = "destination-out";
      hexPath(cx, cy, apertureR, rot);
      c.fillStyle = `rgba(0,0,0,${(1 - u * 0.86).toFixed(3)})`;
      c.fill();
      c.restore();

      drawWarmVignette(u * 0.9);
      drawInwardStreaks(tSec, sin(PI * cl(p * 0.75)) * 0.88, 1 - p * 0.35);

      /* 三层嵌套六边形时空环向内旋收 */
      const ringA = cl(p * 2.2) * 0.92;
      c.save();
      c.globalAlpha = 0.32 * ringA * (1 - p * 0.3);
      c.strokeStyle = fromSparkA;
      c.lineWidth = 1.6;
      hexPath(cx - 3.5 * ringA, cy, apertureR * 1.04, rot - 0.05);
      c.stroke();
      c.strokeStyle = fromSparkB;
      hexPath(cx + 3.5 * ringA, cy, apertureR * 1.04, rot - 0.05);
      c.stroke();

      c.globalAlpha = 1;
      c.strokeStyle = `rgba(${goldRGB},${(0.84 * ringA).toFixed(3)})`;
      c.lineWidth = 2.2;
      hexPath(cx, cy, apertureR, rot);
      c.stroke();

      c.strokeStyle = `rgba(${sheenRGB},${(0.58 * ringA).toFixed(3)})`;
      c.lineWidth = 1.1;
      hexPath(cx, cy, apertureR * 0.85, rot + 0.09);
      c.stroke();
      c.restore();

      drawReturnHud(
        smooth((p - 0.16) / 0.32),
        "EXITING PARALLEL UNIVERSE  ·  正在脱离平行宇宙",
        fromCode,
        fromName,
        p * 0.36,
        false
      );

      raf = requestAnimationFrame(frame);
      return;
    }

    /* ============================================================
     * 第二幕（605 ~ 1190ms）：时空逆行通道 · 多环向心坍缩 + 坐标倒拨
     * ============================================================ */
    if (t < tLock) {
      const q = cl((t - tTunnel) / tunnelDur);
      main.style.opacity = "0";
      sky.style.opacity = "0";

      /* 深邃暖纸/墨金时空通道基底 */
      c.fillStyle = `rgba(${paperRGB},0.99)`;
      c.fillRect(0, 0, W, H);
      drawWarmVignette(0.95);
      c.save();
      c.globalAlpha = 0.85;
      c.fillStyle = grain;
      c.fillRect(0, 0, W, H);
      c.restore();

      /* 连续 5 层六边形时空环从外向内持续坍缩（清晰的“倒穿虫洞”感） */
      c.save();
      for (let i = 0; i < 5; i++) {
        const phase = (i / 5 + q * 1.85) % 1;
        /* 从大到小向中心坍缩 */
        const r = maxR * 0.92 * Math.pow(1 - phase, 1.55) + 16;
        const rot = -0.34 - phase * 0.42 + i * 0.07;
        const ringAlpha = sin(PI * phase) * (0.42 + 0.48 * (1 - q * 0.25));
        c.strokeStyle =
          i % 2 === 0
            ? `rgba(${goldRGB},${ringAlpha.toFixed(3)})`
            : `rgba(${sheenRGB},${(ringAlpha * 0.72).toFixed(3)})`;
        c.lineWidth = 1.1 + (1 - phase) * 1.8;
        hexPath(cx, cy, r, rot);
        c.stroke();
      }
      c.restore();

      /* 持续向心汇聚的高速时空光丝 */
      drawInwardStreaks(tSec, 0.95, max(0, 0.65 - q * 0.65));

      /* 中心奇点逐渐聚能明亮 */
      const coreR = 14 + q * 46;
      const core = c.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, `rgba(${sheenRGB},${(0.65 + 0.3 * q).toFixed(3)})`);
      core.addColorStop(0.45, `rgba(${goldRGB},${(0.28 + 0.24 * q).toFixed(3)})`);
      core.addColorStop(1, "transparent");
      c.fillStyle = core;
      c.fillRect(cx - coreR, cy - coreR, coreR * 2, coreR * 2);

      /* 坐标数字清晰倒拨滚回 EARTH-001 */
      const idx = min(rewindCodes.length - 1, floor(q * rewindCodes.length));
      const curCode = rewindCodes[idx];
      const curLabel = curCode === "001" ? "原宇宙" : "时间跳跃中";
      drawReturnHud(
        1,
        "正在返回主宇宙",
        curCode,
        curLabel,
        0.36 + q * 0.64,
        false
      );

      raf = requestAnimationFrame(frame);
      return;
    }

    /* ===== 切回原宇宙 EARTH-001 ===== */
    if (!swapped) {
      swapped = true;
      sky.style.opacity = "";
      world(0);
    }

    /* ============================================================
     * 第三幕（1190 ~ 1405ms）：坐标归零 EARTH-001 · 水平校准线锁定
     * ============================================================ */
    if (t < tUnfold) {
      const s = cl((t - tLock) / lockDur);
      main.style.transform = "scale(1.055)";
      main.style.opacity = "0.22";
      main.style.filter = "blur(2px)";

      c.fillStyle = `rgba(${paperRGB},0.99)`;
      c.fillRect(0, 0, W, H);
      drawWarmVignette(0.86);
      c.save();
      c.globalAlpha = 0.85;
      c.fillStyle = grain;
      c.fillRect(0, 0, W, H);
      c.restore();

      /* 水平时空校准光束从中心向左右划开并稳定收细 */
      const beamHalfW = W * (0.06 + 0.46 * easeOutQuart(s));
      const beamA = sin(PI * cl(s * 0.92 + 0.08)) * 0.95;
      const beamGrad = c.createLinearGradient(cx - beamHalfW, cy, cx + beamHalfW, cy);
      beamGrad.addColorStop(0, "transparent");
      beamGrad.addColorStop(0.2, `rgba(${goldRGB},${(0.55 * beamA).toFixed(3)})`);
      beamGrad.addColorStop(0.5, `rgba(${sheenRGB},${(0.96 * beamA).toFixed(3)})`);
      beamGrad.addColorStop(0.8, `rgba(${goldRGB},${(0.55 * beamA).toFixed(3)})`);
      beamGrad.addColorStop(1, "transparent");
      c.fillStyle = beamGrad;
      c.fillRect(cx - beamHalfW, cy - 1.3, beamHalfW * 2, 2.6);

      /* 中心六边形准星咔哒微缩再定格锁定 */
      const lockR = 34 - 10 * sin(PI * cl(s * 1.4)) + s * 14;
      c.save();
      c.strokeStyle = `rgba(${goldRGB},${(0.92 * (1 - s * 0.15)).toFixed(3)})`;
      c.lineWidth = 2;
      hexPath(cx, cy, lockR, -0.22 * (1 - easeOutQuart(s)));
      c.stroke();
      c.strokeStyle = `rgba(${sheenRGB},${(0.68 * (1 - s * 0.25)).toFixed(3)})`;
      c.lineWidth = 1;
      hexPath(cx, cy, lockR * 0.72, 0.14 * (1 - easeOutQuart(s)));
      c.stroke();
      c.restore();

      drawReturnHud(
        1 - smooth((s - 0.72) / 0.28),
        "TIMELINE LOCKED  ·  主时间线已归零",
        "001",
        "原宇宙",
        1,
        true
      );

      raf = requestAnimationFrame(frame);
      return;
    }

    /* ============================================================
     * 第四幕（1405 ~ 2190ms）：六边形光圈从容展开 · 推镜稳稳落回原宇宙
     * ============================================================ */
    if (!noticed) {
      noticed = true;
      read.textContent = earth.textContent = "";
      showHomeNotice();
    }
    const pOpen = cl((t - tUnfold) / unfoldDur);
    const v = easeOutQuart(pOpen);

    main.style.transform = `scale(${(1.055 - 0.055 * v).toFixed(4)})`;
    main.style.opacity = String((0.28 + 0.72 * v).toFixed(3));
    main.style.filter = pOpen < 0.7 ? `blur(${(2 * (1 - pOpen / 0.7)).toFixed(2)}px)` : "";

    const veilAlpha = (1 - v) ** 1.15;
    const openR = maxR * (0.04 + 1.18 * v);
    const openRot = 0.24 * (1 - v);

    c.save();
    c.fillStyle = `rgba(${paperRGB},${(0.99 * veilAlpha).toFixed(3)})`;
    c.fillRect(0, 0, W, H);
    drawWarmVignette(veilAlpha);
    c.globalAlpha = veilAlpha * 0.82;
    c.fillStyle = grain;
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "destination-out";
    hexPath(cx, cy, openR, openRot);
    c.fillStyle = `rgba(0,0,0,${cl(0.72 + v * 0.32).toFixed(3)})`;
    c.fill();
    c.restore();

    /* 展开边缘的暖金双环与残余微弱色散 */
    const echoA = (1 - pOpen) ** 1.15 * 0.88;
    if (echoA > 0.015) {
      c.save();
      c.strokeStyle = `rgba(${goldRGB},${echoA.toFixed(3)})`;
      c.lineWidth = 2.2 * (1 - pOpen * 0.45);
      hexPath(cx, cy, openR, openRot);
      c.stroke();

      c.strokeStyle = `rgba(${sheenRGB},${(echoA * 0.65).toFixed(3)})`;
      c.lineWidth = 1;
      hexPath(cx, cy, openR * 0.92, openRot - 0.06);
      c.stroke();

      if (pOpen < 0.42) {
        const resA = (1 - pOpen / 0.42) * 0.24;
        c.globalAlpha = resA;
        c.strokeStyle = fromSparkA;
        c.lineWidth = 1.2;
        hexPath(cx - 2.5, cy, openR * 1.02, openRot);
        c.stroke();
        c.strokeStyle = fromSparkB;
        hexPath(cx + 2.5, cy, openR * 1.02, openRot);
        c.stroke();
      }
      c.restore();
    }

    /* 展开时向外轻散的暖金微尘 */
    const dustA = sin(PI * pOpen) * 0.72;
    if (dustA > 0.02) {
      c.save();
      for (const d of dust) {
        const r = maxR * d.dist * (0.26 + 0.94 * v);
        const x = cx + cos(d.angle) * r;
        const y = cy + sin(d.angle) * r;
        c.fillStyle = d.warm
          ? `rgba(${goldRGB},${(dustA * 0.8).toFixed(3)})`
          : `rgba(${sheenRGB},${(dustA * 0.6).toFixed(3)})`;
        c.beginPath();
        c.arc(x, y, d.r * (1 - pOpen * 0.35), 0, tau);
        c.fill();
      }
      c.restore();
    }

    if (t < total) {
      raf = requestAnimationFrame(frame);
      return;
    }
    film.style.opacity = "";
    c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = "source-over";
    settleLanding();
    fadeReturn = null;
    mode = "";
    landed = false;
    fitBuffers(false);
    clues.reset();
    announce("已返回原宇宙");
  });
  raf = requestAnimationFrame(frame);
});
back.onclick = () => leaveWorld();
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (charge || (!current && !mode && crackLevel)) discharge();
  else if (mode && !landed) cancelTransit();
  else if (current) leaveWorld();
});

/* 无障碍状态播报区（polite，不打断屏幕阅读器焦点，不污染按钮名称） */
const srLive = document.createElement('span');
srLive.className = 'rift-sr';
srLive.setAttribute('role', 'status');
srLive.setAttribute('aria-live', 'polite');
srLive.setAttribute('aria-atomic', 'true');
($('rift') || document.body).appendChild(srLive);
let srTimer;
function announce(msg) {
  clearTimeout(srTimer);
  srLive.textContent = '';
  srTimer = setTimeout(() => {
    srLive.textContent = msg;
  }, 40);
}

/* ---------- 裂痕与充能状态机 ----------
   原宇宙下：初始 crack=0（正常按钮），【整猪冲锋】撞墙后触发【余波震碎】进入 crack=1；
   随后点击 3 下：每次照常切换主题，同时 crack 2 -> 3 -> 4（charge 1 -> 2 -> 3，第 3 次弹出「时间线正在崩塌。。。」）；
   第 4 次点击直接跳跃。
   平行宇宙中：点击右上角按钮直接从 crack 1 -> 2 -> 3 -> 4 充能并可继续跳跃。 */
const toggle = $('theme-toggle'),
  reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Loading the optional fracture engine must never block a wall impact.
const assets = worldAssets($('rift-world-styles'));
let loadingGlass, foley;
let drawRuins, loadingRuins, ruinsAttempts = 0;

// Load the skyline alongside the world logos on first intent. A failed
// module cannot leave the jump button busy or start a partial transition.
function warmWorlds() {
  if (!loadingRuins) {
    loadingRuins = new Promise(resolve => {
      const timeout = setTimeout(() => resolve(false), 8000);
      // A rejected dynamic import is cached for that URL in this document.
      // Change only the retry URL, keeping the successful first load shared.
      const attempt = ruinsAttempts++;
      import('./ruins.js?v=6fdd4d3997ae' + (attempt ? '&retry=' + attempt : '')).then(module => {
        drawRuins = module.drawRuins;
        resolve(true);
      }, () => resolve(false)).finally(() => clearTimeout(timeout));
    }).then(ready => {
      if (!ready) loadingRuins = null;
      return ready;
    });
  }
  return Promise.all([assets.warm(), loadingRuins]).then(ready => ready.every(Boolean));
}

function prepareRift() {
  warmStamp();
  if (!loadingGlass && !reduced.matches) {
    loadingGlass = import('./rift-collapse-20261229.js?v=20261229-glass3')
      .then(({ createCollapseEngine }) => {
        collapse = createCollapseEngine(foley, crackSound);
        if (!mode) collapse.setStage(collapseStage(crackLevel, charge), { resume: true });
      })
      .catch(() => { loadingGlass = null; });
  }
  warmWorlds();
}
document.addEventListener('hogrush:rush-intent', event => {
  foley = event.detail.foley;
  // Let the first drag frame paint before adding links and starting decode.
  requestAnimationFrame(() => setTimeout(prepareRift, 0));
}, { once: true });

const timelineHint = document.createElement('span');
timelineHint.id = 'timeline-hint';
timelineHint.setAttribute('aria-hidden', 'true');
timelineHint.dataset.cdWorld = 'prime';

const thCharsEl = document.createElement('span');
thCharsEl.className = 'th-chars';
const thTailEl = document.createElement('span');
thTailEl.className = 'th-tail';
const thDotsEl = document.createElement('span');
thDotsEl.className = 'th-dots';
thDotsEl.innerHTML = '<i></i><i></i><i></i>';
const thBadgeEl = document.createElement('span');
thBadgeEl.className = 'th-badge is-hidden';
const thParticlesEl = document.createElement('span');
thParticlesEl.className = 'th-particles';
timelineHint.append(thCharsEl, thTailEl, thDotsEl, thBadgeEl, thParticlesEl);
toggle.appendChild(timelineHint);

/* The peak signal sits in its own layer above the dusk. Follow the alert's real
   bounds, including compact navigation and the alternate timelines. No polling
   or layout reads while the signal is idle. */
function trackTimelineLight() {
  const header = toggle.closest('.site-header');
  const inner = header && header.querySelector('.header-inner');
  const nav = header && header.querySelector('.site-nav');
  const dusk = document.getElementById('rift-dusk');
  if (!header || !inner || !nav || !dusk) return;
  const signal = document.createElement('div');
  signal.id = 'rift-signal';
  signal.dataset.charge = '3';
  signal.dataset.crack = '4';
  signal.setAttribute('aria-hidden', 'true');
  signal.setAttribute('data-snap-ignore', '');
  const contrast = matchMedia('(forced-colors: active)');
  function syncMotion() {
    for (const name of ['glitch', 'is-jolt']) {
      signal.classList.toggle(name, toggle.classList.contains(name));
    }
  }
  const motion = new MutationObserver(syncMotion);
  function moveLayers(parent) {
    if (parent.moveBefore) {
      for (const node of [shatterSvg, sparks, slices]) parent.moveBefore(node, null);
    } else {
      parent.append(shatterSvg, sparks, slices);
    }
  }
  function dockSignal() {
    if (!signal.isConnected) return;
    motion.disconnect();
    moveLayers(toggle);
    signal.remove();
  }
  function syncSignal() {
    const active = toggle.dataset.charge === '3' && toggle.dataset.crack === '4' &&
      root.matches('[data-rift-stage="4"]:not([data-world],[data-jumping],[data-infinity-finale])') &&
      !nav.classList.contains('is-open') && !reduced.matches && !contrast.matches;
    if (active === signal.isConnected) return;
    if (active) {
      syncMotion();
      motion.observe(toggle, { attributes: true, attributeFilter: ['class'] });
      document.body.append(signal);
      moveLayers(signal);
    } else {
      dockSignal();
    }
    align();
  }
  const state = new MutationObserver(syncSignal);
  state.observe(toggle, { attributes: true, attributeFilter: ['data-charge', 'data-crack'] });
  state.observe(root, { attributes: true, attributeFilter: ['data-rift-stage', 'data-world', 'data-jumping', 'data-infinity-finale'] });
  state.observe(nav, { attributes: true, attributeFilter: ['class'] });
  reduced.addEventListener('change', syncSignal);
  contrast.addEventListener('change', syncSignal);
  function align() {
    const visible = toggle.dataset.charge === '3' && timelineHint.offsetWidth > 0;
    const rect = visible && timelineHint.getBoundingClientRect();
    if (signal.isConnected) {
      const box = toggle.getBoundingClientRect();
      const x = Math.round((box.x + box.width / 2) * devicePixelRatio) / devicePixelRatio;
      const y = Math.round((box.y + box.height / 2) * devicePixelRatio) / devicePixelRatio;
      signal.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      signal.hidden = !box.width;
    }
    for (const layer of [dusk, document.getElementById('rift-collapse-vignette')]) {
      if (!layer) continue;
      layer.toggleAttribute('data-signal', visible);
      if (!rect) continue;
      layer.style.setProperty('--signal-x', rect.x + 'px');
      layer.style.setProperty('--signal-y', rect.y + 'px');
      layer.style.setProperty('--signal-width', rect.width + 'px');
      layer.style.setProperty('--signal-height', rect.height + 'px');
    }
  }
  /* The fracture engine shakes the header with inline transforms, including
     a final reset after the CSS jolt has already finished. */
  new MutationObserver(() => {
    if (toggle.dataset.charge === '3') align();
  }).observe(header, { attributes: true, attributeFilter: ['style'] });
  const sizing = new ResizeObserver(align);
  for (const node of [inner, timelineHint, toggle]) sizing.observe(node);
  window.addEventListener('resize', align, { passive: true });
  /* Only track moving bounds while the button jolts or the alert skews. */
  let frame = 0;
  function follow() {
    frame = 0;
    align();
    if (toggle.dataset.charge !== '3') return;
    const moving = [toggle, timelineHint, inner, header].some((el) =>
      el.getAnimations().some((a) => a.playState === 'running' && (
        ['transform', 'translate', 'padding-top', 'padding-right'].includes(a.transitionProperty) ||
        ['rift-jolt', 'timeline-in'].includes(a.animationName))));
    if (moving) frame = requestAnimationFrame(follow);
  }
  function onMotion(e) {
    if (!frame && toggle.dataset.charge === '3' &&
      [toggle, timelineHint, inner, header].includes(e.target)) {
      frame = requestAnimationFrame(follow);
    }
  }
  header.addEventListener('transitionrun', onMotion);
  header.addEventListener('animationstart', onMotion);
  header.addEventListener('transitionend', onMotion);
  header.addEventListener('animationend', onMotion);
  return dockSignal;
}

/* 融合方案 C×D 控制器：常驻逐字失重崩塌 + 跨宇宙微粒剥落 + 与全屏故障脉冲同步的 7 宇宙维度串台 */
const TH_WORLDS = {
  prime: {
    id: 'prime',
    lead: '时间线正在',
    collapse: '崩塌',
    tail: '',
    dots: true,
    badge: '',
    showBadge: false,
    colors: ['#00e8ff', '#ff3388', '#ffffff'],
    shape: '',
  },
  crt: {
    id: 'crt',
    lead: '> TIMELINE_',
    collapse: 'COLLAPSE',
    tail: '...',
    dots: false,
    badge: '',
    showBadge: true,
    colors: ['#5dff9e', '#2ce878', '#baffd6'],
    shape: 'shape-streak',
  },
  win: {
    id: 'win',
    lead: 'ERR: ',
    collapse: '时间线崩塌',
    tail: '...',
    dots: false,
    badge: '×',
    showBadge: true,
    colors: ['#000080', '#008080', '#808080'],
    shape: 'shape-bit',
  },
  neo: {
    id: 'neo',
    lead: 'TIMELINE//',
    collapse: '崩塌',
    tail: '',
    dots: true,
    badge: '',
    showBadge: true,
    colors: ['#29f6ff', '#ff2a9d', '#ffffff'],
    shape: 'shape-shard',
  },
  ink: {
    id: 'ink',
    lead: '时序将',
    collapse: '崩',
    tail: '……',
    dots: false,
    badge: '危',
    showBadge: true,
    colors: ['#1f2a2c', '#425356', '#a83324'],
    shape: 'shape-drop',
  },
  manga: {
    id: 'manga',
    lead: '时间线正在',
    collapse: '崩塌！！',
    tail: '',
    dots: false,
    badge: '',
    showBadge: true,
    colors: ['#111111', '#383838', '#ff2464'],
    shape: 'shape-shard',
  },
  bit: {
    id: 'bit',
    lead: 'TIME_ERR::',
    collapse: '404',
    tail: '',
    dots: false,
    badge: '',
    showBadge: true,
    colors: ['#ffe866', '#5ef4ff', '#ff5ea8'],
    shape: 'shape-bit',
  },
  void: {
    id: 'void',
    lead: '时间线正在',
    collapse: '崩塌',
    tail: '',
    dots: true,
    badge: '',
    showBadge: true,
    colors: ['#ff9436', '#ff4518', '#ffe28a'],
    shape: 'shape-ember',
  },
};
const TH_ALT_IDS = ['crt', 'win', 'ink', 'manga', 'bit', 'void'];
/* 文案节奏：每个世界至少完整播完一轮「逐字失重崩塌」（约 2.9s），再切到下一个提示。 */
const TH_BASE_HOLD = 3300;
const TH_ALT_HOLD = 3300;
const TH_TEAR_MS = 70;
let thCurWorld = TH_WORLDS.prime;
let thAltIdx = 0;
let thParticleTimer = 0;
let thSwitchTimer = 0;
let thTearTimer = 0;
let thImpactTimer = 0;
let thFallbackTimer = 0;
let thShownAt = 0;
let thLastPulseAt = 0;

function getThBaseWorld() {
  const activeId = root.dataset.world;
  return (activeId && TH_WORLDS[activeId]) || TH_WORLDS.prime;
}

function renderTimelineHintWorld(w) {
  thCurWorld = w;
  timelineHint.dataset.cdWorld = w.id;
  thShownAt = performance.now();
  thCharsEl.textContent = '';

  const leadArr = [...w.lead];
  const leadStep = leadArr.length > 1 ? Math.min(0.21, 0.8 / (leadArr.length - 1)) : 0.21;
  leadArr.forEach((ch, idx) => {
    const sp = document.createElement('span');
    sp.className = 'th-ch is-tense';
    sp.textContent = ch === ' ' ? '\u00A0' : ch;
    sp.style.animationDelay = `${(idx * leadStep).toFixed(2)}s`;
    thCharsEl.appendChild(sp);
  });

  const sagClasses = ['is-sag-1', 'is-sag-2', 'is-sag-3'];
  const sagArr = [...w.collapse];
  const sagStep = sagArr.length > 1 ? Math.min(0.11, 0.5 / (sagArr.length - 1)) : 0.11;
  sagArr.forEach((ch, idx) => {
    const sp = document.createElement('span');
    sp.className = `th-ch ${sagClasses[idx % sagClasses.length]}`;
    sp.textContent = ch;
    sp.style.animationDelay = `${(idx * sagStep).toFixed(2)}s`;
    thCharsEl.appendChild(sp);
  });

  thTailEl.textContent = w.tail;
  thDotsEl.classList.toggle('is-hidden', !w.dots);
  thBadgeEl.textContent = w.badge;
  thBadgeEl.classList.toggle('is-hidden', !w.showBadge);
}

function emitTimelineParticle(w = thCurWorld, burst = false) {
  if (reduced.matches || document.hidden || charge < 3 || mode) return;
  const p = document.createElement('i');
  p.className = w.shape ? `th-p ${w.shape}` : 'th-p';
  const color = w.colors[Math.floor(Math.random() * w.colors.length)];
  p.style.background = color;
  p.style.color = color;
  p.style.left = `${4 + Math.random() * 72}px`;
  p.style.top = `${burst ? (Math.random() * 6 - 3) : 0}px`;
  const dx = w.id === 'void'
    ? (Math.random() * 24 - 6)
    : (Math.random() - 0.5) * (burst ? 30 : 18);
  const dy = (burst ? 24 : 20) + Math.random() * 18;
  p.style.setProperty('--dx', `${dx.toFixed(1)}px`);
  p.style.setProperty('--dy', `${dy.toFixed(1)}px`);
  p.style.setProperty('--rot', `${((Math.random() - 0.5) * 280).toFixed(0)}deg`);
  p.style.setProperty('--dur', `${(0.68 + Math.random() * 0.34).toFixed(2)}s`);
  thParticlesEl.appendChild(p);
  setTimeout(() => p.remove(), 1060);
}

function triggerTimelineImpact(strength = 1) {
  if (reduced.matches) return;
  clearTimeout(thImpactTimer);
  const spans = thCharsEl.querySelectorAll('.th-ch');
  const leadLen = [...thCurWorld.lead].length;
  spans.forEach((sp, i) => {
    const isTail = i >= leadLen;
    const px = (Math.random() - 0.5) * (isTail ? 8 : 4) * strength;
    const py = ((isTail ? 6.5 : 2.2) + Math.random() * (isTail ? 7.5 : 3.5)) * strength;
    const pr = (Math.random() - 0.5) * (isTail ? 34 : 10) * strength;
    sp.style.setProperty('--px', `${px.toFixed(1)}px`);
    sp.style.setProperty('--py', `${py.toFixed(1)}px`);
    sp.style.setProperty('--pr', `${pr.toFixed(1)}deg`);
  });
  timelineHint.classList.add('is-impact');
  const burstCount = Math.round(6 * strength);
  for (let i = 0; i < burstCount; i++) {
    setTimeout(() => emitTimelineParticle(thCurWorld, true), i * 32);
  }
  thImpactTimer = setTimeout(() => {
    timelineHint.classList.remove('is-impact');
  }, 260);
}

function thHoldFor(w) {
  return w.id === getThBaseWorld().id ? TH_BASE_HOLD : TH_ALT_HOLD;
}

function thNextWorld() {
  const baseW = getThBaseWorld();
  if (thCurWorld.id !== baseW.id) return baseW;
  const pool = TH_ALT_IDS.filter((id) => id !== baseW.id);
  return TH_WORLDS[pool[thAltIdx++ % pool.length]];
}

function scheduleTimelineSwitch(delay, heavy = false) {
  clearTimeout(thSwitchTimer);
  thSwitchTimer = setTimeout(() => {
    thSwitchTimer = 0;
    switchTimelineHintWorld(heavy);
  }, Math.max(50, delay));
}

function switchTimelineHintWorld(heavy = false) {
  if (charge < 3 || mode || document.hidden || reduced.matches) return;
  const nextW = thNextWorld();
  const returning = nextW.id === getThBaseWorld().id;
  clearTimeout(thTearTimer);
  clearTimeout(thImpactTimer);
  timelineHint.classList.add('is-tearing');
  for (let i = 0; i < 4; i++) emitTimelineParticle(thCurWorld, true);
  thTearTimer = setTimeout(() => {
    thTearTimer = 0;
    if (charge < 3 || mode || document.hidden || reduced.matches) return;
    renderTimelineHintWorld(nextW);
    timelineHint.classList.remove('is-tearing');
    triggerTimelineImpact(returning ? 0.65 : heavy ? 1.15 : 0.95);
    thLastPulseAt = performance.now();
    scheduleTimelineSwitch(thHoldFor(nextW), false);
  }, returning ? 66 : TH_TEAR_MS);
}

function pulseTimelineHintCD(heavy = false) {
  if (charge < 3 || mode || document.hidden || reduced.matches) return;
  if (thTearTimer) return;
  /* 当前世界的「逐字失重崩塌」还没播完时只顺延切换，绝不半途挤压换文案。 */
  const remain = thHoldFor(thCurWorld) - (performance.now() - thShownAt);
  if (remain > 80) {
    scheduleTimelineSwitch(remain, heavy);
    return;
  }
  clearTimeout(thSwitchTimer);
  thSwitchTimer = 0;
  switchTimelineHintWorld(heavy);
}

function stopTimelineHintFX() {
  clearInterval(thParticleTimer);
  clearInterval(thFallbackTimer);
  clearTimeout(thSwitchTimer);
  clearTimeout(thTearTimer);
  clearTimeout(thImpactTimer);
  thParticleTimer = 0;
  thFallbackTimer = 0;
  thSwitchTimer = 0;
  thTearTimer = 0;
  timelineHint.classList.remove('is-tearing', 'is-impact');
  thParticlesEl.textContent = '';
  renderTimelineHintWorld(getThBaseWorld());
}

function syncTimelineHintFX(justEnteredPeak = false) {
  const active = charge >= 3 && !mode && !document.hidden;
  if (!active || reduced.matches) {
    stopTimelineHintFX();
    return;
  }
  if (!thParticleTimer) {
    renderTimelineHintWorld(getThBaseWorld());
    thParticleTimer = setInterval(() => emitTimelineParticle(thCurWorld, false), 360);
    thFallbackTimer = setInterval(() => {
      if (!thSwitchTimer && !thTearTimer && performance.now() - thLastPulseAt > 4200) pulseTimelineHintCD(false);
    }, 1800);
    thLastPulseAt = performance.now();
    scheduleTimelineSwitch(TH_BASE_HOLD, false);
  }
  if (justEnteredPeak) {
    for (let i = 0; i < 5; i++) setTimeout(() => emitTimelineParticle(thCurWorld, true), i * 38);
  }
}

renderTimelineHintWorld(TH_WORLDS.prime);
document.addEventListener('hogrush:rift-spasm', (e) => {
  pulseTimelineHintCD(Boolean(e.detail?.heavy));
});

/* 轻故障引导气泡：野猪心虚台词播完后依次柔和逐字浮现三段文案，点击第 1 下即收起 */
const cueBubble = document.createElement('span');
cueBubble.id = 'rift-cue';
cueBubble.className = 'rift-cue';
cueBubble.setAttribute('aria-hidden', 'true');
toggle.appendChild(cueBubble);

const CUE_LINES = [
  '滋滋。。。接触不良',
  '按钮损坏，功能似乎无法使用？！',
];
let cueTimers = [];
let cueRunId = 0;

function clearCueTimers() {
  for (const id of cueTimers) clearTimeout(id);
  cueTimers = [];
}

function stopCue() {
  cueRunId += 1;
  clearCueTimers();
  delete toggle.dataset.cueOpen;
  cueBubble.classList.remove('is-open', 'is-fading', 'is-resting');
  cueBubble.textContent = '';
}

function playCueSequence() {
  if (mode || current || crackLevel !== 1 || charge !== 0 || document.hidden) return;
  stopCue();
  const runId = ++cueRunId;
  toggle.dataset.cueOpen = '';
  cueBubble.classList.add('is-open');

  const schedule = (fn, ms) => {
    const id = setTimeout(() => {
      if (runId !== cueRunId) return;
      fn();
    }, ms);
    cueTimers.push(id);
  };

  function playLine(index) {
    if (runId !== cueRunId || mode || current || charge > 0 || crackLevel !== 1) {
      stopCue();
      return;
    }
    const text = CUE_LINES[index];
    const isLast = index === CUE_LINES.length - 1;
    cueBubble.classList.remove('is-fading', 'is-resting');
    cueBubble.textContent = '';

    if (reduced.matches) {
      cueBubble.textContent = text;
      if (isLast) {
        schedule(() => {
          cueBubble.classList.add('is-fading');
          schedule(stopCue, 280);
        }, 1500);
        return;
      }
      schedule(() => playLine(index + 1), 1650);
      return;
    }

    const chars = Array.from(text);
    let elapsed = 80;
    chars.forEach((ch) => {
      schedule(() => {
        const span = document.createElement('span');
        span.className = 'cue-ch';
        span.textContent = ch;
        cueBubble.appendChild(span);
      }, elapsed);
      /* 普通汉字 64ms 柔顺间隔，标点留 128ms 自然呼吸停顿 */
      elapsed += /[。，？！…、]/.test(ch) ? 128 : 64;
    });

    /* 第一句停顿 1.65s 切第二句；第二句播完停顿 1.5s 后柔和淡出消失，消失 1s 后自动触发一次故障闪烁+物理分裂 */
    const hold = isLast ? 1500 : 1650;
    schedule(() => {
      cueBubble.classList.add('is-fading');
      schedule(
        isLast
          ? () => {
              stopCue();
              postCueSplitTimer = setTimeout(() => {
                postCueSplitTimer = null;
                triggerBurstSplit();
              }, 1000);
            }
          : () => playLine(index + 1),
        280,
      );
    }, elapsed + hold);
  }

  playLine(0);
}

/* 图标本体物理碎裂 SVG（与原 18×18 图标完全重合，沿真实锯齿断口切分为 4 块碎片并逐级错位解体；
   所有内生裂纹严格裁切在图标本体轮廓内，绝不浮在图标外面的空白处） */
const crackSvgNS = 'http://www.w3.org/2000/svg';
const shatterSvg = document.createElementNS(crackSvgNS, 'svg');
shatterSvg.setAttribute('class', 'rift-shatter-svg');
shatterSvg.setAttribute('viewBox', '0 0 24 24');
shatterSvg.setAttribute('fill', 'none');
shatterSvg.setAttribute('stroke', 'currentColor');
shatterSvg.setAttribute('stroke-width', '2');
shatterSvg.setAttribute('stroke-linecap', 'round');
shatterSvg.setAttribute('stroke-linejoin', 'round');
shatterSvg.setAttribute('aria-hidden', 'true');
shatterSvg.innerHTML = `
  <defs>
    <g id="rift-geo"></g>
    <clipPath id="rift-body-clip"></clipPath>
    <clipPath id="rift-clip-tr"><polygon id="rift-poly-tr"/></clipPath>
    <clipPath id="rift-clip-tm"><polygon id="rift-poly-tm"/></clipPath>
    <clipPath id="rift-clip-tl"><polygon id="rift-poly-tl"/></clipPath>
    <clipPath id="rift-clip-bl"><polygon id="rift-poly-bl"/></clipPath>
    <clipPath id="rift-clip-bm"><polygon id="rift-poly-bm"/></clipPath>
    <clipPath id="rift-clip-br"><polygon id="rift-poly-br"/></clipPath>
  </defs>
  <g class="rift-shard-piece shard-tl" clip-path="url(#rift-clip-tl)"><use href="#rift-geo"/></g>
  <g class="rift-shard-piece shard-bl" clip-path="url(#rift-clip-bl)"><use href="#rift-geo"/></g>
  <g class="rift-shard-piece shard-bm" clip-path="url(#rift-clip-bm)"><use href="#rift-geo"/></g>
  <g class="rift-shard-piece shard-br" clip-path="url(#rift-clip-br)"><use href="#rift-geo"/></g>
  <g class="rift-shard-piece shard-tm" clip-path="url(#rift-clip-tm)"><use href="#rift-geo"/></g>
  <g class="rift-shard-piece shard-tr" clip-path="url(#rift-clip-tr)"><use href="#rift-geo"/></g>
  <g class="rift-inner-cracks" clip-path="url(#rift-body-clip)" fill="none" stroke-linecap="round" stroke-linejoin="miter" stroke-miterlimit="2"></g>
  <g class="rift-chips" stroke="none"></g>
`;
toggle.appendChild(shatterSvg);
const shatterGeo = shatterSvg.querySelector("#rift-geo");
const shatterBodyClip = shatterSvg.querySelector("#rift-body-clip");
const shatterCracks = shatterSvg.querySelector(".rift-inner-cracks");
const shatterChips = shatterSvg.querySelector(".rift-chips");
const SHARD_KEYS = ["tr", "tm", "tl", "bl", "bm", "br"];
const shardPolys = Object.fromEntries(
  SHARD_KEYS.map((k) => [k, shatterSvg.querySelector("#rift-poly-" + k)]),
);
const SHATTER_SPECS = {
  system: {
    polys: {
      tr: "12.2,-4 28,-4 28,4.2 21.6,6.4 19.6,8.1 17.2,7.6 14.4,9.2 13.3,6.6 14.1,4.7 12.8,2.5",
      tm: "-4,-4 12.2,-4 12.8,2.5 14.1,4.7 13.3,6.6 14.4,9.2 11.1,8.3 8.6,6.2 5.4,5.1 2.2,2.6 -4,-1.5",
      tl: "-4,-1.5 2.2,2.6 5.4,5.1 8.6,6.2 11.1,8.3 14.4,9.2 10.6,10.7 7.8,10.1 4.6,12.1 1.8,11.8 -4,13.6",
      bl: "-4,13.6 1.8,11.8 4.6,12.1 7.8,10.1 10.6,10.7 14.4,9.2 12.7,12.4 10.4,14.2 11.1,16.9 9.8,20.6 8.2,28 -4,28",
      bm: "8.2,28 9.8,20.6 11.1,16.9 10.4,14.2 12.7,12.4 14.4,9.2 16.6,11.8 18.8,13.4 20.4,16.5 23.2,20.5 28,26 28,28",
      br: "14.4,9.2 17.2,7.6 19.6,8.1 21.6,6.4 28,4.2 28,26 23.2,20.5 20.4,16.5 18.8,13.4 16.6,11.8",
    },
    clip: () => {
      const r = document.createElementNS(crackSvgNS, "rect");
      r.setAttribute("x", "2.2");
      r.setAttribute("y", "3.2");
      r.setAttribute("width", "19.6");
      r.setAttribute("height", "13.6");
      r.setAttribute("rx", "1.4");
      return r;
    },
    cracks: [
      [
        "M14.4 9.2 L17.2 7.6 L19.6 8.1 L21.6 6.4|1.05",
        "M14.4 9.2 L13.3 6.6 L14.1 4.7 L13 3.2|.98",
        "M14.4 9.2 L11.1 8.3 L8.6 6.2 L5.8 5.2|.92",
        "M14.4 9.2 L10.6 10.7 L7.8 10.1 L4.8 12|.95",
        "M14.4 9.2 L12.7 12.4 L10.6 14.1 L11.1 16.6|.92",
        "M14.4 9.2 L16.6 11.8 L18.8 13.4 L20.4 16.3|.88",
        "M13.3 6.6 L15.6 6.2 L17.2 7.6|.66",
        "M11.1 8.3 L10.6 10.7 L12.7 12.4|.64",
        "M16.6 11.8 L18.9 10.6 L21.4 11.2|.64",
      ],
      [
        "M5.8 5.2 L3.1 3.8|.78",
        "M4.8 12 L2.4 11.8|.78",
        "M14.1 4.7 L17.4 4.9 L19.6 8.1|.66",
        "M8.6 6.2 L7.8 10.1 L6.4 13.8 L4.4 16.2|.72",
        "M12.7 12.4 L15.2 13.9 L18.8 13.4|.66",
        "M11.1 8.3 L9.4 3.6|.64",
        "M17.2 7.6 L19.8 4.1|.62",
      ],
      [
        "M5.8 5.2 L4.4 8.2 L2.5 7.9|.64",
        "M7.8 10.1 L9.2 13.2 L7.6 16.4|.62",
        "M18.9 10.6 L20.5 8.8 L21.5 9.2|.6",
        "M15.2 13.9 L16.1 16.5|.6",
        "M8.6 6.2 L11.5 5.4 L13.3 6.6|.58",
        "M4.8 12 L6.1 14.8|.58",
      ],
      [
        "M19.6 8.1 L21.6 13.4|.58",
        "M4.4 8.2 L7.2 8.4 L8.6 6.2|.56",
        "M10.6 14.1 L13.5 15.1 L15.2 13.9|.58",
        "M15.6 6.2 L17.2 3.4|.56",
        "M16.6 11.8 L14.4 13.4|.54",
      ],
    ],
    chips: [
      ["14.1,8.3 15.5,8.9 14.5,10.2", "22.3,4.3 23.6,3.7 23.1,5.2"],
      ["12.2,1.1 13.4,1.9 12.1,2.3", "7.3,9.7 8.4,10.2 7.5,11.0"],
      ["0.5,11.1 1.6,11.6 0.9,12.5", "21.4,16.6 22.6,17.2 21.6,18.0"],
      ["19.4,1.2 20.7,0.8 20.1,2.1", "4.5,17.7 5.8,18.2 4.8,19.0"],
    ],
  },
  light: {
    polys: {
      tr: "10.2,-4 28,-4 28,7.2 15.4,10.1 12.8,11.4 11.6,8.6",
      tm: "-4,-4 10.2,-4 11.6,8.6 12.8,11.4 9.8,10.2 -4,2.2",
      tl: "-4,2.2 9.8,10.2 12.8,11.4 9.6,12.6 -4,15.8",
      bl: "-4,15.8 9.6,12.6 12.8,11.4 11.8,14.6 10.6,28 -4,28",
      bm: "10.6,28 11.8,14.6 12.8,11.4 15,14.2 25.5,28",
      br: "12.8,11.4 15.4,10.1 28,7.2 28,28 25.5,28 15,14.2",
    },
    clip: () => {
      const c = document.createElementNS(crackSvgNS, "circle");
      c.setAttribute("cx", "12");
      c.setAttribute("cy", "12");
      c.setAttribute("r", "5");
      return c;
    },
    cracks: [
      [
        "M12.8 11.4 L16.2 9.8|.96",
        "M12.8 11.4 L11.4 7.3|.92",
        "M12.8 11.4 L9.2 10 L7.4 9.3|.86",
        "M12.8 11.4 L8.4 12.9|.9",
        "M12.8 11.4 L11.8 16.4|.88",
        "M12.8 11.4 L15.4 14.8|.82",
        "M10.4 10.5 L10.2 12.3 L12.2 13.6|.64",
      ],
      [
        "M11.4 7.3 L13.8 8.8 L15.8 10|.64",
        "M9.6 12.6 L9.1 15.4|.68",
        "M14.2 13.2 L16.5 12.3|.66",
        "M11.6 8.6 L8.6 8.8|.62",
      ],
      [
        "M12.2 13.6 L14.4 15.6|.6",
        "M9.2 10 L8.2 11.4|.6",
        "M13.8 8.8 L15.6 7.8|.58",
      ],
      [
        "M10.2 12.3 L8.2 14.4|.58",
        "M14.2 13.2 L13.5 16.6|.56",
        "M11.4 7.3 L9.6 7.5|.56",
      ],
    ],
    chips: [
      ["12.3,10.6 13.6,11.2 12.6,12.2", "16.9,7.5 18.0,6.9 17.6,8.2"],
      ["6.5,8.2 7.6,8.7 6.8,9.5", "15.8,15.8 16.9,16.4 15.9,17.1"],
      ["8.1,16.4 9.2,16.9 8.3,17.7", "13.4,5.3 14.4,5.8 13.5,6.5"],
      ["18.8,13.6 19.9,14.1 18.9,14.9", "5.0,14.3 6.1,14.8 5.2,15.5"],
    ],
  },
  dark: {
    polys: {
      tr: "2.4,-4 28,-4 28,3.2 13.9,10.8 11.4,12.2 8.8,14.6 7.6,11.2 6.2,8.6 4.6,5.8",
      tm: "-4,-4 2.4,-4 4.6,5.8 6.2,8.6 7.6,11.2 8.8,14.6 5.8,13.1 3.1,11.6 -4,9.2",
      tl: "-4,9.2 3.1,11.6 5.8,13.1 8.8,14.6 6.4,17.1 4.2,18.8 -4,23.5",
      bl: "-4,23.5 4.2,18.8 6.4,17.1 8.8,14.6 10.6,17.8 11.8,20.9 13.4,28 -4,28",
      bm: "13.4,28 11.8,20.9 10.6,17.8 8.8,14.6 12.8,15.8 16.4,16.5 19.6,18.2 28,22.5 28,28",
      br: "8.8,14.6 11.4,12.2 13.9,10.8 28,3.2 28,22.5 19.6,18.2 16.4,16.5 12.8,15.8",
    },
    clip: () => {
      const p = document.createElementNS(crackSvgNS, "path");
      p.setAttribute("d", "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z");
      return p;
    },
    cracks: [
      [
        "M8.8 14.6 L11.4 12.2 L13.4 10.9|1.02",
        "M8.8 14.6 L7.6 11.2 L6.2 8.6 L5.2 6.8|.94",
        "M8.8 14.6 L5.8 13.1 L3.2 11.7|.92",
        "M8.8 14.6 L6.4 17.1 L4.8 18.4|.88",
        "M8.8 14.6 L10.6 17.8 L11.8 20.8|.92",
        "M8.8 14.6 L12.8 15.8 L16.4 16.5 L19.2 14.8|.9",
        "M7.6 11.2 L5.8 13.1|.66",
        "M6.4 17.1 L10.6 17.8 L12.8 15.8|.64",
      ],
      [
        "M6.2 8.6 L8.8 6.4 L11.6 4.2|.76",
        "M12.8 15.8 L14.8 13.2 L18.4 12.6|.72",
        "M5.8 13.1 L4.3 15.4|.66",
        "M10.6 17.8 L14.4 19.6|.66",
        "M7.6 11.2 L10.2 10.2 L11.4 12.2|.62",
      ],
      [
        "M8.8 6.4 L7.1 5.1|.62",
        "M16.4 16.5 L17.9 18.2|.62",
        "M6.2 8.6 L3.8 9.2|.6",
        "M14.8 13.2 L16.2 15.1|.58",
        "M8.4 18.8 L10.6 17.8|.58",
      ],
      [
        "M18.4 12.6 L20.4 12.9|.58",
        "M8.8 6.4 L10.4 7.6|.56",
        "M14.4 19.6 L16.4 16.5|.56",
        "M4.3 15.4 L6.4 17.1|.56",
      ],
    ],
    chips: [
      ["8.2,13.9 9.6,14.5 8.5,15.6", "13.2,9.2 14.4,8.7 13.9,10.1"],
      ["1.5,11.0 2.6,11.5 1.8,12.3", "12.3,21.5 13.5,21.9 12.6,22.7"],
      ["12.6,1.5 13.7,2.1 12.8,2.8", "20.8,14.9 21.9,15.4 20.9,16.2"],
      ["3.3,19.3 4.4,19.8 3.6,20.6", "17.4,19.2 18.5,19.7 17.6,20.5"],
    ],
  },
};
let shatterMode = "";
function setShatterBody(modeName) {
  const key = SHATTER_SPECS[modeName] ? modeName : "system";
  const cls = key === "system" ? "monitor" : key === "dark" ? "moon" : "sun";
  const srcSvg = toggle.querySelector(":scope > .icon-" + cls);
  if (srcSvg) {
    for (const attr of [
      "viewBox",
      "fill",
      "stroke",
      "stroke-width",
      "stroke-linecap",
      "stroke-linejoin",
    ]) {
      if (srcSvg.hasAttribute(attr))
        shatterSvg.setAttribute(attr, srcSvg.getAttribute(attr));
    }
    shatterGeo.replaceChildren(
      ...Array.from(srcSvg.children, (node) => node.cloneNode(true)),
    );
  }
  const spec = SHATTER_SPECS[key];
  for (const side of SHARD_KEYS)
    shardPolys[side].setAttribute("points", spec.polys[side]);
  shatterBodyClip.replaceChildren(spec.clip());
  const groups = spec.cracks.map((list, idx) => {
    const grp = document.createElementNS(crackSvgNS, "g");
    grp.setAttribute("class", "ic-l" + (idx + 1));
    for (const entry of list) {
      const [d, sw] = entry.split("|");
      const path = document.createElementNS(crackSvgNS, "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke-width", sw);
      grp.appendChild(path);
    }
    return grp;
  });
  shatterCracks.replaceChildren(...groups);
  const chipGroups = (spec.chips || []).map((list, idx) => {
    const grp = document.createElementNS(crackSvgNS, "g");
    grp.setAttribute("class", "chip-l" + (idx + 1));
    for (const pts of list) {
      const poly = document.createElementNS(crackSvgNS, "polygon");
      poly.setAttribute("points", pts);
      grp.appendChild(poly);
    }
    return grp;
  });
  shatterChips.replaceChildren(...chipGroups);
  shatterSvg.dataset.shatterMode = key;
}
function syncShatterIcon() {
  const m = toggle.dataset.mode || 'system';
  if (m === shatterMode) return;
  shatterMode = m;
  setShatterBody(m);
}
toggle.addEventListener('rift:sync', syncShatterIcon);
new MutationObserver(syncShatterIcon).observe(toggle, { attributes: true, attributeFilter: ['data-mode'] });
syncShatterIcon();

let charge = 0,
  crackLevel = 0,
  ctx,
  source,
  flashTimer,
  tremorTimer,
  aftershockTimer,
  aftershockEndTimer,
  joltTimer,
  healTimer,
  postCueSplitTimer,
  peakTimers = [],
  peakActive = false;

const isArmed = () => crackLevel > 0 || current > 0;
const clues = discovery(toggle, reduced, () => crackLevel > 0 && !mode && !current, sparkFrame);

/* Web Audio：合成极短促清脆的玻璃微裂声（无音频权限时静默降级） */
function crackSound(level = 1) {
  try {
    ctx ??= new AudioContext();
    ctx.resume().catch(() => {});
    const rate = ctx.sampleRate;
    const dur = 0.085 + level * 0.014;
    const buf = ctx.createBuffer(1, Math.ceil(rate * dur), rate);
    const out = buf.getChannelData(0);
    const snaps = level >= 3 ? [0, 0.019, 0.044] : level === 2 ? [0, 0.022] : [0, 0.016];
    for (let s = 0; s < snaps.length; s++) {
      const startIdx = floor(snaps[s] * rate);
      const len = floor(0.026 * rate);
      const gain = (0.075 + level * 0.015) * (s === 0 ? 1 : 0.62);
      for (let i = 0; i < len && startIdx + i < out.length; i++) {
        const t = i / rate;
        const env = Math.exp(-t * 145) * (1 - Math.exp(-t * 2400));
        const ping = sin(tau * t * (2850 + s * 620 + level * 180)) * 0.48 + (Math.random() * 2 - 1) * 0.52;
        out[startIdx + i] += gain * env * ping;
      }
    }
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1450;
    const node = ctx.createBufferSource();
    node.buffer = buf;
    node.connect(hp).connect(ctx.destination);
    node.onended = () => hp.disconnect();
    node.start();
  } catch {}
}

const sparks = document.createElement('canvas');
sparks.width = sparks.height = 136;
sparks.setAttribute('aria-hidden', 'true');
toggle.appendChild(sparks);
const g = sparks.getContext('2d');
g.scale(2, 2);
g.translate(34, 34);

const slices = document.createElement('span');
slices.className = 'signal-slices';
slices.setAttribute('aria-hidden', 'true');
toggle.appendChild(slices);

const dockSignal = trackTimelineLight();

function glitchSlices(f, live) {
  if (peakActive) return;
  if (charge < 2 || reduced.matches || (!live && charge === 2)) {
    slices.hidden = true;
    return;
  }
  const icon = toggle.dataset.mode;
  if (slices.dataset.icon !== icon) {
    const svg = toggle.querySelector(':scope > .icon-' + (icon === 'system' ? 'monitor' : icon === 'dark' ? 'moon' : 'sun'));
    slices.replaceChildren(...[0, 1, 2].map(() => svg.cloneNode(true)));
    slices.dataset.icon = icon;
  }
  slices.hidden = false;
  const strength = charge === 3 ? (live ? 1 : 0.57) : 0.4;
  for (let j = 0; j < 3; j++) {
    const y = j * 29 + 6 + rnd(f * 7 + j) * 14;
    const dx = (j === 1 ? -1 : 1) * (3 + 5 * rnd(f * 13 + j)) * strength;
    const piece = slices.children[j];
    piece.style.clipPath = 'inset(' + y + '% 0 ' + (100 - y - 9 - rnd(f + j) * 10) + '% 0)';
    piece.style.transform = 'translateX(' + dx + 'px)';
  }
}

/* 中点位移分形电弧：生成自然锐利、非对称折线，彻底替代僵硬锯齿 */
function buildArc(x1, y1, x2, y2, jag, depth, seed) {
  let pts = [
    [x1, y1],
    [x2, y2],
  ];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    const amp = jag * 0.54 ** d;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i],
        [bx, by] = pts[i + 1];
      const mx = (ax + bx) * 0.5,
        my = (ay + by) * 0.5;
      const dx = bx - ax,
        dy = by - ay;
      const len = hypot(dx, dy) || 1;
      const nx = -dy / len,
        ny = dx / len;
      const off = (rnd(seed + d * 41 + i * 17) - 0.5) * 2 * amp;
      next.push([mx + nx * off, my + ny * off], pts[i + 1]);
    }
    pts = next;
  }
  return pts;
}

/* 三层光学渲染电弧（柔和外晕 + 锐利彩弧 + 白炽细芯），兼顾浅色暖纸底与深色底质感 */
function strokeArc(pts, color, width, alpha, dark, hotCore = true) {
  if (pts.length < 2) return;
  const trace = () => {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  };
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 1. 柔和外晕（Corona）
  g.save();
  g.globalAlpha = alpha * (dark ? 0.34 : 0.22);
  g.strokeStyle = color;
  g.lineWidth = width * 2.85;
  trace();
  g.stroke();

  // 2. 主彩弧
  g.globalAlpha = alpha * (dark ? 0.94 : 0.88);
  g.strokeStyle = color;
  g.lineWidth = width;
  trace();
  g.stroke();

  // 3. 白炽细芯（高能高亮段）
  if (hotCore) {
    g.globalAlpha = alpha * (dark ? 0.92 : 0.72);
    g.strokeStyle = dark ? '#f0ffff' : '#ffffff';
    g.lineWidth = max(0.32, width * 0.42);
    trace();
    g.stroke();
  }
  g.restore();
}

function sparkFrame(f = 0) {
  clearTimeout(flashTimer);
  if (peakActive) return;
  g.clearRect(-34, -34, 68, 68);
  /* 未震碎且未充能时保持按钮完全干净，不绘制电流与故障抖动 */
  if (document.hidden || reduced.matches || (!crackLevel && !charge)) {
    toggle.classList.remove('glitch');
    slices.hidden = true;
    return;
  }
  const dark = root.classList.contains('dark') || ['crt', 'bit', 'neo', 'void'].includes(root.dataset.world);
  const lit = charge === 3 && !root.dataset.world;
  const [cyan, pink] = lit ? ['#29e9ff', '#ff549e'] : sparkColors[root.dataset.world] || [dark ? '#44f0ff' : '#008eb0', dark ? '#ff4a9e' : '#cc1868'];
  const near = clues.near;
  const prox = clues.proximity || 0;

  /* 4 档循序渐进的放电节奏：0 档极克制静电，1 档清晰细弧，2 档双色分叉，3 档满载高频等离子电弧 */
  const period = [26 - floor(prox * 12), 18, 13, 10][charge];
  const burstWin = [1 + floor(prox * 4), 5, 7, 8][charge];
  const phase = f % max(6, period);
  const live = phase < burstWin || (charge > 0 && f < 6);

  toggle.classList.toggle('glitch', (charge > 0 || near >= 2) && live && f % 4 !== 3);
  glitchSlices(f, live);

  /* 3 档裂隙中心叠加极柔和脉冲辉光 */
  if (charge === 3) {
    const pulseR = live ? 13 : 9.5;
    const rad = g.createRadialGradient(2, -1, 0, 2, -1, pulseR);
    rad.addColorStop(0, dark ? 'rgba(68,240,255,.22)' : 'rgba(0,142,176,.14)');
    rad.addColorStop(0.55, dark ? 'rgba(255,74,158,.11)' : 'rgba(204,24,104,.07)');
    rad.addColorStop(1, 'transparent');
    g.fillStyle = rad;
    g.fillRect(-pulseR + 2, -pulseR - 1, pulseR * 2, pulseR * 2);
  }

  /* 第 0 档（刚震碎，未点击）：仅在断口处偶发极克制的内部静电微弧，随鼠标靠近更活跃 */
  if (charge === 0) {
    if (live || near >= 2) {
      const seed = f * 43 + 7;
      const sx = 1.5 + (rnd(seed) - 0.5) * 4;
      const sy = -3.5 + (rnd(seed + 1) - 0.5) * 3;
      const ang = -PI * 0.35 + (rnd(seed + 2) - 0.5) * 1.9;
      const len = 5.2 + prox * 5.2 + rnd(seed + 3) * 2.5;
      const arc = buildArc(sx, sy, sx + cos(ang) * len, sy + sin(ang) * len, 1.5 + prox * 0.9, 2, seed + 5);
      strokeArc(arc, near === 3 && f % 3 === 0 ? pink : cyan, 0.58 + prox * 0.2, 0.42 + prox * 0.44, dark, near >= 2);
      if (near >= 2 && live) {
        const [ex, ey] = arc[arc.length - 1];
        g.fillStyle = dark ? '#e8ffff' : cyan;
        g.globalAlpha = 0.65;
        g.beginPath();
        g.arc(ex, ey, 0.8, 0, tau);
        g.fill();
        g.globalAlpha = 1;
      }
    }
    flashTimer = setTimeout(() => sparkFrame(f + 1), live ? Math.round(115 - prox * 45) : Math.round(210 - prox * 85));
    return;
  }

  /* 第 1 / 2 / 3 档：明确拉开的循序渐进电弧体系 */
  const arcCount = live ? [0, 2, 3, 5][charge] : [0, 1, 2, 3][charge];
  const baseAlpha = live ? [0, 0.78, 0.92, 1][charge] : [0, 0.42, 0.58, 0.76][charge];
  const baseWidth = lit ? 1.32 : [0, 0.76, 0.96, 1.18][charge];

  for (let j = 0; j < arcCount; j++) {
    const seed = f * 59 + j * 137;
    const isBridge = j === 0 || (charge >= 2 && j === 1 && f % 2 === 0);
    const color =
      charge === 1
        ? j === 1 && f % 3 === 0
          ? pink
          : cyan
        : charge === 2
          ? j % 2
            ? pink
            : cyan
          : (j + f) % 2
            ? pink
            : cyan;

    let pts;
    if (isBridge) {
      /* 贴合图标断口与轮廓边缘的“跨缝电弧”（自然包裹图标，而非僵硬天线） */
      const a1 = rnd(seed) * tau;
      const a2 = a1 + (0.65 + rnd(seed + 1) * 1.15) * (j % 2 ? -1 : 1);
      const r1 = 5.5 + rnd(seed + 2) * (3 + charge * 1.4);
      const r2 = 6.5 + rnd(seed + 3) * (3.5 + charge * 2.1);
      pts = buildArc(
        cos(a1) * r1,
        sin(a1) * r1,
        cos(a2) * r2,
        sin(a2) * r2,
        1.8 + charge * 0.95,
        charge >= 2 ? 3 : 2,
        seed + 9,
      );
    } else {
      /* 向外放射的纤细高压分形弧（随机自然角度 + 末端渐细毛细分叉） */
      const baseAng = (tau * j) / max(1, arcCount) + (rnd(seed + 4) - 0.5) * 1.25;
      const rStart = 4.5 + rnd(seed + 5) * 4;
      const reach = [0, 10.5, 16.5, 23.5][charge] * (live ? 1 : 0.76) * (0.78 + rnd(seed + 6) * 0.34);
      const sx = cos(baseAng) * rStart;
      const sy = sin(baseAng) * rStart;
      const ex = cos(baseAng + (rnd(seed + 7) - 0.5) * 0.35) * (rStart + reach);
      const ey = sin(baseAng + (rnd(seed + 7) - 0.5) * 0.35) * (rStart + reach);
      pts = buildArc(sx, sy, ex, ey, 2.1 + charge * 1.05, 3, seed + 13);
    }

    strokeArc(pts, color, baseWidth * (isBridge ? 0.92 : 1), baseAlpha, dark || lit, charge >= 2 || live);

    /* 2 档和 3 档：在主弧中段自然长出细小毛细分叉 */
    if (charge >= 2 && pts.length > 4 && (live || charge === 3)) {
      const mid = pts[floor(pts.length * (0.38 + rnd(seed + 19) * 0.25))];
      const bAng = Math.atan2(pts[pts.length - 1][1] - pts[0][1], pts[pts.length - 1][0] - pts[0][0]) + (rnd(seed + 21) > 0.5 ? 0.62 : -0.62);
      const bLen = (4.5 + charge * 2.4) * (0.7 + rnd(seed + 23) * 0.5);
      const branch = buildArc(mid[0], mid[1], mid[0] + cos(bAng) * bLen, mid[1] + sin(bAng) * bLen, 1.4, 2, seed + 29);
      strokeArc(branch, color, baseWidth * 0.56, baseAlpha * (lit ? 0.9 : 0.76), dark || lit, charge === 3);
    }
  }

  /* 细小飞溅等离子微火花（1→2→3 档逐级增多，克制灵动） */
  const moteCount = live ? [0, 2, 4, 7][charge] : [0, 0, 2, 3][charge];
  for (let m = 0; m < moteCount; m++) {
    const ms = f * 83 + m * 61;
    const ang = rnd(ms) * tau;
    const dist = 7 + rnd(ms + 1) * (6 + charge * 5.2);
    const r = 0.55 + rnd(ms + 2) * (0.35 + charge * 0.2);
    g.fillStyle = m % 3 === 0 ? (dark || lit ? '#edffff' : cyan) : m % 2 ? pink : cyan;
    g.globalAlpha = 0.55 + rnd(ms + 3) * 0.4;
    g.beginPath();
    g.arc(cos(ang) * dist, sin(ang) * dist, r, 0, tau);
    g.fill();
  }
  g.globalAlpha = 1;

  flashTimer = setTimeout(() => sparkFrame(f + 1), live ? [0, 92, 68, 48][charge] : [0, 150, 108, 76][charge]);
}

/* 细小玻璃碎屑蹦出（纯 transform + opacity，克制真实） */
function spawnShards(count = 4, power = 1) {
  if (reduced.matches) return;
  const b = toggle.getBoundingClientRect();
  if (!b.width) return;
  const ox = b.left + b.width * 0.6;
  const oy = b.top + b.height * 0.56;
  for (let i = 0; i < count; i++) {
    const shard = document.createElement('span');
    shard.className = 'rift-shard';
    shard.setAttribute('aria-hidden', 'true');
    const sz = 2.2 + Math.random() * 2.4;
    shard.style.width = sz + 'px';
    shard.style.height = sz * (0.65 + Math.random() * 0.6) + 'px';
    shard.style.left = ox + 'px';
    shard.style.top = oy + 'px';
    if (charge === 3 && !root.dataset.world) {
      shard.style.background = i % 2 ? '#ff82b5' : '#79f6ff';
    }
    document.body.append(shard);
    const ang = -PI * 0.85 + Math.random() * PI * 1.35;
    const dist = (11 + Math.random() * 17) * power;
    const dx = cos(ang) * dist;
    const dy = sin(ang) * dist;
    const rot = (Math.random() - 0.5) * 240;
    const anim = shard.animate(
      [
        { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', opacity: 0.95 },
        { transform: `translate3d(${(dx * 0.65).toFixed(1)}px,${(dy * 0.65).toFixed(1)}px,0) rotate(${(rot * 0.55).toFixed(0)}deg) scale(.92)`, opacity: 0.85, offset: 0.45 },
        { transform: `translate3d(${dx.toFixed(1)}px,${(dy + 13).toFixed(1)}px,0) rotate(${rot.toFixed(0)}deg) scale(.35)`, opacity: 0 },
      ],
      { duration: 320 + Math.random() * 140, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
    anim.onfinish = () => shard.remove();
  }
}

function setCrack(level, options) {
  clearTimeout(healTimer);
  delete toggle.dataset.healing;
  crackLevel = max(0, min(4, level));
  if (crackLevel === 0) stopCue();
  if (crackLevel > 0) toggle.dataset.crack = String(crackLevel);
  else delete toggle.dataset.crack;
  syncShatterIcon();
  toggle.dispatchEvent(new Event('rift:sync'));
  document.dispatchEvent(new CustomEvent('hogrush:rift-state', { detail: { crack: crackLevel, charge, current } }));
  if (!mode) {
    collapse?.setStage(collapseStage(crackLevel, charge), options);
  }
}

function setCharge(level) {
  const prevCharge = charge;
  charge = level;
  if (level === 3 || prevCharge === 3) scheduleBuffers();
  if (level > 0) stopCue();
  toggle.dataset.charge = String(level);
  toggle.classList.toggle('charged', level > 0);
  syncShatterIcon();
  toggle.dispatchEvent(new Event('rift:sync'));
  document.dispatchEvent(new CustomEvent('hogrush:rift-state', { detail: { crack: crackLevel, charge, current } }));
  if (!mode) {
    collapse?.setStage(collapseStage(crackLevel, level));
  }
  syncTimelineHintFX(prevCharge < 3 && level === 3);
  sparkFrame();
}

/* 穿越时让六块碎片先合拢、裂纹淡出，再切回完整图标。 */
function healCrack() {
  clearTimeout(healTimer);
  if (!crackLevel || reduced.matches) {
    setCrack(0);
    return;
  }
  // 在顶峰状态仍有效时移回按钮。旧浏览器重新挂载 SVG 后需先计算碎片起始姿态。
  dockSignal?.();
  void getComputedStyle(shatterSvg.querySelector('.rift-shard-piece')).transform;
  toggle.dataset.healing = '';
  crackLevel = 0;
  toggle.dispatchEvent(new Event('rift:sync'));
  document.dispatchEvent(new CustomEvent('hogrush:rift-state', { detail: { crack: 0, charge, current } }));
  healTimer = setTimeout(() => {
    delete toggle.dataset.crack;
    delete toggle.dataset.healing;
    toggle.dispatchEvent(new Event('rift:sync'));
  }, 720);
}

/* 鼠标贴近达到最大距离时的极轻信号“滋咔”声（无权限时静默） */
function peakZapSound() {
  try {
    ctx ??= new AudioContext();
    ctx.resume().catch(() => {});
    const rate = ctx.sampleRate;
    const len = Math.ceil(rate * 0.068);
    const buf = ctx.createBuffer(1, len, rate);
    const out = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / rate;
      const env = (1 - Math.exp(-t * 1800)) * Math.exp(-t * 68);
      out[i] = 0.036 * env * ((Math.random() * 2 - 1) * 0.65 + sin(tau * t * (1900 - t * 9000)) * 0.35);
    }
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 0.9;
    const node = ctx.createBufferSource();
    node.buffer = buf;
    node.connect(bp).connect(ctx.destination);
    node.onended = () => bp.disconnect();
    node.start();
  } catch {}
}

function getIconSvg(modeName) {
  const cls = modeName === 'system' ? 'monitor' : modeName === 'dark' ? 'moon' : 'sun';
  return toggle.querySelector(':scope > .icon-' + cls);
}

/* 临时切换碎裂本体的“人格”图形（仅视觉瞬态，不改变页面真实主题） */
function setShatterVisualMode(modeName) {
  setShatterBody(modeName);
}

function clearPeakSplit() {
  for (const id of peakTimers) clearTimeout(id);
  peakTimers = [];
  peakActive = false;
  toggle.classList.remove('is-peak-split', 'is-burst-split');
  /* 归位回当前真实图标，确保绝不残留错乱人格 */
  shatterMode = '';
  syncShatterIcon();
  slices.dataset.icon = '';
  if (charge < 2) slices.hidden = true;
}

/* 特效 A：文案消失 1s 后自动触发 — 加长版（1340ms）「故障闪烁 + 物理分裂」（4 块碎片弹开悬停微震 + 多段切片撕裂 + 3 轮瞬弧后吸回） */
function triggerBurstSplit() {
  if (reduced.matches || mode || current || !crackLevel || charge > 0 || document.hidden) return;
  clearPeakSplit();
  peakActive = true;
  toggle.classList.add('is-burst-split');
  peakZapSound();

  const icon = toggle.dataset.mode || 'system';
  const svg = getIconSvg(icon);
  slices.replaceChildren(
    ...[0, 1, 2].map(() => (svg ? svg.cloneNode(true) : document.createElementNS(crackSvgNS, 'svg'))),
  );
  slices.dataset.icon = icon;
  slices.hidden = false;

  const frames = [
    [
      { clip: 'inset(6% 0 64% 0)', dx: -4.8 },
      { clip: 'inset(36% 0 32% 0)', dx: 5.6 },
      { clip: 'inset(68% 0 5% 0)', dx: -3.4 },
    ],
    [
      { clip: 'inset(10% 0 60% 0)', dx: 3.8 },
      { clip: 'inset(40% 0 28% 0)', dx: -4.6 },
      { clip: 'inset(72% 0 4% 0)', dx: 2.9 },
    ],
    [
      { clip: 'inset(7% 0 63% 0)', dx: -3.1 },
      { clip: 'inset(37% 0 31% 0)', dx: 4.0 },
      { clip: 'inset(69% 0 5% 0)', dx: -2.4 },
    ],
    [
      { clip: 'inset(12% 0 58% 0)', dx: 2.6 },
      { clip: 'inset(42% 0 27% 0)', dx: -3.2 },
      { clip: 'inset(71% 0 5% 0)', dx: 2.0 },
    ],
    [
      { clip: 'inset(8% 0 66% 0)', dx: -1.6 },
      { clip: 'inset(38% 0 34% 0)', dx: 1.9 },
      { clip: 'inset(70% 0 6% 0)', dx: -1.1 },
    ],
  ];
  const applySliceFrame = (idx) => {
    const f = frames[idx];
    for (let j = 0; j < 3 && j < slices.children.length; j++) {
      slices.children[j].style.clipPath = f[j].clip;
      slices.children[j].style.transform = 'translateX(' + f[j].dx + 'px)';
    }
  };
  const drawBurstArcs = (seedOffset = 0) => {
    const dark = root.classList.contains('dark');
    const cyan = dark ? '#44f0ff' : '#008eb0';
    const pink = dark ? '#ff4a9e' : '#cc1868';
    const base = performance.now() * 0.01 + seedOffset;
    g.clearRect(-34, -34, 68, 68);
    const a1 = buildArc(-3, -6, 13, -11, 2.4, 3, base);
    const a2 = buildArc(4, 2, -12, 8, 2.1, 3, base + 31);
    strokeArc(a1, cyan, 0.92, 0.92, dark, true);
    strokeArc(a2, pink, 0.82, 0.85, dark, true);
  };

  applySliceFrame(0);
  drawBurstArcs(0);

  peakTimers.push(
    setTimeout(() => applySliceFrame(1), 160),
    setTimeout(() => {
      applySliceFrame(2);
      drawBurstArcs(47);
    }, 420),
    setTimeout(() => applySliceFrame(3), 720),
    setTimeout(() => {
      applySliceFrame(4);
      drawBurstArcs(93);
    }, 980),
    setTimeout(() => {
      slices.hidden = true;
      g.clearRect(-34, -34, 68, 68);
    }, 1160),
    setTimeout(() => {
      clearPeakSplit();
      sparkFrame();
    }, 1340),
  );
}

/* 特效 B：鼠标贴近最紧密距离（< 56px）时触发 — 「系统 / 浅色 / 深色三重人格分裂」瞬态闪切 */
function triggerPersonalityGlitch() {
  if (reduced.matches || mode || current || !crackLevel || charge > 0 || document.hidden) return;
  clearPeakSplit();
  peakActive = true;
  toggle.classList.add('is-peak-split');
  peakZapSound();

  const baseMode = toggle.dataset.mode || 'system';
  const [altA, altB] = ['system', 'light', 'dark'].filter((m) => m !== baseMode);

  slices.replaceChildren(
    ...[altA, altB, baseMode].map((m) => {
      const src = getIconSvg(m);
      return src ? src.cloneNode(true) : document.createElementNS(crackSvgNS, 'svg');
    }),
  );
  slices.dataset.icon = 'mixed';
  slices.hidden = false;

  const frames = [
    [
      { clip: 'inset(4% 0 62% 0)', dx: -4.4 },
      { clip: 'inset(34% 0 30% 0)', dx: 5.2 },
      { clip: 'inset(66% 0 4% 0)', dx: -3.2 },
    ],
    [
      { clip: 'inset(8% 0 58% 0)', dx: 3.4 },
      { clip: 'inset(38% 0 26% 0)', dx: -4.1 },
      { clip: 'inset(70% 0 3% 0)', dx: 2.6 },
    ],
    [
      { clip: 'inset(10% 0 64% 0)', dx: -1.9 },
      { clip: 'inset(40% 0 32% 0)', dx: 2.2 },
      { clip: 'inset(68% 0 6% 0)', dx: -1.2 },
    ],
  ];
  const applySliceFrame = (idx) => {
    const f = frames[idx];
    for (let j = 0; j < 3 && j < slices.children.length; j++) {
      slices.children[j].style.clipPath = f[j].clip;
      slices.children[j].style.transform = 'translateX(' + f[j].dx + 'px)';
    }
  };
  applySliceFrame(0);

  const dark = root.classList.contains('dark');
  const cyan = dark ? '#44f0ff' : '#008eb0';
  const pink = dark ? '#ff4a9e' : '#cc1868';
  g.clearRect(-34, -34, 68, 68);
  const a1 = buildArc(-3, -6, 13, -11, 2.4, 3, performance.now() * 0.01);
  const a2 = buildArc(4, 2, -12, 8, 2.1, 3, performance.now() * 0.01 + 31);
  strokeArc(a1, cyan, 0.92, 0.92, dark, true);
  strokeArc(a2, pink, 0.82, 0.85, dark, true);

  peakTimers.push(
    setTimeout(() => {
      setShatterVisualMode(altA);
      applySliceFrame(1);
    }, 75),
    setTimeout(() => {
      setShatterVisualMode(altB);
      applySliceFrame(2);
    }, 155),
    setTimeout(() => {
      setShatterVisualMode(baseMode);
      slices.hidden = true;
    }, 235),
    setTimeout(() => {
      clearPeakSplit();
      sparkFrame();
    }, 360),
  );
}

toggle.addEventListener('rift:near-peak', triggerPersonalityGlitch);

function discharge(heal = false) {
  cancelPendingJump();
  cancelAftershock();
  clearTimeout(joltTimer);
  clearTimeout(postCueSplitTimer);
  postCueSplitTimer = null;
  clearPeakSplit();
  toggle.classList.remove('is-aftershock', 'is-jolt');
  if (!mode) collapse?.setStage(0);
  if (!charge && !crackLevel) return;
  source?.stop();
  source = null;
  if (heal) {
    healCrack();
    setCharge(0);
  } else {
    setCrack(0);
    setCharge(0);
  }
}

function cancelAftershock() {
  clearTimeout(tremorTimer);
  clearTimeout(aftershockTimer);
  clearTimeout(aftershockEndTimer);
  toggle.classList.remove('is-aftershock');
}

// Keep both visual beats on the same timeline as the gallop audio.
function triggerAftershock({ detail }) {
  if (mode || current || document.hidden) return;
  prepareRift();
  cancelAftershock();
  function arm() {
    if (crackLevel !== 0) return;
    setCrack(1);
    sparkFrame();
    announce('主题切换按钮出现裂痕');
  }
  // 减少动态时冲锋同步完成，不等待余波，也不补播撞击回退音。
  if (reduced.matches) return arm();
  const impactAt=detail?.impactAt ?? performance.now();
  const echo=detail?.echo ?? {tremor:450,crack:650};
  const delay=ms=>Math.max(0,impactAt+ms-performance.now());
  tremorTimer=setTimeout(()=>{
    if (mode || current || document.hidden || reduced.matches) return;
    toggle.classList.remove('is-jolt');
    toggle.classList.add('is-aftershock');
  },delay(echo.tremor));
  aftershockTimer=setTimeout(()=>{
    if (mode || current || document.hidden) return;
    arm();
    // Older callers have no scheduled glass sound.
    if (!detail?.echo) crackSound(1);
    spawnShards(4,.9);
  },delay(echo.crack));
  aftershockEndTimer=setTimeout(cancelAftershock,delay(echo.crack+340));
}

/* Pause the fracture while Infinity owns the page. The peak signal lives
   outside the header, so hiding the snapped navigation alone would leave
   sparks, cracks and recurring pulses over the finale. */
document.addEventListener('hogrush:infinity-start', () => {
  if (current || mode) return;
  cancelAftershock();
  const infinity = document.querySelector('[data-infinity]');
  if (!infinity || !crackLevel) return;
  suspendForInfinity(infinity, { crackLevel, charge }, saved => {
    if (current || mode || crackLevel) return;
    setCharge(saved.charge);
    setCrack(saved.crackLevel, { resume: true });
  });
  discharge();
  clues.reset();
});

document.addEventListener('hogrush:cancel-aftershock',cancelAftershock);
document.addEventListener('hogrush:wall-impact', triggerAftershock);
document.addEventListener('hogrush:aftershock-ready', playCueSequence);

// A fast fourth tap can beat the load on a slow connection. Keep the origin
// interactive until the styles and logos are ready. Escape invalidates the tap.
let pendingJump;
function cancelPendingJump() {
  if (!pendingJump) return;
  pendingJump = null;
  toggle.removeAttribute('aria-busy');
}
function requestJump() {
  if (pendingJump) return;
  const pool = shuffleWorlds(current);
  function start() {
    const b = toggle.getBoundingClientRect();
    jump({ x: b.left + b.width / 2, y: b.top + b.height / 2 }, pool);
  }
  if (assets.ready && drawRuins) return start();
  const ticket = pendingJump = {};
  toggle.setAttribute('aria-busy', 'true');
  announce('正在准备平行宇宙');
  warmWorlds().then(ready => {
    if (pendingJump !== ticket) return;
    cancelPendingJump();
    if (mode || charge !== 3 || document.hidden) return;
    if (ready) start();
    else {
      discharge();
      announce('平行宇宙资源暂时不可用，请重新冲锋');
    }
  });
}

/* 仅在穿越中或充能已满时拦截点击，前三次仍由共享主题脚本切换模式。 */
toggle.addEventListener(
  'click',
  (e) => {
    if (!mode && charge < 3) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!mode) requestJump();
  },
  true,
);

toggle.addEventListener('click', chargeRift);
function chargeRift() {
  if (!isArmed() || mode === 'return') return;
  // 取消悬停闪切的延时帧，避免它把刚选中的图标切回旧模式。
  if (peakActive) clearPeakSplit();
  warmTrack();
  const { nextCharge, nextCrack } = nextChargeState(charge);
  setCrack(nextCrack);
  setCharge(nextCharge);
  if (nextCharge === 3) announce('时间线正在崩塌，再次点击可触发平行宇宙跳跃');
  if (!reduced.matches) {
    clearTimeout(joltTimer);
    toggle.classList.remove('is-jolt');
    void toggle.offsetWidth;
    toggle.classList.add('is-jolt');
    joltTimer = setTimeout(() => toggle.classList.remove('is-jolt'), 210);
  }
  spawnShards(nextCrack >= 4 ? 5 : 3, 0.78 + nextCharge * 0.14);
  // The engine normally owns this sound. If its module has not arrived,
  // give the shared samples first refusal, then keep Rift's native fallback.
  if (!collapse && !reduced.matches) {
    const split = new CustomEvent('hogrush:glass-split', { cancelable: true, detail: { level: nextCrack } });
    if (document.dispatchEvent(split)) crackSound(nextCrack);
  }
  clues.leak(charge);
}

document.addEventListener('visibilitychange', () => {
  if (charge === 3) scheduleBuffers();
  if (document.hidden) {
    cancelPendingJump();
    stopCue();
    clearTimeout(postCueSplitTimer);
    postCueSplitTimer = null;
    clearPeakSplit();
  }
  syncBgLoop();
  syncTimelineHintFX(false);
  sparkFrame();
});
window.addEventListener('pagehide', () => {
  cancelPendingJump();
  cancelTransit();
});
reduced.addEventListener('change', () => {
  cancelPendingJump();
  if (reduced.matches) cancelTransit();
  else if (crackLevel && !mode) {
    // An already loaded engine cleared the glass when motion was disabled.
    // Restore the current resting stage without replaying its impact or sound.
    if (collapse) collapse.setStage(collapseStage(crackLevel, charge), { resume: true });
    else prepareRift();
  }
  syncBgLoop();
  syncTimelineHintFX(false);
  sparkFrame();
});
setCrack(0);
setCharge(0);

function releaseBolt(t, origin) {
  const p = smooth(t / 0.32),
    x = origin.x + (W * 0.5 - origin.x) * p,
    y = origin.y + (H * 0.48 - origin.y) * p;
  c.save();
  c.globalAlpha = 0.62 * sin(PI * p);
  const tail = cl(p - 0.085);
  line(c, origin.x + (W * 0.5 - origin.x) * tail, origin.y + (H * 0.48 - origin.y) * tail, x, y, '#53d5df', 1);
  glow(c, x, y, 9, '#70edf6');
  c.restore();
}

window.addEventListener('resize', () => {
  if (innerWidth === W && abs(innerHeight - H) < 2) return;
  cancelPendingJump();
  // Landing has already handed focus and scrolling back to the destination.
  // A toolbar resize or rotation during the last notice must not undo that visit.
  if (mode && !(mode === 'jump' && landed)) stop();
  size();
  background(0);
});
size();

// 鼠标点击已获键盘焦点的按钮时避免残留 focus ring。
toggle.addEventListener('pointerdown', () => toggle.classList.add('pointer-focus'));
function keyboardFocus() {
  toggle.classList.remove('pointer-focus');
}
toggle.addEventListener('blur', keyboardFocus);
document.addEventListener('keydown', keyboardFocus, true);


/* Bit 王国专属 8-bit 皇家紫金睡帽图像生成器（基于原睡帽 SVG 精准换色后参与 28x28 像素化） */
let __bitCapImg = null;
function getBitNightCap() {
  if (__bitCapImg) return __bitCapImg;
  const face = document.querySelector('.hog-face');
  const hatG = face?.querySelector('[data-part="hat"]');
  if (!hatG) return null;
  const bitStyle = '<style>' +
    '[data-part="hat"]>path:nth-of-type(1){fill:#19133a;opacity:.45}' +
    '[data-part="hat"]>path:nth-of-type(2){fill:#633cc2;stroke:#19133a;stroke-width:4}' +
    '[data-part="hat"]>path:nth-of-type(3){fill:#372075;opacity:.9}' +
    '[data-part="hat"]>path:nth-of-type(4){fill:#a87dff;opacity:.85}' +
    '[data-part="hat"]>path:nth-of-type(5){fill:#372075}' +
    '[data-part="hat"]>path:nth-of-type(6){fill:#ffde53}' +
    '[data-part="hat"]>path:nth-of-type(7){fill:#fff3a6}' +
    '[data-part="hat"]>path:nth-of-type(8){fill:#ffde53;stroke:#19133a;stroke-width:4}' +
    '[data-part="hat"]>path:nth-of-type(9){stroke:#fff9d2;opacity:.95}' +
    '[data-part="hat"]>path:nth-of-type(10){stroke:#c98518;opacity:.9}' +
    '.night-tassel>path:nth-of-type(1){stroke:#19133a}' +
    '.night-tassel>path:nth-of-type(2){fill:#ffde53;stroke:#19133a;stroke-width:3.6}' +
    '.night-tassel>path:nth-of-type(3){stroke:#ffffff}' +
    '</style>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="266" height="266" viewBox="0 0 266 266">' +
    bitStyle + hatG.outerHTML + '</svg>';
  __bitCapImg = new Image();
  __bitCapImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return __bitCapImg;
}
