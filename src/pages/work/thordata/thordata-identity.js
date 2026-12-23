// 电影级钢铁侠 JARVIS 光学项目识别系统（Project ID Optical Acquisition HUD）
// 直接融入 Three.js WebGL 光学合成管线，共享头盔球面畸变、RGB 色差、多级 Bloom 与景深视差。
const clamp = x => Math.max(0, Math.min(1, x))
const smooth = x => { const k = clamp(x); return k * k * (3 - 2 * k) }
const easeOut = x => 1 - (1 - clamp(x)) ** 3
const tau = Math.PI * 2
const BRAND_PATH = 'M1 25.305L2.17278 25.3059L20.2143 7.26444L20.213 6.09197L24.908 10.787L23.7353 10.7857L5.69392 28.8271L5.69499 30L1 25.305ZM17.2209 5.02285L14.2901 7.95366L12.1732 5.8368L7.61418 10.3958L9.73104 12.5127L6.80023 15.4435L2.77739 11.4204V9.37021L11.1477 1H13.1983L17.2209 5.02285ZM25.9771 13.7791L23.0463 16.7099L25.1632 18.8268L20.6042 23.3858L18.4873 21.269L15.5565 24.1998L19.5796 28.2226H21.6298L30 19.8523V17.8016L25.9771 13.7791Z'
const DECODE_GLYPHS = '0123456789ABCDEFXΔΩΣ#/'

// 绘制物理光学点光源（中心过曝白核 + 柔和衰减晕）
function drawOpticalFlare(c, x, y, rx, ry, color, alpha = 1) {
 c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.scale(rx, ry)
 const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
 g.addColorStop(0, '#ffffff'); g.addColorStop(0.14, color + 'ee')
 g.addColorStop(0.42, color + '55'); g.addColorStop(1, color + '00')
 c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore()
}

// 创建高分辨率（2x）Additive Blending 光学透明玻璃平面
function makeOpticalPlane(T, w, h, z, drawFn) {
 const cv = document.createElement('canvas')
 cv.width = Math.ceil(w * 2); cv.height = Math.ceil(h * 2)
 const c = cv.getContext('2d')
 c.scale(2, 2); c.translate(w / 2, h / 2)
 if (drawFn) drawFn(c, w, h)
 const tex = new T.CanvasTexture(cv)
 tex.anisotropy = 4
 const geo = new T.PlaneGeometry(w, h)
 const mat = new T.MeshBasicMaterial({
  map: tex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, opacity: 1
 })
 const mesh = new T.Mesh(geo, mat)
 mesh.position.z = z
 return { mesh, cv, c, tex, mat, w, h }
}

export function projectReader(shell, title, ctx3d) {
 // 柔和无边界光学暗场托底（仅增强浅色页面对比度，绝不使用实心塑料卡片）
 const well = document.createElement('div')
 well.className = 'id-optical-well'
 well.setAttribute('aria-hidden', 'true')
 well.hidden = true
 shell.prepend(well)

 // 浅色模式专用极细偏振投影层（解决白底上 WebGL screen 混合细线对比度不足问题）
 const lightSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
 lightSvg.setAttribute('class', 'id-light-reticle')
 lightSvg.setAttribute('aria-hidden', 'true')
 lightSvg.hidden = true
 lightSvg.innerHTML = '<path class="lr-frame" stroke-width="1.25"/><path class="lr-lead" stroke-width="1.05" stroke-linecap="round"/><circle class="lr-dot" r="3.2" stroke-width="1.2"/>'
 shell.append(lightSvg)
 const lrFrame = lightSvg.querySelector('.lr-frame')
 const lrLead = lightSvg.querySelector('.lr-lead')
 const lrDot = lightSvg.querySelector('.lr-dot')

 const name = title.textContent.trim().toUpperCase()
 const eyebrow = title.parentElement.querySelector('.cs-eyebrow')
 const back = document.querySelector('.article-back')
 const brandPath2D = typeof Path2D !== 'undefined' ? new Path2D(BRAND_PATH) : null

 if (!ctx3d || !ctx3d.T || !ctx3d.scene) {
  let done = false
  return {
   measure() {},
   frame(t, _y, _end, _mx, _my, onLock) { if (t > 1.2 && !done) { done = true; onLock() } },
   clear() { done = false; well.hidden = true; lightSvg.hidden = true },
   dispose() { well.remove(); lightSvg.remove() }
  }
 }

 const { T, scene } = ctx3d
 const root = new T.Group(); root.visible = false; scene.add(root)
 const reticleGroup = new T.Group(); reticleGroup.visible = false; scene.add(reticleGroup)
 const IRIS_X = -176, IRIS_Y = 0

 // Layer 0 (Z = -28): 远景光学坐标网与外围极细刻度环
 const backGrid = makeOpticalPlane(T, 620, 230, -28, c => {
  c.save(); c.translate(IRIS_X, IRIS_Y)
  c.strokeStyle = '#5bb8f538'; c.lineWidth = 0.7
  c.beginPath(); c.arc(0, 0, 92, 0, tau); c.stroke()
  c.setLineDash([2, 6]); c.beginPath(); c.arc(0, 0, 84, 0, tau); c.stroke(); c.setLineDash([])
  c.strokeStyle = '#7ad4ff48'; c.fillStyle = '#7ad4ff66'
  c.font = '500 7.5px Menlo, Consolas, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'
  for (let i = 0; i < 4; i++) {
   const a = i * Math.PI / 2, cos = Math.cos(a), sin = Math.sin(a)
   c.beginPath(); c.moveTo(cos * 94, sin * 94); c.lineTo(cos * 105, sin * 105); c.stroke()
  }
  c.fillText('000', 0, -109); c.fillText('180', 0, 109); c.fillText('270', -112, 0)
  c.restore()
  c.strokeStyle = '#4ea8e826'; c.lineWidth = 0.65
  for (let x = -64; x <= 256; x += 32) {
   c.beginPath(); c.moveTo(x, -52); c.lineTo(x, -46); c.stroke()
   c.beginPath(); c.moveTo(x, 46); c.lineTo(x, 52); c.stroke()
  }
  c.strokeStyle = '#6ec8ff22'
  c.beginPath(); c.moveTo(-78, -56); c.lineTo(258, -56); c.stroke()
  c.beginPath(); c.moveTo(-78, 56); c.lineTo(258, 56); c.stroke()
 })
 root.add(backGrid.mesh)

 // Layer 1A (Z = -10): 外层 120 刻度精密游标环
 const outerRing = makeOpticalPlane(T, 210, 210, -10, c => {
  c.strokeStyle = '#8edcff55'; c.lineWidth = 0.85
  c.beginPath(); c.arc(0, 0, 77, 0, tau); c.stroke()
  for (let i = 0; i < 120; i++) {
   const a = i * tau / 120, isMajor = i % 15 === 0, isMid = i % 5 === 0
   const len = isMajor ? 7.5 : isMid ? 4.2 : 2.1
   c.save(); c.rotate(a)
   c.strokeStyle = isMajor ? '#e8fbffdd' : isMid ? '#8cd8ff88' : '#58b4e84a'
   c.lineWidth = isMajor ? 1.3 : 0.75
   c.beginPath(); c.moveTo(77, 0); c.lineTo(77 - len, 0); c.stroke(); c.restore()
  }
  const segs = [[0.15, 1.12, '#c8f4ffaa', 1.6], [2.05, 2.75, '#76d4ff88', 1.2], [3.6, 4.95, '#e2f9ffbb', 1.5], [5.4, 5.88, '#ffb86b99', 1.7]]
  for (const [a0, a1, col, lw] of segs) {
   c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, 81.5, a0, a1); c.stroke()
  }
  drawOpticalFlare(c, 81.5 * Math.cos(0.15), 81.5 * Math.sin(0.15), 11, 11, '#78e0ff', 0.8)
  drawOpticalFlare(c, 81.5 * Math.cos(5.64), 81.5 * Math.sin(5.64), 10, 10, '#ffb460', 0.75)
 })
 outerRing.mesh.position.set(IRIS_X, IRIS_Y, -10)
 root.add(outerRing.mesh)

 // Layer 1B (Z = -4): 开放式航空 HUD 上下光学导轨骨架（零塑料底板）
 const frameGuides = makeOpticalPlane(T, 600, 200, -4, c => {
  c.strokeStyle = '#92dcff68'; c.lineWidth = 0.9
  c.beginPath(); c.moveTo(-98, -46); c.lineTo(-82, -56); c.lineTo(246, -56); c.lineTo(260, -44); c.stroke()
  c.beginPath(); c.moveTo(-98, 46); c.lineTo(-82, 56); c.lineTo(246, 56); c.lineTo(260, 44); c.stroke()
  c.strokeStyle = '#e8fbffcc'; c.lineWidth = 1.4
  c.beginPath(); c.moveTo(-82, -56); c.lineTo(-28, -56); c.stroke()
  c.beginPath(); c.moveTo(196, -56); c.lineTo(246, -56); c.stroke()
  c.beginPath(); c.moveTo(-82, 56); c.lineTo(-36, 56); c.stroke()
  c.beginPath(); c.moveTo(204, 56); c.lineTo(246, 56); c.stroke()
  c.strokeStyle = '#8ad8ff80'; c.lineWidth = 1.0
  c.beginPath(); c.moveTo(264, -36); c.lineTo(270, -28); c.lineTo(270, 28); c.lineTo(264, 36); c.stroke()
  c.strokeStyle = '#ffb868bb'; c.lineWidth = 1.5
  c.beginPath(); c.moveTo(274, -14); c.lineTo(274, -4); c.stroke()
  c.beginPath(); c.moveTo(274, 4); c.lineTo(274, 14); c.stroke()
  c.strokeStyle = '#7ecfff66'; c.lineWidth = 0.8
  for (let i = 0; i <= 64; i++) {
   const x = -72 + i * 5, h = i % 8 === 0 ? 6 : i % 4 === 0 ? 3.8 : 2
   c.beginPath(); c.moveTo(x, 42); c.lineTo(x, 42 + h); c.stroke()
  }
 })
 root.add(frameGuides.mesh)

 // Layer 2A (Z = +6): 中层琥珀金战术游标环
 const vernierRing = makeOpticalPlane(T, 180, 180, 6, c => {
  c.strokeStyle = '#ffb464bb'; c.lineWidth = 1.65
  c.setLineDash([28, 8, 5, 6, 14, 24, 38, 12])
  c.beginPath(); c.arc(0, 0, 61, 0, tau); c.stroke()
  c.strokeStyle = '#a4e8ff77'; c.lineWidth = 0.75
  c.setLineDash([42, 16, 10, 22])
  c.beginPath(); c.arc(0, 0, 55, 0, tau); c.stroke(); c.setLineDash([])
  for (let i = 0; i < 60; i++) {
   if (i % 15 > 9) continue
   c.save(); c.rotate(i * tau / 60)
   c.strokeStyle = i % 5 === 0 ? '#ffd296cc' : '#ff9e4266'
   c.lineWidth = i % 5 === 0 ? 1.15 : 0.7
   c.beginPath(); c.moveTo(52, 0); c.lineTo(47.5, 0); c.stroke(); c.restore()
  }
  c.fillStyle = '#ffe0a8ee'
  for (const dir of [-1, 1]) {
   c.beginPath(); c.moveTo(-3.2, dir * 66); c.lineTo(3.2, dir * 66); c.lineTo(0, dir * 60.5); c.closePath(); c.fill()
  }
  drawOpticalFlare(c, 0, -63, 12, 8, '#ffbe70', 0.65)
 })
 vernierRing.mesh.position.set(IRIS_X, IRIS_Y, 6)
 root.add(vernierRing.mesh)

 // Layer 2B (Z = +10): 内层高速雷达扫频扇形光束
 const sweepRing = makeOpticalPlane(T, 140, 140, 10, c => {
  for (let i = 0; i < 28; i++) {
   const a0 = -i * 0.042, a1 = a0 - 0.048, k = (1 - i / 28) ** 1.8
   c.strokeStyle = `rgba(120, 228, 255, ${(0.36 * k).toFixed(3)})`
   c.lineWidth = 14; c.beginPath(); c.arc(0, 0, 39, a1, a0); c.stroke()
  }
  c.strokeStyle = '#ffffff'; c.lineWidth = 1.4
  c.beginPath(); c.moveTo(26, 0); c.lineTo(49, 0); c.stroke()
  drawOpticalFlare(c, 45, 0, 11, 11, '#84ecff', 0.9)
 })
 sweepRing.mesh.position.set(IRIS_X, IRIS_Y, 10)
 root.add(sweepRing.mesh)

 // 动态光学渲染平面：背层重影(Z=-12) + 主读数层(Z=+12) + 前景光晕层(Z=+26) + 全屏锁定层(Z=0)
 const ghostTextLayer = makeOpticalPlane(T, 380, 120, -12)
 ghostTextLayer.mesh.position.set(92, 0, -12); root.add(ghostTextLayer.mesh)
 const hudLayer = makeOpticalPlane(T, 600, 200, 12); root.add(hudLayer.mesh)
 const flareLayer = makeOpticalPlane(T, 640, 240, 26); root.add(flareLayer.mesh)
 const linkPlane = makeOpticalPlane(T, 1450, 900, 0); reticleGroup.add(linkPlane.mesh)

 let rect, W = 1280, H = 800, U = 1, light = false
 let panelWx = 0, panelWy = 160, panelScale = 1
 let titleVisible = false, avoidX = 0, caught = null, identified = false
 let flareBlank = true, reticleBlank = true

 function clear() {
  root.visible = false; reticleGroup.visible = false; well.hidden = true; lightSvg.hidden = true
  identified = false; caught = null
 }

 function dispose() {
  clear()
  for (const p of [backGrid, outerRing, frameGuides, vernierRing, sweepRing, ghostTextLayer, hudLayer, flareLayer, linkPlane]) {
   p.tex.dispose(); p.mat.dispose(); p.mesh.geometry.dispose()
  }
  scene.remove(root); scene.remove(reticleGroup)
  well.remove(); lightSvg.remove()
 }

 function measure(w, h, unitScale) {
  W = w; H = h; U = unitScale || Math.min(h / 900, w / 1450)
  rect = title.getBoundingClientRect()
  light = !document.documentElement.classList.contains('dark')
  const mobile = w < 700
  const vw = W / U, vh = H / U
  if (Math.abs(linkPlane.w - vw) > 4 || Math.abs(linkPlane.h - vh) > 4) {
   linkPlane.w = vw; linkPlane.h = vh
   linkPlane.cv.width = Math.min(2400, Math.ceil(W * Math.min(devicePixelRatio, 1.5)))
   linkPlane.cv.height = Math.min(1600, Math.ceil(H * Math.min(devicePixelRatio, 1.5)))
   linkPlane.mesh.geometry.dispose()
   linkPlane.mesh.geometry = new T.PlaneGeometry(vw, vh)
  }
  const label = { top: 0, right: 0, bottom: 0 }
  if (eyebrow) {
   const r = document.createRange(); r.selectNodeContents(eyebrow)
   Object.assign(label, r.getBoundingClientRect())
  }
  const backBox = back ? back.getBoundingClientRect() : { top: 0, bottom: 0 }
  const baseW = 560, baseH = 176
  const sScreen = Math.min(1.04, (w - 24) / baseW, mobile ? 0.84 : Math.max(0.76, w / 1320), h / 620)
  const slot = label.top - backBox.bottom
  const compact = mobile && slot > 56 && backBox.top > 0 && label.top < h * 0.36
  const finalScreenScale = compact ? Math.min(sScreen, 0.72) : sScreen
  const halfH = (baseH * finalScreenScale) / 2
  let cx = w * 0.5, cy = Math.min(h * 0.245, 224)
  titleVisible = rect.width > 0 && rect.top > -16 && rect.bottom < h + 16
  if (titleVisible) {
   const ceiling = rect.top
   if (ceiling > halfH * 2 + 24) cy = Math.min(cy, ceiling - halfH - 16)
  }
  cy = compact ? (label.top + backBox.bottom) / 2 : Math.max(halfH + Math.min(h * 0.11, 88), cy)
  if (titleVisible && cy + halfH + 10 > rect.top && cy - halfH < rect.bottom + 10) {
   if (rect.top > halfH * 2 + 24) cy = rect.top - halfH - 16
   else if (w - rect.right > baseW * finalScreenScale + 42) {
    cx = rect.right + 28 + (baseW * finalScreenScale) / 2
    cy = Math.max(halfH + 20, Math.min(h - halfH - 20, rect.top + rect.height / 2))
   } else if (rect.bottom + halfH * 2 + 18 < h) cy = rect.bottom + halfH + 18
   else titleVisible = false
  }
  avoidX = label.right + 12
  panelScale = finalScreenScale / U
  panelWx = (cx - W / 2) / U
  panelWy = (H / 2 - cy) / U
  const wellW = baseW * finalScreenScale * 1.24, wellH = baseH * finalScreenScale * 1.18
  Object.assign(well.style, { width: wellW + 'px', height: wellH + 'px', left: (cx - wellW / 2) + 'px', top: (cy - wellH * 0.5) + 'px' })
 }

 function paintHud(t, q, done, settle, pulse) {
  const { c, w, h, tex } = hudLayer
  c.save(); c.setTransform(2, 0, 0, 2, w, h); c.clearRect(-w / 2, -h / 2, w, h)
  const white = '#f4fdff', amber = '#ffbd6d', hotAmber = '#ff8f32'

  // A. 左侧光学瞳孔：四向微准星 + Thordata 全息线框与光束充能重构
  c.save(); c.translate(IRIS_X, IRIS_Y)
  const aimSpread = 1 + (1 - easeOut(q * 1.6)) * 0.45
  const aimAlpha = (1 - smooth((q - 0.55) / 0.35)) * 0.85
  if (aimAlpha > 0.01) {
   c.save(); c.globalAlpha = aimAlpha; c.strokeStyle = done ? amber : '#a4ecff'; c.lineWidth = 1.1
   const d = 22 * aimSpread, l = 7
   for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    c.beginPath(); c.moveTo(sx * d, sy * (d - l)); c.lineTo(sx * d, sy * d); c.lineTo(sx * (d - l), sy * d); c.stroke()
   }
   c.restore()
  }
  if (brandPath2D) {
   const revealK = smooth((q - 0.14) / 0.72)
   if (revealK > 0.01) {
    c.save(); c.translate(-22.5, -22.5); c.scale(1.45, 1.45)
    c.strokeStyle = done ? '#ffcf88cc' : '#80e4ffaa'; c.lineWidth = 0.75
    c.globalAlpha = Math.min(1, revealK * 2.2) * (done ? 0.55 : 0.9); c.stroke(brandPath2D)
    const clipY = 31 * (1 - revealK)
    c.save(); c.beginPath(); c.rect(-2, clipY, 35, 35); c.clip()
    c.fillStyle = done ? '#fff8eb' : '#d8f8ff'; c.globalAlpha = 0.88 + pulse * 0.12
    c.fill(brandPath2D, 'evenodd'); c.restore()
    if (revealK < 0.99) {
     c.strokeStyle = '#ffffff'; c.lineWidth = 1.2; c.globalAlpha = 0.95
     c.beginPath(); c.moveTo(-2, clipY); c.lineTo(33, clipY); c.stroke()
    }
    c.restore()
    if (revealK < 0.99) drawOpticalFlare(c, 0, -22.5 + 45 * (1 - revealK), 26, 4.5, '#7ee8ff', 0.75)
   }
  }
  c.restore()

  // B. 右侧顶部微标签、动态信号频谱与状态灯
  c.textBaseline = 'middle'
  c.font = '600 9.5px Menlo, Consolas, monospace'; c.fillStyle = '#92d8f2bb'; c.textAlign = 'left'
  c.fillText('PROJECT ID', -72, -41)
  for (let i = 0; i < 20; i++) {
   const amp = done ? 2.2 + 1.8 * Math.sin(t * 4 + i * 0.65) : 2.5 + 8.5 * (0.5 + 0.5 * Math.sin(t * 16 + i * 1.37)) * (0.45 + 0.55 * Math.sin(i * 0.31 + t * 5))
   c.fillStyle = done ? (i % 4 === 0 ? '#ffe4b0' : '#ffb464aa') : (i % 5 === 0 ? '#e6fbff' : '#6ed6ff99')
   c.fillRect(46 + i * 3.8, -41 - amp / 2, 1.9, amp)
  }
  c.font = '600 10px Menlo, Consolas, monospace'; c.textAlign = 'right'; c.fillStyle = done ? amber : '#b2ecff'
  c.fillText(done ? 'ID LOCKED' : q > 0 ? 'ANALYZING' : 'ACQUIRING', 248, -41)
  c.fillStyle = done ? '#ffcf86' : '#8ceaff'; c.globalAlpha = done ? 1 : (0.35 + 0.65 * Math.abs(Math.sin(t * 12)))
  c.fillRect(174, -43.5, 5, 5); c.globalAlpha = 1
  if (done) drawOpticalFlare(c, 176.5, -41, 14, 10, '#ffae52', 0.7)
  const topGrad = c.createLinearGradient(-72, 0, 248, 0)
  topGrad.addColorStop(0, '#72d4ff77'); topGrad.addColorStop(0.65, '#72d4ff28'); topGrad.addColorStop(1, done ? '#ffb868aa' : '#72d4ff77')
  c.strokeStyle = topGrad; c.lineWidth = 0.75; c.beginPath(); c.moveTo(-72, -29); c.lineTo(248, -29); c.stroke()

  // C. 核心主读数 THORDATA：光学字符矩阵解码 + 背层双面折射残影
  const charCount = name.length, startX = -70, stepX = Math.min(39.5, 314 / Math.max(1, charCount)), textY = 4
  c.font = '500 38px "SF Pro Display", Inter, "Helvetica Neue", system-ui, sans-serif'
  c.textAlign = 'center'; c.textBaseline = 'middle'
  const sweepPos = q * charCount, beamX = startX - stepX * 0.45 + q * (charCount * stepX + stepX * 0.2)
  const gc = ghostTextLayer.c
  gc.save(); gc.setTransform(2, 0, 0, 2, ghostTextLayer.w, ghostTextLayer.h)
  gc.clearRect(-ghostTextLayer.w / 2, -ghostTextLayer.h / 2, ghostTextLayer.w, ghostTextLayer.h)
  gc.font = '500 38px "SF Pro Display", Inter, "Helvetica Neue", system-ui, sans-serif'
  gc.textAlign = 'center'; gc.textBaseline = 'middle'

  for (let i = 0; i < charCount; i++) {
   const cx = startX + (i + 0.5) * stepX, local = sweepPos - i
   if (local < -0.35) {
    c.strokeStyle = '#5eb8e838'; c.lineWidth = 0.8
    c.beginPath(); c.moveTo(cx - 4, textY); c.lineTo(cx + 4, textY); c.moveTo(cx, textY - 4); c.lineTo(cx, textY + 4); c.stroke()
    continue
   }
   if (local < 0.78 && !done) {
    const glyph = DECODE_GLYPHS[Math.abs(Math.floor(t * 42 + i * 7.3)) % DECODE_GLYPHS.length]
    const intensity = clamp((local + 0.35) / 1.13)
    c.fillStyle = `rgba(148, 234, 255, ${(0.35 + 0.55 * intensity).toFixed(3)})`
    c.fillText(glyph, cx, textY)
    c.strokeStyle = '#8ceeff66'; c.lineWidth = 0.8; c.strokeRect(cx - 13, textY - 17, 26, 34)
   } else {
    const flash = done ? pulse * 0.55 : clamp(1 - (local - 0.78) * 1.9)
    c.fillStyle = flash > 0.15 ? '#ffffff' : white
    c.fillText(name[i], cx, textY)
    if (flash > 0.05) drawOpticalFlare(c, cx, textY, 22, 16, done ? '#ffbe6e' : '#86e8ff', flash * 0.65)
    gc.fillStyle = done ? 'rgba(255, 184, 96, 0.22)' : 'rgba(92, 204, 255, 0.24)'
    gc.fillText(name[i], cx - 92, textY)
   }
  }
  gc.restore(); ghostTextLayer.tex.needsUpdate = true

  if (q > 0.005 && q < 0.995) {
   const bx = clamp((beamX + 72) / 320) * 320 - 72
   const bGrad = c.createLinearGradient(0, -24, 0, 34)
   bGrad.addColorStop(0, '#7ce8ff00'); bGrad.addColorStop(0.2, '#b6f6ffcc'); bGrad.addColorStop(0.5, '#ffffff')
   bGrad.addColorStop(0.8, '#b6f6ffcc'); bGrad.addColorStop(1, '#7ce8ff00')
   c.strokeStyle = bGrad; c.lineWidth = 1.5; c.beginPath(); c.moveTo(bx, -24); c.lineTo(bx, 34); c.stroke()
   c.fillStyle = '#d8fbff'
   c.beginPath(); c.moveTo(bx - 3, -27); c.lineTo(bx + 3, -27); c.lineTo(bx, -23); c.fill()
   c.beginPath(); c.moveTo(bx - 3, 37); c.lineTo(bx + 3, 37); c.lineTo(bx, 33); c.fill()
   drawOpticalFlare(c, bx, textY, 34, 10, '#88ecff', 0.85)
  }

  // D. 底部精密光学进度导轨与微尺度遥测行
  const fillW = 320 * q
  if (fillW > 0.5) {
   const pGrad = c.createLinearGradient(-72, 0, -72 + fillW, 0)
   if (done) { pGrad.addColorStop(0, '#ff9d3b88'); pGrad.addColorStop(0.7, '#ffc97ecc'); pGrad.addColorStop(1, '#fff8e2') }
   else { pGrad.addColorStop(0, '#42b8f566'); pGrad.addColorStop(0.75, '#96ecffcc'); pGrad.addColorStop(1, '#ffffff') }
   c.strokeStyle = pGrad; c.lineWidth = 2.0; c.beginPath(); c.moveTo(-72, 39.5); c.lineTo(-72 + fillW, 39.5); c.stroke()
   drawOpticalFlare(c, -72 + fillW, 39.5, done ? 26 : 18, 6, done ? hotAmber : '#7ce8ff', done ? 0.45 + pulse * 0.55 : 0.85)
  }
  const pct = (done ? 99.8 : (q * 99.4)).toFixed(1).padStart(4, '0')
  const hexCode = done ? '0x7F4A·OK' : '0x' + Math.floor((t * 997) % 0xffff).toString(16).toUpperCase().padStart(4, '0')
  c.font = '500 8.5px Menlo, Consolas, monospace'; c.textAlign = 'left'
  c.fillStyle = done ? '#ffd496cc' : '#8ad4f099'
  c.fillText(`MATCH ${pct}%   SIG ${hexCode}   OPTIC MK-XLII`, -72, 66)
  c.textAlign = 'right'; c.fillStyle = done ? '#ffe2b0dd' : '#76c6e888'
  c.fillText(done ? 'VERIFIED' : 'SCANNING', 248, 66)
  c.restore(); tex.needsUpdate = true
 }

 function paintFlare(q, done, settle, pulse) {
  const hasContent = (done && settle < 1) || (q > 0 && q < 1)
  if (!hasContent && flareBlank) return
  const { c, w, h, tex } = flareLayer
  c.save(); c.setTransform(2, 0, 0, 2, w, h); c.clearRect(-w / 2, -h / 2, w, h)
  if (done && settle < 1) {
   const ringR = 36 + easeOut(settle) * 76, ringAlpha = (1 - settle) ** 1.6
   c.strokeStyle = `rgba(255, 206, 132, ${(0.85 * ringAlpha).toFixed(3)})`
   c.lineWidth = 2.2 * (1 - settle * 0.6); c.beginPath(); c.arc(IRIS_X, IRIS_Y, ringR, 0, tau); c.stroke()
   if (pulse > 0.01) {
    drawOpticalFlare(c, IRIS_X, IRIS_Y, 170 * (0.6 + 0.4 * pulse), 5.5, '#ffbe6e', pulse * 0.9)
    drawOpticalFlare(c, 88, 4, 240 * (0.7 + 0.3 * pulse), 4.2, '#ffd08e', pulse * 0.85)
    drawOpticalFlare(c, 88, 4, 110, 14, '#ffffff', pulse * 0.55)
   }
  } else if (q > 0 && q < 1) {
   drawOpticalFlare(c, IRIS_X, IRIS_Y, 44, 2.2, '#86ecff', (0.35 + 0.25 * Math.sin(q * Math.PI)) * 0.45)
  }
  c.restore(); tex.needsUpdate = true
  flareBlank = !hasContent
 }

 function paintReticle(t, q, done, pulse, deploy, tracking, mx, my) {
  const visible = titleVisible && tracking > 0.01
  if (!visible) {
   lightSvg.hidden = true
   if (reticleBlank) return
   const { c, cv, tex } = linkPlane
   c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.restore()
   tex.needsUpdate = true; reticleBlank = true; return
  }
  reticleBlank = false
  const { c, cv, tex } = linkPlane
  c.save(); c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); c.clearRect(0, 0, W, H)
  const brake = 1 - (1 - q) ** 2, pad = 6 + 14 * (1 - deploy) + 4 * (1 - brake)
  const l = rect.left - pad, r = rect.right + pad, top = rect.top - pad * 0.55, bot = rect.bottom + pad * 0.55, midY = (top + bot) / 2
  c.globalAlpha = tracking
  const mainCol = done ? '#ffbe6e' : '#7ae2ff', hotCol = done ? '#fff2d2' : '#e6fcff'
  const armX = Math.min(22, (r - l) * 0.16) * (1.25 - 0.25 * brake), armY = Math.min(13, (bot - top) * 0.34)
  for (const [ux, sx] of [[l, 1], [r, -1]]) for (const [uy, sy] of [[top, 1], [bot, -1]]) {
   c.strokeStyle = mainCol; c.lineWidth = done ? 1.5 : 1.25
   c.beginPath(); c.moveTo(ux + sx * armX, uy); c.lineTo(ux, uy); c.lineTo(ux, uy + sy * armY); c.stroke()
   c.strokeStyle = hotCol; c.lineWidth = 0.75
   c.beginPath(); c.moveTo(ux + sx * 3.5, uy + sy * 3.5); c.lineTo(ux + sx * 7.5, uy + sy * 3.5); c.stroke()
  }
  c.strokeStyle = mainCol; c.lineWidth = 1.0
  c.beginPath(); c.moveTo(l - 7, midY); c.lineTo(l - 2, midY); c.moveTo(r + 2, midY); c.lineTo(r + 7, midY); c.stroke()
  if (q > 0.01 && q < 0.99) {
   const sx = l + (r - l) * q, g = c.createLinearGradient(sx - 28, 0, sx + 2, 0)
   g.addColorStop(0, '#58d4ff00'); g.addColorStop(1, '#7ceeff42'); c.fillStyle = g
   c.fillRect(Math.max(l, sx - 28), top, Math.min(28, sx - l), bot - top)
   c.strokeStyle = '#e8fdff'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(sx, top - 2); c.lineTo(sx, bot + 2); c.stroke()
   drawOpticalFlare(c, sx, midY, 18, 8, '#84ecff', 0.85)
  } else if (done && pulse > 0.02) {
   c.strokeStyle = `rgba(255, 206, 134, ${(0.7 * pulse).toFixed(3)})`; c.lineWidth = 1.2
   c.strokeRect(l, top, r - l, bot - top)
   drawOpticalFlare(c, (l + r) / 2, top, (r - l) * 0.45, 5, '#ffbe6e', pulse * 0.75)
  }
  const panelCx = W / 2 + (panelWx + mx * 16) * U, panelCy = H / 2 - (panelWy + my * 10) * U
  const irisScreenX = panelCx + IRIS_X * panelScale * U, irisScreenY = panelCy - IRIS_Y * panelScale * U
  const irisR = 82 * panelScale * U, below = irisScreenY > bot, side = irisScreenX > r + 24
  const ax = side ? r : Math.min(r - 8, Math.max(l + (r - l) * 0.74, avoidX)), ay = side ? midY : below ? bot : top
  const bx = side ? irisScreenX - irisR : irisScreenX, by = side ? irisScreenY : irisScreenY + (below ? -irisR : irisR)
  const dx = bx - ax, dy = by - ay, k = Math.min(Math.abs(dx), Math.abs(dy)) * 0.55
  const p1x = ax, p1y = by - Math.sign(dy) * k, p2x = ax + Math.sign(dx) * k, p2y = by
  const lineGrad = c.createLinearGradient(ax, ay, bx, by)
  lineGrad.addColorStop(0, done ? '#ffc67acc' : '#8ce4ffcc'); lineGrad.addColorStop(0.5, done ? '#ffb25866' : '#64c8ff66'); lineGrad.addColorStop(1, done ? '#ffd99ecc' : '#a8efffcc')
  c.strokeStyle = lineGrad; c.lineWidth = 1.05
  c.beginPath(); c.moveTo(ax, ay); c.lineTo(p1x, p1y); c.lineTo(p2x, p2y); c.lineTo(bx, by); c.stroke()
  const segs = [[ax, ay, p1x, p1y], [p1x, p1y, p2x, p2y], [p2x, p2y, bx, by]]
  const lens = segs.map(s => Math.hypot(s[2] - s[0], s[3] - s[1])), total = lens.reduce((a, b) => a + b, 0)
  if (total > 8) {
   const flow = ((t * 1.45) % 1) * total; let acc = 0
   for (let i = 0; i < segs.length; i++) {
    if (flow <= acc + lens[i]) {
     const u = (flow - acc) / Math.max(1, lens[i])
     drawOpticalFlare(c, segs[i][0] + (segs[i][2] - segs[i][0]) * u, segs[i][1] + (segs[i][3] - segs[i][1]) * u, 9, 9, done ? '#ffc878' : '#8ceeff', 0.9)
     break
    }
    acc += lens[i]
   }
  }
  c.strokeStyle = hotCol; c.lineWidth = 1.2; c.beginPath(); c.arc(ax, ay, 3.2, 0, tau); c.stroke()
  c.strokeStyle = mainCol; c.lineWidth = 0.75; c.beginPath(); c.arc(ax, ay, 6.5, 0, tau); c.stroke()
  drawOpticalFlare(c, ax, ay, 10, 10, done ? '#ffba68' : '#7ee4ff', 0.7)
  c.restore(); tex.needsUpdate = true

  // 浅色模式同步渲染偏振投影衬底，确保白纸背景下准星与牵引线同样锐利清晰
  if (light) {
   lightSvg.hidden = false
   lightSvg.style.opacity = String(tracking * 0.78)
   const col = done ? '#a96218' : '#0f5c82'
   lrFrame.setAttribute('stroke', col)
   lrLead.setAttribute('stroke', col)
   lrDot.setAttribute('stroke', col)
   lrFrame.setAttribute('d', `M${l + armX} ${top}H${l}V${top + armY}M${r - armX} ${top}H${r}V${top + armY}M${l + armX} ${bot}H${l}V${bot - armY}M${r - armX} ${bot}H${r}V${bot - armY}`)
   lrLead.setAttribute('d', `M${ax} ${ay}L${p1x} ${p1y}L${p2x} ${p2y}L${bx} ${by}`)
   lrDot.setAttribute('cx', String(ax)); lrDot.setAttribute('cy', String(ay))
  } else {
   lightSvg.hidden = true
  }
 }

 function frame(t, beamY, end, mx, my, onLock) {
  if (t < 0.42 || t > 3.54) {
   if (t > 3.54 && !identified) { identified = true; onLock() }
   root.visible = false; reticleGroup.visible = false; well.hidden = true; lightSvg.hidden = true; return
  }
  const deploy = smooth((t - 0.44) / 0.34), fade = 1 - smooth((t - 3.06) / 0.42), vis = deploy * fade
  root.visible = vis > 0.002; reticleGroup.visible = vis > 0.002; well.hidden = vis <= 0.002
  well.style.opacity = String(vis * (light ? 0.92 : 0.72))
  const due = Math.min(end - 0.72, 1.42)
  if (caught === null && (t >= due || (t > 0.74 && (titleVisible ? beamY >= rect.top + rect.height * 0.5 : t >= 1)))) caught = Math.min(t, due)
  const q = caught === null ? 0 : clamp((t - caught) / 0.72), done = q >= 1
  const settle = done ? clamp((t - caught - 0.72) / 0.36) : 0, pulse = done ? (1 - settle) ** 2.6 : 0
  if (done && !identified) { identified = true; onLock() }
  root.position.set(panelWx + mx * 16, panelWy + my * 10 + (1 - deploy) * 14, -160 * (1 - deploy) - 90 * (1 - fade))
  root.scale.setScalar(panelScale * (0.86 + 0.14 * deploy) * (0.92 + 0.08 * fade))
  root.rotation.set(0.055 - my * 0.14, -0.045 + mx * 0.18 + (1 - deploy) * 0.22, -0.008)
  const brake = 1 - (1 - q) ** 2
  outerRing.mesh.rotation.z = -0.9 * (1 - deploy) + 0.65 * brake + t * 0.12
  vernierRing.mesh.rotation.z = 1.4 * (1 - deploy) - 1.25 * brake - t * 0.22
  sweepRing.mesh.rotation.z = -t * (done ? 1.15 : 4.2)
  sweepRing.mat.opacity = vis * (done ? 0.28 : 0.92)
  backGrid.mat.opacity = vis * 0.85; outerRing.mat.opacity = vis * 0.95; frameGuides.mat.opacity = vis * 0.95
  vernierRing.mat.opacity = vis * (done ? 1 : 0.88); hudLayer.mat.opacity = vis
  ghostTextLayer.mat.opacity = vis * 0.85; flareLayer.mat.opacity = vis
  paintHud(t, q, done, settle, pulse)
  paintFlare(q, done, settle, pulse)
  const tracking = deploy * (1 - smooth((t - 2.32) / 0.52))
  linkPlane.mat.opacity = tracking
  paintReticle(t, q, done, pulse, deploy, tracking, mx, my)
 }
 return { measure, frame, clear, dispose }
}
