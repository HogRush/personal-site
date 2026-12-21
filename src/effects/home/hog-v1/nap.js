// The same 960 × 640 artwork as the charge, with a fixed floor and a separate neck.
export function mountNap(button, art, reduced, getCap) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hog-nap';
  canvas.width = 690;
  canvas.height = 540;
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  button.append(canvas);
  const c = canvas.getContext('2d');
  const path = (d) => new Path2D(d);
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
  // The two feet on the far side slide under the belly as it settles.
  function farLeg(rear, load, flex) {
    const x = rear ? 318 : 560;
    const y = 371 + load;
    const foot = rear ? 253 + 123 * flex : 589 - 69 * flex;
    const floor = 612 - (rear ? 21 : 39) * ease((flex - .6) / .4);
    fill('#804833', `M${x - 95} ${y}
      Q${x - 121} ${y + 115} ${foot - 32} ${floor - 12}
      L${foot + 31} ${floor - 12}
      C${foot + 34} ${floor - 87} ${x + 83} ${y + 145} ${x + 64} ${y}Z`);
    hoof(foot, floor - 21 - 9 * flex, (rear ? -.4 : .4) * flex, '#39231d');
  }
  function hoof(x, y, angle, color) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    fill(color, 'M-34 -8C-32 -30 27 -35 35 17Q9 24 -31 20Z');
    line('#311f1a', 5, 'M8 -17Q21 -7 24 18');
    c.restore();
  }
  // Each drawing runs from the mane around the rump, both feet and the
  // belly, then back up the chest. Identical Bézier topology in all poses.
  function body(kneel, roll, settle, breath) {
    const pose = (up, bow, down) => mix(mix(up, bow, kneel), down, roll);
    const rise = settle - breath * 9;
    const shoulder = pose(0, 88, 98) + rise * .35;
    const rump = pose(0, -8, 85) + rise;
    const rear = 157 + 116 * ease((roll - .12) / .88);
    const fore = 513 - 71 * ease((kneel - .14) / .86);
    const belly = pose(522, 577, 622) + settle * .3;
    const flank = pose(454, 478, 612) + settle * .5;
    const innerThigh = pose(274, 277, 312);
    const chest = pose(521, 583, 620);
    const ridge = pose(0, 26, 85) + rise;
    const mane = pose(0, 64, 95) + rise;
    const outline = `M605 ${162 + shoulder} Q550 ${105 + mane} 493 ${104 + mane}
      Q445 ${99 + mane} 404 ${119 + mane}
      L420 ${130 + mane} L343 ${144 + ridge + 13 * kneel * (1 - roll)} L365 ${158 + ridge}
      L287 ${177 + ridge} L310 ${189 + ridge} L246 ${210 + ridge} L267 ${217 + ridge}
      C175 ${265 + rump} 128 ${329 + rump} 119 ${424 + rump}
      C111 ${pose(506,506,591)} ${rear - 40} ${pose(545,545,622)} ${rear - 30} 598
      L${rear + 32} 602
      C${rear + 34} ${pose(542,543,595)} ${pose(242,245,296)} ${flank + pose(37,27,0)} ${innerThigh} ${flank}
      C${pose(323,331,353)} ${belly - 20 + 26 * roll} 411 ${belly + 13 - 6 * roll} ${pose(466,451,432)} ${chest}
      Q${pose(480,433,421)} ${pose(576,590,608)} ${fore - 27} 600
      L${fore + 28} 607
      C${fore + 40} ${pose(539,632,632)} ${pose(543,614,613)} ${pose(486,611,624)} ${pose(595,633,638)} ${pose(466,524,538)}
      Q698 ${343 + shoulder} 609 ${233 + shoulder} Z`;
    const coat = c.createLinearGradient(330, 183 + ridge, 290, belly + 36);
    coat.addColorStop(0, '#cd8e62');
    coat.addColorStop(.55, '#d4976b');
    coat.addColorStop(1, '#c9875b');
    fill(coat, outline);
    c.save();
    c.clip(path(outline));
    // One sweep of reflected light and one continuous underside shadow.
    const fold = pose(366, 394, 474) + rise;
    const armpit = pose(411, 471, 494) + rise * .5;
    const shade = c.createLinearGradient(0, fold, 0, 620);
    shade.addColorStop(0, '#c1835b');
    shade.addColorStop(1, '#ab6949');
    fill(shade, `M85 ${pose(565,565,590)}
      C131 ${pose(467,463,553)} 251 ${fold + 95} 308 ${fold}
      C337 ${fold + 51} 422 ${armpit + 39} 488 ${armpit}
      Q456 ${armpit + 40} ${pose(475,452,451)} ${pose(552,570,578)}
      C${pose(491,490,496)} ${pose(512,536,549)} 559 ${pose(530,575,590)} 615 ${pose(386,474,485)}
      L720 650H85Z`);
    fill('#92563e', `M${innerThigh} ${flank}
      C${innerThigh + 23} ${flank - pose(26,20,11)} 310 ${fold + 69} 315 ${fold + 42}
      C330 ${fold + 98} 410 ${armpit + 77} 460 ${armpit + 58}
      Q${pose(451,447,442)} ${armpit + 80} ${fore - 19} 641H${innerThigh}Z`);
    fill('#795238', `M254 ${225 + ridge} Q315 ${184 + ridge} 363 ${180 + ridge}
      L332 ${176 + ridge} Q417 ${140 + mane} 530 ${118 + mane}
      Q435 ${150 + mane} 373 ${191 + ridge} Q329 ${192 + ridge} 254 ${225 + ridge}`);
    line('#efbb90', 10, `M247 ${302 + rump} Q320 ${238 + ridge} 434 ${216 + mane}`);
    line('#eab188', 6, `M158 ${336 + rump} Q182 ${292 + rump} 222 ${268 + ridge}`);
    line('#efbb90', 9, `M403 ${161 + mane} Q452 ${131 + mane} 512 ${127 + mane}`);
    c.restore();
    hoof(rear, 601, -.4 * roll, '#533327');
    hoof(fore, 601, .4 * kneel, '#533327');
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
    const hat = typeof getCap === 'function' ? getCap() : null;
    if (hat) button.style.setProperty('--nap-hat', 0);
    else if (ms <= 620) button.style.setProperty('--nap-hat', 1 - phase(0, 240));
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
      c.translate(141, 350 + hip - 8 * kneel * (1 - roll));
      c.rotate(.35 * roll - .38 * Math.sin(phase(600, 700) * Math.PI));
      c.translate(-143, -350);
      patch(tail);
      c.restore();
      body(kneel, roll, settle, breath);
      c.save();
      c.translate(510, 266 + neck);
      c.rotate(angle);
      c.translate(-510, -266);
      patch(head);
      if (hat) {
        c.save();
        c.translate(257, -68);
        c.scale(2.46, 2.53);
        c.drawImage(hat, 0, 0, 266, 266);
        c.restore();
      }
      const shut = phase(1110, 305);
      if (shut) {
        c.save();
        c.translate(714, 194);
        const arc = mix(-13, 19, shut);
        oval(0, 0, 36, 15, '#d89e72');
        fill('#25241e', `M-27 -3Q-3 ${arc} 26 -5Q-3 19 -27 -3`);
        line('#493024', 4 + 5 * shut, `M-27 -3Q-3 ${arc} 26 -5`);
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
      if (hat) c.drawImage(hat, 260, -73, 665, 665);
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
