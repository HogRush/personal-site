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
        // Wait one frame so :focus-visible reflects keyboard vs pointer focus.
        requestAnimationFrame(function () {
          if (document.activeElement === link && link.matches(':focus-visible')) enter('keyboard');
        });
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

