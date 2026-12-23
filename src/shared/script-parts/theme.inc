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

