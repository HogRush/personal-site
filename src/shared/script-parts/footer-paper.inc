  /* ---------- 页脚纸屑：滚入视口时飘落一次 ---------- */
  var PAPER_KEY = 'footerPaperPlayed';
  /* 只用站点色板：柔色 / 边框 / accent / 弱化 / 主色 */
  var PAPER_COLORS = [
    { fill: '#FDF6EE', fold: 'rgba(212,165,116,.16)' },
    { fill: '#FDF6EE', fold: 'rgba(212,165,116,.16)' },
    { fill: '#E7E5E4', fold: 'rgba(168,162,158,.26)' },
    { fill: '#E7E5E4', fold: 'rgba(168,162,158,.26)' },
    { fill: '#D4A574', fold: 'rgba(87,83,78,.16)' },
    { fill: '#D4A574', fold: 'rgba(87,83,78,.16)' },
    { fill: '#A8A29E', fold: 'rgba(87,83,78,.18)' },
    { fill: '#57534E', fold: 'rgba(168,162,158,.24)' }
  ];

  var paperCanvas = null;
  var paperCtx = null;
  var paperRaf = 0;
  var paperBits = [];
  var paperW = 0;
  var paperH = 0;
  var paperAlpha = 1;
  var paperLast = 0;

  function paperResize() {
    if (!paperCanvas) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    paperW = window.innerWidth;
    paperH = window.innerHeight;
    paperCanvas.width = Math.round(paperW * dpr);
    paperCanvas.height = Math.round(paperH * dpr);
    paperCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Each world has its own silhouette and trajectory. Leave original paper untouched.
  const pigments = {
    crt: ['#7fffc1', '#28db74', '#c6ffdc'],
    win: ['#000080', '#fff', '#008080'],
    neo: ['#59faff', '#ff4eae', '#ab88ff'],
    bit: ['#ffde53', '#7affee', '#ff83bd'],
    void: ['#ff7a36', '#ffca69', '#ff5034'],
    ink: ['#212b2a', '#3f4d48', '#626a60', '#202824', '#9c3225'],
    manga: ['#fff', '#101010']
  };
  let paperWorld = '';
  function buildWorld(world, origin) {
    const colors = pigments[world];
    const total = Math.min(64, Math.max(19, Math.ceil(paperW / 26)));
    paperBits = Array.from({length: total}, (_, i) => ({
      x: paperW * (.04 + .92 * (i + Math.random()) / total),
      y: origin, type: i, color: colors[i % colors.length],
      size: .64 + Math.random() * .8, swing: Math.random() * 6.28,
      reach: Math.min(360, paperH * .42) * (.33 + Math.random() * .67),
      age: -Math.random() * 520, life: 2350 + Math.random() * 1300,
    }));
  }
  function worldParticle(p) {
    const c = paperCtx, t = p.age / p.life, id = paperWorld;
    const angle = p.swing + t * 5;
    let x = p.x + Math.cos(p.swing) * 55 * t, y = p.y - p.reach * 4 * t * (1 - t);
    if (id === 'void' || id === 'ink' || id === 'crt') {
      y = p.y - p.reach * (1 - (1 - t) ** 2);
      if (id === 'crt') x = p.x;
      else x += Math.sin(angle) * 26;
    }
    if (id === 'neo') x += 96 * t;
    if (id === 'bit') { x = Math.round(x / 3) * 3; y = Math.round(y / 3) * 3; }
    c.save();
    c.translate(x, y);
    c.globalAlpha = Math.min(1, t * 12, (1 - t) * 3);
    // Let the shower frame the contact block without concealing its links.
    const distance = Math.abs(x - paperW * .5);
    const clear = Math.min(1, Math.max(0, (distance - Math.min(paperW * .39, 300)) / 76));
    const height = Math.min(1, Math.max(0, (p.y - y - 52) / 48));
    c.globalAlpha *= 1 - height * (1 - clear) * .82;
    c.fillStyle = c.strokeStyle = p.color;
    c.scale(p.size, p.size);
    c.beginPath();
    if (id === 'ink') {
      // Diluted wash with a tapered brush tip and a fine satellite droplet.
      c.rotate(Math.sin(angle) * .85);
      c.globalAlpha *= .82 - .38 * t;
      const wash = c.createRadialGradient(0, 3, 1, 0, 2, 12);
      wash.addColorStop(0, p.color);
      wash.addColorStop(1, p.color + '14');
      c.fillStyle = wash;
      c.moveTo(1, -13);
      c.bezierCurveTo(-1, -6, -8, 0, -4, 6);
      c.bezierCurveTo(3, 12, 7, 1, 1, -13);
      c.fill();
      c.beginPath();
      c.arc(5, -8, 1.4, 0, 2 * Math.PI);
      c.fillStyle = p.color;
      c.fill();
    } else if (id === 'manga') {
      c.rotate(p.swing + t * .65);
      c.lineWidth = 1.7;
      for (let j = 0; j < 8; j++) {
        const r = j % 2 ? 2.6 : j % 4 ? 7 : 12;
        c.lineTo(Math.cos(j * Math.PI / 4) * r, Math.sin(j * Math.PI / 4) * r);
      }
      c.closePath();
      c.strokeStyle = '#101010';
      c.fill();
      c.stroke();
    } else if (id === 'crt') {
      c.font = 'bold 13px monospace';
      for (let j = 0; j < 3; j++) {
        c.fillText('01ABCDEF'[Math.floor(p.type + t * 14 + j) % 8], 0, j * 13);
        c.globalAlpha *= .5;
      }
    } else if (id === 'win') {
      // Windows-era beveled title bars and arrow pointers.
      if (p.type % 2) {
        c.moveTo(-4,-8); c.lineTo(-4,7); c.lineTo(0,3); c.lineTo(3,10);
        c.lineTo(6,8); c.lineTo(3,2); c.lineTo(8,2); c.closePath();
        c.strokeStyle = '#111'; c.fill(); c.stroke();
      } else {
        c.fillStyle = '#222'; c.fillRect(-8,-6,18,15);
        c.fillStyle = '#fff'; c.fillRect(-9,-7,18,15);
        c.fillStyle = '#c0c0c0'; c.fillRect(-8,-6,17,14);
        c.fillStyle = '#000080'; c.fillRect(-7,-5,15,4);
        c.fillStyle = '#eee'; c.fillRect(4,-4,3,2);
      }
    } else if (id === 'bit') {
      const rows = p.type % 2 ? [4, 14, 31, 14, 4] : [10, 31, 31, 14, 4];
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 5; col++)
          if (rows[row] & (1 << col)) c.fillRect(col * 3 - 7, row * 3 - 7, 3, 3);
    } else if (id === 'neo') {
      c.shadowColor = p.color; c.shadowBlur = 9;
      c.rotate(.54);
      c.fillRect(-1, -10, 2, 20);
      c.fillStyle = '#fff'; c.fillRect(-.45, -9, .9, 18);
    } else if (id === 'void') {
      c.rotate(Math.cos(angle) * .8);
      c.shadowColor = '#ff4308'; c.shadowBlur = 9;
      c.globalAlpha *= .78 + .21 * Math.sin(angle * 7);
      c.moveTo(0,-7); c.lineTo(2,1); c.lineTo(-.5,4); c.lineTo(-2,0); c.fill();
    }
    c.restore();
  }

  function buildPaper(originY) {
    var count = paperW <= 480 ? 20 + Math.floor(Math.random() * 5)
                              : 40 + Math.floor(Math.random() * 11);
    var center = paperW / 2;
    var spread = Math.min(paperW * 0.82, 980);
    paperBits = [];
    for (var i = 0; i < count; i++) {
      var c = PAPER_COLORS[(Math.random() * PAPER_COLORS.length) | 0];
      var x = center + (Math.random() - 0.5) * spread;
      paperBits.push({
        x: x,
        y: originY + (Math.random() - 0.5) * 18,
        vx: (x - center) / (spread / 2) * 0.7 + (Math.random() - 0.5) * 1.1,
        vy: -(11 + Math.random() * 3),
        w: 4 + Math.random() * 5,
        h: 8 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        rotV: (Math.random() - 0.5) * 0.1,
        flip: Math.random() * Math.PI * 2,
        flipV: 0.035 + Math.random() * 0.055,
        swayAmp: 8 + Math.random() * 12,
        swayW: 0.0012 + Math.random() * 0.0012,
        swayPhase: Math.random() * Math.PI * 2,
        g: 0.26 + Math.random() * 0.08,
        drag: 0.988 + Math.random() * 0.004,
        fall: 2 + Math.random() * 0.7,   /* 终端速度：轻纸片不会被重力一直加速 */
        color: c.fill,
        fold: c.fold,
        life: 3500 + Math.random() * 1000,
        age: 0
      });
    }
  }

  function drawPaper(p, alpha) {
    var sy = 0.675 + 0.325 * Math.cos(p.flip);
    var x = p.x + Math.sin(p.age * p.swayW + p.swayPhase) * p.swayAmp;
    paperCtx.save();
    paperCtx.translate(x, p.y);
    paperCtx.rotate(p.rot);
    paperCtx.scale(1, sy);
    paperCtx.globalAlpha = alpha;

    var w = p.w;
    var h = p.h;
    paperCtx.fillStyle = p.color;
    paperCtx.fillRect(-w / 2, -h / 2, w, h);
    paperCtx.fillStyle = p.fold;
    paperCtx.fillRect(-w / 2, -h / 2, w * 0.45, h);
    paperCtx.strokeStyle = 'rgba(28,25,23,.14)';
    paperCtx.lineWidth = 0.6;
    paperCtx.strokeRect(-w / 2 + 0.3, -h / 2 + 0.3, w - 0.6, h - 0.6);
    paperCtx.restore();
  }

  function paperFrame(now) {
    var dt = Math.min(2.5, (now - paperLast) / 16.667);
    paperLast = now;
    paperCtx.clearRect(0, 0, paperW, paperH);

    var alive = false;
    for (var i = 0; i < paperBits.length; i++) {
      var p = paperBits[i];
      if (p.age >= p.life) continue;
      p.age += dt * 16.667;

      if (paperWorld) {
        if (p.age > 0 && p.age < p.life) worldParticle(p);
        alive = true;
        continue;
      }
      p.vy += p.g * dt;
      p.vx *= Math.pow(p.drag, dt);
      p.vy *= Math.pow(p.drag, dt);
      if (p.vy > p.fall) p.vy = p.fall;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.rotV * dt;
      p.flip += p.flipV * dt;

      var local = p.age / p.life;
      var fadeAt = 1 - 800 / p.life;
      var a = local > fadeAt ? (1 - local) / (1 - fadeAt) : 1;
      drawPaper(p, Math.max(0, a) * paperAlpha);
      alive = true;
    }

    if (alive) {
      paperRaf = requestAnimationFrame(paperFrame);
    } else {
      stopPaper();
    }
  }

  function stopPaper() {
    if (paperRaf) {
      cancelAnimationFrame(paperRaf);
      paperRaf = 0;
    }
    window.removeEventListener('resize', paperResize);
    if (paperCanvas && paperCanvas.parentNode) {
      paperCanvas.parentNode.removeChild(paperCanvas);
    }
    paperCanvas = null;
    paperCtx = null;
    paperBits = [];
    document.dispatchEvent(new Event('hogrush:paper-change'));
  }

  function playPaper(footer) {
    if (paperCanvas) return;

    var dpr = Math.min(2, window.devicePixelRatio || 1);

    paperW = window.innerWidth;
    paperH = window.innerHeight;
    paperAlpha = root.classList.contains('dark') ? 0.72 : 1;

    var rect = footer.getBoundingClientRect();
    var originY = Math.max(paperH * 0.45, Math.min(paperH * 0.95, rect.top + 4));

    paperCanvas = document.createElement('canvas');
    paperCanvas.className = 'paper-fx';
    paperCanvas.setAttribute('aria-hidden', 'true');
    paperCanvas.width = Math.round(paperW * dpr);
    paperCanvas.height = Math.round(paperH * dpr);
    document.body.appendChild(paperCanvas);

    paperCtx = paperCanvas.getContext('2d');
    if (!paperCtx) { stopPaper(); return; }
    paperCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    document.dispatchEvent(new Event('hogrush:paper-change'));

    paperWorld = pigments[root.dataset?.world] ? root.dataset.world : '';
    if (paperWorld) buildWorld(paperWorld, originY);
    else buildPaper(originY);
    paperLast = performance.now();
    window.addEventListener('resize', paperResize, { passive: true });
    paperRaf = requestAnimationFrame(paperFrame);
  }

  function initFooterPaper() {
    /* 博客页（列表 / 文章）不要纸屑：body 上带 data-no-paper 即整体跳过，
       不建 canvas、不挂 observer；主站不受影响，行为完全不变 */
    if (document.body && document.body.hasAttribute('data-no-paper')) return;

    var footer = document.querySelector('.site-footer');
    if (!footer || typeof window.IntersectionObserver !== 'function') return;

    var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const footerMotto = footer.querySelector('.home-footer-motto');
    const homeMotto = footerMotto?.textContent;
    const footnotes = {
      crt: '> run curiosity.sh _',
      win: '就绪　｜　想法已保存',
      neo: '灵感在线，今夜不关灯',
      bit: '再试一次，解锁下一关',
      void: '余火未熄，故事还在继续',
      ink: '心有丘壑，落笔成山河',
      manga: '下一话，敬请期待！',
    };
    function updateMotto() {
      if (footerMotto && !root.hasAttribute('data-jumping'))
        footerMotto.textContent = footnotes[root.dataset.world] || homeMotto;
    }
    const seen = new Set();
    let visible = false;
    let homeFxTriggered = false;
    function hasActiveHomeFx() {
      const rs = root.getAttribute('data-rift-stage');
      return (
        homeFxTriggered ||
        (rs !== null && rs !== '' && rs !== '0') ||
        root.hasAttribute('data-jumping') ||
        root.hasAttribute('data-returning') ||
        root.hasAttribute('data-zero') ||
        root.hasAttribute('data-infinity-finale')
      );
    }
    function suppressHomePaper() {
      if (homeFxTriggered) return;
      homeFxTriggered = true;
      seen.add(PAPER_KEY);
      if (!root.dataset.world && paperCanvas) stopPaper();
    }
    function attempt() {
      if (!visible || motion.matches || root.hasAttribute('data-jumping') || paperCanvas) return;

      // 首页彩片不与平行宇宙的纸屑同时飘；触发了首页大特效的本次访问也不再补播
      const isHome = !root.dataset.world;
      if (isHome && hasActiveHomeFx()) return;

      const key = PAPER_KEY + (root.dataset.world ? ':' + root.dataset.world : '');
      if (seen.has(key)) return;
      try { if (sessionStorage.getItem(key)) return; } catch {}
      seen.add(key);
      try { sessionStorage.setItem(key, '1'); } catch {}
      playPaper(footer);
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      attempt();
    }, { threshold: 0.5 });
    observer.observe(footer);
    const worlds = new MutationObserver(() => {
      updateMotto();
      if (root.dataset.world || hasActiveHomeFx()) suppressHomePaper();
      if (paperCanvas) stopPaper();
      attempt();
    });
    if (footer.classList.contains('home-footer')) {
      updateMotto();
      worlds.observe(root, {
        attributes: true,
        attributeFilter: [
          'data-world',
          'data-jumping',
          'data-returning',
          'data-rift-stage',
          'data-zero',
          'data-infinity-finale',
        ],
      });
    }
    document.addEventListener('hogrush:infinity-start', suppressHomePaper);
    document.addEventListener('hogrush:rift-spasm', suppressHomePaper);
    document.addEventListener('hogrush:sheet', suppressHomePaper);
    document.addEventListener('hogrush:rift-state', function (e) {
      var d = e.detail;
      if (d && (d.crack > 0 || d.charge > 0 || d.current > 0)) suppressHomePaper();
    });
    const FX_TRIGGER_SEL =
      '#hero-hog-btn,.hero-title-accent,.inf-trigger,#zero-guide,[data-infinity-rewind]';
    document.addEventListener(
      'pointerdown',
      function (e) {
        if (
          !root.dataset.world &&
          e.target &&
          e.target.closest &&
          e.target.closest(FX_TRIGGER_SEL)
        )
          suppressHomePaper();
      },
      true,
    );
    document.addEventListener(
      'keydown',
      function (e) {
        if (
          !root.dataset.world &&
          (e.key === 'Enter' || e.key === ' ') &&
          e.target &&
          e.target.closest &&
          e.target.closest(FX_TRIGGER_SEL)
        )
          suppressHomePaper();
      },
      true,
    );

    function onMotionChange() {
      if (motion.matches) stopPaper();
      else attempt();
    }

    if (typeof motion.addEventListener === 'function') {
      motion.addEventListener('change', onMotionChange);
    } else if (typeof motion.addListener === 'function') {
      motion.addListener(onMotionChange); /* 旧版 Safari */
    }
  }

  initFooterPaper();

