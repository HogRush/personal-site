// Local coordinates are in the supplied 960 x 640 drawing.
// Limb contacts are phased in travel distance, not in seconds.
export function hogRig(c, art) {
  const pi = Math.PI,
    sin = Math.sin,
    cos = Math.cos;
  const torso = new Path2D(
    'M148 460 Q90 297 268 219 L242 209 L306 190 L283 176 L363 159 L342 143 L414 131 L403 120 Q456 93 537 110 L537 137 Q595 149 640 323 L592 461 Q532 533 420 535 Q213 539 148 460Z',
  );
  const head = new Path2D(
    'M448 109 Q493 99 535 106 Q539 47 587 11 L626 71 Q705 79 764 153 L816 200 Q912 231 903 285 Q899 322 844 322 Q798 395 743 414 L667 475 Q582 475 538 380 Q444 314 448 109Z',
  );
  const tail = new Path2D(
    'M152 334 Q102 375 116 323 C169 294 127 265 154 239 Q117 235 99 257 L106 238 Q53 280 94 336 Q99 376 149 377Z',
  );
  const paint = (color, path) => {
    c.fillStyle = color;
    c.fill(new Path2D(path));
  };
  function patch(path) {
    c.save();
    c.clip(path);
    c.drawImage(art, 0, 0, 960, 640);
    c.restore();
  }
  function oval(x, y, a, b, color) {
    c.beginPath();
    c.ellipse(x, y, a, b, 0, 0, pi * 2);
    c.fillStyle = color;
    c.fill();
  }
  function limb(x, y, X, Y, r1, r2, fill) {
    let len = Math.hypot(X - x, Y - y);
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(Y - y, X - x));
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, -r1);
    c.bezierCurveTo(len * 0.48, -r1, len * 0.75, -r2, len, -r2);
    c.arc(len, 0, r2, -pi / 2, pi / 2);
    c.bezierCurveTo(len * 0.68, r2, len * 0.45, r1, 0, r1);
    c.arc(0, 0, r1, pi / 2, 1.5 * pi);
    c.fill();
    c.restore();
  }
  function foot(front, far, p) {
    const { phase, cycle, drive, brace, reach, tuck, pitch, bob, leap, plant, land } = p;
    const u = (phase - (front ? 0.43 : 0) - (far ? 0 : 0.135) + 12) % 1,
      duty = 0.218;
    const a = Math.max(0, (u - duty) / (1 - duty)),
      air = sin(pi * a) ** 2;
    const step = Math.min(cycle * duty, 305);
    // During stance the hoof's backward speed exactly cancels forward travel.
    const swing = 1 + (1 - duty) / duty;
    const offset =
      u < duty
        ? step * (0.5 - u / duty)
        : step * (-0.5 + a - (swing * sin(2 * pi * a)) / (2 * pi * (1 + 11 * air)));
    const X = (front ? (far ? 556 : 514) : far ? 276 : 228) + (front ? 17 : -14) * p.flex;
    const Y = (front ? 363 : 366) + (front ? p.shoulder : p.hip);
    const fixed = front ? (far ? 638 : 507) : far ? 307 : 148;
    const anchor = X + (front ? 62 : -18) + (far ? 5 : -9);
    let x = fixed + (anchor + offset - fixed) * drive;
    let y = 622 - (far ? 12 : 0) - drive * (front ? 78 : 70) * air;
    x += front
      ? (far ? 54 : 96) * reach + brace * 32 + plant * 76 + leap * 56
      : -tuck * 77 - brace * 36 - plant * 46 - leap * 90;
    y -= front ? (far ? 62 : 95) * reach + leap * 54 : tuck * 62 + leap * 48;
    // Transform the target back into the pitching body's coordinate frame.
    if (front && p.grip) {
      x += p.grip * ((far ? 714 : 625) + p.shift - x);
      y += p.grip * (p.lipY - (far ? 11 : 1) - y);
    }
    // Corrective steps on the loaded side. The opposite pair stays planted.
    const stagger = sin(p.age * 0.0132 + (front ? 0 : pi) + (far ? pi : 0));
    const stumble = Math.max(0, stagger) ** 2 * p.dizzy;
    y -= stumble * 43;
    x += stumble * (front ? 24 : -24) - p.shiftBody;
    const q = x - 484,
      z = y - 320 - bob;
    x = 484 + q * cos(pitch) + z * sin(pitch);
    y = 320 + z * cos(pitch) - q * sin(pitch);
    const fold =
      0.52 * stumble + drive * air + land * 0.45 + brace * 0.38 + (front ? reach : tuck) * 0.68;
    const direction = front ? 1 : -1;
    const jointX = X + (x - X) * 0.57 + direction * (20 + fold * 53);
    const jointY = Y + (y - Y) * 0.53 - (front ? 0 : 10);
    const ankleX = x - 9 + direction * fold * 15,
      ankleY = y - 42;
    const top = far ? '#9a5d40' : '#ce9064',
      bottom = far ? '#9e6241' : '#c58358';
    limb(X, Y, jointX, jointY, far ? 50 : front ? 59 : 71, front ? 37 : 42, top);
    limb(jointX, jointY, ankleX, ankleY, front ? 37 : 42, 27, bottom);
    limb(X, Y, jointX - 5, jointY - 8, far ? 48 : front ? 57 : 68, 32, top);
    if (!far) {
      const tension = Math.max(0, 1 - air) * drive + p.load * 0.5 + stumble * 0.5;
      c.save();
      c.translate(X, Y);
      c.rotate(Math.atan2(Y - jointY, X - jointX) + pi / 2);
      const width = (front ? 58 : 70) + 7 * tension;
      const tint = c.createRadialGradient(-14, -12, 2, 0, 0, width);
      tint.addColorStop(0, '#e2a876');
      tint.addColorStop(1, '#d6986800');
      oval(0, 0, width, 74 + tension * 10, tint);
      const edge = width * 0.85;
      paint(
        '#86442943',
        `M${edge - 12} -41 Q${edge + 23} 11 ${edge - 7} 61 Q${edge + 5} 6 ${edge - 12} -41`,
      );
      c.restore();
    }
    c.save();
    c.translate(ankleX, ankleY);
    c.rotate(-pitch + fold * 0.53);
    paint(far ? '#814a36' : '#9a593e', 'M-27 -3 Q-5 -22 26 -8 L33 28 L-18 30Z');
    paint(far ? '#442820' : '#563329', 'M-23 26Q-4 3 21 14Q35 19 40 42L-19 42Z');
    paint('#321e18', 'M14 17Q27 26 29 42L24 42Z');
    c.restore();
  }
  return (p) => {
    foot(false, true, p);
    foot(true, true, p);
    c.save();
    c.translate(143, 350);
    c.rotate(-0.42 * p.drive + 0.1 * sin(p.phase * pi * 2));
    c.translate(-143, -350);
    patch(tail);
    c.restore();
    oval(
      409,
      364 + 6 * p.load + 4 * p.sway,
      252 - 6 * p.flex,
      170 + 8 * p.flex - 5 * p.load,
      '#93563c',
    );
    oval(479, 278, 169, 157, '#cc8e63');
    // Rib cage and pelvis roll in opposite phases, keeping the waist continuous.
    c.save();
    c.translate(354, 320);
    c.transform(
      1 - 0.023 * p.load + 0.017 * p.flex,
      (p.shoulder - p.hip) / 402,
      0,
      1 + 0.018 * p.load - 0.012 * p.flex,
      0,
      (p.shoulder + p.hip) * 0.36,
    );
    c.translate(-354, -320);
    patch(torso);
    c.restore();
    // The collar sits behind the moving jaw, with no second muzzle underneath.
    oval(551, 290 + p.shoulder * 0.42, 107 + 6 * p.load, 153, '#cd9062');
    foot(false, false, p);
    foot(true, false, p);
    c.save();
    c.translate(509, 266);
    c.rotate(p.neck);
    c.translate(-509, -266);
    patch(head);
    if (p.dizzy > 0) {
      c.globalAlpha = p.dizzy;
      oval(714, 194, 40, 17, '#d9a074');
      oval(714, 192, 31, 23, '#fff1cd');
      c.save();
      c.translate(714, 192);
      c.rotate(p.age * 0.008);
      c.lineWidth = 6;
      c.strokeStyle = '#522d24';
      c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i < 70; i++) {
        const q = i * 0.184,
          r = 1 + i * 0.31;
        c.lineTo(r * cos(q), r * sin(q));
      }
      c.stroke();
      c.restore();
    }
    c.restore();
  };
}
