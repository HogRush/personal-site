// The same 960 × 640 artwork as the charge, with a fixed floor and a separate neck.
export function mountNap(button, art, reduced) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hog-nap';
  canvas.width = 690;
  canvas.height = 540;
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  button.append(canvas);
  const c = canvas.getContext('2d');
  const path = (d) => new Path2D(d);
  const back = path(
    'M137 449Q102 300 268 219L242 209L306 190L283 176L363 159L342 143L414 131L403 120Q456 93 537 110L551 145Q631 202 640 332L592 461Q532 533 420 535Q182 547 137 449',
  );
  const head = path(
    'M512 146L534 106Q540 46 587 11L627 71Q706 76 765 154L818 200Q913 230 903 285Q899 322 844 322Q795 400 745 415Q653 445 563 359Q475 334 512 146',
  );
  const tail = path(
    'M152 334Q102 375 116 323C169 294 127 265 154 239Q117 235 99 257L106 238Q53 280 94 336Q99 376 149 377Z',
  );
  const patch = (p) => {
    c.save();
    c.clip(p);
    c.drawImage(art, 0, 0, 960, 640);
    c.restore();
  };
  const fill = (color, d) => {
    c.fillStyle = color;
    c.fill(path(d));
  };
  function line(color, w, d) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.stroke(path(d));
  }
  function oval(x, y, w, h, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  }
  const clamp = (t) => Math.max(0, Math.min(1, t));
  const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
  function pillow(load) {
    c.save();
    c.translate(754, 632);
    c.scale(1 + 0.08 * load, 1 - 0.31 * load);
    const shape =
      'M-165 -122Q-176 -154 -139 -139Q-32 -166 116 -128Q169 -152 148 -103Q166 -68 150 -30Q174 10 124 -8Q-6 12 -140 -7Q-185 6 -165 -34Q-183 -74 -165 -122Z';
    fill('#b78c68', shape);
    c.save();
    c.translate(0, -6);
    const cloth = c.createLinearGradient(0, -120, 0, 0);
    cloth.addColorStop(0, '#e2bc8e');
    cloth.addColorStop(0.58, '#fff0ce');
    cloth.addColorStop(1, '#ddbc98');
    fill(cloth, shape);
    line('#9e7658', 5, shape);
    line('#b78c68', 4, 'M-145 -119Q-52 -51 75 -62Q122 -64 146 -100');
    line('#c69d73', 5, 'M147 -32l-28 -15M143 -109l-34 21');
    c.restore();
    c.restore();
  }
  function leg(x, y, angle, rear, far) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    if (rear) c.scale(1.04, 0.94);
    const skin = far ? '#a56645' : '#d49565';
    fill(skin, 'M-67 -32Q-38 -105 37 -63Q79 -34 46 45L27 139L-35 141Q-86 43 -67 -32');
    fill(far ? '#8c503b' : '#bd7850', 'M-62 -5Q-29 67 36 84L26 146L-36 146Q-51 101 -62 -5');
    fill('#583529', 'M-36 135Q-7 116 27 132Q44 148 41 166L-33 166Z');
    line('#36221b', 5, 'M12 137L21 164');
    if (!far) line('#edb882', 6, 'M39 -24Q52 3 36 39');
    c.restore();
  }
  function draw(ms) {
    const fold = ease((ms - 330) / 600),
      chin = ease((ms - 640) / 515);
    const rest = ease((ms - 1060) / 400);
    const breath = rest * (1 - Math.cos((ms - 1060) * 0.00215)) * 0.5;
    const sink = 11 * Math.sin(Math.PI * clamp((ms - 1040) / 320));
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 690, 540);
    c.setTransform(0.6, 0, 0, 0.6, 50, 81);
    c.globalAlpha = ease((ms - 80) / 320);
    oval(488, 626, 438, 24, 'rgba(100,57,24,.105)');
    oval(489, 623, 360, 14, 'rgba(89,53,31,.12)');
    if (ms > 240) {
      c.save();
      c.globalAlpha *= ease((ms - 240) / 300);
      c.translate(112 * (1 - ease((ms - 240) / 440)), 0);
      pillow(chin + sink * 0.015);
      c.restore();
    }
    c.globalAlpha = ease((ms - 110) / 235);
    const bodyY = 80 * fold;
    const a = fold * 1.42;
    for (const far of [true, false]) {
      if (!far) {
        c.save();
        c.translate(0, bodyY);
        c.translate(0, 535);
        c.scale(1, 1 + 0.032 * breath);
        c.translate(0, -535);
        const twitch = Math.sin(Math.PI * clamp((((ms + 810) % 4900) - 2820) / 490));
        c.save();
        c.translate(143, 350);
        c.rotate(0.24 * fold - 0.48 * twitch);
        c.translate(-143, -350);
        patch(tail);
        c.restore();
        oval(400, 369, 254, 166, '#94573b');
        oval(489, 295, 158, 156, '#ca8d60');
        patch(back);
        oval(523, 290, 93, 124, '#ce9063');
        c.restore();
      }
      for (const rear of [true, false]) {
        const angle = rear ? a : -a;
        const x = (rear ? 214 : 515) + (far ? 64 : 0);
        const y = 622 - 166 * Math.cos(angle) - 35 * Math.sin(a) - (far ? 13 : 0);
        leg(x, y, angle, rear, far);
      }
    }
    // Bridge the neck as the chin rotates, keeping the mane on the torso.
    c.save();
    c.translate(0, bodyY);
    fill(
      '#cd9062',
      'M493 139Q523 119 535 110Q' +
        (536 + chin * 71) +
        ' ' +
        (114 + chin * 38) +
        ' 634 194L573 308L473 237Z',
    );
    c.restore();
    c.save();
    c.translate(510, 266 + bodyY + chin * 27 + sink - 4 * breath);
    c.rotate(0.38 * chin - 0.08 * Math.sin(fold * Math.PI) + 0.014 * breath);
    c.translate(-510, -266);
    patch(head);
    if (ms > 730) {
      c.save();
      c.translate(714, 194);
      c.scale(1, ease((ms - 730) / 175));
      oval(0, 0, 37, 16, '#d9a074');
      line('#493024', 10, 'M-27 -3Q-3 22 26 -5');
      c.restore();
    }
    c.restore();
    if (ms > 1180) {
      c.fillStyle = getComputedStyle(button).getPropertyValue('--hero-ink').trim();
      for (let j = 0; j < 3; j++) {
        const t = ((ms - 1180 - j * 750) % 3200) / 2600;
        if (t <= 0 || t >= 1) continue;
        c.globalAlpha = Math.sin(Math.PI * t) * 0.79;
        c.font = 'italic 600 ' + (55 + 38 * t) + 'px Georgia';
        c.fillText('z', 739 + 151 * t + 11 * Math.sin(t * 6), 184 - 231 * t);
      }
    }
  }
  let raf = 0,
    start = 0,
    last = 0,
    waking = false;
  function wake(done) {
    if (waking) return;
    if (reduced.matches) {
      done();
      return;
    }
    waking = true;
    cancelAnimationFrame(raf);
    const now = performance.now(),
      from = Math.min(1330, now - start);
    function lift(t) {
      const ms = from - (t - now) * 2.2;
      if (ms <= 230) {
        done();
        return;
      }
      draw(ms);
      raf = requestAnimationFrame(lift);
    }
    raf = requestAnimationFrame(lift);
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    waking = false;
    canvas.hidden = true;
    button.classList.remove('napping');
    button.setAttribute('aria-label', '和 HogRush 打个招呼');
  }
  function play() {
    if (!art.naturalWidth) return false;
    button.classList.add('napping');
    canvas.hidden = false;
    button.setAttribute('aria-label', '叫醒 HogRush');
    start = performance.now();
    last = -100;
    function tick(now) {
      const age = now - start;
      if (age - last >= (age < 1500 ? 15 : 40)) {
        draw(age);
        last = age;
      }
      if (age < 4800) raf = requestAnimationFrame(tick);
      else draw(4730);
    }
    if (reduced.matches) draw(2400);
    else tick(start);
    return true;
  }
  return {
    play,
    stop,
    wake,
    get active() {
      return !canvas.hidden;
    },
  };
}
