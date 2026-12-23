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

