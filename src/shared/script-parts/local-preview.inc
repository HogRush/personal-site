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
