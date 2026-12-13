// Do not start a hidden video for visitors who prefer reduced motion.
(function () {
  'use strict';
  const video = document.querySelector('.ip-video');
  if (!video) return;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function syncPlayback() {
    if (motion.matches) video.pause();
    else video.play().catch(() => { /* Native controls remain available. */ });
  }
  syncPlayback();
  if (motion.addEventListener) motion.addEventListener('change', syncPlayback);
  else motion.addListener(syncPlayback);
})();
