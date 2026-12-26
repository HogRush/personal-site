/* ============================================================
   项目总览页 (/project) 交互脚本
   分类筛选 / 翻译演示 / 返回顶部显隐
   ============================================================ */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- 1. 全部作品分类筛选 ---------- */
  var filterBtns = Array.prototype.slice.call(document.querySelectorAll('.po-filter'));
  var rows = Array.prototype.slice.call(document.querySelectorAll('.po-row'));
  var countEl = document.getElementById('po-count');
  var emptyEl = document.getElementById('po-empty');

  function applyFilter(cat) {
    filterBtns.forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === cat));
    });
    var visible = 0;
    rows.forEach(function (row) {
      var hide = cat !== 'all' && row.dataset.cat !== cat;
      row.hidden = hide;
      if (!hide) visible += 1;
    });
    if (countEl) {
      countEl.textContent = String(visible).padStart(2, '0') + ' 项内容';
    }
    if (emptyEl) emptyEl.hidden = visible !== 0;
  }

  filterBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyFilter(btn.dataset.filter || 'all');
    });
  });

  /* 实验探索入口：跳到索引并切到实验筛选 */
  var hubLab = document.getElementById('po-hub-lab');
  if (hubLab) {
    hubLab.addEventListener('click', function () {
      applyFilter('lab');
      var target = document.getElementById('index');
      if (target) {
        target.scrollIntoView({ behavior: reduceMotion.matches ? 'instant' : 'smooth' });
      }
    });
  }

  /* ---------- 2. 翻译扩展封面三击空格交互演示 ---------- */
  var spaceBtn = document.getElementById('po-space');
  if (spaceBtn) {
    var taps = 0;
    var dots = Array.prototype.slice.call(document.querySelectorAll('.po-steps i'));
    var stepText = document.getElementById('po-steptext');
    var sentence = document.getElementById('po-sentence');
    var lang = document.getElementById('po-lang');
    var hint = document.getElementById('po-hint');

    spaceBtn.addEventListener('click', function () {
      taps = taps === 3 ? 0 : taps + 1;
      dots.forEach(function (dot, i) { dot.classList.toggle('is-on', i < taps); });
      if (stepText) stepText.textContent = taps + ' / 3';
      if (sentence) sentence.textContent = taps === 3 ? 'Stay curious. Bring ideas to life.' : '保持好奇，把想法做出来。';
      if (lang) lang.textContent = taps === 3 ? 'EN · 已翻译' : '中文 → EN';
      if (hint) hint.textContent = taps === 3 ? '翻译演示完成，再次点击重置' : '连续点击三次 Space 体验预设翻译演示';
    });
  }

  /* ---------- 3. 返回顶部按钮显隐与焦点回收 ---------- */
  var topBtn = document.getElementById('po-topbtn');
  if (topBtn) {
    var raf = 0;
    var topIntent = false;
    topBtn.addEventListener('click', function () { topIntent = true; });
    function syncTop() {
      raf = 0;
      var show = (window.scrollY || document.documentElement.scrollTop || 0) > 420;
      topBtn.classList.toggle('is-visible', show);
      if (!show) {
        var active = document.activeElement;
        var bodyFocus = !active || active === document.body || active === document.documentElement;
        // The #top hash moves focus to <body id="top"> before this scroll
        // settles, so remember the button intent instead of only checking focus.
        if (topIntent && (active === topBtn || bodyFocus)) {
          var main = document.getElementById('main');
          if (main) {
            if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
            main.focus({ preventScroll: true });
          }
        }
        if (active !== topBtn) topIntent = false;
      }
    }
    window.addEventListener('scroll', function () {
      if (!raf) raf = requestAnimationFrame(syncTop);
    }, { passive: true });
    syncTop();
  }
})();
