(() => {
  const body = document.querySelector('#about .about-body');
  const original = [...body.childNodes];
  const sign = body.querySelector('.about-sign');
  const leaf = document.querySelector('#ink-sheet').content.firstElementChild.cloneNode(true);
  const front = leaf.querySelector('.ink-front');
  const back = leaf.querySelector('.ink-back');
  const name = leaf.querySelector('.ink-name');
  const home = leaf.querySelector('.ink-return');
  const pen = leaf.querySelector('.pen-pig');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(any-hover: hover)');
  const script = leaf.querySelector('.ink-script');
  const times = [150, 145, 165, 105, 210, 140, 215, 75, 155, 220, 34, 165, 80, 185, 155, 145];
  let written = false,
    writing = false,
    running = false,
    queued = false;
  const animations = new Set();

  function stop() {
    for (const animation of animations) animation.cancel();
    animations.clear();
    writing = running = queued = false;
    pen.classList.remove('is-visible');
  }
  function animate(el, frames, duration, delay = 0, options = {}) {
    const animation = el.animate(frames, { duration, delay, fill: 'backwards', ...options });
    animations.add(animation);
    animation.onfinish = () => {
      if (options.fill !== 'both' && options.fill !== 'forwards') animations.delete(animation);
    };
    return animation;
  }
  function trace(path, delay, duration) {
    const length = path.getTotalLength() + 2;
    return animate(
      path,
      [
        { strokeDasharray: String(length), strokeDashoffset: length, opacity: 0 },
        { strokeDasharray: String(length), strokeDashoffset: length - 1, opacity: 1, offset: 0.02 },
        { strokeDasharray: String(length), strokeDashoffset: 0, opacity: 1 },
      ],
      duration,
      delay,
      { easing: 'cubic-bezier(.35,.12,.36,.99)' },
    );
  }
  function write(delay = 0) {
    stop();
    written = true;
    if (reduced.matches) return;
    writing = true;

    const writingSpeed = 1.18;
    const lifts = [0, 1, 2, 3, 4, 6, 7, 9, 11, 12];
    let last;
    script.querySelectorAll('path').forEach((path, i) => {
      last = trace(path, delay, times[i] / writingSpeed);
      delay += (times[i] + (lifts.includes(i) ? 48 : 0)) / writingSpeed;
    });
    last.addEventListener('finish', () => {
      writing = false;
      if (queued) pig();
    });
  }
  // Auto-scroll can reveal the signature before the first clipping frame.
  // Leave its full ink in place on that first entry. A normal handwriting
  // animation already in progress is allowed to finish undisturbed.
  function inAsh() {
    return !world && body.matches('[data-ash-ink],[data-snap-gone],[data-snap-clipping]');
  }
  function pig(delay = 0) {
    if (inAsh()) return;
    if (running || front.inert || !leaf.isConnected) return;
    if (writing) {
      queued = true;
      return;
    }

    if (reduced.matches) {
      pen.classList.add('is-visible');
      return;
    }
    stop();
    running = true;
    trot(delay);
  }
  function trot(delay) {
    const part = (key) => pen.querySelector('.pen-' + key);
    const launch = delay + 1410;
    const strides = [286, 254, 238, 222, 220, 238];
    const duration = strides.reduce((sum, ms) => sum + ms, 0);
    const total = launch - delay + duration + 380;
    animate(
      pen,
      [{ opacity: 0 }, { opacity: 1, offset: 0.02 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }],
      total,
      delay,
    ).addEventListener('finish', stop);
    trace(part('link'), delay, 340);
    animate(part('link'), [{ opacity: 1 }, { opacity: 0 }], 350, delay + 765, { fill: 'forwards' });
    let start = delay + 330;
    const beats = [155, 375, 100, 50, 45, 72, 72];
    part('body')
      .querySelectorAll('path')
      .forEach((path, i) => {
        trace(path, start, beats[i]);
        start += beats[i];
      });
    const ease = { easing: 'ease-in-out' };
    animate(
      part('eye'),
      [{ transform: 'scaleY(1)' }, { transform: 'scaleY(.12)' }, { transform: 'scaleY(1)' }],
      115,
      delay + 1060,
      ease,
    );
    animate(
      part('ear'),
      [
        { transform: 'rotate(0deg)' },
        { transform: 'rotate(24deg)' },
        { transform: 'rotate(-6deg)' },
        { transform: 'rotate(0deg)' },
      ],
      300,
      delay + 1000,
      ease,
    );
    animate(
      part('body'),
      [
        { transform: 'none' },
        { transform: 'translate(-1px,-1px) rotate(7deg)', offset: 0.43 },
        { transform: 'translate(2px,0) rotate(-4deg) scale(1.03,.91)', offset: 0.84 },
        { transform: 'none' },
      ],
      405,
      launch - 405,
      ease,
    );

    // Sample the same curved baseline for the hooves and the ink left behind.
    const line = part('ground');
    const length = line.getTotalLength();
    const travel = [],
      bodyFrames = [],
      ears = [],
      tail = [],
      legs = [[], []],
      trail = [];
    const reach = [0, 21, 52, 88, 126, 164, 201];
    const lift = [3.4, 5, 4.1, 3.5, 4.6, 3.2];
    let elapsed = 0;
    strides.forEach((ms, i) => {
      for (let n = 0; n <= 16; n++) {
        if (i && !n) continue;
        const t = n / 16;
        const offset = (elapsed + ms * t) / duration;
        const d = reach[i] + (reach[i + 1] - reach[i]) * (i ? t : t * t * (1.6 - 0.6 * t));
        const at = line.getPointAtLength(d + 13);
        const phase = t * Math.PI * 2;
        const air = Math.max(0, 1 - ((t - 0.49) / 0.41) ** 2);
        const rise = air * lift[i];
        const pitch = 6 * Math.sin(phase);
        const opacity = Math.min(1, (201 - d) / 29);
        travel.push({ offset, opacity, transform: 'translate(' + at.x + 'px,' + at.y + 'px)' });
        bodyFrames.push({
          offset,
          transform:
            'translateY(' +
            -rise +
            'px) rotate(' +
            pitch +
            'deg) scaleY(' +
            (1 + 0.035 * air - 0.05 * Math.max(0, Math.cos(phase))) +
            ')',
        });
        ears.push({ offset, transform: 'rotate(' + (16 * air - 5 * Math.sin(phase)) + 'deg)' });
        tail.push({ offset, transform: 'rotate(' + -15 * Math.sin(phase - 0.65) + 'deg)' });
        legs.forEach((frames, j) => {
          const angle = (j ? -1 : 1) * 49 * Math.sin(phase - 1.12 + j * 0.72);
          frames.push({ offset, transform: 'rotate(' + angle + 'deg)' });
        });
        trail.push({
          offset,
          strokeDasharray: String(length + 2),
          strokeDashoffset: Math.max(0, length - d - 7),
          opacity: Math.min(1, d / 9),
        });
      }
      elapsed += ms;
    });
    animate(line, trail, duration, launch);
    animate(part('travel'), travel, duration, launch, { fill: 'both' });
    animate(part('body'), bodyFrames, duration, launch, { fill: 'none' });
    animate(part('ear'), ears, duration, launch, { fill: 'none' });
    animate(part('tail'), tail, duration, launch, { fill: 'none' });
    pen
      .querySelectorAll('.pen-leg')
      .forEach((leg, i) => animate(leg, legs[i], duration, launch, { fill: 'none' }));
  }
  function turn(reverse) {
    if (!world && front.inert !== reverse)
      document.dispatchEvent(new CustomEvent('hogrush:sheet', { detail: reverse }));
    stop();
    written = true;
    front.inert = reverse;
    back.inert = !reverse;

    leaf.classList.toggle('turned', reverse);
    (reverse ? home : name).focus({ preventScroll: true });
  }
  name.onclick = () => turn(true);
  home.onclick = () => turn(false);
  name.onpointerenter = (e) => {
    if (!hover.matches || e.pointerType === 'touch') return;
    if (world) perform();
    else if (written) pig();
  };
  name.onkeydown = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (world) perform();
      else pig();
    }
  };
  back.onkeydown = (e) => {
    if (e.key !== 'Escape') return;
    // In a parallel world Escape closes the flipped sheet before it exits the world.
    if (world) e.stopPropagation();
    turn(false);
  };
  const root = document.documentElement;
  const originalSVG = name.firstElementChild;
  let world = '', modulePromise, previewed = false;
  function perform() {
    if (reduced.matches || front.inert || !world || running) return;
    const svg = name.firstElementChild;
    const letters = [...svg.querySelectorAll('[data-letter]')];
    let end = 1050;
    running = true;
    if (letters.length) {
      letters.forEach((g, i) => {
        if (world === 'crt') animate(g,[{opacity:0},{opacity:1}],50,i*86,{easing:'steps(1)'});
        else animate(g,[{translate:'0 4px'},{translate:'0 -4px',offset:.42},{translate:'0 0'}],240,i*55,{easing:'steps(4)'});
      });
    } else if (world === 'ink' || world === 'manga') {
      const paths = [...svg.querySelectorAll('g > g > path')];
      paths.forEach((p,i)=>animate(p,[{opacity:0},{opacity:1}],145,i*(world==='ink'?51:20)));
    } else if (world === 'win') {
      svg.querySelectorAll('[data-script] path').forEach((p,i)=>trace(p,i*68,135));
      end = 1250;
    } else if (world === 'neo') {
      animate(svg,[{opacity:.22},{opacity:.94},{opacity:.55},{opacity:1}],410,0,{easing:'steps(7)'});
    }
    svg.querySelectorAll('[data-spark]').forEach(g=>animate(g,[{opacity:0},{opacity:1}],210,350));
    svg.querySelectorAll('[data-cursor]').forEach(g=>animate(g,[{opacity:0},{opacity:1}],350,0,{iterations:3,easing:'steps(2)'}));
    svg.querySelectorAll('[data-seal]').forEach(g=>animate(g,[{opacity:0,scale:1.35},{opacity:1,scale:.94},{scale:1}],240,795));
    svg.querySelectorAll('[data-ember]').forEach((g,i)=>animate(g,[{opacity:0,translate:'-3px 8px'},{opacity:1,translate:'0 0'}],610,i*65));
    animate(svg,[{},{}],end).addEventListener('finish',()=>{ running = false; });
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some(entry => entry.isIntersecting) || !leaf.isConnected) return;
      if (world) {
        if (!previewed) perform();
        previewed = true;
      } else if (!written) {
        if (inAsh()) written = true;
        else write(180);
      }
    },
    { threshold: 0.35 },
  );
  async function mount() {
    if (root.hasAttribute('data-jumping')) return;
    const id = root.dataset.world || '';
    if (id === world && leaf.isConnected) return;
    stop();
    observer.disconnect();
    if (id) {
      try {
        modulePromise ??= import('./world-signature.js?v=20261226-sign1');
        const { makeWorldSignature } = await modulePromise;
        if (root.dataset.world !== id || root.hasAttribute('data-jumping')) return;
        const image = makeWorldSignature(id, script);
        if (!image) throw new Error('Unknown signature style');
        name.replaceChildren(image);
      } catch {
        modulePromise = null;
        if (root.dataset.world === id) body.replaceChildren(...original);
        return;
      }
    } else if (name.firstElementChild !== originalSVG) {
      name.replaceChildren(originalSVG);
    }
    if (front.inert) {
      front.inert = false;
      back.inert = true;
      leaf.classList.remove('turned');
    }
    world = id;
    previewed = false;
    name.classList.toggle('world-name', !!world);
    if (!leaf.isConnected) {
      front.prepend(...original.filter(node => node !== sign));
      body.replaceChildren(leaf);
    }
    observer.observe(name);
  }
  new MutationObserver(mount).observe(root, {
    attributes: true,
    attributeFilter: ['data-world','data-jumping'],
  });
  mount();
  reduced.addEventListener('change', stop);
})();
