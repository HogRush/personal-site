(() => {
  'use strict';
  const root = document.querySelector('[data-infinity]');
  if (!root) return;
  const $$ = s => root.querySelector(s);
  const glove = $$('[data-infinity-glove]'), rewind = $$('[data-infinity-rewind]');
  const dock = $$('.inf-dock'), end = $$('.inf-end'), announce = $$('.inf-a11y');
  const hint = $$('[data-infinity-hint]');
  const instruction = $$('.inf-end-instruction'), instructionGhost = $$('.inf-end-ghost'), instructionLive = $$('.inf-end-live');
  const destroyWrap = $$('[data-infinity-destroy-wrap]'), pickPowerBtn = $$('[data-infinity-pick-power]');
  const powerLabel = $$('[data-infinity-power-label]'), timePrompt = $$('[data-time-prompt]');
  const voidSection = $$('.inf-void'), voidRestoreBtn = $$('[data-infinity-void-restore]');
  const errHostEl = $$('[data-infinity-err-host]'), errReloadBtn = $$('[data-infinity-err-reload]');
  const errDetailBtn = $$('[data-infinity-err-detail]'), errFeedbackEl = $$('[data-infinity-err-feedback]');
  let savedTitleBeforeDestroy = '';
  const back = $$('.inf-fx'), front = $$('.inf-fx--front');
  const b = back.getContext('2d'), f = front.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const siteHeader = document.querySelector('.site-header');
  const mobileNav = matchMedia('(max-width: 768px)');
  const targets = [...document.querySelectorAll('[data-snap-target]')].filter(el => !el.closest('[data-snap-ignore]') && !el.querySelector('[data-snap-ignore]'));
  if (!targets.length) return;
  const FRAME_SIZE = 80, FRAME_COUNT = 48, GESTURE = 2800;
  // The fingers separate and spark at cell 19 (zero-based). Keep the old
  // disintegration timing independent of the glove and camera settling.
  const SNAP_CELL = 19, ASH_START = 22 * GESTURE / FRAME_COUNT, DUST = 5900, CHARGE = 850;
  const SCENE_TRAVEL = 540, SCENE_SETTLE = 100;
  const FINALE_READING_PAUSE = 500;
  const REWIND_SPEED = 1.3;
  const REWIND_DURATION = 2350 / REWIND_SPEED, REWIND_STAGGER = 32 / REWIND_SPEED, REWIND_HANDOFF = .8;
  const SNAP_SPRITE_URL = '/assets/infinity-snap-metal-v1.webp';
  const AUDIO_MEDIA_URL = '/assets/infinity-audio-v1.json';
  const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
  const smooth = x => (x = clamp(x), x * x * (3 - 2 * x));
  const TAU = Math.PI * 2;
  let stage = 0, run = null, frame = 0, history = [], audio = null, bus = null;
  let width = 0, height = 0, scale = 1, lastLift = -1, dockFrame = 0;
  let typeTimers = [];
  // A fixed touch dock shares a reserved margin with the home layout (home-ux.css).
  const pinnedDock = matchMedia('(max-width: 768px), (any-pointer: coarse) and (max-width: 1280px)');
  const protectedLinks = [...document.querySelectorAll('main .hero-actions, main .contact-actions, .home-footer .footer-social, main .card-link:not([aria-disabled])')];
  const contactText = document.querySelector('main .contact-line');
  const obstacles = contactText ? [...protectedLinks, contactText] : protectedLinks;

  function keepClear() {
    dockFrame = 0;
    if (pinnedDock.matches) {
      dock.style.removeProperty('--inf-lift');
      lastLift = 0;
      return;
    }
    if (root.hasAttribute('data-finale')) return;
    const r = dock.getBoundingClientRect();
    const hit = [];
    for (const el of obstacles) {
      // The dock can still overlap the text just above the mobile breakpoint.
      if (el === contactText && el.hasAttribute('data-snap-gone')) continue;
      const x = el.getBoundingClientRect();
      if (!x.width || !x.height || x.right <= r.left || x.left >= r.right || x.top <= 98) continue;
      if (el === contactText ? x.top < innerHeight : x.bottom < innerHeight + 2) hit.push(x);
    }
    hit.sort((a, b) => b.top - a.top);
    let lift = 0, top = r.top + Math.max(0, lastLift), bottom = r.bottom + Math.max(0, lastLift);
    for (const x of hit) if (x.top - 8 < bottom - lift && x.bottom + 8 > top - lift) lift = Math.max(lift, bottom - x.top + 8);
    if (top - lift < 84) lift = 0;
    if (lift !== lastLift) { lastLift = lift; dock.style.setProperty('--inf-lift', `${lift}px`); }
  }
  function dockSoon() {
    if (!dockFrame && (!pinnedDock.matches || lastLift > 0)) dockFrame = requestAnimationFrame(keepClear);
  }
  pinnedDock.addEventListener?.('change', dockSoon);
  contactText?.addEventListener('transitionend', (e) => {
    if (e.propertyName === 'transform') dockSoon();
  });
  function hidePeaceHint(){
    if(hint.hidden)return;
    hint.hidden=true;
    if(glove.getAttribute('aria-describedby')===hint.id)glove.removeAttribute('aria-describedby');
    stopPeace();
  }
  function hoverGlove(event){
    if(event.pointerType!=='mouse'||event.buttons||run||destroying||stage===2||document.hidden)return;
    hint.hidden=false;
    glove.setAttribute('aria-describedby',hint.id);
    playPeace();
  }
  const finaleBackground = [...document.querySelectorAll('.skip-link, main, .home-footer')];
  const inertOwned = new Set();
  let finaleTimer = 0, finaleIntent = 'time', destroying = false, destroyRaf = 0, voidRaf = 0;
  const initialPowerText = powerLabel ? powerLabel.textContent : '';

  function choosePower() {
    if (!pickPowerBtn || !powerLabel || !instruction) return;
    if (run || destroying || root.dataset.finale !== 'ready' || root.dataset.finaleIntent || pickPowerBtn.disabled) return;
    claimSound();
    unlock();
    stopTypewriter();
    const moveFocus = document.activeElement === pickPowerBtn;
    instruction.classList.remove('is-typing');
    finaleIntent = 'power';
    root.dataset.finaleIntent = 'power';
    powerLabel.textContent = '力量宝石已唤醒，点击手套吧';
    playPowerAwakenAudio();
    warmPower();
    ui(powerLabel.textContent);
    if (moveFocus) glove.focus({ preventScroll: true });
  }
  /* The glove confirms either choice. The time stone can also rewind directly. */
  function confirmFinale() {
    if (root.dataset.finale !== 'ready' || run || destroying) return;
    unlock();
    if (root.dataset.finaleIntent === 'power') { claimSound(); destroy(); }
    else restore();
  }
  function suppress(element, hidden) {
    if (!element) return;
    element.toggleAttribute('data-inf-suppressed', hidden);
    if (hidden && !element.inert) {
      element.inert = true;
      inertOwned.add(element);
    } else if (!hidden && inertOwned.delete(element)) element.inert = false;
  }
  let choiceChime = null;
  function playTimeWhisper() {
    if (!ownsSound || document.hidden || !audio || !bus || audio.state !== 'running') return;
    try {
      const ac = audio, now = ac.currentTime + .005;
      const out = ac.createGain();
      out.gain.value = .11;
      choiceChime = out;
      out.connect(bus);
      const revSend = ac.createGain(); revSend.gain.value = .52;
      const conv = ac.createConvolver(); conv.buffer = getPowerReverb(ac);
      const revLP = ac.createBiquadFilter(); revLP.type = 'lowpass'; revLP.frequency.value = 2400;
      revSend.connect(conv).connect(revLP).connect(out);

      /* 翡翠时间宝石空灵玻璃琴泛音（D5 / A5 / D6 微失谐，丝滑起音、1.9s 悠长余韵） */
      const notes = [
        [587.33, .46, 0, 1.95],
        [880.00, .24, .035, 1.75],
        [1176.2, .14, .07, 1.55],
      ];
      for (const [freq, amp, delay, dur] of notes) {
        const t0 = now + delay;
        const osc = ac.createOscillator(), g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(.0008, t0);
        g.gain.exponentialRampToValueAtTime(amp, t0 + .09);
        g.gain.exponentialRampToValueAtTime(.0008, t0 + dur);
        osc.connect(g);
        g.connect(out);
        g.connect(revSend);
        osc.start(t0); osc.stop(t0 + dur + .04);
      }
    } catch { /* Audio is optional. */ }
  }
  let inkNoiseBuf = null;
  function playInkTick(chIndex, power = false) {
    if (!ownsSound || document.hidden || !audio || !bus || audio.state !== 'running') return;
    try {
      const ac = audio, sr = ac.sampleRate, now = ac.currentTime;
      if (!inkNoiseBuf || inkNoiseBuf.sampleRate !== sr) {
        const len = Math.floor(sr * .014);
        const buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const u = i / len, w = Math.random() * 2 - 1;
          lp += (w - lp) * .35;
          d[i] = lp * Math.sin(Math.PI * Math.pow(u, .45)) * Math.exp(-u * 4.5);
        }
        inkNoiseBuf = buf;
      }
      /* 极轻柔的怀表擒纵 / 暖纸落墨微声，随字符微调音色防机械重复 */
      const src = ac.createBufferSource(); src.buffer = inkNoiseBuf;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = power ? 480 : 1150 + ((chIndex * 173) % 360);
      bp.Q.value = 2.6;
      const g = ac.createGain();
      g.gain.value = .07 + ((chIndex * 29) % 10) * .0025;
      src.connect(bp).connect(g).connect(bus);
      src.start(now);

      const tap = ac.createOscillator(), tg = ac.createGain();
      tap.type = 'sine';
      tap.frequency.setValueAtTime(power ? 165 : 310 + ((chIndex * 53) % 45), now);
      tap.frequency.exponentialRampToValueAtTime(power ? 48 : 145, now + .018);
      tg.gain.setValueAtTime(.026, now);
      tg.gain.exponentialRampToValueAtTime(.0008, now + .022);
      tap.connect(tg).connect(bus);
      tap.start(now); tap.stop(now + .025);
    } catch { /* Audio is optional. */ }
  }
  function stopTypewriter() {
    for (const t of typeTimers) clearTimeout(t);
    typeTimers = [];
  }
  function typeInstruction() {
    if (!instruction || !instructionLive || !instructionGhost || !destroyWrap || !pickPowerBtn || !powerLabel || !timePrompt) return;
    stopTypewriter();
    destroyWrap.classList.remove('is-shown');
    timePrompt.hidden = true;
    pickPowerBtn.disabled = true;
    instructionLive.replaceChildren();
    const later = (fn, ms) => typeTimers.push(setTimeout(fn, ms));
    function revealPower() {
      destroyWrap.classList.add('is-shown');
      pickPowerBtn.disabled = false;
      if (motion.matches) return;
      warmChoiceInk();
      const chars = [...powerLabel.textContent];
      powerLabel.replaceChildren();
      chars.forEach((ch, i) => {
        const letter = document.createElement('span');
        letter.textContent = ch;
        letter.style.animationDelay = `${i * 40}ms`;
        powerLabel.append(letter);
        if (i % 3 === 0) later(() => playInkTick(i, true), i * 40);
      });
    }
    powerLabel.textContent = initialPowerText;
    const chars = [...instructionGhost.textContent];
    let i = 0;
    function step() {
      if (i === chars.length) {
        later(revealPower, 280);
        return;
      }
      const ch = chars[i++];
      const span = document.createElement('span');
      span.className = 'tw-ch';
      span.textContent = ch;
      instructionLive.append(span);
      if (ch !== '，') playInkTick(i);
      later(step, ch === '，' ? 180 : 65);
    }
    // Keep the reading pause even when the title fade and typing are skipped.
    later(() => {
      instruction.classList.toggle('is-typing', !motion.matches);
      timePrompt.hidden = false;
      playTimeWhisper();
      if (motion.matches) revealPower();
      else step();
    }, (motion.matches ? 0 : 940) + FINALE_READING_PAUSE);
  }
  function revealFinale() {
    clearTimeout(finaleTimer);
    finaleTimer = 0;
    if (root.dataset.finale !== 'blank' || stage !== 2 || run) return;
    finaleIntent = 'time';
    delete root.dataset.finaleIntent;
    typeInstruction();
    root.dataset.finale = 'ready';
    ui('尘归尘，土归土。点击时间宝石或手套逆转时间，或先选择力量宝石，再点击手套毁灭。');
  }
  function beginFinale() {
    stopTypewriter();
    if (instruction) instruction.classList.remove('is-typing');
    if (instructionLive) instructionLive.textContent = '';
    if (destroyWrap) destroyWrap.classList.remove('is-shown');
    finaleIntent = 'time';
    delete root.dataset.finaleIntent;
    root.dataset.finale = 'blank';
    ui();
    if (motion.matches || !b || !f) revealFinale();
    else finaleTimer = setTimeout(revealFinale, 800);
  }
  function ui(message) {
    root.dataset.stage = stage;
    const finale = root.dataset.finale || '';
    const blank = finale === 'blank';
    const covered = blank || finale === 'ready' || finale === 'destroying' || finale === 'destroyed';
    root.dataset.mode = destroying ? 'power' : (run?.kind || (blank ? 'blank' : 'idle'));
    document.documentElement.toggleAttribute('data-infinity-finale', covered || finale === 'leaving');
    const fresh = !run && !destroying && !stage;
    const label = stage === 2
      ? (finale === 'ready' && finaleIntent === 'power' ? '发动力量宝石，摧毁网站' : '逆转时间，恢复首页')
      : '打响指';
    glove.setAttribute('aria-label', label);
    glove.setAttribute('aria-disabled', String(!!run || destroying || blank));
    rewind.setAttribute('aria-disabled', String(!!run || destroying));
    const rewindFocused = document.activeElement === rewind;
    if (fresh && rewindFocused) glove.focus({preventScroll:true});
    rewind.hidden = stage !== 1;
    if (rewindFocused && rewind.hidden) glove.focus({preventScroll:true});
    const locked = !!root.dataset.finaleIntent;
    timePrompt.setAttribute('aria-disabled', String(locked));
    timePrompt.tabIndex = locked ? -1 : 0;
    if (pickPowerBtn) {
      pickPowerBtn.setAttribute('aria-disabled', String(locked));
      pickPowerBtn.setAttribute('aria-pressed', String(locked));
    }
    const endVisible = !run && !destroying && finale === 'ready';
    const voidVisible = !run && !destroying && finale === 'destroyed';
    if (endVisible) glove.setAttribute('aria-describedby', finaleIntent === 'power' ? 'inf-power-message' : 'inf-end-instruction');
    else if (['inf-end-instruction', 'inf-power-message'].includes(glove.getAttribute('aria-describedby'))) glove.removeAttribute('aria-describedby');
    if (!endVisible && end.contains(document.activeElement)) glove.focus({preventScroll:true});
    if (!voidVisible && voidSection && voidSection.contains(document.activeElement)) glove.focus({preventScroll:true});
    suppress(siteHeader, covered);
    for (const element of finaleBackground) suppress(element, covered);
    end.inert = !endVisible;
    end.setAttribute('aria-hidden', String(!endVisible));
    if (voidSection) {
      voidSection.inert = !voidVisible;
      voidSection.setAttribute('aria-hidden', String(!voidVisible));
    }
    if (message) announce.textContent = message;
    dockSoon();
  }

  // The same timestamp drives the live DOM contour and the airborne ink.
  // Tracks keep their samples so a rewind can retrace the original motion.
  const isDark = () => document.documentElement.classList.contains('dark');
  function newTrack(el, offset) {
    return {
      el,
      offset,
      seed: (Math.random() * 0xffffffff) >>> 0,
      w: 0,
      h: 0,
      time: 0,
      version: -1,
      projectCard: el.matches('#projects .card'),
    };
  }
  function cardInk(el) {
    const rect = el.getBoundingClientRect();
    const regions = [];
    const box = (r, color, weight) =>
      regions.push({ x: r.left - rect.left, y: r.top - rect.top, w: r.width, h: r.height, color, weight });
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      if (!node.textContent.trim() || node.parentElement.closest('svg')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const ink = getComputedStyle(node.parentElement).color;
      for (const r of range.getClientRects()) if (r.width && r.height) box(r, ink, 0.68);
    }
    const rendered = (node) => {
      const style = getComputedStyle(node);
      return style.visibility === 'visible' || el.hasAttribute('data-snap-gone');
    };
    for (const svg of el.querySelectorAll('svg')) {
      if (rendered(svg)) box(svg.getBoundingClientRect(), getComputedStyle(svg).color, 0.28);
    }

    const border = getComputedStyle(el).borderTopColor;
    return (x, y) => {
      const match = regions.find(
        (r) => x >= r.x && x <= r.x + r.w && y >= r.y + r.h * 0.13 && y <= r.y + r.h * 0.87
      );
      if (match) return [match.color, match.weight];
      return [border, Math.min(x, y, rect.width - x, rect.height - y) < 5 ? 0.5 : 0.13];
    };
  }
  function hogFace(el) {
    return el.classList.contains('hero-logo') ? el.parentElement?.querySelector(':scope > .hog-face') : null;
  }
  const windStart = 210,
    windDuration = 4100;
  const canMask =
    CSS.supports('mask-image', 'linear-gradient(#000,transparent)') ||
    CSS.supports('-webkit-mask-image', 'linear-gradient(#000,transparent)');
  const windTilt = (w, h) => (h < 3 ? 0 : clamp((0.56 * h) / w, 0.085, 0.22));
  // Feather just the last bit of the live header. Project the wind's time
  // plane into each layer's local border box, including the header padding.
  // The same clock drives the mask, contour and grains in both directions.
  function navFeather(t, w, h, left, top) {
    if (!canMask || !w || !h || !t.w || !t.h) return null;
    const tilt = windTilt(w, h),
      dx = ((0.9 - tilt) * windDuration) / w,
      dy = (tilt * windDuration) / h;
    const angle = ((Math.atan2(dx, -dy) * 180) / Math.PI).toFixed(3);
    const start = windStart + windDuration * 0.95 + left * dx + top * dy,
      duration = t.w * dx + t.h * dy;
    const glass = t.el.dataset.infNavPart === 'surface';
    const lead = glass ? 220 : 116,
      tail = glass ? 152 : 46;
    return {
      glass,
      first: start - duration - lead,
      last: start + tail,
      image(time) {
        const stop = (ms) => (((start - time - ms) * 100) / duration).toFixed(3) + '%';
        return (
          `linear-gradient(${angle}deg,#000 ${stop(lead)},rgba(0,0,0,.78) ${stop(lead * 0.56)},` +
          `rgba(0,0,0,.21) ${stop(glass ? -32 : 32)},transparent ${stop(-tail)})`
        );
      },
    };
  }
  // A stationary field gives every point a release time. Sample it both for
  // the live DOM edge and for each particle, including when time runs backwards.
  function ashTiming(t) {
    const seed = t.seed;
    function value(x, y) {
      let n = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
    }
    function noise(x, y) {
      const i = Math.floor(x),
        j = Math.floor(y);
      const u = smooth(x - i),
        v = smooth(y - j);
      const a = value(i, j),
        b = value(i, j + 1);
      return (a + (value(i + 1, j) - a) * u) * (1 - v) + (b + (value(i + 1, j + 1) - b) * u) * v;
    }
    const w = Math.max(1, t.w),
      h = Math.max(1, t.h);
    const tilt = windTilt(w, h);
    // Bend the front at three different scales. Bound the coarsest ripples
    // in CSS pixels so wide cards and short lines do not tear into stripes.
    const span = clamp(w * 0.075, 6, 32);
    // Keep the glass contour inside its soft edge even on a narrow phone.
    const ripple = t.nav ? Math.min(0.016, 20 / w) : Math.min(0.115, 46 / w);
    return (x, y) => {
      const curl = noise((x - y * 0.42) / span, (y + x * 0.29) / span);
      const u = x + span * 0.28 * curl,
        v = y - span * 0.18 * curl;
      const folds = noise((u * 0.61 + v * 0.79) / 9, (v * 0.61 - u * 0.79) / 6);
      const grain = noise((u - v * 0.44) / 2.6, (v + u * 0.44) / 1.95);
      const slope = 0.05 + (0.9 - tilt) * (1 - x / w) + tilt * (1 - y / h);
      return windStart + windDuration * clamp(slope + ripple * (0.63 * curl + 0.38 * folds + 0.22 * grain));
    };
  }
  function ashField(t, releaseAt) {
    const step = 1.15;
    // Even subdivisions retain each original cell centre as a sample.
    const nx = t.projectCard
      ? t.nx * 2 * Math.max(1, Math.round(t.sx / (2 * step)))
      : clamp(Math.ceil(t.w / step), 2, 560);
    const ny = t.projectCard
      ? t.rows.length * 2 * Math.max(1, Math.round(t.sy / (2 * step)))
      : clamp(Math.ceil(t.h / step), 2, 160);
    const sx = t.w / nx,
      sy = t.h / ny;
    const field = Array.from({ length: ny + 3 }, () => new Float32Array(nx + 3));
    let first = DUST,
      last = 0;
    for (let y = 0; y <= ny; y++) {
      for (let x = 0; x <= nx; x++) {
        const sample = (field[y + 1][x + 1] = Math.fround(releaseAt(x * sx, y * sy)));
        first = Math.min(first, sample);
        last = Math.max(last, sample);
      }
    }
    // The front touches only a fraction of a large card. Cache the range
    // of each 16-cell run so both forward and reverse skip uniform regions.
    let bounds;
    {
      const blocks = Math.ceil((nx + 2) / 16);
      bounds = new Float32Array((ny + 2) * blocks * 2);
      for (let j = 0, q = 0; j <= ny + 1; j++) {
        for (let start = 0; start <= nx + 1; start += 16) {
          let lo = DUST,
            hi = 0;
          for (let i = start; i <= Math.min(start + 16, nx + 2); i++) {
            const a = field[j][i],
              b = field[j + 1][i];
            lo = Math.min(lo, a, b);
            hi = Math.max(hi, a, b);
          }
          bounds[q++] = lo;
          bounds[q++] = hi;
        }
      }
    }
    return { field, first, last, nx, ny, sx, sy, bounds };
  }
  function ashContour(t, at) {
    const { field, first, last, nx, ny, sx, sy } = t.field;
    if (at < first) return `M0 0L${t.w} 0L${t.w} ${t.h}L0 ${t.h}Z`;
    if (at >= last) return '';
    // Marching squares. Each crossing connects to exactly one next crossing;
    // following the directed edges also preserves holes and detached flakes.
    const stride = (nx + 2) * 2,
      edges = new Map(),
      precision = 2;
    const link = (from, to, x, y) => {
      // Omit intermediate points along the straight outside of the element.
      const straight =
        from & 1
          ? (y < 0 || y > ny) && Math.abs(to - from) === 2
          : (x < 0 || x > nx) && Math.abs(to - from) === stride;
      const point = straight
        ? ''
        : (clamp(x, 0, nx) * sx).toFixed(precision) + ' ' + (clamp(y, 0, ny) * sy).toFixed(precision);
      edges.set(from, { to, point });
    };
    const bounds = t.field.bounds;
    let block = 0;
    for (let j = 0; j <= ny + 1; j++) {
      const upper = field[j],
        lower = field[j + 1];
      for (let i = 0; i <= nx + 1; i++) {
        if (!(i & 15)) {
          const lo = bounds[block++],
            hi = bounds[block++];
          if (at < lo || at >= hi) {
            i += 15;
            continue;
          }
        }
        const a = upper[i],
          b = upper[i + 1],
          c = lower[i + 1],
          d = lower[i];
        const top = j * stride + 2 * i,
          right = top + 3,
          bottom = top + stride,
          left = top + 1;
        if (a > at && b <= at)
          link(top, d <= at ? left : c <= at ? bottom : right, i - 1 + (a - at) / (a - b), j - 1);
        if (b > at && c <= at) link(right, a <= at ? top : d <= at ? left : bottom, i, j - 1 + (b - at) / (b - c));
        if (c > at && d <= at) link(bottom, b <= at ? right : a <= at ? top : left, i - (c - at) / (c - d), j);
        if (d > at && a <= at) link(left, c <= at ? bottom : b <= at ? right : top, i - 1, j - (d - at) / (d - a));
      }
    }
    let path = '';
    for (const start of edges.keys()) {
      let id = start,
        command = 'M';
      do {
        const edge = edges.get(id);
        edges.delete(id);
        if (edge.point) {
          path += command + edge.point;
          command = 'L';
        }
        id = edge.to;
      } while (id !== start);
      path += 'Z';
    }
    return path;
  }
  function setGone(t, gone, partial = false) {
    t.el.toggleAttribute('data-snap-gone', gone);
    const face = hogFace(t.el);
    if (face) face.toggleAttribute('data-snap-gone', gone);
    const blocked = gone || (partial && (t.el.dataset.infNavPart || t.el.hasAttribute('data-inf-footer-content')));
    if (blocked && !t.el.inert) {
      t.el.inert = true;
      t.inertOwned = true;
    } else if (!blocked && t.inertOwned) {
      t.el.inert = false;
      t.inertOwned = false;
    }
  }
  function clearClip(t) {
    t.el.removeAttribute('data-snap-clipping');
    t.el.style.removeProperty('--inf-cut');
    if (t.el.dataset.infNavPart) t.el.style.removeProperty('--inf-nav-fade');
    const face = hogFace(t.el);
    if (face) {
      face.removeAttribute('data-snap-clipping');
      face.style.removeProperty('--inf-cut');
    }
    t.version = -1;
  }

  // Sample the material that can actually break away. Keep every run of
  // text, SVG stroke and opaque image inside its own horizontal band.
  function material(t) {
    const { el, w, h } = t,
      box = el.getBoundingClientRect(),
      strips = [];
    const cv = document.createElement('canvas');
    cv.width = Math.max(w, 1);
    cv.height = Math.max(h, 1);
    const c = cv.getContext('2d', { willReadFrequently: true });
    const inside = (node) => {
      const r = node.getBoundingClientRect();
      return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
    };
    function visible(node) {
      if (node.closest('.ink-front[inert],.ink-back[inert],.pen-pig,.visually-hidden,[hidden]')) return false;
      for (let n = node; n && n !== el; n = n.parentElement) {
        const st = getComputedStyle(n);
        if (
          st.display === 'none' ||
          st.opacity === '0' ||
          (st.visibility !== 'visible' && !el.hasAttribute('data-snap-gone'))
        )
          return false;
      }
      return true;
    }
    function layer(kind, color, r, paint) {
      const l = Math.max(0, Math.floor(r.x)),
        u = Math.max(0, Math.floor(r.y));
      const right = Math.min(w, Math.ceil(r.x + r.w)),
        bottom = Math.min(h, Math.ceil(r.y + r.h));
      if (right <= l || bottom <= u) return;
      const sw = right - l,
        sh = bottom - u;
      c.clearRect(0, 0, w, h);
      c.save();
      try {
        paint(c);
      } finally {
        c.restore();
      }
      let a;
      try {
        a = c.getImageData(l, u, sw, sh).data;
      } catch {
        cv.width = Math.max(w, 1);
        return;
      }
      let left = w,
        top = h,
        end = 0,
        base = 0;
      const points = [];
      const stride = kind === 'surface' && sw * sh > 45000 ? 2 : 1;
      for (let y = 0; y < sh; y += stride)
        for (let x = 0; x < sw; x += stride) {
          if (a[4 * (y * sw + x) + 3] < 54) continue;
          const px = l + x,
            py = u + y;
          points.push(py * w + px);
          left = Math.min(left, px);
          end = Math.max(end, px + 1);
          top = Math.min(top, py);
          base = Math.max(base, py + 1);
        }
      if (points.length) strips.push({ kind, color, points, left, top, right: end, bottom: base, stride });
    }
    function surface(node, kind) {
      const r = inside(node),
        st = getComputedStyle(node);
      const rad = Math.min(parseFloat(st.borderTopLeftRadius) || 0, r.w / 2, r.h / 2);
      layer(kind, st.backgroundColor, r, (c) => {
        c.beginPath();
        if (c.roundRect) c.roundRect(r.x, r.y, r.w, r.h, rad);
        else c.rect(r.x, r.y, r.w, r.h);
        c.fill();
      });
    }
    function bitmap(image) {
      const r = inside(image);
      if (!image.complete || !image.naturalWidth) return;
      layer('logo', '#b48050', r, (c) => {
        c.drawImage(image, r.x, r.y, r.w, r.h);
        if (image === el && t.nightCap) c.drawImage(window.__hogNightCap, r.x, r.y, r.w, r.h);
      });
    }
    function vector(svg) {
      const r = inside(svg),
        hand = svg.querySelector('.ink-script');
      const shapes = (hand || svg).querySelectorAll('path,circle,line,rect,polyline,polygon,ellipse');
      layer(
        hand ? 'signature' : svg.closest('.btn-primary') ? 'label' : 'icon',
        getComputedStyle(svg).color,
        r,
        (c) => {
          for (const sh of shapes) {
            if (!hand && !visible(sh)) continue;
            if (sh.closest('defs,clipPath,mask')) continue;
            const m = sh.getScreenCTM();
            if (!m) continue;
            const st = getComputedStyle(sh),
              val = (key) => parseFloat(sh.getAttribute(key)) || 0;
            c.setTransform(m.a, m.b, m.c, m.d, m.e - box.left, m.f - box.top);
            const path = new Path2D(sh.getAttribute('d') || '');
            switch (sh.localName) {
              case 'line':
                path.moveTo(val('x1'), val('y1'));
                path.lineTo(val('x2'), val('y2'));
                break;
              case 'rect':
                path.rect(val('x'), val('y'), val('width'), val('height'));
                break;
              case 'circle':
                path.arc(val('cx'), val('cy'), val('r'), 0, TAU);
                break;
              case 'ellipse':
                path.ellipse(val('cx'), val('cy'), val('rx'), val('ry'), 0, 0, TAU);
                break;
              case 'polygon':
              case 'polyline':
                for (let i = 0; i < sh.points.numberOfItems; i++) {
                  const p = sh.points.getItem(i);
                  path.lineTo(p.x, p.y);
                }
                if (sh.localName === 'polygon') path.closePath();
            }
            if (st.fill !== 'none' && st.fill !== 'transparent' && +st.fillOpacity > 0.15 && +st.opacity > 0.15)
              c.fill(path);
            if (st.stroke !== 'none') {
              c.lineWidth = parseFloat(st.strokeWidth) || 1;
              c.lineCap = st.strokeLinecap;
              c.lineJoin = st.strokeLinejoin;
              c.stroke(path);
            }
          }
        }
      );
    }
    if (el instanceof HTMLImageElement) {
      bitmap(el);
      return strips;
    }
    if (el.dataset.infNavPart === 'surface') {
      surface(el, 'surface');
      return strips;
    }
    if (el.hasAttribute('data-inf-footer-line')) {
      surface(el, 'rule');
      return strips;
    }
    for (const button of el.querySelectorAll('.btn-primary')) if (visible(button)) surface(button, 'button');
    // A one-pixel rule is not part of the text's bounding rectangle.
    for (const link of el.querySelectorAll('.mail-link'))
      if (visible(link)) {
        const st = getComputedStyle(link),
          r = inside(link),
          line = parseFloat(st.borderBottomWidth);
        if (!line) continue;
        r.y += r.h - line;
        r.h = line;
        layer('rule', st.borderBottomColor, r, (c) => c.fillRect(r.x, r.y, r.w, r.h));
      }
    for (const mark of el.querySelectorAll('.hl'))
      if (visible(mark)) {
        for (const rect of mark.getClientRects()) {
          const r = {
            x: rect.left - box.left,
            y: rect.top - box.top + rect.height * 0.62,
            w: rect.width,
            h: rect.height * 0.38,
          };
          layer('highlight', getComputedStyle(mark).color, r, (c) => c.fillRect(r.x, r.y, r.w, r.h));
        }
      }
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT),
      range = document.createRange();
    for (let node; (node = walker.nextNode());) {
      const parent = node.parentElement;
      if (!node.data.trim() || parent.closest('svg') || !visible(parent)) continue;
      const style = getComputedStyle(parent);
      const upright = style.fontSynthesis === 'none' && /\p{Script=Han}/u.test(node.data);
      const font = [upright ? 'normal' : style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(
        ' '
      );
      const spans = [];
      let offset = 0;
      for (const char of node.data) {
        const start = offset;
        offset += char.length;
        if (!char.trim()) continue;
        range.setStart(node, start);
        range.setEnd(node, offset);
        const r = range.getBoundingClientRect();
        if (r.width < 0.5 || r.height < 3) continue;
        const x = r.left - box.left,
          y = r.top - box.top;
        let row = spans.at(-1);
        if (!row || Math.abs(row.y - y) > 1) {
          row = { x, y, w: 0, h: r.height, items: [] };
          spans.push(row);
        }
        row.w = Math.max(row.w, x - row.x + r.width);
        row.items.push({ char, x: x + r.width / 2 - (parseFloat(style.letterSpacing) || 0) / 2 });
      }
      for (const row of spans) {
        layer(parent.closest('.btn-primary') ? 'label' : 'text', style.color, row, (c) => {
          c.font = font;
          c.textAlign = 'center';
          c.textBaseline = 'alphabetic';
          const metrics = c.measureText('Hg');
          const shift = Number.isFinite(metrics.fontBoundingBoxAscent)
            ? (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
            : parseFloat(style.fontSize) * 0.36;
          const baseline = row.y + row.h / 2 + shift;
          for (const glyph of row.items) c.fillText(glyph.char, glyph.x, baseline);
        });
      }
    }
    for (const svg of el.querySelectorAll('svg')) if (visible(svg)) vector(svg);
    for (const image of el.querySelectorAll('img')) if (visible(image)) bitmap(image);
    for (const line of el.querySelectorAll('.kicker-line,.nav-indicator.is-visible'))
      if (visible(line)) surface(line, 'rule');
    return strips;
  }
  // Project a bit of ink onto the nearest edge of the SAME lattice used by
  // ashContour. Along either axis its crossing is exactly linear. Evaluating
  // the noise again (or interpolating all four corners) gives a different
  // instant, most noticeably on a wavy front and on narrow strokes.
  function attachment(field, x, y) {
    const { nx, ny, sx, sy } = field,
      rows = field.field;
    const u = clamp(x / sx, 0, nx),
      v = clamp(y / sy, 0, ny);
    const i = clamp(Math.round(u), 1, nx - 1),
      j = clamp(Math.round(v), 1, ny - 1);
    if (Math.abs(u - i) * sx < Math.abs(v - j) * sy) {
      const k = Math.min(ny - 1, Math.floor(v));
      const a = rows[k + 1][i + 1],
        b = rows[k + 2][i + 1];
      return { x: i * sx, y, threshold: a + (b - a) * (v - k) };
    }
    const k = Math.min(nx - 1, Math.floor(u)),
      row = rows[j + 1];
    const a = row[k + 1],
      b = row[k + 2];
    return { x, y: j * sy, threshold: a + (b - a) * (u - k) };
  }
  // One representative ink pixel per small occupied region. Reservoir
  // sampling keeps fine strokes, holes, round corners and detached dots,
  // with no regular rows of particles or empty line boxes casting dust.
  function scatter(t, layer, rnd, navDust) {
    const { kind, color, points, left, top, right, bottom } = layer;
    const surface = kind === 'surface',
      rule = kind === 'rule',
      rim = kind === 'rim';
    const solid = kind === 'logo' || kind === 'button',
      fine = kind === 'signature' || kind === 'icon' || rule;
    const accent = kind === 'highlight',
      label = kind === 'label';
    const pitch = surface ? 4.7 : rim ? 2.7 : solid ? 2.03 : fine ? 1.45 : accent ? 2.7 : 1.67;
    const cols = Math.ceil((right - left) / pitch);
    const n = cols * Math.ceil((bottom - top) / pitch);
    const selected = new Int32Array(n),
      seen = new Uint16Array(n);
    for (const q of points) {
      const col = Math.floor(((q % t.w) - left) / pitch),
        row = Math.floor((Math.floor(q / t.w) - top) / pitch);
      const k = row * cols + col;
      if (++seen[k] === 1 || rnd() * seen[k] < 1) selected[k] = q;
    }
    const ceiling = !!t.el.dataset.infNavPart,
      palette = ashColors(t.theme);
    const glass = ceiling && surface;
    // Redistribute the old rim into the breeze. Keep the grains that cling
    // to the glass faint, and let the airborne dust carry the transition.
    const near = glass ? 0.72 : surface ? 0.92 : solid ? 0.57 : fine ? 0.46 : 0.57;
    const chips = glass || rim || rule ? 0.05 : surface ? 0.09 : 0.2;
    let airborne = 0;
    function emit(q, rnd, extra = false) {
      const x = (q % t.w) + 0.5,
        y = Math.floor(q / t.w) + 0.5;
      const p = attachment(t.field, x, y);
      // Sparse backing material and thin strokes shed mostly fine dust.
      // The grains which stay near the tear use the very same release event
      // and motion law as the larger flakes caught by the wind.
      const short = !extra && (label || accent || rnd() < near);
      const flake = !extra && !short && rnd() < chips;
      if (!short) airborne++;
      const variant = Math.floor(rnd() * 3);
      const life = short ? 212 + rnd() * 172 : 1370 + rnd() * 2130;
      const size = extra
        ? 1.55 + rnd() * 1.65
        : short
          ? 1.39 + rnd() * 1.44
          : 0.8 * (flake ? 3.9 + rnd() * 6.4 : 1.6 + rnd() * 3.15);
      const ink = surface || rim ? palette[1] : color;
      const weight = glass
        ? short
          ? 0.095
          : 0.44
        : ceiling && short
          ? 0.62
          : surface
            ? short
              ? 0.48
              : 0.24
            : rim
              ? 0.58
              : rule
                ? 0.76
                : accent
                  ? 0.57
                  : 1;
      const dx = flake ? 42 + rnd() * 126 : 100 + rnd() * 180;
      const dy = ceiling ? 18 + rnd() * 105 : -18 - rnd() * 135;
      const turn = (rnd() - 0.5) * 8,
        phase = rnd() * TAU;
      const alpha = weight * (flake ? 0.98 : 0.61 + rnd() * 0.38);
      const tint = palette[flake ? variant : Math.floor(rnd() * 4)];
      // Resolve colors once. No sprite lookups or string keys in the frame loop.
      t.dust.push({
        x: p.x,
        y: p.y,
        threshold: p.threshold,
        life: Math.min(DUST - p.threshold, life),
        dx,
        dy,
        turn,
        phase,
        size,
        alpha,
        variant,
        flake,
        short,
        pigment: sprite(ink, variant, flake),
        ash: sprite(tint, variant, flake),
      });
    }
    for (let k = 0; k < n; k++) if (seen[k]) emit(selected[k], rnd);
    if (!navDust) return;
    // Sample the actual glass, glyphs and icons. Only add fine drifting ash,
    // without creating a second rim or increasing the number of large flakes.
    const count = Math.round(airborne * (glass ? 0.07 : 0.09));
    for (let i = 0; i < count; i++) {
      const index = Math.floor(((i + navDust()) * points.length) / count);
      emit(points[index], navDust, true);
    }
  }
  function prepareWind(t) {
    const { el } = t,
      w = el.offsetWidth,
      h = el.offsetHeight,
      dark = isDark();
    const cap = window.__hogNightCap;
    const nightCap =
      el.classList.contains('hero-logo') &&
      document.documentElement.hasAttribute('data-hog-night') &&
      !!(cap && cap.complete && cap.naturalWidth);
    const logo = el instanceof HTMLImageElement ? el : el.dataset.infNavPart ? el.querySelector('img') : null;
    const decoded = logo?.naturalWidth || 0;
    const sheet = el.matches('.about-body') ? el.querySelector('.ink-leaf') : null;
    const side = sheet ? (sheet.classList.contains('turned') ? 'back' : 'front') : '';
    const fonts = document.fonts?.status;
    if (
      t.field &&
      w === t.w &&
      h === t.h &&
      dark === t.theme &&
      nightCap === t.nightCap &&
      decoded === t.decoded &&
      t.side === side &&
      fonts === t.fonts
    )
      return;
    t.decoded = decoded;
    t.side = side;
    t.fonts = fonts;
    t.w = w;
    t.h = h;
    t.theme = dark;
    t.nightCap = nightCap;
    t.version = -1;
    t.dust = [];
    const layers = material(t);
    // Use the painted extent, not the layout width of the enclosing block.
    // The heading and its kicker, for instance, still share one wind front.
    let left = w,
      top = h,
      right = 0,
      bottom = 0;
    for (const l of layers) {
      left = Math.min(left, l.left);
      top = Math.min(top, l.top);
      right = Math.max(right, l.right);
      bottom = Math.max(bottom, l.bottom);
    }
    if (!layers.length) {
      left = top = 0;
      right = w;
      bottom = h;
    }
    const nav = el.dataset.infNavPart;
    if (nav) {
      // Glass spans the whole header. The lettering and icons are inset,
      // but must break up at the same screen coordinates as the glass.
      const box = el.parentElement.getBoundingClientRect(),
        r = el.getBoundingClientRect();
      left = box.left - r.left;
      top = box.top - r.top;
      right = left + box.width;
      bottom = top + box.height;
      t.navFade = navFeather(t, box.width, box.height, left, top);
    }
    const front = ashTiming({ seed: t.navSeed ?? t.seed, w: right - left, h: bottom - top, nav });
    t.field = ashField(t, (x, y) => front(x - left, y - top));

    // A separate stream keeps every existing particle on its original path.
    const stream = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const random = stream(t.seed),
      navDust = nav ? stream(~t.seed) : null;
    for (const layer of layers) scatter(t, layer, random, navDust);
    // Keep both directions deterministic. An already detached flake may
    // continue flying, but a new one cannot be born on a vanished stroke.
    t.dust.sort((a, b) => a.threshold - b.threshold);
  }
  // Keep production's sweep, right down to the release time of each cell.
  // Interpolate its offsets from the wind field. The wind contributes only
  // the fine detail between samples, never a second, independent wave.
  function cardField(t) {
    const wind = ashTiming(t);
    const delta = t.rows.map((row, j) => row.map((ms, i) => ms - wind((i + 0.5) * t.sx, (j + 0.5) * t.sy)));
    return ashField(t, (x, y) => {
      const u = clamp(x / t.sx - 0.5, 0, t.nx - 1),
        v = clamp(y / t.sy - 0.5, 0, delta.length - 1);
      const i = Math.floor(u),
        j = Math.floor(v),
        k = Math.min(i + 1, t.nx - 1);
      const a = delta[j],
        b = delta[Math.min(j + 1, delta.length - 1)];
      const upper = a[i] + (a[k] - a[i]) * (u - i),
        lower = b[i] + (b[k] - b[i]) * (u - i);
      return clamp(wind(x, y) + upper + (lower - upper) * (v - j), 210, 4310);
    });
  }

  function prepareAsh(t) {
    if (!t.projectCard) return prepareWind(t);
    const { el } = t,
      w = el.offsetWidth,
      h = el.offsetHeight,
      dark = isDark();
    if (t.field && w === t.w && h === t.h && t.theme === dark) return;
    t.w = w;
    t.h = h;
    t.theme = dark;
    const sample = cardInk(el);
    let seed = t.seed;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const nx = Math.max(1, Math.min(76, Math.round(w / 6))),
      ny = Math.max(1, Math.min(38, Math.round(h / 6)));
    t.sx = w / nx;
    t.sy = h / ny;
    t.version = -1;
    t.rows = [];
    t.dust = [];
    t.nx = nx;
    // One connected erosion front sweeps across each block; fine noise breaks its edge.
    const phase = random() * TAU;

    for (let j = 0; j < ny; j++) {
      const row = [];
      t.rows.push(row);
      for (let i = 0; i < nx; i++) {
        const u = (i + 0.5) / nx,
          v = (j + 0.5) / ny;
        const band =
          0.67 * (1 - u) + 0.21 * (1 - v) + 0.045 * Math.sin(v * 14 + phase) + 0.035 * Math.sin(u * 34 + v * 23);
        const threshold = 210 + clamp(band + random() * 0.075) * 4100;
        row.push(threshold);
        const x = (i + 0.21 + random() * 0.58) * t.sx,
          y = (j + 0.21 + random() * 0.58) * t.sy,
          ink = sample(x, y);
        if (!ink || random() > Math.min(1, ink[1] * 1.6)) continue;
        const count = ink[1] >= 0.45 ? 5 : ink[1] >= 0.25 ? 3 : 1;
        for (let k = 0; k < count; k++) {
          const flake = k === 0,
            life = Math.min(DUST - threshold, 1370 + random() * 2130);
          const color = flake && ink[1] > 0.4 ? ink[0] : ashColors(t.theme)[Math.floor(random() * 4)];
          t.dust.push({
            x: x + (random() - 0.5) * t.sx * 0.72,
            y: y + (random() - 0.5) * t.sy * 0.72,
            threshold,
            life,
            dx: flake ? 42 + random() * 126 : 100 + random() * 180,
            dy: -18 - random() * 135,
            turn: (random() - 0.5) * 8,
            phase: random() * TAU,
            size: flake ? 3.9 + random() * 6.4 : 1.6 + random() * 3.15,
            alpha: flake ? 0.98 : 0.56 + random() * 0.43,
            color,
            variant: Math.floor(random() * 3),
            flake,
          });
        }
      }
    }

    t.field = cardField(t);
  }
  function cut(t) {
    if (t.time === 0 || t.time === DUST) {
      clearClip(t);
      setGone(t, t.time === DUST);
      return;
    }
    // The DOM mask and the canvas share the frame timestamp even on a
    // 120 Hz display, dropped frames and the faster reverse clock.

    if (t.time < (t.navFade?.first ?? t.field.first)) {
      if (t.version !== -1 || t.el.hasAttribute('data-snap-gone') || t.el.hasAttribute('data-snap-clipping')) {
        clearClip(t);
        setGone(t, false);
      }
      return;
    }
    const at = t.time;
    if (at === t.version) return;
    t.version = at;
    // A clip-path on a backdrop-filter can discard the mask's alpha in
    // Chromium. The glass needs just one soft mask, with no hard cutoff.
    if (t.navFade?.glass) {
      if (at >= t.navFade.last) {
        clearClip(t);
        setGone(t, true);
        return;
      }
      t.el.style.setProperty('--inf-nav-fade', t.navFade.image(at));
      t.el.style.setProperty('--inf-cut', 'none');
      t.el.setAttribute('data-snap-clipping', '');
      setGone(t, false, true);
      return;
    }

    const path = ashContour(t, at);
    if (path && t.navFade) t.el.style.setProperty('--inf-nav-fade', t.navFade.image(at));
    if (path) {
      const clip = `path('${path}')`;
      t.el.style.setProperty('--inf-cut', clip);
      t.el.setAttribute('data-snap-clipping', '');
      const face = hogFace(t.el);
      if (face) {
        face.style.setProperty('--inf-cut', clip);
        face.setAttribute('data-snap-clipping', '');
      }
      setGone(t, false, true);
    } else {
      clearClip(t);
      setGone(t, true);
    }
  }
  const lightAsh = ['#332921', '#5e4836', '#7b604a', '#a48060'];
  const darkAsh = ['#e5cbaa', '#bc9879', '#a2917d', '#786658'];
  const ashColors = (dark) => (dark ? darkAsh : lightAsh);
  const sprites = new Map();
  const tornAsh = [
    [
      1.5, 16.0, 6.7, 12.3, 7.7, 7.3, 15.0, 6.0, 18.1, 2.3, 25.3, 4.8, 24.3, 9.8, 30.5, 11.0, 26.4, 18.5, 27.4, 22.2,
      19.1, 23.5, 13.9, 29.7, 7.7, 26.0, 8.8, 19.7,
    ],
    [
      1.5, 9.1, 10.1, 8.0, 13.3, 2.3, 18.7, 6.9, 25.1, 5.7, 24.1, 10.3, 30.5, 16.0, 27.3, 24.0, 23.0, 21.7, 18.7,
      29.7, 14.4, 24.0, 11.2, 25.1, 7.9, 17.1, 4.7, 18.3,
    ],
    [
      1.5, 23.9, 11.2, 11.0, 14.4, 12.4, 18.7, 3.7, 24.1, 6.6, 30.5, 2.3, 27.3, 15.3, 28.4, 18.2, 23.0, 22.5, 20.8,
      29.7, 12.2, 29.7, 6.9, 25.4, 3.6, 29.7,
    ],
    [
      1.5, 12.7, 2.7, 3.6, 8.8, 6.2, 13.6, 2.3, 18.4, 8.8, 26.9, 10.1, 30.5, 19.3, 24.5, 20.6, 23.2, 29.7, 18.4,
      25.8, 10.0, 29.7, 6.3, 20.6, 1.5, 19.3,
    ],
    [
      1.5, 18.5, 9.0, 11.0, 7.9, 6.0, 15.5, 7.3, 24.1, 2.3, 23.0, 8.5, 30.5, 13.5, 24.1, 16.0, 23.0, 21.0, 15.5,
      22.2, 9.0, 29.7, 6.9, 23.5, 1.5, 26.0,
    ],
  ];
  // Reuse the torn silhouettes of the fine-grained reference. A few chipped
  // edges and thin spots live in the cached sprite, not the flight simulation.
  // Never consume a random value from the trajectory or from the frame loop.
  function ashFlake(ctx, color, variant, flake) {
    const outline = tornAsh[flake ? variant : (variant + 3) % tornAsh.length];
    let seed = 7127 + variant * 701 + (flake ? 1297 : 0);
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < outline.length; i += 2) {
      const x = outline[i],
        y = outline[i + 1];
      const xx = outline[(i + 2) % outline.length],
        yy = outline[(i + 3) % outline.length];
      const dx = xx - x,
        dy = yy - y;
      if (!i) ctx.moveTo(x, y);
      if (flake) {
        const rough = (rnd() - 0.5) * 0.53;
        ctx.lineTo(x + dx * 0.53 - dy * rough, y + dy * 0.53 + dx * rough);
      }
      ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.fill();
    if (!flake) return;
    ctx.save();
    ctx.clip();
    ctx.globalCompositeOperation = 'destination-out';
    const wash = ctx.createLinearGradient(2, 27, 26, 4);
    wash.addColorStop(0, 'rgba(0,0,0,.26)');
    wash.addColorStop(0.55, 'rgba(0,0,0,.02)');
    wash.addColorStop(1, 'rgba(0,0,0,.14)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    for (let i = 0; i < 13; i++) {
      const radius = 0.4 + 1.1 * rnd();
      ctx.beginPath();
      ctx.arc(3 + 26 * rnd(), 5 + 22 * rnd(), radius, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  function sprite(color, variant, flake) {
    const key = `${color}/${variant}/${flake}`;
    if (sprites.has(key)) return sprites.get(key);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 32;
    const ctx = cv.getContext('2d');
    ashFlake(ctx, color, variant, flake);
    sprites.set(key, cv);
    return cv;
  }
  // The grain fits in a rectangle with half-sides .65 and .53 times
  // size. Use a conservative radius at every rotation, plus two device
  // pixels for filtering. A trail or halo can still reach the viewport.
  function grainInView(x, y, size) {
    const pad = size + 2 / scale;
    return x >= -pad && x <= width + pad && y >= -pad && y <= height + pad;
  }
  function paintWind(t, r) {
    const rewind = run.kind === 'rewind';
    const haze = ashHaze(t.theme);
    const scale = b.getTransform();
    b.save();
    let transformed = false;
    for (const p of t.dust) {
      const elapsed = t.time - p.threshold;
      if (elapsed < 0) break;
      if (elapsed >= p.life) continue;
      const age = elapsed / p.life;
      // Ease away from the stroke for a few frames. After detachment the
      // original drift, eddies, rotation and gravity are unchanged.
      const lift = smooth(elapsed / 186);
      const a = p.short ? elapsed * 0.000285 * lift : age * lift;
      const drift = a * (0.7 + 0.3 * a),
        gust = Math.sin(p.phase + a * 7);
      const x = r.left + p.x + p.dx * drift + gust * 24 * a;
      const y = r.top + p.y + p.dy * drift + Math.cos(p.phase + a * 5) * 19 * a + 32 * a * a;
      if (x < -28 || x > width + 28 || y < -28 || y > height + 28) continue;
      const fade = 1 - smooth(p.short ? (age - 0.14) / 0.86 : (age - 0.36) / 0.64);
      const alpha = p.alpha * fade;
      if (alpha < 0.008) continue;
      const trail = p.flake ? smooth((a - 0.04) / 0.07) : 0;
      if (transformed && (!p.flake || (trail && (p.variant === 0 || rewind)))) {
        b.setTransform(scale);
        transformed = false;
      }
      if (trail && p.variant === 0) {
        b.globalAlpha = alpha * 0.31 * trail;
        const s = 18 + 36 * a;
        b.drawImage(haze, x - s, y - s * 0.56, s * 2, s * 1.12);
      }
      if (trail && rewind && p.variant !== 2) {
        b.globalAlpha = alpha * 0.48 * trail;
        b.strokeStyle = t.theme ? '#a0dfb0' : '#49865c';
        b.lineWidth = p.variant === 0 ? 1.1 : 0.65;
        const tail = 3 + a * 20;
        b.beginPath();
        b.moveTo(x, y);
        b.quadraticCurveTo(x + tail * 0.55, y - tail * 0.21, x + tail, y - tail * 0.45);
        b.stroke();
      }
      const size = p.size * (1 - 0.26 * age) * (p.short ? 1 : 0.71 + 0.29 * lift);
      if (!grainInView(x, y, size)) continue;
      const w = size * 1.3,
        h = size * 1.06 * (0.68 + 0.32 * Math.cos(a * 6 + p.phase) ** 2);
      // Blend the surface pigment into the existing ash palette without a
      // frame where the fresh grain is transparent or a sudden color swap.
      const mix = p.short ? 0 : smooth((elapsed - 40) / (p.flake ? 480 : 233));
      let left = x - w * 0.5,
        top = y - h * 0.5;
      // The fine grains already have irregular, oriented silhouettes. Only
      // the larger flakes need a rotated canvas basis on every draw.
      if (p.flake) {
        const angle = p.phase + p.turn * a,
          cos = Math.cos(angle),
          sin = Math.sin(angle);
        b.setTransform(scale.a * cos, scale.d * sin, -scale.a * sin, scale.d * cos, scale.a * x, scale.d * y);
        transformed = true;
        left = -w * 0.5;
        top = -h * 0.5;
      }
      if (mix < 1) {
        b.globalAlpha = alpha * (1 - mix * mix);
        b.drawImage(p.pigment, left, top, w, h);
      }
      if (mix > 0) {
        b.globalAlpha = alpha * mix;
        b.drawImage(p.ash, left, top, w, h);
      }
    }
    b.restore();
  }
  function dust(t, r) {
    if (!t.projectCard) return paintWind(t, r);
    const x = r.left,
      y = r.top,
      rewindMode = run.kind === 'rewind';
    // Keep canvas transforms and blending in the original order. Each
    // flake can switch between just two cached sprites on either timeline.
    const palette = ashColors(t.theme);
    const haze = ashHaze(t.theme);
    let clouds = 0;
    for (const p of t.dust) {
      const age = (t.time - p.threshold) / p.life;
      if (age < 0 || age >= 1) continue;
      const drift = age * (0.7 + 0.3 * age),
        gust = Math.sin(p.phase + age * 7);
      const px = x + p.x + p.dx * drift + gust * 24 * age;
      const py = y + p.y + p.dy * drift + Math.cos(p.phase + age * 5) * 19 * age + 32 * age * age;
      if (px < -28 || px > width + 28 || py < -28 || py > height + 28) continue;
      const size = p.size * (1 - 0.26 * age) * 0.8,
        a = p.alpha * (1 - smooth((age - 0.36) / 0.64));
      if (p.flake && p.variant === 0 && age > 0.06 && age < 0.91 && clouds++ < 120) {
        b.globalAlpha = a * 0.31;
        const s = 18 + 36 * age;
        b.drawImage(haze, px - s, py - s * 0.56, s * 2, s * 1.12);
      }
      if (rewindMode && p.flake && age > 0.06 && p.variant !== 2) {
        b.globalAlpha = a * 0.48;
        b.strokeStyle = t.theme ? '#a0dfb0' : '#49865c';
        b.lineWidth = p.variant === 0 ? 1.1 : 0.65;
        const tail = 3 + age * 20;
        b.beginPath();
        b.moveTo(px, py);
        b.quadraticCurveTo(px + tail * 0.55, py - tail * 0.21, px + tail, py - tail * 0.45);
        b.stroke();
      }
      if (!grainInView(px, py, size)) continue;
      b.save();
      b.translate(px, py);
      b.rotate(p.phase + p.turn * age);
      b.globalAlpha = a;
      const grain = age > 0.18 && p.flake
        ? (p.ash ??= sprite(palette[p.variant], p.variant, true))
        : (p.pigment ??= sprite(p.color, p.variant, p.flake));
      b.drawImage(
        grain,
        -size * 0.65,
        -size * 0.53,
        size * 1.3,
        size * 1.06 * (0.68 + 0.32 * Math.cos(age * 6 + p.phase) ** 2)
      );
      b.restore();
    }
    b.globalAlpha = 1;
  }
  function ashHaze(dark) {
    const key = dark ? 'haze-dark' : 'haze-light';
    if (!sprites.has(key)) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const c = cv.getContext('2d'),
        rgb = dark ? '178,154,129' : '82,61,46';
      glow(c, 32, 32, 32, rgb, 0.31);
      sprites.set(key, cv);
    }
    return sprites.get(key);
  }
  function glow(ctx, x, y, r, rgb, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.35, `rgba(${rgb},${alpha * 0.43})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function canvasSize() {
    const r=back.getBoundingClientRect();
    const w=Math.round(r.width), h=Math.round(r.height), d=Math.min(devicePixelRatio || 1, 1.5);
    if (w===width && h===height && d===scale) return;
    width=w;height=h;scale=d;
    for (const c of [back,front]) {c.width=w*d;c.height=h*d;c.getContext('2d').setTransform(d,0,0,d,0,0);}
  }
  const idleArt = $$('[data-inf-reference]');
  const idleBitmap = new Image();
  let idleReady = false;
  idleBitmap.onload = () => {
    idleReady = idleBitmap.naturalWidth === FRAME_SIZE && idleBitmap.naturalHeight === FRAME_SIZE;
  };
  const idleHref = idleArt?.getAttribute('href') || idleArt?.getAttributeNS?.('http://www.w3.org/1999/xlink', 'href');
  if (idleHref) idleBitmap.src = idleHref;
  const poseCanvas = $$('[data-inf-sprite]');
  const painter = poseCanvas.getContext('2d');
  const spriteLayer = poseCanvas.closest('foreignObject');
  const atlases = {};
  let loadStarted = false;
  let lastPose = -1;
  function prepareAtlases() {
    if (loadStarted || motion.matches || !painter) return;
    loadStarted = true;
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      if (image.naturalWidth === FRAME_SIZE * FRAME_COUNT && image.naturalHeight === FRAME_SIZE) {
        atlases.snap = image;
      }
    };
    image.src = SNAP_SPRITE_URL;
  }
  function still() {
    idleArt.removeAttribute('visibility');
    spriteLayer.setAttribute('visibility', 'hidden');
    lastPose = -1;
  }
  function pose(e) {
    if (e >= GESTURE) {
      if (lastPose >= 0) still();
      return;
    }
    const cell = Math.floor(e / GESTURE * FRAME_COUNT);
    if (cell === lastPose) return;
    if (run.kind === 'rewind') {
      if (cell === 0 || cell === FRAME_COUNT - 1) {
        idleArt.removeAttribute('visibility');
        spriteLayer.setAttribute('visibility', 'hidden');
        lastPose = cell;
        return;
      }
      renderRewindFrame(painter, cell);
    } else {
      const image = atlases[run.kind];
      if (!image) { if (lastPose >= 0) still(); return; }
      painter.clearRect(0, 0, FRAME_SIZE, FRAME_SIZE);
      painter.drawImage(image, cell * FRAME_SIZE, 0, FRAME_SIZE, FRAME_SIZE, 0, 0, FRAME_SIZE, FRAME_SIZE);
    }
    idleArt.setAttribute('visibility', 'hidden');
    spriteLayer.setAttribute('visibility', 'visible');
    lastPose = cell;
  }
  function clearFX() {
    back.hidden=front.hidden=true;
    still();
    sprites.clear();
    for (const canvas of [back,front]) canvas.width=canvas.height=1;
    width=height=0;
  }

  /* 整体统一光源的轻锻金金属材质（圆柱体手指 + 弧面锻金手背 + 立体护腕 + 宝石金属包边） */
  function metalFingerFill(ctx, x, fw) {
    const g = ctx.createLinearGradient(x, 0, x + fw, 0);
    g.addColorStop(0, '#b58200');
    g.addColorStop(.26, '#f0ca4c');
    g.addColorStop(.54, '#cf9c06');
    g.addColorStop(.84, '#8d5b00');
    g.addColorStop(1, '#ba880a');
    return g;
  }
  function drawCuffArmor(ctx, x0, x1, x2, x3, yTop, yBot) {
    const cuffG = ctx.createLinearGradient(x3, yTop, x2, yTop);
    cuffG.addColorStop(0, '#a87400');
    cuffG.addColorStop(.22, '#edc748');
    cuffG.addColorStop(.46, '#d3a00a');
    cuffG.addColorStop(.78, '#8a5800');
    cuffG.addColorStop(.94, '#b38008');
    cuffG.addColorStop(1, '#855300');
    ctx.fillStyle = cuffG;
    ctx.beginPath(); ctx.moveTo(x0, yTop); ctx.lineTo(x1, yTop); ctx.lineTo(x2, yBot); ctx.lineTo(x3, yBot); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    const topShade = ctx.createLinearGradient(0, yTop, 0, yTop + 4.0);
    topShade.addColorStop(0, 'rgba(84, 46, 0, .36)');
    topShade.addColorStop(1, 'rgba(84, 46, 0, 0)');
    ctx.fillStyle = topShade; ctx.fillRect(x3 - 2, yTop, x2 - x3 + 4, 4.5);
    ctx.fillStyle = 'rgba(72, 38, 0, .30)'; ctx.fillRect(x3 - 2, yBot - 1.4, x2 - x3 + 4, 1.8);
    ctx.restore();
    ctx.strokeStyle = '#7c4c00'; ctx.lineWidth = 1.45; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(30.5, yTop); ctx.lineTo(34.3, yTop + 3.0); ctx.lineTo(30.8, yBot);
    ctx.moveTo(41.2, yTop + 5.5); ctx.lineTo(41.2, yBot);
    ctx.moveTo(53.0, yTop); ctx.lineTo(49.6, yTop + 3.0); ctx.lineTo(53.2, yBot);
    ctx.stroke();
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 236, 158, .38)'; ctx.lineWidth = .68;
    ctx.beginPath();
    ctx.moveTo(35.3, yTop + 3.4); ctx.lineTo(31.8, yBot - .8);
    ctx.moveTo(42.2, yTop + 5.8); ctx.lineTo(42.2, yBot - .8);
    ctx.moveTo(50.6, yTop + 3.2); ctx.lineTo(54.1, yBot - .8);
    ctx.stroke();
    ctx.restore();
  }
  function drawPalmArmor(ctx, shift = 0) {
    ctx.beginPath();
    ctx.moveTo(25.2, 35.0); ctx.quadraticCurveTo(25.4, 31.8, 28.8, 31.6);
    ctx.lineTo(52.4, 30.8); ctx.quadraticCurveTo(55.8, 31.2, 56.0, 35.2);
    ctx.lineTo(56.0, 48.2); ctx.quadraticCurveTo(55.6, 55.6, 53.0, 56.8);
    ctx.lineTo(30.4, 56.8); ctx.quadraticCurveTo(26.4, 55.0, 25.4, 47.4);
    ctx.closePath();
    const baseG = ctx.createLinearGradient(25, 34, 56, 46);
    baseG.addColorStop(0, '#b58100');
    baseG.addColorStop(.24, '#ecc648');
    baseG.addColorStop(.52, '#d29f08');
    baseG.addColorStop(.86, '#966300');
    baseG.addColorStop(1, '#b88508');
    ctx.fillStyle = baseG;
    ctx.fill();
    ctx.save(); ctx.clip();
    const dome = ctx.createRadialGradient(36.0 + shift * .35, 39.5, 2, 40.0, 44.5, 20);
    dome.addColorStop(0, 'rgba(255, 241, 178, .24)');
    dome.addColorStop(.55, 'rgba(255, 232, 140, .05)');
    dome.addColorStop(1, 'rgba(84, 46, 0, .20)');
    ctx.fillStyle = dome; ctx.fillRect(24, 30, 34, 28);
    const botShade = ctx.createLinearGradient(0, 51.5, 0, 57.2);
    botShade.addColorStop(0, 'rgba(84, 46, 0, 0)');
    botShade.addColorStop(1, 'rgba(84, 46, 0, .26)');
    ctx.fillStyle = botShade; ctx.fillRect(24, 50, 34, 8);
    ctx.strokeStyle = 'rgba(255, 242, 182, .44)'; ctx.lineWidth = .85;
    ctx.beginPath(); ctx.moveTo(27.0, 32.1); ctx.lineTo(52.2, 31.3); ctx.stroke();
    ctx.restore();
  }
  function drawMetalGem(ctx, cx, cy, rx, ry, c, gVal) {
    const lerp = (a, bv, t) => a + (bv - a) * t;
    ctx.fillStyle = '#845400';
    ctx.beginPath(); ctx.ellipse(cx, cy, rx + .68, ry + .68, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 236, 160, .42)'; ctx.lineWidth = .55;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx + .60, ry + .60, 0, Math.PI * .95, Math.PI * 1.85); ctx.stroke();
    const grad = ctx.createRadialGradient(cx - rx * .28, cy - ry * .3, rx * .12, cx, cy, Math.max(rx, ry) * 1.15);
    grad.addColorStop(0, gVal > .3 ? c.hot : c.hi);
    grad.addColorStop(.55, c.mid);
    grad.addColorStop(1, c.deep);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = gVal > .2 ? '#ffffff' : c.spec;
    ctx.globalAlpha = lerp(.72, 1, gVal);
    ctx.beginPath(); ctx.ellipse(cx - rx * .3, cy - ry * .28, Math.max(.75, rx * .32), Math.max(.75, ry * .28), -.4, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }

  /* 精确复刻 thanos_idle.png 的大拇指轮廓与两道 "\" 斜向暗金甲片（统一锻金受光） */
  function drawGauntletThumb(ctx, curl) {
    const lerp = (a, b, t) => a + (b - a) * t;
    ctx.save();
    ctx.translate(lerp(57.2, 54.4, curl), lerp(47.2, 46.6, curl));
    ctx.rotate(lerp(0, -0.54, curl));
    ctx.scale(lerp(1, 0.88, curl), lerp(1, 0.74, curl));
    const tg = ctx.createLinearGradient(-1, -15, 10, 4);
    tg.addColorStop(0, '#c69204');
    tg.addColorStop(.38, '#e8c142');
    tg.addColorStop(.72, '#bf8c00');
    tg.addColorStop(1, '#8c5a00');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-0.8, 5.2);
    ctx.quadraticCurveTo(4.2, 3.6, 8.6, -2.2);
    ctx.quadraticCurveTo(10.0, -7.8, 8.6, -13.2);
    ctx.quadraticCurveTo(6.8, -16.8, 3.8, -16.2);
    ctx.quadraticCurveTo(1.2, -14.4, 0.6, -9.2);
    ctx.quadraticCurveTo(0.2, -5.6, -1.0, -3.6);
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#855300';
    ctx.beginPath(); ctx.moveTo(0.2, -12.8); ctx.lineTo(10.2, -8.2); ctx.lineTo(10.2, -6.5); ctx.lineTo(0.2, -11.1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-1.4, -6.4); ctx.lineTo(9.4, -1.0); ctx.lineTo(7.4, 3.4); ctx.lineTo(-2.0, -1.4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f5da78'; ctx.globalAlpha = .56; ctx.fillRect(7.8, -14.8, 1.1, 8.2);
    ctx.restore(); ctx.restore();
  }

  /* 常态真实贴图复用：手背视角下大拇指向掌心（手背后方）收拢，先画大拇指再画手背与时间宝石，杜绝穿模与直切缝 */
  function drawIdleThumbAndPalm(ctx, curl) {
    const lerp = (a, b, t) => a + (b - a) * t;
    ctx.save();
    ctx.translate(lerp(57.8, 54.6, curl), lerp(47.8, 47.4, curl));
    ctx.rotate(-0.42 * curl);
    ctx.scale(lerp(1, 0.88, curl), lerp(1, 0.78, curl));
    ctx.translate(-57.8, -47.8);
    ctx.beginPath();
    ctx.moveTo(57.4, 29.5);
    ctx.lineTo(70.0, 29.5);
    ctx.lineTo(70.0, 54.0);
    ctx.lineTo(58.4, 54.0);
    ctx.lineTo(57.8, 47.2);
    ctx.lineTo(56.6, 44.5);
    ctx.lineTo(57.4, 41.5);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
    if (curl > .05) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(72, 38, 0, ${(curl * .22).toFixed(3)})`;
      ctx.fillRect(55, 29, 16, 26);
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(22.0, 33.2);
    ctx.lineTo(31.2, 32.4);
    ctx.lineTo(39.2, 31.4);
    ctx.lineTo(47.2, 30.4);
    ctx.lineTo(57.1, 29.4);
    ctx.lineTo(57.1, 42.0);
    ctx.lineTo(57.3, 45.2);
    ctx.lineTo(58.6, 47.4);
    ctx.lineTo(59.8, 50.0);
    ctx.lineTo(59.8, 53.8);
    ctx.lineTo(59.0, 56.0);
    ctx.lineTo(60.0, 79.0);
    ctx.lineTo(22.0, 79.0);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
    ctx.restore();
  }

  /* 提示框弹出时的比耶（✌️）手势：沿用原版 80×80 配色与 48 帧节奏，直接绘制到 [data-inf-sprite] */
  let peaceRaf = 0, peaceStart = 0, lastPeaceCell = -1;
  const PEACE_STONES = {
    soul:    { hi: '#ff9436', mid: '#ff5e00', deep: '#b83200', spec: '#ffd6a8', hot: '#fff2cc', flare: '#ff8833' },
    reality: { hi: '#ff5252', mid: '#e60000', deep: '#990000', spec: '#ffb8b8', hot: '#ffe0e0', flare: '#ff4444' },
    space:   { hi: '#5cc8ff', mid: '#0091ff', deep: '#0b52cc', spec: '#d4f3ff', hot: '#eefaff', flare: '#33b5ff' },
    power:   { hi: '#ff66e0', mid: '#f000c0', deep: '#8c008c', spec: '#ffd6f8', hot: '#fff0fc', flare: '#ff44dd' },
    mind:    { hi: '#ffe53b', mid: '#ffaa00', deep: '#d67400', spec: '#fff8b8', hot: '#ffffff', flare: '#ffdd33' },
    time:    { hi: '#55ee55', mid: '#00a800', deep: '#005c00', spec: '#ccffcc', hot: '#e8ffe8', flare: '#44ee55' },
  };
  function renderPeaceFrame(ctx, frameIdx) {
    const f = clamp(frameIdx, 0, FRAME_COUNT - 1);
    const lerp = (a, b, t) => a + (b - a) * t;
    const rangeT = (v, a, b) => clamp((v - a) / (b - a));
    const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
    const easeInOutCubic = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const easeOutBack = (t, s) => { const x = t - 1; return 1 + (s + 1) * x * x * x + s * x * x; };

    const antic = f <= 5 ? Math.sin(rangeT(f, 0, 5) * Math.PI) : 0;
    const peace = clamp(f < 33 ? easeOutBack(rangeT(f, 4, 15), 1.35) : 1 - easeInOutCubic(rangeT(f, 33, 45)), 0, 1.15);
    const spread = clamp(f < 32.5 ? easeOutBack(rangeT(f, 5.5, 16.5), 1.55) : 1 - easeInOutCubic(rangeT(f, 32.5, 44)), 0, 1.18);
    const curlPinky = clamp(f < 33 ? easeOutCubic(rangeT(f, 3.5, 13.5)) : 1 - easeInOutCubic(rangeT(f, 34, 45)), 0, 1);
    const curlRing = clamp(f < 33 ? easeOutCubic(rangeT(f, 5, 14.5)) : 1 - easeInOutCubic(rangeT(f, 33, 44.5)), 0, 1);
    const curlThumb = clamp(f < 33 ? easeOutCubic(rangeT(f, 5.5, 15.5)) : 1 - easeInOutCubic(rangeT(f, 32.5, 44.5)), 0, 1);

    let bobAngle = 0, bobY = 0;
    if (f >= 17 && f <= 31) {
      const u = (f - 17) / 14, env = Math.sin(u * Math.PI);
      bobAngle = Math.sin(u * Math.PI * 2) * 2.6 * env;
      bobY = -Math.abs(Math.sin(u * Math.PI * 2)) * 1.15 * env;
    }
    const wristRad = ((-3.2 * antic) + (5.2 * clamp(peace, 0, 1.12)) + bobAngle) * Math.PI / 180;
    const offsetX = 1.0 * clamp(peace, 0, 1.1);
    const offsetY = (1.3 * antic) - (2.1 * clamp(peace, 0, 1.12)) + bobY;
    const flareRaw = f < 27 ? easeOutCubic(rangeT(f, 14, 19)) : 1 - smooth(rangeT(f, 27, 34));
    const flare = clamp(flareRaw > 0 ? flareRaw * (.86 + .14 * Math.sin((f - 15) * .9)) : 0, 0, 1);
    const tipSpark = (f >= 17 && f <= 30) ? Math.sin(rangeT(f, 17, 30) * Math.PI) : 0;

    const GOLD_MID = '#b68300';
    const roundPath = (x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };
    const drawExtended = (px, py, w, len, ang, topR, lowA, lowB) => {
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      const x = -w / 2, y = -len, r = w * .46;
      ctx.fillStyle = metalFingerFill(ctx, x, w); roundPath(x, y, w, len + 2.2, r); ctx.fill();
      ctx.save(); roundPath(x, y, w, len + 2, r); ctx.clip();
      ctx.fillStyle = '#7e4e00'; ctx.fillRect(x - .5, y + len * topR, w + 1, 1.45);
      const ly = y + len * lowA, lh = len * (lowB - lowA);
      ctx.fillRect(x - .5, ly, w + 1, lh);
      ctx.fillStyle = GOLD_MID; ctx.fillRect(x - .5, ly + lh, w + 1, .8);
      ctx.restore(); ctx.restore();
    };
    const drawCurled = (px, py, w, fullLen, curl, leanDeg, topR, lowA, lowB) => {
      const len = lerp(fullLen, 5.2, curl);
      ctx.save(); ctx.translate(px, py); ctx.rotate(leanDeg * curl * Math.PI / 180);
      const x = -w / 2, y = -len, r = w * .48;
      ctx.fillStyle = metalFingerFill(ctx, x, w); roundPath(x, y, w, len + 2.2, r); ctx.fill();
      ctx.save(); roundPath(x, y, w, len + 2, r); ctx.clip();
      if (curl < .72) { ctx.fillStyle = '#7e4e00'; ctx.fillRect(x - .5, y + len * topR, w + 1, 1.4); }
      const la = lerp(lowA, .36, curl), lb = lerp(lowB, .92, curl);
      ctx.fillStyle = '#7e4e00'; ctx.fillRect(x - .5, y + len * la, w + 1, len * (lb - la));
      if (curl > .25) {
        ctx.fillStyle = '#f6d86c'; ctx.globalAlpha = clamp((curl - .25) / .6, 0, .85);
        ctx.fillRect(x + .8, y + .4, w - 1.6, 1.2);
      }
      ctx.restore(); ctx.restore();
    };
    const drawGem = (cx, cy, rx, ry, c, gVal) => drawMetalGem(ctx, cx, cy, rx, ry, c, gVal);
    const drawFlare = (cx, cy, color, intensity, longLen, shortLen) => {
      if (intensity <= .01) return;
      ctx.save(); ctx.translate(cx, cy);
      const hr = longLen * .62, halo = ctx.createRadialGradient(0, 0, 0, 0, 0, hr);
      halo.addColorStop(0, color + 'aa'); halo.addColorStop(.45, color + '44'); halo.addColorStop(1, color + '00');
      ctx.globalAlpha = intensity * .72; ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, 0, hr, 0, TAU); ctx.fill();
      const ray = (deg, len, th, al) => {
        ctx.save(); ctx.rotate(deg * Math.PI / 180);
        const g = ctx.createLinearGradient(-len, 0, len, 0);
        g.addColorStop(0, color + '00'); g.addColorStop(.24, color + 'cc'); g.addColorStop(.5, color);
        g.addColorStop(.76, color + 'cc'); g.addColorStop(1, color + '00');
        ctx.globalAlpha = intensity * al; ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -th, len, 0); ctx.quadraticCurveTo(0, th, -len, 0); ctx.closePath(); ctx.fill();
        const cl = len * .55, ct = th * .45, cg = ctx.createLinearGradient(-cl, 0, cl, 0);
        cg.addColorStop(0, '#ffffff00'); cg.addColorStop(.5, '#ffffff'); cg.addColorStop(1, '#ffffff00');
        ctx.globalAlpha = intensity * .9; ctx.fillStyle = cg;
        ctx.beginPath(); ctx.moveTo(-cl, 0); ctx.quadraticCurveTo(0, -ct, cl, 0); ctx.quadraticCurveTo(0, ct, -cl, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      };
      ray(-25, longLen * intensity, 1.55, .88);
      ray(65, shortLen * intensity, 1.25, .82);
      ctx.globalAlpha = intensity * .95; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, 1.45 * intensity + .45, 0, TAU); ctx.fill();
      ctx.restore();
    };
    const drawStar = (x, y, rad, al) => {
      if (al <= .02 || rad <= .3) return;
      ctx.save(); ctx.translate(x, y); ctx.globalAlpha = al; ctx.fillStyle = '#e69b00';
      ctx.beginPath();
      const inner = rad * .28;
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? rad : inner, a = i * Math.PI / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff3a1'; ctx.beginPath(); ctx.arc(0, 0, inner * 1.05, 0, TAU); ctx.fill();
      ctx.restore();
    };

    ctx.save();
    ctx.clearRect(0, 0, FRAME_SIZE, FRAME_SIZE);
    ctx.translate(42 + offsetX, 68 + offsetY);
    ctx.rotate(wristRad);
    ctx.translate(-42, -68);

    const timeX = idleReady ? 55.0 : lerp(55.0, 54.2, curlThumb);
    const timeY = idleReady ? 50.5 : lerp(50.5, 49.8, curlThumb);
    if (idleReady) {
      if (peace <= .005 && Math.abs(antic) <= .005 && curlPinky <= .005 && curlRing <= .005 && curlThumb <= .005 && spread <= .005) {
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
      } else {
        /* 1. 小指与无名指：归零时与原图坐标 1:1 严格对齐（零跳变），仅随 curl 平滑补齐根部遮挡 */
        ctx.save();
        ctx.translate(28.0, 34.0);
        ctx.rotate(10 * curlPinky * Math.PI / 180);
        const pH = lerp(16.0, 6.2, curlPinky);
        ctx.drawImage(idleBitmap, 24, 18, 8, 16, -4.0, -pH, 8, pH + 1.2 * curlPinky);
        if (curlPinky > .22) { ctx.fillStyle = '#f6d86c'; ctx.globalAlpha = curlPinky * .28; ctx.fillRect(-2.3, -pH + .5, 4.6, 1.0); }
        ctx.restore();

        ctx.save();
        ctx.translate(35.5, 33.0);
        ctx.rotate(6 * curlRing * Math.PI / 180);
        const rH = lerp(21.0, 6.8, curlRing);
        ctx.drawImage(idleBitmap, 32, 12, 7, 21, -3.5, -rH, 7, rH + 1.4 * curlRing);
        if (curlRing > .22) { ctx.fillStyle = '#f6d86c'; ctx.globalAlpha = curlRing * .28; ctx.fillRect(-2.6, -rH + .5, 5.2, 1.0); }
        ctx.restore();

        /* 2. 中指与食指：归零时与原图坐标 1:1 严格对齐（零跳变），张开时平滑延展根部 */
        ctx.save();
        ctx.translate(43.0, 32.0);
        ctx.rotate(-15.0 * spread * Math.PI / 180);
        const mS = clamp(spread, 0, 1);
        const mH = lerp(24.0, 25.0, mS);
        ctx.drawImage(idleBitmap, 39, 8, 8, 24, -4.0, -mH, 8, mH + 1.8 * mS);
        ctx.restore();

        ctx.save();
        ctx.translate(51.5, 31.0);
        ctx.rotate(16.5 * spread * Math.PI / 180);
        const iS = clamp(spread, 0, 1);
        const iH = lerp(21.0, 22.4, iS);
        ctx.drawImage(idleBitmap, 47, 10, 9, 21, -4.5, -iH, 9, iH + 1.8 * iS);
        ctx.restore();

        /* 3. 大拇指先于手背绘制，向掌后自然收拢，再叠加手背与全部宝石遮挡，彻底消除穿模 */
        drawIdleThumbAndPalm(ctx, curlThumb);
      }
    } else {
      drawCurled(28.0, 34.5, 5.0, 15.5, curlPinky, 10, .25, .60, .86);
      drawCurled(35.0, 33.5, 6.2, 20.5, curlRing, 6, .24, .58, .86);
      drawExtended(42.5, 32.5, 5.8, lerp(23.5, 24.8, clamp(spread, 0, 1)), -15.0 * spread * Math.PI / 180, .25, .59, .84);
      drawExtended(51.0, 31.5, 6.4, lerp(20.5, 22.2, clamp(spread, 0, 1)), 16.5 * spread * Math.PI / 180, .28, .62, .83);
      drawGauntletThumb(ctx, curlThumb);
      drawCuffArmor(ctx, 30.0, 54.0, 57.6, 26.0, 56.5, 75.5);
      drawPalmArmor(ctx, clamp(peace, 0, 1) * 2.5);
      const vBoost = clamp(flare * 1.15, 0, 1), oBoost = clamp(flare * .9, 0, 1);
      drawGem(40.5, 45.5, 4.65, 4.65, PEACE_STONES.mind, vBoost);
      drawGem(27.6, 35.0, 2.1, 2.3, PEACE_STONES.soul, oBoost);
      drawGem(34.6, 34.0, 2.15, 2.25, PEACE_STONES.reality, oBoost);
      drawGem(43.0, 33.0, 2.35, 2.45, PEACE_STONES.space, vBoost);
      drawGem(51.4, 32.0, 2.35, 2.45, PEACE_STONES.power, vBoost);
      drawGem(timeX, timeY, 2.65, 2.95, PEACE_STONES.time, oBoost);
    }

    if (flare > .01) {
      drawFlare(27.6, 35.0, PEACE_STONES.soul.flare, flare * .72, 13, 6);
      drawFlare(34.6, 34.0, PEACE_STONES.reality.flare, flare * .78, 15, 7);
      drawFlare(43.0, 33.0, PEACE_STONES.space.flare, flare, 20, 11);
      drawFlare(51.4, 32.0, PEACE_STONES.power.flare, flare, 21, 12);
      drawFlare(40.5, 45.5, PEACE_STONES.mind.flare, flare * .96, 19, 13);
      drawFlare(timeX, timeY, PEACE_STONES.time.flare, flare * .85, 16, 10);
    }
    if (tipSpark > .02) {
      drawStar(27.5, 11.5, 4.2 * tipSpark, tipSpark * .95);
      const tw2 = Math.sin(clamp((f - 18.5) / 11.5, 0, 1) * Math.PI);
      drawStar(64.0, 13.5, 3.6 * tw2, tw2 * .92);
    }
    ctx.restore();
  }
  function stopPeace(restoreIdle = true) {
    if (peaceRaf) { cancelAnimationFrame(peaceRaf); peaceRaf = 0; }
    lastPeaceCell = -1;
    delete root.dataset.peace;
    if (restoreIdle && !run) still();
  }
  function playPeace() {
    if (run || motion.matches || !painter || document.hidden) return;
    stopPeace(false);
    peaceStart = performance.now();
    root.dataset.peace = 'active';
    const step = now => {
      if (run || motion.matches || document.hidden || hint.hidden) {
        stopPeace(!run);
        return;
      }
      const elapsed = now - peaceStart;
      if (elapsed >= GESTURE) { stopPeace(true); return; }
      const cell = Math.floor(elapsed / GESTURE * FRAME_COUNT);
      if (cell !== lastPeaceCell) {
        if (cell === 0 || cell === FRAME_COUNT - 1) {
          idleArt.removeAttribute('visibility');
          spriteLayer.setAttribute('visibility', 'hidden');
        } else {
          renderPeaceFrame(painter, cell);
          idleArt.setAttribute('visibility', 'hidden');
          spriteLayer.setAttribute('visibility', 'visible');
        }
        lastPeaceCell = cell;
      }
      peaceRaf = requestAnimationFrame(step);
    };
    peaceRaf = requestAnimationFrame(step);
  }

  /* 电影级还原：时间宝石 3D 护腕法阵（重拳定桩稳态不晃，更大更立体的环腕法阵 + 握拳翡翠冲击波） */
  function renderRewindFrame(ctx, frameIdx) {
    const f = clamp(frameIdx, 0, FRAME_COUNT - 1);
    const lerp = (a, b, t) => a + (b - a) * t;
    const rangeT = (v, a, b) => clamp((v - a) / (b - a));
    const easeOutExpo = t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
    const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
    const easeInOutCubic = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const easeOutBack = (t, s) => { const x = t - 1; return 1 + (s + 1) * x * x * x + s * x * x; };

    /* 1. 重拳握紧节奏：首帧直接承接常态手势顺滑握拳（避免首尾静止帧切换闪跳）→ 8..37 纹丝不动 → 37..47 舒展还原 */
    const clench = clamp(f < 37 ? easeOutExpo(rangeT(f, 0.5, 8.5)) : 1 - easeInOutCubic(rangeT(f, 37, 46.5)), 0, 1);
    const brace = f <= 3 ? Math.sin(rangeT(f, 0, 3) * Math.PI) : 0;
    const slam = (f >= 5 && f <= 12) ? Math.sin(rangeT(f, 5, 12) * Math.PI) : 0;
    /* 手套稳态：仅在握拳砸实那一瞬有沉重下压与极轻微压缩，法阵运转期间零晃动 */
    const liftY = (-1.4 * brace) + (1.7 * slam);
    const scaleX = 1 + .042 * slam;
    const scaleY = 1 - .038 * slam;

    /* 2. 护腕法阵稳态展开与原地消散（紧贴手腕，退场不往里缩，而是微幅外散渐隐消散） */
    const exitT = rangeT(f, 35, 44.5);
    const ringScale = f < 35
      ? clamp(easeOutBack(rangeT(f, 7, 14.5), 1.05), 0, 1.04)
      : lerp(1.0, 1.07, easeOutCubic(exitT));
    const ringAlpha = clamp(f < 35 ? easeOutCubic(rangeT(f, 6.5, 11.5)) : 1 - smooth(exitT), 0, 1);
    const spin = -(rangeT(f, 7, 45) * TAU * 2.25); /* 逆时针稳定运转 */

    const GOLD_DEEP = '#7a4f00';
    const CX = 41.2, CY = 58.2, TILT = -0.055, PY = 0.36;

    const proj = (ang, rad) => {
      const lx = Math.cos(ang) * rad;
      const ly = Math.sin(ang) * rad * PY;
      const ct = Math.cos(TILT), st = Math.sin(TILT);
      return [CX + lx * ct - ly * st, CY + lx * st + ly * ct, Math.sin(ang)];
    };

    const drawMandalaHalf = (isFront) => {
      if (ringAlpha <= .01 || ringScale <= .02) return;
      /* 最内环 R3=14.5 紧贴护腕边缘（护腕半宽约 12.5），中/外环由腕部紧凑向外延展 */
      const R1 = 27.6 * ringScale, R2 = 21.0 * ringScale, R3 = 14.6 * ringScale;
      const startA = isFront ? 0 : Math.PI;
      const endA = isFront ? Math.PI : TAU;
      const steps = 44;

      ctx.save();
      const traceArc = (rad, col, lw, al) => {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.globalAlpha = ringAlpha * al;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const a = startA + (endA - startA) * (i / steps);
          const [px, py] = proj(a, rad);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };

      /* 贴腕三重翡翠魔法环（背面压暗、正面耀亮，强化紧扣护腕的立体层次） */
      const outerGlow = isFront ? '#22ff55' : '#00b532';
      const mainCol = isFront ? '#3eff6b' : '#00cc3c';
      const coreCol = isFront ? '#e4ffd4' : '#7aff99';
      traceArc(R1, outerGlow, isFront ? 3.2 : 2.5, isFront ? .40 : .26);
      traceArc(R1, mainCol, isFront ? 1.45 : 1.15, isFront ? .96 : .72);
      traceArc(R1, coreCol, isFront ? .60 : .40, isFront ? .88 : .45);
      traceArc(R2, outerGlow, isFront ? 2.4 : 1.9, isFront ? .32 : .20);
      traceArc(R2, mainCol, isFront ? 1.15 : .95, isFront ? .88 : .64);
      /* 紧贴手腕的内环：直接贴合在金色护腕表面 */
      traceArc(R3, outerGlow, isFront ? 2.2 : 1.6, isFront ? .34 : .20);
      traceArc(R3, mainCol, isFront ? 1.05 : .85, isFront ? .82 : .54);

      /* 两重交错逆时针旋转的神秘学方阵（紧扣内环至外环铺满腕周） */
      for (let sq = 0; sq < 2; sq++) {
        const baseRot = spin * (sq === 0 ? 1 : -0.78) + (sq * Math.PI / 4);
        const rad = sq === 0 ? R1 * .96 : R2 * .98;
        for (let k = 0; k < 4; k++) {
          const a1 = baseRot + k * Math.PI / 2;
          const a2 = baseRot + (k + 1) * Math.PI / 2;
          const midSin = Math.sin((a1 + a2) / 2);
          if ((isFront && midSin < 0) || (!isFront && midSin >= 0)) continue;
          const [x1, y1] = proj(a1, rad), [x2, y2] = proj(a2, rad);
          ctx.strokeStyle = outerGlow; ctx.lineWidth = isFront ? 2.0 : 1.5; ctx.globalAlpha = ringAlpha * (isFront ? .34 : .20);
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.strokeStyle = mainCol; ctx.lineWidth = isFront ? 1.05 : .85; ctx.globalAlpha = ringAlpha * (isFront ? .90 : .62);
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
      }

      /* 16 处环状符文刻度（衔接中环与外环，并在内环外缘点缀符文） */
      const tickCount = 16;
      for (let i = 0; i < tickCount; i++) {
        const a = spin * 1.15 + (i / tickCount) * TAU;
        const [x1, y1, sgn] = proj(a, R2);
        if ((isFront && sgn < 0) || (!isFront && sgn >= 0)) continue;
        const [x2, y2] = proj(a, R1);
        ctx.strokeStyle = coreCol; ctx.lineWidth = .85; ctx.globalAlpha = ringAlpha * (isFront ? .80 : .46);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      ctx.restore();
    };

    const roundPath = (x, y, w, h, r) => {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    };
    const drawGem = (cx, cy, rx, ry, c, gVal) => drawMetalGem(ctx, cx, cy, rx, ry, c, gVal);

    ctx.save();
    ctx.clearRect(0, 0, FRAME_SIZE, FRAME_SIZE);

    /* Pass 1: 护腕法阵后半圈（稳固围绕在护腕坐标，不随握拳晃动） */
    drawMandalaHalf(false);

    /* Pass 2: 金手套本体（直接复用常态手套真实贴图裁切驱动四指与拇指，手掌/护腕/六宝石与常态像素级完全一致，彻底消除首尾帧跳变） */
    ctx.save();
    ctx.translate(41.5, 74 + liftY);
    ctx.scale(scaleX, scaleY);
    ctx.translate(-41.5, -74);

    let timeX = 55.0, timeY = 50.5;
    if (idleReady) {
      if (clench <= .005) {
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
      } else {
        /* 1. 真实常态四指像素随 clench 向下压紧成拳 */
        const fingerSlices = [
          [24, 18, 7, 16, 33.5, 15.5, 6.4],
          [31, 12, 8, 21, 32.5, 20.5, 7.2],
          [39,  8, 8, 24, 31.5, 23.5, 7.4],
          [47, 10, 9, 21, 30.5, 20.5, 7.2],
        ];
        for (const [sx, sy, sw, sh, yBase, fullH, fistH] of fingerSlices) {
          const dh = lerp(fullH, fistH, clench);
          const dy = yBase - dh;
          ctx.drawImage(idleBitmap, sx, sy, sw, sh, sx, dy, sw, dh + 1.2);
          if (clench > .18) {
            ctx.save();
            ctx.fillStyle = '#f6d86c';
            ctx.globalAlpha = clench * .30;
            ctx.fillRect(sx + 1.2, dy + .5, sw - 2.4, 1.0);
            ctx.restore();
          }
        }

        /* 2. 真实常态大拇指向掌后收拢 + 手背与宝石底盘在上层自然遮挡，避免穿模重影 */
        drawIdleThumbAndPalm(ctx, clench);
      }

      if (ringAlpha > .05) {
        ctx.save();
        ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 1.4; ctx.globalAlpha = ringAlpha * .62;
        ctx.beginPath();
        ctx.moveTo(29.8, 57.5); ctx.lineTo(27.2, 68.5);
        ctx.moveTo(53.4, 57.5); ctx.lineTo(56.0, 68.5);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      /* 兜底矢量路径（仅当参考图尚未解码时使用） */
      const fingers = [
        [28.0, 34.5, 5.0, 15.5, 6.2],
        [35.0, 33.5, 6.2, 20.5, 7.0],
        [42.5, 32.5, 5.8, 23.5, 7.2],
        [51.0, 31.5, 6.4, 20.5, 7.0],
      ];
      for (const [fx, fy, fw, fl, fistH] of fingers) {
        const len = lerp(fl, fistH, clench);
        const x = fx - fw / 2, y = fy - len;
        ctx.fillStyle = metalFingerFill(ctx, x, fw);
        roundPath(x, y, fw, len + 2.6, fw * .46); ctx.fill();
        ctx.save(); roundPath(x, y, fw, len + 2.6, fw * .46); ctx.clip();
        ctx.fillStyle = '#7e4e00';
        if (clench < .65) ctx.fillRect(x - .5, y + len * .25, fw + 1, 1.35);
        ctx.fillStyle = clench > .5 ? GOLD_DEEP : '#7e4e00';
        ctx.fillRect(x - .5, y + len * lerp(.59, .44, clench), fw + 1, len * lerp(.27, .52, clench));
        ctx.restore();
      }
      drawCuffArmor(ctx, 30.0, 54.0, 57.6, 26.0, 56.5, 75.5);
      drawPalmArmor(ctx, slam * 2.5);
      drawGauntletThumb(ctx, clench);
      const tGlow = ringAlpha;
      timeX = lerp(55.0, 53.2, clench); timeY = lerp(50.5, 48.6, clench);
      drawGem(40.5, 45.5, 4.65, 4.65, PEACE_STONES.mind, tGlow * .2);
      drawGem(27.6, 35.0, 2.1, 2.3, PEACE_STONES.soul, 0);
      drawGem(34.6, 34.0, 2.15, 2.25, PEACE_STONES.reality, 0);
      drawGem(43.0, 33.0, 2.35, 2.45, PEACE_STONES.space, 0);
      drawGem(51.4, 32.0, 2.35, 2.45, PEACE_STONES.power, 0);
      drawGem(timeX, timeY, 2.65, 2.95, PEACE_STONES.time, tGlow);
    }
    ctx.restore();

    /* Pass 3: 护腕法阵前半圈（宽阔耀眼地横扫过护腕前方） */
    drawMandalaHalf(true);

    /* Pass 4: 时间宝石本体清晰耀眼的翡翠激活辉光 + 精巧宝石十字星芒（浅深背景皆清晰可辨，克制还原电影） */
    if (ringAlpha > .02) {
      const tx0 = timeX, ty0 = timeY + liftY;
      const pulse = .88 + .12 * Math.sin(f * .55);
      ctx.save();
      /* 外层饱和翡翠光晕（浅色暖纸底也能清晰辨认宝石正在激活） */
      const gRad = 11.4 * (0.45 + 0.55 * ringAlpha) * pulse;
      const gHalo = ctx.createRadialGradient(tx0, ty0, 0, tx0, ty0, gRad);
      gHalo.addColorStop(0, 'rgba(248, 255, 245, .96)');
      gHalo.addColorStop(.28, 'rgba(130, 255, 168, .86)');
      gHalo.addColorStop(.60, 'rgba(16, 208, 82, .50)');
      gHalo.addColorStop(1, 'rgba(0, 170, 56, 0)');
      ctx.fillStyle = gHalo; ctx.globalAlpha = ringAlpha;
      ctx.beginPath(); ctx.arc(tx0, ty0, gRad, 0, TAU); ctx.fill();

      /* 紧贴宝石尺寸的精巧四角菱形辉芒（不过度夸张，聚焦在宝石本体） */
      ctx.save();
      ctx.translate(tx0, ty0);
      ctx.rotate(-.12 + Math.sin(f * .22) * .08);
      const sx = 7.8 * ringAlpha * pulse, sy = 6.2 * ringAlpha * pulse, sw = 1.35 * ringAlpha;
      ctx.fillStyle = '#f2fff5';
      ctx.shadowColor = '#18e060';
      ctx.shadowBlur = 4;
      ctx.globalAlpha = ringAlpha * .94;
      ctx.beginPath();
      ctx.moveTo(0, -sy); ctx.quadraticCurveTo(sw * .32, -sw * .32, sx, 0);
      ctx.quadraticCurveTo(sw * .32, sw * .32, 0, sy);
      ctx.quadraticCurveTo(-sw * .32, sw * .32, -sx, 0);
      ctx.quadraticCurveTo(-sw * .32, -sw * .32, 0, -sy);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      /* 炽白翡翠宝石核 */
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = ringAlpha * .96;
      ctx.beginPath(); ctx.arc(0, 0, 1.75 * ringAlpha, 0, TAU); ctx.fill();
      ctx.restore();

      /* 清晰翡翠能量丝线衔接时间宝石与紧贴护腕的法阵 */
      const [mx1, my1] = proj(0.55, 22 * ringScale);
      ctx.strokeStyle = '#52ff84'; ctx.lineWidth = 1.2; ctx.globalAlpha = ringAlpha * .74;
      ctx.beginPath(); ctx.moveTo(tx0, ty0); ctx.quadraticCurveTo(tx0 + 3.2, (ty0 + my1) * .5, mx1, my1); ctx.stroke();
      ctx.restore();

      /* 护腕法阵边缘缓缓升腾的细碎翡翠时间微粒（退场时伴随原位消散飘起） */
      for (let i = 0; i < 8; i++) {
        const a = spin * 1.3 + i * (TAU / 8);
        const phase = ((f * .09 + i * .33) % 1);
        const [sx, sy] = proj(a, (20 + (i % 3) * 3.5) * ringScale);
        const sparkAlpha = ringAlpha * Math.sin(phase * Math.PI) * .78;
        if (sparkAlpha <= .04) continue;
        ctx.save();
        ctx.fillStyle = i % 2 === 0 ? '#dcffc8' : '#3eff6b';
        ctx.globalAlpha = sparkAlpha;
        ctx.beginPath(); ctx.arc(sx, sy - phase * 7.5 - exitT * 3.5, 1.0, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /* 电影级力量宝石合成音效（立体声粉噪倒吸内爆 → 0.08s 真空窒息 → 胸腔炮击重锤 + 翻涌黑火雷鸣 + 暗沉铜管 BRAAAM + 奇点回吸，彻底去除噼里啪啦） */
  let powerReverb = null, powerSatCurve = null;
  function getPowerSatCurve() {
    if (powerSatCurve) return powerSatCurve;
    const n = 1024, c = new Float32Array(n), norm = Math.tanh(2.8);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      c[i] = Math.tanh(x * 2.8) / norm;
    }
    powerSatCurve = c;
    return c;
  }
  function getPowerReverb(ac) {
    if (powerReverb && powerReverb.sampleRate === ac.sampleRate) return powerReverb;
    const sr = ac.sampleRate, dur = 2.8, len = Math.floor(sr * dur);
    const buf = ac.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp1 = 0, lp2 = 0;
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const wn = Math.random() * 2 - 1;
        lp1 += (wn - lp1) * (.22 - u * .14);
        lp2 += (lp1 - lp2) * (.18 - u * .10);
        d[i] = lp2 * Math.pow(1 - u, 2.5) * 1.5;
      }
      for (const [ms, amp] of [[22, .36], [47, .24], [79, .15]]) {
        const idx = Math.floor((ms + ch * 6) * sr / 1000);
        if (idx < len) d[idx] += (ch ? -.45 : .45) * amp;
      }
    }
    powerReverb = buf;
    return buf;
  }
  /* 点击「算了，还是毁灭吧」激活力量宝石音效（1.15s：丝滑划线暗风 + 暖饱和低频沉脉 + 暗沉小三度宇宙铜管，零噼里啪啦） */
  function playPowerAwakenAudio() {
    if (!audio || !bus) return;
    const context = audio;
    const trigger = () => {
      if (!ownsSound || audio !== context || context.state !== 'running' || document.hidden ||
          root.dataset.finaleIntent !== 'power' || root.dataset.finale !== 'ready') return;
      try {
        const ac = audio, sr = ac.sampleRate, now = ac.currentTime + .008;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 14; comp.ratio.value = 4.5;
        const master = ac.createGain(); master.gain.value = .62;
        comp.connect(master).connect(bus);

        const revSend = ac.createGain(); revSend.gain.value = .13;
        const conv = ac.createConvolver(); conv.buffer = getPowerReverb(ac);
        const revLP = ac.createBiquadFilter(); revLP.type = 'lowpass'; revLP.frequency.value = 1050;
        revSend.connect(conv).connect(revLP).connect(comp);

        const swDur = .30, swLen = Math.floor(sr * swDur);
        const swBuf = ac.createBuffer(2, swLen, sr);
        for (let ch = 0; ch < 2; ch++) {
          const d = swBuf.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < swLen; i++) {
            const u = i / swLen, w = Math.random() * 2 - 1;
            lp += (w - lp) * .16;
            d[i] = lp * Math.sin(Math.PI * Math.pow(u, .65)) * .75;
          }
        }
        const swSrc = ac.createBufferSource(); swSrc.buffer = swBuf;
        const swLP = ac.createBiquadFilter(); swLP.type = 'lowpass';
        swLP.frequency.setValueAtTime(520, now);
        swLP.frequency.exponentialRampToValueAtTime(140, now + .28);
        const swG = ac.createGain(); swG.gain.value = .55;
        swSrc.connect(swLP).connect(swG);
        swG.connect(comp); swG.connect(revSend);
        swSrc.start(now);

        const sub = ac.createOscillator(), subSat = ac.createWaveShaper(), subLP = ac.createBiquadFilter(), subG = ac.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(58, now);
        sub.frequency.exponentialRampToValueAtTime(43, now + .95);
        subSat.curve = getPowerSatCurve();
        subLP.type = 'lowpass'; subLP.frequency.value = 180;
        subG.gain.setValueAtTime(.001, now);
        subG.gain.linearRampToValueAtTime(.55, now + .07);
        subG.gain.exponentialRampToValueAtTime(.001, now + 1.15);
        sub.connect(subSat).connect(subLP).connect(subG).connect(comp);
        sub.start(now); sub.stop(now + 1.2);

        const bSat = ac.createWaveShaper(); bSat.curve = getPowerSatCurve();
        const bLP = ac.createBiquadFilter(); bLP.type = 'lowpass'; bLP.Q.value = 1.15;
        bLP.frequency.setValueAtTime(360, now + .02);
        bLP.frequency.exponentialRampToValueAtTime(105, now + 1.1);
        const bG = ac.createGain();
        bG.gain.setValueAtTime(.001, now + .01);
        bG.gain.linearRampToValueAtTime(.34, now + .11);
        bG.gain.exponentialRampToValueAtTime(.001, now + 1.18);
        bSat.connect(bLP).connect(bG);
        bG.connect(comp); bG.connect(revSend);
        for (const [freq, type, amp] of [[36.71, 'triangle', .36], [73.42, 'sawtooth', .26], [87.31, 'triangle', .22]]) {
          const osc = ac.createOscillator(), og = ac.createGain();
          osc.type = type; osc.frequency.setValueAtTime(freq, now + .01);
          og.gain.value = amp;
          osc.connect(og).connect(bSat);
          osc.start(now + .01); osc.stop(now + 1.22);
        }
      } catch { /* Audio is optional. */ }
    };
    if (audio.state === 'suspended') audio.resume().then(trigger).catch(() => {});
    else trigger();
  }
  /* ── 力量宝石新特效：纸面坍缩（power.frag 体积紫焰）+ 2D 碎片、尘屑与雷弧 ── */
  const POWER_END = 3.97;
  const POWER_HAND_URL = '/assets/infinity-power-hand-v1.webp';
  const POWER_AUDIO_URL = '/assets/infinity-power-audio-v1.mp3';
  const POWER_FRAG = `precision highp float;
uniform sampler2D paper,grain;
uniform vec2 size,source,fit;
uniform float t;
float n(vec2 p){
 vec2 i=floor(p),u=fract(p);
 return texture2D(grain,(i+u*u*(3.-2.*u)+.5)/256.).r;
}
float turbulence(vec2 p){
 mat2 m=mat2(1.68,1.24,-1.24,1.68);
 float a=.51*n(p);p=m*p+3.8;
 a+=.26*n(p);p=m*p;
 a+=.13*n(p);p=m*p;
 return a+.07*n(p)+.035*n(m*p);
}
float bell(float x){return exp(-abs(x));}
// Filmic shoulder keeps the hot white cores distinct from the cooler scatter.
vec3 light(float x){
 return vec3(.45,.14,1.)*x+vec3(.35,.39,.4)*x*x;
}
// Two neighbouring z slices share a filtered sample.
float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 vec2 uv=i.xy+vec2(37.,17.)*i.z+f.xy;
 vec2 slices=texture2D(grain,(uv+.5)/256.).ra;
 return mix(slices.x,slices.y,f.z)-.5;
}
float billow(vec3 q){
 return noise3(q)+.51*noise3(q*2.07+9.)+.25*noise3(q*4.25)+.12*noise3(q*8.6)+.06*noise3(q*17.4);
}
vec3 plume(vec2 p,float a){
 float expansion=.52+.61*(1.-exp(-a*1.9))+.081*a;
 vec2 xy=p/expansion;
 xy.y+=.042*a+.12*xy.x;
 float radius=length(xy);
 vec2 radial=xy/max(.001,radius);
 float drift=log(1.+a*2.);
 vec3 warp=vec3(xy*3.4,drift*.47);
 vec2 roll=vec2(billow(warp),billow(warp+18.7));
 vec2 q=xy+.178*roll;
 float flicker=noise3(vec3(radial*7.,drift))*.5+noise3(vec3(radial*23.,drift))*.22;
 float tongues=smoothstep(.08,.34,radius)*billow(vec3(radial*2.25,drift*.65));
 float exposure=smoothstep(-.39,.37,tongues+.45*roll.y);
 float jitter=.425+.15*texture2D(grain,gl_FragCoord.xy/256.).r;
 float trans=1.,scatter=0.,hot=0.;
 // Integrate extinction and single scattering from camera to far side.
 for(int i=0;i<20;i++){
  float z=(float(i)+jitter-10.)*.0372;
  vec3 pos=vec3(q,z);
  vec3 v=pos*7.4+vec3(0.,drift*.52,drift*.36);
  v.xy+=.72*roll*sin(z*9.+drift);
  float f=billow(v);
  float h=length(pos*vec3(1.,1.,.83))-.405-.078*drift+.21*tongues+.235*f;
  float density=smoothstep(-.09,.08,h)*smoothstep(-.13,.22,f+.12)*max(0.,1.-z*z*7.);
  float alpha=1.-exp(-density*.63);
  float rim=exp(-abs(h+.015)*19.);
  float shade=clamp(.42+2.6*(f-noise3(v-pos/max(.001,length(pos))*.55)),.04,1.);
  float energy=rim*(.42+shade*1.8)+.22*shade;
  scatter+=trans*alpha*energy;
  hot+=trans*alpha*rim*rim*shade;
  trans*=1.-alpha;
 }
 float rays=exp(-radius*3.8)*(.67+flicker)*(.32+.55*exposure)*smoothstep(.04,.25,radius);
 vec3 haze=vec3(.12,.052,.29)*scatter+vec3(.58,.19,1.48)*hot*(.28+4.2*exposure);
 haze+=vec3(.68,.85,.98)*hot*hot*6.*exposure;
 haze+=vec3(.36,.105,.95)*rays*(.42+trans)*exp(-a*.65);
 haze*=.49+.87*exposure;
 return haze+vec3(.017,.009,.035)*(1.-trans);
}
void main(){
 vec2 uv=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/size;
 vec2 ratio=size/min(size.x,size.y);
 vec2 p=(uv-.5)*ratio, s=(source-.5)*ratio;
 float d=length(p),r=length(p-s),reach=length(ratio)*.5;
 float age=t-1.48, a=max(0.,age);
 vec2 dir=p/max(.001,d);
 float charge=smoothstep(.06,1.08,t);
 float power=charge*(1.-smoothstep(1.5,1.9,t));
 float hit=smoothstep(-.022,.023,age);
 float flash=bell(age*12.)*smoothstep(-.018,.007,age);
 float flow=turbulence(p*3.7+vec2(-.11,.24)*t)-.5;
 float detail=turbulence(p*14.+flow*3.6+vec2(.2,.45)*t);
 float fog=turbulence(p*(4.8+4.*exp(-a*2.))+flow*3.+detail*1.5+vec2(.14,.45)*a);
 float dist=d/reach+.22*flow+.12*(detail-.5);
 float front=dist-a*1.86;
 float wave=hit*bell(front*17.);
 float shake=hit*exp(-a*6.);
 vec2 jolt=shake*vec2(.008*sin(t*104.),.014*sin(t*81.));
 vec2 coord=(uv-.5+jolt-dir*wave*.035)*(1.-.055*shake);
 vec3 base=texture2D(paper,coord*fit+.5).rgb;
 base*=mix(vec3(1.),vec3(.37,.35,.39),charge);
 base*=1.-charge*.6*min(1.,d);
 // Suspended ochre dust, rim-lit from within as the page splits.
 float ash=smoothstep(.22,.82,fog*.7+flow*.4+.3*detail);
 float pull=smoothstep(3.60,3.87,t);
 float tail=(1.-smoothstep(.65,3.76,a))*(1.-smoothstep(.84,1.,pull));
 vec3 smoke=vec3(0.);
 if(age>0. && front<.035 && tail>0.)smoke=plume(p/max(.055,1.-pull*.96),a)*(1.+pull*2.6);
 vec3 color=mix(base,smoke*tail+vec3(.024,.015,.042),hit*(1.-smoothstep(-.08,.035,front)));
 float forks=bell((detail-.49)*31.);
 float rolling=bell(front*7.)*hit;
 color+=light(rolling*(.25+fog*.55+forks*.88)+wave*(.33+ash));
 // Thin, irregular sheet of plasma racing along the horizontal plane.
 float stripe=p.y+(flow*.115+.042*(detail-.5))*smoothstep(0.,.4,a);
 float span=smoothstep(-.07,.08,a*3.3-abs(p.x));
 float plane=span*hit*exp(-a*3.7);
 color+=light(plane*(bell(stripe*112.)*(2.2+forks)+bell(stripe*8.)*(.65+ash)));
 if(t<1.94){
  float v=turbulence(10.*(p-s)+vec2(-1.,.83)*t+flow*2.);
  float halo=bell((r-.115-.22*(v-.5))*25.);
  color+=light(power*(.055/(r+.019)+halo*(.18+forks*.74)));
  color+=vec3(.46,.25,.93)*bell((p.y-s.y)*320.)*power*bell((p.x-s.x)*1.6);
  vec2 axis=normalize(-s);
  float u=dot(p-s,axis)/length(s);
  float h=dot(p-s,vec2(-axis.y,axis.x));
  float k=clamp((t-1.245)/.235,0.,1.);
  float jet=smoothstep(1.225,1.28,t)*(1.-smoothstep(1.57,1.82,t))*smoothstep(-.03,.02,u)*(1.-smoothstep(0.,.06,u-k));
  float bend=sin(3.14159*clamp(u,0.,1.));
  vec2 q=vec2(u*7.-t*6.,t*4.);
  float axisH=h+bend*(turbulence(q)-.5)*.124;
  float wisps=turbulence(vec2(u*10.-t*11.,h*14.+t*2.));
  float core=bell((axisH+.026*(wisps-.5))*99.);
  float thread=bell((axisH+bend*(wisps-.5)*.18)*175.);
  color+=light(jet*(4.8*core+2.45*thread+bell(axisH*18.)*(.52+wisps)));
  color+=light(2.1*bell(length(p-s*(1.-k))*18.)*jet);
 }
 color+=light(hit*bell(d*8.)*exp(-a*2.6)*(.9+2.*fog));
 color+=vec3(1.55,1.38,2.05)*flash*(.38+.83*bell(d*2.));
 color=mix(color,1.-exp(-color*1.32),charge);
 color+=vec3(.12,.14,.15)*flash;
 color+=.014*(texture2D(grain,gl_FragCoord.xy/256.).r-.5);
 gl_FragColor=vec4(color,1.);
}`;
  let powerAudio = null;
  let powerAtlas = null, powerAtlasTask = null;
  let powerGL = null, powerProgram = null, powerTried = false, powerField = null;
  let powerPlate = null, powerPlateKey = '', powerPlateTask = null;
  let powerToken = 0, powerRun = null, powerWarmTimer = 0;

  function powerGeometry() {
    const W = Math.max(1, document.documentElement.clientWidth), H = Math.max(1, document.documentElement.clientHeight);
    const box = glove.getBoundingClientRect();
    const S = Math.max(1, Math.min(box.width, box.height));
    const left = box.left + (box.width - S) * .5, top = box.bottom - S;
    return { W, H, L: Math.min(W, H), S, left, top, X: left + 51.4 / 80 * S, Y: top + 32 / 80 * S };
  }
  function powerKey(geom) {
    return geom.W + 'x' + geom.H + (document.documentElement.classList.contains('dark') ? 'd' : 'l');
  }
  function powerFieldScale(W, H) { return Math.min(1.25, Math.sqrt(1150000 / (W * H))); }
  function ensurePowerAudio() {
    if (!powerAudio) {
      powerAudio = new Audio(POWER_AUDIO_URL);
      powerAudio.preload = 'auto';
    }
    return powerAudio;
  }
  function stopPowerAudio() {
    if (!powerAudio) return;
    try { powerAudio.pause(); powerAudio.currentTime = 0; } catch { /* Audio is optional. */ }
  }
  function ensurePowerAtlas() {
    if (!powerAtlasTask) powerAtlasTask = new Promise(resolve => {
      const img = new Image();
      img.decoding = 'async';
      img.addEventListener('load', () => {
        if (img.naturalWidth === 1600 && img.naturalHeight === 80) powerAtlas = img;
        resolve(powerAtlas);
      }, { once: true });
      img.addEventListener('error', () => resolve(null), { once: true });
      img.src = POWER_HAND_URL;
    });
    return powerAtlasTask;
  }
  function powerCanvas() {
    if (!powerField) {
      const canvas = document.createElement('canvas');
      canvas.className = 'inf-fx';
      canvas.hidden = true;
      canvas.setAttribute('aria-hidden', 'true');
      back.after(canvas);
      powerField = canvas;
    }
    return powerField;
  }
  function ensurePowerGL() {
    if (powerTried) return powerGL;
    powerTried = true;
    try {
      const canvas = powerCanvas();
      const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
      if (!gl) return null;
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'], [gl.FRAGMENT_SHADER, POWER_FRAG]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) || 'power shader');
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program) || 'power program');
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const attrib = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(attrib);
      gl.vertexAttribPointer(attrib, 2, gl.FLOAT, false, 0, 0);
      for (let i = 1; i >= 0; i--) {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, i ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.uniform1i(gl.getUniformLocation(program, i ? 'grain' : 'paper'), i);
        if (i) {
          // 256×256 双通道噪声：与着色器 noise3 的 z 偏移重对齐，两轴各自回绕。
          let seed = 721;
          const noise = Uint8Array.from({ length: 65536 }, () => (seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 24);
          const data = new Uint8Array(131072);
          for (let j = 0; j < 65536; j++) {
            data[j * 2] = noise[j];
            data[j * 2 + 1] = noise[(((j >> 8) + 17) & 255) * 256 + ((j + 37) & 255)];
          }
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, 256, 256, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, data);
        }
      }
      powerProgram = program;
      powerGL = gl;
      canvas.addEventListener('webglcontextlost', event => event.preventDefault());
    } catch {
      powerGL = null;
    }
    return powerGL;
  }
  function powerPlateFill(plate) {
    const curtain = root.querySelector('.inf-curtain');
    const ctx = plate.getContext('2d');
    ctx.fillStyle = (curtain && getComputedStyle(curtain).backgroundColor) || '#f5f5f0';
    ctx.fillRect(0, 0, plate.width, plate.height);
  }
  /* 把当前终幕画面（帷幔 + 尘归尘土归土）拍成定格贴图，小心地去掉手套与撤退层。 */
  function buildPowerPlate(W, H) {
    const scale = powerFieldScale(W, H);
    const plate = document.createElement('canvas');
    plate.width = Math.max(1, Math.floor(W * scale));
    plate.height = Math.max(1, Math.floor(H * scale));
    return new Promise(resolve => {
      let settled = false, image = null;
      const finish = ok => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) { try { plate.getContext('2d').drawImage(image, 0, 0, plate.width, plate.height); } catch { ok = false; } }
        if (!ok) powerPlateFill(plate);
        resolve(plate);
      };
      const timer = setTimeout(() => finish(false), 900);
      try {
        const copy = document.documentElement.cloneNode(true);
        const links = document.querySelectorAll('link[rel~="stylesheet"]');
        copy.querySelectorAll('link[rel~="stylesheet"]').forEach((link, i) => {
          const source = links[i];
          const sheet = source && source.sheet;
          if (!sheet) { link.remove(); return; }
          const inline = document.createElement('style');
          inline.media = source.media;
          try { inline.textContent = Array.from(sheet.cssRules, rule => rule.cssText).join('\n'); } catch { /* 跨域样式表跳过 */ }
          link.replaceWith(inline);
        });
        copy.querySelectorAll('script,noscript,template,meta,title,link,#rift,#hog-stage,#zero-layer,#zero-shield,.paper-texture,.local-dev-badge,#takeoff,header,main,footer,.skip-link').forEach(node => node.remove());
        const inf = copy.querySelector('[data-infinity]');
        if (inf) inf.querySelectorAll('.inf-void,.inf-dock,.inf-fx,.inf-a11y').forEach(node => node.remove());
        const freeze = document.createElement('style');
        freeze.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}';
        const head = copy.querySelector('head');
        if (head) head.append(freeze);
        copy.style.cssText += `;display:block;width:${W}px;height:${H}px;overflow:hidden`;
        const source = new XMLSerializer().serializeToString(copy);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${source}</foreignObject></svg>`;
        image = new Image();
        image.addEventListener('load', () => finish(true), { once: true });
        image.addEventListener('error', () => finish(false), { once: true });
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      } catch { finish(false); }
    });
  }
  function ensurePowerPlate() {
    const geom = powerGeometry(), key = powerKey(geom);
    if (powerPlate && powerPlateKey === key) return Promise.resolve(powerPlate);
    if (powerPlateTask && powerPlateKey === key) return powerPlateTask;
    powerPlateKey = key;
    powerPlate = null;
    powerPlateTask = buildPowerPlate(geom.W, geom.H).then(plate => {
      if (powerPlateKey === key) powerPlate = plate;
      return plate;
    });
    return powerPlateTask;
  }
  /* 「算了，还是毁灭吧」点亮力量宝石后先把音频、手套图集、着色器与定格贴图备好。 */
  function warmPower() {
    if (motion.matches) return;
    try { ensurePowerAudio().load(); } catch { /* Audio is optional. */ }
    ensurePowerAtlas();
    clearTimeout(powerWarmTimer);
    powerWarmTimer = setTimeout(() => {
      if (destroying || root.dataset.finale !== 'ready' || root.dataset.finaleIntent !== 'power') return;
      ensurePowerGL();
      ensurePowerPlate();
    }, 480);
  }
  function stopVoid() {
    if (voidRaf) { cancelAnimationFrame(voidRaf); voidRaf = 0; }
    if (!run && !destroying) {
      back.hidden = true;
      back.width = back.height = 1;
      width = height = 0;
    }
  }
  function stopDestroy(resetPose = true) {
    powerToken++;
    if (destroyRaf) { cancelAnimationFrame(destroyRaf); destroyRaf = 0; }
    powerRun = null;
    stopPowerAudio();
    destroying = false;
    delete root.dataset.shake;
    root.style.removeProperty('--inf-sx');
    root.style.removeProperty('--inf-sy');
    if (powerField) powerField.hidden = true;
    front.hidden = true;
    if (resetPose && !run) still();
  }
  function startVoidAmbient() {
    stopVoid();
    if (motion.matches || !b || document.hidden || root.dataset.finale !== 'destroyed') return;
    back.hidden = false;
    canvasSize();
    const motes = Array.from({ length: 42 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: .7 + Math.random() * 2.0,
      vx: (Math.random() - .5) * 8,
      vy: -4 - Math.random() * 10,
      phase: Math.random() * TAU,
      col: Math.random() > .3 ? '#c084fc' : '#e9d5ff',
    }));
    let last = performance.now();
    const loop = now => {
      if (root.dataset.finale !== 'destroyed' || run || destroying || motion.matches || document.hidden) {
        stopVoid();
        return;
      }
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      canvasSize();
      b.clearRect(0, 0, width, height);
      const neb = b.createRadialGradient(width * .5, height * .46, 0, width * .5, height * .46, Math.max(width, height) * .48);
      neb.addColorStop(0, 'rgba(126, 34, 206, .14)');
      neb.addColorStop(.55, 'rgba(59, 7, 100, .05)');
      neb.addColorStop(1, 'rgba(5, 4, 8, 0)');
      b.fillStyle = neb;
      b.fillRect(0, 0, width, height);
      for (const m of motes) {
        m.x = (m.x + m.vx * dt + width) % width;
        m.y = (m.y + m.vy * dt + height) % height;
        b.globalAlpha = .18 + .62 * (.5 + .5 * Math.sin(now * .0018 + m.phase));
        b.fillStyle = m.col;
        b.beginPath(); b.arc(m.x, m.y, m.r, 0, TAU); b.fill();
      }
      b.globalAlpha = 1;
      voidRaf = requestAnimationFrame(loop);
    };
    voidRaf = requestAnimationFrame(loop);
  }
  function enterVoid() {
    stopDestroy(true);
    stopVoid();
    finaleIntent = 'time';
    delete root.dataset.finaleIntent;
    if (errHostEl) errHostEl.textContent = 'hogrush';
    if (errFeedbackEl) errFeedbackEl.textContent = '';
    if (!savedTitleBeforeDestroy) savedTitleBeforeDestroy = document.title;
    document.title = location.host || 'hogrush.cc';
    root.dataset.finale = 'destroyed';
    ui('无法访问此网站。已被紫色力量宝石摧毁，页面底部藏有时间宝石恢复入口。');
    errReloadBtn?.focus({ preventScroll: true });
  }
  function destroy() {
    if (run || destroying || stage !== 2 || root.dataset.finale !== 'ready') return;
    stopPeace(false);
    stopTypewriter();
    stopVoid();
    destroying = true;
    const token = ++powerToken;
    if (motion.matches || !b || !f) {
      root.dataset.finale = 'destroying';
      delete root.dataset.finaleIntent;
      ui('紫色力量宝石正在摧毁一切。');
      enterVoid();
      return;
    }
    const geom = powerGeometry();
    const launch = () => {
      if (!destroying || token !== powerToken) return;
      if (motion.matches || !b || !f) { enterVoid(); return; }
      root.dataset.finale = 'destroying';
      delete root.dataset.finaleIntent;
      ui('紫色力量宝石正在摧毁一切。');
      unlock();
      back.hidden = front.hidden = false;
      canvasSize();
      startPower(powerGeometry());
    };
    if (powerPlate && powerPlateKey === powerKey(geom) && powerAtlas) launch();
    else Promise.all([ensurePowerPlate(), ensurePowerAtlas()]).then(launch, launch);
  }

  function startPower(geom) {
    const gl = ensurePowerGL();
    const atlas = powerAtlas, plate = powerPlate;
    const { W, H, L, S, X, Y } = geom;
    const field = gl ? powerCanvas() : null;
    if (field) {
      const scale = powerFieldScale(W, H);
      field.width = Math.floor(W * scale);
      field.height = Math.floor(H * scale);
      gl.viewport(0, 0, field.width, field.height);
      gl.useProgram(powerProgram);
      gl.activeTexture(gl.TEXTURE0);
      if (plate) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plate);
      gl.uniform2f(gl.getUniformLocation(powerProgram, 'size'), field.width, field.height);
      gl.uniform2f(gl.getUniformLocation(powerProgram, 'fit'), 1, 1);
    } else if (b && plate) {
      b.clearRect(0, 0, W, H);
      b.drawImage(plate, 0, 0, W, H);
    }
    const loc = gl ? {
      source: gl.getUniformLocation(powerProgram, 'source'),
      t: gl.getUniformLocation(powerProgram, 't'),
    } : null;

    /* 碎裂网格与尘屑：按垂直平分线切出 Voronoi 碎片，越靠近冲击点越细。 */
    const rand = Math.random, shards = [], dust = [];
    {
      const sites = Array.from({ length: 385 }, (_, i) => {
        const a = rand() * TAU, r = L * .36 * rand() ** .75;
        return i < 115 ? [Math.cos(a) * r, Math.sin(a) * r] : [(rand() - .5) * W, (rand() - .5) * H];
      });
      for (const [x, y] of sites) {
        let cell = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]];
        // A cell only shrinks. If even its farthest corner lies strictly
        // inside the half-plane, clipping cannot change any vertex.
        let left = -W / 2, right = W / 2, top = -H / 2, bottom = H / 2;
        for (const [u, v] of sites) {
          const dx = u - x, dy = v - y;
          if (!dx && !dy) continue;
          const cut = (u * u + v * v - x * x - y * y) / 2;
          if ((dx >= 0 ? right : left) * dx + (dy >= 0 ? bottom : top) * dy < cut) continue;
          const next = [];
          let [a, bv] = cell[cell.length - 1], da = a * dx + bv * dy - cut;
          for (const [c, d] of cell) {
            const db = c * dx + d * dy - cut;
            if ((da < 0) !== (db < 0)) {
              const k = da / (da - db);
              next.push([a + (c - a) * k, bv + (d - bv) * k]);
            }
            if (db <= 0) next.push([c, d]);
            a = c; bv = d; da = db;
          }
          cell = next;
          left = top = Infinity;
          right = bottom = -Infinity;
          for (let i = 0; i < cell.length; i++) {
            const vx = cell[i][0], vy = cell[i][1];
            if (vx < left) left = vx;
            if (vx > right) right = vx;
            if (vy < top) top = vy;
            if (vy > bottom) bottom = vy;
          }
        }
        const path = new Path2D();
        let [a, bv] = cell[cell.length - 1];
        path.moveTo(a - x, bv - y);
        for (const [u, v] of cell) {
          const jag = .1 * Math.sin((a + u) * .4 + (bv + v) * .8) * Math.sign(u - a);
          path.lineTo((a + u) / 2 - x + (v - bv) * jag, (bv + v) / 2 - y - (u - a) * jag);
          path.lineTo(u - x, v - y);
          a = u; bv = v;
        }
        path.closePath();
        const radius = Math.ceil(Math.max(...cell.map(([u, v]) => Math.hypot(u - x, v - y))) * 1.2);
        shards.push({
          radius, path, x, y, a: Math.atan2(y, x) + (rand() - .5) * .7,
          delay: Math.hypot(x, y) / Math.hypot(W, H) * 1.06 + rand() * .067,
          spin: (rand() - .5) * 13, z: rand(), speed: .38 + rand() * 1.38,
        });
      }
      shards.sort((a, b) => a.z - b.z);
      for (let i = 0; i < 2050; i++) dust.push({ a: rand() * TAU, z: rand(), delay: rand() ** 3 * 1.45, life: .45 + rand() * 2.6 });
    }

    function drawGlow(x, y, r, alpha) {
      if (alpha <= 0) return;
      f.save();
      f.translate(x, y);
      f.scale(r, r);
      f.globalCompositeOperation = 'lighter';
      f.globalAlpha = clamp(alpha);
      const g = f.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [s, c] of [[0, '#ffffff'], [.065, '#ffeaff'], [.18, '#f5dfff98'], [.42, '#c694ff38'], [1, '#c694ff00']]) g.addColorStop(s, c);
      f.fillStyle = g;
      f.fillRect(-1, -1, 2, 2);
      f.scale(3, .012);
      f.fillRect(-1, -1, 2, 2);
      f.restore();
    }
    function drawArc(x, y, u, v, alpha, seed, bend) {
      if (alpha <= 0) return;
      let k = seed | 0;
      const noise = () => ((k = Math.imul(1664525, k) + 1013904223 | 0) >>> 0) / 4294967296 - .5;
      const path = new Path2D();
      path.moveTo(x, y);
      const split = (a, bv, c, d, n) => {
        if (!n) { path.lineTo(c, d); return; }
        const m = (a + c) / 2 + noise() * bend * 2 ** (n - 6), h = (bv + d) / 2 + noise() * bend * 2 ** (n - 6);
        split(a, bv, m, h, n - 1);
        split(m, h, c, d, n - 1);
      };
      split(x, y, u, v, 6);
      for (const [w, c] of [[14, '#6f09ff38'], [5, '#b23cff99'], [1.35, '#fff3ff']]) {
        f.globalAlpha = clamp(alpha);
        f.lineWidth = w;
        f.strokeStyle = c;
        f.stroke(path);
      }
      f.globalAlpha = 1;
    }
    function drawDebris(t) {
      const age = t - 1.48;
      f.save();
      f.translate(W / 2, H / 2);
      for (const { radius, path, x, y, a, delay, spin, z, speed } of shards) {
        const b = age - delay;
        if (age < .02 || b < -.117 || b > 1.75) continue;
        f.save();
        const travel = Math.max(0, b), dist = travel * speed * L * (.32 + z);
        f.translate(x + Math.cos(a) * dist, y + Math.sin(a) * dist + L * .48 * travel ** 2);
        if (b > 0) {
          f.rotate(spin * travel * .63);
          const size = (1 + travel * (z * 3 - 1.04)) * (1 - clamp(travel / (.23 + z * 1.32))) ** .8;
          if (size < .01) { f.restore(); continue; }
          f.scale(size * Math.cos(spin * travel), size);
          f.globalAlpha = clamp(1.35 - travel) * clamp(age * 7);
          f.fillStyle = '#171318';
          f.save(); f.translate(0, radius * .065); f.fill(path); f.restore();
          const rock = f.createLinearGradient(-radius, 0, radius, radius * .26);
          rock.addColorStop(0, '#c3a4ff'); rock.addColorStop(.19, '#493072'); rock.addColorStop(.42, '#221636'); rock.addColorStop(1, '#090712');
          f.fillStyle = rock;
          f.fill(path);
          f.save();
          f.clip(path);
          f.globalAlpha *= (.14 + .59 * z) * Math.exp(-travel * 5.8);
          if (plate) {
            const k = plate.width / W;
            f.drawImage(plate, (W / 2 + x - radius) * k, (H / 2 + y - radius) * k, 2 * radius * k, 2 * radius * k, -radius, -radius, 2 * radius, 2 * radius);
          }
          f.restore();
          f.fillStyle = 'rgba(142,96,190,' + (.12 * Math.sin(spin * b) ** 2) + ')';
          f.fill(path);
        }
        f.globalAlpha = clamp((b + .12) * 8) * clamp(1 - b * 3.2);
        f.lineWidth = b < 0 ? 2.6 : 1;
        f.strokeStyle = b < 0 ? '#995ee2' : '#edcfff';
        f.stroke(path);
        if (b < .08) { f.lineWidth = .8; f.strokeStyle = '#fff5ff'; f.stroke(path); }
        f.restore();
      }
      f.globalCompositeOperation = 'lighter';
      for (const { a, z, delay, life } of dust) {
        const b = age - delay;
        if (b < 0 || b > life) continue;
        const d = L * ((.28 + z * z * 1.2) * Math.log(1 + b * 2) + delay * .21);
        const x = Math.cos(a) * d, y = Math.sin(a) * d + L * .105 * b * b;
        f.globalAlpha = clamp((life - b) * 1.5) * (.24 + .71 * z) * Math.exp(-b * .85);
        f.strokeStyle = b < .24 ? '#eee3ff' : z > .89 ? '#ffc489' : '#b790ff';
        f.lineWidth = .45 + z * z * .94;
        const streak = .7 + z ** 3 * 26 * Math.exp(-b * 6);
        const dx = Math.cos(a) * streak, dy = Math.sin(a) * streak;
        f.beginPath(); f.moveTo(x, y); f.lineTo(x + dx, y + dy); f.stroke();
        if (streak > 2) {
          f.globalAlpha *= .24; f.lineWidth *= 2.6; f.stroke();
          f.beginPath(); f.moveTo(x, y); f.lineTo(x - dx, y - dy); f.lineWidth *= .28; f.stroke();
        }
      }
      f.restore();
    }
    function drawFrame(t) {
      f.clearRect(0, 0, W, H);
      const age = t - 1.48, c = clamp(t / 1.1), frame = Math.min(19, Math.floor(t * 11));
      const kick = Math.exp(-Math.abs(t - 1.345) * 17);
      // 只有宝石跟着原版指节帧动，手套本体由 20 帧图集直接落位。
      const x = X - S * .022 * c, y = Y - S * .018 * c;
      if (gl) {
        gl.uniform2f(loc.source, x / W, y / H);
        gl.uniform1f(loc.t, t);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        f.fillStyle = 'rgba(23,4,35,' + (.53 * c) + ')';
        f.fillRect(0, 0, W, H);
        if (age > 0) {
          f.fillStyle = '#0a0411';
          f.beginPath(); f.arc(W / 2, H / 2, age * Math.hypot(W, H) * .42, 0, TAU); f.fill();
          drawGlow(W / 2, H / 2, L * age, 1 - age * .4);
        }
      }
      if (t < 1.93) {
        f.globalAlpha = clamp((1.91 - t) * 3.1);
        if (atlas) f.drawImage(atlas, frame * 80, 0, 80, 80, geom.left, geom.top, S, S);
        f.globalAlpha = 1;
        const fl = c * clamp((1.83 - t) * 3.6), seed = Math.floor(t * 24);
        drawGlow(x, y, S * (.15 + c * .44 + .3 * kick), fl);
        for (let i = 0; i < 6; i++) {
          const a = i * 2.4 + t * .66, d = S * (.17 + .23 * c + .12 * Math.sin(i * 94 + seed));
          drawArc(x, y, x + d * Math.cos(a), y + d * Math.sin(a), fl * (.34 + .32 * Math.sin(seed + i)), seed * 117 + i, S * .32);
        }
        const k = clamp((t - 1.245) / .235);
        if (k > 0) {
          const u = x + (W / 2 - x) * k, v = y + (H / 2 - y) * k;
          drawGlow(u, v, L * .15, fl);
          for (let i = 0; i < (gl ? 2 : 5); i++) drawArc(x, y, u, v, fl * (gl ? .32 : 1), seed * 65 + i, L * (.045 + .05 * i) * k);
        }
      }
      if (age > 0) {
        drawDebris(t);
        if (age < .88) {
          drawGlow(W / 2, H / 2, L * (.39 + age), Math.exp(-age * 6));
          for (let i = 0; i < 6; i++) {
            const a = i * 2.4, r = Math.hypot(W, H) * age * .94;
            drawArc(W / 2 + Math.cos(a) * r * .4, H / 2 + Math.sin(a) * r * .4, W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a), (.5 + .35 * Math.cos(i * 35 + t * 18)) * Math.exp(-age * 6) * .45, i * 87 + Math.floor(t * 12), r * .24);
          }
        }
      }
    }
    function drawEnding(t) {
      if (t < 3.6) return;
      const pull = smooth((t - 3.6) / .27);
      f.save();
      f.fillStyle = 'rgba(5,4,8,' + smooth((t - 3.8) / .08) + ')';
      f.fillRect(0, 0, W, H);
      f.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 105; i++) {
        const u = smooth((t - 3.6 - (i % 13) * .005) / .215);
        const a = i * 2.4 + u * .56, r = L * (.36 + .29 * Math.sin(i * 51) ** 2) * (1 - u);
        f.globalAlpha = Math.sin(Math.PI * u) * .62;
        f.fillStyle = i % 5 ? '#b38bff' : '#fff8ff';
        f.beginPath(); f.arc(W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a), .45 + i % 4 * .22, 0, TAU); f.fill();
      }
      if (pull < 1) {
        const r = L * (.025 + .22 * (1 - pull));
        const core = f.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r);
        core.addColorStop(0, '#f2deff'); core.addColorStop(.12, '#b773ff99'); core.addColorStop(1, '#661aff00');
        f.globalAlpha = Math.sin(Math.PI * pull);
        f.fillStyle = core;
        f.fillRect(W / 2 - r, H / 2 - r, 2 * r, 2 * r);
      }
      f.restore();
    }

    const audio = ensurePowerAudio();
    const run = powerRun = { started: performance.now(), offset: 0, syncing: false };
    run.syncing = true;
    try { audio.currentTime = 0; } catch { /* Audio is optional. */ }
    try {
      const playing = audio.play();
      if (playing && playing.catch) playing.catch(err => { if (err && err.name !== 'AbortError' && powerRun === run) run.syncing = false; });
    } catch { run.syncing = false; }
    const tick = now => {
      destroyRaf = 0;
      if (powerRun !== run || !destroying) return;
      const elapsed = Math.max(0, (now - run.started) / 1000);
      if (run.syncing) {
        if (!audio || audio.ended || audio.paused) run.syncing = false;
        else {
          const ct = audio.currentTime;
          if (elapsed - ct > .8) run.syncing = false;
          else run.offset = elapsed - ct;
        }
      }
      const t = Math.max(0, elapsed - run.offset);
      if (gl && gl.isContextLost && gl.isContextLost()) { enterVoid(); return; }
      drawFrame(t);
      drawEnding(t);
      if (t < POWER_END) { destroyRaf = requestAnimationFrame(tick); return; }
      enterVoid();
    };
    // 首帧同步落笔再显形，避免取消隐藏时闪一帧空画布。
    drawFrame(0);
    drawEnding(0);
    if (field) field.hidden = false;
    destroyRaf = requestAnimationFrame(tick);
  }

  // The two small files are byte-identical extracts of the original bank.
  // Stage the first gesture without creating an AudioContext or playing sound.
  const gestureFiles = {
    snap: '/assets/snap-41998dee11.mp3',
    rewind: '/assets/rewind-0230ca288e.mp3'
  };
  const decoded = new Map(), decoding = new Set();
  const ashOffsets = new WeakMap();
  let audioMedia = null, audioMediaPromise = null, lastAsh = null;

  // Browser MP3 decoders expose different amounts of leading padding.
  // Measure each mono ash sample once, retaining a quiet 10 ms attack.
  function ashOffset(buffer) {
    const pcm = buffer.getChannelData(0), rate = buffer.sampleRate;
    const stride = Math.round(.005 * rate);
    const end = Math.min(pcm.length, Math.floor(.1 * rate));
    for (let i = 0; i + stride <= end; i += stride) {
      let energy = 0;
      for (let j = i; j < i + stride; j++) energy += pcm[j] * pcm[j];
      if (energy / stride >= 10 ** (-44 / 10)) return Math.max(0, i / rate - .010);
    }
    return 0;
  }

  async function readSound(url, bank = false) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(url, {signal: controller.signal, keepalive: url === gestureFiles.snap});
      if (!response.ok) return null;
      return await (bank ? response.json() : response.arrayBuffer());
    } catch { return null; }
    finally { clearTimeout(timeout); }
  }
  let snapBytes;
  function requestSnap() {
    snapBytes ??= readSound(gestureFiles.snap).then(bytes => {
      if (!bytes || !bytes.byteLength) snapBytes = null;
      return bytes;
    });
    return snapBytes;
  }
  function warmSnap() {
    if (!motion.matches && !document.hidden && !navigator.connection?.saveData &&
        (window.AudioContext || window.webkitAudioContext) && !audioMedia && !decoded.has('snap')) requestSnap();
  }
  function loadAudioMedia() {
    if (audioMedia) return Promise.resolve(audioMedia);
    if (!audioMediaPromise) {
      audioMediaPromise = readSound(AUDIO_MEDIA_URL, true).then(data => {
        if (data?.snap && data.rewind && Array.isArray(data.ash) && data.ash.length) audioMedia = data;
        return audioMedia;
      }).finally(() => { audioMediaPromise = null; });
    }
    return audioMediaPromise;
  }
  async function decodeClip(context, key, bank, base64) {
    const task = bank ? key : 'single-' + key;
    if (decoded.has(key) || decoding.has(task)) return;
    decoding.add(task);
    try {
      const bytes = bank
        ? Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer
        : key === 'snap' ? (await requestSnap())?.slice(0) : await readSound(gestureFiles[key]);
      if (!bytes || decoded.has(key) || audio !== context) return;
      const buffer = await context.decodeAudioData(bytes);
      // Some decoders accept truncated MP3 streams. The known clips are
      // 2.88 s, 3.52 s and 4.15 s, plus at most a few frames of padding.
      const expected = key === 'snap' ? 2.88 : key === 'rewind' ? 3.52 : 4.15;
      if (Math.abs(buffer.duration - expected) > .10) throw new Error('Incomplete sound');
      if (key.startsWith('ash-')) ashOffsets.set(buffer, ashOffset(buffer));
      // Async work can populate the cache only. No completion handler plays sound.
      if (audio === context && !decoded.has(key)) decoded.set(key, buffer);
    } catch {
      // A bad entry must not poison its siblings or stick across later gestures.
      if (bank && audioMedia === bank) audioMedia = null;
    } finally {
      decoding.delete(task);
      if (key === 'snap' && (decoded.has(key) || !bank)) snapBytes = null;
    }
  }
  function unlock() {
    try {
      if (!audio || audio.state === 'closed') {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC({latencyHint:'balanced'});
        bus = audio.createGain();
        bus.connect(audio.destination);
        // A device or tab interruption can freeze the audio clock while the
        // animation advances. Discard any active sound instead of replaying it.
        audio.addEventListener('statechange', ({target}) => {
          if (target === audio && target.state !== 'running' && run?.voices.size) stopVoices(run);
        });
      }
      if (audio.state !== 'running') audio.resume().catch(() => {});
      const context = audio;
      loadAudioMedia().then(async data => {
        if (!data || audio !== context) return;
        // Do not queue the whole bank in parallel with the first paint. Keep
        // gesture decoding independent so a delayed ash cannot block a snap.
        decodeClip(context, 'snap', data, data.snap);
        decodeClip(context, 'rewind', data, data.rewind);
        for (let i = 0; i < data.ash.length && audio === context; i++) {
          await decodeClip(context, 'ash-' + i, data, data.ash[i]);
        }
      });
    } catch { /* Audio is optional. */ }
  }
  // Two site windows can both be visible. Only the most recent gesture
  // owns sound. Returning focus must not restart a previous scene's tail.
  let ownsSound = true, soundChannel = null, soundStamp = 0;
  function releaseSound() {
    if (!ownsSound) return;
    ownsSound = false;
    stopVoices(run);
    if (freeze) {
      freeze.ash = null;
      for (const src of freeze.sources) { try { src.stop(); } catch {} }
    }
    // Also fade incidental sounds already queued on this window's old bus.
    if (!bus) return;
    if (audio.state !== 'running') { bus.disconnect(); return; }
    const now = audio.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(0, now + .016);
  }
  function claimSound() {
    if (document.hidden) return;
    if (!ownsSound && audio && audio.state !== 'closed') {
      // Reuse the unlocked context, but don't reopen a previously muted bus.
      bus = audio.createGain();
      bus.connect(audio.destination);
    }
    ownsSound = true;
    soundStamp = performance.timeOrigin + performance.now();
    try {
      if (!soundChannel) {
        soundChannel = new BroadcastChannel('hogrush-infinity-audio');
        soundChannel.onmessage = ({data}) => {
          if (typeof data === 'number' && data > soundStamp) releaseSound();
        };
      }
      soundChannel.postMessage(soundStamp);
    } catch { /* Window blur and visibility still cover separate browsers. */ }
  }
  addEventListener('blur', releaseSound);
  addEventListener('pagehide', () => {
    soundChannel?.close();
    soundChannel = null;
  });

  // Keep the longer queue local to the snap and its overlapping first ash.
  // Use the regular bus for the rest of the tour and all other interactions.
  function prepareOpening(active) {
    const AC = window.AudioContext;
    // Keep engines without device timing and underrun reporting on the original path.
    if (!AC || !AC.prototype.getOutputTimestamp || !('playbackStats' in AC.prototype)) return;
    let context;
    try {
      context = new AC({latencyHint:.060});
      const output = context.createGain();
      output.connect(context.destination);
      active.opening = {context, output, lead:0};
      context.addEventListener('statechange', () => {
        if (context.state !== 'running' && active.opening?.context === context) stopVoices(active);
      });
      if (context.state !== 'running') context.resume().catch(() => releaseOpening(active));
    } catch {
      active.opening = null;
      context?.close().catch(() => {});
    }
  }
  function releaseOpening(active) {
    const pair = active.opening;
    if (!pair) return;
    active.opening = null;
    // Allow a pending stop envelope and the device queue to drain first.
    setTimeout(() => pair.context.close().catch(() => {}), 200);
  }

  function prepareGesture(active) {
    if (!audio || decoded.has(active.kind)) return;
    const context = audio;
    active.rescue = setTimeout(() => {
      if (run === active && !active.hit && audio === context) decodeClip(context, active.kind);
    }, 0);
  }
  function playAsh() {
    if (!ownsSound || document.hidden) return true;
    if (audio?.state !== 'running') return false;
    const clips = [];
    for (const [key, buffer] of decoded) if (key.startsWith('ash-')) clips.push(buffer);
    const alternatives = clips.filter(clip => clip !== lastAsh);
    const pool = alternatives.length ? alternatives : clips;
    if (!pool.length) return false;
    lastAsh = pool[Math.floor(Math.random() * pool.length)];
    playBuffer(lastAsh, .64, ashOffsets.get(lastAsh), 0, run.opening?.output);
    return true;
  }
  // Cell 19 is contact. A larger device queue needs a correspondingly
  // earlier scheduling window, without moving the actual sound or animation.
  function cueSnap(active) {
    if (active.hit) return;
    if (lastPose >= SNAP_CELL && lastPose <= SNAP_CELL + 3) {
      releaseOpening(active);
      playGesture(active);
      return;
    }
    if (lastPose < SNAP_CELL - (active.opening ? 3 : 1) || lastPose >= SNAP_CELL ||
        !ownsSound || document.hidden || audio?.state !== 'running' || !decoded.has('snap')) return;
    const flash = active.start + SNAP_CELL * GESTURE / FRAME_COUNT;
    const now = performance.now();
    if (flash - now > (active.opening ? 155 : 40) || flash <= now) return;
    const context = active.opening?.context || audio;
    if (context.state !== 'running' || !context.getOutputTimestamp) return;
    const stamp = context.getOutputTimestamp();
    const lag = stamp.performanceTime + (context.currentTime - stamp.contextTime) * 1000 - now;
    if (!(stamp.contextTime > 0 && stamp.performanceTime > 0 && lag >= 20 && lag < (active.opening ? 190 : 160))) {
      if (active.opening && flash - now < 70) releaseOpening(active);
      return;
    }
    if (active.opening) {
      // The ordinary path includes the device latency and a partial render block.
      const ordinary = (audio.outputLatency + audio.baseLatency * .5) * 1000;
      active.opening.lead = clamp(lag - (ordinary || 40), 0, 110);
    }
    // Aim the beginning of the recording at the first display refresh after
    // contact. Its original quiet lead-in stays intact. Keep the scheduling guard.
    const when = stamp.contextTime + (flash + 16 - stamp.performanceTime) / 1000;
    playGesture(active, when);
  }
  function playGesture(active, at = 0) {
    active.hit = true;
    clearTimeout(active.rescue);
    const buffer = decoded.get(active.kind);
    if (!ownsSound || !buffer || document.hidden || audio?.state !== 'running') return;
    playBuffer(buffer, active.kind === 'snap' ? .53 : .48, 0, at, active.opening?.output);
  }
  function playBuffer(buffer, volume, offset = 0, at = 0, output = bus) {
    const context = output.context;
    const source = context.createBufferSource(), gain = context.createGain();
    const playing = run.voices;
    const ash = buffer === lastAsh;
    // A delayed scene or manual scroll must never stack two ash beds.
    const previous = run.ashVoice?.source;
    if (ash && playing.has(previous)) fadeVoice(previous, playing.get(previous));
    source.buffer = buffer;
    gain.gain.value = 0;
    // The six ash clips carry substantial sub-bass under the snap tail.
    // Roll off only that layer. Keep the glove and stone recordings dry.
    const rumble = ash ? context.createBiquadFilter() : null;
    if (rumble) {
      rumble.type = 'highpass';
      rumble.frequency.value = 32;
      rumble.Q.value = -3.01;
      source.connect(rumble).connect(gain);
    } else source.connect(gain);
    gain.connect(output);
    playing.set(source, gain);
    source.onended = () => {
      playing.delete(source);
      source.disconnect();
      rumble?.disconnect();
      gain.disconnect();
    };
    // Read the clock after wiring the nodes. A small lead keeps the envelope
    // and the sample on the same frame even at a render-quantum boundary.
    const when = Math.max(at, context.currentTime + .004);
    const attack = ash ? (offset > .1 ? .008 : .021) : .005;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(volume, when + attack);
    if (ash) run.ashVoice = {source, start: when - offset};
    source.start(when, offset);
  }
  function fadeVoice(source, gain) {
    try {
      if (source.context.state !== 'running') {
        gain.disconnect();
        source.stop();
        return;
      }
      const now = source.context.currentTime, level = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(level, now);
      gain.gain.linearRampToValueAtTime(0, now + .012);
      source.stop(now + .015);
    } catch { /* The context may have closed during navigation. */ }
  }
  function stopVoices(active) {
    if (!active) return;
    clearTimeout(active.rescue);
    for (const [source, gain] of active.voices) fadeVoice(source, gain);
    active.voices.clear();
    active.ashVoice = null;
    releaseOpening(active);
  }
  function finish() {
    if (!run) return;
    endStop(false);
    const active=run;
    cancelAnimationFrame(frame); frame=0;
    for (const track of active.tracks) {
      track.time = active.kind === 'snap' ? DUST : 0;
      cut(track);
    }
    active.inkBody?.removeAttribute('data-ash-ink');
    active.exit?.clear();
    stopVoices(active); clearFX();
    if(active.kind==='snap') {stage++;history.push(active.tracks);}
    else {stage=0;history=[];delete root.dataset.finale;}
    run=null;
    if (stage === 2) beginFinale();
    else ui(stage===1?'部分内容已灰化。可以继续打响指或逆转时间。':'首页已恢复。');
  }
  function scrollLimit() {
    return Math.max(0, document.documentElement.scrollHeight - innerHeight);
  }
  function planScenes(tracks) {
    const viewport = innerHeight;
    const limit = scrollLimit();
    const headerHeight = siteHeader?.getBoundingClientRect().height ?? 0;
    const topMargin = Math.min(headerHeight + 18, viewport * .24);
    const bottomMargin = viewport - 36;
    const navTracks = tracks.filter(track => track.el.dataset.infNavPart);
    const entries = tracks.filter(track => !track.el.dataset.infNavPart).map(track => {
      const rect = track.el.getBoundingClientRect();
      const center = scrollY + rect.top + rect.height / 2;
      const half = Math.min(rect.height / 2, (bottomMargin - topMargin) * .43);
      return {
        track, center, section: track.el.closest('main > section, footer'),
        min: clamp(center + half - bottomMargin, 0, limit),
        max: clamp(center - half - topMargin, 0, limit)
      };
    }).sort((a,b) => a.center-b.center);
    const scenes = [];
    for (const entry of entries) {
      let scene = scenes.at(-1);
      if (!scene || scene.section !== entry.section || entry.min > scene.max || entry.max < scene.min) {
        scene = {section:entry.section, min:entry.min, max:entry.max, tracks:[]};
        scenes.push(scene);
      }
      scene.min = Math.max(scene.min, entry.min);
      scene.max = Math.min(scene.max, entry.max);
      entry.track.offset = Math.min(scene.tracks.length*35, 175);
      scene.tracks.push(entry.track);
      scene.duration = DUST + entry.track.offset;

    }
    let y = scrollY;
    for (const scene of scenes) {
      scene.to = clamp(y, scene.min, scene.max);
      y = scene.to;
    }
    if (navTracks.length) {
      // When both glass and lettering were drawn together, retrace a shared edge.
      const glass = navTracks.find(track => track.el.dataset.infNavPart === 'surface');
      for (const track of navTracks) track.navSeed ??= glass?.seed ?? track.seed;
      const first = scenes[0] ?? {to:scrollY,tracks:[],duration:DUST};
      if (!scenes.length) scenes.push(first);
      // The header is sticky, so it can share the first scene at its actual scroll position.
      first.tracks.unshift(...navTracks);
    }
    return scenes;
  }

  function enterScene(active, now) {
    if (active.sceneIndex > 0) releaseOpening(active);
    const scene = active.scenes[active.sceneIndex];
    // Reveal during camera travel, before sampling the painted ink.
    if (active.kind === 'snap') {
      for (const {el} of scene.tracks) if (el.classList.contains('reveal')) el.classList.add('is-visible');
    }
    active.phase = 'move';
    active.phaseStart = now;
    active.fromY = scrollY;
    const distance = Math.abs(scene.to-active.fromY);
    active.travel = distance < 2 ? 0 : active.kind === 'rewind'
      ? clamp((420 + distance*.48) / REWIND_SPEED, 480 / REWIND_SPEED, 980 / REWIND_SPEED) : SCENE_TRAVEL;
    active.settledAt = null;
  }
  // Visibility and clipping change paint and inertness, but not the boxes.
  // Measure all tracks in a rewind scene before the first style write.
  function measureTrack(track, time) {
    const r = track.el.getBoundingClientRect();
    const on = r.bottom >= -150 && r.top <= height + 150 && r.right >= -150 && r.left <= width + 150;
    track.rect = on ? r : null;
    // A rewind outside the viewport still has to commit its final state.
    track.time = !on && run.kind === 'rewind' && time > 0 ? DUST : clamp(time, 0, DUST);
    if (track.time > 0 && track.time < DUST) prepareAsh(track);
  }
  function renderTrack(track) {
    const r = track.rect;
    cut(track);
    if (!r || track.time <= 0 || track.time >= DUST) return false;
    dust(track, r);
    if (run.kind !== 'snap' || run.scenes[run.sceneIndex].sounded) return false;
    // Only audible when real material in the viewport is breaking off.
    // Transparent image padding and empty parts of a line cannot cue audio.
    // Compensate only the additional output delay. Never cue a blank frame.
    const lead = run.opening?.lead || 0;
    let visible = 0,
      started = false;
    for (const p of track.dust) {
      const age = track.time - p.threshold;
      if (age < -lead || age >= p.life * 0.72) continue;
      const x = r.left + p.x,
        y = r.top + p.y;
      if (!(x >= 0 && x <= width && y >= 0 && y <= height)) continue;
      if (age >= 0) started = true;
      if (++visible >= Math.min(7, track.dust.length) && started) return true;
    }
    return false;
  }
  function settleScene(active, scene, now) {
    if (active.manualScroll) return true;
    const elapsed = now-active.phaseStart;
    const destination = Math.round(clamp(scene.to, 0, scrollLimit()));
    if (elapsed < active.travel) {
      const y = active.fromY + (destination-active.fromY)*smooth(elapsed/active.travel);
      if (Math.abs(scrollY-y) >= .75) scrollTo({top:y, behavior:'instant'});
      return false;
    }
    // Confirm the viewport landed before revealing the next set of particles.
    if (Math.abs(scrollY-destination) >= 1) {
      active.settledAt = null;
      scrollTo({top:destination, behavior:'instant'});
      return false;
    }
    active.settledAt ??= now;
    return now-active.settledAt >= SCENE_SETTLE;
  }
  function snapScene(active, now) {
    const scene = active.scenes[active.sceneIndex];
    const elapsed = now - active.phaseStart;
    if (active.phase === 'move') {
      // Spread sampling across the gesture and camera travel. measureTrack() still
      // prepares synchronously on a skipped frame or if the layout changed.
      const pending = scene.tracks.find((t) => !t.field);
      if (pending) prepareAsh(pending);
      if (!settleScene(active, scene, now) || now - active.start < ASH_START) return;
      active.phase = 'ash';
      active.phaseStart = now;
      active.ashStart ??= now;
      return;
    }
    let visible = false;
    for (const track of scene.tracks) {
      measureTrack(track, elapsed - track.offset);
      if (renderTrack(track)) visible = true;
    }
    if (visible && !scene.sounded) {
      scene.firstMotion ??= now;
      // One cue per scene. Never replay a late download over the next action.
      scene.sounded = now - scene.firstMotion > 65 || playAsh();
    }
    if (elapsed < scene.duration) return;
    // Commit the last settled frame before a later tick can move the camera.
    active.sceneIndex++;
    if (active.sceneIndex === active.scenes.length) finish();
    else enterScene(active, now);
  }
  function rewindDelay(tracks, i) {
    // The two layers of the same header reappear together. Leave the
    // stagger of every other target and the scene duration untouched.
    const paired = tracks[i].el.dataset.infNavPart && tracks[i + 1]?.el.dataset.infNavPart;
    return (paired ? i + 1 : i) * REWIND_STAGGER + (tracks[i].followFooter ? 240 : 0);
  }
  function renderRewind(scene, elapsed) {
    scene.tracks.forEach((track, i) => {
      const progress = (elapsed - rewindDelay(scene.tracks,i)) / REWIND_DURATION;
      measureTrack(track, DUST*(1-clamp(progress)));
    });
    for (const track of scene.tracks) renderTrack(track);
    return elapsed >= scene.duration;
  }
  function rewindScene(active, now) {
    const scene = active.scenes[active.sceneIndex];
    if (!active.phase) enterScene(active, now);
    if (active.phase === 'move') {
      const arrived = settleScene(active, scene, now);
      if (active.tail && renderRewind(active.tail.scene, now-active.tail.start)) active.tail = null;
      // Let only the approaching dust drift into view during a pan. The
      // solid page still forms at the stop, without an empty frame between.
      const overlap = active.fromChoice && active.sceneIndex && scene.tracks.length
        ? Math.min(480, (now-active.phaseStart)*Math.min(1, 480/(active.travel+SCENE_SETTLE))) : 0;
      if (!arrived || active.tail) {
        if (overlap) renderRewind(scene, overlap);
        return;
      }
      if (!scene.tracks.length) { finish(); return; }
      active.phase = 'restore';
      active.phaseStart = now-overlap;
    }
    const elapsed = now-active.phaseStart;
    const done = renderRewind(scene, elapsed);
    if (active.sceneIndex === active.scenes.length-1) {
      if (done) finish();
      return;
    }
    scene.handoff ??= rewindHandoff(scene.tracks);
    if (elapsed < scene.handoff) return;
    active.tail = done ? null : {scene,start:active.phaseStart};
    active.sceneIndex++;
    enterScene(active, now);
  }
  function stopTour(event) {
    if (run?.kind !== 'rewind' || event.defaultPrevented) return;
    if (event.type === 'keydown' && !['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) return;
    run.manualScroll = true;
  }
  function tick(now) {
    frame=0;
    if(!run || freeze) return;
    const e=Math.max(0,now-run.start);
    if(motion.matches) {finish();return;}
    canvasSize(); b.clearRect(0,0,width,height);f.clearRect(0,0,width,height);
    pose(e);
    if (run.kind === 'snap') {
      cueSnap(run);
      snapScene(run,now);
    } else {
      // The original rewind has a soft lead-in before the fist closes at cell 5.
      if (!run.hit && e >= 260 && e < CHARGE) playGesture(run);
      const active = run;
      if (active.fromChoice && active.phase !== 'restore') {
        // A reduced-motion snap leaves its masks cold. Sample at most one
        // target per frame until this scene needs the complete contour.
        const pending = active.scenes[active.sceneIndex].tracks.find(t => !t.field);
        if (pending) prepareAsh(pending);
      }
      if (e >= (active.fromChoice ? 145 : CHARGE)) rewindScene(active, now);
      if (run === active && active.exit?.draw(e)) {
        delete root.dataset.finale;
        active.exit.clear();
        active.exit = null;
        ui();
      }
    }
    story(now);
    if (run) frame=requestAnimationFrame(tick);
  }
  function begin(kind,tracks,scenes,exit = null) {
    hidePeaceHint();
    showGuide('');
    stopPeace(false);
    run={kind,tracks,scenes,sceneIndex:0,start:performance.now(),hit:false,voices:new Map(),exit,fromChoice:!!exit};
    run.inkBody=tracks.find(t=>t.el.matches('.about-body'))?.el;
    run.inkBody?.setAttribute('data-ash-ink','');
    ui(kind==='snap'?'正在打响指。':'时间宝石正在恢复页面。');
    if(motion.matches || !b || !f || !CSS.supports('clip-path',"path('M0 0H1V1Z')")){finish();return;}
    if (kind === 'snap') enterScene(run, run.start);
    if (exit) scrollTo({ top: scenes[0].to, behavior: 'instant' });
    claimSound();
    if (kind === 'snap') prepareOpening(run);
    prepareAtlases();unlock();prepareGesture(run);back.hidden=front.hidden=false;
    if(kind==='snap'){warmGlove();prepareZero()}
    if(kind==='snap'&&audio)clockBank.load(audio).catch(()=>{});
    if(kind==='snap'&&audio&&!clip)loadZeroClip();
    frame=requestAnimationFrame(tick);
  }
  function rewindHandoff(tracks) {
    if (motion.matches || !b || !f || !CSS.supports('clip-path', "path('M0 0H1V1Z')")) return 0;
    // The new wind contour has continuous thresholds. Partition by time
    // without rounding the actual transition, or changing equal-time order.
    const buckets = [];
    let totalArea = 0;
    tracks.forEach((track, i) => {
      prepareAsh(track);
      // Estimate the revealed area without sorting every fine contour sample.
      const nx = clamp(Math.round(track.w/6),1,76), ny = clamp(Math.round(track.h/6),1,38);
      const sx = track.w/nx, sy = track.h/ny, area = sx*sy;
      const delay = rewindDelay(tracks,i);
      for (let y=0; y<ny; y++) {
        for (let x=0; x<nx; x++) {
          const cutAt = track.projectCard ? track.rows[y][x] :
            attachment(track.field, (x+.5)*sx, (y+.5)*sy).threshold;
          const time = delay + REWIND_DURATION * (1 - cutAt / DUST);
          const bucket = buckets[Math.floor(time / 32)] ??= [];
          bucket.push({time, area});
          totalArea += area;
        }
      }
    });
    // Weight by area so a one-pixel divider cannot dominate the handoff.
    const targetArea = totalArea * REWIND_HANDOFF;
    let visibleArea = 0;
    for (const bucket of buckets) {
      if (!bucket) continue;
      bucket.sort((a, b) => a.time - b.time);
      for (const cell of bucket) {
        visibleArea += cell.area;
        if (visibleArea >= targetArea) return cell.time;
      }
    }
    return REWIND_DURATION;
  }
  // Use the same glyph masks as the wind without building a second wind field.
  // Cache one settled line per frame and release it when the choice closes.
  const choiceInk = new WeakMap();
  function readInk(el) {
    const w = el.offsetWidth, h = el.offsetHeight, text = el.textContent;
    const cached = choiceInk.get(el);
    if (cached && cached.w === w && cached.h === h && cached.text === text) return cached.points;
    const points = material({ el, w, h }).flatMap(layer => layer.points);
    choiceInk.set(el, { w, h, text, points });
    return points;
  }
  function warmChoiceInk() {
    if (motion.matches) return;
    const lines = [powerLabel, $$('.inf-end-type'), $$('.inf-end-title')];
    const next = () => {
      if (motion.matches || run || root.dataset.finale!=='ready' || root.dataset.finaleIntent) return;
      readInk(lines.pop());
      if (lines.length) requestAnimationFrame(next);
    };
    typeTimers.push(setTimeout(next, 740));
  }
  // All letters and rotating stones stay in the DOM. Only loose ink moves
  // to the canvas, from the strokes that exist when the user presses.
  function takeBackInk() {
    const curtain = $$('.inf-curtain');
    const lines = [];
    const dark = document.documentElement.classList.contains('dark');
    const gemBox = timePrompt.getBoundingClientRect();
    const gem = getComputedStyle(timePrompt, '::before');
    const focusX = gemBox.left + (parseFloat(gem.left) || 0) + (parseFloat(gem.width) || gemBox.width)/2;
    const focusY = gemBox.top + gemBox.height/2;
    const timeAlpha = timePrompt.hidden ? 0 : Number(getComputedStyle(timePrompt).opacity);
    const originalWidth = innerWidth, originalHeight = innerHeight;
    function sample(el, start, duration, seed, limit, strength) {
      const rect = el.getBoundingClientRect(), opacity = Number(getComputedStyle(el).opacity);
      if (!rect.width || !rect.height) return;
      const flecks = [], points = readInk(el);
      const color = getComputedStyle(el).color, w = el.offsetWidth;
      const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const stride = Math.max(1, points.length / limit);
      for (let i = 0; i < points.length; i += stride) {
        const q = points[Math.floor(i + random() * Math.min(stride, points.length - i))];
        const x = rect.left + q % w, y = rect.top + Math.floor(q / w);
        const u = random(), turn = (random() - .5) * 8;
        // Align detachment to the soft edge crossing this glyph.
        const crossing = (1.25 - (q % w) / w) / 1.5;
        const at = start + duration * (crossing + .12 * (u - .5) - .036);
        const flake = random() < .25;
        const life = 390 + random() * 180 + (flake ? 166 : 0);
        const radius = flake ? 2.4 : .85 + random() * .7;
        const dx = -15 - 24 * u + clamp((focusX - x) * .32, -114, 24);
        const dy = clamp((focusY - y) * .42, -46, 58) + turn * 5;
        const alpha = strength * opacity * (flake ? .98 : .61 + random() * .38);
        flecks.push({ x, y, at, life, dx, dy, radius, phase: u * TAU, turn, color, alpha });
      }
      lines.push({el,start,duration,opacity,flecks});
    }
    if (destroyWrap.classList.contains('is-shown')) sample(powerLabel,0,620,1701,145,.76);
    if (!timePrompt.hidden) sample($$('.inf-end-type'),145,735,1702,228,timeAlpha*.94);
    sample($$('.inf-end-title'),225,805,1703,480,.86);
    for (const line of lines) {
      line.el.setAttribute('data-retract','');
      line.el.style.setProperty('--ink-opacity',line.opacity);
    }
    function stone(el, opacity, scale) {
      el.style.setProperty('--gem-opacity',opacity);
      el.style.setProperty('--gem-scale',scale);
    }
    function draw(e) {
      const pulse = smooth(e/205) * (1-smooth((e-215)/555));
      const close = smooth((e-535)/540);
      stone(pickPowerBtn, 1-smooth((e-60)/530), 1-.15*smooth(e/665));
      stone(timePrompt, 1-close, 1+.075*pulse-.23*close);
      curtain.style.opacity = 1-smooth((e-310)/735);
      const sameView = originalWidth===width && Math.abs(originalHeight-height)<120;
      b.save();
      if (sameView && height!==originalHeight) b.translate(0, (height-originalHeight)/2);
      if (sameView && pulse && timeAlpha && Number.isFinite(focusX)) {
        const radius=46+29*pulse;
        const light=b.createRadialGradient(focusX,focusY,2,focusX,focusY,radius);
        light.addColorStop(0,dark?'#adffdc':'#6ce7ac');
        light.addColorStop(.28,dark?'#4ee9a68c':'#06895952');
        light.addColorStop(1,dark?'#26bb8000':'#15865900');
        b.globalAlpha=timeAlpha*pulse*(dark ? .46 : .34);
        b.fillStyle=light;
        b.fillRect(focusX-radius,focusY-radius,2*radius,2*radius);
      }
      for (const {el,start,duration,opacity,flecks} of lines) {
        const t=clamp((e-start)/duration), fade=smooth(t);
        el.style.setProperty('--edge',(100*t).toFixed(2)+'%');
        el.style.setProperty('--ink-opacity',opacity*(1-fade));
        el.style.setProperty('--ink-lift',(-4*fade).toFixed(2)+'px');
        if (!sameView) continue;
        for (const p of flecks) {
          const a=(e-p.at)/p.life;
          if (a<=0 || a>=1) continue;
          const drift=a*(.48+.52*a), arch=Math.sin(Math.PI*a);
          const x=p.x+p.dx*drift+arch*5*Math.sin(p.phase+a*4);
          const y=p.y+p.dy*drift-arch*(9+8*Math.cos(p.phase+a*2))-4*fade;
          const size=p.radius*(1-.44*a);
          b.globalAlpha=p.alpha*smooth(a/.13)*(1-smooth((a-.16)/.84));
          b.fillStyle=p.color;
          b.fillRect(x-size*.5,y-size*.5,size*(1+.36*Math.sin(p.phase+p.turn*a)),size);
        }
      }
      b.restore();
      return e>=1510;
    }
    function clear() {
      curtain.style.removeProperty('opacity');
      for (const el of [timePrompt,pickPowerBtn]) {
        el.style.removeProperty('--gem-opacity');
        el.style.removeProperty('--gem-scale');
      }
      for (const {el} of lines) {
        choiceInk.delete(el);
        el.removeAttribute('data-retract');
        for (const key of ['--edge','--ink-opacity','--ink-lift']) el.style.removeProperty(key);
      }
    }
    return {draw,clear};
  }
  function restore() {
    if(run || destroying || !stage || root.dataset.finale === 'blank')return;
    stopTypewriter();
    // In the full sequence an early click can catch the title chime's reverb.
    if (choiceChime) {
      const now = choiceChime.context.currentTime;
      choiceChime.gain.setValueAtTime(choiceChime.gain.value, now);
      choiceChime.gain.linearRampToValueAtTime(0, now + .08);
      choiceChime = null;
    }
    stopVoid();
    if (savedTitleBeforeDestroy) {
      document.title = savedTitleBeforeDestroy;
      savedTitleBeforeDestroy = '';
    }
    finaleIntent = 'time';
    delete root.dataset.finaleIntent;
    const fromChoice = root.dataset.finale === 'ready' && !motion.matches && b && f;
    const exit = fromChoice ? takeBackInk() : null;
    // Hiding the prompt first loses keyboard focus on instant restores.
    if (document.activeElement === timePrompt) glove.focus({ preventScroll: true });
    if (exit) root.dataset.finale = 'leaving';
    else delete root.dataset.finale;
    const tracks=history.flat();
    const scenes=planScenes(tracks).reverse();
    // Bring back the contact section just behind the footer if they fit in
    // the same viewport. Keep the separate stops in short landscape windows.
    const [footer, contact] = scenes;
    if (exit && footer?.section?.matches('footer') && contact?.section?.id === 'contact'
        && contact.max >= scrollLimit() - 1) {
      for (const track of contact.tracks) track.followFooter = true;
      footer.tracks.unshift(...contact.tracks);
      scenes.splice(1, 1);
    }
    for (const scene of scenes) {
      if (scene.section?.matches('footer')) scene.to = scrollLimit();
      else if (!scene.min) scene.to = 0;
      else scene.to = (scene.min+scene.max)/2;
      scene.tracks.reverse();
      scene.duration = REWIND_DURATION + rewindDelay(scene.tracks, scene.tracks.length - 1);
      // The choice starts under the curtain. Defer the per-scene area sort
      // so a motion preference or layout change cannot block the click.
      if (!exit) scene.handoff = rewindHandoff(scene.tracks);
    }
    if (scenes.at(-1).to !== 0) scenes.push({to:0,tracks:[]});
    begin('rewind',tracks,scenes,exit);
  }
  const layer=document.querySelector('#zero-layer');
  const shield=document.querySelector('#zero-shield');
  let engine,freeze=null,clip,bytes,clearGuide;
  function loadZeroClip(){
    if(!bytes)bytes=fetch('/assets/zero-minute-v1/zero-5s.mp3?v=20261213-perf').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null);
    if(audio&&!clip)clip=bytes.then(b=>b?audio.decodeAudioData(b.slice(0)):null).catch(()=>null);
    return clip;
  }
  function prepareZero(){
    if(engine||layer.hasAttribute('data-fallback'))return;
    try{engine=makeZero(layer)}catch{layer.dataset.fallback=''}
  }
  const guide=document.createElement('button');
  guide.type='button';guide.id='zero-guide';guide.hidden=true;guide.disabled=true;
  guide.setAttribute('aria-label','世界 · 暂停时间');
  guide.innerHTML='<img data-src="/assets/zero-minute-v1/world.webp?v=20261225-matte1" alt="" draggable="false"><span id="zero-tip" role="status"></span>';
  const note=guide.lastElementChild;
  dock.append(guide);
  guide.onclick=()=>{
    if(run?.kind==='snap'&&!run.usedStop&&!freeze&&!guide.disabled)stopTime();
  };
  const lines={warn:'烁灭已经开始，还能挽回吗？',ready:'点我试试！',after:'时间只能暂停，无法挽回，\n需要更高阶的力量'};
  let exitTimer,tipAnim;
  function hideTip(){
    if(note.hidden)return;
    tipAnim?.cancel();
    if(motion.matches||document.hidden){
      note.hidden=true;note.textContent='';
      return;
    }
    const anim=tipAnim=note.animate([{opacity:1,translate:'0 0'},{opacity:0,translate:'0 -5px'}],
      {duration:180,easing:'ease-out',fill:'forwards'});
    anim.onfinish=()=>{
      if(tipAnim!==anim)return;
      tipAnim=null;
      note.hidden=true;note.textContent='';
      anim.cancel();
    };
  }
  function warmGlove(){
    warmSnap();
    prepareAtlases();
    const img=guide.firstElementChild;
    if(!img.hasAttribute('src'))img.src=img.dataset.src;
    loadAudioMedia();
  }
  function showGuide(state){
    if(guide.dataset.state===state)return;
    clearTimeout(clearGuide);clearTimeout(exitTimer);tipAnim?.cancel();tipAnim=null;
    guide.dataset.state=state;
    guide.disabled=state!=='warn'&&state!=='ready';
    if(!state){
      guide.className='world-out';
      if(motion.matches||document.hidden)guide.hidden=true;
      else exitTimer=setTimeout(()=>{guide.hidden=true},460);
      return;
    }
    const entering=guide.hidden||guide.classList.contains('world-out');
    guide.hidden=false;
    if(entering)guide.className='world-in';
    note.hidden=!lines[state];
    note.textContent=lines[state]||'';
    if(lines[state]&&!motion.matches)tipAnim=note.animate([{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0'}],
      {duration:240,delay:entering?240:0,fill:'backwards'});
    if(state==='ready')clearGuide=setTimeout(hideTip,2600);
  }
  function story(now){
    if(run?.kind!=='snap'||run.usedStop||run.ashStart==null)return;
    const elapsed=now-run.ashStart;
    if(elapsed>=2500)showGuide(elapsed<5250?'warn':'ready');
  }
  function endStop(resume){
    if(!resume)showGuide('');
    const z=freeze;if(!z)return;
    freeze=null;cancelAnimationFrame(z.raf);
    // Allow the release tail to ring beyond the visual transition.
    if(!resume)for(const source of z.sources)try{source.stop()}catch{}
    layer.hidden=shield.hidden=true;
    document.documentElement.removeAttribute('data-zero');
    if(resume&&run){
      const dt=performance.now()-z.start;
      run.start+=dt;run.phaseStart+=dt;
      if(ownsSound && z.ash && z.ash.offset<z.ash.buffer.duration && audio?.state==='running')
        playBuffer(z.ash.buffer,.64,z.ash.offset);
      if(run.settledAt!=null)run.settledAt+=dt;
      showGuide('after');clearGuide=setTimeout(()=>showGuide(''),4700);
      frame=requestAnimationFrame(tick);
    }
  }
  async function stopTime(){
    claimSound();
    const z=freeze={start:performance.now(),sources:[],y:scrollY};
    cancelAnimationFrame(frame);run.usedStop=true;showGuide('hold');
    const activeAsh=run.ashVoice;
    if(activeAsh&&run.voices.has(activeAsh.source)){
      z.ash={buffer:activeAsh.source.buffer,offset:Math.max(0,activeAsh.source.context.currentTime-activeAsh.start)};
    }
    stopVoices(run);
    document.documentElement.dataset.zero='charge';shield.hidden=false;
    try{
      const [plate,buffer,clock]=await Promise.all([engine?frozenPlate(back,front).catch(()=>null):null,loadZeroClip(),audio?clockBank.load(audio).catch(()=>null):null]);
      if(freeze!==z)return;
      if(plate){engine.load(plate);engine.draw(1.35);delete layer.dataset.fallback}
      else layer.dataset.fallback='';
      layer.hidden=false;
      const sound=ownsSound && audio?.state==='running',start=performance.now();
      const charge=3.52-1.35,hold=5.86;
      if(sound){
        const base=audio.currentTime;
        if(buffer){
          const src=audio.createBufferSource();src.buffer=buffer;src.connect(audio.destination);
          src.start(base,1.35);z.sources.push(src);
        }
        if(clock)clockBank.play(audio,clock,base+charge+.92,z.sources);
      }
      function animate(){
        if(freeze!==z)return;
        const e=(performance.now()-start)/1000,elapsed=e-charge;
        if(elapsed>=hold+.45){endStop(true);return}
        const state=elapsed<0?'charge':elapsed<hold?'hold':'release';
        if(document.documentElement.dataset.zero!==state)document.documentElement.dataset.zero=state;
        if(plate&&(state!=='hold'||!z.held||scrollY!==z.lastY)){
          engine.draw(elapsed<0?1.35+e:elapsed<hold?3.55:6+elapsed-hold);
          z.lastY=scrollY;z.held=state==='hold';
        }
        z.raf=requestAnimationFrame(animate);
      }
      animate();
    }catch(err){console.error(err);if(freeze===z)endStop(true)}
  }
  function blockActivation(e){
    if(!freeze)return;
    if(e.type==='keydown'&&!['Enter',' ','Tab'].includes(e.key))return;
    e.preventDefault();e.stopImmediatePropagation();
  }
  for(const event of ['click','auxclick','dblclick','contextmenu','keydown'])addEventListener(event,blockActivation,true);

  function snap() {
    if(run || destroying)return;
    if(stage===2){
      confirmFinale();
      return;
    }
    if (stage === 0) {
      hidePeaceHint();
      document.dispatchEvent(new Event('hogrush:infinity-start'));
    }
    const pool=targets.filter(el=>!history.some(group=>group.some(t=>t.el===el)));
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
    const selected=pool.slice(0,stage===0?Math.round(targets.length*.5):pool.length);
    if (mobileNav.matches && selected.some(el => el.dataset.infNavPart === 'foreground')) {
      document.dispatchEvent(new Event('hogrush:infinity-close-nav'));
    }
    const tracks=selected.map(el=>newTrack(el,0));
    const scenes=planScenes(tracks);
    begin('snap',scenes.flatMap(scene=>scene.tracks),scenes);
  }
  // Enter can synthesize a click when focus returns to the glove after a rewind.
  for (const button of [glove, rewind, timePrompt, pickPowerBtn, voidRestoreBtn]) {
    button?.addEventListener('keydown', event => {
      if (event.key === 'Enter') event.preventDefault();
    });
  }
  glove.addEventListener('click',snap);
  timePrompt.addEventListener('click', () => {
    if (!timePrompt.hidden && !root.dataset.finaleIntent) confirmFinale();
  });
  rewind.addEventListener('click',restore);
  pickPowerBtn?.addEventListener('click', choosePower);
  errReloadBtn?.addEventListener('click', () => {
    if (errFeedbackEl) errFeedbackEl.textContent = '重新加载失败：该站点在本次时间线中已彻底化为虚无……或许可以看看页面最底下？';
  });
  errDetailBtn?.addEventListener('click', () => {
    if (errFeedbackEl) errFeedbackEl.textContent = 'HTTP 410 Gone · 目标页面遭力量宝石冲击后坍缩，常规刷新无法逆转，仅时间宝石可恢复。';
  });
  voidRestoreBtn?.addEventListener('click', restore);

  still();
  motion.addEventListener?.('change',()=>{
    if (!motion.matches) return;
    showGuide('');
    stopPeace();
    if (destroying) enterVoid();
    stopVoid();
    finish();
    revealFinale();
  });
  addEventListener('wheel',stopTour,{passive:true});
  addEventListener('touchmove',stopTour,{passive:true});
  addEventListener('keydown',stopTour);
  addEventListener('resize',dockSoon,{passive:true});addEventListener('scroll',dockSoon,{passive:true});
  glove.addEventListener('pointerenter',hoverGlove);
  for(const event of ['pointerleave','pointercancel','pointerdown'])glove.addEventListener(event,hidePeaceHint);
  addEventListener('blur',hidePeaceHint);
  addEventListener('pagehide',()=>{stopPeace(); stopDestroy(); stopVoid(); finish(); if(audio){audio.close().catch(()=>{});audio=null;bus=null;}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseSound();stopPeace(); if(destroying) enterVoid(); stopVoid(); finish();} else if(root.dataset.finale === 'destroyed'){startVoidAmbient();}});
  const intro = document.querySelector('#takeoff[open]');
  if (intro && !intro.classList.contains('ready')) {
    intro.addEventListener('flightready', warmSnap, { once: true });
    intro.addEventListener('close', warmSnap, { once: true });
  } else if (intro || document.readyState === 'complete') warmSnap();
  else addEventListener('load', warmSnap, { once: true });
  glove.addEventListener('pointerenter', warmGlove, { once: true, passive: true });
  glove.addEventListener('focus', warmGlove, { once: true });
  glove.addEventListener('pointerdown', () => {
    if (!run && !destroying && !motion.matches && stage < 2) warmGlove();
  }, {passive: true});
  dock.hidden=false; ui();
})();
