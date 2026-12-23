// Thordata 面甲 · 首屏锁定与按意图加载
// 1) 与 capture.js 相同的数据遮蔽逻辑，但作为阻塞脚本在首帧前同步执行，解锁前正文不闪数据；
// 2) 重模块（three.js / 面甲动画）只在点击或 R 键后动态载入，首屏不为特效付下载与解析成本；
// 3) 任何一步失败都回退为直接展示正文（openAll），不阻断阅读。
(function () {
  'use strict'

  const root = document.documentElement
  const key = window.__visorKey || 'hogrush.thordata.refine.v2.unlocked'
  const main = document.querySelector('#main')
  const title = main ? main.querySelector('#case-title') : null
  const FX_URL = '/work/thordata-visor.js?v=20261223-visor2'
  const AUDIO = {
    scan: '/assets/thordata-visor/readhead.mp3',
    helmet: '/assets/thordata-visor/visor-lock.mp3',
    voice: '/assets/thordata-visor/voice-release.mp3'
  }

  function readUsed() {
    try { if (localStorage.getItem(key) === '1') return true } catch {}
    try { return sessionStorage.getItem(key) === '1' } catch { return false }
  }
  function markUsed() {
    try { localStorage.setItem(key, '1') } catch {
      try { sessionStorage.setItem(key, '1') } catch {}
    }
  }

  const numeric = /([+−-]?\d+(?:[.,:/–-]\d+)*(?:\s?[万亿%+kK篇个家年月日])?|十位数|零|[一二三四五六七八九十两]+(?=[类份处层个篇轮簇]))/g
  function wrap(node) {
    if (!node.parentElement || node.parentElement.closest('visor-value,.cs-count,.cs-stat-num,.cs-res-value,script,style,svg,textarea')) return
    const parts = node.data.split(numeric)
    if (parts.length === 1) return
    node.replaceWith(...parts.map((text, i) => {
      if (!(i % 2)) return text
      const span = document.createElement('visor-value')
      span.textContent = text
      return span
    }))
  }
  function mark(node) {
    if (node.nodeType === 3) { wrap(node); return }
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    const list = []
    while (walker.nextNode()) list.push(walker.currentNode)
    list.forEach(wrap)
  }

  const selector = 'visor-value,.cs-stat-num,.cs-res-value,.cs-count:not(.cs-stat-num *,.cs-res-value *),#year,.cs-feature-media'
  const animations = new Set()
  let scanQueue = []
  let observer = null

  function disconnect() {
    if (observer) { observer.disconnect(); observer = null }
  }
  function decodeNode(el) {
    if (el.dataset.scanned) return
    el.dataset.scanned = '1'
    el.inert = false
    const isMedia = el.matches('.cs-feature-media')
    const isBig = el.matches('.cs-stat-num,.cs-res-value')
    if (isBig) el.querySelectorAll('.cs-count').forEach(n => { n.dataset.scanned = '1' })
    if (typeof el.animate !== 'function') return
    const frames = isMedia ? [
      { opacity: .15, filter: 'blur(3px) brightness(1.45) saturate(1.25)' },
      { opacity: .88, filter: 'blur(.6px) brightness(1.18) saturate(1.1)', offset: .52 },
      { opacity: 1, filter: 'none' }
    ] : isBig ? [
      { opacity: 0, clipPath: 'inset(0 0 100% 0)', filter: 'blur(2.6px) brightness(1.9)', textShadow: '0 0 18px #7ce8ff, 0 0 32px #ffca7a88' },
      { opacity: .92, clipPath: 'inset(0 0 22% 0)', filter: 'blur(.4px) brightness(1.28)', textShadow: '0 0 10px #7ce8ff99', offset: .46 },
      { opacity: 1, clipPath: 'inset(0)', filter: 'none', textShadow: 'none' }
    ] : [
      { opacity: 0, filter: 'blur(1.8px) brightness(1.75)', textShadow: '0 0 12px #7ce8ffbb' },
      { opacity: .95, filter: 'blur(.25px) brightness(1.2)', textShadow: '0 0 6px #7ce8ff66', offset: .45 },
      { opacity: 1, filter: 'none', textShadow: 'none' }
    ]
    try {
      const a = el.animate(frames, { duration: isBig ? 260 : isMedia ? 350 : 210, easing: 'cubic-bezier(.16,.84,.3,1)' })
      animations.add(a)
      a.onfinish = () => animations.delete(a)
    } catch {}
  }
  function prepareScan() {
    scanQueue = []
    for (const el of document.querySelectorAll(selector)) {
      const box = el.getBoundingClientRect()
      if (!box.width || box.top > innerHeight + 20 || box.bottom < -20) continue
      scanQueue.push({ el, box, triggerY: box.top + box.height * .5 })
    }
    return scanQueue.sort((a, b) => a.triggerY - b.triggerY).slice()
  }
  function unlockDom() {
    disconnect()
    scanQueue = []
    if (title) title.removeAttribute('aria-label')
    root.dataset.optics = 'open'
    document.querySelectorAll('[data-scanned]').forEach(el => delete el.dataset.scanned)
    if (main) main.querySelectorAll('.cs-feature-media,.cs-doc-exp,.cs-doc-primary').forEach(el => { el.inert = false })
  }
  function reveal(fast) {
    if (root.dataset.optics === 'open') return
    if (!fast && scanQueue.length) {
      for (const item of scanQueue) decodeNode(item.el)
      scanQueue = []
    }
    unlockDom()
    if (status.isConnected) status.textContent = '扫描完成，已显示 Thordata 全部项目数据'
  }
  function lock() {
    disconnect()
    for (const a of animations) { try { a.cancel() } catch {} }
    animations.clear()
    scanQueue = []
    document.querySelectorAll('[data-scanned]').forEach(el => delete el.dataset.scanned)
    if (main) {
      main.querySelectorAll('.cs-doc-primary[aria-expanded=true]').forEach(b => b.click())
      main.querySelectorAll('.cs-feature-media,.cs-doc-exp,.cs-doc-primary').forEach(el => { el.inert = true })
    }
    if (title) {
      delete title.dataset.identified
      title.setAttribute('aria-label', '项目名称待识别')
    }
    root.dataset.optics = 'locked'
    if (status.isConnected) status.textContent = '项目名称和数据已隐藏，开启面甲后扫描'
  }

  const status = document.createElement('span')
  status.setAttribute('role', 'status')
  status.style.cssText = 'position:fixed;clip-path:inset(100%);width:1px;height:1px;overflow:hidden'

  const controls = document.getElementById('visorControls')
  const trigger = controls ? controls.querySelector('button') : null
  let loadStarted = false
  let fxModule = null
  let fxPromise = null
  let hoverTimer = 0

  function retireDom() {
    const slot = document.querySelector('.scan-slot')
    if (slot) {
      const num = slot.querySelector('.cs-stat-num')
      if (num) slot.replaceWith(num)
      else slot.remove()
    }
    const dock = document.getElementById('visorControls')
    if (dock) dock.remove()
  }
  function openAll() {
    try {
      reveal(true)
      retireDom()
      document.querySelectorAll('#helmet,#visorContour,#visorFX').forEach(el => el.remove())
      const ac = window.__visorAudioContext
      if (ac && typeof ac.close === 'function') { try { ac.close() } catch {} }
      window.__visorAudioContext = null
    } catch {}
  }

  const media = {}
  window.__visorMedia = {
    get(name) {
      if (!AUDIO[name]) return Promise.resolve(null)
      if (!media[name]) {
        let options
        try {
          if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) options = { signal: AbortSignal.timeout(8000) }
        } catch {}
        media[name] = fetch(AUDIO[name], options).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
      }
      return media[name]
    }
  }
  function warmAudio() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const name of Object.keys(AUDIO)) window.__visorMedia.get(name)
  }
  function ensureFx() {
    if (fxModule) return Promise.resolve(fxModule)
    if (!fxPromise) {
      fxPromise = import(FX_URL).then(module => {
        if (!module || typeof module.startVisor !== 'function') throw new Error('visor entry missing startVisor()')
        fxModule = module
        return module
      }).catch(error => { fxPromise = null; throw error })
    }
    return fxPromise
  }
  function warmFx() {
    if (loadStarted || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    ensureFx().catch(() => {})
  }
  function loadFx() {
    if (loadStarted) return
    loadStarted = true
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      markUsed()
      openAll()
      return
    }
    if (controls) controls.dataset.loading = '1'
    if (trigger) trigger.setAttribute('aria-busy', 'true')
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      if (AC && !window.__visorAudioContext) window.__visorAudioContext = new AC({ latencyHint: 'interactive' })
      if (window.__visorAudioContext && window.__visorAudioContext.resume) window.__visorAudioContext.resume().catch(() => {})
    } catch {}
    ensureFx().then(module => {
      keyController.abort()
      module.startVisor()
    }).catch(error => {
      console.warn('面甲不可用，已直接显示项目数据', error)
      markUsed()
      openAll()
    })
  }
  function onKey(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
    if (e.key !== 'r' && e.key !== 'R') return
    const t = e.target
    if (t && t.closest && t.closest('input,textarea,select,[contenteditable]')) return
    if (document.querySelector('dialog[open]')) return
    loadFx()
  }
  const keyController = new AbortController()

  function prefetch() {
    if (loadStarted || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const conn = navigator.connection
    if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return
    for (const url of [FX_URL, '/work/thordata-identity.js?v=20261223-visor2', '/assets/thordata-visor/three.js']) {
      if (document.querySelector('link[rel="modulepreload"][href="' + url + '"]')) continue
      const link = document.createElement('link')
      link.rel = 'modulepreload'
      link.href = url
      document.head.append(link)
    }
  }
  function schedulePrefetch() {
    const run = () => setTimeout(prefetch, 900)
    if (document.readyState === 'complete') run()
    else addEventListener('load', run, { once: true })
  }

  const styled = getComputedStyle(root).getPropertyValue('--id-ready').trim() === '1'
  if (!main || readUsed() || root.dataset.optics === 'open' || !styled) {
    root.dataset.optics = 'open'
    retireDom()
    return
  }

  try {
    if (!trigger) throw new Error('unlock control missing')
    document.body.append(status)
    mark(main)
    observer = new MutationObserver(records => {
      for (const r of records) {
        if (r.type === 'characterData') wrap(r.target)
        else r.addedNodes.forEach(mark)
      }
    })
    observer.observe(main, { childList: true, subtree: true, characterData: true })
    lock()
    window.__visorCapture = { prepareScan, decodeNode, reveal, lock }
    addEventListener('keydown', onKey, { signal: keyController.signal })
    trigger.onclick = loadFx
    trigger.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch') return
      clearTimeout(hoverTimer)
      hoverTimer = setTimeout(() => { warmAudio(); warmFx() }, 120)
    })
    trigger.addEventListener('pointerleave', () => clearTimeout(hoverTimer))
    trigger.addEventListener('pointercancel', () => clearTimeout(hoverTimer))
    trigger.addEventListener('focus', () => { warmAudio(); warmFx() })
    trigger.addEventListener('pointerdown', () => { warmAudio(); warmFx() })
    schedulePrefetch()
  } catch (error) {
    console.warn('面甲初始化失败，已直接显示项目数据', error)
    markUsed()
    openAll()
  }
})()
