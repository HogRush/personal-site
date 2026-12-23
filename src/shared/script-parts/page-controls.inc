  /* ---------- 占位链接：文章详情页尚未上线，点击不跳转、不回到页首 ---------- */
  Array.prototype.forEach.call(
    document.querySelectorAll('a[aria-disabled="true"]'),
    function (link) {
      link.addEventListener('click', function (e) {
        /* 只拦默认跳转（# 会滚回页首），焦点保留在链接上，方便继续用键盘浏览 */
        e.preventDefault();
      });
    }
  );

  /* ---------- 整卡可点：文字层盖在 stretched link 遮罩之上以便拖选，
     点在这些文字上时由脚本把点击转交给卡片主链接（选中文字时不跳转）。
     首页已上线的项目卡（.card--live）与工作页的案例卡（.work-card--live）同样适用 ---------- */
  Array.prototype.forEach.call(
    document.querySelectorAll('.blog-card--live, .card--live, .work-card--live'),
    function (card) {
      card.addEventListener('click', function (e) {
        /* 标题链接自身、或卡片内其它真实链接：交给浏览器原生处理 */
        if (e.target.closest && e.target.closest('a[href]')) return;
        /* 用户正在选字复制：不跳转，保留选中结果 */
        var selection = window.getSelection && window.getSelection();
        if (selection && String(selection).length > 0) return;
        var link = card.querySelector('.blog-card-link, .card-link, .work-card-link');
        if (!link || link.getAttribute('aria-disabled') === 'true') return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        window.location.href = link.href;
      });
    }
  );

  /* ---------- 邮箱地址：点击复制（不发邮件） ---------- */
  var copyMailBtn = document.querySelector('[data-copy-mail]');
  if (copyMailBtn) {
    var copyToast = null;
    var copyTimer = 0;

    var showCopyToast = function (text) {
      if (!copyToast) {
        copyToast = document.createElement('div');
        copyToast.className = 'copy-toast';
        copyToast.setAttribute('role', 'status');
        document.body.appendChild(copyToast);
      }
      copyToast.textContent = text;
      void copyToast.offsetWidth; /* 先落一帧，首次创建也能播过渡 */
      copyToast.classList.add('is-on');
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(function () {
        copyToast.classList.remove('is-on');
      }, 1800);
    };

    /* 老浏览器 / 非安全上下文没有 Clipboard API，退回到 execCommand */
    var legacyCopy = function (value) {
      var field = document.createElement('textarea');
      field.value = value;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.top = '-1000px';
      document.body.appendChild(field);
      field.select();
      var ok;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      document.body.removeChild(field);
      return ok;
    };

    copyMailBtn.addEventListener('click', function () {
      var value = copyMailBtn.getAttribute('data-copy-mail') || '';
      if (!value) return;
      var fail = function () { showCopyToast('复制失败，请手动选中复制'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(
          function () { showCopyToast('邮箱已复制'); },
          function () { if (legacyCopy(value)) showCopyToast('邮箱已复制'); else fail(); }
        );
      } else if (legacyCopy(value)) {
        showCopyToast('邮箱已复制');
      } else {
        fail();
      }
    });
  }

  /* ---------- 页脚年份 ---------- */
  var yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

