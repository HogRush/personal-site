import { burrows } from './soil.js';
import { hogRig } from './gait.js';
import { orbitPainter } from './orbit.js';
// Coordinates in the artist's 960 × 640 layout. Separate limbs overlap the belly.
export const hogArt = new Image();
hogArt.src = '/assets/hog-v1/boar.webp';
export function gallop({ layer, logo, start, home, title, first, last, rate, power, angle }) {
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
  const width = Math.ceil(w * 2.5),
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
  shadow.style.cssText =
    'width:1px;height:1px;border-radius:50%;background:radial-gradient(ellipse,#804b2870,transparent 69%);pointer-events:none';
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
  const end = at(3400 + hold);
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
  function draw(time) {
    const clock = poseTime(time);
    time = clock + extra;
    // Only the travel clock pauses. Recoil, settling, eyes and orbit have their own clock.
    const ms = clock - Math.min(hold, Math.max(0, clock - 2160));
    const age = clock - 1850;
    const dizzy = phases(clock, 1850, 2060) * (1 - phases(clock, 3140, 3390));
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
      mix(start.left + start.width * 0.5, ready - length, phases(ms, 0, 750)) + (wall - ready) * cruise;
    let cy =
      mix(start.top + start.height * 0.5, ground, phases(ms, 0, 755)) -
      Math.sin(Math.PI * clamp(ms / 755)) * w * 0.18;
    cx += retract * (arrival - (wall - length));
    cy += scale * (24 * land) - 4 * hop * (1 - hop) * w * 0.31;
    cx = mix(cx, resting, back);
    cy = mix(cy, origin, back) - Math.sin(Math.PI * back) * w * 0.52;
    cy += Math.sin(Math.PI * clamp((ms - 3150) / 220)) * w * 0.035;
    const pose = terrain?.(ms, start, home, ready, foot, arrival, ground);
    const whole = pose?.head ? 0 : 1;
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
      stretch = 1 - 0.09 * recoil,
      squish = 1 + 0.045 * recoil;
    const tilt =
      (pose ? pose.tilt + angle * (1 - phases(time, 0, 270)) : angle * (1 - phases(ms, 0, 480))) +
      pitch -
      0.115 * kick -
      0.115 * Math.sin(Math.PI * back);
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
    c.clearRect(-90, -110, 1160, 880);
    if (whole > 0)
      rig({
        age,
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
    orbit(false, age, ax, ay, dizzy, sway);
    if (whole > 0) {
      g.globalAlpha = smooth((whole - 0.1) / 0.22);
      g.drawImage(sheet, -90, -110, 1160, 880);
    }
    orbit(true, age, ax, ay, dizzy, sway);
    if (whole === 0) {
      g.globalAlpha = 1;
      g.drawImage(logo, 251, -75, 670, 670);
    }
    shadow.style.transform = 'translateX(' + (cx - length) + 'px) scaleX(' + (1 - kick * 0.18) + ')';
    shadow.style.opacity =
      0.52 *
      whole *
      (1 - 0.7 * kick) *
      phases(ms, 350, 620) * (1 - phases(ms, 2270, 2490));
  }
  let raf,
    begin = performance.now();
  function loop(now) {
    if (!view.isConnected) return;
    const ms = (now - begin) / rate;
    draw(ms);
    if (ms < end) raf = requestAnimationFrame(loop);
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
    cancel: () => cancelAnimationFrame(raf),
    duration: end,
    impact: at(impact),
    ground,
    arrival: mix(wall - length, W * 0.5, Math.min(0.32, 140 / W)),
    hit(x) {
      return at(contact(x + scale * 29));
    },
  };
}
