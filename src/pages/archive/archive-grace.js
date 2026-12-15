window.createArchiveGrace = function (readBookmark, resumeBook) {
  const $ = (s) => document.querySelector(s),
    root = document.documentElement,
    reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const wick = document.createElement('button');
  wick.id = 'wick';
  wick.innerHTML = '<canvas width="1120" height="600"></canvas><span>触碰赐福</span>';
  wick.type = 'button';
  wick.setAttribute('aria-haspopup', 'dialog');
  wick.setAttribute('aria-controls', 'rest');
  document.body.insertAdjacentHTML(
    'beforeend',
    `<canvas id="afterglow" hidden></canvas><div id="legend" role="status"></div>
<dialog id="rest" aria-label="赐福菜单"><header class="rest-head">
<svg viewBox="0 0 64 74" fill="none" stroke="currentColor" aria-hidden="true">
<g stroke-width=".65"><circle cx="32" cy="35" r="25" opacity=".48" stroke-dasharray="59 8 28 5"/><circle cx="32" cy="35" r="22" opacity=".3"/>
<path d="M32 1V73M2 35H62M11 14L53 56M11 56L53 14" opacity=".38"/>
<path d="M32 4l2 5-2 6-2-6zM32 56l2 5-2 6-2-6z" fill="currentColor"/>
<ellipse cx="32" cy="49" rx="17" ry="3"/><ellipse cx="32" cy="49" rx="12" ry="1.6"/>
<path d="M32 48C14 35 39 30 36 16C46 31 30 35 32 48Z" fill="currentColor" fill-opacity=".78"/>
<path d="M30 46Q25 37 35 28M35 46Q47 36 41 26M26 43Q18 34 29 26"/></g></svg>
<div><h2>书房赐福</h2><div class="rest-phase"></div></div></header>
<div class="rest-rule"></div>
<button id="home">在赐福休息<small>返回展馆总览</small></button>
<button id="memory">回忆<small></small></button>
<button id="time">消磨时间<small></small></button>
<button id="leave">离去</button>
<div class="rest-rule"></div>
<footer><kbd>↑</kbd><kbd>↓</kbd>选择 <kbd>Enter</kbd>确认 <kbd>Esc</kbd>离去</footer></dialog>`,
  );
  const menu = $('#rest'),
    fx = $('#afterglow'),
    legend = $('#legend'),
    ctx = wick.firstChild.getContext('2d'),
    f = fx.getContext('2d');
  let used = false,
    start = null,
    endTimer = 0,
    mark,
    cue;
  function sound() {
    if (reduced.matches) return;
    cue ??= new Audio('/assets/grace-v1/lightfall.mp3');
    cue.currentTime = 0;
    cue.play().catch(() => {}); // Playback restrictions must not block discovery.
  }
  wick.onclick = () => {
    if (!used) return play();
    if (start !== null) return;
    mark = readBookmark();
    const book = [...window.ARCHIVE_DATA.books, ...window.ARCHIVE_DATA.thoughts].find(
      (b) => b.id === mark?.id,
    );
    $('#memory').disabled = !book;
    $('#memory small').textContent = book ? '继续读《' + book.title + '》' : '尚无阅读记录';
    $('#time small').textContent = root.classList.contains('dark') ? '等到早晨' : '等到夜晚';
    $('.rest-phase').textContent = root.classList.contains('dark') ? '夜晚' : '白昼';
    menu.showModal();
    $('#home').focus({ preventScroll: true });
  };
  menu.addEventListener('keydown', (e) => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const choices = [...menu.querySelectorAll('button:enabled')];
    const i = choices.indexOf(document.activeElement);
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? choices.length - 1
          : (i + (e.key === 'ArrowUp' ? -1 : 1) + choices.length) % choices.length;
    choices[next].focus({ preventScroll: true });
  });
  menu.addEventListener('pointermove', (e) => {
    const button = e.target.closest('button:enabled');
    if (button && e.pointerType === 'mouse' && document.activeElement !== button)
      button.focus({ preventScroll: true });
  });
  menu.addEventListener('click', (e) => {
    if (e.target !== menu) return;
    const r = menu.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      menu.close();
  });
  $('#memory').onclick = () => {
    menu.close();
    resumeBook(mark);
  };
  $('#home').onclick = () => {
    menu.close();
    $('#archive-back').click();
  };
  $('#time').onclick = () => {
    menu.close();
    const toggle = $('#theme-toggle'),
      dark = root.classList.contains('dark');
    // The site cycles through system, light and dark.
    toggle.click();
    if (root.classList.contains('dark') === dark) toggle.click();
  };
  $('#leave').onclick = () => menu.close();
  function play() {
    if (start !== null) return;
    used = true;
    start = performance.now();
    wick.classList.add('used');
    wick.lastChild.textContent = '在赐福休息';
    document.body.classList.add('lit');
    legend.innerHTML = '发现赐福<small>LOST GRACE DISCOVERED</small>';
    fx.hidden = false;
    size();
    sound();
    // The timeline is rAF-driven; a throttled or paused frame loop must not
    // leave the page dimmed with no way into the menu.
    clearTimeout(endTimer);
    endTimer = setTimeout(end, reduced.matches ? 2100 : 4700);
    schedule();
  }
  function end() {
    clearTimeout(endTimer);
    endTimer = 0;
    fx.hidden = true;
    fx.width = 1;
    start = null;
    legend.replaceChildren();
    legend.style.opacity = 0;
    document.body.classList.remove('lit');
  }
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && start !== null) {
      end();
      cue?.pause();
    }
  });
  function size() {
    if (start === null) return;
    fx.width = innerWidth;
    fx.height = innerHeight;
  }
  addEventListener('resize', size);
  const { sin, cos, PI } = Math,
    tau = PI * 2,
    rand = Math.random;
  const seeds = Array.from({ length: 780 }, () => [rand(), rand(), rand(), rand(), rand()]);
  const light = document.createElement('canvas');
  light.width = light.height = 128;
  const l = light.getContext('2d'),
    grad = l.createRadialGradient(64, 64, 0, 64, 64, 64);
  ['#fffde2', '#ffea93aa', '#ffc84350', '#ed981619', '#bc740000'].forEach((v, i) =>
    grad.addColorStop([0, 0.07, 0.23, 0.52, 1][i], v),
  );
  l.fillStyle = grad;
  l.fillRect(0, 0, 128, 128);
  function glow(c, x, y, w, h, a) {
    c.globalAlpha = Math.max(0, Math.min(1, a));
    c.drawImage(light, x - w, y - h, w * 2, h * 2);
  }
  // Soft density stamps keep illumination separate from airborne grains.
  function stamp(rgb) {
    const s = document.createElement('canvas');
    s.width = s.height = 96;
    const g = s.getContext('2d'),
      a = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (let i = 0; i <= 24; i++)
      a.addColorStop(i / 24, 'rgba(' + rgb + ',' + (i === 24 ? 0 : Math.exp((-i * i) / 78)) + ')');
    g.fillStyle = a;
    g.fillRect(0, 0, 96, 96);
    return s;
  }
  const umber = stamp('97,63,20'),
    ochre = stamp('185,113,9'),
    gold = stamp('255,201,60'),
    ivory = stamp('255,255,225');
  function dab(img, x, y, w, h, k) {
    if (k < 0.005) return;
    ctx.globalAlpha = clamp(k);
    ctx.drawImage(img, x - w, y - h, w * 2, h * 2);
  }
  // A shallow relief of ash, lit on the edges facing the centre.
  const ash = document.createElement('canvas');
  ash.width = 400;
  ash.height = 100;
  {
    const c = ash.getContext('2d');
    c.setTransform(4, 0, 0, 4, 200, 72);
    for (let i = 0; i < 760; i++) {
      const [a, b, d, e, m] = seeds[i],
        x = (a - b) * 37,
        z = i / 760;
      const y = (z - 0.5) * 7 - 9 * Math.exp((-x * x) / 285) * (1 - 0.72 * z * z) + 2 * (d - 0.5);
      c.fillStyle = ['#493927', '#806945', '#b79b63', '#665338', '#ded1a0'][Math.floor(5 * e)];
      c.beginPath();
      c.ellipse(x, y, 0.22 + m * 2, 0.24 + d * 0.7, x * 0.011 + 0.48 * (e - 0.5), 0, tau);
      c.fill();
      c.fillStyle = 'rgba(255,236,157,' + (0.3 + 0.6 * m) + ')';
      c.fillRect(x - m, y - d * 0.8, 1.6 * m, 0.38);
    }
  }
  function shrine(t, age) {
    const c = ctx,
      night = root.classList.contains('dark'),
      mobile = innerWidth <= 760;
    const gather = 1 - clamp(age / 0.55),
      p = clamp((age - 0.24) / 0.98),
      lit = p * p * (3 - 2 * p);
    const pulse = Math.exp(-((age - 0.5) ** 2) / 0.09),
      breathe = 0.91 + 0.08 * sin(2.1 * t) + 0.04 * sin(t * 4.7);
    c.setTransform(2, 0, 0, 2, 560, 500);
    c.clearRect(-280, -250, 560, 300);
    c.globalCompositeOperation = 'source-over';
    dab(umber, 1, 1, 102, 11, 0.68);
    if (!night) dab(umber, 0, -26, 111 + lit * 43, 108 + lit * 27, 0.23 + 0.12 * lit);
    c.globalAlpha = 1;
    c.drawImage(ash, -50, -18, 100, 25);
    if (night) c.globalCompositeOperation = 'lighter';
    dab(gold, 0, -9, 96, 49, night ? 0.24 : 0.36 + 0.3 * lit);
    dab(ivory, 0, -8, 43, 6, night ? 0.28 : 0.66);
    dab(gold, 0, -30, 163, 153, 0.11 + 0.15 * lit + pulse);
    function grain(x, y, r, k, angle) {
      if (k < 0.025) return;
      if (r > 1.05) dab(gold, x, y, 6 * r, 7 * r, 0.34 * k);
      c.globalAlpha = clamp(k);
      c.fillStyle = night ? '#ffe6a3' : r > 0.94 ? '#fffacb' : '#a57422';
      c.beginPath();
      c.ellipse(x, y, 0.43 * r, r, angle, 0, tau);
      c.fill();
    }
    if (gather > 0) {
      const reach = (mobile ? 91 : 210) * gather;
      // A broken current of dust, narrowing as it falls into the light.
      for (let i = 0; i < 540; i++) {
        const [a, b, d, e, m] = seeds[i],
          u = (a + 1 - ((t * (0.075 + 0.09 * e)) % 1)) % 1;
        const w = (b + d - 1) * (6 + u * 56),
          phase = 7 * u - t * 0.7;
        const x = -(0.23 * u + 0.77 * u * u) * reach + w + u * (9 * sin(phase) + 6 * sin(phase * 2.7));
        const y = -16 - gather * (169 * u + u * w * 0.49 + 7 * sin(phase) * u);
        const k = gather * (1 - u ** 3) * (0.52 + 0.48 * sin(phase * 3 + e * 26)) * (0.3 + 0.7 * m);
        if (i % 6 === 0) dab(night ? gold : ochre, x, y, 18, 24, k * 0.12);
        grain(x, y, 0.42 + 1.28 * m ** 5, k, -0.16 - u * 0.9);
      }
    }
    // Radiance follows a moving spine. The tip trails the base.
    const height = (27 + lit * 72) * breathe + 12 * pulse;
    const bend = (u) =>
      u * (8 * sin(5 * u - 1.5 * t) + 5 * sin(8 * u - 2 * t) + 12 * u) * (0.35 + 0.65 * lit);
    for (let layer = 0; layer < 3; layer++) {
      for (let j = 0; j < 75; j++) {
        const u = j / 75,
          y = -9 - u * height,
          x = bend(u);
        const w = (0.8 + sin(PI * u) ** 0.8 * 5) * (1 - 0.53 * u) * (0.54 + 0.49 * lit);
        const k = (1 - u ** 3) * (0.83 + 0.17 * sin(14 * u - t * 5));
        if (!layer)
          dab(night ? gold : ochre, x, y, 5 * w + 5, 15, k * (night ? 0.034 : 0.054 + 0.053 * lit));
        if (layer === 1) dab(gold, x, y, 2.9 * w, 8, k * (night ? 0.16 : 0.26));
        if (layer === 2) dab(ivory, x, y, w * 1.23, 6, k * (night ? 0.42 : 0.79));
      }
    }
    for (let i = 0; i < 320; i++) {
      const [a, b, d, e, m] = seeds[i],
        u = (a + t * (0.23 + 0.27 * b)) % 1;
      const x = bend(u) + (d - 0.5) * sin(PI * u) * 17 * sin(6 * u + t + e * 6);
      dab(m > 0.5 ? ivory : gold, x, -9 - u * height, 0.7 + 1.6 * m, 2 + 4 * e, 0.46 * sin(PI * u));
    }
    if (lit > 0) {
      // Shallow orbital drifts break into fragments before completing a turn.
      for (let i = 0; i < 430; i++) {
        const [a, b, d, e, m] = seeds[i],
          q = i % 3,
          theta = t * (0.49 + 0.15 * q) + a * tau;
        const r = (24 + q * 10 + 3 * sin(theta * 3 + t) + 5 * (b - d)) * lit;
        const x = r * cos(theta),
          y = -6 + r * 0.19 * sin(theta) + 2 * (b - d) + 2 * sin(2 * theta + q);
        const k = lit * (0.48 + 0.47 * sin(theta * 2 + t + q * 2.1)) * (0.38 + 0.62 * e);
        dab(night ? gold : ochre, x, y, 6, 3, k * (night ? 0.066 : 0.16));
        dab(ivory, x, y, 1 + 4 * m, 1.2, k * (night ? 0.39 : 0.77));
      }
      for (let i = 0; i < 300; i++) {
        const [a, b, d, e, m] = seeds[i],
          u = (a + t * (0.09 + 0.16 * b)) % 1;
        const x = (b + d - 1) * (32 + u * 65) + sin(8 * u + e * 6 - t) * u * 16;
        const y = -9 - u * (68 + 125 * e);
        grain(
          x,
          y,
          0.43 + 1.33 * m ** 5,
          lit * sin(PI * u) ** 0.65 * (0.53 + 0.45 * sin(t * 3 + e * 43)),
          0.42 * sin(t + 8 * d),
        );
      }
    }
    c.globalAlpha = 1;
  }
  const clamp = (x) => Math.max(0, Math.min(1, x));
  function burst(t) {
    const r = wick.getBoundingClientRect(),
      x = r.left + r.width / 2,
      y = r.bottom - 8,
      w = fx.width,
      h = fx.height;
    const fade = clamp(t * 3) * clamp((4.4 - t) / 1.15);
    legend.style.opacity = clamp((t - 0.53) * 2.6) * clamp((3.75 - t) * 1.6);
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.clearRect(0, 0, w, h);
    f.globalCompositeOperation = 'source-over';
    f.fillStyle = '#060705';
    f.globalAlpha = 0.69 * fade;
    f.fillRect(0, 0, w, h);
    f.translate(x, y);
    f.globalCompositeOperation = 'lighter';
    glow(f, 0, -35, 238, 235, 0.7 * fade);
    if (reduced.matches) return;
    const flash = Math.exp(-Math.pow((t - 0.48) * 5, 2));
    glow(f, 0, -15, w * 0.72, 30, flash);
    glow(f, 0, -17, 86, h * 0.9, flash * 0.8);
    const R = Math.hypot(w, h);
    for (let i = 0; i < 50; i++) {
      const [a, b, d, e] = seeds[i],
        u = clamp((t - 0.28 - 0.4 * d) / (1.25 + b * 1.8));
      if (!u || u === 1) continue;
      f.beginPath();
      for (let j = 0; j <= 52; j++) {
        const q = j / 52,
          v = u * (0.7 + 0.3 * q),
          theta = a * 6.28 + v * 1.7 + q * 1.1,
          rad = R * (1 - (1 - v) ** 2) * (0.24 + b * 0.61);
        f.lineTo(rad * cos(theta), rad * sin(theta) * (0.16 + e * 0.35) - v * v * h * 0.5 - 10);
      }
      f.strokeStyle = '#ffdb79';
      f.lineWidth = 0.32 + d;
      f.globalAlpha = 0.33 * (1 - u) ** 2;
      f.stroke();
    }
    for (const [a, b, d, e, m] of seeds) {
      const u = clamp((t - 0.32 - 0.58 * m * m) / (2 + 2.4 * d));
      if (!u || u === 1) continue;
      const theta = a * tau + 0.6 * u,
        rad = R * (1 - (1 - u) ** 3) * (0.04 + 0.76 * b * b);
      const X = cos(theta) * rad,
        Y = sin(theta) * rad * 0.46 - 12 - u * h * e * 0.94;
      const alpha = fade * clamp(u * 20) * (1 - u) * (0.65 + 0.35 * sin(t * 9 + e * 33));
      glow(f, X, Y, 4 + d * 14, 5 + d * 15, alpha * 0.76);
      f.fillStyle = '#ffe593';
      f.globalAlpha = alpha;
      f.beginPath();
      f.ellipse(X, Y, 0.5 + 1.2 * d, 1 + m * 3, theta + t * e * 5, 0, tau);
      f.fill();
    }
  }
  let last = -100,
    raf = 0,
    visible = false;
  function schedule() {
    if (!raf && visible && !document.hidden && !$('#reader-dialog[open]'))
      raf = requestAnimationFrame(frame);
  }
  function sync() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!visible || document.hidden || $('#reader-dialog[open]')) {
      if (start !== null) end();
      cue?.pause();
      if (!wick.offsetWidth) menu.close();
      return;
    }
    last = -100;
    schedule();
  }
  function frame(now) {
    raf = 0;
    if (start !== null) {
      const elapsed = (now - start) / 1000;
      if (elapsed >= (reduced.matches ? 1.9 : 4.4)) end();
      else burst(reduced.matches ? 1 : elapsed);
    }
    if (now - last >= 30) {
      last = now;
      const age = !used ? 0 : start === null || reduced.matches ? 5 : Math.max(0, now - start) / 1000;
      shrine(reduced.matches ? 1 : now / 1000, age);
    }
    if (start !== null || !reduced.matches) schedule();
  }
  new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting;
    sync();
  }).observe(wick);
  new MutationObserver(sync).observe($('#reader-dialog'), {
    attributes: true,
    attributeFilter: ['open'],
  });
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  return wick;
};
