/* ==========================================================================
   Thordata 案例页增强脚本
   - 顶部 KPI 与结果区双栏数字：进入视口时平滑计数，尊重 prefers-reduced-motion
   - JS 不可用或降级时，HTML 保留最终数值（渐进增强）
   ========================================================================== */
(function () {
  'use strict';

  var REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function fmtNum(val, decimals, comma) {
    var fixed = decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
    if (!comma) return fixed;
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  /* 更平缓柔和的 easeOutCubic，避免前半段冲得太快 */
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function animateCounter(el) {
    if (el.dataset.counted === '1') return;
    el.dataset.counted = '1';

    var from = parseFloat(el.dataset.from);
    var to = parseFloat(el.dataset.to);
    var decimals = parseInt(el.dataset.decimals || '0', 10);
    var comma = el.dataset.comma === '1';
    var baseDelay = parseInt(el.dataset.delay || '0', 10);
    /* 拉长时长至 2200ms，大跨度数字略慢至 2500ms，视觉更从容 */
    var span = Math.abs(to - from);
    var defaultDur = span >= 500 ? 2500 : 2150;
    var duration = parseInt(el.dataset.duration || String(defaultDur), 10);
    var delay = Math.round(baseDelay * 1.15);

    if (isNaN(from) || isNaN(to)) return;
    if (REDUCE) {
      el.textContent = fmtNum(to, decimals, comma);
      return;
    }

    el.textContent = fmtNum(from, decimals, comma);

    function start() {
      var t0 = performance.now();
      function tick(now) {
        var p = Math.min(1, (now - t0) / duration);
        var eased = easeOutCubic(p);
        var cur = from + (to - from) * eased;
        el.textContent = fmtNum(cur, decimals, comma);
        if (p < 1) {
          requestAnimationFrame(tick);
        } else {
          el.textContent = fmtNum(to, decimals, comma);
        }
      }
      requestAnimationFrame(tick);
    }

    if (delay > 0) setTimeout(start, delay);
    else start();
  }

  /* 首帧就切换到起始值，避免“先显示终值、再跳回 0 计数”的闪跳 */
  function resetCounter(el) {
    var from = parseFloat(el.dataset.from);
    var to = parseFloat(el.dataset.to);
    if (isNaN(from) || isNaN(to)) return;
    var decimals = parseInt(el.dataset.decimals || '0', 10);
    el.textContent = fmtNum(from, decimals, el.dataset.comma === '1');
  }

  function initCounters() {
    var counters = Array.prototype.slice.call(document.querySelectorAll('.cs-count'));
    if (!counters.length) return;

    if (!REDUCE) counters.forEach(resetCounter);

    var loadEls = [];
    var scrollEls = [];

    counters.forEach(function (el) {
      if (el.dataset.trigger === 'scroll') scrollEls.push(el);
      else loadEls.push(el);
    });

    /* 首屏 KPI：稍作 180ms 缓冲再从容滚动，确保用户进页时第一眼就能看清滚动过程 */
    if (loadEls.length) {
      setTimeout(function () {
        loadEls.forEach(animateCounter);
      }, 180);
    }

    /* 结果区双栏：进入视口时触发 */
    if (scrollEls.length) {
      if (REDUCE || !('IntersectionObserver' in window)) {
        scrollEls.forEach(animateCounter);
        return;
      }
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          io.unobserve(entry.target);
          animateCounter(entry.target);
        });
      }, { threshold: 0.25, rootMargin: '0px 0px -36px 0px' });

      scrollEls.forEach(function (el) { io.observe(el); });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCounters);
  } else {
    initCounters();
  }
})();
