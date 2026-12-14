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
  function pig(delay = 0) {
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
    if (hover.matches && e.pointerType !== 'touch' && written) pig();
  };
  name.onkeydown = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      pig();
    }
  };
  back.onkeydown = (e) => {
    if (e.key === 'Escape') turn(false);
  };
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !written && leaf.isConnected) write(180);
    },
    { threshold: 0.35 },
  );
  function mount() {
    if (document.documentElement.hasAttribute('data-world')) {
      stop();
      observer.disconnect();
      body.replaceChildren(...original);
      return;
    }
    front.prepend(...original.filter((node) => node !== sign));
    body.replaceChildren(leaf);
    observer.observe(name);
  }
  new MutationObserver(mount).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-world'],
  });
  mount();
  reduced.addEventListener('change', stop);
})();
