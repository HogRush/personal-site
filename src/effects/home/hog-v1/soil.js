// Both burrows share a fixed ground line. Change the artwork only below it.
export function burrows(layer, w, scale) {
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d'),
    d = Math.min(2, devicePixelRatio);
  canvas.width = innerWidth * d;
  canvas.height = innerHeight * d;
  canvas.style.cssText = 'left:0;top:0;width:100vw;height:100vh;pointer-events:none';
  layer.append(canvas);
  c.scale(d, d);
  const ochre = ['#93552f', '#b0764a', '#c38b5d', '#825033', '#d6a26e'];
  const rnd = (i) => Math.abs(Math.sin(i * 318.3 + 77.1) * 433.82) % 1;
  function lump(x, y, r, seed, rot) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(r, r);
    c.beginPath();
    c.moveTo(-1, 0);
    c.lineTo(-0.64, -0.66);
    c.lineTo(0.15, -0.78);
    c.lineTo(0.91, -0.22);
    c.lineTo(0.75, 0.52);
    c.lineTo(-0.56, 0.57);
    c.closePath();
    c.fillStyle = ochre[seed % 5];
    c.fill();
    c.fillStyle = '#ffe1ac85';
    c.beginPath();
    c.moveTo(-0.78, -0.23);
    c.lineTo(-0.6, -0.61);
    c.lineTo(0.08, -0.7);
    c.fill();
    c.restore();
  }
  function hole(x, y, r, amount, burst, seed) {
    if (amount < 0.001) return;
    const lift = Math.exp(-(((burst - 35) / 143) ** 2));
    c.save();
    c.translate(x, y);
    c.scale(r * amount, r * amount);
    const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1.24);
    shade.addColorStop(0, '#51271366');
    shade.addColorStop(1, '#6e462300');
    c.save();
    c.scale(1, 0.15);
    c.fillStyle = shade;
    c.fillRect(-1.26, -1.26, 2.52, 2.52);
    c.restore();
    c.fillStyle = '#65361f';
    c.beginPath();
    c.ellipse(0, 0.012, 0.94, 0.053, 0, 0, 7);
    c.fill();
    // Two shoulders of earth bulge upward before splitting around the snout.
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      const h = (0.09 + 0.125 * lift) * (side === 1 ? 0.86 : 1);
      let p = 0.62 + lift * 0.13;
      c.fillStyle = '#8f5734';
      c.beginPath();
      c.moveTo(-0.035, 0.031);
      c.bezierCurveTo(0.3, 0.025, p - 0.21, -h, p, -h);
      c.quadraticCurveTo(p + 0.13, -h * 0.95, 1.1, 0.04);
      c.quadraticCurveTo(0.65, 0.103, -0.035, 0.031);
      c.fill();
      c.fillStyle = '#c48a57';
      c.beginPath();
      c.moveTo(0.17, 0.019);
      c.quadraticCurveTo(p - 0.02, -h * 1.63, p + 0.14, -h * 0.68);
      c.quadraticCurveTo(p, -h * 0.78, 0.17, 0.019);
      c.fill();
      for (let i = 0; i < 18; i++) {
        const q = i / 17,
          z = rnd(seed + i + side * 3),
          a = 0.24 + q * 0.8;
        const v = h * Math.exp(-(((a - p) / 0.225) ** 2));
        lump(a, 0.026 - v * z, (0.022 + z * 0.048) * (0.35 + q), seed + i, z * 0.85 + v * 3);
      }
      c.restore();
    }
    c.restore();
    for (let i = 0; i < 29; i++) {
      const f = i + seed,
        s = i % 2 ? -1 : 1,
        t = (burst - rnd(f) * 142) / (287 + rnd(f + 1) * 246);
      if (t < 0 || t > 1) continue;
      const dx = s * r * (0.28 + rnd(f + 3) * 0.41 + t * (0.25 + rnd(f + 5) * 0.58));
      const dy = -r * (0.09 + rnd(f + 6) * 0.58) * 4 * t * (1 - t);
      lump(
        x + dx,
        y + dy,
        r * (0.012 + 0.046 * rnd(f + 7)) * (1 - t * t) * Math.min(1, amount * 3),
        f,
        t * 7,
      );
    }
    // Soft dust expands behind the heavier clods and settles later.
    for (let i = 0; i < 9; i++) {
      const a = (burst - i * 19) / 540;
      if (a < 0 || a > 1) continue;
      const X = x + (i % 2 ? 1 : -1) * r * (0.55 + a * 0.47),
        Y = y - r * a * (0.13 + 0.46 * rnd(i));
      const radius = r * (0.08 + 0.32 * a),
        dust = c.createRadialGradient(X, Y, 0, X, Y, radius);
      dust.addColorStop(0, '#ce9866');
      dust.addColorStop(1, '#ce986600');
      c.globalAlpha = 0.29 * Math.sin(a * Math.PI) * amount;
      c.fillStyle = dust;
      c.fillRect(X - radius, Y - radius, radius * 2, radius * 2);
      c.globalAlpha = 1;
    }
  }
  function tunnel(x, y, X, Y, t) {
    for (let i = 0; i < 26; i++) {
      let p = t - i * 0.009;
      if (p <= 0 || p >= 1) continue;
      const k = p * p * (3 - 2 * p),
        s = Math.sin(p * Math.PI) * (1 - i / 27);
      const xx = x + (X - x) * k,
        yy = y + (Y - y) * k - w * 0.14 * Math.sin(Math.PI * p);
      lump(xx, yy - w * s * 0.031 * Math.sin(28 * p), w * s * (0.019 + 0.027 * rnd(i)), i, p * 8);
    }
  }
  return function draw(ms, start, home, ready, foot, arrival, ground) {
    c.clearRect(0, 0, innerWidth, innerHeight);
    const sx = start.left + start.width / 2,
      sy = start.top + start.height / 2;
    const hx = home.left + home.width / 2,
      hy = home.top + home.height / 2;
    const lip = sy + w * 0.365,
      rest = hy + w * 0.365,
      rx = ready - scale * 415,
      R = scale * 420;
    const clamp = (x) => Math.max(0, Math.min(1, x)),
      ease = (a, b) => {
        const t = clamp((ms - a) / (b - a));
        return t * t * (3 - 2 * t);
      };
    const arch = (a, b) => Math.sin(Math.PI * clamp((ms - a) / (b - a)));
    hole(sx, lip, w * 0.55, ease(-670, -500) * (1 - ease(-215, 40)), ms + 432, 13);
    tunnel(sx, lip, rx, foot, (ms + 332) / 473);
    hole(rx, foot, R, ease(-64, 195) * (1 - ease(742, 1120)), ms - 124, 39);
    hole(arrival, foot, R, ease(2160, 2360) * (1 - ease(2670, 2890)), ms - 2390, 101);
    tunnel(arrival, foot, hx, rest, (ms - 2600) / 428);
    hole(hx, rest, w * 0.55, ease(2830, 3000) * (1 - ease(3100, 3370)), ms - 2820, 72);
    if (ms < 0) {
      const sink = ease(-528, -151);
      return {
        head: true,
        x: sx + w * (0.09 * sink - 0.046 * arch(-670, -490)),
        y: sy + w * (0.94 * sink - 0.057 * arch(-670, -490)),
        tilt: 0.71 * ease(-531, -228) - 0.1 * arch(-670, -481),
        lip,
      };
    }
    if (ms < 765) {
      // Snout clears first. The forefeet find the rim, hold and haul the hips out.
      const rise = ease(-24, 345),
        haul = ease(301, 566),
        settle = arch(502, 691) ** 2;
      const reach = ease(115, 320) * (1 - ease(369, 630));
      const tuck = ease(302, 477) * (1 - ease(476, 707));
      const lipY = foot + R * 0.16 * ease(571, 767);
      return {
        x: rx + R * (-0.21 + 0.075 * rise + 0.135 * haul),
        y: ground + R * (1.97 - 1.51 * rise - 0.46 * haul + 0.065 * settle),
        tilt: -0.35 + 0.112 * rise + 0.238 * haul + 0.047 * settle,
        lip: lipY,
        reach,
        tuck,
        neck: -0.22 * arch(54, 362) ** 2 + 0.161 * arch(316, 626) ** 2,
        grip: ease(223, 346) * (1 - ease(497, 623)),
      };
    }
    if (ms >= 2200 && ms < 2830) {
      const dip = ease(2310, 2640);
      return {
        x: arrival + R * 0.11 * dip,
        y: ground + R * (2.1 * dip - 0.08 * arch(2200, 2340)),
        tilt: 0.53 * dip - 0.06 * arch(2200, 2340),
        neck: 0.37 * ease(2220, 2420),
        lip: foot,
      };
    }
    if (ms >= 2830) {
      const emerge = ease(2805, 3175);
      return {
        head: true,
        x: hx - w * 0.055 * (1 - emerge),
        y: hy + w * (0.95 * (1 - emerge) - 0.065 * arch(3020, 3260) + 0.022 * arch(3260, 3370)),
        tilt: -0.23 * (1 - emerge) + 0.04 * arch(3170, 3320),
        lip: rest + w * 0.28 * ease(3110, 3320),
      };
    }
  };
}
