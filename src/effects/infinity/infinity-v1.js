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
  const mobileAsh = matchMedia('(max-width: 768px), (pointer: coarse)');
  const targets = [...document.querySelectorAll('[data-snap-target]')].filter(el => !el.closest('[data-snap-ignore]') && !el.querySelector('[data-snap-ignore]'));
  if (!targets.length) return;
  const FRAME_SIZE = 80, FRAME_COUNT = 48, GESTURE = 2800;
  const SNAP = 22 * GESTURE / FRAME_COUNT, DUST = 5900, CHARGE = 850;
  const SCENE_TRAVEL = 540, SCENE_SETTLE = 100;
  const FINALE_READING_PAUSE = 500;
  const REWIND_SPEED = 1.3;
  const REWIND_DURATION = 2350 / REWIND_SPEED, REWIND_STAGGER = 32 / REWIND_SPEED, REWIND_HANDOFF = .8, MASK_STEP = 36;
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
  /* Only the glove commits the choice; time stays the default. */
  function confirmFinale() {
    if (root.dataset.finale !== 'ready' || run || destroying) return;
    unlock();
    if (root.dataset.finaleIntent === 'power') destroy();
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
  function playTimeWhisper() {
    if (!audio || !bus || audio.state !== 'running') return;
    try {
      const ac = audio, now = ac.currentTime + .005;
      const out = ac.createGain();
      out.gain.value = .11;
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
    if (!audio || !bus || audio.state !== 'running') return;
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
    ui('尘归尘，土归土。直接点击手套逆转时间，或先选择力量宝石，再点击手套毁灭。');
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
    document.documentElement.toggleAttribute('data-infinity-finale', covered);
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

  function inkSnapshot(el) {
    // Sample real rendered text boxes and image pixels where readable. Cards/inline SVG
    // have a bounded geometry fallback; the layer underneath is always the real DOM.
    const rect = el.getBoundingClientRect();
    if (el.hasAttribute('data-inf-footer-line')) {
      const color = getComputedStyle(el).backgroundColor;
      return () => [color, .52];
    }
    if (el.dataset.infNavPart === 'surface') {
      const style = getComputedStyle(el);
      const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, rect.height/2, rect.width/2);
      return (x,y) => {
        const dx = Math.max(0, radius-Math.min(x,rect.width-x));
        const dy = Math.max(0, radius-Math.min(y,rect.height-y));
        if (dx*dx+dy*dy > radius*radius) return null;
        const edge = Math.min(x,y,rect.width-x,rect.height-y) < 5;
        return [style.borderBottomColor, edge ? .55 : .22];
      };
    }
    const regions = [];
    const box = (r, color, weight) => regions.push({x:r.left-rect.left,y:r.top-rect.top,w:r.width,h:r.height,color,weight});
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      if (!node.textContent.trim() || node.parentElement.closest('svg')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const ink = getComputedStyle(node.parentElement).color;
      for (const r of range.getClientRects()) if (r.width && r.height) box(r, ink, .68);
    }
    const rendered = node => {
      const style = getComputedStyle(node);
      return style.visibility === 'visible' || el.hasAttribute('data-snap-gone');
    };
    for (const svg of el.querySelectorAll('svg')) {
      if (rendered(svg)) box(svg.getBoundingClientRect(), getComputedStyle(svg).color, .28);
    }
    if (el.dataset.infNavPart === 'foreground') {
      for (const image of el.querySelectorAll('img')) box(image.getBoundingClientRect(), '#8d5d25', .75);
    }
    const underline = el.querySelector('.nav-indicator.is-visible');
    if (underline) box(underline.getBoundingClientRect(), getComputedStyle(underline).backgroundColor, .7);
    const style = getComputedStyle(el), card = el.classList.contains('card');
    let pixels;
    if (el instanceof HTMLImageElement && el.complete && el.naturalWidth) {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const ctx = c.getContext('2d', {willReadFrequently:true});
        ctx.drawImage(el, 0, 0, 64, 64);
        if (el.classList.contains('hero-logo') && document.documentElement.hasAttribute('data-hog-night')) {
          const cap = window.__hogNightCap;
          if (cap && cap.complete && cap.naturalWidth) ctx.drawImage(cap, 0, 0, 64, 64);
        }
        pixels = ctx.getImageData(0, 0, 64, 64).data;
      } catch { box(rect, style.color, .34); }
    } else if (el instanceof HTMLImageElement) box(rect, style.color, .34);
    return (x, y) => {
      if (pixels) {
        const i = 4 * (Math.min(63, Math.floor(x * 64 / rect.width)) + 64 * Math.min(63, Math.floor(y * 64 / rect.height)));
        return pixels[i+3] > 75 ? [`rgb(${pixels[i]},${pixels[i+1]},${pixels[i+2]})`,.76] : null;
      }
      const match = regions.find(r => x >= r.x && x <= r.x+r.w && y >= r.y+r.h*.13 && y <= r.y+r.h*.87);
      if (match) return [match.color, match.weight];
      if (!card) return null;
      return [style.borderTopColor, Math.min(x,y,rect.width-x,rect.height-y) < 5 ? .50 : .13];
    };
  }
  function hogFace(el) {
    return el.classList.contains('hero-logo') ? el.parentElement?.querySelector(':scope > .hog-face') : null;
  }
  function newTrack(el, offset) {
    const t = {el, offset, seed: (Math.random()*0xffffffff) >>> 0, w:0, h:0, time:0, version:-1};
    grid(t); return t;
  }
  function grid(t) {
    const el = t.el, w = el.offsetWidth, h = el.offsetHeight;
    const nightCap = el.classList.contains('hero-logo') && document.documentElement.hasAttribute('data-hog-night') &&
      !!(window.__hogNightCap && window.__hogNightCap.complete && window.__hogNightCap.naturalWidth);
    const mobile = mobileAsh.matches;
    if (t.mobile === mobile && w === t.w && h === t.h && t.theme === document.documentElement.classList.contains('dark') && t.nightCap === nightCap) return;
    t.w = w; t.h = h; t.theme = document.documentElement.classList.contains('dark'); t.nightCap = nightCap;
    const sample = inkSnapshot(el);
    let seed = t.seed;
    const random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
    const nx = Math.max(1, Math.min(76, Math.round(w/6))), ny = Math.max(1, Math.min(38, Math.round(h/6)));
    t.sx=w/nx; t.sy=h/ny; t.version=-1; t.rows=[]; t.dust=[]; t.nx=nx;
    // One connected erosion front sweeps across each block; fine noise breaks its edge.
    const direction = 1, phase = random() * TAU;
    const topEdge = !!t.el.dataset.infNavPart;
    for (let j=0;j<ny;j++) {
      const row=[]; t.rows.push(row);
      for (let i=0;i<nx;i++) {
        const u=(i+.5)/nx, v=(j+.5)/ny;
        const band=.67*(1-u)+.21*(1-v)+.045*Math.sin(v*14+phase)+.035*Math.sin(u*34+v*23);
        const threshold=210+clamp(band+random()*.075)*4100;
        row.push(threshold);
        const x=(i+.21+random()*.58)*t.sx,y=(j+.21+random()*.58)*t.sy, ink=sample(x,y);
        if (!ink || random() > Math.min(1, ink[1]*1.6)) continue;
        const count=ink[1]>=.45 ? 5 : ink[1]>=.25 ? 3 : 1;
        for(let k=0;k<count;k++) {
          const flake=k===0, life=Math.min(DUST-threshold,1370+random()*2130);
          const color=flake && ink[1]>.4 ? ink[0] : ashColors(t.theme)[Math.floor(random()*4)];
          t.dust.push({x:x+(random()-.5)*t.sx*.72,y:y+(random()-.5)*t.sy*.72,threshold,life,
            dx:(flake?42+random()*126:100+random()*180)*direction,
            dy:topEdge ? 18+random()*105 : -18-random()*135,
            turn:(random()-.5)*8,phase:random()*TAU,size:flake?3.9+random()*6.4:1.6+random()*3.15,
            alpha:flake?.98:.56+random()*.43,color,variant:Math.floor(random()*3),flake});
        }
      }
    }
    if (mobile && !motion.matches) buttonDust(t, random);
    t.mobile = mobile;
    t.field = null;
  }
  // The solid button fills more than its text bounds. Add sparse crumbs
  // after sampling the other ink, so the original seeded paths are untouched.
  function buttonDust(t, random) {
    const button = t.el.querySelector(':scope > .btn-primary');
    if (!button) return;
    const rect = t.el.getBoundingClientRect(), btn = button.getBoundingClientRect();
    const style = getComputedStyle(button);
    const radius = Math.min(parseFloat(style.borderTopLeftRadius) || 0, btn.width/2, btn.height/2);
    const color = style.backgroundColor;
    for (let j = 0; j < t.rows.length; j++) {
      const y = (j + .5) * t.sy, localY = y + rect.top - btn.top;
      if (localY < 0 || localY > btn.height) continue;
      for (let i = 0; i < t.nx; i++) {
        const x = (i + .5) * t.sx, localX = x + rect.left - btn.left;
        const dx = Math.max(0, radius - Math.min(localX, btn.width - localX));
        const dy = Math.max(0, radius - Math.min(localY, btn.height - localY));
        if (dx*dx + dy*dy > radius*radius || random() > .58) continue;
        const flake = random() < .28;
        t.dust.push({x: x + random()*2 - 1, y: y + random()*2 - 1,
          threshold: t.rows[j][i], life: 740 + random()*840,
          dx: 32 + random()*92, dy: -12 - random()*68,
          turn: (random()-.5)*8, phase: random()*TAU, size: 1.5 + random()*2.4,
          alpha: .65 + random()*.33, color, variant: Math.floor(random()*3), flake});
      }
    }
  }
  // Keep the same ash birth times at the centre of every original cell.
  // Half steps between them add fine, stationary grain without multiplying particles.
  function ashField(t) {
    const nx = t.nx * 2, ny = t.rows.length * 2;
    const field = Array.from({length: ny + 3}, () => new Float32Array(nx + 3));
    let seed = t.seed, first = DUST, last = 0;
    for (let y = 0; y <= ny; y++) {
      const above = t.rows[Math.max(0, (y - 1) >> 1)];
      const below = t.rows[Math.min(ny / 2 - 1, y >> 1)];
      for (let x = 0; x <= nx; x++) {
        const left = Math.max(0, (x - 1) >> 1), right = Math.min(nx / 2 - 1, x >> 1);
        const mean = (above[left] + above[right] + below[left] + below[right]) * .25;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const value = mean + ((x & y & 1) ? 0 : (seed / 4294967296 - .5) * 160);
        field[y + 1][x + 1] = value;
        first = Math.min(first, value);
        last = Math.max(last, value);
      }
    }
    return {field, first, last, nx, ny};
  }
  function ashContour(t, at) {
    const {field, first, last, nx, ny} = t.field;
    if (at < first) return `M0 0L${t.w} 0L${t.w} ${t.h}L0 ${t.h}Z`;
    if (at >= last) return '';
    // Marching squares. Each crossing connects to exactly one next crossing;
    // following the directed edges also preserves holes and detached flakes.
    const stride = (nx + 2) * 2, edges = new Map();
    const link = (from, to, x, y) => {
      // Omit intermediate points along the straight outside of the element.
      const straight = (from & 1) ? (y < 0 || y > ny) && Math.abs(to - from) === 2
                                  : (x < 0 || x > nx) && Math.abs(to - from) === stride;
      const point = straight ? '' : (clamp(x, 0, nx)*t.sx/2).toFixed(1) + ' ' + (clamp(y, 0, ny)*t.sy/2).toFixed(1);
      edges.set(from, {to, point});
    };
    for (let j = 0; j <= ny + 1; j++) {
      const upper = field[j], lower = field[j + 1];
      for (let i = 0; i <= nx + 1; i++) {
        const a = upper[i], b = upper[i + 1], c = lower[i + 1], d = lower[i];
        const top = j * stride + 2 * i, right = top + 3, bottom = top + stride, left = top + 1;
        if (a > at && b <= at) link(top, d <= at ? left : c <= at ? bottom : right, i - 1 + (a-at)/(a-b), j - 1);
        if (b > at && c <= at) link(right, a <= at ? top : d <= at ? left : bottom, i, j - 1 + (b-at)/(b-c));
        if (c > at && d <= at) link(bottom, b <= at ? right : a <= at ? top : left, i - (c-at)/(c-d), j);
        if (d > at && a <= at) link(left, c <= at ? bottom : b <= at ? right : top, i - 1, j - (d-at)/(d-a));
      }
    }
    let path = '';
    for (const start of edges.keys()) {
      let id = start, command = 'M';
      do {
        const edge = edges.get(id);
        edges.delete(id);
        if (edge.point) { path += command + edge.point; command = 'L'; }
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
    const face = hogFace(t.el);
    if (face) { face.removeAttribute('data-snap-clipping'); face.style.removeProperty('--inf-cut'); }
    t.version=-1;
  }
  function cut(t, time, visual) {
    t.time = clamp(time, 0, DUST);
    if (t.time === 0 || t.time === DUST || !visual) {
      clearClip(t); setGone(t, t.time === DUST); return;
    }
    grid(t);
    const step = Math.floor(t.time/MASK_STEP);
    if (step === t.version) return;
    t.version=step;
    const at = step*MASK_STEP;
    let path = '';
    if (t.mobile) {
      t.field ??= ashField(t);
      path = ashContour(t, at);
    } else for (let j=0;j<t.rows.length;j++) {
      const row=t.rows[j];
      for(let i=0;i<t.nx;) {
        if(row[i]<=at){i++;continue;}
        const start=i++;
        while(i<t.nx && row[i]>at)i++;
        path += `M${(start*t.sx).toFixed(1)} ${(j*t.sy).toFixed(1)}H${(i*t.sx).toFixed(1)}V${((j+1)*t.sy).toFixed(1)}H${(start*t.sx).toFixed(1)}Z`;
      }
    }
    if (path) {
      const clip = `path('${path}')`;
      t.el.style.setProperty('--inf-cut', clip);
      t.el.setAttribute('data-snap-clipping','');
      const face = hogFace(t.el);
      if (face) { face.style.setProperty('--inf-cut', clip); face.setAttribute('data-snap-clipping',''); }
      setGone(t, false, true);
    } else { clearClip(t); setGone(t,true); }
  }
  function canvasSize() {
    const r=back.getBoundingClientRect();
    const w=Math.round(r.width), h=Math.round(r.height), d=Math.min(devicePixelRatio || 1, 1.5);
    if (w===width && h===height && d===scale) return;
    width=w;height=h;scale=d;
    for (const c of [back,front]) {c.width=w*d;c.height=h*d;c.getContext('2d').setTransform(d,0,0,d,0,0);}
  }
  const lightAsh=['#332921','#5e4836','#7b604a','#a48060'];
  const darkAsh=['#e5cbaa','#bc9879','#a2917d','#786658'];
  const ashColors=dark=>dark?darkAsh:lightAsh;
  const sprites=new Map();
  function sprite(color,variant,flake) {
    const key=`${color}/${variant}/${flake}`;
    if(sprites.has(key))return sprites.get(key);
    const cv=document.createElement('canvas');cv.width=cv.height=32;
    const ctx=cv.getContext('2d');ctx.fillStyle=color;ctx.beginPath();
    ctx.moveTo(3,10+variant*3);ctx.lineTo(17-variant,3);ctx.lineTo(29,13-variant*2);ctx.lineTo(22+variant,23+variant);ctx.lineTo(9,27-variant*3);ctx.closePath();ctx.fill();
    if(flake){ctx.strokeStyle='#ac8c6650';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(6,12);ctx.lineTo(17,7);ctx.lineTo(24,13);ctx.stroke();}
    sprites.set(key,cv);return cv;
  }
  function dust(t,r) {
    const x=r.left, y=r.top, rewindMode=run.kind==='rewind';
    let clouds=0;
    for (const p of t.dust) {
      const age=(t.time-p.threshold)/p.life;
      if (age<0 || age>=1) continue;
      const drift=age*(.70+.30*age), gust=Math.sin(p.phase+age*7);
      const px=x+p.x+p.dx*drift+gust*24*age;
      const py=y+p.y+p.dy*drift+Math.cos(p.phase+age*5)*19*age+32*age*age;
      if (px<-28 || px>width+28 || py<-28 || py>height+28) continue;
      const size=p.size*(1-.26*age), a=p.alpha*(1-smooth((age-.36)/.64));
      if(p.flake && p.variant===0 && age>.06 && age<.91 && clouds++<120){
        b.globalAlpha=a*.31;
        const s=18+36*age;
        b.drawImage(ashHaze(t.theme),px-s,py-s*.56,s*2,s*1.12);
      }
      if(rewindMode && p.flake && age>.06 && p.variant!==2){
        b.globalAlpha=a*.48;
        b.strokeStyle=t.theme?'#a0dfb0':'#49865c';b.lineWidth=p.variant===0?1.1:.65;
        const tail=3+age*20;
        b.beginPath();b.moveTo(px,py);b.quadraticCurveTo(px+tail*.55,py-tail*.21,px+tail,py-tail*.45);b.stroke();
      }
      b.save(); b.translate(px,py); b.rotate(p.phase+p.turn*age);
      b.globalAlpha=a;
      const color=age>.18 && p.flake ? ashColors(t.theme)[p.variant] : p.color;
      b.drawImage(sprite(color,p.variant,p.flake),-size*.65,-size*.53,size*1.3,size*1.06*(.68+.32*Math.cos(age*6+p.phase)**2));
      b.restore();
    }
    b.globalAlpha=1;
  }
  function ashHaze(dark) {
    const key=dark?'haze-dark':'haze-light';
    if(!sprites.has(key)){
      const cv=document.createElement('canvas');cv.width=cv.height=64;
      const c=cv.getContext('2d'), rgb=dark?'178,154,129':'82,61,46';
      glow(c,32,32,32,rgb,.31);sprites.set(key,cv);
    }
    return sprites.get(key);
  }
  function glow(ctx,x,y,r,rgb,alpha) {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,`rgba(${rgb},${alpha})`);g.addColorStop(.35,`rgba(${rgb},${alpha*.43})`);g.addColorStop(1,`rgba(${rgb},0)`);
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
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
    const trigger = () => {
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
        for (const [u, v] of sites) {
          const dx = u - x, dy = v - y;
          if (!dx && !dy) continue;
          const cut = (u * u + v * v - x * x - y * y) / 2;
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

  let audioMedia = null, audioMediaPromise = null;
  function loadAudioMedia() {
    if (audioMedia) return Promise.resolve(audioMedia);
    if (!audioMediaPromise) {
      audioMediaPromise = fetch(AUDIO_MEDIA_URL)
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (data && data.snap && data.rewind && Array.isArray(data.ash)) {
            audioMedia = data;
            if (audio) decodeAllClips(audio, data);
          }
          return audioMedia;
        })
        .catch(() => null);
    }
    return audioMediaPromise;
  }
  function decodeAllClips(context, data) {
    if (!context || !data) return;
    decodeClip(context, 'snap', data.snap);
    decodeClip(context, 'rewind', data.rewind);
    data.ash.forEach((clip, index) => decodeClip(context, `ash-${index}`, clip));
  }
  function unlock() {
    try {
      if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audio=new AC();bus=audio.createGain();bus.connect(audio.destination);}
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      const context = audio;
      if (audioMedia) decodeAllClips(context, audioMedia);
      else loadAudioMedia().then(data => decodeAllClips(context, data));
    } catch { /* Audio is optional. */ }
  }
  const decoded = new Map();
  let lastAsh = null;
  function decodeClip(context, key, base64) {
    if (decoded.has(key) || !base64) return;
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    decoded.set(key, null);
    context.decodeAudioData(bytes.buffer).then(buffer => { decoded.set(key, buffer); }).catch(() => {});
  }
  function playAsh() {
    if (audio?.state !== 'running' || !audioMedia) return;
    const clips = audioMedia.ash.map((_, index) => decoded.get(`ash-${index}`)).filter(Boolean);
    const alternatives = clips.filter(clip => clip !== lastAsh);
    const pool = alternatives.length ? alternatives : clips;
    if (!pool.length) return;
    lastAsh = pool[Math.floor(Math.random() * pool.length)];
    playBuffer(lastAsh, .64);
  }
  function playGesture(kind, fallbackDuration) {
    if (audio?.state !== 'running') return;
    const buffer = decoded.get(kind);
    if (!buffer) { voice(kind, fallbackDuration); return; }
    playBuffer(buffer, kind === 'snap' ? .53 : .48);
  }
  function playBuffer(buffer, volume, frequency) {
    const source = audio.createBufferSource(), gain = audio.createGain();
    const filter = frequency ? audio.createBiquadFilter() : null;
    source.buffer = buffer;
    gain.gain.value = volume;
    if (filter) {
      filter.type = 'lowpass';
      filter.frequency.value = frequency;
      source.connect(filter).connect(gain);
    } else source.connect(gain);
    gain.connect(bus);
    const playing = run.voices;
    playing.add(source);
    source.onended = () => { playing.delete(source); source.disconnect(); filter?.disconnect(); gain.disconnect(); };
    source.start();
  }
  function voice(kind, sec) {
    if(audio?.state!=='running')return;
    const sr=audio.sampleRate, buffer=audio.createBuffer(1,Math.ceil(sr*sec),sr), d=buffer.getChannelData(0);
    let low=0,mid=0;
    for(let i=0;i<d.length;i++) {
      const t=i/sr, noise=Math.random()*2-1;
      low+=(noise-low)*.059;mid+=(noise-mid)*.24;
      if(kind==='snap') {
        const t2=t-.013;
        d[i]=.63*(mid-low)*Math.exp(-t*135)*(1-Math.exp(-t*2300)) + .29*Math.sin(TAU*215*t)*Math.exp(-t*76);
        if(t2>0)d[i]+=.43*Math.sin(TAU*334*t2)*Math.exp(-t2*94)+.21*Math.sin(TAU*617*t2)*Math.exp(-t2*85);
        if(t>.035)d[i]+=.09*(mid-low)*Math.exp(-(t-.035)*67);
      } else {
        d[i]=(low*.55+.12*Math.sin(TAU*(118*t+33*t*t)))*Math.sin(Math.PI*t/sec)**2;
      }
    }
    playBuffer(buffer, kind==='snap'?.56:.16, kind==='snap'?1750:900);
  }
  function stopVoices(active) {
    if(!active)return;
    for(const src of active.voices) { try {src.stop();}catch {} }
    active.voices.clear();
  }
  function finish() {
    if (!run) return;
    endStop(false);
    const active=run;
    cancelAnimationFrame(frame); frame=0;
    for(const t of active.tracks)cut(t,active.kind==='snap'?DUST:0,false);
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
      const first = scenes[0] ?? {to:scrollY,tracks:[],duration:DUST};
      if (!scenes.length) scenes.push(first);
      // The header is sticky, so it can share the first scene at its actual scroll position.
      first.tracks.unshift(...navTracks);
    }
    return scenes;
  }

  function enterScene(active, now) {
    const scene = active.scenes[active.sceneIndex];
    active.phase = 'move';
    active.phaseStart = now;
    active.fromY = scrollY;
    const distance = Math.abs(scene.to-active.fromY);
    active.travel = distance < 2 ? 0 : active.kind === 'rewind'
      ? clamp((420 + distance*.48) / REWIND_SPEED, 480 / REWIND_SPEED, 980 / REWIND_SPEED) : SCENE_TRAVEL;
    active.settledAt = null;
  }
  function renderTrack(track, time) {
    const r = track.el.getBoundingClientRect();
    const on = r.bottom >= -150 && r.top <= height+150 && r.right >= -150 && r.left <= width+150;
    if (run.kind === 'rewind' && !on) {
      cut(track,time<=0?0:DUST,false);
      return;
    }
    cut(track,time,true);
    if (on && track.time > 0 && track.time < DUST) dust(track,r);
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
    const elapsed = now-active.phaseStart;
    if (active.phase === 'move') {
      if (!settleScene(active, scene, now) || now-active.start < SNAP) return;
      active.phase = 'ash';
      active.phaseStart = now;
      if (!active.hit) {
        active.hit = true;
        active.ashStart = now;
        playGesture('snap',.24);
      }
      playAsh();
      return;
    }
    for (const track of scene.tracks) renderTrack(track, elapsed-track.offset);
    if (elapsed < scene.duration) return;
    // Commit the last settled frame before a later tick can move the camera.
    active.sceneIndex++;
    if (active.sceneIndex === active.scenes.length) finish();
    else enterScene(active, now);
  }
  function renderRewind(scene, elapsed) {
    scene.tracks.forEach((track, i) => {
      const progress = (elapsed - i*REWIND_STAGGER) / REWIND_DURATION;
      renderTrack(track, DUST*(1-clamp(progress)));
    });
    return elapsed >= scene.duration;
  }
  function rewindScene(active, now) {
    const scene = active.scenes[active.sceneIndex];
    if (!active.phase) enterScene(active, now);
    if (active.phase === 'move') {
      const arrived = settleScene(active, scene, now);
      if (active.tail && renderRewind(active.tail.scene, now-active.tail.start)) active.tail = null;
      if (!arrived || active.tail) return;
      if (!scene.tracks.length) { finish(); return; }
      active.phase = 'restore';
      active.phaseStart = now;
    }
    const elapsed = now-active.phaseStart;
    const done = renderRewind(scene, elapsed);
    if (active.sceneIndex === active.scenes.length-1) {
      if (done) finish();
      return;
    }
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
    if (run.kind === 'snap') snapScene(run,now);
    else {
      if(e>=260 && !run.hit) {run.hit=true;playGesture('rewind',3.5);}
      if (e >= CHARGE) {
        if (root.dataset.finale === 'leaving') delete root.dataset.finale;
        rewindScene(run,now);
      }
    }
    story(now);
    if (run) frame=requestAnimationFrame(tick);
  }
  function begin(kind,tracks,scenes) {
    hidePeaceHint();
    showGuide('');
    stopPeace(false);
    run={kind,tracks,scenes,sceneIndex:0,start:performance.now(),hit:false,voices:new Set()};
    ui(kind==='snap'?'正在打响指。':'时间宝石正在恢复页面。');
    if(motion.matches || !b || !f || !CSS.supports('clip-path',"path('M0 0H1V1Z')")){finish();return;}
    if (kind === 'snap') enterScene(run, run.start);
    prepareAtlases();unlock();back.hidden=front.hidden=false;
    if(kind==='snap'){warmGlove();prepareZero()}
    if(kind==='snap'&&audio)clockBank.load(audio).catch(()=>{});
    if(kind==='snap'&&audio&&!clip)loadZeroClip();
    frame=requestAnimationFrame(tick);
  }
  function rewindHandoff(tracks) {
    const cells = [];
    let totalArea = 0;
    tracks.forEach((track, i) => {
      grid(track);
      const area = track.sx * track.sy;
      const delay = i * REWIND_STAGGER;
      for (const row of track.rows) {
        for (const threshold of row) {
          const cutAt = Math.floor(threshold / MASK_STEP) * MASK_STEP;
          cells.push({time: delay + REWIND_DURATION * (1 - cutAt / DUST), area});
          totalArea += area;
        }
      }
    });
    // Weight each mask cell by area so a one-pixel divider cannot dominate the handoff.
    cells.sort((a, b) => a.time - b.time);
    const targetArea = totalArea * REWIND_HANDOFF;
    let visibleArea = 0;
    for (const cell of cells) {
      visibleArea += cell.area;
      if (visibleArea >= targetArea) return cell.time;
    }
    return REWIND_DURATION;
  }
  function restore() {
    if(run || destroying || !stage || root.dataset.finale === 'blank')return;
    stopTypewriter();
    stopVoid();
    if (savedTitleBeforeDestroy) {
      document.title = savedTitleBeforeDestroy;
      savedTitleBeforeDestroy = '';
    }
    finaleIntent = 'time';
    delete root.dataset.finaleIntent;
    if (root.dataset.finale === 'ready' && !motion.matches) root.dataset.finale = 'leaving';
    else delete root.dataset.finale;
    const tracks=history.flat();
    const scenes=planScenes(tracks).reverse();
    for (const scene of scenes) {
      if (scene.section?.matches('footer')) scene.to = scrollLimit();
      else if (!scene.min) scene.to = 0;
      else scene.to = (scene.min+scene.max)/2;
      scene.tracks.reverse();
      const stagger = (scene.tracks.length-1)*REWIND_STAGGER;
      scene.duration = REWIND_DURATION+stagger;
      scene.handoff = rewindHandoff(scene.tracks);
    }
    if (scenes.at(-1).to !== 0) scenes.push({to:0,tracks:[]});
    begin('rewind',tracks,scenes);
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
    if(bus)bus.gain.value=1;
    if(resume&&run){
      const dt=performance.now()-z.start;
      run.start+=dt;run.phaseStart+=dt;
      if(run.settledAt!=null)run.settledAt+=dt;
      showGuide('after');clearGuide=setTimeout(()=>showGuide(''),4700);
      frame=requestAnimationFrame(tick);
    }
  }
  async function stopTime(){
    const z=freeze={start:performance.now(),sources:[],y:scrollY};
    cancelAnimationFrame(frame);run.usedStop=true;showGuide('hold');
    if(bus)bus.gain.value=0;
    document.documentElement.dataset.zero='charge';shield.hidden=false;
    try{
      const [plate,buffer,clock]=await Promise.all([engine?frozenPlate(back,front).catch(()=>null):null,loadZeroClip(),audio?clockBank.load(audio).catch(()=>null):null]);
      if(freeze!==z)return;
      if(plate){engine.load(plate);engine.draw(1.35);delete layer.dataset.fallback}
      else layer.dataset.fallback='';
      layer.hidden=false;
      const sound=audio?.state==='running',start=performance.now();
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
  for (const button of [glove, rewind, pickPowerBtn, voidRestoreBtn]) {
    button?.addEventListener('keydown', event => {
      if (event.key === 'Enter') event.preventDefault();
    });
  }
  glove.addEventListener('click',snap);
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
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPeace(); if(destroying) enterVoid(); stopVoid(); finish();} else if(root.dataset.finale === 'destroyed'){startVoidAmbient();}});
  glove.addEventListener('pointerenter', warmGlove, { once: true, passive: true });
  glove.addEventListener('focus', warmGlove, { once: true });
  dock.hidden=false; ui();
  glove.addEventListener('pointerdown', warmGlove, { once:true, passive:true });
})();
