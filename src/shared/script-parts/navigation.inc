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

