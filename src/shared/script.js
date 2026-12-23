/* ============================================================
   你的名字 · 个人主页 — 交互脚本
   主题切换 / 移动端导航 / 滚动入场 / 页脚年份
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 主题：跟随系统 / 浅色 / 深色 三态 ---------- */
  var root = document.documentElement;
  var toggle = document.getElementById('theme-toggle');
  var mq = window.matchMedia('(prefers-color-scheme: dark)');
  var ORDER = ['system', 'light', 'dark'];
  var LABELS = { system: '跟随系统', light: '浅色', dark: '深色' };
  var NEXT_LABELS = { system: '浅色', light: '深色', dark: '跟随系统' };

  /* 进入网站默认跟随系统（不跨访问固化浅/深色，保证每次进站都从系统图标开始） */
  function readPreference() {
    return 'system';
  }

  var preference = readPreference();

  function syncToggle() {
    if (!toggle) return;
    var label = '当前：' + LABELS[preference] +
      (preference === 'system' ? '（系统为' + (mq.matches ? '深色' : '浅色') + '）' : '') +
      '，点击切换为' + NEXT_LABELS[preference];
    toggle.setAttribute('data-mode', preference);
    toggle.setAttribute('aria-label', label);
    if (toggle.dataset.charge === '3') {
      toggle.setAttribute('aria-label', '时间线正在崩塌，点击穿越宇宙');
      toggle.removeAttribute('title');
    } else if (!toggle.hasAttribute('data-whisper')) {
      toggle.setAttribute('title', label);
    }
  }

  function syncColorSchemeMeta(pref) {
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'color-scheme';
      document.head.appendChild(meta);
    }
    meta.content = pref === 'system' ? 'light dark' : pref;
  }

  function applyTheme(pref, persist) {
    preference = pref;
    var dark = pref === 'dark' || (pref === 'system' && mq.matches);
    syncColorSchemeMeta(pref);
    root.classList.toggle('dark', dark);
    root.setAttribute('data-theme', pref);
    if (persist) {
      try { localStorage.removeItem('theme'); } catch {}
    }
    syncToggle();
  }

  if (toggle) {
    toggle.addEventListener('rift:sync', syncToggle);
    toggle.addEventListener('click', function () {
      applyTheme(ORDER[(ORDER.indexOf(preference) + 1) % ORDER.length], true);
    });
  }

  /* 偏好为“跟随系统”时，系统主题变化立即生效（无需刷新） */
  function onSchemeChange() {
    if (preference === 'system') applyTheme('system', false);
    else syncToggle();
  }
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', onSchemeChange);
  } else if (typeof mq.addListener === 'function') {
    mq.addListener(onSchemeChange); /* 旧版 Safari */
  }

  /* 其它标签页修改偏好时同步 */
  window.addEventListener('storage', function (e) {
    if (e.key === 'theme') applyTheme(readPreference(), false);
  });

  applyTheme(preference, false);

  /* ---------- 移动端导航 ---------- */
  var navToggle = document.getElementById('nav-toggle');
  var nav = document.getElementById('site-nav');

  document.addEventListener('hogrush:infinity-close-nav', closeNav);

  function closeNav() {
    if (!nav || !navToggle) return;
    nav.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', '打开菜单');
  }

  if (navToggle && nav) {
    var focusFirstLink = function () {
      var first = nav.querySelector('a[href]');
      if (first) first.focus({ preventScroll: true });
    };
    var dismissOutside = function (e) {
      if (!nav.classList.contains('is-open') || nav.contains(e.target) || navToggle.contains(e.target)) return;
      closeNav();
    };
    navToggle.addEventListener('click', function (event) {
      var open = nav.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
      if (open && event.detail === 0) focusFirstLink();
    });
    navToggle.addEventListener('keydown', function (e) {
      if (e.key === 'Tab' && !e.shiftKey && nav.classList.contains('is-open')) {
        e.preventDefault();
        focusFirstLink();
      }
    });
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('pointerdown', dismissOutside, { passive: true });
    var narrow = window.matchMedia('(max-width: 768px)');
    if (narrow.addEventListener) narrow.addEventListener('change', closeNav);
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) closeNav();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !nav.classList.contains('is-open')) return;
      var restoreFocus = nav.contains(document.activeElement);
      closeNav();
      if (restoreFocus) navToggle.focus();
    });
  }

  /* ---------- 首页双形态导航：全宽 ↔ 悬浮胶囊 ---------- */
  (function initDualNav() {
    var header = document.querySelector('.site-header[data-nav="dual"]');
    if (!header) return;

    var nav = header.querySelector('.site-nav');
    var indicator = header.querySelector('.nav-indicator');
    if (!nav || !indicator) return;

    /* 阈值：向下到可滚动距离的 15% 收拢，回到 12% 展开。
       12%–15% 是滞回区，保留当前形态，避免阈值附近反复抖动 */
    var ENTER = 15;
    var EXIT = 12;
    var horizontal = window.matchMedia('(min-width: 769px)');

    var links = Array.prototype.slice.call(nav.querySelectorAll('a[href]'));
    if (!links.length) return;

    var here = new URL(window.location.href);
    var anchors = [];

    /* 只对「同源 + 同路径 + 同查询参数 + 有真实 Section」的链接做滚动识别。
       /blog 是独立路由，继续由浏览器自己处理，不伪造同页锚点 */
    links.forEach(function (link, index) {
      var url;
      try { url = new URL(link.getAttribute('href'), here.href); } catch { return; }
      if (url.origin !== here.origin || url.pathname !== here.pathname ||
          url.search !== here.search) return;
      if (!url.hash || url.hash === '#') return;
      var section = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (section) anchors.push({ link: link, index: index, section: section });
    });

    /* 按文档顺序排列：导航顺序不一定等于页面上的先后顺序 */
    anchors.sort(function (a, b) {
      if (a.section === b.section) return a.index - b.index;
      return a.section.compareDocumentPosition(b.section) & 4 ? -1 : 1;
    });

    var compact = false;
    var active = -1;
    var hovered = -1;
    var focused = -1;
    var lastPlaced = -1;
    var frame = 0;
    var placeFrame = 0;

    function metrics() {
      var scroller = document.scrollingElement || document.documentElement;
      var max = Math.max(0, scroller.scrollHeight - window.innerHeight);
      var y = Math.min(max, Math.max(0, window.pageYOffset || scroller.scrollTop || 0));
      return { y: y, max: max, percent: max > 0 ? (y / max) * 100 : 0 };
    }

    function place() {
      placeFrame = 0;
      /* 是否算「键盘焦点」放到这一帧再判：focusin 触发的瞬间 :focus-visible
         还没算出来，逐项 Tab 时会导致下划线卡在上一项 */
      var focusIndex = -1;
      if (focused >= 0) {
        try { focusIndex = links[focused].matches(':focus-visible') ? focused : -1; }
        catch { focusIndex = focused; }
      }
      /* 悬停 > 键盘焦点 > 同页滚动栏目；静止时（没有悬停、没有键盘焦点、
         也不是同页栏目）不画线，当前页只靠文字色区分，不再常驻一条固定横线
         （2026-12-07 业主指令：只保留悬停特效）。
         两种形态都显示——全宽态悬停时同样是同一条线滑过去 */
      var index = hovered >= 0 ? hovered : (focusIndex >= 0 ? focusIndex : active);

      if (!horizontal.matches || index < 0 ||
          !links[index].getClientRects().length) {
        indicator.classList.remove('is-visible');
        if (index < 0) lastPlaced = -1;
        return;
      }

      var item = links[index];
      var width = Math.min(31, Math.max(24, item.offsetWidth - 14));
      var x = item.offsetLeft + (item.offsetWidth - width) / 2;
      var visible = indicator.classList.contains('is-visible');

      /* 只有首次落位（或刚 resize / 换字体）才关掉位移过渡，
         否则下划线会从 x=0 一路飞过来；之后的换项必须滑动 */
      if (!visible || lastPlaced < 0) indicator.classList.add('is-measuring');
      indicator.style.width = width + 'px';
      indicator.style.transform = 'translateX(' + x + 'px)';
      if (indicator.classList.contains('is-measuring')) {
        void indicator.offsetWidth;
        indicator.classList.remove('is-measuring');
      }

      lastPlaced = index;
      indicator.classList.add('is-visible');
    }

    function schedulePlace() {
      if (!placeFrame) placeFrame = requestAnimationFrame(place);
    }

    function syncCurrent(next) {
      if (next === active) return;
      active = next;
      anchors.forEach(function (item) {
        if (item.index === active) item.link.setAttribute('aria-current', 'location');
        else if (item.link.getAttribute('aria-current') === 'location') {
          item.link.removeAttribute('aria-current');
        }
      });
      schedulePlace();
    }

    function update() {
      frame = 0;
      var m = metrics();

      var nextCompact = compact;
      if (m.max === 0 || m.percent <= EXIT) nextCompact = false;
      else if (m.percent >= ENTER) nextCompact = true;

      /* 先读布局再写状态：同帧内不做「写属性 → 量位置」的来回 */
      var line = Math.max(150, window.innerHeight * 0.45);
      var nextActive = -1;
      if (m.y > 0) {
        anchors.forEach(function (item) {
          if (item.section.getBoundingClientRect().top <= line) nextActive = item.index;
        });
        /* 接近页面底部时，最后一个同页栏目要能被激活 */
        if (m.max > 0 && m.y >= m.max - 4 && anchors.length) {
          nextActive = anchors[anchors.length - 1].index;
        }
      }

      if (nextCompact !== compact) {
        compact = nextCompact;
        header.setAttribute('data-compact', compact ? 'true' : 'false');
        schedulePlace();
      }
      syncCurrent(nextActive);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    links.forEach(function (link, index) {
      link.addEventListener('pointerenter', function (event) {
        if (event.pointerType === 'touch') return;
        hovered = index;
        schedulePlace();
      });
    });
    /* 相邻导航项的内边距已经连成一片，移出整个导航才算离开 */
    nav.addEventListener('pointerleave', function () { hovered = -1; schedulePlace(); });
    nav.addEventListener('pointercancel', function () { hovered = -1; schedulePlace(); });

    /* 键盘：focusin 只记录焦点项，是否「可见焦点」由 place() 在下一帧用
       :focus-visible 判定，鼠标点击产生的焦点不会在移开后长期锁住下划线 */
    nav.addEventListener('focusin', function (event) {
      var index = links.indexOf(event.target);
      if (index < 0) return;
      focused = index;
      schedulePlace();
    });
    nav.addEventListener('focusout', function (event) {
      if (focused < 0) return;
      if (event.relatedTarget && nav.contains(event.relatedTarget)) return;
      focused = -1;
      schedulePlace();
    });

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', function () { lastPlaced = -1; schedule(); });
    window.addEventListener('pageshow', schedule);
    window.addEventListener('hashchange', schedule);
    window.addEventListener('load', schedule);

    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { lastPlaced = -1; schedulePlace(); }).observe(nav);
    }
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(function () { lastPlaced = -1; schedulePlace(); });
    }

    /* 首帧直接呈现正确形态（刷新 / 返回时可能已经在页面中部），
       两帧后再恢复过渡，避免载入时白播一次收拢动画 */
    header.classList.add('is-booting');
    update();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { header.classList.remove('is-booting'); });
    });
  })();

  /* ---------- 滚动入场动效 ---------- */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  var guardedReveal = root.classList.contains('guarded-reveal');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 刷新时：浏览器会恢复滚动位置，先把视口内（含恢复位置上方）的元素
     标记为终态，避免刷新后先空白再淡入；其余元素仍按滚动入场 */
  if (root.classList.contains('is-reload')) {
    var settleReload = function () {
      var vh = window.innerHeight || document.documentElement.clientHeight;
      revealEls.forEach(function (el) {
        if (el.getBoundingClientRect().top < vh) el.classList.add('is-visible');
      });
    };
    settleReload();

    /* 刷新淡入：首帧由 CSS 以 0.55 呈现，等这一帧真正画出来之后，再用 160ms 回到 1。
       用 transition 而不是 animation——animation 从解析阶段就开始计时，
       若首帧因字体/样式而推迟，动画可能已经跑完，刷新就感知不到 */
    var mainEl = document.getElementById('main');
    var fading = !!(mainEl && !reduceMotion);
    var releaseReload = function () { root.classList.remove('is-reload', 'reload-fade'); };
    if (fading) {
      if (guardedReveal) root.classList.add('reload-fade');
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { mainEl.classList.add('is-fading-in'); });
      });
      mainEl.addEventListener('transitionend', function (e) {
        if (e.propertyName === 'opacity') releaseReload();
      });
    }
    window.addEventListener('load', function () {
      settleReload();
      /* 兜底：transitionend 未触发（例如标签页在后台）时也要摘掉标记 */
      setTimeout(releaseReload, fading ? 500 : 0);
    });
  }

  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    if (guardedReveal) {
      // 首屏已绘制才跳过补播，慢网不闪回；未绘制时保留原有入场。
      var hasPainted = !window.PerformancePaintTiming ||
        performance.getEntriesByName('first-contentful-paint', 'paint').length > 0;
      var initialHeight = window.innerHeight || root.clientHeight;
      document.addEventListener('focusin', function (e) {
        for (var el = e.target; el && el !== root; el = el.parentElement) {
          if (el.classList.contains('reveal')) el.classList.add('is-visible');
        }
      });
      revealEls.forEach(function (el) {
        if ((hasPainted && el.getBoundingClientRect().top < initialHeight) || el.contains(document.activeElement)) {
          el.classList.add('is-visible');
        } else {
          io.observe(el);
        }
      });
      root.classList.add('reveal-ready');
    } else {
      revealEls.forEach(function (el) { io.observe(el); });
    }

    /* 兜底：若 3 秒后仍有元素未入场，手动视口检查一次
       （某些无头/异常环境 IntersectionObserver 回调不触发） */
    setTimeout(function () {
      var vh = window.innerHeight || document.documentElement.clientHeight;
      revealEls.forEach(function (el) {
        if (el.classList.contains('is-visible')) return;
        var rect = el.getBoundingClientRect();
        if (rect.top < vh && rect.bottom > 0) {
          el.classList.add('is-visible');
        }
      });
    }, 3000);
  }

  /* 同一批入屏的入口共享起点；还在屏幕外的卡片不提前播放。 */
  var projectEntries = document.querySelectorAll('#projects .project-entry');
  if (projectEntries.length && !reduceMotion && 'IntersectionObserver' in window) {
    var projectsObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.remove('is-pending');
        if (!root.classList.contains('is-reload')) entry.target.classList.add('is-visible');
        projectsObserver.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    projectEntries.forEach(function (el) {
      if (root.classList.contains('is-reload') && el.getBoundingClientRect().top < window.innerHeight) return;
      projectsObserver.observe(el);
      el.classList.add('is-pending');
    });
  }

  /* ---------- Quiet Motion：原生链接不参与播放控制 ---------- */
  function initProjectMotion() {
    var entries = document.querySelectorAll('#projects .project-entry');
    if (!entries.length) return;

    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var fineHover = window.matchMedia('(hover: hover) and (pointer: fine)');
    var cleanupMs = 880; // 最后一颗气泡 815ms 结束，留 65ms 余量。
    var reset = [];

    entries.forEach(function (entry) {
      var card = entry.querySelector('.card');
      var link = card && card.querySelector('.card-link');
      if (!link) return;
      var hovered = false;
      var focused = false;
      var timer = null;

      function stop() {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
        card.classList.remove('is-quiet-playing');
      }

      function enter(channel) {
        var wasActive = hovered || focused;
        if (channel === 'pointer') hovered = true;
        else focused = true;
        if (wasActive || motion.matches) return;

        // 只在上一轮尚未清理时刷一次布局，使重进能从首帧开始。
        if (timer !== null) {
          stop();
          void card.offsetWidth;
        }
        card.classList.add('is-quiet-playing');
        timer = window.setTimeout(stop, cleanupMs);
      }

      entry.addEventListener('pointerenter', function (event) {
        if (fineHover.matches && event.pointerType !== 'touch' && event.buttons === 0) enter('pointer');
      });
      function leavePointer() { hovered = false; }
      entry.addEventListener('pointerleave', leavePointer);
      entry.addEventListener('pointercancel', leavePointer);
      link.addEventListener('focus', function () {
        if (link.matches(':focus-visible')) enter('keyboard');
      });
      link.addEventListener('blur', function () { focused = false; });

      reset.push(function () {
        hovered = false;
        focused = false;
        stop();
      });
    });

    function resetAll() { reset.forEach(function (clear) { clear(); }); }
    if (typeof motion.addEventListener === 'function') {
      motion.addEventListener('change', function () { if (motion.matches) resetAll(); });
    } else if (typeof motion.addListener === 'function') {
      motion.addListener(function () { if (motion.matches) resetAll(); });
    }
    window.addEventListener('pagehide', resetAll);
  }

  initProjectMotion();

  /* ---------- 首屏野猪头像微交互 ---------- */
  (function initHeroHog() {
    var btn = document.getElementById('hero-hog-btn');
    var note = document.getElementById('hero-hog-note');
    if (!btn || !note) return;
    var lines = [
      '正在把想法变成产品…',
      '右下角手套可以点点看 ↘',
      '保持好奇，持续折腾'
    ];
    var idx = 0;
    var hideTimer = 0;
    btn.addEventListener('click', function () {
      if (!reduceMotion) {
        btn.classList.remove('is-nodding');
        void btn.offsetWidth;
        btn.classList.add('is-nodding');
      }
      note.textContent = lines[idx % lines.length];
      idx += 1;
      note.classList.add('is-show');
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(function () {
        note.classList.remove('is-show');
      }, 2400);
    });
  })();

  /* ---------- 页脚纸屑：滚入视口时飘落一次 ---------- */
  var PAPER_KEY = 'footerPaperPlayed';
  /* 只用站点色板：柔色 / 边框 / accent / 弱化 / 主色 */
  var PAPER_COLORS = [
    { fill: '#FDF6EE', fold: 'rgba(212,165,116,.16)' },
    { fill: '#FDF6EE', fold: 'rgba(212,165,116,.16)' },
    { fill: '#E7E5E4', fold: 'rgba(168,162,158,.26)' },
    { fill: '#E7E5E4', fold: 'rgba(168,162,158,.26)' },
    { fill: '#D4A574', fold: 'rgba(87,83,78,.16)' },
    { fill: '#D4A574', fold: 'rgba(87,83,78,.16)' },
    { fill: '#A8A29E', fold: 'rgba(87,83,78,.18)' },
    { fill: '#57534E', fold: 'rgba(168,162,158,.24)' }
  ];

  var paperCanvas = null;
  var paperCtx = null;
  var paperRaf = 0;
  var paperBits = [];
  var paperW = 0;
  var paperH = 0;
  var paperAlpha = 1;
  var paperLast = 0;

  function paperResize() {
    if (!paperCanvas) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    paperW = window.innerWidth;
    paperH = window.innerHeight;
    paperCanvas.width = Math.round(paperW * dpr);
    paperCanvas.height = Math.round(paperH * dpr);
    paperCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Each world has its own silhouette and trajectory. Leave original paper untouched.
  const pigments = {
    crt: ['#7fffc1', '#28db74', '#c6ffdc'],
    win: ['#000080', '#fff', '#008080'],
    neo: ['#59faff', '#ff4eae', '#ab88ff'],
    bit: ['#ffde53', '#7affee', '#ff83bd'],
    void: ['#ff7a36', '#ffca69', '#ff5034'],
    ink: ['#212b2a', '#3f4d48', '#626a60', '#202824', '#9c3225'],
    manga: ['#fff', '#101010']
  };
  let paperWorld = '';
  function buildWorld(world, origin) {
    const colors = pigments[world];
    const total = Math.min(64, Math.max(19, Math.ceil(paperW / 26)));
    paperBits = Array.from({length: total}, (_, i) => ({
      x: paperW * (.04 + .92 * (i + Math.random()) / total),
      y: origin, type: i, color: colors[i % colors.length],
      size: .64 + Math.random() * .8, swing: Math.random() * 6.28,
      reach: Math.min(360, paperH * .42) * (.33 + Math.random() * .67),
      age: -Math.random() * 520, life: 2350 + Math.random() * 1300,
    }));
  }
  function worldParticle(p) {
    const c = paperCtx, t = p.age / p.life, id = paperWorld;
    const angle = p.swing + t * 5;
    let x = p.x + Math.cos(p.swing) * 55 * t, y = p.y - p.reach * 4 * t * (1 - t);
    if (id === 'void' || id === 'ink' || id === 'crt') {
      y = p.y - p.reach * (1 - (1 - t) ** 2);
      if (id === 'crt') x = p.x;
      else x += Math.sin(angle) * 26;
    }
    if (id === 'neo') x += 96 * t;
    if (id === 'bit') { x = Math.round(x / 3) * 3; y = Math.round(y / 3) * 3; }
    c.save();
    c.translate(x, y);
    c.globalAlpha = Math.min(1, t * 12, (1 - t) * 3);
    // Let the shower frame the contact block without concealing its links.
    const distance = Math.abs(x - paperW * .5);
    const clear = Math.min(1, Math.max(0, (distance - Math.min(paperW * .39, 300)) / 76));
    const height = Math.min(1, Math.max(0, (p.y - y - 52) / 48));
    c.globalAlpha *= 1 - height * (1 - clear) * .82;
    c.fillStyle = c.strokeStyle = p.color;
    c.scale(p.size, p.size);
    c.beginPath();
    if (id === 'ink') {
      // Diluted wash with a tapered brush tip and a fine satellite droplet.
      c.rotate(Math.sin(angle) * .85);
      c.globalAlpha *= .82 - .38 * t;
      const wash = c.createRadialGradient(0, 3, 1, 0, 2, 12);
      wash.addColorStop(0, p.color);
      wash.addColorStop(1, p.color + '14');
      c.fillStyle = wash;
      c.moveTo(1, -13);
      c.bezierCurveTo(-1, -6, -8, 0, -4, 6);
      c.bezierCurveTo(3, 12, 7, 1, 1, -13);
      c.fill();
      c.beginPath();
      c.arc(5, -8, 1.4, 0, 2 * Math.PI);
      c.fillStyle = p.color;
      c.fill();
    } else if (id === 'manga') {
      c.rotate(p.swing + t * .65);
      c.lineWidth = 1.7;
      for (let j = 0; j < 8; j++) {
        const r = j % 2 ? 2.6 : j % 4 ? 7 : 12;
        c.lineTo(Math.cos(j * Math.PI / 4) * r, Math.sin(j * Math.PI / 4) * r);
      }
      c.closePath();
      c.strokeStyle = '#101010';
      c.fill();
      c.stroke();
    } else if (id === 'crt') {
      c.font = 'bold 13px monospace';
      for (let j = 0; j < 3; j++) {
        c.fillText('01ABCDEF'[Math.floor(p.type + t * 14 + j) % 8], 0, j * 13);
        c.globalAlpha *= .5;
      }
    } else if (id === 'win') {
      // Windows-era beveled title bars and arrow pointers.
      if (p.type % 2) {
        c.moveTo(-4,-8); c.lineTo(-4,7); c.lineTo(0,3); c.lineTo(3,10);
        c.lineTo(6,8); c.lineTo(3,2); c.lineTo(8,2); c.closePath();
        c.strokeStyle = '#111'; c.fill(); c.stroke();
      } else {
        c.fillStyle = '#222'; c.fillRect(-8,-6,18,15);
        c.fillStyle = '#fff'; c.fillRect(-9,-7,18,15);
        c.fillStyle = '#c0c0c0'; c.fillRect(-8,-6,17,14);
        c.fillStyle = '#000080'; c.fillRect(-7,-5,15,4);
        c.fillStyle = '#eee'; c.fillRect(4,-4,3,2);
      }
    } else if (id === 'bit') {
      const rows = p.type % 2 ? [4, 14, 31, 14, 4] : [10, 31, 31, 14, 4];
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 5; col++)
          if (rows[row] & (1 << col)) c.fillRect(col * 3 - 7, row * 3 - 7, 3, 3);
    } else if (id === 'neo') {
      c.shadowColor = p.color; c.shadowBlur = 9;
      c.rotate(.54);
      c.fillRect(-1, -10, 2, 20);
      c.fillStyle = '#fff'; c.fillRect(-.45, -9, .9, 18);
    } else if (id === 'void') {
      c.rotate(Math.cos(angle) * .8);
      c.shadowColor = '#ff4308'; c.shadowBlur = 9;
      c.globalAlpha *= .78 + .21 * Math.sin(angle * 7);
      c.moveTo(0,-7); c.lineTo(2,1); c.lineTo(-.5,4); c.lineTo(-2,0); c.fill();
    }
    c.restore();
  }

  function buildPaper(originY) {
    var count = paperW <= 480 ? 20 + Math.floor(Math.random() * 5)
                              : 40 + Math.floor(Math.random() * 11);
    var center = paperW / 2;
    var spread = Math.min(paperW * 0.82, 980);
    paperBits = [];
    for (var i = 0; i < count; i++) {
      var c = PAPER_COLORS[(Math.random() * PAPER_COLORS.length) | 0];
      var x = center + (Math.random() - 0.5) * spread;
      paperBits.push({
        x: x,
        y: originY + (Math.random() - 0.5) * 18,
        vx: (x - center) / (spread / 2) * 0.7 + (Math.random() - 0.5) * 1.1,
        vy: -(11 + Math.random() * 3),
        w: 4 + Math.random() * 5,
        h: 8 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        rotV: (Math.random() - 0.5) * 0.1,
        flip: Math.random() * Math.PI * 2,
        flipV: 0.035 + Math.random() * 0.055,
        swayAmp: 8 + Math.random() * 12,
        swayW: 0.0012 + Math.random() * 0.0012,
        swayPhase: Math.random() * Math.PI * 2,
        g: 0.26 + Math.random() * 0.08,
        drag: 0.988 + Math.random() * 0.004,
        fall: 2 + Math.random() * 0.7,   /* 终端速度：轻纸片不会被重力一直加速 */
        color: c.fill,
        fold: c.fold,
        life: 3500 + Math.random() * 1000,
        age: 0
      });
    }
  }

  function drawPaper(p, alpha) {
    var sy = 0.675 + 0.325 * Math.cos(p.flip);
    var x = p.x + Math.sin(p.age * p.swayW + p.swayPhase) * p.swayAmp;
    paperCtx.save();
    paperCtx.translate(x, p.y);
    paperCtx.rotate(p.rot);
    paperCtx.scale(1, sy);
    paperCtx.globalAlpha = alpha;

    var w = p.w;
    var h = p.h;
    paperCtx.fillStyle = p.color;
    paperCtx.fillRect(-w / 2, -h / 2, w, h);
    paperCtx.fillStyle = p.fold;
    paperCtx.fillRect(-w / 2, -h / 2, w * 0.45, h);
    paperCtx.strokeStyle = 'rgba(28,25,23,.14)';
    paperCtx.lineWidth = 0.6;
    paperCtx.strokeRect(-w / 2 + 0.3, -h / 2 + 0.3, w - 0.6, h - 0.6);
    paperCtx.restore();
  }

  function paperFrame(now) {
    var dt = Math.min(2.5, (now - paperLast) / 16.667);
    paperLast = now;
    paperCtx.clearRect(0, 0, paperW, paperH);

    var alive = false;
    for (var i = 0; i < paperBits.length; i++) {
      var p = paperBits[i];
      if (p.age >= p.life) continue;
      p.age += dt * 16.667;

      if (paperWorld) {
        if (p.age > 0 && p.age < p.life) worldParticle(p);
        alive = true;
        continue;
      }
      p.vy += p.g * dt;
      p.vx *= Math.pow(p.drag, dt);
      p.vy *= Math.pow(p.drag, dt);
      if (p.vy > p.fall) p.vy = p.fall;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.rotV * dt;
      p.flip += p.flipV * dt;

      var local = p.age / p.life;
      var fadeAt = 1 - 800 / p.life;
      var a = local > fadeAt ? (1 - local) / (1 - fadeAt) : 1;
      drawPaper(p, Math.max(0, a) * paperAlpha);
      alive = true;
    }

    if (alive) {
      paperRaf = requestAnimationFrame(paperFrame);
    } else {
      stopPaper();
    }
  }

  function stopPaper() {
    if (paperRaf) {
      cancelAnimationFrame(paperRaf);
      paperRaf = 0;
    }
    window.removeEventListener('resize', paperResize);
    if (paperCanvas && paperCanvas.parentNode) {
      paperCanvas.parentNode.removeChild(paperCanvas);
    }
    paperCanvas = null;
    paperCtx = null;
    paperBits = [];
    document.dispatchEvent(new Event('hogrush:paper-change'));
  }

  function playPaper(footer) {
    if (paperCanvas) return;

    var dpr = Math.min(2, window.devicePixelRatio || 1);

    paperW = window.innerWidth;
    paperH = window.innerHeight;
    paperAlpha = root.classList.contains('dark') ? 0.72 : 1;

    var rect = footer.getBoundingClientRect();
    var originY = Math.max(paperH * 0.45, Math.min(paperH * 0.95, rect.top + 4));

    paperCanvas = document.createElement('canvas');
    paperCanvas.className = 'paper-fx';
    paperCanvas.setAttribute('aria-hidden', 'true');
    paperCanvas.width = Math.round(paperW * dpr);
    paperCanvas.height = Math.round(paperH * dpr);
    document.body.appendChild(paperCanvas);

    paperCtx = paperCanvas.getContext('2d');
    if (!paperCtx) { stopPaper(); return; }
    paperCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    document.dispatchEvent(new Event('hogrush:paper-change'));

    paperWorld = pigments[root.dataset?.world] ? root.dataset.world : '';
    if (paperWorld) buildWorld(paperWorld, originY);
    else buildPaper(originY);
    paperLast = performance.now();
    window.addEventListener('resize', paperResize, { passive: true });
    paperRaf = requestAnimationFrame(paperFrame);
  }

  function initFooterPaper() {
    /* 博客页（列表 / 文章）不要纸屑：body 上带 data-no-paper 即整体跳过，
       不建 canvas、不挂 observer；主站不受影响，行为完全不变 */
    if (document.body && document.body.hasAttribute('data-no-paper')) return;

    var footer = document.querySelector('.site-footer');
    if (!footer || typeof window.IntersectionObserver !== 'function') return;

    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const footerMotto = footer.querySelector('.home-footer-motto');
    const homeMotto = footerMotto?.textContent;
    const footnotes = {
      crt: '> run curiosity.sh _',
      win: '就绪　｜　想法已保存',
      neo: '灵感在线，今夜不关灯',
      bit: '再试一次，解锁下一关',
      void: '余火未熄，故事还在继续',
      ink: '心有丘壑，落笔成山河',
      manga: '下一话，敬请期待！',
    };
    function updateMotto() {
      if (footerMotto && !root.hasAttribute('data-jumping'))
        footerMotto.textContent = footnotes[root.dataset.world] || homeMotto;
    }
    const seen = new Set();
    let visible = false;
    function attempt() {
      if (!visible || motion.matches || root.hasAttribute('data-jumping') || paperCanvas) return;
      const key = PAPER_KEY + (root.dataset.world ? ':' + root.dataset.world : '');
      if (seen.has(key)) return;
      try { if (sessionStorage.getItem(key)) return; } catch {}
      seen.add(key);
      try { sessionStorage.setItem(key, '1'); } catch {}
      playPaper(footer);
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      attempt();
    }, { threshold: 0.5 });
    observer.observe(footer);
    const worlds = new MutationObserver(() => {
      updateMotto();
      if (paperCanvas) stopPaper();
      attempt();
    });
    if (footer.classList.contains('home-footer')) {
      updateMotto();
      worlds.observe(root, {attributes:true, attributeFilter:['data-world', 'data-jumping']});
    }
    document.addEventListener('hogrush:infinity-start', function () {
      seen.add(PAPER_KEY);
      stopPaper();
    }, { once: true });

    function onMotionChange() {
      if (motion.matches) stopPaper();
      else attempt();
    }

    if (typeof motion.addEventListener === 'function') {
      motion.addEventListener('change', onMotionChange);
    } else if (typeof motion.addListener === 'function') {
      motion.addListener(onMotionChange); /* 旧版 Safari */
    }
  }

  initFooterPaper();

  /* ---------- 占位链接：文章详情页尚未上线，点击不跳转、不回到页首 ---------- */
  Array.prototype.forEach.call(
    document.querySelectorAll('a[aria-disabled="true"]'),
    function (link) {
      link.addEventListener('click', function (e) {
        /* 只拦默认跳转（# 会滚回页首），焦点保留在链接上，方便继续用键盘浏览 */
        e.preventDefault();
      });
    }
  );

  /* ---------- 整卡可点：文字层盖在 stretched link 遮罩之上以便拖选，
     点在这些文字上时由脚本把点击转交给卡片主链接（选中文字时不跳转）。
     首页已上线的项目卡（.card--live）与工作页的案例卡（.work-card--live）同样适用 ---------- */
  Array.prototype.forEach.call(
    document.querySelectorAll('.blog-card--live, .card--live, .work-card--live'),
    function (card) {
      card.addEventListener('click', function (e) {
        /* 标题链接自身、或卡片内其它真实链接：交给浏览器原生处理 */
        if (e.target.closest && e.target.closest('a[href]')) return;
        /* 用户正在选字复制：不跳转，保留选中结果 */
        var selection = window.getSelection && window.getSelection();
        if (selection && String(selection).length > 0) return;
        var link = card.querySelector('.blog-card-link, .card-link, .work-card-link');
        if (!link || link.getAttribute('aria-disabled') === 'true') return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        window.location.href = link.href;
      });
    }
  );

  /* ---------- 邮箱地址：点击复制（不发邮件） ---------- */
  var copyMailBtn = document.querySelector('[data-copy-mail]');
  if (copyMailBtn) {
    var copyToast = null;
    var copyTimer = 0;

    var showCopyToast = function (text) {
      if (!copyToast) {
        copyToast = document.createElement('div');
        copyToast.className = 'copy-toast';
        copyToast.setAttribute('role', 'status');
        document.body.appendChild(copyToast);
      }
      copyToast.textContent = text;
      void copyToast.offsetWidth; /* 先落一帧，首次创建也能播过渡 */
      copyToast.classList.add('is-on');
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(function () {
        copyToast.classList.remove('is-on');
      }, 1800);
    };

    /* 老浏览器 / 非安全上下文没有 Clipboard API，退回到 execCommand */
    var legacyCopy = function (value) {
      var field = document.createElement('textarea');
      field.value = value;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.top = '-1000px';
      document.body.appendChild(field);
      field.select();
      var ok;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      document.body.removeChild(field);
      return ok;
    };

    copyMailBtn.addEventListener('click', function () {
      var value = copyMailBtn.getAttribute('data-copy-mail') || '';
      if (!value) return;
      var fail = function () { showCopyToast('复制失败，请手动选中复制'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(
          function () { showCopyToast('邮箱已复制'); },
          function () { if (legacyCopy(value)) showCopyToast('邮箱已复制'); else fail(); }
        );
      } else if (legacyCopy(value)) {
        showCopyToast('邮箱已复制');
      } else {
        fail();
      }
    });
  }

  /* ---------- 页脚年份 ---------- */
  var yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- 本地开发环境标识（仅 localhost / 127.0.0.1 / ::1 生效） ---------- */
  (function initLocalDevIndicator() {
    var host = (window.location && window.location.hostname || '').toLowerCase();
    if (host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]' && host !== '::1') return;

    var DEV_PREFIX = '[DEV] ';
    var syncTitle = function () {
      var current = document.title || '';
      if (current.indexOf(DEV_PREFIX) !== 0) {
        document.title = DEV_PREFIX + current;
      }
    };
    syncTitle();

    var titleEl = document.querySelector('title');
    if (titleEl && typeof MutationObserver === 'function') {
      new MutationObserver(syncTitle).observe(titleEl, {
        childList: true,
        characterData: true,
        subtree: true
      });
    }

    var applyFavicon = function (href, type) {
      if (!document.head || !href) return;
      var oldLinks = document.head.querySelectorAll('link[rel~="icon"]');
      for (var i = 0; i < oldLinks.length; i++) {
        if (oldLinks[i].parentNode) oldLinks[i].parentNode.removeChild(oldLinks[i]);
      }
      var link = document.createElement('link');
      link.rel = 'icon';
      link.type = type || 'image/png';
      link.sizes = '32x32';
      link.href = href;
      link.setAttribute('data-local-dev-favicon', 'true');
      document.head.appendChild(link);
    };

    var pngIcon = document.head && document.head.querySelector('link[rel="icon"][sizes="32x32"]');
    var sourceIconHref = (pngIcon && pngIcon.getAttribute('href')) || '/favicon-32x32.png';
    var fallbackSvg = 'data:image/svg+xml,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
      '<rect width="32" height="32" rx="8" fill="#2563eb"/>' +
      '<circle cx="16" cy="16" r="6" fill="#eff6ff"/></svg>'
    );
    applyFavicon(fallbackSvg, 'image/svg+xml');

    if (typeof Image === 'function') {
      var img = new Image();
      img.onload = function () {
        try {
          var canvas = document.createElement('canvas');
          canvas.width = 32;
          canvas.height = 32;
          var ctx = canvas.getContext && canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, 32, 32);
          var imgData = ctx.getImageData(0, 0, 32, 32);
          var data = imgData.data;
          for (var i = 0; i < data.length; i += 4) {
            if (data[i + 3] === 0) continue;
            var r = data[i];
            var g = data[i + 1];
            var b = data[i + 2];
            data[i] = b;
            data[i + 1] = Math.min(255, Math.round(g * 0.92 + b * 0.08));
            data[i + 2] = Math.min(255, Math.round(r * 1.15));
          }
          ctx.putImageData(imgData, 0, 0);
          applyFavicon(canvas.toDataURL('image/png'), 'image/png');
        } catch {}
      };
      img.src = sourceIconHref;
    }

    if (document.head && !document.getElementById('local-dev-badge-style')) {
      var style = document.createElement('style');
      style.id = 'local-dev-badge-style';
      style.textContent =
        '.local-dev-badge{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));z-index:95;display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;border:1px solid rgba(37,99,235,.26);background:rgba(239,246,255,.86);color:#1d4ed8;font:600 10px/1.4 ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;letter-spacing:.08em;box-shadow:0 1px 4px rgba(29,78,216,.1);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:.88;pointer-events:none;user-select:none}' +
        '.local-dev-badge::before{content:"";width:6px;height:6px;border-radius:50%;background:#2563eb;flex:none}' +
        'html.dark .local-dev-badge{border-color:rgba(96,165,250,.3);background:rgba(23,37,84,.8);color:#93c5fd;box-shadow:0 1px 6px rgba(0,0,0,.35)}' +
        'html.dark .local-dev-badge::before{background:#60a5fa}' +
        'body:has([data-infinity]) .local-dev-badge{right:max(16px,env(safe-area-inset-right))}' +
        'body:has([data-infinity]:not([data-stage="0"])) .local-dev-badge{right:calc(max(18px,env(safe-area-inset-right)) + 102px)}' +
        '@media (max-width:767px){.local-dev-badge{right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));padding:2px 7px;font-size:9.5px}body:has([data-infinity]) .local-dev-badge{right:max(8px,env(safe-area-inset-right))}body:has([data-infinity]:not([data-stage="0"])) .local-dev-badge{right:calc(max(8px,env(safe-area-inset-right)) + 70px)}}' +
        '@media print{.local-dev-badge{display:none!important}}';
      document.head.appendChild(style);
    }

    if (document.body && !document.querySelector('[data-local-dev-badge]')) {
      var badge = document.createElement('div');
      badge.className = 'local-dev-badge';
      badge.setAttribute('data-local-dev-badge', 'true');
      badge.setAttribute('data-snap-ignore', '');
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = 'LOCAL DEV';
      document.body.appendChild(badge);
    }
  })();
})();
