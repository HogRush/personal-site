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
  const mark = button.querySelector('.hero-logo');
  const mix = (a, b, t) => a + (b - a) * t;
  // Hip/shoulder, hock/carpus and hoof are positioned independently.
  // The bearing hoof stays on the floor until the knee takes the load.
  function farLeg(rear, load, flex) {
    const dx = rear ? 96 : 76;
    const base = rear ? 232 : 508;
    const x = base + dx;
    const y = (rear ? 383 : 397) + load;
    const floor = 610 - (rear ? 17 : 32) * ease((flex - .6) / .4);
    const knee = x + (rear ? -54 : 12) + (rear ? -11 : 62) * flex;
    const ky = mix(510, floor - 52, flex);
    const hoof = x + (rear ? -75 : 5) - (rear ? -123 : 69) * ease((flex - .18) / .82);
    const hy = floor - 23;
    const skin = '#9b5e40';
    const shade = '#7e4833';
    c.save();
    c.translate(knee, ky);
    c.rotate(Math.atan2(knee - hoof, hy - ky));
    c.scale(1, Math.hypot(knee - hoof, hy - ky) / 94);
    fill(shade, 'M-47 -7Q-48 -52 33 -34Q43 4 30 83L-32 84Z');
    fill('#633b2d','M-34 65Q0 49 32 63L35 94L-34 94Z');
    c.restore();
    c.save();
    c.translate(hoof, hy);
    c.rotate((rear ? -1 : 1) * flex * .48);
    fill('#39231d','M-35 -8Q-30 -28 1 -24Q33 -22 38 16Q12 25 -32 20Z');
    line('#2d1e19', 5, 'M8 -17Q21 -7 24 18');
    c.restore();
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(x - knee, ky - y));
    c.scale(rear ? 1.18 : 1, Math.hypot(x - knee, ky - y) / 132);
    fill(skin, 'M-73 -21Q-29 -68 33 -51Q98 -13 64 87Q55 158 12 175Q-58 185 -65 103Q-80 33 -73 -21Z');
    fill(shade, 'M-66 42Q-35 169 56 112Q38 183 -9 175Q-65 169 -66 42Z');
    c.restore();
  }
  // The visible legs continue the coat from the flank to the hoof. Bend the
  // contour itself so the shoulder never rotates away from the chest.
  function nearLeg(rear, load, flex) {
    const tuck = ease((flex - .18) / .82);
    const h = rear ? 157 + 123 * tuck : 513 - 69 * tuck;
    const y = (rear ? 365 : 369) + load;
    const coat = c.createLinearGradient(0, y - 60, 0, y + 145);
    coat.addColorStop(0, 'rgba(208,145,100,0)');
    coat.addColorStop(.36, '#d19366');
    coat.addColorStop(.64, '#d39669');
    coat.addColorStop(1, '#bd7b54');
    if (rear) {
      const left = 113 + 6 * flex;
      const bend = 477 + 35 * flex;
      const contour = `M176 ${y-61} C137 ${y-28} ${left} ${bend-55} ${left} ${bend}
        C${left} ${bend+69} ${h-55*flex-27} ${555+62*flex} ${h-27} 596
        L${h+33} 596 C${h+33} 550 ${255+67*flex} ${y+143} 315 ${y+54}
        Q339 ${y+2} 329 ${y-62} Z`;
      fill(coat, contour);
      c.save();
      c.clip(path(contour));
      fill('#b57450', `M94 ${bend+62} C156 ${bend-6} 259 ${y+91} 324 ${y+2}
        L370 640H94Z`);
      fill('#97593e', `M${h-48} 600 Q${h-12} 544 ${h+43} 582 L${h+45} 628H${h-50}Z`);
      c.restore();
    } else {
      const elbow = 576 + 54 * flex;
      const bend = 484 + 69 * flex;
      const contour = `M485 ${y-61} C446 ${y+8} 444 ${y+52} 460 ${y+100}
        Q${477+3*flex} ${bend+28} ${h-24} 592 L${h+24} 609
        C${h+42} ${566+52*flex} ${elbow} ${bend+65} ${elbow} ${bend}
        Q${elbow} ${y+15} 535 ${y-61}Z`;
      fill(coat, contour);
      c.save();
      c.clip(path(contour));
      fill('#b57450', `M${h-45} 607 C${h-15} ${bend-12} ${elbow-12} ${bend+22} ${elbow} ${bend-63}
        L660 640H380Z`);
      fill('#97593e', `M${h-50} 598 Q${h-10} 545 ${h+53} 591 L${h+51} 639H${h-50}Z`);
      c.restore();
    }
    c.save();
    c.translate(h, 601);
    c.rotate((rear ? -1 : 1) * flex * .48);
    fill('#523226', 'M-35 -8Q-30 -28 1 -24Q33 -22 38 16Q12 25 -32 20Z');
    line('#2d1e19', 5, 'M8 -17Q21 -7 24 18');
    c.restore();
  }
  const duration = 2240;
  let inkColor;
  function draw(ms, clock) {
    const phase = (at, span) => ease((ms - at) / span);
    const enter = phase(0, 610);
    const reveal = phase(140, 420);
    const kneel = phase(545, 670);
    const chin = phase(880, 710);
    const roll = phase(1320, 760);
    const rest = phase(1850, 390);
    const breath = rest * (1 - Math.cos(clock * .0021)) * .5;
    const settle = 9 * Math.sin(Math.PI * clamp((ms - 1760) / 440));
    const front = 88 * kneel + 10 * roll + settle * .35;
    const hip = 85 * roll + settle;
    const neck = front + 6 * chin - 2 * breath;
    const angle = .305 * chin + .051 * kneel * (1 - roll);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 690, 540);
    if (ms <= 620) button.style.setProperty('--nap-hat', 1 - phase(0, 240));
    c.setTransform(.6, 0, 0, .6, 50, 81);
    c.globalAlpha = phase(190, 480);
    oval(486, 628, 438, 19, 'rgba(100,57,24,.105)');
    oval(403, 623, 251 + roll * 64, 10 + roll * 5, 'rgba(89,53,31,.16)');
    if (ms > 370) {
      c.save();
      c.globalAlpha *= phase(370, 450);
      c.translate(66 * (1 - phase(370, 520)), 0);
      pillow(.98 * phase(1170, 405) + .12 * Math.sin(phase(1410, 470) * Math.PI));
      c.restore();
    }
    c.globalAlpha = 1;
    // Register both drawings on the same eye. Ease the camera back as the torso unfolds.
    const zoom = mix(460 / 665, .6, enter);
    c.setTransform(zoom, 0, 0, zoom, mix(115 - 260 * 460 / 665, 50, enter), mix(34 + 73 * 460 / 665, 81, enter));
    if (reveal > 0) {
      c.save();
      c.translate(715, 192);
      c.rotate(-.09 * (1 - reveal));
      c.translate(-715, -192);
      farLeg(true, hip, phase(1235, 750));
      farLeg(false, front, phase(490, 650));
      c.save();
      c.translate(232, 535 + hip);
      c.rotate(Math.atan2(front - hip, 320));
      c.scale(1 + .025 * roll, 1 + .026 * breath - .026 * roll);
      c.translate(-232, -535);
      c.save();
      c.translate(143, 350);
      c.rotate(.35 * roll - .38 * Math.sin(phase(600, 700) * Math.PI));
      c.translate(-143, -350);
      patch(tail);
      c.restore();
      oval(400, 369, 254, 166, '#94573b');
      oval(489, 295, 158, 156, '#ca8d60');
      patch(back);
      oval(529, 292, 97, 145, '#ce9063');
      c.restore();
      nearLeg(true, hip, roll);
      nearLeg(false, front, kneel);
      c.save();
      c.translate(510, 266 + neck);
      c.rotate(angle);
      c.translate(-510, -266);
      patch(head);
      const shut = phase(1110, 305);
      if (shut) {
        c.save();
        c.translate(714, 194);
        c.scale(1, shut);
        oval(0, 0, 37, 15, '#d9a074');
        line('#493024', 9, 'M-27 -3Q-3 19 26 -5');
        c.restore();
      }
      c.restore();
      c.restore();
      if (reveal < 1) {
        c.globalCompositeOperation = 'destination-in';
        c.fillStyle = 'rgba(0,0,0,' + reveal + ')';
        c.fillRect(-400, -200, 2000, 1200);
        c.globalCompositeOperation = 'source-over';
      }
    }
    if (reveal < 1) {
      c.globalAlpha = 1 - reveal;
      c.globalCompositeOperation = 'lighter';
      c.drawImage(mark, 260, -73, 665, 665);
      c.globalCompositeOperation = 'source-over';
    }
    if (rest && !reduced.matches) {
      c.fillStyle = inkColor;
      for (let j = 0; j < 3; j++) {
        const t = ((clock - j * 780) % 3700) / 2550;
        if (t <= 0 || t >= 1) continue;
        c.globalAlpha = Math.sin(Math.PI * t) * .75 * rest;
        c.font = 'italic 600 ' + (53 + 36 * t) + 'px Georgia';
        c.fillText('z', 739 + 144 * t + 11 * Math.sin(t * 6), 206 - 235 * t);
      }
    }
  }
  let raf = 0, position = 0, clock = 0, previous = 0, lastPaint = 0, finish;
  function tick(now) {
    const dt = Math.max(0, Math.min(48, now - previous));
    previous = now;
    position = Math.min(duration, position + dt * (finish ? -1.78 : 1));
    if (finish && position <= 0) {
      const done = finish;
      stop();
      done();
      return;
    }
    if (position === duration) clock += dt;
    if (position < duration || now - lastPaint >= 50) {
      draw(position, clock);
      lastPaint = now;
    }
    raf = requestAnimationFrame(tick);
  }
  function wake(done) {
    if (finish) return;
    if (reduced.matches) {
      stop();
      done();
    } else finish = done;
  }
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    finish = null;
    canvas.hidden = true;
    button.classList.remove('napping');
    button.style.removeProperty('--nap-hat');
    button.setAttribute('aria-label', '和 HogRush 打个招呼');
  }
  function play() {
    if (!art.naturalWidth || !mark.naturalWidth) return false;
    inkColor = getComputedStyle(button).getPropertyValue('--hero-ink').trim();
    position = clock = 0;
    button.classList.add('napping');
    canvas.hidden = false;
    button.setAttribute('aria-label', '叫醒 HogRush');
    previous = performance.now();
    if (reduced.matches) draw(duration, 0);
    else tick(previous);
    return true;
  }
  return { play, stop, wake, get active() { return !canvas.hidden; } };
}
