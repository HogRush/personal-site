// Flex the original artwork, keeping the pixels along the forehead anchored.
export function mountHogEar(btn, face, enabled) {
  const img = btn.querySelector('.hero-logo');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 266;
  canvas.className = 'listening-ear';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  btn.insertBefore(canvas, face);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const left = 5,
    top = 24,
    width = 158,
    height = 114;
  const keys = [
    [0, 0],
    [80, -0.14],
    [218, 1],
    [298, 0.74],
    [415, -0.21],
    [552, 0.24],
    [672, -0.04],
    [830, 0],
  ];
  function flex(ms) {
    for (let j = 1; j < keys.length; j++) {
      const [a, v] = keys[j - 1],
        [b, z] = keys[j];
      if (ms <= b) {
        const t = Math.max(0, (ms - a) / (b - a));
        return v + (z - v) * t * t * (3 - 2 * t);
      }
    }
    return 0;
  }
  const smooth = (x) => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
  };
  let raf = 0,
    near = false;
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    canvas.hidden = true;
    btn.classList.remove('ear-active');
  }
  function twitch(mane = false, durationScale = 1) {
    if (raf || !enabled() || !img.naturalWidth) return;
    ctx.clearRect(0, 0, 266, 266);
    ctx.drawImage(img, 0, 0, 266, 266);
    const src = ctx.getImageData(left, top, width, height).data;
    const frame = ctx.createImageData(width, height),
      out = frame.data;
    const start = performance.now();
    function paint(now) {
      const ms = (now - start) / durationScale;
      if (ms >= 830 || !enabled()) return stop();
      const bend = flex(ms),
        tip = flex(ms - 18);
      for (let y = 0; y < height; y++) {
        const f = smooth((71 - top - y) / 30);
        const shift = f * (bend * 8 + tip * 12);
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          // Pin the right side to the brow, and let the tip fold down as it turns.
          const weight =
            smooth((149 - left - x) / 27) * smooth((x + left - 77) / 12) * smooth(y / 10);
          const ripple = mane
            ? smooth((85 - x) / 28) *
              smooth(x / 15) *
              smooth((y - 49) / 21) *
              smooth((110 - y) / 25) *
              Math.sin(ms / 32 + x / 13) *
              Math.sin((Math.PI * ms) / 830)
            : 0;
          const u = Math.min(width - 1, x + shift * weight + ripple * 3),
            v = y + ripple * 6 - 7 * f * weight * Math.max(0, tip);
          const ix = Math.floor(u),
            iy = Math.floor(v),
            dx = u - ix,
            dy = v - iy;
          const a = (iy * width + ix) * 4,
            b = a + 4,
            c = a + width * 4,
            d = c + 4;
          if (!dx && !dy) {
            for (let k = 0; k < 4; k++) out[i + k] = src[a + k];
            continue;
          }
          const wa = (1 - dx) * (1 - dy) * src[a + 3],
            wb = dx * (1 - dy) * src[b + 3],
            wc = (1 - dx) * dy * src[c + 3],
            wd = dx * dy * src[d + 3],
            alpha = wa + wb + wc + wd;
          out[i + 3] = alpha;
          if (alpha)
            for (let k = 0; k < 3; k++)
              out[i + k] =
                (wa * src[a + k] + wb * src[b + k] + wc * src[c + k] + wd * src[d + k]) / alpha;
        }
      }
      ctx.putImageData(frame, left, top);
      canvas.hidden = false;
      btn.classList.add('ear-active');
      raf = requestAnimationFrame(paint);
    }
    raf = requestAnimationFrame(paint);
  }
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || e.buttons) return;
      const b = btn.getBoundingClientRect(),
        d = Math.hypot(e.clientX - b.left - b.width * 0.48, e.clientY - b.top - b.height * 0.32);
      if (d > 150) near = false;
      if (!near && d < 112) {
        near = true;
        twitch();
      }
    },
    { passive: true },
  );
  return { stop, twitch };
}
