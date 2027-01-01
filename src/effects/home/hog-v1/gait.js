// Local coordinates are in the supplied 960 x 640 drawing.
// Limb contacts are phased in travel distance, not in seconds.
export const charge = new Image();
// AVIF 版约 190KB，旧 WebP 版 1.1MB。探测未完成时优先 AVIF；
// 只有明确不支持、或 AVIF 解码报错，才回退到 WebP。
let avif = null;
const avifSrc = new URL('./charge-coat.avif', import.meta.url);
const webpSrc = new URL('./charge-coat.webp', import.meta.url);
charge.addEventListener('error', () => {
  if (avif === false || !charge.src.endsWith('.avif')) return;
  avif = false;
  charge.src = webpSrc;
});
const avifProbe = new Image();
avifProbe.onload = () => { avif = avifProbe.width === 1 && avifProbe.height === 1; };
avifProbe.onerror = () => { avif = false; };
avifProbe.src = 'data:image/avif;base64,AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAAXBtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAADRpbG9jAAAAAERAAAIAAQAAAAABlAABAAAAAAAAACEAAgAAAAABtQABAAAAAAAAABMAAAA4aWluZgAAAAAAAgAAABVpbmZlAgAAAAABAABhdjAxAAAAABVpbmZlAgAAAAACAABhdjAxAAAAAA5waXRtAAAAAAABAAAAr2lwcnAAAACKaXBjbwAAAAxhdjFDgQAMAAAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAcAAAAAA5waXhpAAAAAAEIAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAdaXBtYQAAAAAAAAACAAEDgQIDAAIEhAIFhgAAABppcmVmAAAAAAAAAA5hdXhsAAIAAQABAAAAPG1kYXQSAAoIGAAGiAhoNCAyExxHh4Xd0000wsAAAJA1jjx+iFASAAoEGAAGFTIJGwBpoQACIR4G';
export function loadCharge(priority = 'low') {
  if (priority === 'high' || !charge.src) charge.fetchPriority = priority;
  if (!charge.src || (charge.complete && !charge.naturalWidth && priority === 'high')) {
    charge.src = avif === false ? webpSrc : avifSrc;
  }
}
export function hogRig(c, art) {
  const pi = Math.PI,
    sin = Math.sin,
    cos = Math.cos;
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
    // Curl the hooves toward the belly as the boar tucks up above the burrow.
    x += ((front ? 534 : 270) - x) * p.fold;
    y += (392 - y) * p.fold;
    c.save();
    c.translate(X, Y);
    c.scale(1 - 0.74 * p.fold, 1 - 0.74 * p.fold);
    c.translate(-X, -Y);
    const q = x - 484,
      z = y - 320 - bob;
    x = 484 + q * cos(pitch) + z * sin(pitch);
    y = 320 + z * cos(pitch) - q * sin(pitch);
    const fold =
      0.76 * p.fold +
      0.52 * stumble +
      drive * air +
      land * 0.45 +
      brace * 0.38 +
      (front ? reach : tuck) * 0.68;
    const direction = front ? 1 : -1;
    const jointX = X + (x - X) * 0.57 + direction * (20 + fold * 53);
    const jointY = Y + (y - Y) * 0.53 - (front ? 0 : 10);
    const ankleX = x - 9 + direction * fold * 15,
      ankleY = y - 42;
    const top = far ? '#9a5d40' : '#c79165',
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
      tint.addColorStop(0, '#d9a774');
      tint.addColorStop(1, '#c8926600');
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
    c.restore();
  }
  return (p) => {
    c.save();
    c.globalAlpha = 1 - p.fold;
    foot(false, true, p);
    foot(true, true, p);
    c.restore();
    c.save();
    c.globalAlpha = 1 - p.fold;
    c.translate(143 + 135 * p.fold, 350);
    c.scale(1 - 0.95 * p.fold, 1 - 0.95 * p.fold);
    c.rotate(-0.42 * p.drive + 0.1 * sin(p.phase * pi * 2));
    c.translate(-143, -350);
    patch(tail);
    c.restore();
    // Six columns, eight rows. Every frame includes the entire shoulder and jaw.
    const index = Math.max(0, Math.min(47, Math.round(p.neck / 0.018) + 15));
    c.drawImage(p.coat || charge, (index % 6) * 600, Math.floor(index / 6) * 440, 600, 440, 0, -64, 960, 704);
    c.save();
    c.globalAlpha = (1 - p.fold) ** 2;
    foot(false, false, p);
    foot(true, false, p);
    c.restore();
    c.save();
    c.translate(509, 266);
    c.rotate(p.neck);
    c.translate(-509, -266);
    // Brow, lid and pupil follow different beats of the stride.
    const effort = Math.min(1, p.brace * 0.8 + p.drive * 0.83 + 0.12 * p.flex);
    const surprise = p.alert;
    const lid = (1 - p.blink) * (1 - 0.48 * effort + 0.12 * p.flex + 1.02 * surprise);
    const brow = 164 + 9 * p.relax + effort * 10 - 16 * surprise + 6 * p.blink;
    c.strokeStyle = '#73412c';
    c.lineWidth = 8;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(682, brow + 4 - 10 * effort);
    c.quadraticCurveTo(712, brow - 12, 748, brow + 5 + 12 * effort - 3 * surprise);
    c.stroke();
    c.save();
    c.translate(713 - 4 * p.relax, 191 + 2 * p.relax);
    c.rotate(0.12 * effort - 0.08 * p.relax);
    c.beginPath();
    c.moveTo(-31, 0);
    c.quadraticCurveTo(1, -23 * lid, 31, 0);
    c.quadraticCurveTo(0, 27 * lid, -31, 0);
    c.closePath();
    c.fillStyle = '#fff0ce';
    c.fill();
    c.clip();
    oval(3 + 7 * p.drive - 10 * surprise, 0, 25 - 7 * surprise, 24, '#1d2923');
    oval(10 + 7 * p.drive - 10 * surprise, -3, 3.6, 3.6, '#fff7db');
    c.restore();
    c.beginPath();
    c.moveTo(682, 191 - 4 * effort);
    c.quadraticCurveTo(714, 192 - 24 * lid + 10 * p.blink, 744, 191 + 4 * effort);
    c.strokeStyle = '#382820';
    c.lineWidth = 5;
    c.stroke();
    const flare = p.brace * 0.8 + p.drive * (0.65 + 0.35 * p.flex) + p.blink * 0.5;
    c.save();
    c.translate(866, 270);
    c.rotate(0.34);
    oval(0, 0, 14 + 4 * flare, 20 + 4 * flare, '#16231f');
    c.restore();
    if (p.spin > 0) {
      c.globalAlpha = p.spin;
      oval(714, 194, 40, 17, '#d9a074');
      oval(714, 192, 31, 23, '#fff1cd');
      c.save();
      c.translate(714, 192);
      // Fast first turn, easing into a dazed roll without resetting phase.
      c.rotate(p.sinceHit * 0.011 + 2.6 * (1 - Math.exp(-p.sinceHit / 155)));
      c.lineWidth = 6.8;
      c.strokeStyle = '#522d24';
      c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i < 70; i++) {
        const q = i * 0.184,
          r = 1 + i * 0.32;
        c.lineTo(r * cos(q), r * sin(q));
      }
      c.stroke();
      c.restore();
    }
    c.restore();
  };
}
