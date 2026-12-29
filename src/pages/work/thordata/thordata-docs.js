/* 文档卡阅读器（工厂）：每张 data-doc-card = 一个独立实例。
       一页一张 WebP：当前页只换 <img loading=\"lazy\"> 的 src，缩放交给 CSS 宽度百分比；
       相邻页用 new Image() 预热，缩略图仅全屏态惰性加载。
       实例之间的展开 / 翻页 / 缩放 / 全屏互不共享状态。
       配置全部来自 DOM：data-dir（逐页图片目录）、data-pages（页数）、
       data-doc-name（无障碍标签）、卡内 [data-role] 子元素、data-for 指向的全屏层。 */
    (function () {
      'use strict';

      var ZOOMS = [0.75, 1, 1.25, 1.5, 2];
      /* A4 版面基准（CSS px），与原文档视口同尺寸，保证 fit/缩放手感不变 */
      var BASE_W = 595.3, BASE_H = 841.9;
      var REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      var say = window.__csSay || function () {};

      function pad(n) { return (n < 10 ? '0' : '') + n; }

      function initCard(card) {
        var dir = (card.getAttribute('data-dir') || '').replace(/\/+$/, '');
        if (!dir) return;
        var docName = card.getAttribute('data-doc-name') || '文档';
        var total = parseInt(card.getAttribute('data-pages'), 10) || 1;

        /* 文档逐页图无逐文件名哈希：统一带版本号，且 _headers 给该目录协商缓存；换页图时顺手更新这个版本号。 */
        var PAGES_V = '20261226-docs1';
        function srcFor(n) { return dir + '/p' + pad(n) + '.webp?v=' + PAGES_V; }
        function q(role) { return card.querySelector('[data-role="' + role + '"]'); }

        var els = {
          sum: q('sum'),
          exp: q('exp'),
          openBtn: q('open'),
          openT: q('openT'),
          closeBtn: q('close'),
          view: q('view'),
          page: q('page'),
          img: q('img'),
          skel: q('skel'),
          err: q('err'),
          retry: q('retry'),
          cur: q('cur'),
          total: q('total'),
          prev: q('prev'),
          next: q('next'),
          fit: q('fit'),
          zo: q('zo'),
          zi: q('zi'),
          zl: q('zl'),
          loc: q('loc'),
          locT: q('locT'),
          full: q('full')
        };
        if (!card.id || !els.exp || !els.view || !els.img || !els.openBtn) return;

        /* 全屏层按 data-for="<卡片 id>" 配对，两个实例各有一份，互不覆盖 */
        var fs = null;
        var fsEl = document.querySelector('[data-doc-fs][data-for="' + card.id + '"]');
        if (fsEl) {
          var fq = function (role) { return fsEl.querySelector('[data-role="' + role + '"]'); };
          fs = {
            el: fsEl, rail: fq('fsRail'), stage: fq('fsStage'), cv: fq('fsCv'),
            img: fq('fsImg'), count: fq('fsCount'), input: fq('fsInput'),
            exit: fq('fsExit'), prev: fq('fsPrev'), next: fq('fsNext'),
            zo: fq('fsZo'), zi: fq('fsZi'), zl: fq('fsZl'), load: fq('fsLoad'),
            total: fq('fsTotal')
          };
        }

        var state = { open: false, current: 1, zi: 1, fsOpen: false, painted: false };
        var pre = {};                 /* n -> Image，只保留当前页前后各一张 */
        var seq = 0, fsSeq = 0, locTimer = 0, pendingLoc = null;
        var fsRailBuilt = false;

        /* 锚点入口只在展开态左栏（cs-doc-ev）；收起卡面不放页码胶囊 */
        var anchors = Array.prototype.slice.call(card.querySelectorAll('.cs-doc-ev'));

        function clamp(n) { return Math.min(Math.max(Math.round(n) || 1, 1), total); }

        function viewportBox() {
          var cs = getComputedStyle(els.view);
          var padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
          return Math.max(120, els.view.clientWidth - padX);
        }

        /* fit-width：页宽 = 视口内宽，且不超过版面宽度的 1.25 倍 */
        function fitWidth() {
          return Math.min(viewportBox(), BASE_W * 1.25);
        }

        /* 预热相邻页；同时丢掉更远的 Image，避免一次加载整本 */
        function prefetch() {
          [state.current - 1, state.current + 1].forEach(function (n) {
            if (n < 1 || n > total) return;
            if (!pre[n]) { pre[n] = new Image(); pre[n].src = srcFor(n); }
          });
          Object.keys(pre).forEach(function (k) {
            var i = parseInt(k, 10);
            if (i < state.current - 1 || i > state.current + 1) delete pre[k];
          });
        }

        function showSkel() { if (els.skel) els.skel.hidden = false; if (els.err) els.err.hidden = true; }
        function hideSkel() { if (els.skel) els.skel.hidden = true; }
        function showErr() { if (els.skel) els.skel.hidden = true; if (els.err) els.err.hidden = false; }

        function renderPage() {
          var my = ++seq;
          var n = state.current;
          if (!state.painted) showSkel();
          else if (els.err) els.err.hidden = true;

          /* 宽度由容器控制，<img loading=\"lazy\"> 自身 width:100% —— 缩放即整页等比缩放 */
          els.page.style.width = Math.round(fitWidth() * ZOOMS[state.zi]) + 'px';

          var img = els.img;
          var src = srcFor(n);
          img.alt = docName + '第 ' + n + ' 页';
          if (img.getAttribute('src') === src && img.complete && img.naturalWidth) {
            painted(my);
            return;
          }
          img.onload = function () { if (my === seq) painted(my); };
          img.onerror = function () { if (my !== seq) return; showErr(); };
          img.src = src;
        }

        function painted(my) {
          if (my !== seq) return;
          state.painted = true;
          hideSkel();
          els.view.setAttribute('data-ready', '1');
          setTimeout(function () {
            if (my === seq) prefetch();
          }, 80);
          if (pendingLoc && pendingLoc.n === state.current) {
            showLoc(pendingLoc.n, pendingLoc.label);
            pendingLoc = null;
          }
        }

        /* ---------- 选中态 / 页码 / 缩放 UI ---------- */
        function syncChrome() {
          var n = state.current;
          if (els.cur) els.cur.textContent = String(n);
          if (els.total) els.total.textContent = String(total);
          if (els.prev) els.prev.disabled = n <= 1;
          if (els.next) els.next.disabled = n >= total;
          els.view.setAttribute('aria-label', docName + ' · 第 ' + n + ' / ' + total + ' 页');
          anchors.forEach(function (a) {
            var on = parseInt(a.getAttribute('data-anchor-page'), 10) === n;
            a.classList.toggle('is-on', on);
            a.setAttribute('aria-pressed', on ? 'true' : 'false');
            var st = a.querySelector('.cs-doc-ev-st');
            if (st) st.textContent = on ? '已选中' : '跳转查看';
          });
          var pct = Math.round(ZOOMS[state.zi] * 100);
          if (els.zl) els.zl.textContent = pct + '%';
          if (els.fit) els.fit.setAttribute('aria-pressed', state.zi === 1 ? 'true' : 'false');
          if (els.zo) els.zo.disabled = state.zi === 0;
          if (els.zi) els.zi.disabled = state.zi === ZOOMS.length - 1;
          if (fs) {
            if (fs.prev) fs.prev.disabled = n <= 1;
            if (fs.next) fs.next.disabled = n >= total;
            if (fs.count) fs.count.textContent = n + ' / ' + total;
            if (fs.input) fs.input.value = String(n);
            if (fs.total) fs.total.textContent = String(total);
            if (fs.zl) fs.zl.textContent = pct + '%';
            if (fs.zo) fs.zo.disabled = state.zi === 0;
            if (fs.zi) fs.zi.disabled = state.zi === ZOOMS.length - 1;
            markFsRail();
          }
        }

        /* ---------- 定位反馈条 ---------- */
        function showLoc(n, label) {
          if (!els.loc) return;
          if (els.locT) els.locT.textContent = '✓ 已定位至第 ' + n + ' 页' + (label ? ' · ' + label : '');
          els.loc.hidden = false;
          requestAnimationFrame(function () { els.loc.classList.add('is-on'); });
          clearTimeout(locTimer);
          locTimer = setTimeout(hideLoc, 3200);
        }
        function hideLoc() {
          clearTimeout(locTimer);
          if (!els.loc || els.loc.hidden) return;
          els.loc.classList.remove('is-on');
          setTimeout(function () {
            if (els.loc && !els.loc.classList.contains('is-on')) els.loc.hidden = true;
          }, 220);
        }

        /* ---------- 翻页 / 缩放 ---------- */
        function go(n, keepLoc) {
          var next = clamp(n);
          if (next === state.current && state.painted) {
            syncChrome();
            return;
          }
          state.current = next;
          if (!keepLoc) hideLoc();
          syncChrome();
          els.view.scrollTop = 0;
          els.view.scrollLeft = 0;
          renderPage();
          if (state.fsOpen) fsRender();
        }

        function setZoom(d) {
          var next = Math.min(Math.max(state.zi + d, 0), ZOOMS.length - 1);
          if (next === state.zi) return;
          state.zi = next;
          syncChrome();
          if (state.open) renderPage();
          if (state.fsOpen) fsRender();
        }

        var isEnvelope = card.getAttribute('data-envelope') === '1';
        var animBusy = false;
        var animTimer = 0;
        var clipTimer = 0;

        /* 清理过渡期间挂在卡片及内部面板上的所有临时内联样式 */
        function clearCardTransition() {
          clearTimeout(animTimer);
          clearTimeout(clipTimer);
          card.style.height = '';
          card.style.width = '';
          card.style.maxWidth = '';
          card.style.marginLeft = '';
          card.style.transform = '';
          card.style.transition = '';
          card.style.overflow = '';
          if (els.sum) {
            els.sum.style.position = '';
            els.sum.style.inset = '';
            els.sum.style.width = '';
            els.sum.style.opacity = '';
            els.sum.style.transition = '';
            els.sum.style.pointerEvents = '';
            els.sum.style.zIndex = '';
          }
          if (els.exp) {
            els.exp.style.opacity = '';
            els.exp.style.transform = '';
            els.exp.style.transition = '';
            els.exp.style.minWidth = '';
          }
          card.classList.remove('is-drawing', 'is-closing', 'is-expanding');
        }

        /* ---------- 展开 / 收起（单一连贯变形：宽、高、位置、淡入淡出同步过渡，零闪跳） ---------- */
        function openPanel(n, label) {
          var target = clamp(n || 1);
          if (state.open) {
            if (target !== state.current) go(target);
            if (label) showLoc(target, label);
            return;
          }
          if (animBusy) return;

          if (!isEnvelope || REDUCE) {
            state.open = true;
            card.classList.add('is-open');
            if (els.sum) els.sum.hidden = true;
            els.exp.hidden = false;
            els.openBtn.setAttribute('aria-expanded', 'true');
            if (els.openT) els.openT.textContent = '收起预览';
            state.current = target;
            if (label) pendingLoc = { n: target, label: label };
            syncChrome();
            renderPage();
            return;
          }

          animBusy = true;
          clearCardTransition();

          /* 1. 记录收起态精确尺寸与位置 */
          var parentRect = card.parentElement.getBoundingClientRect();
          var fromRect = card.getBoundingClientRect();
          var fromW = fromRect.width;
          var fromH = fromRect.height;
          var fromLeft = fromRect.left - parentRect.left;

          /* 2. 切入展开态并先渲染内容，测量目标宽、高、位置 */
          state.open = true;
          card.classList.add('is-open');
          if (els.sum) els.sum.hidden = true;
          els.exp.hidden = false;
          els.openBtn.setAttribute('aria-expanded', 'true');
          if (els.openT) els.openT.textContent = '收起预览';
          state.current = target;
          if (label) pendingLoc = { n: target, label: label };
          syncChrome();
          renderPage();

          var toRect = card.getBoundingClientRect();
          var toW = toRect.width;
          var toH = toRect.height;
          var toLeft = toRect.left - parentRect.left;

          /* 3. 把卡片精确锁回起点矩形，同时将纸袋面叠在上方准备交叉淡出 */
          /* 开头 130ms 两层都还不可见（纸袋面正在淡出、阅读器尚未淡入），先不裁剪，保住纸边完整；
             130ms 时由 clipTimer 切回 hidden（见步骤 4 末尾） */
          card.style.overflow = 'visible';
          card.style.maxWidth = 'none';
          card.style.transform = 'none';
          card.style.width = fromW + 'px';
          card.style.height = fromH + 'px';
          card.style.marginLeft = fromLeft + 'px';

          if (els.sum) {
            els.sum.hidden = false;
            els.sum.style.position = 'absolute';
            els.sum.style.inset = '0';
            els.sum.style.width = '100%';
            els.sum.style.zIndex = '3';
            els.sum.style.pointerEvents = 'none';
            els.sum.style.opacity = '1';
          }
          els.exp.style.minWidth = toW + 'px';
          els.exp.style.opacity = '0';
          els.exp.style.transform = 'translateX(16px)';

          /* 强制回流确保起点生效 */
          void card.offsetHeight;

          /* 4. 一气呵成同步过渡：宽、高、水平居中、阅读器滑入、纸袋面淡出 */
          var ease = 'cubic-bezier(0.22, 1, 0.36, 1)';
          card.style.transition = 'width 0.42s ' + ease + ', height 0.42s ' + ease + ', margin-left 0.42s ' + ease;
          card.style.width = toW + 'px';
          card.style.height = toH + 'px';
          card.style.marginLeft = toLeft + 'px';

          if (els.sum) {
            els.sum.style.transition = 'opacity 0.12s ease-out';
            els.sum.style.opacity = '0';
          }
          els.exp.style.transition = 'opacity 0.26s ease-out 0.14s, transform 0.42s ' + ease + ' 0.04s';
          els.exp.style.minWidth = fromW + 'px';
          els.exp.style.opacity = '1';
          els.exp.style.transform = 'translateX(0)';

          /* 纸袋面 0.12s 淡出完毕、阅读器 0.14s 才开始淡入：在两层都不可见的 130ms 再开启裁剪，
             此前卡片不裁剪，纸边 / 取纸口从第一帧起保持完整，不会出现纸边被裁短再恢复的闪动 */
          clearTimeout(clipTimer);
          clipTimer = setTimeout(function () {
            if (animBusy) card.style.overflow = 'hidden';
          }, 130);

          animTimer = setTimeout(function () {
            if (els.sum) els.sum.hidden = true;
            clearCardTransition();
            animBusy = false;
            /* 过渡全部稳定后再轻柔微调视口（仅当卡片顶部不在舒适可视区时） */
            var r = card.getBoundingClientRect();
            if (r.top < 72 || r.top > window.innerHeight * 0.55) {
              var top = r.top + window.pageYOffset - 84;
              window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
            }
          }, 440);
        }

        function closePanel() {
          if (!state.open || animBusy) return;
          if (state.fsOpen) closeFs(true);

          if (!isEnvelope || REDUCE) {
            state.open = false;
            card.classList.remove('is-open');
            state.fsOpen = false;
            els.exp.hidden = true;
            if (els.sum) els.sum.hidden = false;
            els.openBtn.setAttribute('aria-expanded', 'false');
            if (els.openT) els.openT.textContent = '查看预览';
            hideLoc();
            els.openBtn.focus({ preventScroll: true });
            return;
          }

          animBusy = true;
          clearCardTransition();
          if (els.openT) els.openT.textContent = '查看预览';
          els.openBtn.setAttribute('aria-expanded', 'false');

          /* 1. 记录展开态当前精确矩形 */
          var parentRect = card.parentElement.getBoundingClientRect();
          var fromRect = card.getBoundingClientRect();
          var fromW = fromRect.width;
          var fromH = fromRect.height;
          var fromLeft = fromRect.left - parentRect.left;

          /* 2. 临时切回收起态精确测量目标宽、高、位置（同帧内浏览器不会绘制） */
          card.classList.remove('is-open');
          els.exp.hidden = true;
          if (els.sum) els.sum.hidden = false;
          var toRect = card.getBoundingClientRect();
          var toW = toRect.width;
          var toH = toRect.height;
          var toLeft = toRect.left - parentRect.left;

          /* 3. 保持收起态底色框架，但把尺寸瞬间锁回展开态起点，同时叠放 exp 与 sum */
          els.exp.hidden = false;
          card.style.overflow = 'hidden';
          card.style.maxWidth = 'none';
          card.style.transform = 'none';
          card.style.width = fromW + 'px';
          card.style.height = fromH + 'px';
          card.style.marginLeft = fromLeft + 'px';

          if (els.sum) {
            els.sum.style.position = 'absolute';
            els.sum.style.inset = '0';
            els.sum.style.width = '100%';
            els.sum.style.zIndex = '2';
            els.sum.style.pointerEvents = 'none';
            els.sum.style.opacity = '0';
          }
          els.exp.style.minWidth = fromW + 'px';
          els.exp.style.opacity = '1';
          els.exp.style.transform = 'translateX(0)';

          /* 强制回流确保起点生效 */
          void card.offsetHeight;

          /* 4. 一气呵成同步回收：外框宽/高/位置收拢 + 阅读器轻盈右收淡出 + 纸袋面无缝浮现 */
          var ease = 'cubic-bezier(0.32, 0.72, 0, 1)';
          card.style.transition = 'width 0.4s ' + ease + ', height 0.4s ' + ease + ', margin-left 0.4s ' + ease;
          card.style.width = toW + 'px';
          card.style.height = toH + 'px';
          card.style.marginLeft = toLeft + 'px';

          els.exp.style.transition = 'opacity 0.14s ease-out, transform 0.3s ' + ease;
          els.exp.style.opacity = '0';
          els.exp.style.transform = 'translateX(20px)';

          if (els.sum) {
            els.sum.style.transition = 'opacity 0.2s ease-out 0.16s';
            els.sum.style.opacity = '1';
          }

          /* 阅读器 0.14s 已淡出完毕、纸袋面 0.16s 才开始淡入：在两层都不可见的 150ms 放开裁剪，
             纸边从淡入第一帧起就是完整形态，避免收尾瞬间纸边被裁断、动画结束才突然恢复 */
          clearTimeout(clipTimer);
          clipTimer = setTimeout(function () {
            if (animBusy) card.style.overflow = '';
          }, 150);

          animTimer = setTimeout(function () {
            state.open = false;
            state.fsOpen = false;
            els.exp.hidden = true;
            if (els.sum) els.sum.hidden = false;
            hideLoc();
            clearCardTransition();
            animBusy = false;
            els.openBtn.focus({ preventScroll: true });
          }, 420);
        }

        /* ---------- 全屏缩略图栏（常驻，惰性加载同一组 webp） ---------- */
        function buildFsRail() {
          if (fsRailBuilt || !fs || !fs.rail) return;
          fsRailBuilt = true;
          for (var i = 1; i <= total; i++) {
            (function (n) {
              var b = document.createElement('button');
              b.type = 'button';
              b.className = 'cs-doc-fs-th';
              b.setAttribute('data-page', n);
              b.setAttribute('aria-label', '第 ' + n + ' 页');
              var im = document.createElement('img');
              im.setAttribute('alt', '');
              im.setAttribute('decoding', 'async');
              b.appendChild(im);
              var s = document.createElement('span');
              s.className = 'cs-doc-fs-thn';
              s.textContent = n;
              b.appendChild(s);
              b.addEventListener('click', function () { go(n); });
              fs.rail.appendChild(b);
            })(i);
          }
          var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (en) {
              if (!en.isIntersecting) return;
              io.unobserve(en.target);
              var im = en.target.querySelector('img');
              if (!im) return;
              im.src = srcFor(parseInt(en.target.getAttribute('data-page'), 10));
            });
          }, { root: fs.rail, rootMargin: '220px 0px' });
          Array.prototype.forEach.call(fs.rail.children, function (b) { io.observe(b); });
        }

        function markFsRail() {
          if (!fs || !fs.rail) return;
          var cur = null;
          Array.prototype.forEach.call(fs.rail.children, function (b) {
            var on = parseInt(b.getAttribute('data-page'), 10) === state.current;
            b.classList.toggle('is-on', on);
            if (on) { b.setAttribute('aria-current', 'page'); cur = b; }
            else b.removeAttribute('aria-current');
          });
          if (cur) {
            var top = cur.offsetTop, bot = top + cur.offsetHeight;
            if (top < fs.rail.scrollTop) fs.rail.scrollTop = top - 8;
            else if (bot > fs.rail.scrollTop + fs.rail.clientHeight) fs.rail.scrollTop = bot - fs.rail.clientHeight + 8;
          }
        }

        /* ---------- 全屏 ---------- */
        function fsRender() {
          if (!fs || !fs.stage || !fs.img) return;
          var my = ++fsSeq;
          if (fs.load) fs.load.hidden = false;
          var w = Math.max(160, fs.stage.clientWidth - 44);
          var h = Math.max(160, fs.stage.clientHeight - 44);
          var fit = Math.min(w, h / (BASE_H / BASE_W));
          fs.cv.style.width = Math.round(fit * ZOOMS[state.zi]) + 'px';
          var img = fs.img;
          var src = srcFor(state.current);
          img.alt = docName + '第 ' + state.current + ' 页';
          function done() { if (my === fsSeq && fs.load) fs.load.hidden = true; }
          if (img.getAttribute('src') === src && img.complete && img.naturalWidth) { done(); return; }
          img.onload = done;
          img.onerror = done;
          img.src = src;
        }

        var fsSilent = false;

        /* toast 在 dialog 外会被 top layer 挡住（z-index 无效）：
           全屏期间把提示节点挂进当前 dialog，关闭时放回 main */
        function mountToast(dlg) {
          var t = document.getElementById('cs-toast');
          if (t && dlg) dlg.appendChild(t);
        }
        function unmountToast() {
          var t = document.getElementById('cs-toast');
          var page = document.querySelector('main.cs-page');
          if (t && page) page.appendChild(t);
        }

        function openFs() {
          if (!fs) return;
          if (!state.open) openPanel(state.current);
          state.fsOpen = true;
          if (els.full) els.full.focus({ preventScroll: true });  /* 同上：保证关闭后焦点回到全屏按钮 */
          fs.el.showModal();       /* 原生：顶层 + 焦点陷阱 + Esc，焦点落在首个可聚焦控件 */
          mountToast(fs.el);
          buildFsRail();
          syncChrome();
          fsRender();
        }

        function closeFs(silent) {
          if (!state.fsOpen) return;
          fsSilent = !!silent;
          state.fsOpen = false;
          fs.el.close();
        }

        /* ---------- 事件 ---------- */
        els.openBtn.addEventListener('click', function () {
          if (state.open) closePanel(); else openPanel(1);
        });
        if (els.closeBtn) els.closeBtn.addEventListener('click', closePanel);
        if (els.prev) els.prev.addEventListener('click', function () { go(state.current - 1); });
        if (els.next) els.next.addEventListener('click', function () { go(state.current + 1); });
        if (els.fit) els.fit.addEventListener('click', function () {
          if (state.zi === 1) {
            renderPage();
            return;
          }
          state.zi = 1;
          syncChrome();
          renderPage();
        });
        if (els.zo) els.zo.addEventListener('click', function () { setZoom(-1); });
        if (els.zi) els.zi.addEventListener('click', function () { setZoom(1); });
        if (els.full) els.full.addEventListener('click', openFs);
        if (els.retry) els.retry.addEventListener('click', function () {
          seq++;
          pre = {};
          state.painted = false;
          els.img.removeAttribute('src');
          if (els.err) els.err.hidden = true;
          renderPage();
        });

        /* 整卡可点：只响应空白/文字区域，链接与按钮各走自己的行为 */
        if (els.sum) els.sum.addEventListener('click', function (e) {
          if (e.target.closest('button, a')) return;
          openPanel(1);
        });

        anchors.forEach(function (a) {
          a.addEventListener('click', function () {
            openPanel(parseInt(a.getAttribute('data-anchor-page'), 10), a.getAttribute('data-anchor-label') || '');
          });
        });

        if (fs) {
          /* Esc / 遮罩关闭也走 close 事件：同步状态并恢复焦点与内联页 */
          fs.el.addEventListener('close', function () {
            var silent = fsSilent;
            fsSilent = false;
            state.fsOpen = false;
            unmountToast();
            if (silent) { if (els.openBtn) els.openBtn.focus({ preventScroll: true }); return; }
            if (els.full) els.full.focus({ preventScroll: true });
            renderPage();
          });
          if (fs.exit) fs.exit.addEventListener('click', function () { closeFs(false); });
          if (fs.prev) fs.prev.addEventListener('click', function () { go(state.current - 1); });
          if (fs.next) fs.next.addEventListener('click', function () { go(state.current + 1); });
          if (fs.zo) fs.zo.addEventListener('click', function () { setZoom(-1); });
          if (fs.zi) fs.zi.addEventListener('click', function () { setZoom(1); });
          if (fs.input) {
            fs.input.addEventListener('focus', function () { fs.input.select(); });
            fs.input.addEventListener('input', function () {
              fs.input.value = fs.input.value.replace(/[^0-9]/g, '').slice(0, 3);
            });
            fs.input.addEventListener('blur', function () { fs.input.value = String(state.current); });
          }
          if (fs.stage) {
            fs.stage.addEventListener('touchstart', function (e) {
              // 放大后可左右拖动查看页面，避免把平移或多指缩放误判为翻页。
              fs.stage._swipe = e.touches.length === 1 && fs.stage.scrollWidth <= fs.stage.clientWidth + 1;
              var t = e.touches[0];
              fs.stage._tx = t.clientX;
              fs.stage._ty = t.clientY;
            }, { passive: true });
            fs.stage.addEventListener('touchend', function (e) {
              if (!fs.stage._swipe || e.touches.length) return;
              var t = e.changedTouches[0];
              var dx = t.clientX - (fs.stage._tx || 0);
              var dy = t.clientY - (fs.stage._ty || 0);
              if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) go(state.current + (dx < 0 ? 1 : -1));
            }, { passive: true });
          }
        }

        document.addEventListener('keydown', function (e) {
          if (state.fsOpen) {
            if (fs && fs.input && e.target === fs.input) {
              if (e.key === 'Enter') {
                e.preventDefault();
                var v = parseInt(fs.input.value, 10);
                var target = isNaN(v) ? state.current : v;
                var cl = clamp(target);
                if (target !== cl) {
                  say('页码超出范围：已跳至第 ' + cl + ' 页（共 ' + total + ' 页）');
                  fs.input.value = String(cl);
                }
                go(cl);
                fs.input.blur();
              }
              return;
            }
            if (e.key === 'ArrowLeft') { e.preventDefault(); go(state.current - 1); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); go(state.current + 1); }
            return;
          }
          if (!state.open) return;
          if (!card.contains(document.activeElement) && !card.contains(e.target)) return;
          var tag = e.target && e.target.tagName;
          if (tag === 'INPUT' || tag === 'TEXTAREA') return;
          if (e.key === 'ArrowLeft') { e.preventDefault(); go(state.current - 1); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); go(state.current + 1); }
          else if (e.key === 'Escape') { closePanel(); }
        });

        /* 尺寸变化：重排当前页（保持 fit-width） */
        var roTimer = 0;
        if ('ResizeObserver' in window) {
          var ro = new ResizeObserver(function () {
            clearTimeout(roTimer);
            roTimer = setTimeout(function () {
              if (!state.open) return;
              if (state.fsOpen) { fsRender(); return; }
              if (els.view.clientWidth) renderPage();
            }, 160);
          });
          ro.observe(els.view);
          if (fs && fs.stage) ro.observe(fs.stage);
        }

        syncChrome();
      }

      Array.prototype.forEach.call(document.querySelectorAll('[data-doc-card]'), initCard);
    })();

// Preview-only documents. Subsequent clicks shake the sealed button without replaying the chain.
const buttons = document.querySelectorAll('.cs-doc-dl');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = x => Math.min(1, Math.max(0, x));

function artwork(i) {
  // Both sides share the same chain so each pair of links arrives together.
  const links = Array.from({length:8},()=>`<g class="cs-dl-link">
    <rect x="-2.85" y="-1.4" width="5.7" height="2.8" rx="1.4"/>
    <path d="M1.65 0h3.4"/>
  </g>`).join('');
  return `<svg viewBox="0 1.5 96 26" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">
    <g stroke-width=".95">
      <g id="cs-dl-strand-${i}">${links}</g>
      <use href="#cs-dl-strand-${i}" transform="translate(96 0) scale(-1 1)"/>
    </g>
    <g class="cs-dl-lock" transform="translate(8 0)" stroke-width="1.35">
      <path class="cs-dl-loop" d="M37 13v-2a3 3 0 0 1 6 0v2"/>
      <rect x="34.6" y="13" width="10.8" height="8.2" rx="2.1" fill="var(--color-surface)"/>
      <path d="M40 16.5v1.4"/>
    </g></svg>`;
}

function wrap(links) {
  const start = performance.now();
  function draw(now) {
    const ms = reduced.matches ? 500 : now-start;
    const t = clamp((ms-55)/310);
    const travel = 1-Math.pow(1-t,1.65);
    const slack = 2.1*Math.sin(Math.PI*travel) + 1.25*Math.sin(Math.PI*clamp((ms-245)/175));
    links.forEach((link,n)=>{
      // Distance along the chain. A half-turn around the rim foreshortens
      // each link before it passes over the face of the button.
      const d = 39.8 - 6.88*n - 53*(1-travel);
      const a = clamp(-d/10)*Math.PI;
      const depth = (1+Math.cos(a))/2;
      const x = d>=0 ? d : -3.45*Math.sin(a);
      const u = clamp(d/42);
      const y = 11 + 4.5*u*(2-u) + slack*Math.sin(Math.PI*u) - 1.6*(1-depth);
      const angle = d<0 ? 0 : Math.atan((9*(1-u)+slack*Math.PI*Math.cos(Math.PI*u))/42)*180/Math.PI;
      const scale = d>=0 ? 1 : .29+.71*Math.abs(Math.cos(a));
      link.setAttribute('transform',`translate(${x} ${y}) rotate(${angle}) scale(${scale} ${.75+.25*depth})`);
      link.setAttribute('opacity',.54*clamp((d+9)/5)*(.65+.35*depth));
    });
    if (ms < 420) requestAnimationFrame(draw);
  }
  draw(start);
}
buttons.forEach((button,i)=>{
  button.querySelector('.cs-dl-chains').innerHTML=artwork(i);
  const links=button.querySelectorAll('.cs-dl-link');
  button.addEventListener('click',()=>{
    button.classList.remove('is-shaking');
    void button.offsetWidth;
    button.classList.add('is-shaking');
    if (button.classList.contains('is-locked')) return;
    button.classList.add('is-locked');
    wrap(links);
    button.setAttribute('aria-label','下载文件已锁定');
  });
});
