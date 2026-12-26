import { armRattle, motion } from './sound.js?v=20261220-compass'

const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const PITCH_MIN = -0.42
const PITCH_MAX = 0.72
const SWING_MAX = 0.46

// Input and pendulum physics live here, outside the WebGL module, so the
// compass starts responding on the first pointer/key press instead of waiting
// for Three.js, the model and the first frame. `hooks.change(state)` paints the
// live pose (CSS fallback before the pendant mounts, WebGL after).
export function createGesture(button, hooks) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let yaw = 0,
    yawVel = 0,
    pitch = 0,
    pitchVel = 0,
    swing = 0,
    swingVel = 0,
    roll = 0,
    drag = null,
    frame = 0,
    last = 0,
    suppress = false,
    captured = false

  const state = {
    get yaw() { return yaw },
    get pitch() { return pitch },
    get swing() { return swing },
    get roll() { return roll },
  }
  const softPitch = (v) =>
    v >= 0 ? PITCH_MAX * Math.tanh(v / PITCH_MAX) : PITCH_MIN * Math.tanh(v / PITCH_MIN)
  const invSoftPitch = (v) => {
    const limit = v >= 0 ? PITCH_MAX : Math.abs(PITCH_MIN)
    const u = clamp(v / limit, -0.985, 0.985)
    return limit * Math.atanh(u)
  }
  function publish() {
    hooks.change?.(state)
  }
  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }
  function settle(now) {
    frame = 0
    if (drag) return
    const dt = Math.min(0.035, Math.max(0.001, (now - last) / 1000))
    last = now
    const before = swing
    const gOverL = 34
    swingVel += dt * (-gOverL * Math.sin(swing) - 1.68 * swingVel)
    swing += swingVel * dt
    if (Math.abs(swing) > SWING_MAX) {
      swing = Math.sign(swing) * SWING_MAX
      swingVel *= -0.35
    }
    if (suppress && button.ariaBusy !== 'true') {
      const speed = Math.min(
        1,
        Math.abs(swingVel) * 0.34 +
          Math.abs(yawVel) * 0.08 +
          Math.hypot(yaw, pitch) * 0.12,
      )
      if (before * swing < 0 && speed > 0.26) motion(speed * 0.52, true)
    }
    const twistRestore = Math.tanh(yaw / 2.4) * 2.4
    yawVel += dt * (-10.5 * twistRestore - 2.55 * yawVel)
    yaw += yawVel * dt
    pitchVel += dt * (-28 * pitch - 4.8 * pitchVel)
    pitch = clamp(pitch + pitchVel * dt, PITCH_MIN, PITCH_MAX)
    roll = clamp(swing * 0.2 + swingVel * 0.024, -0.16, 0.16)
    const energy =
      Math.abs(swing) +
      Math.abs(swingVel) * 0.25 +
      Math.abs(yaw) +
      Math.abs(yawVel) * 0.2 +
      Math.abs(pitch) +
      Math.abs(pitchVel) * 0.2
    if (energy > 0.0025) {
      publish()
      frame = requestAnimationFrame(settle)
    } else {
      swing = swingVel = yaw = yawVel = pitch = pitchVel = roll = 0
      publish()
    }
  }
  function release(quiet = false) {
    const wasDrag = drag
    drag = null
    stop()
    if (reduced.matches || quiet) {
      swing = swingVel = yaw = yawVel = pitch = pitchVel = roll = 0
      publish()
      return
    }
    if (wasDrag) {
      const stale = performance.now() - wasDrag.lastMove
      const keep = stale < 85 ? 1 : stale < 160 ? 1 - (stale - 85) / 75 : 0
      const vx = wasDrag.svx * keep,
        vy = wasDrag.svy * keep
      swingVel = clamp(swingVel - vx * 0.0024, -4.4, 4.4)
      yawVel = clamp(vx * 0.014, -18, 18)
      pitchVel = clamp(vy * 0.0045, -4.2, 4.2)
      if (Math.abs(vx) > 240) motion(Math.min(1, Math.abs(vx) / 1100) * 0.65, true)
    }
    last = performance.now()
    frame = requestAnimationFrame(settle)
  }
  function reset() {
    drag = null
    stop()
    swing = swingVel = yaw = yawVel = pitch = pitchVel = roll = 0
    publish()
  }
  button.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    stop()
    button.style.animation = 'none'
    suppress = false
    captured = false
    try { armRattle() } catch {}
    hooks.ensure?.()
    try {
      button.setPointerCapture(e.pointerId)
      captured = true
    } catch {}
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
    }
  }
  button.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      release(false)
      return
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!suppress && Math.hypot(dx, dy) < 4) return
    if (!suppress && button.ariaBusy === 'true') hooks.interrupt?.()
    const dtMs = Math.max(6, e.timeStamp - drag.time)
    const vx = e.clientX - drag.px,
      vy = e.clientY - drag.py
    const ivx = (vx / dtMs) * 1000,
      ivy = (vy / dtMs) * 1000
    drag.svx = drag.svx * 0.58 + ivx * 0.42
    drag.svy = drag.svy * 0.58 + ivy * 0.42
    drag.lastMove = performance.now()
    const distance = Math.hypot(vx, vy)
    const speed = Math.min(1, distance / Math.max(9, dtMs) / 1.25)
    const reversed = vx * drag.vx + vy * drag.vy < 0
    const turn = reversed && drag.travel > 21 && distance > 1.5
    drag.travel += distance
    if (!suppress || turn || (speed > 0.26 && drag.travel > 146)) {
      motion(speed, turn)
      drag.travel = 0
    }
    Object.assign(drag, {
      px: e.clientX,
      py: e.clientY,
      time: e.timeStamp,
      vx,
      vy,
    })
    suppress = true
    yaw = drag.yaw + dx * 0.029
    pitch = softPitch(drag.rawPitch + dy * 0.02)
    if (!reduced.matches) {
      const pullSwing = clamp(
        drag.swing - 0.34 * Math.tanh(dx / 95),
        -SWING_MAX,
        SWING_MAX,
      )
      const whipSwing = clamp(-drag.svx * 0.00011, -0.12, 0.12)
      const nextSwing = clamp(pullSwing + whipSwing, -SWING_MAX, SWING_MAX)
      swingVel = clamp(((nextSwing - swing) / (dtMs / 1000)) * 0.35, -3.2, 3.2)
      swing = nextSwing
      roll = clamp(swing * 0.18 - drag.svx * 0.00004, -0.15, 0.15)
    }
    publish()
  }
  button.onlostpointercapture = (e) => {
    if (drag?.id !== e.pointerId) return
    release(false)
  }
  button.addEventListener(
    'click',
    (e) => {
      if (e.detail && suppress) {
        e.stopImmediatePropagation()
        e.preventDefault()
      }
    },
    true,
  )
  button.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    if (button.ariaBusy === 'true') hooks.interrupt?.()
    stop()
    button.style.animation = 'none'
    try { armRattle() } catch {}
    motion(0.4, false)
    hooks.ensure?.()
    const dirX = (e.key === 'ArrowRight') - (e.key === 'ArrowLeft')
    const dirY = (e.key === 'ArrowDown') - (e.key === 'ArrowUp')
    yaw += dirX * 0.52
    pitch = softPitch(invSoftPitch(pitch) + dirY * 0.36)
    if (!reduced.matches && dirX) {
      swingVel = clamp(swingVel - dirX * 1.65, -3.8, 3.8)
      yawVel = clamp(yawVel + dirX * 3.2, -12, 12)
    }
    publish()
    if (!reduced.matches) {
      last = performance.now()
      frame = requestAnimationFrame(settle)
    }
  }
  function endDrag(e) {
    if (!drag) return
    if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return
    release(false)
  }
  button.onblur = () => {
    if (drag) release(false)
  }
  // Pointer capture is best-effort (synthetic pointers / older WebKit): always
  // keep window-level release and move fallbacks so a drag can never stick.
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)
  window.addEventListener('blur', () => endDrag())
  window.addEventListener('pointermove', (e) => {
    if (!drag || captured || e.pointerId !== drag.id || e.target === button) return
    button.onpointermove(e)
  })
  return {
    state,
    reset,
    sync: publish,
    stop,
    get dragging() { return !!drag },
    get suppressed() { return suppress },
  }
}
