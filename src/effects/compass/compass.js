import { audio, armRattle, fx } from './sound.js?v=20261220-compass'
import { createGesture } from './gesture.js?v=20261226-gesture1'

const button = document.querySelector('#discover')
if (button) init()

function init() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let pendant, pick = -1, angle = .73, job = 0, load = null, attempts = 0, failed = false

  // The gesture controller lives outside the WebGL module so pointer/keyboard
  // input is accepted from the first frame, while cord.js (Three.js, textures,
  // model) loads and builds in short, yielding chunks.
  const gesture = createGesture(button, {
    change(state) {
      if (pendant) pendant.pose(state)
      else button.style.rotate = state.swing + 'rad'
    },
    ensure() { ready() },
    interrupt() { cancelSpin() },
  })

  // The WebGL compass (Three.js plus model painting) is only imported on
  // intent so it never blocks the first render of /project.
  function ready() {
    if (reduce.matches) return Promise.resolve(null)
    if (pendant) return Promise.resolve(pendant)
    if (failed) return Promise.resolve(null)
    if (!load) {
      const retry = attempts++
      load = import('./cord-20270101.js?v=20270101-texture2' + (retry ? '&retry=' + retry : '')).then(async cord => {
        try { pendant = await cord.mount(button, gesture.state) } catch (error) { console.warn(error); failed = true }
        const canvas = button.querySelector('canvas')
        if (canvas) canvas.setAttribute('aria-hidden', 'true')
        if (pendant) gesture.sync()
        return pendant || null
      }).catch(error => { console.warn(error); load = null; return null })
    }
    return load
  }

  function cancelSpin() {
    if (button.ariaBusy !== 'true') return
    job++
    button.ariaBusy = 'false'
    button.title = '点击随机探索项目 · 拖动旋转'
    if (pendant) pendant.render(0, angle, gesture.state)
  }

  function finish(go) {
    job++
    button.ariaBusy = 'false'
    button.title = '点击随机探索项目 · 拖动旋转'
    if (pendant) {
      pendant.obj.latch.rotation.x = 0
      pendant.render(0, angle, gesture.state)
    }
    if (!go) return
    const target = document.getElementById(pick ? 'work-translate' : 'work-thordata')
    target.scrollIntoView({ behavior: reduce.matches ? 'instant' : 'smooth', block: 'center' })
    target.querySelector('a.po-card-title-link')?.focus({ preventScroll: true })
    if (!reduce.matches) target.animate([{ boxShadow: '0 0 0 3px #b48742,0 0 42px #b4874280' }, { boxShadow: 'none' }], { duration: 1900 })
  }
  const clamp = t => Math.min(1, Math.max(0, t))
  const ease = t => t * t * (3 - 2 * t)

  button.onclick = async () => {
    if (button.ariaBusy === 'true') return finish(true)
    pick = pick < 0 ? +(Math.random() < .5) : 1 - pick
    if (reduce.matches) return finish(true)
    try { armRattle() } catch {}
    if (!pendant) {
      const id = ++job
      button.ariaBusy = 'true'
      button.title = '正在准备罗盘… · 再次点击跳过'
      const p = await ready()
      if (id !== job) return
      if (!p) return finish(true)
    }
    button.ariaBusy = 'true'
    button.title = '再次点击跳过 · Esc 取消'
    gesture.reset()
    try { audio(true) } catch {}
    fx('snap')
    const id = ++job, start = performance.now(), from = angle, tau = 2 * Math.PI
    const delta = 2 * tau + ((pick ? -.98 : 1.12) - from + tau) % tau
    let previous = 0, cue = 0
    const sounds = [[100, 'hinge'], [740, 'stop'], [830, 'spin'], [2760, 'stop'], [3270, 'hinge']]
    function step(now) {
      if (id !== job) return
      const t = now - start
      if (t >= 3830 || reduce.matches) { angle %= tau; fx('close'); finish(true); return }
      while (cue < sounds.length && t >= sounds[cue][0]) fx(sounds[cue++][1])
      const open = ease(clamp((t - 100) / 620)) - ease(clamp((t - 3270) / 525))
      pendant.obj.latch.rotation.x = 1.06 * ease(clamp(t / 100)) * (1 - ease(clamp((t - 390) / 230)))
      const k = clamp((t - 830) / 1290), u = clamp((t - 1890) / 870)
      const rotation = delta * (1 - (1 - k) ** 3 * (1 + 3 * k)) + 1.04 * Math.sin(u * 4.6 * Math.PI) * (1 - u) ** 2
      if (Math.abs(rotation - previous) > .29) { fx('tick', .58); previous = rotation }
      angle = from + rotation
      pendant.render(open, angle, gesture.state)
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  addEventListener('keydown', e => {
    if (button.ariaBusy === 'true' && e.key === 'Escape') finish(false)
  })
  document.addEventListener('pointerdown', e => {
    if (button.ariaBusy === 'true' && !button.contains(e.target)) finish(false)
  })
  const warm = () => {
    if (!reduce.matches) ready()
  }
  let hoverTimer = 0
  // Wait out a quick pass-through so crossing the compass never pays the
  // WebGL setup cost; a deliberate hover still preloads before the click.
  button.addEventListener('pointerenter', e => {
    if (reduce.matches || e.pointerType === 'touch' || pendant || load || failed) return
    clearTimeout(hoverTimer)
    hoverTimer = setTimeout(warm, 120)
  })
  button.addEventListener('pointerleave', () => clearTimeout(hoverTimer))
  button.addEventListener('pointercancel', () => clearTimeout(hoverTimer))
  button.addEventListener('focus', warm)
  // A click that lands before this module has executed is queued by the inline
  // bootstrap in project.html; replay it as soon as the handlers are bound.
  button.dataset.compassReady = '1'
  if (window.__compassQueue) {
    window.__compassQueue = 0
    setTimeout(() => button.click(), 0)
  }
}
