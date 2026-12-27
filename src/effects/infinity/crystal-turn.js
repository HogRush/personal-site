(() => {
  const root = document.querySelector('[data-infinity]');
  if (!root) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const base = document.currentScript?.src || location.href;
  const VERSION = '20261227-turn1';
  let loading = false;
  let atlases = [];
  function prepare() {
    if (motion.matches || loading || !['blank', 'ready'].includes(root.dataset.finale)) return;
    loading = true;
    atlases = ['time', 'power'].map((stone) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = new URL(`${stone}-turn.webp?v=${VERSION}`, base).href;
      return img;
    });
    Promise.all(atlases.map((img) => img.decode()))
      .then(() => root.classList.add('time-loaded', 'power-loaded'))
      .catch(() => { loading = false; });
  }
  new MutationObserver(prepare).observe(root, { attributes: true, attributeFilter: ['data-finale'] });
  motion.addEventListener('change', prepare);
  prepare();
})();
