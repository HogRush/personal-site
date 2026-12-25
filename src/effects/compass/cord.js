import { armRattle, motion } from "./sound.js?v=20261220-compass";
import * as T from '@@ASSET:assets/vendor/three.js@@';
import { studio } from "./studio.js?v=20261223-compass2";
export function mount(button) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1.38, 1.38, 2.76, -2.76, 0.1, 20);
  camera.position.z = 7;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(228, 456, false);
  const obj = studio(scene, true);
  obj.lid.visible = true;
  obj.rotor.rotation.z = 0.73;
  let opening = 0;
  const anchor = new T.Vector3();
  const eye = new T.Mesh(
    new T.TorusGeometry(0.095, 0.035, 10, 32),
    new T.MeshStandardMaterial({ color: 9987384, metalness: 0.55 }),
  );
  eye.position.set(0, 1.05, -0.18);
  obj.root.add(eye);
  const cap = obj.lid.children[0];
  const face = obj.rotor.children[0].clone();
  face.position.z = 0.39;
  face.scale.setScalar(0.83);
  face.rotation.z = 0.35;
  cap.add(face);
  const gold = new T.MeshStandardMaterial({
    color: 14262354,
    metalness: 0.72,
    roughness: 0.32,
  });
  const rim = new T.Mesh(new T.TorusGeometry(0.636, 0.034, 10, 80), gold);
  rim.position.z = 0.39;
  cap.add(rim);
  const bezel = new T.Mesh(
    new T.CylinderGeometry(0.635, 0.67, 0.172, 64),
    gold,
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = 0.3;
  cap.add(bezel);
  const stud = new T.Mesh(new T.SphereGeometry(0.14, 24, 16), gold);
  stud.position.z = 0.4;
  cap.add(stud);
  let yaw = 0,
    yawVel = 0,
    pitch = 0,
    pitchVel = 0,
    swing = 0,
    swingVel = 0,
    roll = 0,
    drag = null,
    frame = 0,
    last = 0;
  const PITCH_MIN = -0.42,
    PITCH_MAX = 0.72,
    SWING_MAX = 0.46;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const softPitch = (v) =>
    v >= 0
      ? PITCH_MAX * Math.tanh(v / PITCH_MAX)
      : PITCH_MIN * Math.tanh(v / PITCH_MIN);
  const invSoftPitch = (v) => {
    const limit = v >= 0 ? PITCH_MAX : Math.abs(PITCH_MIN);
    const u = clamp(v / limit, -0.985, 0.985);
    return limit * Math.atanh(u);
  };
  function tether() {
    anchor.copy(eye.position).applyMatrix4(obj.root.matrixWorld);
    button.attachCord(anchor.x, anchor.y);
  }
  function draw(force = false) {
    const safePitch = clamp(pitch, PITCH_MIN, PITCH_MAX);
    const rx = -0.14 + safePitch - 0.23 * opening;
    const ry = 0.14 + yaw - 0.1 * opening;
    const rz = -0.025 + roll * (1 - opening);
    obj.root.rotation.set(rx, ry, rz, "YXZ");
    obj.root.position.y = -0.87 * opening;
    button.style.rotate = swing + "rad";
    if (force || draw.rx !== rx || draw.ry !== ry || draw.rz !== rz) {
      renderer.render(scene, camera);
      tether();
      draw.rx = rx;
      draw.ry = ry;
      draw.rz = rz;
    }
  }
  draw(true);
  button.setAttribute("aria-label", "随机探索项目，拖动或用方向键旋转罗盘");
  button.title = "点击随机探索项目 · 拖动甩转";
  button.querySelector(".still").replaceWith(renderer.domElement);
  function settle(now) {
    frame = 0;
    if (drag) return;
    const dt = Math.min(0.035, Math.max(0.001, (now - last) / 1000));
    last = now;
    const before = swing;
    const gOverL = 34;
    swingVel += dt * (-gOverL * Math.sin(swing) - 1.68 * swingVel);
    swing += swingVel * dt;
    if (Math.abs(swing) > SWING_MAX) {
      swing = Math.sign(swing) * SWING_MAX;
      swingVel *= -0.35;
    }
    if (suppress && button.ariaBusy !== "true") {
      const speed = Math.min(
        1,
        Math.abs(swingVel) * 0.34 +
          Math.abs(yawVel) * 0.08 +
          Math.hypot(yaw, pitch) * 0.12,
      );
      if (before * swing < 0 && speed > 0.26) motion(speed * 0.52, true);
    }
    const twistRestore = Math.tanh(yaw / 2.4) * 2.4;
    yawVel += dt * (-10.5 * twistRestore - 2.55 * yawVel);
    yaw += yawVel * dt;
    pitchVel += dt * (-28 * pitch - 4.8 * pitchVel);
    pitch = clamp(pitch + pitchVel * dt, PITCH_MIN, PITCH_MAX);
    roll = clamp(swing * 0.2 + swingVel * 0.024, -0.16, 0.16);
    const energy =
      Math.abs(swing) +
      Math.abs(swingVel) * 0.25 +
      Math.abs(yaw) +
      Math.abs(yawVel) * 0.2 +
      Math.abs(pitch) +
      Math.abs(pitchVel) * 0.2;
    if (energy > 0.0025) {
      draw();
      frame = requestAnimationFrame(settle);
    } else {
      swing = swingVel = yaw = yawVel = pitch = pitchVel = roll = 0;
      draw(true);
    }
  }
  function release(quiet = false) {
    const wasDrag = drag;
    drag = null;
    cancelAnimationFrame(frame);
    frame = 0;
    if (reduced.matches || quiet) {
      swing = swingVel = yaw = yawVel = pitch = pitchVel = roll = 0;
      draw(true);
      return;
    }
    if (wasDrag) {
      const stale = performance.now() - wasDrag.lastMove;
      const keep = stale < 85 ? 1 : stale < 160 ? 1 - (stale - 85) / 75 : 0;
      const vx = wasDrag.svx * keep,
        vy = wasDrag.svy * keep;
      swingVel = clamp(swingVel - vx * 0.0024, -4.4, 4.4);
      yawVel = clamp(vx * 0.014, -18, 18);
      pitchVel = clamp(vy * 0.0045, -4.2, 4.2);
      if (Math.abs(vx) > 240)
        motion(Math.min(1, Math.abs(vx) / 1100) * 0.65, true);
    }
    last = performance.now();
    frame = requestAnimationFrame(settle);
  }
  let suppress = false;
  button.onpointerdown = (e) => {
    if (button.ariaBusy === "true" || !e.isPrimary || e.button !== 0) return;
    cancelAnimationFrame(frame);
    frame = 0;
    button.style.animation = "none";
    suppress = false;
    armRattle();
    button.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      yaw,
      rawPitch: invSoftPitch(pitch),
      swing,
      px: e.clientX,
      py: e.clientY,
      time: e.timeStamp,
      lastMove: performance.now(),
      travel: 0,
      vx: 0,
      vy: 0,
      svx: 0,
      svy: 0,
    };
  };
  button.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!suppress && Math.hypot(dx, dy) < 4) return;
    const dtMs = Math.max(6, e.timeStamp - drag.time);
    const vx = e.clientX - drag.px,
      vy = e.clientY - drag.py;
    const ivx = (vx / dtMs) * 1000,
      ivy = (vy / dtMs) * 1000;
    drag.svx = drag.svx * 0.58 + ivx * 0.42;
    drag.svy = drag.svy * 0.58 + ivy * 0.42;
    drag.lastMove = performance.now();
    const distance = Math.hypot(vx, vy);
    const speed = Math.min(1, distance / Math.max(9, dtMs) / 1.25);
    const reversed = vx * drag.vx + vy * drag.vy < 0;
    const turn = reversed && drag.travel > 21 && distance > 1.5;
    drag.travel += distance;
    if (!suppress || turn || (speed > 0.26 && drag.travel > 146)) {
      motion(speed, turn);
      drag.travel = 0;
    }
    Object.assign(drag, {
      px: e.clientX,
      py: e.clientY,
      time: e.timeStamp,
      vx,
      vy,
    });
    suppress = true;
    yaw = drag.yaw + dx * 0.029;
    pitch = softPitch(drag.rawPitch + dy * 0.02);
    if (!reduced.matches) {
      const pullSwing = clamp(
        drag.swing - 0.34 * Math.tanh(dx / 95),
        -SWING_MAX,
        SWING_MAX,
      );
      const whipSwing = clamp(-drag.svx * 0.00011, -0.12, 0.12);
      const nextSwing = clamp(pullSwing + whipSwing, -SWING_MAX, SWING_MAX);
      swingVel = clamp(((nextSwing - swing) / (dtMs / 1000)) * 0.35, -3.2, 3.2);
      swing = nextSwing;
      roll = clamp(swing * 0.18 - drag.svx * 0.00004, -0.15, 0.15);
    }
    draw();
  };
  button.onlostpointercapture = (e) => {
    if (drag?.id !== e.pointerId) return;
    release(false);
  };
  button.addEventListener(
    "click",
    (e) => {
      if (e.detail && suppress) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  button.onkeydown = (e) => {
    if (button.ariaBusy === "true" || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    armRattle();
    motion(0.4, false);
    const dirX = (e.key === "ArrowRight") - (e.key === "ArrowLeft");
    const dirY = (e.key === "ArrowDown") - (e.key === "ArrowUp");
    yaw += dirX * 0.52;
    pitch = softPitch(invSoftPitch(pitch) + dirY * 0.36);
    if (!reduced.matches && dirX) {
      swingVel = clamp(swingVel - dirX * 1.65, -3.8, 3.8);
      yawVel = clamp(yawVel + dirX * 3.2, -12, 12);
    }
    draw();
    if (!reduced.matches) {
      last = performance.now();
      frame = requestAnimationFrame(settle);
    }
  };
  button.onblur = () => {
    if (!drag) release(false);
  };
  return {
    obj,
    release: () => release(true),
    render(open, angle) {
      opening = open;
      obj.lid.rotation.x = -1.92 * open;
      obj.rotor.rotation.z = angle;
      draw(true);
    },
  };
}
