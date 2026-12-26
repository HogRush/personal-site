(() => {
  // Card sounds are real recordings. Keep synthesis for the Joker and offline fallback.
  const foley = (() => {
    const button = document.querySelector('#sound'),
      voices = new Set(),
      samples = {};
    let ctx,
      master,
      muted = false;
    try {
      muted = localStorage.getItem('hr-joker-mute') === 'yes';
    } catch {}
    const takes = {};
    let loading;
    function load() {
      if (loading) return loading;
      loading = Promise.all(
        ['riffle', 'cut', 'flip', 'turn', 'tap', 'fan', 'chime'].map(async (name) => {
          try {
            const response = await fetch('/assets/blog-draw-v1/sounds/' + name + '.wav');
            if (!response.ok) return;
            // Local assets are mono PCM16, standard 44-byte WAV header.
            const pcm = new Int16Array(await response.arrayBuffer(), 44);
            const buffer = new AudioBuffer({ numberOfChannels: 1, length: pcm.length, sampleRate: 44100 });
            const data = buffer.getChannelData(0);
            for (let i = 0; i < pcm.length; i++) data[i] = pcm[i] / 32768;
            takes[name] = buffer;
            if (name === 'chime') {
              const n = 30000;
              const swell = new AudioBuffer({ numberOfChannels: 1, length: n, sampleRate: 44100 });
              const wave = swell.getChannelData(0);
              for (let j = 0; j < n; j++) wave[j] = data[n - j + 1300] * Math.sin((Math.PI * j) / n) ** 0.65;
              takes.swell = swell;
            }
          } catch {}
        }),
      );
      return loading;
    }
    function label() {
      button.setAttribute('aria-pressed', String(!muted));
      button.title = muted ? '开启音效' : '关闭音效';
    }
    label();
    function prepare() {
      if (muted) return;
      try {
        if (!ctx) {
          ctx = new AudioContext();
          master = ctx.createGain();
          master.gain.value = 0.74;
          master.connect(ctx.destination);
          for (const [name, length] of Object.entries({
            slide: 0.29,
            snap: 0.12,
            knock: 0.2,
            bell: 1.8,
            rise: 0.72,
          })) {
            const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
            const data = buf.getChannelData(0);
            let lo = 0,
              mid = 0,
              grit = 0.6;
            for (let i = 0; i < data.length; i++) {
              const t = i / ctx.sampleRate,
                x = t / length,
                phase = 2 * Math.PI * t;
              const noise = Math.random() * 2 - 1;
              mid += 0.59 * (noise - mid);
              lo += 0.12 * (mid - lo);
              if (Math.random() < 0.017) grit = 0.24 + 0.76 * Math.random();
              const paper = (mid - lo) * (0.34 + grit);
              const ring = (freq, decay) => Math.sin(phase * freq) * Math.exp(-t * decay);
              let v;
              switch (name) {
                case 'slide':
                  v = (paper * 0.42 + lo * 0.52) * Math.sin(Math.PI * x) ** 1.35;
                  break;
                case 'snap':
                  v =
                    paper * 0.85 * Math.exp(-t * 95) +
                    lo * 1.3 * Math.exp(-t * 47) +
                    0.23 * ring(530 - 1800 * t, 77) +
                    0.12 * ring(1067, 114) +
                    0.09 * ring(248, 43);
                  break;
                case 'knock':
                  v =
                    lo * 1.7 * Math.exp(-t * 36) +
                    paper * 0.45 * Math.exp(-t * 107) +
                    0.44 * ring(146 - 210 * t, 31) +
                    0.18 * ring(276, 46);
                  break;
                case 'rise':
                  v =
                    (lo * 0.83 + paper * 0.11 + 0.19 * Math.sin(phase * (80 + 42 * x))) *
                    x *
                    x *
                    Math.sin(Math.PI * x) ** 0.5;
                  break;
                case 'bell':
                  v =
                    0.26 * ring(880, 3.4) +
                    0.11 * ring(1766, 4.4) +
                    0.046 * ring(2648, 6) +
                    0.045 * ring(3652, 11) +
                    0.15 * ring(440, 2.8);
                  break;
              }
              data[i] = v * Math.min(1, t * (name === 'bell' ? 200 : 2200), (length - t) * 100);
            }
            samples[name] = buf;
          }
        }
        if (ctx.state !== 'running') ctx.resume().catch(() => {});
      } catch {
        button.hidden = true;
      }
    }
    function play(name, gain = 1, rate = 1, delay = 0, pan = 0) {
      const buffer = takes[name] || samples[name];
      if (muted || !ctx || !buffer || document.hidden) return;
      const src = ctx.createBufferSource(),
        level = ctx.createGain();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      level.gain.value = gain;
      src.connect(level);
      if (ctx.createStereoPanner) {
        const stereo = ctx.createStereoPanner();
        stereo.pan.value = pan;
        level.connect(stereo).connect(master);
      } else level.connect(master);
      voices.add(src);
      src.onended = () => voices.delete(src);
      const start = ctx.currentTime + delay;
      src.start(start);
      return start;
    }
    function stop() {
      for (const v of voices) v.stop();
      voices.clear();
    }
    button.onclick = () => {
      muted = !muted;
      label();
      try {
        localStorage.setItem('hr-joker-mute', muted ? 'yes' : 'no');
      } catch {}
      if (muted) stop();
      else {
        load();
        prepare();
        play('snap', 0.61);
      }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
    });
    function card(name, gain, rate = 1, delay = 0, pan = 0) {
      return play(
        takes[name] ? name : { cut: 'slide', fan: 'slide', tap: 'knock' }[name] || 'snap',
        gain,
        rate,
        delay,
        pan,
      );
    }
    // Same time base for the recording and the visible card contacts.
    function riffle(beats, rate, lead) {
      const wall = performance.now() + lead;
      const start = play('riffle', 0.93, rate, lead / 1000);
      if (start === undefined && !muted)
        beats.forEach((t, i) => play('snap', 0.72, 1, (lead + t / rate) / 1000, i % 2 ? 0.3 : -0.3));
      let prev = -Infinity;
      return () => {
        const now = performance.now();
        let elapsed = now - wall;
        if (start !== undefined && ctx.state === 'running') {
          const stamp = ctx.getOutputTimestamp?.();
          const output = stamp?.performanceTime
            ? stamp.contextTime + (now - stamp.performanceTime) / 1000
            : ctx.currentTime - (ctx.outputLatency || 0);
          if (Math.abs((output - start) * 1000 - elapsed) < 240) elapsed = (output - start) * 1000;
        }
        prev = Math.max(prev, elapsed);
        return prev;
      };
    }
    function reveal(reduced) {
      // The face passes edge-on roughly 305 ms into its 800 ms turn.
      const delay = reduced ? 0 : 0.346;
      play(takes.chime ? 'chime' : 'bell', 0.68, 0.69, delay);
      // A quiet lower octave underneath the strike, with no second attack.
      if (takes.chime) play('chime', 0.23, 0.345, delay + 0.014);
    }
    return { load, prepare, play, stop, card, riffle, reveal };
  })();
  // Render a curved card as thin adjoining strips. The outer edge stays on
  // the felt while the inner edge flexes, drops and rebounds.
  const shuffleDeck = (() => {
    const art = document.createElement('canvas');
    art.width = 480;
    art.height = 720;
    const load = async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    };
    const painted = Promise.all([
      load('/assets/blog-draw-v1/back.svg?v=3'),
      load('/assets/hogrush-logo-232.webp'),
    ])
      .then(([back, hog]) => {
        const c = art.getContext('2d');
        c.drawImage(back, 0, 0, 480, 720);
        c.drawImage(hog, 165, 285, 150, 150);
        return true;
      })
      .catch(() => false);
    const clamp = (t) => Math.max(0, Math.min(1, t));
    const smooth = (t) => {
      t = clamp(t);
      return t * t * (3 - 2 * t);
    };
    const beats = [76, 118, 159, 202, 246, 279, 320, 386, 429];
    const rate = 0.79,
      lead = 215;
    function card(c, i, x, y, angle, curl) {
      const k = i % 2 ? 1 : -1;
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      const width = 1 - 0.135 * Math.abs(curl);
      c.fillStyle = 'rgba(5,9,7,.19)';
      c.beginPath();
      c.roundRect(-width / 2, -0.734, width, 1.51, 0.05);
      c.fill();
      const count = Math.abs(curl) < 0.002 ? 1 : 32;
      const step = width / count;
      for (let n = 0; n < count; n++) {
        const u = n / count,
          inner = k === 1 ? 1 - u : u;
        const lift = curl * inner * inner;
        const slope = curl * ((inner - k / count) ** 2 - inner * inner);
        c.save();
        c.translate((u - 0.5) * width, -0.75 - lift);
        c.transform(1, -slope / step, 0, 1, 0, 0);
        const dx = step + 0.003;
        c.drawImage(art, 480 * u, 0, 480 / count, 720, 0, 0, dx, 1.5);
        if (n > 0 && n < count - 1) {
          c.fillStyle = '#e2cc9d';
          c.fillRect(0, 1.497, dx, 0.009);
          c.fillStyle = 'rgba(12,5,2,.3)';
          c.fillRect(0, 1.506, dx, 0.009);
          if (Math.abs(lift) > 0.005) {
            c.fillStyle =
              lift > 0 ? 'rgba(255,226,168,' + Math.min(0.35, lift * 0.95) + ')' : 'rgba(42,15,11,.18)';
            c.fillRect(0, 0.009, dx, 1.48);
          }
        }
        c.restore();
      }
      c.restore();
    }
    return async function shuffleDeck(pack, cards, width, alive) {
      if (!(await painted) || !alive()) return false;
      const canvas = document.createElement('canvas');
      canvas.style.cssText =
        'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none';
      const c = canvas.getContext('2d');
      if (!c || !c.roundRect) return false;
      const scale = Math.min(420, Math.ceil(width() * Math.min(2, devicePixelRatio)));
      canvas.width = scale * 3;
      canvas.height = scale * 3;
      pack.append(canvas);
      cards.forEach((el) => (el.style.visibility = 'hidden'));
      const draw = (split, bend, elapsed, press) => {
        const w = width();
        canvas.style.width = w * 3 + 'px';
        c.setTransform(scale, 0, 0, scale, scale * 1.5, scale * 1.5);
        c.clearRect(-1.5, -1.5, 3, 3);
        const bridge = Math.sin(press * Math.PI) ** 2;
        for (let i = 0; i < 9; i++) {
          const side = i % 2 ? 1 : -1;
          const dt = elapsed - beats[i] / rate;
          const fall = clamp((dt + 91) / 91) ** 2;
          const bounce = dt > 0 ? Math.sin(Math.PI * clamp(dt / 58)) : 0;
          const held = 1 - fall;
          const separation = split * (1 - press);
          const x = side * separation * (0.64 - 0.135 * bend - 0.118 * fall);
          const y =
            (-i * 1.25) / w - separation * (held * (0.035 + i * 0.012) + bounce * 0.016) - bridge * 0.16;
          const angle =
            (i - 4) * 0.004 * (1 - separation) + side * separation * (0.125 - 0.076 * bend - 0.036 * fall);
          const curl = bend * (held * (0.235 + i * 0.017) + bounce * 0.058) * (1 - press) + bridge * 0.11;
          card(c, i, x, y, angle, curl);
        }
      };
      function frames(fn) {
        return new Promise((resolve) => {
          const start = performance.now();
          function frame() {
            if (!alive() || fn(performance.now() - start)) resolve();
            else requestAnimationFrame(frame);
          }
          frame();
        });
      }
      try {
        foley.card('cut', 0.87, 0.86, 0.045, -0.24);
        foley.card('tap', 0.53, 0.85, 0.326, 0.2);
        await frames((t) => {
          draw(smooth(t / 390), smooth((t - 280) / 320), -300, 0);
          return t >= 415;
        });
        if (!alive()) return true;
        const clock = foley.riffle(beats, rate, lead);
        const end = beats[8] / rate;
        await frames(() => {
          const t = clock() + 8; // target the nearest 60 Hz frame
          draw(1, smooth((t + lead + 135) / 320), t, 0);
          return t > end + 76;
        });
        if (!alive()) return true;
        foley.card('cut', 0.65, 0.78, 0.08);
        foley.card('tap', 0.83, 0.8, 0.395);
        await frames((t) => {
          draw(1, 1, 900, smooth(t / 460));
          return t >= 460;
        });
        return true;
      } finally {
        canvas.remove();
        cards.forEach((el) => (el.style.visibility = ''));
      }
    };
  })();
  (() => {
    const $ = (s) => document.querySelector(s),
      table = $('#table'),
      pack = $('#pack'),
      caption = $('#caption'),
      actions = $('#actions'),
      read = $('#read'),
      secret = $('#secret');
    const posts = [...document.querySelectorAll('.blog-card--live')];
    if (!posts.length || !table.showModal || !Element.prototype.animate) return;
    const middle = posts.length / 2;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let keyboard = false,
      epoch = 0,
      cards = [],
      state,
      w,
      result;
    // Two completed reveals exhaust the introduction.
    const progressKey = 'hr-joker-intro-v1';
    let progress = 0;
    function completed() {
      try {
        const saved = Number(localStorage.getItem(progressKey));
        if (saved === 1 || saved === 2) progress = Math.max(progress, saved);
      } catch {}
      return progress;
    }
    function recordReveal(previous) {
      if (previous >= 2) return;
      progress = Math.max(completed(), previous + 1);
      try {
        localStorage.setItem(progressKey, String(progress));
      } catch {}
    }
    const wildArt = new Image();
    let warmed = false;
    function warm() {
      foley.load();
      if (warmed) return;
      warmed = true;
      wildArt.src = '/assets/blog-draw-v1/crown-toon-768.webp';
    }
    function jinxFlash(mode) {
      const echo = $('#jinx-echo');
      if (!echo || reduced.matches) return;
      echo.classList.remove('flash', 'burst');
      void echo.offsetWidth;
      echo.classList.add(mode);
    }
    // Small hand-drawn Jinx faces that burst around the card.
    const miniDoodles = [
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="none" stroke="#ff2a85" stroke-width="5" stroke-dasharray="14 6"/><path d="M18,22 L26,30 M26,22 L18,30 M38,22 L46,30 M46,22 L38,30" stroke="#3ef2ff" stroke-width="4.5" stroke-linecap="round"/><path d="M18,38 Q32,52 46,38" fill="none" stroke="#ff2a85" stroke-width="4.5" stroke-linecap="round"/></svg>',
      '<svg viewBox="0 0 64 64"><path d="M12,18 Q6,8 16,12 M52,18 Q58,8 48,12" fill="none" stroke="#ffe64d" stroke-width="4.5" stroke-linecap="round"/><circle cx="32" cy="34" r="20" fill="none" stroke="#3ef2ff" stroke-width="5"/><path d="M20,27 L27,33 M27,27 L20,33 M37,27 L44,33 M44,27 L37,33" stroke="#ff2a85" stroke-width="4" stroke-linecap="round"/><path d="M20,40 L26,45 L32,40 L38,45 L44,40" fill="none" stroke="#ffe64d" stroke-width="4" stroke-linecap="round"/></svg>',
      '<svg viewBox="0 0 64 64"><path d="M36,6 L18,34 L32,34 L24,58 L48,28 L33,28 Z" fill="none" stroke="#3ef2ff" stroke-width="4.5" stroke-linejoin="round"/><path d="M39,8 L21,36 L35,36 L27,58" fill="none" stroke="#ff2a85" stroke-width="3" stroke-linejoin="round"/></svg>',
      '<svg viewBox="0 0 64 64"><path d="M14,14 L50,50 M50,14 L14,50" stroke="#ff2a85" stroke-width="6.5" stroke-linecap="round"/><path d="M17,11 L53,47 M53,11 L17,47" stroke="#3ef2ff" stroke-width="3.5" stroke-linecap="round"/></svg>',
    ];
    const ease = 'cubic-bezier(.23,.72,.22,1)';
    function move(el, frames, duration, delay = 0, easing = ease) {
      const last = frames.at(-1);
      Object.assign(el.style, last);
      if (reduced.matches) return Promise.resolve();
      const anim = el.animate(frames, { duration, delay, fill: 'backwards', easing });
      return anim.finished.catch(() => {});
    }
    const pose = (x = 0, y = 0, a = 0, s = 1, tilt = 0) =>
      (tilt ? 'perspective(950px) ' : '') +
      'translate(-50%,-50%) translate(' +
      x +
      'px,' +
      y +
      'px) rotate(' +
      a +
      'deg) scale(' +
      s +
      ')' +
      (tilt ? ' rotateY(' + tilt + 'deg)' : '');
    const go = (el, to, t, d = 0) => move(el, [{ transform: el.style.transform }, { transform: to }], t, d);
    function size() {
      w = Math.min(212, table.clientWidth * 0.285, table.clientHeight * 0.29);
      table.style.setProperty('--w', w + 'px');
    }
    function spread(i) {
      const u = (i - middle) / middle,
        tight = table.clientWidth < 600;
      const span = Math.min(2.08 * w, table.clientWidth * 0.475 - w * 0.704);
      return pose(
        span * u,
        table.clientHeight * 0.04 + u * u * span * (tight ? 0.19 : 0.29),
        u * (tight ? 21 : 32),
      );
    }
    function center() {
      return pose(
        0,
        -table.clientHeight * 0.015,
        0,
        Math.min(table.clientHeight * 0.365, table.clientWidth * 0.65, 342) / w,
      );
    }
    function articleFace(post) {
      if (!post) return '<div class="side face wild"></div>';
      const n = posts.indexOf(post),
        suit = '♠♥♣♦'[n % 4],
        rank = ['A', 2, 3, 4, 5, 6, 7, 8, 9, 10, 'J', 'Q', 'K'][n % 13] + '<br>' + suit;
      return (
        '<div class="side face" style="--ink:' +
        (n % 2 ? '#9d1d26' : '#1b2627') +
        '"><b>' +
        rank +
        '</b><em>' +
        suit +
        '</em><span class="face-rule" aria-hidden="true">◆</span><strong></strong><small></small><i>HOGRUSH</i><b>' +
        rank +
        '</b></div>'
      );
    }
    let traced = null,
      drag = null,
      lastTick = 0;
    function trace(el) {
      if (state !== 'fan' || traced === el) return;
      traced?.classList.remove('traced');
      traced = el;
      if (!el) return;
      el.classList.remove('dealt');
      el.classList.add('traced');
      const i = cards.indexOf(el);
      if (performance.now() - lastTick > 48) {
        foley.card('tap', 0.24, 1.32 + i * 0.045, 0, ((i - middle) / middle) * 0.48);
        lastTick = performance.now();
      }
    }
    function spark() {
      if (reduced.matches) return;
      const halo = $('#halo');
      halo.classList.add('crowned');
      for (let i = 0; i < 42; i++) {
        const point = document.createElement('i');
        halo.append(point);
        const angle = i * 137.51,
          range = Math.min(innerWidth, innerHeight) * (0.36 + Math.random() * 0.35);
        const pos = (r) => 'rotate(' + angle + 'deg) translateX(' + range * r + 'px)';
        point
          .animate(
            [
              { transform: pos(0.24), opacity: 0 },
              { transform: pos(0.68), opacity: 1, offset: 0.38 },
              { transform: pos(1) + ' scale(.15)', opacity: 0 },
            ],
            {
              duration: 900 + Math.random() * 820,
              delay: Math.random() * 260,
              easing: 'ease-out',
              fill: 'both',
            },
          )
          .finished.catch(() => {})
          .then(() => point.remove());
      }
      // Shatterglass shards in Jinx cyan / pink / yellow.
      for (let i = 0; i < 22; i++) {
        const shard = document.createElement('span');
        shard.className = 'shard';
        halo.append(shard);
        const angle = i * 16.3 + Math.random() * 14,
          range = Math.min(innerWidth, innerHeight) * (0.3 + Math.random() * 0.4);
        const spin = (Math.random() - 0.5) * 460;
        const pos = (r, s) =>
          'rotate(' +
          angle +
          'deg) translateX(' +
          range * r +
          'px) rotate(' +
          spin * r +
          'deg) scale(' +
          s +
          ')';
        shard
          .animate(
            [
              { transform: pos(0.15, 1.2), opacity: 1 },
              { transform: pos(0.68, 0.95), opacity: 0.95, offset: 0.35 },
              { transform: pos(1.08, 0.25), opacity: 0 },
            ],
            {
              duration: 720 + Math.random() * 420,
              delay: Math.random() * 90,
              easing: 'cubic-bezier(.16,.78,.32,1)',
              fill: 'both',
            },
          )
          .finished.catch(() => {})
          .then(() => shard.remove());
      }
      // Eight hand-drawn Jinx faces / doodles bursting outward around the card.
      for (let i = 0; i < 8; i++) {
        const badge = document.createElement('div');
        badge.className = 'jinx-doodle';
        badge.innerHTML = miniDoodles[i % miniDoodles.length];
        halo.append(badge);
        const angle = i * 45 + (Math.random() - 0.5) * 22;
        const range = Math.min(innerWidth, innerHeight) * (0.24 + Math.random() * 0.16);
        const tilt = (Math.random() - 0.5) * 36;
        const pos = (r, s) =>
          'rotate(' +
          angle +
          'deg) translateX(' +
          range * r +
          'px) rotate(' +
          (-angle + tilt) +
          'deg) scale(' +
          s +
          ')';
        badge
          .animate(
            [
              { transform: pos(0.25, 0.3), opacity: 0 },
              { transform: pos(0.82, 1.18), opacity: 1, offset: 0.2 },
              { transform: pos(0.98, 1.0), opacity: 0.95, offset: 0.68 },
              { transform: pos(1.08, 0.8), opacity: 0 },
            ],
            {
              duration: 960 + Math.random() * 240,
              delay: i * 22,
              easing: 'cubic-bezier(.18,.82,.32,1)',
              fill: 'both',
            },
          )
          .finished.catch(() => {})
          .then(() => badge.remove());
      }
    }
    function create(post, i) {
      const el = document.createElement('button');
      el.className = 'piece';
      el.disabled = true;
      el.setAttribute('aria-label', '第 ' + (i + 1) + ' 张牌');
      el.innerHTML =
        '<div class="lift"><div class="turn"><div class="side reverse"></div>' +
        articleFace(post) +
        '</div></div>';
      const CARD_COPY = {
        'why-i-created-hogrush': {
          lines: ['为何创建', '<span class="card-en">HogRush</span>'],
          sub: ['把想法做出来，', '把过程留下来。'],
        },
        'recent-tools-and-workflow': {
          lines: ['工具与工作流'],
          sub: ['缺的不是工具，', '是开始的地方。'],
        },
        'content-in-the-ai-era': {
          lines: ['AI 时代的', '内容价值'],
          sub: ['人人都能生成时，', '真实才稀缺。'],
        },
        'traffic-rewards-the-wrong-direction': {
          lines: ['当流量奖励', '错误的方向'],
          sub: ['最怕走错路时，', '一路都有掌声。'],
        },
        'i-dont-prove-myself-by-difficulty': {
          lines: ['不靠困难', '证明自己'],
          sub: ['事情变容易了，', '却没那么高兴。'],
        },
        '220k-views-and-after': {
          lines: ['22 万播放之后'],
          sub: ['脱离动机的增长，', '只是虚假繁荣。'],
        },
        'ai-era-infinite-void': {
          lines: ['AI 时代的', '无量空处'],
          sub: ['信息越来越便宜，', '筛选越来越贵。'],
        },
        'a-snap-and-a-hello': {
          lines: ['打个响指', '算认识了'],
          sub: ['亲手消掉介绍，', '反倒更懂我。'],
        },
      };
      if (post) {
        const href = post.querySelector('a')?.getAttribute('href') || '';
        const slug =
          href
            .split('/')
            .filter(Boolean)
            .pop()
            ?.replace(/\.html$/, '') || '';
        const preset = CARD_COPY[slug];
        const strongEl = el.querySelector('strong');
        const smallEl = el.querySelector('small');
        if (preset) {
          strongEl.classList.toggle('is-single', preset.lines.length === 1);
          strongEl.innerHTML = preset.lines
            .map((line) => '<span class="card-line">' + line + '</span>')
            .join('');
          smallEl.innerHTML = (Array.isArray(preset.sub) ? preset.sub : [preset.sub])
            .map((line) => '<span class="card-sub-line">' + line + '</span>')
            .join('');
        } else {
          strongEl.textContent = post.querySelector('h2').textContent.trim();
          smallEl.textContent = post.querySelector('.blog-card-summary').textContent.trim();
        }
      }
      el.onpointerenter = (e) => {
        if (e.pointerType === 'mouse' && !drag) trace(el);
      };
      el.onpointerleave = () => {
        if (!drag && traced === el) trace(null);
      };
      el.onfocus = () => trace(el);
      el.onblur = () => {
        if (!drag && traced === el) trace(null);
      };
      el.onpointerdown = (e) => {
        if (!e.isPrimary || e.button !== 0 || state !== 'fan') return;
        drag = e.pointerId;
        el.setPointerCapture(drag);
        trace(el);
      };
      el.onpointermove = (e) => {
        if (e.pointerId !== drag) return;
        const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('.piece');
        trace(hit || null);
      };
      el.onpointercancel = () => {
        drag = null;
        trace(null);
      };
      el.onpointerup = (e) => {
        if (e.pointerId !== drag) return;
        drag = null;
        if (traced) traced.click();
      };
      el.onclick = (e) => {
        if (!e.detail) pick(el, post);
      };
      el.onkeydown = (e) => {
        if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
          e.preventDefault();
          cards[(i + (e.key === 'ArrowRight' ? 1 : cards.length - 1)) % cards.length].focus();
        }
      };
      pack.append(el);
      return el;
    }
    const pile = (i) => pose(0, -i * 1.25, (i - middle) * 0.23);
    async function gather(el, post, i, lastVisibleDelay = 0) {
      const r = post?.getBoundingClientRect();
      el.style.transform = pile(i);
      el.style.opacity = '0';
      if (!r || r.top >= innerHeight || r.bottom <= 0 || reduced.matches) {
        const quietDelay = reduced.matches ? 0 : 660 + lastVisibleDelay;
        return move(el, [{ opacity: 0 }, { opacity: 1 }], 220, quietDelay, 'ease-out');
      }
      const clone = post.cloneNode(true);
      clone.inert = true;
      Object.assign(clone.style, {
        position: 'absolute',
        left: r.left + 'px',
        top: r.top + 'px',
        width: r.width + 'px',
        height: r.height + 'px',
        margin: 0,
        zIndex: 15,
        transition: 'none',
        textAlign: 'left',
        fontFamily: getComputedStyle(post).fontFamily,
        willChange: 'transform, opacity',
        backfaceVisibility: 'hidden',
      });
      pack.append(clone);
      post.style.visibility = 'hidden';
      const dx = innerWidth / 2 - r.x - r.width / 2,
        dy = innerHeight / 2 - r.y - r.height / 2;
      const delay = posts.indexOf(post) * 48;
      const sx = w / r.width,
        sy = (w * 1.5) / r.height;
      const f0 = 'perspective(1100px) translate(0px,0px) scale(1,1) rotateY(0deg)';
      const f1 = 'perspective(1100px) translate(0px,-12px) scale(1.018,1.018) rotateY(0deg)';
      const f2 =
        'perspective(1100px) translate(' +
        dx.toFixed(1) +
        'px,' +
        dy.toFixed(1) +
        'px) scale(' +
        sx.toFixed(4) +
        ',' +
        sy.toFixed(4) +
        ') rotateY(90deg)';
      await move(
        clone,
        [
          { transform: f0, opacity: 1 },
          { transform: f1, boxShadow: '0 20px 42px rgba(0,0,0,0.22)', opacity: 1, offset: 0.28 },
          { transform: f2, boxShadow: '0 12px 28px rgba(0,0,0,0.28)', opacity: 0.94 },
        ],
        640,
        delay,
        'cubic-bezier(.36,.06,.56,1)',
      );
      clone.remove();
      await move(
        el,
        [
          { transform: pose(0, -i * 1.25, 0, 1, -88), opacity: 0.92 },
          { transform: pile(i), opacity: 1 },
        ],
        320,
        0,
        'cubic-bezier(.22,.78,.28,1)',
      );
    }
    function showcase(card, reduced) {
      const lift = card.querySelector('.lift');
      const face = card.querySelector('.face');
      if (face) face.style.transform = '';
      card.classList.add('minted');
      const events = new AbortController();
      const options = { signal: events.signal };
      let x = 0,
        y = 0,
        tx = 0,
        ty = 0,
        frame = 0,
        last = 0,
        touch = null;
      function paint() {
        lift.style.setProperty('--pitch', -y * 12 + 'deg');
        lift.style.setProperty('--yaw', x * 16 + 'deg');
        lift.style.setProperty('--cast-x', -x * 22 + 'px');
        lift.style.setProperty('--cast-y', 18 - y * 14 + 'px');
        lift.style.setProperty('--lx', 42 + x * 52 + '%');
        lift.style.setProperty('--ly', 28 + y * 46 + '%');
        lift.style.setProperty('--shine', 78 - x * 44 + y * 12 + '%');
      }
      function step(now) {
        const k = 1 - Math.exp(-Math.min(40, now - last) / 85);
        last = now;
        x += (tx - x) * k;
        y += (ty - y) * k;
        if (Math.abs(tx - x) + Math.abs(ty - y) < 0.003) {
          x = tx;
          y = ty;
          frame = 0;
        } else frame = requestAnimationFrame(step);
        paint();
      }
      function aim(a, b) {
        tx = a;
        ty = b;
        if (!frame) {
          last = performance.now();
          frame = requestAnimationFrame(step);
        }
      }
      function follow(e) {
        if (reduced.matches || !e.isPrimary || (e.pointerType !== 'mouse' && touch !== e.pointerId)) return;
        const r = card.getBoundingClientRect();
        const norm = (v) => Math.max(-1, Math.min(1, 2 * v - 1));
        aim(norm((e.clientX - r.left) / r.width), norm((e.clientY - r.top) / r.height));
      }
      function rest() {
        touch = null;
        aim(0, 0);
      }
      card.addEventListener(
        'pointerdown',
        (e) => {
          if (!e.isPrimary || reduced.matches) return;
          touch = e.pointerId;
          card.setPointerCapture(touch);
          follow(e);
        },
        options,
      );
      card.addEventListener('pointermove', follow, options);
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave'])
        card.addEventListener(name, rest, options);
      reduced.addEventListener(
        'change',
        () => {
          cancelAnimationFrame(frame);
          frame = 0;
          x = y = tx = ty = 0;
          paint();
        },
        options,
      );
      if (!reduced.matches) {
        x = 0.72;
        y = -0.42;
        paint();
        rest();
      }
      card.stopShowcase = () => {
        events.abort();
        cancelAnimationFrame(frame);
        card.classList.remove('minted');
        for (const p of ['--pitch', '--yaw', '--cast-x', '--cast-y', '--lx', '--ly', '--shine'])
          lift.style.removeProperty(p);
        delete card.stopShowcase;
      };
    }

    async function deal(first) {
      result?.stopShowcase?.();
      foley.stop();
      foley.prepare();
      warm();
      foley.card('cut', 0.75, first ? 0.84 : 1.15);
      const motion = !reduced.matches;
      if (motion && first) foley.card('flip', 0.66, 1, 0.59);
      const run = ++epoch;
      state = 'mix';
      actions.hidden = secret.hidden = true;
      $('#halo').classList.remove('crowned');
      table.className = '';
      caption.textContent = '';
      const showPip = () => {
        if (run !== epoch) return;
        caption.innerHTML =
          '<span class="pip" aria-hidden="true"><svg viewBox="0 0 100 84" fill="currentColor"><path fill-rule="evenodd" d="M4 62C7 53 11 47 16 43L10 42C13 38 17 35 21 33L15 32C19 28 24 25 29 24L24 22C30 18 37 16 44 16C45 10 48 5 52 2C55 6 56 10 57 14C67 16 76 22 84 30C87 33 91 35 94 37C98 39 99 45 97 49C95 53 91 54 87 54C86 58 85 61 82 64C78 68 72 71 65 71C61 71 58 70 55 68C46 77 33 80 21 77C12 75 7 70 4 62ZM66 31C70 29 74 29 77 32C73 35 69 35 66 31ZM90 43C92 42 94 43 94 46C94 48 92 49 90 49C88 48 88 45 90 43ZM82 40C84 46 84 52 80 57C79 58 78 57 78 55C80 51 81 46 80 41C80 39 81 39 82 40Z"/></svg></span>';
        move(caption, [{ opacity: 0 }, { opacity: 1 }], 350);
      };
      $('#leave').focus();
      if (first) {
        move(
          $('#felt'),
          [
            { opacity: 0, transform: 'scale(1.04)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          680,
          0,
          'cubic-bezier(.22,.72,.24,1)',
        ).then(showPip);
        move(
          $('#leave'),
          [
            { opacity: 0, transform: 'scale(.88)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          420,
          240,
          'cubic-bezier(.22,.72,.24,1)',
        );
        move(
          $('#sound'),
          [
            { opacity: 0, transform: 'scale(.88)' },
            { opacity: 1, transform: 'scale(1)' },
          ],
          420,
          240,
          'cubic-bezier(.22,.72,.24,1)',
        );
      } else {
        showPip();
        await Promise.all(
          cards.map((el, i) =>
            Promise.all([
              go(el, pile(i), 450),
              el === result ? flip(el, true) : null,
              move(el, [{ opacity: el.style.opacity || 1 }, { opacity: 1 }], 400),
            ]),
          ),
        );
      }
      if (run !== epoch) return;
      result = null;
      pack.replaceChildren();
      size();
      const order = [...posts, null];
      for (let i = order.length - 1; i; i--) {
        let j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      cards = order.map(create);
      if (first) {
        const vis = order.filter((p) => {
          const r = p?.getBoundingClientRect();
          return r && r.top < innerHeight && r.bottom > 0;
        });
        const lastVisDelay = vis.length ? Math.max(...vis.map((p) => posts.indexOf(p) * 48)) : 0;
        await Promise.all(cards.map((el, i) => gather(el, order[i], i, lastVisDelay)));
      } else cards.forEach((el, i) => (el.style.transform = pile(i)));
      if (run !== epoch) return;
      if (motion) {
        const rendered = await shuffleDeck(
          pack,
          cards,
          () => w,
          () => run === epoch && table.open,
        );
        if (run !== epoch) return;
        if (!rendered) {
          foley.card('cut', 0.8);
          await Promise.all(cards.map((el, i) => go(el, pose((i % 2 ? 1 : -1) * w * 0.55, -i, 0), 360)));
          if (run !== epoch) return;
          foley.play('riffle', 0.89);
          await Promise.all(cards.map((el, i) => go(el, pile(i), 200, i * 45)));
        }
        if (run !== epoch) return;
        foley.card('fan', 0.59, 1);
      }
      await Promise.all(
        cards.map((el, i) => {
          if (motion) {
            el.classList.add('dealt');
            el.querySelector('.reverse').style.setProperty('--lag', 0.21 + i * 0.045 + 's');
          }
          const target = spread(i);
          return move(
            el,
            [
              { transform: el.style.transform },
              { transform: target + ' translateY(-4%)', offset: 0.77 },
              { transform: target },
            ],
            630,
            i * 45,
            'cubic-bezier(.2,.64,.33,1)',
          );
        }),
      );
      if (run !== epoch) return;
      state = 'fan';
      cards.forEach((el, i) => {
        el.style.transform = spread(i);
        el.disabled = false;
      });
      if (keyboard) cards[Math.floor(middle)].focus({ preventScroll: true });
    }
    function flip(el, back) {
      const rotate = (angle) => 'perspective(1100px) rotateY(' + angle + 'deg)';
      return Promise.all(
        ['.reverse', '.face'].map((selector, i) => {
          const side = el.querySelector(selector),
            a = i ? -180 : 0;
          // Explicitly switch at edge-on, including on composited WebKit layers.
          const start = { transform: rotate(a), opacity: 1 - i };
          const end = { transform: rotate(a + 180), opacity: i };
          const edge = rotate(a + 90);
          const frames = back
            ? [
                end,
                { transform: edge, opacity: i, offset: 0.499 },
                { transform: edge, opacity: 1 - i, offset: 0.5 },
                start,
              ]
            : [
                start,
                { transform: edge, opacity: 1 - i, offset: 0.367 },
                { transform: edge, opacity: i, offset: 0.368 },
                { transform: rotate(a + 191), opacity: i, offset: 0.78 },
                end,
              ];
          return move(side, frames, back ? 430 : 800, 0, 'ease-in-out');
        }),
      );
    }
    async function pick(el, post) {
      if (state !== 'fan') return;
      const run = epoch;
      trace(null);
      foley.prepare();
      foley.card('flip', 0.78, 1.12);
      state = 'flip';
      result = el;
      caption.textContent = '';
      cards.forEach((c) => {
        c.disabled = true;
        c.style.zIndex = c === el ? 10 : 0;
      });
      const previous = completed();
      const wild = previous === 1 || !post;
      if (wild) el.querySelector('.face').outerHTML = articleFace(null);
      await go(el, pose(0, -w * 0.19, -5, 1.1), 380);
      if (run !== epoch) return;
      if (wild) {
        if (!reduced.matches) {
          foley.play('swell', 0.98, 0.84, 0.065);
          // Charge-up mid point: flash the Jinx doodle face and glitch the card back.
          setTimeout(() => {
            if (run !== epoch) return;
            jinxFlash('flash');
          }, 280);
          const royal = 'sepia(.58) brightness(1.23) saturate(1.45)';
          await move(
            el.querySelector('.reverse'),
            [
              { filter: 'none' },
              { filter: 'brightness(.55) saturate(.7)', offset: 0.4 },
              {
                filter: royal + ' drop-shadow(-4px 0 0 #3ef2ff) drop-shadow(4px 0 0 #ff2a85)',
                offset: 0.45,
              },
              {
                filter: royal + ' drop-shadow(5px 0 0 #ff2a85) drop-shadow(-4px 0 0 #3ef2ff)',
                offset: 0.72,
              },
              { filter: royal },
            ],
            700,
          );
        }
        if (run !== epoch) return;
        table.className = 'royal';
      }
      if (!reduced.matches) {
        foley.card('turn', wild ? 0.64 : 0.83, 1, wild ? 0.2 : 0.277);
        if (!wild) foley.card('tap', 0.39, 0.93, 0.617);
      }
      if (wild) {
        foley.reveal(reduced.matches);
        if (!reduced.matches) {
          setTimeout(() => {
            if (run === epoch) jinxFlash('burst');
          }, 285);
        }
      }
      cards
        .filter((c) => c !== el)
        .forEach((c) => move(c, [{ opacity: 1 }, { opacity: wild ? 0.09 : 0.18 }], 430));
      const revealMotion = wild
        ? move(
            el,
            [
              { transform: el.style.transform },
              { transform: center() + ' scale(1.045)', offset: 0.74 },
              { transform: center() },
            ],
            800,
            0,
            'cubic-bezier(.27,.68,.34,1)',
          )
        : go(el, center(), 780);
      await Promise.all([revealMotion, flip(el, false)]);
      if (run !== epoch) return;
      recordReveal(previous);
      state = 'result';
      el.style.transform = center();
      if (wild) {
        spark();
        showcase(el, reduced);
        move($('#halo'), [{ filter: 'brightness(2.4)' }, { filter: 'brightness(1)' }], 980);
        move(
          el.querySelector('.face'),
          [
            { boxShadow: '0 0 0 2px #ffecae,0 0 78px #ffda85' },
            { boxShadow: '0 0 0 1px #ffecae77,0 0 27px #ffb34799' },
          ],
          1100,
        );
      }
      caption.textContent = wild ? 'JOKER' : '';
      el.setAttribute('aria-label', wild ? 'Joker' : post.querySelector('h2').textContent.trim());
      read.querySelector('span').textContent = wild ? '阅读隐藏篇' : '阅读全文';
      read.setAttribute(
        'aria-label',
        wild ? '阅读隐藏文章《血之哀》' : '阅读全文 · ' + post.querySelector('h2').textContent.trim(),
      );
      read.href = wild ? '#secret' : post.querySelector('a').href;
      read.onclick = wild
        ? (e) => {
            e.preventDefault();
            secret.hidden = false;
            $('#back').focus();
          }
        : null;
      actions.hidden = false;
      move(
        actions,
        [
          { opacity: 0, transform: 'translateY(9px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        360,
      );
      move(
        caption,
        [
          { opacity: 0, transform: 'translateY(-25%)' },
          { opacity: 1, transform: 'translateY(-50%)' },
        ],
        540,
      );
      read.focus({ preventScroll: true });
    }
    $('#back').onclick = () => {
      secret.hidden = true;
      read.focus();
    };
    function dealFailed(error) {
      console.error('card deal failed', error);
      ++epoch;
      state = 'idle';
      try { if (table.open) table.close(); } catch {}
    }
    function runDeal(first) {
      deal(first).catch(dealFailed);
    }
    $('#again').onclick = (e) => {
      keyboard = e.detail === 0;
      runDeal(false);
    };
    const draw = $('#draw');
    draw.addEventListener('pointerenter', warm, { once: true });
    draw.addEventListener('focus', warm, { once: true });
    draw.addEventListener('touchstart', warm, { once: true, passive: true });
    draw.hidden = false;
    draw.onclick = (e) => {
      keyboard = e.detail === 0;
      warm();
      table.showModal();
      runDeal(true);
    };
    // Return to the same articles and scroll position, even on an interrupted deal.
    async function dismiss(event) {
      event.preventDefault();
      if (state === 'leaving' || !table.open) return;
      result?.stopShowcase?.();
      const gatherCards = (state === 'fan' || state === 'result') && secret.hidden;
      ++epoch;
      state = 'leaving';
      drag = null;
      foley.stop();
      if (reduced.matches) {
        table.close();
        return;
      }
      for (const el of [caption, actions]) {
        el.getAnimations().forEach((a) => a.cancel());
        el.style.removeProperty('opacity');
      }
      table.classList.add('leaving');
      cards.forEach((el) => (el.disabled = true));
      const fade = (el, duration, delay = 0) =>
        el
          .animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], {
            duration,
            delay,
            fill: 'forwards',
            easing: 'cubic-bezier(.22,.61,.36,1)',
          })
          .finished.catch(() => {});
      // If the Joker halo is up, fade it and any lingering doodles with the table.
      if (table.classList.contains('royal')) fade($('#halo'), 420, 40);
      $('#jinx-echo')?.classList.remove('flash', 'burst');
      if (gatherCards) {
        foley.card('cut', 0.46, 0.83, 0.055);
        await Promise.all(
          cards.map((el, i) => {
            const delay = Math.abs(middle - i) * 16;
            if (el === result) flip(el, true);
            return move(
              el,
              [
                { transform: el.style.transform, opacity: getComputedStyle(el).opacity },
                { transform: pile(i), opacity: 1 },
              ],
              el === result ? 460 : 340,
              delay,
              'cubic-bezier(.22,.78,.24,1)',
            );
          }),
        );
        if (!table.open) return;
        foley.card('flip', 0.4, 1.1);
        await Promise.all(
          cards.map((el, i) =>
            move(
              el,
              [
                { transform: pile(i), opacity: 1 },
                { transform: pose(0, -i * 0.5 - 6, 0, 0.84, 85), opacity: 0 },
              ],
              230,
              i * 8,
              'cubic-bezier(.38,.04,.64,1)',
            ),
          ),
        );
      }
      const returns = [];
      for (const post of posts) {
        const hidden = post.style.visibility === 'hidden';
        post.style.visibility = '';
        if (!hidden || !gatherCards) continue;
        const r = post.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) continue;
        const x = innerWidth / 2 - r.x - r.width / 2,
          y = innerHeight / 2 - r.y - r.height / 2;
        returns.push(
          post
            .animate(
              [
                {
                  opacity: 0,
                  transform:
                    'translate(' +
                    x +
                    'px,' +
                    y +
                    'px) perspective(900px) rotateY(-72deg) scale(' +
                    w / r.width +
                    ',.88)',
                },
                { opacity: 1, transform: 'translateY(-4px) scale(1.005)', offset: 0.78 },
                { opacity: 1, transform: 'none' },
              ],
              {
                duration: 440,
                delay: 45 + returns.length * 28,
                fill: 'backwards',
                easing: 'cubic-bezier(.2,.76,.24,1)',
              },
            )
            .finished.catch(() => {}),
        );
      }
      await Promise.all([fade(table, gatherCards ? 360 : 220, gatherCards ? 30 : 0), ...returns]);
      if (table.open) table.close();
    }
    $('#leave').form.onsubmit = dismiss;
    table.oncancel = dismiss;
    table.onclose = () => {
      result?.stopShowcase?.();
      foley.stop();
      drag = null;
      traced = null;
      epoch++;
      state = 'idle';
      pack.replaceChildren();
      cards = [];
      table.className = '';
      result = null;
      const halo = $('#halo');
      halo.classList.remove('crowned');
      halo.querySelectorAll(':scope > i, :scope > .shard, :scope > .jinx-doodle').forEach((n) => n.remove());
      $('#jinx-echo')?.classList.remove('flash', 'burst');
      for (const el of [table, halo, caption, actions, $('#felt'), $('#leave'), $('#sound')]) {
        el?.getAnimations().forEach((a) => a.cancel());
      }
      for (const el of [$('#felt'), $('#leave'), $('#sound')]) {
        el.style.removeProperty('opacity');
        el.style.removeProperty('transform');
      }
      posts.forEach((c) => (c.style.visibility = ''));
      table.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    };
    new ResizeObserver(() => {
      if (!table.open) return;
      size();
      if (state === 'fan' || state === 'result')
        cards.forEach((el, i) => (el.style.transform = el === result ? center() : spread(i)));
    }).observe(table);
  })();
})();
