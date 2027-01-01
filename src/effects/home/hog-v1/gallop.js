import { burrows } from './soil.js?v=20261215';
import { charge, hogRig } from './gait.js?v=20270101-rig';
import { orbitPainter } from './orbit.js';
// Coordinates in the artist's 960 × 640 layout. Separate limbs overlap the belly.
export const hogArt = new Image();
hogArt.src = '/assets/hog-v1/boar.webp';
export function gallop({ layer, logo, cap, start, home, title, first, last, rate, power, angle }) {
  const W = innerWidth,
    w = home.width,
    k = w / 670,
    wall = W - 5;
  const mix = (a, b, u) => a + (b - a) * u,
    clamp = (x) => Math.max(0, Math.min(1, x));
  const smooth = (x) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };
  const phases = (t, a, b) => smooth((t - a) / (b - a));
  const scale = Math.min((w * 1.1) / 828, (W * 0.216) / 828);
  const ground = Math.min(title.top + title.height * 0.46, title.bottom + 12 - scale * 342);
  const foot = ground + scale * 303;
  const ready = Math.max(scale * 855 + 4, first - 22),
    launch = 910,
    impact = 1600;
  const view = document.createElement('canvas'),
    g = view.getContext('2d');
  const width = Math.ceil(w * (cap ? 3.4 : 2.5)),
    dpr = Math.min(3, devicePixelRatio || 1);
  view.width = view.height = Math.ceil(width * dpr);
  view.style.width = view.style.height = width + 'px';
  view.style.left = view.style.top = '0px';
  view.className = 'gallop';
  layer.append(view);
  const sheet = document.createElement('canvas');
  sheet.width = 928;
  sheet.height = 704;
  const c = sheet.getContext('2d');
  c.scale(0.8, 0.8);
  c.translate(90, 110);
  // Decode the already cached atlas during the head-only lead-in. Reading
  // the Image directly here can stall the first body frame. Never wait for a
  // bitmap or switch sources mid-stride, including when the HTTP cache misses.
  let coat, pending = true;
  function releaseCoat() {
    pending = false;
    coat?.close();
    coat = null;
  }
  async function prepareCoat() {
    if (!window.createImageBitmap || !charge.complete || !charge.naturalWidth) return;
    try {
      const response = await fetch(charge.currentSrc || charge.src, {
        mode: 'same-origin', cache: 'only-if-cached',
      });
      if (!response.ok || !pending) return;
      const blob = await response.blob();
      if (!pending) return;
      const bitmap = await createImageBitmap(blob);
      if (pending && bitmap.width === charge.naturalWidth && bitmap.height === charge.naturalHeight) coat = bitmap;
      else bitmap.close();
    } catch {
      // Cache-only requests and AVIF bitmap support vary by engine.
    }
  }
  prepareCoat();
  const rig = hogRig(c, hogArt),
    orbit = orbitPainter(g);
  const distance = wall - ready,
    cycle = Math.max(990, Math.min(1440, distance / scale / 3.35));
  const progress = (u) => {
    u = clamp(u);
    return u < 0.22 ? (u * u) / (0.44 * 0.89) : (u - 0.11) / 0.89;
  };
  function contact(x) {
    const q = clamp((x - ready) / distance);
    return (
      launch + (impact - launch) * (q < 0.11 / 0.89 ? Math.sqrt(q * 0.44 * 0.89) : q * 0.89 + 0.11)
    );
  }
  const strike = contact(first + (last - first) * 0.41);
  const shadow = document.createElement('div');
  shadow.className = 'hog-shadow';
  layer.prepend(shadow);
  const terrain = burrows(layer, w, scale),
    extra = 670;
  // Map pose times to playback times. Integrate a smooth change of pace so
  // the last strides accelerate into the impact without a hard speed switch.
  const hold = 1230;
  function ramp(t, a, b) {
    if (t <= a) return 0;
    if (t >= b) return t - (a + b) / 2;
    const u = (t - a) / (b - a);
    return (b - a) * u * u * u * (1 - u * 0.5);
  }
  function at(t) {
    return (extra + t) * 1.14 + 0.41 * ramp(t, 560, launch) - 0.55 * ramp(t, 1220, impact);
  }
  const end = at(4490 + hold);
  function poseTime(elapsed) {
    if (elapsed >= at(impact)) return impact + elapsed - at(impact);
    let a = -extra,
      b = impact;
    for (let i = 0; i < 19; i++) {
      const mid = (a + b) * 0.5;
      if (at(mid) < elapsed) a = mid;
      else b = mid;
    }
    return (a + b) * 0.5;
  }
  const lengthPx = 800 * scale;
  shadow.style.width = lengthPx + 'px';
  shadow.style.height = scale * 70 + 'px';
  shadow.style.left = '0px';
  shadow.style.top = foot - scale * 40 + 'px';
  // Keep the airborne cap independent of the body canvas and its burrow clip.
  const flying = cap?.cloneNode();
  if (flying) {
    flying.className = 'flying-cap';
    flying.style.cssText =
      'left:0;top:0;width:266px;height:266px;transform-origin:0 0;visibility:hidden';
    layer.append(flying);
  }
  let launchMatrix,
    released = false;
  function draw(time) {
    // Sample contact even if a slow frame skips the last few pixels of the run.
    if (cap && !released && time >= at(impact)) {
      released = true;
      draw(at(impact) - 0.01);
    }
    const clock = poseTime(time);
    time = clock + extra;
    // Only the travel clock pauses. Recoil, settling, eyes and orbit have their own clock.
    const ms = clock - Math.min(hold, Math.max(0, clock - 2160));
    // Contact drives the eyes. The halo follows, then the feet stagger on landing.
    const sinceHit = clock - impact;
    const recovery = 1 - phases(clock, 3140, 3390);
    const spin = sinceHit < 0 ? 0 : (0.86 + 0.14 * phases(sinceHit, 0, 38)) * recovery;
    const starAge = sinceHit - 76;
    const stars = phases(starAge, 0, 118) * recovery;
    const age = sinceHit - 250;
    const dizzy = phases(sinceHit, 250, 460) * recovery;
    const wave = Math.sin(age * 0.0132) * dizzy;
    const sway = wave * (1 - 0.35 * phases(clock, 2350, 3380));
    const cruise = progress((ms - launch) / (impact - launch));
    const phase = (distance * cruise) / (scale * cycle) + 0.028;
    const drive = phases(ms, 815, 995) * (1 - phases(ms, impact - 75, impact + 60));
    const stride = phase * Math.PI * 2;
    const pulse = (a, b, d) => phases(ms, a, b) * (1 - phases(ms, b, d));
    const flick = pulse(strike - 100, strike + 30, strike + 209);
    const plant = pulse(impact - 127, impact - 16, impact + 110);
    const kick = phases(ms, 1660, 1790) * (1 - phases(ms, 1890, 2190));
    const recoil = phases(ms, impact, impact + 78) * (1 - phases(ms, impact + 78, impact + 255));
    const brace = phases(ms, 576, 809) * (1 - phases(ms, 809, 1005));
    const land = phases(ms, 1870, 2030) * (1 - phases(ms, 2030, 2200));
    const hop = clamp((ms - 1650) / 390),
      back = phases(ms, 2290, 3190);
    const resting = home.left + home.width * 0.5,
      origin = home.top + home.height * 0.5;
    const retract = phases(ms, 1590, 2160),
      length = scale * 415;
    const arrival = mix(wall - length, resting, Math.min(0.32, 140 / W));
    let cx =
      mix(start.left + start.width * 0.5, ready - length, phases(ms, 0, 750)) +
      (wall - ready) * cruise;
    let cy =
      mix(start.top + start.height * 0.5, ground, phases(ms, 0, 755)) -
      Math.sin(Math.PI * clamp(ms / 755)) * w * 0.18;
    cx += retract * (arrival - (wall - length));
    cy += scale * (24 * land) - 4 * hop * (1 - hop) * w * 0.31;
    cx = mix(cx, resting, back);
    cy = mix(cy, origin, back) - Math.sin(Math.PI * back) * w * 0.52;
    cy += Math.sin(Math.PI * clamp((ms - 3150) / 220)) * w * 0.035;
    const pose = terrain?.(ms, start, home, ready, foot, arrival, ground);
    const form = pose?.form ?? (pose?.head ? 1 : 0);
    const whole = 1 - form;
    if (pose) {
      cx = pose.x;
      cy = pose.y;
    }
    const low = phases(ms, 557, 862) * (1 - phases(ms, impact, impact + 165));
    const rock = drive * (13 * Math.sin(stride * 2 - 0.8) - 13);
    const bob =
      dizzy * (18 + 12 * Math.cos(age * 0.022)) +
      36 * brace +
      rock +
      12 * low -
      15 * flick +
      16 * plant +
      24 * land;
    cy += scale * (bob - 24 * land);
    const pitch =
      0.069 * sway +
      drive * 0.051 * Math.sin(stride + 0.25) +
      0.053 * brace -
      0.04 * flick +
      0.032 * plant;
    view.style.clipPath = pose
      ? 'inset(0 0 ' + Math.max(0, cy + width / 2 - pose.lip) + 'px 0)'
      : 'none';
    const sz = mix(k, scale, whole),
      stretch = 1 - 0.09 * recoil - (pose?.spring || 0) * 0.65,
      squish = 1 + 0.045 * recoil + (pose?.spring || 0);
    const tilt =
      (pose ? pose.tilt + angle * (1 - phases(time, 0, 270)) : angle * (1 - phases(ms, 0, 480))) +
      pitch -
      0.115 * kick -
      (pose ? 0 : 0.115 * Math.sin(Math.PI * back));
    const neck =
      dizzy * (0.092 + 0.135 * Math.sin(age * 0.0132 - 0.8)) +
      0.427 * low -
      0.49 * flick +
      0.041 * plant -
      0.24 * recoil +
      0.045 * drive * Math.sin(stride - 0.8) +
      (pose?.neck || 0);
    const flex = drive * Math.cos(stride - 0.91);
    const load = brace + 0.8 * land + 0.6 * recoil;
    const breath = dizzy * Math.sin(age * 0.0095);
    const shoulder = -16 * flex + 16 * plant + 13 * load + 8 * breath;
    const hip = 14 * flex + 18 * brace - 13 * plant + 7 * breath;
    const shiftBody = 23 * sway;
    cx += scale * shiftBody;
    // Project the painted snout through the same neck and body rotations as the atlas.
    // Ease into contact and hold the nose on the edge through compression.
    if (sinceHit > -130 && sinceHit < 175) {
      const a = Math.round(neck / 0.018) * 0.018;
      const noseX = 25 + 351 * Math.cos(a) - 9 * Math.sin(a);
      const noseY = -54 + 351 * Math.sin(a) + 9 * Math.cos(a);
      const tip =
        scale * ((noseX + 41) * stretch * Math.cos(tilt) - noseY * squish * Math.sin(tilt));
      const contactWeight = phases(sinceHit, -130, 0) * (1 - phases(sinceHit, 26, 175));
      cx += (W - tip - (wall - length)) * contactWeight;
    }
    c.clearRect(-90, -110, 1160, 880);
    if (whole > 0) {
      pending = false;
      rig({
        coat,
        age,
        spin,
        sinceHit,
        relax: phases(ms, 3570, 3890),
        fold: pose?.fold || 0,
        blink: Math.max(
          pulse(341, 411, 483),
          pulse(734, 785, 844),
          pulse(2220, 2310, 2450),
          pulse(3000, 3100, 3250),
          pulse(3410, 3500, 3610),
        ),
        alert: pulse(impact - 130, impact - 35, impact + 25) + pulse(3110, 3280, 3400),
        dizzy,
        sway,
        flex,
        shoulder,
        hip,
        shiftBody,
        load,
        phase,
        cycle,
        drive,
        brace,
        reach: pose?.reach || 0,
        tuck: pose?.tuck || 0,
        pitch: pitch + (pose?.reach || pose?.tuck ? pose.tilt : 0),
        bob,
        leap: kick,
        plant,
        land,
        neck,
        grip: pose?.grip || 0,
        lipY: (foot - cy) / scale + 320 + bob,
        shift: (ready - length - cx) / scale,
      });
    }
    view.style.transform = 'translate3d(' + (cx - width / 2) + 'px,' + (cy - width / 2) + 'px,0)';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, width);
    g.translate(width / 2, width / 2);
    g.rotate(tilt);
    const startBlend = 1 - phases(time, 0, 420);
    g.scale(
      sz * stretch * (1 + startBlend * 0.1 * power),
      sz * squish * (1 - startBlend * 0.2 * power),
    );
    g.translate(-mix(586, 484, whole), -mix(260, 320, whole));
    // Anchor to the rotated ear, with a small lag on the ring plane.
    const ax = 509 + 87 * Math.cos(neck) + 240 * Math.sin(neck);
    const ay = 266 + 87 * Math.sin(neck) - 240 * Math.cos(neck) - 32 + 9 * Math.sin(age * 0.011);
    orbit(false, starAge, ax, ay, stars, sway);
    if (whole > 0) {
      if (form > 0) {
        // Keep a solid silhouette. Reveal the resting artwork behind the curling body.
        g.save();
        g.globalAlpha = phases(ms, 3550, 3730);
        g.drawImage(logo, 251, -75, 670, 670);
        g.restore();
        c.save();
        c.globalCompositeOperation = 'destination-out';
        // Blend the coat as a whole. Keep the eye and muzzle sharp until they register.
        const blend = phases(ms, 3650, 4100);
        const faceBlend = phases(ms, 3810, 3980);
        const mask = c.createLinearGradient(485, 0, 668, 0);
        mask.addColorStop(0, 'rgba(0,0,0,' + blend + ')');
        mask.addColorStop(1, 'rgba(0,0,0,' + faceBlend + ')');
        c.fillStyle = mask;
        c.fillRect(-90, -110, 1160, 880);
        c.restore();
      }
      g.save();
      if (ms > 3470) {
        // The back rounds in first. The lower curve then meets the logo's haunch.
        const r = phases(ms, 3440, 3860);
        const v = phases(ms, 3520, 3910);
        const x = mix(-95, 277, r),
          y = mix(420, 382, r);
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(
          x + 35,
          mix(-170, 232, r),
          mix(250, 391, r),
          mix(-126, 123, r),
          532,
          mix(-125, 100, r),
        );
        g.lineTo(532, -104);
        g.lineTo(990, -104);
        g.lineTo(990, 680);
        g.lineTo(810, 680);
        g.lineTo(734, mix(680, 370, v));
        g.quadraticCurveTo(655, mix(710, 458, v), 592, mix(710, 411, v));
        g.bezierCurveTo(490, mix(710, 491, v), mix(-90, 350, r), mix(690, 506, v), x, y);
        g.clip();
      }
      g.drawImage(sheet, -90, -110, 1160, 880);
      g.restore();
    } else {
      g.drawImage(logo, 251, -75, 670, 670);
    }
    orbit(true, starAge, ax, ay, stars, sway);
    if (cap?.naturalWidth) {
      g.save();
      if (clock < impact && whole) {
        g.translate(509, 266);
        g.rotate(neck);
        g.translate(-509, -266);
        g.translate(257, -68);
        g.scale(2.46, 2.53);
        g.translate(119, 77);
        g.rotate(-0.014 * drive * Math.cos(stride - 0.3));
        g.translate(-119, -77);
      } else {
        g.translate(251, -75);
        g.scale(670 / 266, 670 / 266);
      }
      if (clock < impact) {
        if (whole) {
          g.save();
          g.globalCompositeOperation = 'source-atop';
          g.fillStyle = '#62311848';
          g.beginPath();
          g.moveTo(53, 104);
          g.quadraticCurveTo(110, 63, 179, 78);
          g.lineTo(180, 84);
          g.quadraticCurveTo(110, 70, 55, 110);
          g.fill();
          g.restore();
        }
        g.drawImage(cap, 0, 0, 266, 266);
        const m = g.getTransform();
        launchMatrix = new DOMMatrix([
          m.a / dpr,
          m.b / dpr,
          m.c / dpr,
          m.d / dpr,
          cx - width / 2 + m.e / dpr,
          cy - width / 2 + m.f / dpr,
        ]);
      } else if (clock < impact + 1030 && launchMatrix) {
        const t = clamp((clock - impact) / 1030);
        const z = 1 - 0.24 * t;
        const flight = new DOMMatrix()
          .translate(
            -w * (2.2 * t - 0.36 * t * t),
            w * (-6.8 * t + 7.65 * t * t - 0.26 * Math.sin(Math.PI * clamp(t / 0.34)) ** 2),
          )
          .multiply(launchMatrix)
          .translate(106, 62)
          .rotate(326 * t)
          .scale(z)
          .translate(-106, -62);
        flying.style.visibility = 'visible';
        flying.style.transform = flight.toString();
        flying.style.opacity = 1 - phases(t, 0.69, 0.99);
      } else {
        flying.style.visibility = 'hidden';
        if (ms >= 3780) {
          const u = clamp((ms - 3780) / 338);
          const fall = u * u * (2.55 - 1.55 * u);
          const bounce = Math.sin(Math.PI * clamp((ms - 4118) / 215)) ** 2;
          g.globalAlpha = phases(ms, 3780, 3910);
          g.translate(120 - 40 * (1 - fall), 73 - 188 * (1 - fall) - 13 * bounce);
          g.rotate(-0.58 * (1 - fall) + 0.075 * bounce);
          g.translate(-120, -73);
          g.drawImage(cap, 0, 0, 266, 266);
        }
      }
      g.restore();
    }
    shadow.style.transform =
      'translateX(' + (cx - length) + 'px) scaleX(' + (1 - kick * 0.18) + ')';
    shadow.style.opacity =
      0.52 * whole * (1 - 0.7 * kick) * phases(ms, 350, 620) * (1 - phases(ms, 2270, 2490));
  }
  let raf,
    begin = performance.now();
  function loop(now) {
    if (!view.isConnected) return releaseCoat();
    const ms = (now - begin) / rate;
    draw(ms);
    if (ms < end) raf = requestAnimationFrame(loop);
    else releaseCoat();
  }
  draw(0);
  raf = requestAnimationFrame(loop);
  const steps = [];
  for (let j = 0; j < distance / (scale * cycle); j++) {
    const x = ready + (j + 0.218 - 0.028) * cycle * scale;
    if (x < wall) steps.push({ x: x - 625 * scale, y: foot, time: at(contact(x)) });
  }
  return {
    steps,
    started: begin,
    launch: at(launch),
    cancel() { cancelAnimationFrame(raf); releaseCoat(); },
    duration: end,
    impact: at(impact),
    ground,
    arrival: mix(wall - length, W * 0.5, Math.min(0.32, 140 / W)),
    hit(x) {
      return at(contact(x + scale * 29));
    },
  };
}
