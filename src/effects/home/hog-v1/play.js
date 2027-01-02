import { mountHogEar } from './ear.js?v=20261215';
import { mountNap } from './nap.js?v=20261220b';
import { hogArt, gallop } from './gallop.js?v=20270101-rig';
import { foley, cue, score, cancelScore, endPull, stretchBand } from './sounds.js';
import { charge, loadCharge } from './gait.js?v=20270101-rig';
const $ = (s) => document.querySelector(s),
  btn = $('#hero-hog-btn'),
  img = btn.querySelector('img'),
  note = $('#hero-hog-note'),
  h = $('.hero-title'),
  lead = h.firstElementChild,
  accent = h.lastElementChild,
  inf = $('[data-infinity]'),
  root = document.documentElement,
  reduce = matchMedia('(prefers-reduced-motion:reduce)');
btn.setAttribute('aria-keyshortcuts', 'ArrowLeft');
// A pointer press on an already focused button can retain :focus-visible.
btn.addEventListener('pointerdown', () => btn.toggleAttribute('data-pointer-focus', true));
for (const event of ['blur', 'keydown'])
  btn.addEventListener(event, () => btn.removeAttribute('data-pointer-focus'));
const stage = document.createElement('div');
stage.id = 'hog-stage';
stage.setAttribute('aria-hidden', 'true');
document.body.append(stage);
const blocked = () =>
  root.matches('[data-world],[data-jumping],[data-zero]') ||
  inf.dataset.stage != '0' ||
  inf.dataset.mode != 'idle';
const original = [lead.textContent, accent.textContent],
  texts = [
    '没什么用的事',
    '自己喜欢的事',
    '明天再说的事',
    '会被记住的事',
    '连自己都没想到的事',
  ],
  lazy = '什么都不做，也挺有意思。';
let choice = 0,
  timer,
  clean,
  drag,
  skip = 0,
  run = false,
  asleep = false,
  idx = 0,
  idle = Date.now(),
  lastPhase = 0,
  mem = [],
  night = /[?&]night=1(?:&|$)/.test(location.search) || new Date().getHours() >= 23 || new Date().getHours() < 6;
let returning = false;
try {
  returning = !!localStorage.hogPlaySeen;
  localStorage.hogPlaySeen = 'yes';
} catch {}
btn.insertAdjacentHTML(
  'beforeend',
  `<svg class="hog-face" aria-hidden="true" viewBox="0 0 266 266">
<g data-part="closed"><path fill="#cc956a" d="M165 101Q183 96 198 104L193 117L169 113Z"/><path d="M171 105q11 10 22-1" stroke="#412c20" stroke-width="4" fill="none" stroke-linecap="round"/></g>
<g data-part="zzz" fill="var(--hero-ink)" font-family="Georgia" font-weight="bold" font-size="36"><text x="176" y="60">z</text><text x="200" y="38">z</text><text x="228" y="9">Z</text></g>
<g data-part="mouth"><ellipse cx="185" cy="169" rx="13" ry="10" fill="#5c3127"/><path d="M175 174q8-9 20-1Q185 184 175 174" fill="#ec997c"/></g>
<defs>
 <linearGradient id="night-wool" x1=".15" y1=".1" x2=".72" y2=".95">
  <stop stop-color="#71879c"/><stop offset=".38" stop-color="#506880"/><stop offset=".8" stop-color="#3a5069"/><stop offset="1" stop-color="#293d53"/>
 </linearGradient>
 <linearGradient id="night-lining" x1="0" y1=".25" x2=".22" y2="1">
  <stop stop-color="#d4b997"/><stop offset=".35" stop-color="#fff1d5"/><stop offset=".77" stop-color="#f6e4c6"/><stop offset="1" stop-color="#cba782"/>
 </linearGradient>
 <radialGradient id="night-puff" cx=".36" cy=".28" r=".73">
  <stop stop-color="#fff7e1"/><stop offset=".68" stop-color="#f4dfbd"/><stop offset="1" stop-color="#cba27b"/>
 </radialGradient>
</defs>
<g data-part="hat" stroke-linecap="round" stroke-linejoin="round">
 <path fill="#743f28" opacity=".29" d="M56 99Q100 48 184 69L193 83Q130 65 64 108Z"/>
 <path fill="url(#night-wool)" stroke="#374455" stroke-width="1.6" d="M58 90C57 73 63 60 72 50Q48 53 30 82C25 84 20 80 21 75C31 37 61 6 99 7C135 7 164 26 180 60L98 86Z"/>
 <path fill="#253c55" opacity=".7" d="M27 81Q44 46 82 35Q65 51 62 70L57 71L65 52Q46 59 30 82Z"/>
 <path fill="#94a6b3" opacity=".58" d="M32 55Q61 0 117 13Q76 11 52 40L60 28Q44 39 32 55Z"/>
 <path fill="#273f59" d="M60 80Q74 59 119 43Q85 60 83 75ZM131 55Q146 46 148 33Q156 49 166 55Z"/>
 <path fill="#efdbb5" d="M111 19A12 12 0 1 0 127 34A13 13 0 0 1 111 19Z"/>
 <path fill="#ffe6b5" d="M89 26l1.5 4 4 1-4 1.5-1.5 4-1-4-4-1.5 4-1ZM136 27l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z"/>
 <path fill="url(#night-lining)" stroke="#8b6b50" stroke-width="1.6" d="M48 90C71 64 122 39 177 56Q184 58 185 66L187 74Q188 81 181 80C135 69 95 80 63 108Q58 112 54 106L47 97Q44 94 48 90Z"/>
 <path fill="none" stroke="#fffae9" stroke-width="3" opacity=".77" d="M52 92Q105 44 174 60"/>
 <path fill="none" stroke="#aa835c" stroke-width="2.1" stroke-dasharray="1 6" opacity=".6" d="M60 101Q116 55 181 73"/>
 <g class="night-tassel">
  <path fill="none" stroke="#485e74" stroke-width="6" d="M26 76Q22 83 24 92"/>
  <path fill="url(#night-puff)" stroke="#ab8661" stroke-width="1.4" d="M10 93Q9 87 15 86Q18 80 24 83Q30 80 33 86Q40 88 38 95Q42 101 36 105Q35 111 28 110Q23 115 18 110Q11 111 10 105Q4 100 10 93Z"/>
  <path d="M14 96Q15 90 21 89" stroke="#fff9e6" stroke-width="3" fill="none"/>
 </g>
</g>
</svg>`,
);
const face = $('.hog-face'),
  part = (n) => face.querySelector('[data-part="' + n + '"]'),
  show = (n, on = true) => part(n).toggleAttribute('data-on', on);
const anim = (el, frames, ms, opts = {}) =>
  reduce.matches ? null : el.animate(frames, { duration: ms, easing: 'ease-in-out', ...opts });
const cap = new Image();
cap.src =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="798" height="798" viewBox="0 0 266 266">' +
      face.querySelector('defs').outerHTML +
      part('hat').outerHTML +
      '</svg>',
  );
let eraseNote;
function say(t, ms = 2600) {
  clearTimeout(timer);
  clearTimeout(eraseNote);
  if (!t) {
    note.classList.remove('is-show');
    eraseNote = setTimeout(() => (note.textContent = ''), reduce.matches ? 0 : 190);
    return;
  }
  if (!drag) note.style.transform = '';
  if (note.textContent !== t) {
    note.textContent = t;
    note.classList.add('is-show');
    anim(
      note,
      [
        { opacity: 0, translate: '0 4px' },
        { opacity: 1, translate: '0 0' },
      ],
      300,
      { easing: 'cubic-bezier(.2,.65,.3,1)' },
    );
  } else note.classList.add('is-show');
  timer = setTimeout(() => say(''), ms);
}
window.__hogNightCap = cap;
function syncNightAttr() {
  root.toggleAttribute('data-hog-night', !!night);
  show('hat', !!night);
}
const nap = mountNap(btn, hogArt, reduce, () => (night && cap.naturalWidth ? cap : null));
function clearFace() {
  if (nap.active && choice === lines.length - 1) {
    choice = 0;
    restoreTitle();
  }
  nap.stop();
  ear.stop();
  clearTimeout(clean);
  asleep = false;
  btn.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  face.querySelectorAll('[data-part]').forEach((e) => e.removeAttribute('data-on'));
  syncNightAttr();
}
function feel(type) {
  if (blocked() || run || drag) return;
  clearFace();
  say('');
  const move = (arr, d, options) =>
    anim(
      btn,
      arr.map((transform) => ({ transform })),
      d,
      options,
    );
  if (type == 'sleep') {
    asleep = true;
    show('closed');
    show('zzz');
    for (const el of [img, face])
      anim(
        el,
        [
          { transform: 'none' },
          { transform: 'translateY(5px) rotate(6deg) scale(1.03,.94)' },
          { transform: 'none' },
        ],
        2350,
        { iterations: 2 },
      );
    anim(
      part('zzz'),
      [
        { opacity: 0, transform: 'translate(-6px,12px)' },
        { opacity: 1, offset: 0.45 },
        { opacity: 0, transform: 'translate(12px,-18px)' },
      ],
      2200,
      { iterations: 2 },
    );
    return;
  }
  if (type == 'yawn') {
    show('closed');
    show('mouth');
    anim(
      part('mouth'),
      [{ transform: 'scaleY(.1)' }, { transform: 'scaleY(1.5)' }, { transform: 'scaleY(.1)' }],
      2000,
    );
    move(['none', 'rotate(-12deg) scale(1.05)', 'none'], 2000);
    say('哈啊……');
  }
  if (type == 'wake') {
    move(['scale(1.1,.8)', 'translateY(-16px) rotate(-9deg)', 'scale(1.06,.94)', 'none'], 570);
    say('醒了醒了！你回来啦。');
  }
  if (type == 'nod') move(['none', 'rotate(9deg) translateY(5px)', 'rotate(-4deg)', 'none'], 400);
  clean = setTimeout(clearFace, type == 'nod' ? 420 : 2050);
}
syncNightAttr();
btn.addEventListener(
  'click',
  (e) => {
    if (root.dataset.world) {
      e.stopImmediatePropagation();
      return;
    }
    e.stopImmediatePropagation();
    if (performance.now() < skip || blocked() || run) return;
    if (nap.active) {
      leaveNap(true);
      return;
    }
    if (asleep && !mem.length) {
      cue('wake');
      feel('wake');
      return;
    }
    cue('nod');
    feel('nod');
    if (guide.tap()) return;
    if (mem.length) {
      say(mem.shift(), 3200);
      return;
    }
    if (returning) {
      returning = false;
      say('你又来了？');
      return;
    }
    say(['正在把想法变成产品…', '右下角手套可以点点看 ↘', '保持好奇，持续折腾'][idx++ % 3]);
  },
  true,
);
function activity() {
  idle = Date.now();
  lastPhase = 0;
}
for (let t of ['pointerdown', 'pointermove', 'keydown', 'scroll'])
  addEventListener(t, activity, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !blocked() && !document.querySelector('#takeoff[open]')) {
    activity();
    feel('wake');
  }
});
setInterval(() => {
  if (
    blocked() ||
    run ||
    drag ||
    asleep ||
    nap.active ||
    document.hidden ||
    btn.getBoundingClientRect().bottom < 0
  )
    return;
  let phase = Date.now() - idle > 120000 ? 2 : Date.now() - idle > 30000 ? 1 : 0;
  if (phase > lastPhase) {
    lastPhase = phase;
    feel(phase == 2 ? 'sleep' : 'yawn');
  }
}, 1000);
const ear = mountHogEar(btn, face, () => !blocked() && !run && !drag && !asleep && !reduce.matches);
const lines = [original[1], ...texts, lazy];

let actions = [],
  titleShift = null,
  turn,
  cueMode = 'idle', // 'idle' | 'auto' | 'hover' | 'focus'
  cueHovering = false,
  cueFocused = false,
  autoCueTimer = null,
  autoCueDone = false;

const AUTO_CUE_FIRST_MS = 3000;

function cancelAutoCueTimer() {
  clearTimeout(autoCueTimer);
  autoCueTimer = null;
}

function clearCues() {
  actions.forEach((a) => a?.cancel());
  actions = [];
  accent.classList.remove('cue-a');
  cueMode = 'idle';
}

function tiles() {
  if (!accent.children.length) {
    let text = accent.textContent;
    accent.textContent = '';
    for (let ch of text) {
      let span = document.createElement('span');
      span.className = 'tile';
      span.textContent = ch;
      accent.append(span);
    }
  }
  return [...accent.children];
}

// holdEnd=true：悬停/聚焦态尾字停在微翻态；holdEnd=false：纯活字预翻，播完自然回正
function runTileWave(holdEnd = true) {
  actions.forEach((a) => a?.cancel());
  actions = [];
  const letters = tiles();
  letters.forEach((el, i) => {
    const end = i === letters.length - 1;
    const frames = holdEnd
      ? [
          { transform: 'none' },
          {
            transform: end
              ? 'perspective(150px) translateY(-3px) rotateX(-19deg) rotate(3deg)'
              : 'translateY(-2px)',
            offset: 0.47,
          },
          { transform: end ? 'perspective(150px) translateY(-1px) rotateX(-9deg)' : 'none' },
        ]
      : [
          { transform: 'none' },
          {
            transform: end
              ? 'perspective(150px) translateY(-3px) rotateX(-19deg) rotate(3deg)'
              : 'translateY(-2px)',
            offset: 0.47,
          },
          { transform: 'none' },
        ];
    actions.push(
      anim(el, frames, 540, {
        delay: i * 42,
        fill: holdEnd ? 'forwards' : 'none',
      }),
    );
  });
}

function isWaveRunning() {
  return actions.some((a) => a && a.playState === 'running');
}

function scheduleFirstAutoCue() {
  cancelAutoCueTimer();
  if (autoCueDone || document.hidden || reduce.matches) return;
  autoCueTimer = setTimeout(() => {
    autoCueTimer = null;
    autoCueDone = true;
    const rect = h.getBoundingClientRect();
    const inView = rect.bottom > 24 && rect.top < innerHeight - 24;
    if (
      blocked() ||
      run ||
      drag ||
      nap.active ||
      document.hidden ||
      cueHovering ||
      cueFocused ||
      !inView ||
      document.querySelector('#takeoff[open]')
    ) {
      return;
    }
    promptTitle('auto');
  }, AUTO_CUE_FIRST_MS);
}

function promptTitle(source = 'hover') {
  if (blocked() || run || drag) return;
  if (source === 'auto') {
    if (cueHovering || cueFocused || nap.active || document.hidden) return;
    // 只播放纯活字预翻特效，绝对不加 .cue-a（不显示手绘下划线和刷新小箭头）
    clearCues();
    cueMode = 'auto';
    runTileWave(false);
    const lastAnim = actions[actions.length - 1];
    if (lastAnim) {
      lastAnim.onfinish = () => {
        if (cueMode === 'auto' && !cueHovering && !cueFocused) {
          actions = [];
          cueMode = 'idle';
        }
      };
    } else {
      cueMode = 'idle';
    }
    return;
  }

  // hover / focus 触发：取消未触发的 3 秒首次自动播放
  cancelAutoCueTimer();
  autoCueDone = true;

  // 防冲突：如果刚好在播放纯活字预翻（auto），无缝接管并补上悬停下划线/刷新箭头，不闪断
  if (cueMode === 'auto') {
    cueMode = source;
    accent.classList.add('cue-a');
    if (!isWaveRunning()) runTileWave(true);
    return;
  }

  clearCues();
  cueMode = source;
  accent.classList.add('cue-a');
  runTileWave(true);
}

h.addEventListener('pointerenter', (e) => {
  if (e.pointerType === 'mouse') {
    cueHovering = true;
    promptTitle('hover');
  }
});
h.addEventListener('pointerleave', () => {
  cueHovering = false;
  if (cueFocused) {
    cueMode = 'focus';
    return;
  }
  clearCues();
});
accent.addEventListener('focus', () => {
  // :focus-visible can settle one frame after focus; keep keyboard cues accurate.
  requestAnimationFrame(() => {
    if (document.activeElement !== accent || !accent.matches(':focus-visible')) return;
    cueFocused = true;
    promptTitle('focus');
  });
});
accent.addEventListener('blur', () => {
  cueFocused = false;
  if (cueHovering) {
    cueMode = 'hover';
    return;
  }
  clearCues();
});

const bootTakeoff = document.querySelector('#takeoff[open]');
if (bootTakeoff) {
  bootTakeoff.addEventListener('close', scheduleFirstAutoCue, { once: true });
} else {
  scheduleFirstAutoCue();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAutoCueTimer();
    if (cueMode === 'auto') clearCues();
  }
});
function onChange() {
  clearCues();
  clearTimeout(turn);
  accent.classList.remove('turn-arrow');
  void accent.offsetWidth;
  accent.classList.add('turn-arrow');
  cancelAutoCueTimer();
  autoCueDone = true;
  if (cueHovering || cueFocused) {
    cueMode = cueHovering ? 'hover' : 'focus';
    accent.classList.add('cue-a');
  }
  turn = setTimeout(() => accent.classList.remove('turn-arrow'), 700);
}
function lineStartX() {
  const node = lead.textContent ? lead : accent;
  const rect = node.getBoundingClientRect();
  return rect.width ? rect.left : null;
}
function restoreTitle() {
  const fromX = lineStartX();
  if (titleShift) {
    titleShift.cancel();
    titleShift = null;
  }
  const active = root.matches('[data-world],[data-jumping]') ? 0 : choice;
  lead.textContent = lines[active] === lazy ? '' : original[0];
  accent.textContent = lines[active];
  h.style.fontSize = '';
  h.style.whiteSpace = '';
  h.style.height = '';
  if (active) {
    const size = parseFloat(getComputedStyle(h).fontSize);
    h.style.height = size * 1.15 + 'px';
    h.style.whiteSpace = 'nowrap';
    h.style.fontSize = Math.min(size, (innerWidth - 48) / h.textContent.length) + 'px';
  }
  // Lines have different lengths and stay centred; glide between centres in
  // step with the tile flip instead of snapping the whole headline sideways.
  const toX = lineStartX();
  if (fromX != null && toX != null && !reduce.matches && Math.abs(fromX - toX) > 0.5) {
    const shift = h.animate(
      [{ transform: `translateX(${fromX - toX}px)` }, { transform: 'none' }],
      { duration: 370, easing: 'cubic-bezier(.22,.61,.36,1)' },
    );
    titleShift = shift;
    shift.addEventListener('finish', () => {
      if (titleShift === shift) titleShift = null;
    });
  }
}
function flip(s, delay = 0) {
  const words = [...s.textContent];
  s.textContent = '';
  words.forEach((ch, i) => {
    const a = document.createElement('span');
    a.className = 'tile';
    a.textContent = ch;
    s.append(a);
    anim(
      a,
      [
        { transform: 'perspective(230px) rotateX(-94deg) translateY(7px)', opacity: 0 },
        { transform: 'perspective(230px) rotateX(12deg)', opacity: 1, offset: 0.72 },
        { transform: 'none' },
      ],
      370,
      { delay: delay + i * 53, fill: 'backwards' },
    );
  });
}
function leaveNap(greet) {
  cue('wake');
  nap.wake(() => {
    choice = 0;
    clearFace();
    restoreTitle();
    flip(accent);
    if (greet) say('醒了醒了！你回来啦。');
  });
}
function change() {
  if (blocked() || run || drag) return;
  if (nap.active) return leaveNap(false);
  pendingRush = null;
  onChange();
  const next = (choice + 1) % lines.length;
  clearFace();
  choice = next;
  cue(lines[choice] === lazy ? 'nap' : 'flip');
  say('');
  restoreTitle();
  flip(accent);
  if (lines[choice] === lazy) {
    guide.stop();
    const lieDown = () => {
      if (lines[choice] !== lazy || blocked() || run || drag) return;
      asleep = nap.play();
    };
    if (hogArt.naturalWidth) lieDown();
    else
      hogArt
        .decode()
        .then(lieDown)
        .catch(() => feel('sleep'));
  }
}
accent.onclick = () => change();
accent.onkeydown = (e) => {
  if (['Enter', ' '].includes(e.key)) {
    if (blocked()) return;
    e.preventDefault();
    change();
  }
};
function pin(node, x, y) {
  node.style.left = x + 'px';
  node.style.top = y + 'px';
  stage.append(node);
  return node;
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (run || drag || pendingRush)) reset();
});
reduce.addEventListener('change', () => {
  if (reduce.matches && !nap.active) reset();
  else if (nap.active) {
    nap.stop();
    nap.play();
  }
});
function reset() {
  pendingRush = null;
  guide.stop();
  if (nap.active) choice = 0;
  clearCues();
  if (run) {
    cancelScore();
    document.dispatchEvent(new Event('hogrush:cancel-aftershock'));
  }
  stopRig?.();
  stopRig = null;
  clearTimeout(finish);
  clearTimeout(impactTimer);
  impactTimer = null;
  clearTimeout(cueReadyTimer);
  cueReadyTimer = null;
  run = false;
  if (drag && btn.hasPointerCapture(drag.id)) btn.releasePointerCapture(drag.id);
  drag = null;
  note.style.transform = '';
  stage.replaceChildren();
  btn.style.transform = '';
  btn.classList.remove('hog-hidden');
  h.classList.remove('hog-hidden');
  if (restoreFocus && document.activeElement === document.body && !blocked())
    btn.focus({ preventScroll: true });
  restoreFocus = false;
  clearFace();
  restoreTitle();
  say('');
  activity();
}
let pendingRush = null,
  finish,
  impactTimer,
  cueReadyTimer,
  stopRig,
  restoreFocus = false;
const tr = (x, y, a = 0, s = 1, v = s) =>
  'translate(' + x + 'px,' + y + 'px) rotate(' + a + 'deg) scale(' + s + ',' + v + ')';
// A detached Image can still delay window.load. Warm the charge sheet
// after both page load and intro readiness, whichever comes last. A real
// gesture below still starts or promotes the request immediately.
function warmCharge() {
  if (document.readyState !== 'complete') {
    window.addEventListener('load', warmCharge, { once: true });
  } else if (!reduce.matches) loadCharge();
}
const opening = document.querySelector('#takeoff[open]');
if (opening && !opening.classList.contains('ready')) {
  opening.addEventListener('flightready', warmCharge, { once: true });
  opening.addEventListener('close', warmCharge, { once: true });
} else warmCharge();
for (const event of ['pointerenter', 'focus', 'pointerdown']) {
  btn.addEventListener(event, () => {
    if (!reduce.matches && !blocked()) loadCharge('high');
  });
}

// A horizontal pull or keyboard rush is the earliest unambiguous intent.
// Page load, hovering the logo and vertical touch scrolling stay inexpensive.
let riftRequested = false;
function prepareRift() {
  if (riftRequested) return;
  riftRequested = true;
  document.dispatchEvent(new CustomEvent('hogrush:rush-intent', { detail: { foley } }));
}
const echo = { tremor:450, crack:650 };
function signalImpact(y, impactAt) {
  document.dispatchEvent(new CustomEvent('hogrush:wall-impact', {
    detail: { x: innerWidth - 7, y, echo, impactAt },
  }));
}

function rush(power = 1, rate = 1, held = false) {
  if (blocked() || run || nap.active) return;
  if (!held) prepareRift();
  if (reduce.matches) {
    reset();
    cue('release',power);
    signalImpact(btn.getBoundingClientRect().bottom, performance.now());
    guide.done();
    return;
  }
  loadCharge('high');
  if (!hogArt.naturalWidth || !charge.naturalWidth || (night && !cap.naturalWidth)) {
    btn.style.transform = '';
    say('正在准备冲锋…');
    // Image.decode() 本身不能取消。只允许仍对应本次操作的结果启动冲锋或写入提示。
    const decoding = Promise.all([hogArt.decode(), charge.decode(), night && cap.decode()]);
    pendingRush = decoding;
    decoding.then(() => {
      if (pendingRush !== decoding) return;
      pendingRush = null;
      rush(power, rate, false);
    }, () => {
      if (pendingRush !== decoding) return;
      pendingRush = null;
      say('整猪图片未加载，请刷新');
    });
    return;
  }
  const base = btn.getBoundingClientRect(),
    pad = held ? power : 0;
  const start = { left: base.left, top: base.top, width: base.width, height: base.height };
  reset();
  const fx = (el, frames, duration, opts = {}) =>
    anim(el, frames, duration * rate, { ...opts, delay: (opts.delay || 0) * rate });
  run = true;
  document.dispatchEvent(new Event('hogrush:rush-start'));
  originY = scrollY;
  originWidth = innerWidth;
  originHeight = innerHeight;
  cue('release',power);
  let b = btn.parentElement.getBoundingClientRect(),
    t = h.getBoundingClientRect(),
    w = b.width,
    size = parseFloat(getComputedStyle(h).fontSize),
    range = document.createRange();
  let letters = [];
  for (const span of [lead, accent]) {
    for (let i = 0; i < span.textContent.length; i++) {
      range.setStart(span.firstChild, i);
      range.setEnd(span.firstChild, i + 1);
      let box = range.getBoundingClientRect(),
        el = document.createElement('span');
      el.textContent = span.textContent[i];
      let cs = getComputedStyle(span);
      for (let k of [
        'fontFamily',
        'fontWeight',
        'fontSize',
        'fontStyle',
        'fontSynthesis',
        'lineHeight',
        'color',
        'letterSpacing',
      ])
        el.style[k] = cs[k];
      pin(el, box.left, t.top);
      letters.push(el);
    }
  }
  restoreFocus = document.activeElement === btn && btn.matches(':focus-visible');
  btn.classList.add('hog-hidden');
  h.classList.add('hog-hidden');
  const path = gallop({
    layer: stage,
    logo: img,
    cap: night ? cap : null,
    start,
    home: b,
    title: t,
    first: parseFloat(letters[0].style.left),
    last: parseFloat(letters.at(-1).style.left) + size,
    rate,
    power: pad,
    angle: pad * 0.192,
  });
  stopRig = path.cancel;
  const burst = (x, y, delay, n, wall = false) => {
    for (let j = 0; j < n; j++) {
      let el = pin(document.createElement('i'), x, y),
        d = (wall ? 3 : 1.6) + Math.random() * (wall ? 4 : 2.75);
      el.className = 'hog-clod hog-clod-' + (j % 4);
      el.style.width = d + 'px';
      el.style.height = (wall ? d * 0.4 : d) + 'px';
      let dx = -(6 + Math.random() * w * 0.43),
        dy = Math.random() * w * (wall ? 0.51 : 0.23);
      fx(
        el,
        [
          { transform: tr(0, 0, 0, 0.4), opacity: 0.85 },
          { transform: tr(dx * 0.5, -dy, 45, 1.08), opacity: 0.5 },
          { transform: tr(dx, wall ? 45 : 2, 140, 0.43), opacity: 0 },
        ],
        245 + Math.random() * 211,
        { delay, fill: 'both' },
      );
    }
  };
  const hits = [];
  letters.forEach((el, j) => {
    let x = parseFloat(el.style.left),
      hit = path.hit(x + size * 0.16),
      height = Math.min(t.top - 66, (100 + Math.random() * 113) * (0.76 + power * 0.24)),
      dx = (j - (letters.length - 1) / 2) * size * 0.62,
      spin = (j % 2 ? 1 : -1) * (145 + Math.random() * 220),
      frames = [];
    for (let k = 0; k <= 30; k++) {
      let p = k / 30;
      frames.push({ offset: p * 0.74, transform: tr(dx * p, -4 * height * p * (1 - p), p * spin) });
    }
    frames.push(
      { offset: 0.81, transform: tr(dx * 0.72, -26, spin * 0.85) },
      { offset: 0.92, transform: tr(0, 3, 0, 1.06, 0.89) },
      { offset: 0.96, transform: tr(0, -5) },
      { offset: 1, transform: 'none' },
    );
    // Keep returning type clear of the stagger and the orbit on narrow screens.
    const underHog = x + size > path.arrival - w * 0.72 && x < path.arrival + w * 0.74;
    if (underHog) {
      fx(el, [{ opacity: 1 }, { opacity: 0 }], 165, { delay: hit + 375, fill: 'forwards' });
      fx(
        el,
        [
          { opacity: 0, translate: '0 -10px' },
          { opacity: 1, translate: '0 0' },
        ],
        235,
        { delay: path.impact + 2290 + j * 16, fill: 'forwards' },
      );
    }
    fx(el, frames, 1270 + j * 38, { delay: hit, easing: 'linear', fill: 'both' });
    hits.push(hit);
    burst(x, t.bottom - 3, hit, 2);
  });
  score(path, hits, power, rate, night, echo);
  for (const step of path.steps) burst(step.x, step.y, step.time, 8);
  burst(innerWidth - 7, path.ground, path.impact, 22, true);
  /* 撞墙并触发眩晕的同时，广播余波事件给穿越特效（余波震碎深浅模式按钮） */
  impactTimer = setTimeout(() => {
    impactTimer = null;
    signalImpact(path.ground, path.started + path.impact * rate);
  }, Math.max(0, path.started + path.impact * rate - performance.now()));
  finish = setTimeout(() => {
    reset();
    guide.done();
    /* 冲锋回位后：若右上角按钮正处于余波初裂态，先说一句心虚台词，播完后再浮现右上角轻气泡 */
    const toggle = document.getElementById('theme-toggle');
    if (toggle && toggle.dataset.crack === '1' && toggle.dataset.charge === '0') {
      say('完蛋……好像把右上角撞裂了 ↗', 2700);
      cueReadyTimer = setTimeout(() => {
        cueReadyTimer = null;
        document.dispatchEvent(new CustomEvent('hogrush:aftershock-ready'));
      }, 2920);
    }
  }, path.duration * rate);
}
let originY, originWidth, originHeight;
img.draggable = false;
btn.addEventListener('dragstart', e => e.preventDefault());
btn.onpointerdown = (e) => {
  if (e.button || !e.isPrimary || run || blocked() || nap.active) return;
  if (drag && drag.id !== e.pointerId) return;
  pendingRush = null;
  skip = 0;
  guide.stop();
  clearCues();
  const slept = asleep;
  clearFace();
  asleep = slept;
  say('');
  restoreTitle();
  drag = { id: e.pointerId, mouse: e.pointerType === 'mouse', x: e.clientX, y: e.clientY, p: 0 };
  // Window listeners keep tracking if capture is unavailable or lost.
  try { btn.setPointerCapture(e.pointerId); } catch {}
};
function samplePull(e) {
  const dx = drag.x - e.clientX, dy = e.clientY - drag.y;
  // Decide on release, so a slight vertical start can still turn into a pull.
  // Touch scrolling remains native via touch-action: pan-y.
  if (e.type !== 'pointermove' && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) && !drag.horizontal) {
    btn.onpointercancel(e);
    return null;
  }
  const p = drag.p = Math.min(1, Math.max(0, dx / Math.min(125, innerWidth * 0.28)));
  if (!drag.horizontal && dx > 12 && dx > Math.abs(dy)) {
    drag.horizontal = true;
    prepareRift();
  }
  // Once the release prompt is visible, only an actual return gesture
  // can undo it. A terminal event sometimes has stale coordinates.
  if (p >= .95) drag.ready = true;
  if (p <= .10) drag.ready = false;
  if (p > .29) drag.armed = true;
  if (!drag.ready && p < .20) drag.armed = false;
  const shift = -p * Math.min(innerWidth * 0.26, 118);
  note.style.transform = 'translate(' + (shift + p * 10) + 'px,' + p * 16 + 'px)';
  btn.style.transform = tr(shift, p * 17, 11 * p, 1 + 0.1 * p, 1 - 0.2 * p);
  if (p > 0.1) asleep = false;
  return p;
}
btn.onpointermove = (e) => {
  if (!drag || drag.id != e.pointerId) return;
  if (drag.mouse && e.buttons !== undefined && !(e.buttons & 1)) {
    return finishPull(e, true);
  }
  const p = samplePull(e);
  if (p !== null) guide.pull(p);
};
btn.onpointerup = (e) => {
  if (!drag || e.pointerId != drag.id) return;
  finishPull(e);
};
function finishPull(e, inferred = false) {
  if (!drag) return;
  // Quick flicks may have no move events. For a confirmed pull use the
  // last held position instead of resampling a possibly unrelated mouseup.
  const p = drag.ready || inferred ? drag.p : samplePull(e);
  if (p === null) return;
  const launch = drag.ready || drag.armed;
  drag = null; // consume exactly once, before any sound or animation work
  guide.release(launch ? 1 : p);
  if (launch) {
    skip = performance.now() + 500;
    rush(p, 1, true);
  } else {
    btn.style.transform = '';
    note.style.transform = '';
    if (p > 0.1) {
      skip = performance.now() + 400;
      say('再往左拉一点点…');
    } else say('');
  }
}
btn.onpointercancel = (e) => {
  if (drag && (!e || e.pointerId === drag.id)) {
    skip = performance.now() + 300;
    note.style.transform = '';
    guide.release();
    drag = null;
    btn.style.transform = '';
    say('');
  }
};
btn.onkeydown = (e) => {
  if (!blocked() && e.key == 'ArrowLeft') {
    e.preventDefault();
    rush();
  }
};

// Read release in capture phase, including outside the moving logo.
window.addEventListener('pointermove', e => {
  if (drag && !e.composedPath().includes(btn)) btn.onpointermove(e);
}, true);
window.addEventListener('pointerup', e => btn.onpointerup(e), true);
window.addEventListener('pointercancel', e => btn.onpointercancel(e), true);
window.addEventListener('mouseup', e => {
  if (drag?.mouse && e.button === 0) finishPull(e);
}, true);
btn.addEventListener('lostpointercapture', e => {
  // Losing capture while still held is not a release. Continue on window.
  // WebKit also emits zeroed coordinates/buttons mid-drag on capture transfer.
  if (drag?.mouse && drag.ready && drag.id === e.pointerId && e.buttons === 0 &&
      (e.clientX !== 0 || e.clientY !== 0)) finishPull(e, true);
});
window.addEventListener('blur', () => btn.onpointercancel());
window.addEventListener('pagehide', () => { if (run || drag || pendingRush) reset(); });

// Observe completed state changes without modifying the existing effects.
let away = false,
  ashed = false;
function sync() {
  if (root.dataset.world) away = true;
  if (inf.dataset.stage !== '0') ashed = true;
  const active = !blocked();
  root.toggleAttribute('data-hog-ready', active);
  if (!active) {
    reset();
    accent.removeAttribute('role');
    accent.removeAttribute('tabindex');
    accent.removeAttribute('aria-description');
    return;
  }
  if (away) mem.push('另一个世界的我还好吗？');
  if (ashed) mem.push('你刚才是不是把我也删了？');
  away = ashed = false;
  accent.tabIndex = 0;
  accent.setAttribute('role', 'button');
  accent.setAttribute('aria-description', '点击换一句');
  restoreTitle();
}
const guide = installGuide();
const obs = new MutationObserver(sync);
obs.observe(root, {
  attributes: true,
  attributeFilter: ['data-world', 'data-zero', 'data-jumping'],
});
obs.observe(inf, { attributes: true, attributeFilter: ['data-stage', 'data-mode'] });
sync();
addEventListener('resize', () => {
  if (blocked() || drag) return;
  if (run && Math.abs(innerWidth-originWidth)<12 && Math.abs(innerHeight-originHeight)<120) return;
  reset();
});
addEventListener(
  'scroll',
  () => {
    if (run && Math.abs(scrollY-originY)>32) reset();
    else if (!cueHovering && !cueFocused) clearCues();
  },
  { passive: true },
);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !blocked()) reset();
});

function installGuide() {
  const key = 'hogRushCompleted';
  let count = 0,
    demo,
    held,
    auto,
    offered = false;
  try {
    count = Number(localStorage.getItem(key)) || 0;
  } catch {}
  let teach = !count;
  btn.setAttribute('aria-description', '向左拖动，松手冲锋。键盘按左方向键。');
  function release(p) {
    endPull();
    if (p > .1 && p <= .29) cue('short');
    releaseHold();
  }
  function releaseHold() {
    clearTimeout(held);
    held = null;
  }
  function stop() {
    clearTimeout(auto);
    release();
    demo?.cancel();
    demo = null;
  }
  function invite() {
    if (!teach || !ready() || asleep) return;
    offered = true;
    clearTimeout(auto);
    say('往左拽我试试。', 3400);
  }
  function ready() {
    return (
      !blocked() &&
      !run &&
      !drag &&
      !nap.active &&
      !document.hidden &&
      !document.querySelector('#takeoff[open]')
    );
  }
  function play() {
    if (!ready()) return;
    stop();
    clearFace();
    say('');
    activity();
    if (reduce.matches) {
      say('往左拽我试试。', 4000);
      return;
    }

    say('你确定我只有一个头？', 4100);
    const timing = [0, 0.14, 0.4, 0.55, 0.61, 0.67, 0.72, 0.83, 0.92, 1];
    const poses = [
      [0, 0],
      [2, -1, -2],
      [-12, 2, 3],
      [-18, 6, 7, 1.055, 0.89],
      [-17, 5, 5, 1.06, 0.88],
      [-18, 6, 7, 1.06, 0.88],
      [-18, 5, 6, 1.06, 0.89],
      [5, -2, -4, 0.97, 1.045],
      [-2, 1, 1],
      [0, 0],
    ];
    demo = anim(
      btn,
      poses.map((p, i) => ({ offset: timing[i], transform: tr(...p), easing: 'ease-in-out' })),
      1200,
      { easing: 'linear' },
    );
    ear.twitch(true);
    demo.onfinish = () => {
      demo = null;
      if (btn.matches(':hover') && matchMedia('(hover:hover)').matches) invite();
    };
  }
  btn.addEventListener('focus', () => {
    if (btn.matches(':focus-visible') && ready() && !restoreFocus) say('按 ← 键，陪我冲一次。');
  });
  addEventListener(
    'pointermove',
    (e) => {
      if (!teach || e.pointerType === 'touch' || e.buttons || !ready()) return;
      const r = btn.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top;
      const near = Math.hypot(x - r.width / 2, y - r.height / 2) < r.width * 0.85;

      if (!near) {
        offered = false;
        return;
      }
      if (!offered && !demo) invite();
    },
    { passive: true },
  );
  function schedule() {
    clearTimeout(auto);
    if (document.hidden || offered) return;
    auto = setTimeout(() => {
      if (!ready() || btn.getBoundingClientRect().bottom < 30 || asleep) return;
      if (teach) play();
      else say('今天还冲锋吗？');
    }, 5000);
  }
  const opening = document.querySelector('#takeoff[open]');
  if (opening) opening.addEventListener('close', schedule, { once: true });
  else schedule();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (teach) schedule();
  });
  return {
    stop,
    release,
    tap() {
      if (!teach) return false;
      invite();
      return true;
    },
    pull(p) {
      if (!drag.ready) releaseHold();
      stretchBand(p);
      if (p <= 0.1) {
        say('');
        return;
      }
      if (!held)
        say(drag.ready ? '好了好了，松手！' : drag.armed ? '再来点，再来点……' : '再往左一点…', 5000);
      if (drag.ready && !held) held = setTimeout(() => say('兄弟，你倒是松手啊！'), 1800);
    },
    done() {
      const first = teach;
      teach = false;
      count++;
      try {
        localStorage.setItem(key, String(count));
      } catch {}
      say(
        first
          ? '这才叫 HogRush。'
          : ['上瘾了？', '你是真拿我当弹弓啊。', '再来一圈？', '等等，让我喘口气……'][
              (count - 2) % 4
            ],
      );
    },
  };
}
