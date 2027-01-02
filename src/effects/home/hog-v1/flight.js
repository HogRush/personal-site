(() => {
  const cover = document.querySelector('#takeoff');
  if (!cover?.open) return;
  cover.append(cover.querySelector('template').content);
  const rider = cover.querySelector('#rider'),
    pop = cover.querySelector('#rush'),
    skip = cover.querySelector('#flightControl');
  const [paper, trail] = cover.querySelectorAll('canvas'),
    g = paper.getContext('2d'),
    c = trail.getContext('2d');
  let W, H, B, w, h, frame, start, field, pixels, ink, lo, hi;
  let dark = false, rim = [], stars = [];
  function syncPalette() {
    // The paper theme is the source of truth. Some fresh incognito profiles report
    // a light OS while the stale class briefly disagrees; require both signals so the
    // opening can never paint dark paper over a light page.
    const root = document.documentElement;
    dark = !!root?.classList.contains('dark') && matchMedia('(prefers-color-scheme: dark)').matches;
    rim = dark ? [0xffadcfff, 0xff4aa0ea, 0xff385fa3, 0xff345581]
               : [0xff18202a, 0xff72ccff, 0xff2645f3, 0xff3855ef];
    stars = dark ? ['#ffd48c', '#e59960', '#fcebd2', '#98b8cf']
                 : ['#ffc429', '#ff693e', '#fff9da', '#79b9db'];
  }
  let curtainProgress = 0, trailCleared = false;
  const clamp = (t) => Math.max(0, Math.min(1, t)),
    smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t)),
    mix = (a, b, t) => a + (b - a) * t;
  async function prepare() {
    syncPalette();
    W = innerWidth;
    H = innerHeight;
    B = Math.min(W * 0.91, H * 1.02, Math.max(W * 0.54, 560));
    rider.style.width = B + 'px';
    const scale = Math.min(1.5, Math.sqrt(680000 / W / H));
    w = paper.width = Math.ceil(W * scale);
    h = paper.height = Math.ceil(H * scale);
    const d = Math.min(devicePixelRatio, 2);
    trail.width = W * d;
    trail.height = H * d;
    c.setTransform(d, 0, 0, d, 0, 0);
    field = new Float32Array(w * h);
    pixels = g.createImageData(w, h);
    ink = new Uint32Array(pixels.data.buffer);
    const colors = new Uint32Array(w * h),
      dots = new Uint8Array(w * h);
    lo = 0;
    hi = 0;
    const unit = Math.min(w, h);
    // A diagonal shares the same halftone contribution. Keep JS double
    // precision here so threshold pixels and the random sequence stay exact.
    const dot = n => ((n / scale) % 7 - 3.5) ** 2;
    const shift = 7 * Math.ceil(h / scale);
    const rising = Float64Array.from({ length: w + h }, (_, i) => dot(i));
    const falling = Float64Array.from({ length: w + h }, (_, i) => dot(i - h + shift));
    for (let y = 0; y < h; y++) {
      const dy2 = (y - h * 0.73) ** 2;
      for (let x = 0; x < w; x++) {
        const i = y * w + x,
          v = Math.floor(Math.random() * 10);
        colors[i] = dark
          ? 0xff171518 + (Math.floor(v * .6 + 10 * (1 - y / h) * (x / w)) * 65793)
          : 0xffd6e1eb + v * 65793;
        dots[i] = rising[x + y] + falling[x - y + h] < 7;
        field[i] = Math.sqrt((x - w * 0.19) ** 2 + dy2);
      }
    }
    const column = new Uint32Array(w), weight = new Float64Array(w);
    // Layered noise displaces the advancing paper edge at several scales.
    for (let size = unit * 0.23; size >= 1.5; size *= 0.49) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (!cover.open) return;
      const cols = Math.ceil(w / size) + 2,
        grid = Float32Array.from(
          { length: cols * (Math.ceil(h / size) + 2) },
          () => Math.random() - 0.5,
        );
      for (let x = 0; x < w; x++) {
        column[x] = Math.floor(x / size);
        weight[x] = smooth((x / size) % 1);
      }
      for (let y = 0; y < h; y++) {
        const row = Math.floor(y / size) * cols,
          b = smooth((y / size) % 1);
        for (let x = 0; x < w; x++) {
          const a = weight[x], i = row + column[x];
          field[y * w + x] +=
            size *
            1.01 *
            mix(mix(grid[i], grid[i + 1], a), mix(grid[i + cols], grid[i + cols + 1], a), b);
        }
      }
    }
    for (let i = 0; i < field.length; i++) {
      lo = Math.min(lo, field[i]);
      hi = Math.max(hi, field[i]);
    }
    field.base = colors;
    field.dots = dots;
  }
  function burn(u) {
    const r = mix(lo - 38, hi + 5, u),
      b = Math.max(1, w / W);
    const { base, dots } = field;
    for (let i = 0; i < ink.length; i++) {
      const v = (field[i] - r) / b;
      ink[i] =
        v < 0
          ? 0
          : v < 2.4
            ? rim[0]
            : v < 5
              ? rim[1]
              : v < 8
                ? rim[2]
                : v < 24 && dots[i]
                  ? rim[3]
                  : base[i];
    }
    g.putImageData(pixels, 0, 0);
  }
  function pose(t) {
    const a = 1 - clamp(t / 1.08),
      b = clamp((t - 1.79) / 1.09),
      float = Math.sin(t * 5);
    const x = W * (0.46 + 0.067 * (t - 1.16) - a * a * 0.96 + b * b * 1.1),
      y = H * (0.53 + 0.59 * a * a - 0.91 * b * b) + B * 0.021 * float;
    const angle = -0.31 - 0.24 * a + 0.09 * float - 0.33 * b,
      k = 1 - 0.42 * a * a + 0.045 * float + 0.16 * b;
    return {
      x,
      y,
      angle,
      k,
      tx: x + B * k * (-0.456 * Math.cos(angle) - 0.145 * Math.sin(angle)),
      ty: y + B * k * (-0.456 * Math.sin(angle) + 0.145 * Math.cos(angle)),
    };
  }
  function sparks(t, opacity) {
    c.clearRect(0, 0, W, H);
    const n = Math.floor(t * 58);
    for (let i = Math.max(0, n - 57); i <= n; i++) {
      const age = t - i / 58,
        p = pose(i / 58),
        seed = Math.sin(i * 34.9),
        s = B * (0.008 + 0.018 * Math.abs(seed)) * (1 - age ** 2);
      c.save();
      c.translate(
        p.tx - B * (0.04 + age * (0.53 + seed * 0.18)),
        p.ty + B * (age * (0.24 + 0.36 * Math.cos(i * 9)) + 0.046 * seed),
      );
      c.rotate(seed + age * 4);
      c.globalAlpha = opacity * clamp((1 - age) * 3);
      c.lineJoin = 'round';
      c.lineWidth = s * 0.14;
      c.strokeStyle = '#251913';
      c.fillStyle = stars[i % 4];
      c.beginPath();
      if (i % 5 === 0) {
        c.roundRect(-s, -s, 2 * s, 2 * s, s * 0.45);
        c.fill();
        c.stroke();
        const index = (i / 5) % 5;
        if (!drawGlyph(c, index, s * 1.45, s * 0.5)) {
          // 离屏画布不可用时退回逐帧排版，效果一致只是更慢。
          c.fillStyle = '#251913';
          c.font = 'bold ' + s * 1.45 + 'px system-ui';
          c.textAlign = 'center';
          c.fillText(GLYPHS[index], 0, s * 0.5);
        }
      } else {
        const count = i % 3 ? 4 : 5;
        for (let j = 0; j < count * 2; j++) {
          const r = j % 2 ? s * 0.32 : s;
          c.lineTo(Math.cos((j * Math.PI) / count) * r, Math.sin((j * Math.PI) / count) * r);
        }
        c.closePath();
        c.fill();
        c.stroke();
      }
      c.restore();
    }
  }
  // 星火贴纸里的图标字符只排版一次：预渲染到离屏画布，逐帧 drawImage。
  const GLYPHS = ['✦', 'H', '↗', '♥', '✎'];
  const glyphSprites = (() => {
    try {
      return GLYPHS.map((text) => {
        const glyph = document.createElement('canvas');
        glyph.width = glyph.height = 128;
        const x = glyph.getContext('2d');
        x.font = 'bold 64px system-ui';
        x.textAlign = 'center';
        x.fillStyle = '#251913';
        // 基线落在 (64, 96)，与原先 fillText(text, 0, s * 0.5) 的落点一致。
        x.fillText(text, 64, 96);
        return glyph;
      });
    } catch {
      return null;
    }
  })();
  function drawGlyph(ctx, index, size, baseline) {
    const sprite = glyphSprites?.[index];
    if (!sprite) return false;
    const scale = size / 64;
    ctx.drawImage(sprite, -64 * scale, baseline - 96 * scale, 128 * scale, 128 * scale);
    return true;
  }
  // 时间线：场景秒 ↔ 墙钟毫秒。入场与离场按 travelSpeed 加速，
  // 1.08–1.79 的悬停保持原速（原设计约束），总长固定 2400ms。
  const hoverFrom = 1.08,
    hoverTo = 1.79,
    sceneEnd = 3.55,
    durationMs = 2400,
    hoverWallMs = (hoverTo - hoverFrom) * 1000,
    travelSpeed = (hoverFrom + sceneEnd - hoverTo) / ((durationMs - hoverWallMs) / 1000),
    entryMs = (hoverFrom / travelSpeed) * 1000,
    exitStartMs = entryMs + hoverWallMs,
    curtainStartMs = wallAtScene(1.24),
    curtainEndMs = durationMs - 350,
    trailFadeMs = curtainEndMs - 65,
    trailEndMs = durationMs - 120;
  function wallAtScene(t) {
    if (t <= hoverFrom) return (t / travelSpeed) * 1000;
    if (t <= hoverTo) return entryMs + (t - hoverFrom) * 1000;
    return exitStartMs + ((t - hoverTo) / travelSpeed) * 1000;
  }
  function sceneTime(elapsed) {
    if (elapsed < entryMs) return (elapsed / 1000) * travelSpeed;
    if (elapsed < exitStartMs) return hoverFrom + (elapsed - entryMs) / 1000;
    return hoverTo + ((elapsed - exitStartMs) / 1000) * travelSpeed;
  }
  const bones = ['mass', 'muscles', 'hindShin', 'foreShin', 'offLegs'].map((id) =>
    rider.querySelector('#' + id),
  );
  function brace(t) {
    const load =
      Math.sin(6 * t - 0.7) * 10 +
      18 * Math.exp(-(((t - 0.93) / 0.21) ** 2)) -
      17 * smooth((t - 1.73) / 0.42);
    const lean = Math.sin(5 * t) * 9 + 22 * smooth((t - 1.69) / 0.49);
    const tilt = 1.4 * Math.sin(5 * t - 0.6) - 2 * smooth((t - 1.83) / 0.55);
    const body = 'translate(' + lean + ' ' + load + ') rotate(' + tilt + ' 650 590)';
    bones[0].setAttribute('transform', body);
    bones[1].setAttribute('transform', body);
    // Shear the shanks about the pasterns, leaving the hoof contacts fixed.
    function bend(el, anchor, length, lift, shift) {
      el.setAttribute(
        'transform',
        'matrix(1 0 ' +
          -shift / length +
          ' ' +
          (1 - lift / length) +
          ' ' +
          (anchor * shift) / length +
          ' ' +
          (anchor * lift) / length +
          ')',
      );
    }
    bend(bones[2], 765, 127, load - tilt * 6, lean);
    bend(bones[3], 694, 118, load + tilt * 4, lean);
    bend(bones[4], 696, 155, load, lean);
  }
  function draw(now) {
    try {
      if (!cover.open) return;
      start ??= now;
      const elapsed = now - start;
      const finished = elapsed >= durationMs;
      const t = finished ? sceneEnd : sceneTime(elapsed);
      brace(t);
      const { x, y, angle, k } = pose(t);
      rider.style.opacity = 1;
      rider.style.transform =
        'translate(' +
        x +
        'px,' +
        y +
        'px) translate(-50%,-50%) rotate(' +
        angle +
        'rad) scale(' +
        k +
        ')';
      const u = clamp((t - 0.78) / 0.26);
      pop.style.transform =
        'rotate(11deg) scale(' +
        (1 - Math.pow(1 - u, 3) * Math.cos(6 * u)) * (1 - smooth((t - 1.63) / 0.19)) +
        ')';
      const opacity = 1 - smooth((elapsed - trailFadeMs) / (trailEndMs - trailFadeMs));
      if (opacity > 0) {
        sparks(t, opacity);
      } else if (!trailCleared) {
        c.clearRect(0, 0, W, H);
        trailCleared = true;
      }
      if (elapsed >= curtainStartMs && curtainProgress < 1) {
        // Keep the same paper edge and sweep curve but paint the last pixels earlier.
        curtainProgress = clamp((elapsed - curtainStartMs) / (curtainEndMs - curtainStartMs)) ** 1.36;
        burn(curtainProgress);
      }
      // 纸面揭完后按钮先退场，别让它继续浮在已经可读的页面上。
      if (elapsed >= curtainEndMs) skip?.classList.add('is-gone');
      // Let the browser present the completed frame before releasing the overlay.
      frame = requestAnimationFrame(finished ? end : draw);
    } catch {
      // 任何绘制异常只降级为「关掉开场」，不影响首页其他功能。
      end();
    }
  }
  function end() {
    if (cover.open) cover.close();
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const scope = new AbortController();
  const { signal } = scope;
  cover.addEventListener(
    'close',
    () => {
      scope.abort();
      cancelAnimationFrame(frame);
      paper.width = trail.width = 0;
      field = pixels = ink = null;
    },
    { once: true },
  );
  cover.addEventListener('wheel', (e) => e.preventDefault(), { passive: false, signal });
  cover.addEventListener(
    'keydown',
    (e) => {
      if (['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(e.key))
        e.preventDefault();
    },
    { signal },
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) end();
    },
    { signal },
  );
  motion.addEventListener('change', end, { signal });
  window.addEventListener(
    'resize',
    () => {
      if (W && W !== innerWidth) end();
    },
    { signal },
  );
  const img = new Image();
  img.src = '/assets/hog-v1/boar.webp';
  // The paper field is independent of the rider. Start its frame slices while
  // the image decodes, but reveal neither layer until both are ready.
  Promise.all([img.decode(), prepare()])
    .then(() => {
      if (!cover.open || motion.matches || document.hidden) return end();
      burn(0);
      cover.classList.add('ready');
      cover.dispatchEvent(new Event('flightready'));
      if (cover.open) frame = requestAnimationFrame(draw);
    })
    .catch(end);
})();
