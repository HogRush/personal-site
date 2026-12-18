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
  const powerLabel = $$('[data-infinity-power-label]'), pickTimeBtn = $$('[data-infinity-pick-time]');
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
  const SNAP = 22 * GESTURE / FRAME_COUNT, DUST = 5900, CHARGE = 850;
  const SCENE_TRAVEL = 540, SCENE_SETTLE = 100;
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
  const protectedLinks = [...document.querySelectorAll('main .hero-actions, main .contact-actions, .home-footer .footer-social, main .card-link:not([aria-disabled])')];
  const contactText = document.querySelector('main .contact-line');
  const mobileObstacles = contactText ? [...protectedLinks, contactText] : protectedLinks;

  function keepClear() {
    dockFrame = 0;
    if (root.hasAttribute('data-finale')) return;
    const r = dock.getBoundingClientRect();
    const avoidText = mobileNav.matches && !contactText?.hasAttribute('data-snap-gone');
    const obstacles = avoidText ? mobileObstacles : protectedLinks;
    const hit = [];
    for (const el of obstacles) {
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
  function dockSoon() { if (!dockFrame) dockFrame = requestAnimationFrame(keepClear); }
  contactText?.addEventListener('transitionend', (e) => {
    if (e.propertyName === 'transform' && mobileNav.matches) dockSoon();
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

  function setFinaleIntent(next) {
    finaleIntent = next === 'power' ? 'power' : 'time';
    if (finaleIntent === 'power') root.dataset.finaleIntent = 'power';
    else delete root.dataset.finaleIntent;
    if (pickPowerBtn) pickPowerBtn.setAttribute('aria-pressed', String(finaleIntent === 'power'));
    if (pickTimeBtn) pickTimeBtn.setAttribute('aria-disabled', String(finaleIntent === 'power'));
    if (powerLabel) powerLabel.textContent = finaleIntent === 'power' ? '力量宝石已唤醒，点击手套吧' : '算了，还是毁灭吧';
    ui(finaleIntent === 'power' ? '紫色力量宝石已唤醒，点击手套吧。' : '已切换回时间宝石，点击手套恢复首页。');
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
  function playInkTick(chIndex) {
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
      bp.frequency.value = 1150 + ((chIndex * 173) % 360);
      bp.Q.value = 2.6;
      const g = ac.createGain();
      g.gain.value = .07 + ((chIndex * 29) % 10) * .0025;
      src.connect(bp).connect(g).connect(bus);
      src.start(now);

      const tap = ac.createOscillator(), tg = ac.createGain();
      tap.type = 'sine';
      tap.frequency.setValueAtTime(310 + ((chIndex * 53) % 45), now);
      tap.frequency.exponentialRampToValueAtTime(145, now + .018);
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
    if (!instruction || !instructionLive || !instructionGhost) return;
    stopTypewriter();
    if (destroyWrap) destroyWrap.classList.remove('is-shown');
    if (motion.matches) {
      instruction.classList.remove('is-typing');
      instructionLive.textContent = '';
      playTimeWhisper();
      if (destroyWrap) destroyWrap.classList.add('is-shown');
      return;
    }
    // ghost 保留最终宽度，live 从左侧逐字打字，标题与整块布局都不会跳。
    instruction.classList.add('is-typing');
    instructionLive.textContent = '';
    const chars = [...instructionGhost.textContent];
    let i = 0;
    const step = () => {
      if (i >= chars.length) {
        if (destroyWrap) typeTimers.push(setTimeout(() => destroyWrap.classList.add('is-shown'), 260));
        return;
      }
      if (i === 0) playTimeWhisper();
      const ch = chars[i++];
      const span = document.createElement('span');
      span.className = 'tw-ch';
      span.textContent = ch;
      instructionLive.appendChild(span);
      if (!'，。、！？ '.includes(ch)) playInkTick(i);
      typeTimers.push(setTimeout(step, 56 + ('，。、！？'.includes(ch) ? 120 : 0)));
    };
    typeTimers.push(setTimeout(step, 1500));
  }
  function revealFinale() {
    clearTimeout(finaleTimer);
    finaleTimer = 0;
    if (root.dataset.finale !== 'blank' || stage !== 2 || run) return;
    finaleIntent = 'time';
    delete root.dataset.finaleIntent;
    if (pickPowerBtn) pickPowerBtn.setAttribute('aria-pressed', 'false');
    if (pickTimeBtn) pickTimeBtn.setAttribute('aria-disabled', 'false');
    if (powerLabel) powerLabel.textContent = '算了，还是毁灭吧';
    typeInstruction();
    root.dataset.finale = 'ready';
    ui('尘归尘，土归土。点击手套恢复首页，或选择毁灭吧唤醒紫色力量宝石。');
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
    const endVisible = !run && !destroying && finale === 'ready';
    const voidVisible = !run && !destroying && finale === 'destroyed';
    if (endVisible) glove.setAttribute('aria-describedby', 'inf-end-instruction');
    else if (glove.getAttribute('aria-describedby') === 'inf-end-instruction') glove.removeAttribute('aria-describedby');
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
        ctx.drawImage(el, 0, 0, 64, 64); pixels = ctx.getImageData(0, 0, 64, 64).data;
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
  function newTrack(el, offset) {
    const t = {el, offset, seed: (Math.random()*0xffffffff) >>> 0, w:0, h:0, time:0, version:-1};
    grid(t); return t;
  }
  function grid(t) {
    const el = t.el, w = el.offsetWidth, h = el.offsetHeight;
    if (w === t.w && h === t.h && t.theme === document.documentElement.classList.contains('dark')) return;
    t.w = w; t.h = h; t.theme = document.documentElement.classList.contains('dark');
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
  }
  function setGone(t, gone, partial = false) {
    t.el.toggleAttribute('data-snap-gone', gone);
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
    t.el.style.removeProperty('--inf-cut'); t.version=-1;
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
    for (let j=0;j<t.rows.length;j++) {
      const row=t.rows[j];
      for(let i=0;i<t.nx;) {
        if(row[i]<=at){i++;continue;}
        const start=i++;
        while(i<t.nx && row[i]>at)i++;
        path += `M${(start*t.sx).toFixed(1)} ${(j*t.sy).toFixed(1)}H${(i*t.sx).toFixed(1)}V${((j+1)*t.sy).toFixed(1)}H${(start*t.sx).toFixed(1)}Z`;
      }
    }
    if (path) {
      t.el.style.setProperty('--inf-cut', `path('${path}')`);
      t.el.setAttribute('data-snap-clipping',''); setGone(t, false, true);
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
        /* 1. 小指与无名指：直接裁切常态真实像素向掌内卷曲 */
        ctx.save();
        ctx.translate(27.5, 33.5);
        ctx.rotate(10 * curlPinky * Math.PI / 180);
        const pH = lerp(15.5, 5.8, curlPinky);
        ctx.drawImage(idleBitmap, 24, 18, 7, 16, -3.5, -pH, 7, pH + 1.2);
        if (curlPinky > .22) { ctx.fillStyle = '#f6d86c'; ctx.globalAlpha = curlPinky * .28; ctx.fillRect(-2.3, -pH + .5, 4.6, 1.0); }
        ctx.restore();

        ctx.save();
        ctx.translate(35.0, 32.5);
        ctx.rotate(6 * curlRing * Math.PI / 180);
        const rH = lerp(20.5, 6.4, curlRing);
        ctx.drawImage(idleBitmap, 31, 12, 8, 21, -4.0, -rH, 8, rH + 1.2);
        if (curlRing > .22) { ctx.fillStyle = '#f6d86c'; ctx.globalAlpha = curlRing * .28; ctx.fillRect(-2.8, -rH + .5, 5.6, 1.0); }
        ctx.restore();

        /* 2. 中指与食指：直接裁切常态真实像素张开成 V 字比耶 */
        ctx.save();
        ctx.translate(43.0, 31.5);
        ctx.rotate(-15.0 * spread * Math.PI / 180);
        const mH = lerp(23.5, 24.8, clamp(spread, 0, 1));
        ctx.drawImage(idleBitmap, 39, 8, 8, 24, -4.0, -mH, 8, mH + 2.0);
        ctx.restore();

        ctx.save();
        ctx.translate(51.5, 30.5);
        ctx.rotate(16.5 * spread * Math.PI / 180);
        const iH = lerp(20.5, 22.0, clamp(spread, 0, 1));
        ctx.drawImage(idleBitmap, 47, 10, 9, 21, -4.5, -iH, 9, iH + 2.0);
        ctx.restore();

        /* 3. 真实常态手背 + 心灵宝石 + 四指节宝石 + 细腰护腕 + 绿宝石底盘（100% 像素同源） */
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(22.0, 33.2);
        ctx.lineTo(31.2, 32.4);
        ctx.lineTo(39.2, 31.4);
        ctx.lineTo(47.2, 30.4);
        ctx.lineTo(56.5, 29.4);
        ctx.lineTo(56.5, 42.0);
        ctx.lineTo(58.2, 48.0);
        ctx.lineTo(59.4, 54.0);
        ctx.lineTo(60.0, 79.0);
        ctx.lineTo(22.0, 79.0);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
        ctx.restore();

        /* 4. 真实常态大拇指向内微扣 */
        ctx.save();
        ctx.translate(lerp(56.4, 54.6, curlThumb), lerp(46.5, 45.8, curlThumb));
        ctx.rotate(-0.56 * curlThumb);
        ctx.scale(lerp(1, 0.86, curlThumb), lerp(1, 0.72, curlThumb));
        ctx.translate(-56.4, -46.5);
        ctx.beginPath();
        ctx.moveTo(55.8, 30.0);
        ctx.lineTo(70.0, 30.0);
        ctx.lineTo(70.0, 48.4);
        ctx.lineTo(57.2, 48.0);
        ctx.lineTo(55.6, 42.5);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
        ctx.restore();
      }
    } else {
      drawCurled(28.0, 34.5, 5.0, 15.5, curlPinky, 10, .25, .60, .86);
      drawCurled(35.0, 33.5, 6.2, 20.5, curlRing, 6, .24, .58, .86);
      drawExtended(42.5, 32.5, 5.8, lerp(23.5, 24.8, clamp(spread, 0, 1)), -15.0 * spread * Math.PI / 180, .25, .59, .84);
      drawExtended(51.0, 31.5, 6.4, lerp(20.5, 22.2, clamp(spread, 0, 1)), 16.5 * spread * Math.PI / 180, .28, .62, .83);
      drawCuffArmor(ctx, 30.0, 54.0, 57.6, 26.0, 56.5, 75.5);
      drawPalmArmor(ctx, clamp(peace, 0, 1) * 2.5);
      drawGauntletThumb(ctx, curlThumb);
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

        /* 2. 真实常态手背 + 心灵宝石 + 四指节宝石 + 细腰护腕 + 绿宝石底盘（100% 像素复用常态图） */
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(22.0, 33.2);
        ctx.lineTo(31.2, 32.4);
        ctx.lineTo(39.2, 31.4);
        ctx.lineTo(47.2, 30.4);
        ctx.lineTo(56.5, 29.4);
        ctx.lineTo(56.5, 42.0);
        ctx.lineTo(58.2, 48.0);
        ctx.lineTo(59.4, 54.0);
        ctx.lineTo(60.0, 79.0);
        ctx.lineTo(22.0, 79.0);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
        ctx.restore();

        /* 3. 真实常态大拇指（含两道 "\" 斜暗金甲片）向掌侧收拢握拳，避开底部绿宝石避免重影 */
        ctx.save();
        ctx.translate(lerp(56.4, 54.6, clench), lerp(46.5, 45.8, clench));
        ctx.rotate(-0.56 * clench);
        ctx.scale(lerp(1, 0.86, clench), lerp(1, 0.72, clench));
        ctx.translate(-56.4, -46.5);
        ctx.beginPath();
        ctx.moveTo(55.8, 30.0);
        ctx.lineTo(70.0, 30.0);
        ctx.lineTo(70.0, 48.4);
        ctx.lineTo(57.2, 48.0);
        ctx.lineTo(55.6, 42.5);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
        ctx.restore();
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

  /* 紫色力量宝石重拳 48 帧动画（用于终幕「毁灭吧」摧毁网站） */
  function renderPowerFrame(ctx, frameIdx) {
    const f = clamp(frameIdx, 0, FRAME_COUNT - 1);
    const lerp = (a, b, t) => a + (b - a) * t;
    const rangeT = (v, a, b) => clamp((v - a) / (b - a));
    const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
    const easeInOutCubic = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const clench = clamp(f < 36 ? easeOutCubic(rangeT(f, 0, 7)) : 1 - easeInOutCubic(rangeT(f, 36, 46)), 0, 1);
    const surge = clamp(f < 26 ? easeOutCubic(rangeT(f, 3, 13)) : 1 - smooth(rangeT(f, 26, 44)), 0, 1);
    const recoil = f >= 9 && f <= 20 ? Math.sin(rangeT(f, 9, 20) * Math.PI) : 0;
    const jitterX = surge > .25 ? Math.sin(f * 3.7) * 1.1 * surge : 0;
    const jitterY = surge > .25 ? Math.cos(f * 4.3) * 1.1 * surge : 0;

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
    ctx.translate(42 + jitterX - recoil * 1.2, 66 + jitterY - recoil * 2.8);
    ctx.rotate((-3.5 * clench + recoil * 6) * Math.PI / 180);
    ctx.translate(-42, -66);

    /* 背景紫色力量气场 */
    if (surge > .04) {
      const aura = ctx.createRadialGradient(50, 34, 2, 46, 42, 34 * surge);
      aura.addColorStop(0, 'rgba(240, 171, 252, .75)');
      aura.addColorStop(.45, 'rgba(168, 85, 247, .35)');
      aura.addColorStop(1, 'rgba(126, 34, 206, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(46, 42, 34 * surge, 0, TAU); ctx.fill();
    }

    /* 握紧的力量重拳（优先直接复用常态真实贴图，全程与常态像素级同源零跳变） */
    if (idleReady) {
      if (clench <= .005) {
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
      } else {
        const fingerSlices = [
          [24, 18, 7, 16, 33.5, 15.5, 5.8],
          [31, 12, 8, 21, 32.5, 20.5, 6.4],
          [39,  8, 8, 24, 31.5, 23.5, 6.6],
          [47, 10, 9, 21, 30.5, 20.5, 6.4],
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
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(22.0, 33.2);
        ctx.lineTo(31.2, 32.4);
        ctx.lineTo(39.2, 31.4);
        ctx.lineTo(47.2, 30.4);
        ctx.lineTo(56.5, 29.4);
        ctx.lineTo(56.5, 42.0);
        ctx.lineTo(58.2, 48.0);
        ctx.lineTo(59.4, 54.0);
        ctx.lineTo(60.0, 79.0);
        ctx.lineTo(22.0, 79.0);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
        ctx.restore();

        ctx.save();
        ctx.translate(lerp(56.4, 54.6, clench), lerp(46.5, 45.8, clench));
        ctx.rotate(-0.56 * clench);
        ctx.scale(lerp(1, 0.86, clench), lerp(1, 0.72, clench));
        ctx.translate(-56.4, -46.5);
        ctx.beginPath();
        ctx.moveTo(55.8, 30.0);
        ctx.lineTo(70.0, 30.0);
        ctx.lineTo(70.0, 48.4);
        ctx.lineTo(57.2, 48.0);
        ctx.lineTo(55.6, 42.5);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(idleBitmap, 0, 0, FRAME_SIZE, FRAME_SIZE);
        ctx.restore();
      }
      if (surge > .05) {
        drawGem(51.4, 32.0, 2.55, 2.65, PEACE_STONES.power, surge);
      }
    } else {
      for (const [fx, fy, fw, fl] of [[28.0, 34.5, 5.0, 15.5], [35.0, 33.5, 6.2, 20.5], [42.5, 32.5, 5.8, 23.5], [51.0, 31.5, 6.4, 20.5]]) {
        const len = lerp(fl, 5.2, clench), x = fx - fw / 2, y = fy - len;
        ctx.fillStyle = metalFingerFill(ctx, x, fw); roundPath(x, y, fw, len + 2.4, fw * .48); ctx.fill();
        ctx.save(); roundPath(x, y, fw, len + 2.4, fw * .48); ctx.clip();
        ctx.fillStyle = '#7e4e00';
        if (clench < .65) ctx.fillRect(x - .5, y + len * .25, fw + 1, 1.35);
        ctx.fillRect(x - .5, y + len * lerp(.59, .36, clench), fw + 1, len * .55);
        ctx.fillStyle = '#f6d86c'; ctx.globalAlpha = .72 * clench; ctx.fillRect(x + .7, y + .4, fw - 1.4, 1.2);
        ctx.restore();
      }
      drawCuffArmor(ctx, 30.0, 54.0, 57.6, 26.0, 56.5, 75.5);
      drawPalmArmor(ctx, recoil * 3.0);
      drawGauntletThumb(ctx, clench);
      drawGem(40.5, 45.5, 4.65, 4.65, PEACE_STONES.mind, surge * .35);
      drawGem(27.6, 35.0, 2.1, 2.3, PEACE_STONES.soul, surge * .2);
      drawGem(34.6, 34.0, 2.15, 2.25, PEACE_STONES.reality, surge * .3);
      drawGem(43.0, 33.0, 2.35, 2.45, PEACE_STONES.space, surge * .45);
      drawGem(51.4, 32.0, 2.65, 2.75, PEACE_STONES.power, surge);
      drawGem(lerp(55.0, 53.4, clench), lerp(50.5, 49.0, clench), 2.65, 2.95, PEACE_STONES.time, surge * .2);
    }

    /* 力量宝石爆裂紫芒 + 缠绕护腕与拳面的紫色电弧 */
    if (surge > .04) {
      ctx.save();
      ctx.translate(51.4, 32.0);
      const drawRay = (deg, len, th) => {
        ctx.save(); ctx.rotate(deg * Math.PI / 180);
        const g = ctx.createLinearGradient(-len, 0, len, 0);
        g.addColorStop(0, '#c026d300'); g.addColorStop(.25, '#d946efee'); g.addColorStop(.5, '#ffffff');
        g.addColorStop(.75, '#d946efee'); g.addColorStop(1, '#c026d300');
        ctx.globalAlpha = surge; ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -th, len, 0); ctx.quadraticCurveTo(0, th, -len, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      };
      drawRay(-25, 25 * surge, 2.1);
      drawRay(65, 18 * surge, 1.7);
      drawRay(20, 14 * surge, 1.2);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 2.6 * surge, 0, TAU); ctx.fill();
      ctx.restore();

      /* 缠绕拳头的紫色闪电折线 */
      const arcs = [
        [[51, 32], [44, 38], [38, 46], [30, 58]],
        [[51, 32], [58, 40], [54, 52], [56, 65]],
        [[51, 32], [42, 26], [31, 32], [23, 41]],
      ];
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let aIdx = 0; aIdx < arcs.length; aIdx++) {
        const pts = arcs[aIdx];
        const j = (k) => Math.sin(f * 2.9 + aIdx * 4.1 + k * 2.3) * 3.2 * surge;
        ctx.beginPath();
        pts.forEach(([px, py], k) => {
          const x = k === 0 ? px : px + j(k);
          const y = k === 0 ? py : py + j(k + 5);
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = '#c026d3'; ctx.lineWidth = 2.6; ctx.globalAlpha = surge * .55; ctx.stroke();
        ctx.strokeStyle = '#fae8ff'; ctx.lineWidth = 1.0; ctx.globalAlpha = surge * .95; ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /* 电影级力量宝石合成音效（立体声粉噪倒吸内爆 → 0.08s 真空窒息 → 胸腔炮击重锤 + 翻涌黑火雷鸣 + 暗沉铜管 BRAAAM + 奇点回吸，彻底去除噼里啪啦） */
  const sstep = (a, bv, x) => { const t = clamp((x - a) / (bv - a)); return t * t * (3 - 2 * t); };
  function powerRng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; }; }
  let powerReverb = null, powerSatCurve = null, powerMasterGain = null;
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

        const revSend = ac.createGain(); revSend.gain.value = .55;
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
  function stopPowerAudio() {
    if (powerMasterGain && audio) {
      try {
        const t = audio.currentTime;
        powerMasterGain.gain.cancelScheduledValues(t);
        powerMasterGain.gain.setTargetAtTime(0, t, .04);
      } catch { /* Audio is optional. */ }
    }
    powerMasterGain = null;
  }
  function playPowerAudio() {
    stopPowerAudio();
    if (!audio || !bus) return;
    const trigger = () => {
      try {
        const ac = audio, sr = ac.sampleRate, now = ac.currentTime + .01;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -13; comp.knee.value = 16; comp.ratio.value = 5.5;
        comp.attack.value = .005; comp.release.value = .28;
        const master = ac.createGain();
        master.gain.value = .92;
        comp.connect(master).connect(bus);
        powerMasterGain = master;

        const revSend = ac.createGain(); revSend.gain.value = .62;
        const conv = ac.createConvolver(); conv.buffer = getPowerReverb(ac);
        const revLP = ac.createBiquadFilter(); revLP.type = 'lowpass'; revLP.frequency.value = 1100;
        revSend.connect(conv).connect(revLP).connect(comp);

        /* 1. 0..1.04s 黑洞重力倒吸蓄能（纯滑顺低频暗流 + 粉噪倒吸，零噼里啪啦） */
        const sucDur = 1.05, sucLen = Math.floor(sr * sucDur);
        const sucBuf = ac.createBuffer(2, sucLen, sr);
        for (let ch = 0; ch < 2; ch++) {
          const d = sucBuf.getChannelData(ch);
          let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
          for (let i = 0; i < sucLen; i++) {
            const u = i / sucLen, w = Math.random() * 2 - 1;
            b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759;
            b2 = .96900 * b2 + w * .1538520; b3 = .86650 * b3 + w * .3104856;
            b4 = .55000 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .0168980;
            const pink = (b0 + b1 + b2 + b3 + b4 + b5 + w * .5362) * .11;
            const env = Math.pow(u, 2.3) * (u > .96 ? (1 - u) / .04 : 1);
            d[i] = pink * env;
          }
        }
        const sucSrc = ac.createBufferSource(); sucSrc.buffer = sucBuf;
        const sucLP = ac.createBiquadFilter(); sucLP.type = 'lowpass'; sucLP.Q.value = 1.1;
        sucLP.frequency.setValueAtTime(110, now);
        sucLP.frequency.exponentialRampToValueAtTime(640, now + 1.0);
        const sucG = ac.createGain(); sucG.gain.value = 1.05;
        sucSrc.connect(sucLP).connect(sucG);
        sucG.connect(comp);
        const sucRev = ac.createGain(); sucRev.gain.value = .32;
        sucG.connect(sucRev).connect(revSend);
        sucSrc.start(now);

        const humOsc = ac.createOscillator(); humOsc.type = 'sine';
        humOsc.frequency.setValueAtTime(42, now);
        humOsc.frequency.exponentialRampToValueAtTime(66, now + 1.02);
        const humG = ac.createGain();
        humG.gain.setValueAtTime(.001, now);
        humG.gain.exponentialRampToValueAtTime(.28, now + .96);
        humG.gain.exponentialRampToValueAtTime(.001, now + 1.05);
        humOsc.connect(humG).connect(comp);
        humOsc.start(now); humOsc.stop(now + 1.08);

        /* 2. 1.04..1.12s 0.08s 真空窒息空拍 → 1.12s 黑火爆发 */
        const boomT = now + 1.12;

        /* 3A. 胸腔炮击重锤 + 3.8 秒次声波宇宙地震 */
        const subOsc = ac.createOscillator(); subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(112, boomT);
        subOsc.frequency.exponentialRampToValueAtTime(40, boomT + .06);
        subOsc.frequency.exponentialRampToValueAtTime(25, boomT + 3.6);
        const subSat = ac.createWaveShaper(); subSat.curve = getPowerSatCurve(); subSat.oversample = '2x';
        const subLP = ac.createBiquadFilter(); subLP.type = 'lowpass'; subLP.frequency.value = 210;
        const subG = ac.createGain();
        subG.gain.setValueAtTime(.001, boomT - .005);
        subG.gain.linearRampToValueAtTime(.92, boomT + .012);
        subG.gain.exponentialRampToValueAtTime(.48, boomT + .55);
        subG.gain.exponentialRampToValueAtTime(.22, boomT + 2.6);
        subG.gain.exponentialRampToValueAtTime(.001, boomT + 4.1);
        subOsc.connect(subSat).connect(subLP).connect(subG).connect(comp);
        subOsc.start(boomT - .005); subOsc.stop(boomT + 4.2);

        /* 3B. 厚重翻涌黑火等离子浪潮（柔化立体声粉噪，无爆裂杂音） */
        const roarDur = 4.4, roarLen = Math.floor(sr * roarDur);
        const roarBuf = ac.createBuffer(2, roarLen, sr);
        for (let ch = 0; ch < 2; ch++) {
          const d = roarBuf.getChannelData(ch);
          let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0;
          const ph = ch * 1.9;
          for (let i = 0; i < roarLen; i++) {
            const t = i / sr, w = Math.random() * 2 - 1;
            b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759;
            b2 = .96900 * b2 + w * .1538520; b3 = .86650 * b3 + w * .3104856;
            b4 = .55000 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .0168980;
            const pink = (b0 + b1 + b2 + b3 + b4 + b5 + w * .5362) * .125;
            const attack = 1 - Math.exp(-t * 28);
            const tail = 1 - sstep(2.8, 4.35, t);
            const billow = .72 + .28 * Math.sin(TAU * (2.2 - t * .32) * t + ph);
            d[i] = pink * attack * tail * billow * 1.35;
          }
        }
        const roarSrc = ac.createBufferSource(); roarSrc.buffer = roarBuf;
        const roarLP = ac.createBiquadFilter(); roarLP.type = 'lowpass'; roarLP.Q.value = .85;
        roarLP.frequency.setValueAtTime(1750, boomT);
        roarLP.frequency.exponentialRampToValueAtTime(520, boomT + .45);
        roarLP.frequency.exponentialRampToValueAtTime(160, boomT + 4.1);
        const roarG = ac.createGain(); roarG.gain.value = .84;
        roarSrc.connect(roarLP).connect(roarG);
        roarG.connect(comp);
        roarG.connect(revSend);
        roarSrc.start(boomT);

        /* 3C. 电影级暗沉宇宙铜管 "BRAAAM" 压迫和声 */
        const braamBus = ac.createGain();
        braamBus.gain.setValueAtTime(.001, boomT);
        braamBus.gain.linearRampToValueAtTime(.52, boomT + .14);
        braamBus.gain.exponentialRampToValueAtTime(.34, boomT + 1.8);
        braamBus.gain.exponentialRampToValueAtTime(.001, boomT + 4.1);
        const braamSat = ac.createWaveShaper(); braamSat.curve = getPowerSatCurve();
        const braamLP = ac.createBiquadFilter(); braamLP.type = 'lowpass'; braamLP.Q.value = 1.25;
        braamLP.frequency.setValueAtTime(460, boomT);
        braamLP.frequency.exponentialRampToValueAtTime(220, boomT + 1.4);
        braamLP.frequency.exponentialRampToValueAtTime(92, boomT + 3.9);
        braamSat.connect(braamLP).connect(braamBus);
        braamBus.connect(comp);
        braamBus.connect(revSend);
        for (const [freq, type, gainVal] of [[36.71, 'sawtooth', .36], [36.96, 'sawtooth', .36], [55.0, 'triangle', .30], [73.42, 'sawtooth', .22]]) {
          const osc = ac.createOscillator(), og = ac.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq * 1.025, boomT);
          osc.frequency.exponentialRampToValueAtTime(freq, boomT + .22);
          og.gain.value = gainVal;
          osc.connect(og).connect(braamSat);
          osc.start(boomT); osc.stop(boomT + 4.2);
        }

        /* 4. 5.25..7.05s 终末奇点坍缩回吸 */
        const colT = now + 5.25, colDur = 1.75, colLen = Math.floor(sr * colDur);
        const colBuf = ac.createBuffer(2, colLen, sr);
        for (let ch = 0; ch < 2; ch++) {
          const d = colBuf.getChannelData(ch);
          let lp = 0;
          for (let i = 0; i < colLen; i++) {
            const u = i / colLen, w = Math.random() * 2 - 1;
            lp += (w - lp) * .045;
            d[i] = lp * Math.sin(Math.PI * u) * 1.1;
          }
        }
        const colSrc = ac.createBufferSource(); colSrc.buffer = colBuf;
        const colLP = ac.createBiquadFilter(); colLP.type = 'lowpass';
        colLP.frequency.setValueAtTime(420, colT);
        colLP.frequency.exponentialRampToValueAtTime(110, colT + colDur);
        const colG = ac.createGain(); colG.gain.value = .62;
        colSrc.connect(colLP).connect(colG);
        colG.connect(comp);
        colG.connect(revSend);
        colSrc.start(colT);
      } catch { /* Audio is optional. */ }
    };
    if (audio.state === 'suspended') audio.resume().then(trigger).catch(() => {});
    else trigger();
  }

  /* BLACK FIRE 域扭曲黑紫等离子场引擎（源自 v2.7，锚定到无限手套紫色力量宝石） */
  function powerNoise(n, x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy;
    const a = u * u * (3 - 2 * u), bv = v * v * (3 - 2 * v);
    const y0 = (iy & 255) * 256, y1 = ((iy + 1) & 255) * 256;
    const x0 = ix & 255, x1 = (ix + 1) & 255;
    return (n[y0 + x0] * (1 - a) + n[y0 + x1] * a) * (1 - bv)
         + (n[y1 + x0] * (1 - a) + n[y1 + x1] * a) * bv;
  }
  function powerFbm(n, x, y, t) {
    const a = powerNoise(n, x, y);
    const bv = powerNoise(n, x * 2.13 + 19.2 + t * .24, y * 2.13 + 6.7);
    const c = powerNoise(n, x * 4.41 - 11.1, y * 4.41 + 13.4 - t * .25);
    return .55 * a + .29 * bv + .16 * c;
  }
  function powerFieldRadius(e) { return .035 + 1.22 * Math.pow(sstep(1.04, 4.48, e), .86); }
  function makeBlackFireGeometry(w, h, origin, random) {
    const fw = Math.round(Math.min(360, Math.max(220, w * .28)));
    const fh = Math.round(fw * h / w);
    const field = document.createElement('canvas'); field.width = fw; field.height = fh;
    const fc = field.getContext('2d'), image = fc.createImageData(fw, fh);
    const lut = new Float32Array(256 * 256);
    for (let i = 0; i < lut.length; i++) lut[i] = random();
    const maxDist = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(q => Math.hypot(q[0] - origin[0], q[1] - origin[1])));
    const X = new Float32Array(fw * fh), Y = new Float32Array(X.length), R = new Float32Array(X.length), angles = new Float32Array(X.length);
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      const k = j * fw + i, x = (i + .5) * w / fw, y = (j + .5) * h / fh;
      X[k] = (x - origin[0]) / maxDist;
      Y[k] = (y - origin[1]) / maxDist;
      R[k] = Math.hypot(X[k], Y[k]);
      angles[k] = Math.atan2(Y[k], X[k]);
    }
    const embers = [];
    for (let i = 0; i < Math.min(1450, Math.round(w * h / 520)); i++) {
      const x = random() * w, y = random() * h, dx = x - origin[0], dy = y - origin[1], r = Math.hypot(dx, dy) / maxDist;
      const theta = Math.atan2(dy, dx) + (random() - .5) * 1.7;
      embers.push({
        x, y, r, theta, speed: 45 + random() * 240, life: .7 + random() * 2.05,
        size: .65 + Math.pow(random(), 3) * 5.6, turn: (random() - .5) * 3,
        phase: random() * TAU, depth: random(), lift: 24 + random() * 100,
        seed: random(), jitter: (random() - .5) * .10,
      });
    }
    const streams = [];
    for (let i = 0; i < 21; i++) streams.push({
      angle: i / 21 * TAU + (random() - .5) * .40, spin: (random() - .5) * 1.65,
      phase: random() * TAU, len: .28 + random() * .82, width: .7 + random() * 2.3,
      seed: random(), fork: .31 + random() * .39, tangle: .12 + random() * .29,
    });
    const wisps = [];
    for (let i = 0; i < 48; i++) wisps.push({ a: random() * TAU, r: .18 + random() * .82, w: random() * 1.5 + .3, phase: random() * TAU });
    return { w, h, origin, field, fc, image, lut, fw, fh, X, Y, R, angles, maxDist, embers, streams, wisps };
  }
  function renderBlackFireField(p, e) {
    const { X, Y, R, angles, lut: n, fc, image } = p, rgba = image.data;
    const radius = powerFieldRadius(e), activation = sstep(.16, 1.12, e);
    const fade = 1 - sstep(5.20, 6.62, e), surge = sstep(1.15, 2.05, e) * (1 - sstep(3.3, 5.25, e));
    const ch = sstep(0, 1.05, e), dark = sstep(0, 1.3, e) * .42, inv = 1 - sstep(5.65, 6.72, e);
    for (let i = 0, j = 0; i < R.length; i++, j += 4) {
      const x = X[i], y = Y[i], r = R[i], theta = angles[i];
      const tw = powerNoise(n, x * 5.8 + e * .30 + 40, y * 5.8 - e * .15 + 8) - .5;
      const tx = x * 8.0 + tw * 1.85 - e * .43, ty = y * 8.0 + tw * 1.5 - e * .72;
      const m = powerFbm(n, tx, ty, e);
      const cloud = powerFbm(n, tx * 1.52 + 4.8 + m * 2.55, ty * 1.52 - 7.1 + m * 2.25, e);
      const ridge = 1 - Math.abs(2 * cloud - 1);
      const small = powerNoise(n, x * 45 + cloud * 3.4 - e * .72, y * 45 + m * 4.0 + e * .35);
      const rough = (m - .5) * .22 + (small - .5) * .020 + .026 * Math.sin(theta * 8 + r * 11 - e * .83);
      const delta = radius - r + rough;
      const consumed = sstep(-.033, .024, delta) * sstep(.98, 1.55, e);
      const wall = Math.exp(-Math.pow(delta / .048, 2)) * activation;
      const corona = Math.exp(-Math.pow(delta / .119, 2)) * activation;
      const heat = Math.max(0, 1 - Math.max(0, delta) / .51);
      const hot = Math.pow(ridge, 7) * sstep(.38, .72, m);
      const smoke = sstep(.29, .76, cloud);
      const curl = Math.pow(Math.max(0, .5 + .5 * Math.sin((cloud * 3.8 + m * 1.7) * TAU)), 8);
      const vein = hot * (.44 + .56 * small) + curl * .19;
      const chargeCloud = Math.exp(-r * r / (.012 + ch * .046)) * (.25 + .75 * smoke) * ch * (1 - sstep(1.32, 2.4, e));
      const fire = (wall * (.65 + .8 * vein) + corona * smoke * .42) * fade;
      const interior = consumed * (.25 + heat * .74) * (.32 + .86 * smoke) * fade;
      const filament = consumed * vein * (.43 + .85 * heat) * fade;
      const arc = wall * Math.pow(ridge, 9) * sstep(.42, .72, small) * fade;
      const rolling = consumed * Math.pow(ridge, 6) * sstep(.40, .67, m) * (.23 + .18 * surge) * fade;
      const f0 = fire * .69 + filament * .71 + rolling + chargeCloud * .85;
      const deep = interior * .55 + corona * .11 * fade + chargeCloud * .20;
      const exposure = 1 + surge * .16;
      const red = (7 + deep * 66 + f0 * 148 + arc * 94) * exposure;
      const green = (3 + deep * 13 + f0 * 27 + arc * 117) * exposure;
      const blue = (13 + deep * 111 + f0 * 238 + arc * 82) * exposure;
      const haze = clamp(dark + corona * .23 * fade + chargeCloud * .48 + fire * .65);
      const alpha = clamp(consumed + (1 - consumed) * haze);
      rgba[j] = Math.min(255, red * inv);
      rgba[j + 1] = Math.min(255, green * inv);
      rgba[j + 2] = Math.min(255, blue * inv);
      rgba[j + 3] = Math.round(alpha * 255);
    }
    fc.putImageData(image, 0, 0);
  }
  function powerGlow(ctx, x, y, r, alpha, color = '160,64,255') {
    if (r <= 0 || alpha <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(.16, `rgba(${color},${alpha * .76})`);
    g.addColorStop(.43, `rgba(${color},${alpha * .20})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function sampleBlackFireArc(p, stream, e, reach, origin, spin = 0, branch = false) {
    const [x, y] = origin, pts = [], N = branch ? 20 : 44, n = p.lut;
    const phase = stream.phase, ang = stream.angle + spin, len = p.maxDist * reach * stream.len;
    const sx = Math.cos(ang), sy = Math.sin(ang);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const wav = (powerNoise(n, stream.seed * 173 + u * 5.6, e * 1.3 + phase * 4) - .5) * 2;
      const jag = (powerNoise(n, stream.seed * 211 + u * 23.1 + 7, e * 2.0 + phase) - .5) * 2;
      const offset = (Math.sin(u * 8.7 + phase + e * 1.65) - Math.sin(phase + e * 1.65)) * len * .092
        + wav * len * stream.tangle * Math.sin(u * Math.PI)
        + jag * len * .045 * Math.sin(u * Math.PI * .88);
      const curl = ang + stream.spin * u * .65, rad = len * u;
      pts.push([x + Math.cos(curl) * rad - sy * offset, y + Math.sin(curl) * rad + sx * offset]);
    }
    return pts;
  }
  function drawBlackFireFilament(ctx, points, opacity, width) {
    if (opacity < .002) return;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.strokeStyle = `rgba(102,24,240,${opacity * .16})`; ctx.lineWidth = width * 10; ctx.stroke();
    ctx.strokeStyle = `rgba(159,56,255,${opacity * .34})`; ctx.lineWidth = width * 4.3; ctx.stroke();
    ctx.strokeStyle = `rgba(202,113,255,${opacity * .65})`; ctx.lineWidth = width * 1.6; ctx.stroke();
    ctx.strokeStyle = `rgba(242,205,255,${opacity * .85})`; ctx.lineWidth = Math.max(.55, width * .42); ctx.stroke();
  }
  function drawBlackFireStreams(ctx, p, e) {
    const [x, y] = p.origin;
    const gather = sstep(.08, .95, e), burst = sstep(1.02, 1.75, e), disappear = 1 - sstep(3.8, 5.55, e);
    const reach = (.045 + .82 * Math.pow(powerFieldRadius(e), .83)) * gather;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    powerGlow(ctx, x, y, 65 + gather * 145 + burst * 70, gather * (1 - sstep(1.7, 3.15, e)) * .58, '141,32,255');
    powerGlow(ctx, x, y, 15 + gather * 35, gather * (1 - sstep(2.15, 3.70, e)) * .83, '222,147,255');
    for (const s of p.streams) {
      const on = sstep(.20 + s.seed * .46, .66 + s.seed * .56, e);
      const alpha = on * disappear * (.35 + .31 * burst) * (.90 + .1 * Math.sin(e * 3.2 + s.phase));
      if (alpha <= .002) continue;
      const pts = sampleBlackFireArc(p, s, e, reach, p.origin, e * .09 * s.spin);
      drawBlackFireFilament(ctx, pts, alpha, s.width * (.62 + burst * .55));
      const idx = Math.min(pts.length - 2, Math.round(s.fork * (pts.length - 1)));
      if (burst > .12) {
        const br = { ...s, angle: s.angle + (s.seed > .5 ? 1 : -1) * (.58 + s.seed * .8), len: s.len * .40, spin: -s.spin };
        drawBlackFireFilament(ctx, sampleBlackFireArc(p, br, e + .47, reach * .60, pts[idx], 0, true), alpha * .48, s.width * .57);
      }
    }
    if (e > 1.10 && e < 4.95) {
      const rad = powerFieldRadius(e) * p.maxDist, opacity = sstep(1.10, 1.60, e) * (1 - sstep(3.65, 4.95, e));
      const contour = [];
      for (let i = 0; i <= 170; i++) {
        const th = i / 170 * TAU, ux = Math.cos(th), uy = Math.sin(th);
        const jitter = (powerNoise(p.lut, ux * 4.8 + 17 + e * .35, uy * 4.8 + 45) - .5) * p.maxDist * .084;
        const rr = rad + jitter + Math.sin(th * 11 + e * 3) * p.maxDist * .009;
        contour.push([x + ux * rr, y + uy * rr]);
      }
      drawBlackFireFilament(ctx, contour, opacity * .44, 2.5);
      for (const s of p.wisps) {
        const th = s.a + e * .10;
        const rr = rad + (powerNoise(p.lut, Math.cos(th) * 4.8 + 17 + e * .35, Math.sin(th) * 4.8 + 45) - .5) * p.maxDist * .084;
        const xx = x + Math.cos(th) * rr, yy = y + Math.sin(th) * rr;
        if (xx < -60 || xx > p.w + 60 || yy < -60 || yy > p.h + 60) continue;
        powerGlow(ctx, xx, yy, 18 + s.r * 43, opacity * .085 * s.w, '187,65,255');
      }
    }
    ctx.restore();
  }
  function drawBlackFireEmbers(ctx, p, e) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const s of p.embers) {
      const startT = 1.22 + 2.8 * Math.pow(clamp(s.r + s.jitter), .68), age = e - startT;
      if (age < 0 || age >= s.life) continue;
      const a = age / s.life, travel = (1 - Math.exp(-age * 1.9)) * s.speed, theta = s.theta + s.turn * age * .30;
      const depth = 1 / (1 - Math.min(.82, s.depth * s.depth * a * .79));
      const x = s.x + Math.cos(theta) * travel + Math.sin(age * 4 + s.phase) * 18 * a;
      const y = s.y + Math.sin(theta) * travel - s.lift * age + Math.cos(age * 3 + s.phase) * 14 * a;
      const sz = s.size * depth * (1 - .47 * a);
      const opacity = sstep(0, .11, age) * (1 - sstep(.40, 1, a)) * (1 - sstep(5.4, 6.5, e));
      if (x < -12 || x > p.w + 12 || y < -12 || y > p.h + 12 || opacity < .006) continue;
      ctx.globalAlpha = opacity * .74;
      const col = a < .31 ? (s.seed < .16 ? '#f0c6ff' : '#ce85ff') : '#8443d5';
      if (sz > 2.3) {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(.8, sz * .5);
        ctx.beginPath(); ctx.moveTo(x - Math.cos(theta) * sz * 2.4, y - Math.sin(theta) * sz * 2.4); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = opacity * .16; ctx.strokeStyle = '#9f4aff'; ctx.lineWidth = sz * 1.9;
        ctx.beginPath(); ctx.moveTo(x - Math.cos(theta) * sz * 2.4, y - Math.sin(theta) * sz * 2.4); ctx.lineTo(x, y); ctx.stroke();
      } else {
        ctx.fillStyle = col; ctx.fillRect(x, y, sz, sz * .65);
      }
    }
    ctx.globalAlpha = 1; ctx.restore();
  }
  function drawBlackFireCollapse(bgCtx, fgCtx, p, e) {
    if (e < 5.25) return;
    const [x, y] = p.origin;
    const a = sstep(5.25, 6.65, e), dark = sstep(5.22, 6.35, e);
    bgCtx.fillStyle = `rgba(3,1,7,${dark * .96})`; bgCtx.fillRect(0, 0, p.w, p.h);
    const strength = Math.sin(Math.PI * clamp((e - 5.25) / 1.82));
    if (strength > .002) {
      fgCtx.save(); fgCtx.globalCompositeOperation = 'lighter';
      for (const s of p.streams) {
        const rad = p.maxDist * (1 - a) * (.25 + s.len * .75), pts = [];
        for (let i = 0; i <= 20; i++) {
          const u = i / 20, th = s.angle + u * (1.4 + s.seed * 2.1) * (1 - a) + e * .64;
          const wobble = (powerNoise(p.lut, s.seed * 221 + u * 7, e * 1.6) - .5) * rad * .22 * Math.sin(Math.PI * u);
          pts.push([x + Math.cos(th) * rad * u + Math.sin(th) * wobble, y + Math.sin(th) * rad * u * .85 - Math.cos(th) * wobble]);
        }
        drawBlackFireFilament(fgCtx, pts, strength * .30, 1.3 + s.seed);
      }
      powerGlow(fgCtx, x, y, 48 + (1 - a) * 145, strength * .44, '119,31,255');
      powerGlow(fgCtx, x, y, 7 + (1 - a) * 19, strength * .75, '227,168,255');
      fgCtx.restore();
    }
    if (e > 6.55) {
      bgCtx.fillStyle = `rgba(5,4,8,${sstep(6.55, 7.05, e)})`;
      bgCtx.fillRect(0, 0, p.w, p.h);
    }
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
    if (destroyRaf) { cancelAnimationFrame(destroyRaf); destroyRaf = 0; }
    stopPowerAudio();
    destroying = false;
    delete root.dataset.shake;
    root.style.removeProperty('--inf-sx');
    root.style.removeProperty('--inf-sy');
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
  }
  /* 精确计算第 frameIdx 帧（80×80 空间）紫色力量宝石实时中心，与 renderPowerFrame 变换完全一致 */
  function powerStoneCoords(frameIdx) {
    const f = clamp(frameIdx, 0, FRAME_COUNT - 1);
    const rt = (v, a, bv) => clamp((v - a) / (bv - a));
    const eoc = t => 1 - Math.pow(1 - t, 3);
    const eioc = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const clench = clamp(f < 36 ? eoc(rt(f, 0, 7)) : 1 - eioc(rt(f, 36, 46)), 0, 1);
    const surge = clamp(f < 26 ? eoc(rt(f, 3, 13)) : 1 - smooth(rt(f, 26, 44)), 0, 1);
    const recoil = f >= 9 && f <= 20 ? Math.sin(rt(f, 9, 20) * Math.PI) : 0;
    const jitterX = surge > .25 ? Math.sin(f * 3.7) * 1.1 * surge : 0;
    const jitterY = surge > .25 ? Math.cos(f * 4.3) * 1.1 * surge : 0;
    const rad = (-3.5 * clench + recoil * 6) * Math.PI / 180;
    const dx = 51.4 - 42, dy = 32.0 - 66;
    const c = Math.cos(rad), s = Math.sin(rad);
    return [
      42 + jitterX - recoil * 1.2 + dx * c - dy * s,
      66 + jitterY - recoil * 2.8 + dx * s + dy * c,
    ];
  }
  function destroy() {
    if (run || destroying || stage !== 2 || root.dataset.finale !== 'ready') return;
    stopPeace(false);
    stopTypewriter();
    stopVoid();
    destroying = true;
    delete root.dataset.finaleIntent;
    root.dataset.finale = 'destroying';
    ui('紫色力量宝石正在摧毁一切。');
    if (motion.matches || !b || !f) { enterVoid(); return; }

    unlock();
    playPowerAudio();
    back.hidden = front.hidden = false;
    canvasSize();

    /* 精准映射 <svg viewBox="0 0 80 80" preserveAspectRatio="xMidYMax meet"> 内紫色力量宝石的真实屏幕坐标 */
    const cRect = front.getBoundingClientRect();
    const gRect = glove.getBoundingClientRect();
    const svgS = Math.min(gRect.width, gRect.height);
    const svgLeft = gRect.left + (gRect.width - svgS) * .5 - cRect.left;
    const svgTop = gRect.bottom - svgS - cRect.top;
    const gemAt = (frameIdx) => {
      const [gx, gy] = powerStoneCoords(frameIdx);
      return [svgLeft + svgS * (gx / FRAME_SIZE), svgTop + svgS * (gy / FRAME_SIZE)];
    };
    const geom = makeBlackFireGeometry(width, height, gemAt(0), powerRng((Math.random() * 4294967296) >>> 0));
    const start = performance.now();
    const POWER_END = 7.15;

    let lastPowerCell = -1;
    const tickDestroy = now => {
      if (!destroying) return;
      const e = (now - start) / 1000;
      if (e >= POWER_END) { enterVoid(); return; }

      canvasSize();
      b.clearRect(0, 0, width, height);
      f.clearRect(0, 0, width, height);

      /* 手套 48 帧力量重拳咬合黑火爆发与终末坍缩节奏 */
      let cell;
      if (e < 1.04) cell = Math.floor((e / 1.04) * 14);
      else if (e < 5.25) cell = 14 + Math.floor(((e - 1.04) / 4.21) * 24);
      else cell = 38 + Math.floor(((e - 5.25) / (POWER_END - 5.25)) * 9);
      cell = Math.min(FRAME_COUNT - 1, Math.max(0, cell));
      geom.origin = gemAt(cell);
      if (cell !== lastPowerCell) {
        renderPowerFrame(painter, cell);
        if (lastPowerCell < 0) {
          idleArt.setAttribute('visibility', 'hidden');
          spriteLayer.setAttribute('visibility', 'visible');
        }
        lastPowerCell = cell;
      }

      /* 压力震颤作用于尘归尘文案（不露边） */
      const kick = sstep(1.02, 1.22, e) * (1 - sstep(1.28, 2.75, e));
      if (kick > .005) {
        root.dataset.shake = '';
        root.style.setProperty('--inf-sx', `${(Math.sin(e * 51) * kick * 5.2).toFixed(1)}px`);
        root.style.setProperty('--inf-sy', `${(Math.sin(e * 39 + .7) * kick * 3.4).toFixed(1)}px`);
      } else if (root.hasAttribute('data-shake')) {
        delete root.dataset.shake;
        root.style.removeProperty('--inf-sx');
        root.style.removeProperty('--inf-sy');
      }

      /* 底层画布：实时域扭曲黑火等离子场 */
      if (e < 6.65) {
        renderBlackFireField(geom, e);
        b.imageSmoothingEnabled = true;
        b.drawImage(geom.field, 0, 0, width, height);
      } else {
        b.fillStyle = '#050408';
        b.fillRect(0, 0, width, height);
      }

      /* 前景画布：21 道分叉紫焰丝线 + 滚涌压迫前沿 + 1450 枚纵深余烬 + 终末奇点回吸 */
      drawBlackFireStreams(f, geom, e);
      drawBlackFireEmbers(f, geom, e);
      drawBlackFireCollapse(b, f, geom, e);

      destroyRaf = requestAnimationFrame(tickDestroy);
    };
    destroyRaf = requestAnimationFrame(tickDestroy);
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
  guide.innerHTML='<img data-src="/assets/zero-minute-v1/world.webp" alt="" draggable="false"><span id="zero-tip" role="status"></span>';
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
      if (root.dataset.finale === 'ready' && finaleIntent === 'power') { destroy(); return; }
      restore();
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
  glove.addEventListener('click',snap);
  rewind.addEventListener('click',restore);
  pickPowerBtn?.addEventListener('click', () => {
    if (run || destroying || root.dataset.finale !== 'ready' || finaleIntent === 'power') return;
    pickPowerBtn.blur();
    unlock();
    playPowerAwakenAudio();
    setFinaleIntent('power');
  });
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
