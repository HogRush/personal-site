export const worlds = [
  ['home', '001', '原宇宙'],
  ['crt', '2199', '终端矩阵', '#01100c', '#74ffc2', '#40ed89'],
  ['win', '1998', 'PC时代', '#008080', '#101020', '#000080'],
  ['neo', '2077', '霓虹都市', '#090823', '#ddffff', '#29f6ff'],
  ['bit', '008', 'Bit王国', '#40308a', '#fff', '#ffde53'],
  ['void', '404', '余烬世界', '#100c12', '#ffddd0', '#ff6146'],
  ['ink', 'INK', '水墨山河', '#f1eddf', '#232428', '#9c3020'],
  ['manga', 'MANGA', '漫画世界', '#fff', '#000', '#111'],
];

/* 平行宇宙专属猪头 Logo（266×266，替代表情滤镜）；版本号与 tests/asset-versions.json 联动 */
export const WORLD_LOGOS = {
  crt: '/assets/rift-v1/logos/hog-crt.webp?v=20261226-return1',
  win: '/assets/rift-v1/logos/hog-win.webp?v=20261226-return1',
  neo: '/assets/rift-v1/logos/hog-neo.webp?v=20261226-return1',
  void: '/assets/rift-v1/logos/hog-void.webp?v=20261226-return1',
  ink: '/assets/rift-v1/logos/hog-ink.webp?v=20261226-return1',
  manga: '/assets/rift-v1/logos/hog-manga.webp?v=20261226-return1',
};

export const sparkColors = {
  crt: ['#91ffbc', '#27da6e'],
  win: ['#1747ed', '#fafafa'],
  neo: ['#40efff', '#ff479a'],
  bit: ['#ffe45e', '#ca8bff'],
  void: ['#ffcd70', '#ff4514'],
  ink: ['#253739', '#bf432c'],
  manga: ['#111', '#9c9c9c'],
};

// Pick at the moment of activation so network timing can't change a choice.
export function shuffleWorlds(current) {
  const pool = worlds.map((_, i) => i).filter(i => i !== 0 && i !== current);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

// Keep the original cascade position. Retain decoded logos across every beat
// of a jump; the page's ordinary header and hero images stay untouched.
export function worldAssets(template) {
  const loaded = new Map();
  const styles = template ? [...template.content.querySelectorAll('link[rel=stylesheet]')] : [];
  const inserted = new Map();
  let pending, ready = false;
  function load(source) {
    if (loaded.has(source)) return loaded.get(source);
    const logo = typeof source === 'string';
    const node = logo ? new Image() : source.cloneNode();
    const promise = new Promise(resolve => {
      let done = false;
      const timeout = setTimeout(() => finish(false), 8000);
      function finish(ok) {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        node.onload = node.onerror = null;
        if (!ok) {
          loaded.delete(source);
          inserted.delete(source);
          node.remove();
        }
        resolve(ok ? node : null);
      }
      node.onload = () => {
        if (logo && node.decode) node.decode().then(() => finish(true), () => finish(node.naturalWidth > 0));
        else finish(true);
      };
      node.onerror = () => finish(false);
      if (logo) {
        node.decoding = 'async';
        node.fetchPriority = 'low';
        node.src = source;
      } else {
        // A failed earlier sheet can retry after its successor has loaded.
        // Restore its original cascade position without reloading the rest.
        const next = styles.slice(styles.indexOf(source) + 1).find(style => inserted.has(style));
        (inserted.get(next) || template).before(node);
        inserted.set(source, node);
      }
    });
    loaded.set(source, promise);
    return promise;
  }
  function warm() {
    if (!template) return Promise.resolve(false);
    if (!pending) {
      pending = Promise.all([...styles, ...Object.values(WORLD_LOGOS)].map(load)).then(results => {
        ready = results.every(Boolean);
        if (!ready) pending = null;
        return ready;
      });
    }
    return pending;
  }
  return { warm, get ready() { return ready; } };
}
