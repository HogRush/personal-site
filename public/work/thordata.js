/* 结果系统：主图 / 证物清单 -> lightbox；折叠按钮 -> 展开；来源缺失 -> 轻提示 */
    (function () {
      var lb = document.getElementById('cs-lb');
      if (!lb) return;
      var lbFrame = document.getElementById('cs-lb-frame');
      var lbPh = document.getElementById('cs-lb-ph');
      var titleEl = document.getElementById('cs-lb-title');
      var capEl = document.getElementById('cs-lb-cap');
      var phTitle = document.getElementById('cs-lb-ph-title');
      var phSub = document.getElementById('cs-lb-ph-sub');
      var closeBtn = document.getElementById('cs-lb-close');
      var toast = document.getElementById('cs-toast');
      var tTimer;

      function say(msg) {
        if (!toast) return;
        toast.textContent = msg;
        toast.classList.add('is-on');
        clearTimeout(tTimer);
        tTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 2200);
      }
      /* 文档阅读器模块也会用到同一条 toast（页码越界反馈等） */
      window.__csSay = say;

      /* lightbox：文档页由 .cs-doc-card 内的阅读栏承担，这里只处理主图与占位。
         支持单图与组合主图（is-pair 竖版并排 / is-stack 宽条上下），均不裁切。 */
      function show(o) {
        o = o || {};
        /* 先把焦点交给触发元素：原生 dialog 关闭时会把焦点还给 showModal 前的
           activeElement；macOS 上鼠标点按钮并不聚焦，这里补一次，保证焦点回位 */
        if (o.invoker && o.invoker.focus) o.invoker.focus({ preventScroll: true });
        titleEl.textContent = o.title || '结果预览';
        capEl.innerHTML = o.cap || '';
        Array.prototype.forEach.call(lbFrame.querySelectorAll('img.cs-lb-img'), function (im) { im.remove(); });
        lbFrame.classList.remove('has-img', 'is-multi', 'is-row', 'is-col');
        var list = o.imgs || (o.src ? [{ src: o.src, alt: o.alt }] : []);
        if (list.length) {
          lbPh.hidden = true;
          if (list.length > 1) lbFrame.classList.add('is-multi', o.layout === 'row' ? 'is-row' : 'is-col');
          else lbFrame.classList.add('has-img');
          list.forEach(function (it) {
            var im = document.createElement('img');
            im.className = 'cs-lb-img';
            im.src = it.src;
            im.alt = it.alt || o.title || '';
            lbFrame.appendChild(im);
          });
        } else {
          lbPh.hidden = false;
          phTitle.textContent = o.phTitle || '截图待插入';
          phSub.textContent = o.phSub || '原图比例 · 建议宽度 1600px 以上';
        }
        /* 原生 dialog：顶层渲染、焦点陷阱、Esc 关闭、关闭后焦点回到触发元素
           全部交给浏览器，不再手写 lastFocus / keydown / body 锁滚 */
        lb.showModal();
      }

      function close() {
        lb.close();
      }

      /* A. 主图：有图按原图放大（组合主图多张一起展示），没图弹占位提示层 */
      Array.prototype.forEach.call(document.querySelectorAll('.cs-feature-media'), function (btn) {
        btn.addEventListener('click', function () {
          var fig = btn.closest('.cs-feature');
          var imgs = Array.prototype.slice.call(btn.querySelectorAll('img'));
          var cap = fig ? fig.querySelector('.cs-feature-cap .cs-cap') : null;
          var range = fig ? fig.querySelector('.cs-feature-cap .cs-range') : null;
          var pt = btn.querySelector('.cs-ph-t');
          var ps = btn.querySelector('.cs-ph-s');
          var capHTML = cap ? cap.innerHTML : '';
          if (range) capHTML += '　·　' + range.innerHTML;
          show({
            invoker: btn,
            title: cap ? cap.textContent : '结果预览',
            cap: capHTML,
            imgs: imgs.map(function (im) { return { src: im.currentSrc || im.src, alt: im.alt }; }),
            layout: btn.classList.contains('is-pair') ? 'row' : 'col',
            phTitle: cap ? cap.textContent.replace(/^结果位? ?\d+ · /, '') : '截图待插入',
            phSub: range ? range.textContent : (ps ? ps.textContent : '')
          });
        });
      });

      /* B. 证物清单：图片类开 lightbox（有 data-img 用真实图，否则占位），其余（data-static）不做交互 */
      Array.prototype.forEach.call(document.querySelectorAll('.cs-ev-row'), function (a) {
        var kind = a.getAttribute('data-kind');
        var label = a.getAttribute('data-ev-title') || '';
        var meta = a.querySelector('.cs-ev-m');
        function go(e) {
          if (a.getAttribute('href') || a.hasAttribute('data-static')) return; /* 真实文件与静态行不做交互 */
          e.preventDefault();
          if (kind === 'image') {
            var src = a.getAttribute('data-img');
            show({
              invoker: a,
              title: label,
              cap: '<b>' + label + '</b>' + (meta ? '　·　' + meta.textContent : ''),
              imgs: src ? [{ src: src, alt: label }] : [],
              phTitle: label,
              phSub: meta ? meta.textContent : '截图待插入'
            });
          } else {
            say('暂无预览：' + label + '（' + (meta ? meta.textContent : '未提供文件') + '）');
          }
        }
        a.addEventListener('click', go);
        a.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
            e.preventDefault();
            go(e);
          }
        });
      });

      /** 折叠：清单默认 5 条、表格默认 5 行，展开后行高不变 */
      Array.prototype.forEach.call(document.querySelectorAll('.cs-more, .cs-table-more'), function (btn) {
        var box = document.getElementById(btn.getAttribute('aria-controls'));
        if (!box) return;
        var items = box.tagName === 'TABLE'
          ? Array.prototype.slice.call(box.querySelectorAll('tbody > tr'))
          : Array.prototype.filter.call(box.children, function (el) { return el.tagName === 'LI'; });
        var unit = box.tagName === 'TABLE' ? ' 行' : ' 条';
        var LIMIT = 5;
        function set(on) {
          items.forEach(function (el, i) { if (i >= LIMIT) el.hidden = !on; });
          btn.setAttribute('aria-expanded', on ? 'true' : 'false');
          var t = btn.querySelector('span');
          if (t) t.textContent = on ? '收起，只看前 ' + LIMIT + unit : '展开全部 ' + items.length + unit;
        }
        btn.addEventListener('click', function () {
          set(btn.getAttribute('aria-expanded') !== 'true');
        });
      });

      closeBtn.addEventListener('click', close);
      /* closedby="any" 负责点击遮罩与 Esc；Safari 暂不支持 closedby，
         只在不支持时挂一层兜底，判断指针确实落在 dialog 外才关闭 */
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        lb.addEventListener('click', function (e) {
          if (e.target !== lb) return;
          var r = lb.getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
          close();
        });
      }
    })();
