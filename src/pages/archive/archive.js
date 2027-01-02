/* ============================================================
   HogRush · 知识藏馆
   - History API 真路由：/archive、/archive/reading、/archive/book/:id
   - 原生 dialog + 820ms 可逆开合时间轴
   - 测量式分页（段落级）+ 单张纸 rotateY 翻页
   ============================================================ */
import {
  archiveRoute, isArchivePath, pathFor, readerAction, resolveBookmark, pageAtPosition, pageNumber, reflowPosition
} from './reader-state.mjs';

(function () {
  'use strict';

  var STORE = window.ArchiveStore && window.ArchiveStore.create(window.ARCHIVE_DATA);
  if (!STORE) return;

  var BOOKS = STORE.listBooks();

  var REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)');

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var clamp = function (n, lo, hi) {
    if (lo === undefined) lo = 0;
    if (hi === undefined) hi = 1;
    return Math.max(lo, Math.min(hi, n));
  };
  var mix = function (a, b, t) { return a + (b - a) * t; };
  var smooth = function (t) { t = clamp(t); return t * t * (3 - 2 * t); };
  var ease = function (a, b, p) { return smooth((p - a) / (b - a)); };
  var num = function (n) { return String(n).padStart(2, '0'); };
  var center = function (r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };

  var els = {
    header: $('#archive-header'),
    back: $('#archive-back'),
    overview: $('#view-overview'),
    missingBook: $('#archive-missing-book'),
    shelf: $('#view-shelf'),
    category: $('#view-category'),
    halls: $('#archive-halls'),
    results: $('#archive-results'),
    resultList: $('#result-list'),
    resultEmpty: $('#result-empty'),
    resultsCount: $('#results-count'),
    search: $('#archive-search-input'),
    random: $('#archive-random'),
    shelfTitle: $('#shelf-title'),
    shelfCount: $('#shelf-count'),
    shelves: $('#shelves'),
    catTitle: $('#cat-title'),
    resourceList: $('#resource-list'),
    reader: $('#reader'),
    readerDialog: $('#reader-dialog'),
    readerTitle: $('#reader-title'),
    scrim: $('#reader-scrim'),
    stage: $('#reader'),
    rightPaper: $('#right-paper'),
    leftPaper: $('#left-paper'),
    leaf: $('#reader-leaf'),
    leafFront: $('#reader-leaf .leaf-front'),
    leafBack: $('#reader-leaf .leaf-back'),
    cover: $('#book-cover'),
    status: $('#reader-status'),
    resourceDialog: $('#resource-dialog'),
    resourceClose: $('#resource-close'),
    resourceTitle: $('#resource-title'),
    resourceIntro: $('#resource-intro'),
    resourceNotes: $('#resource-notes')
  };

  var VIEW_META = {
    reading: {
      title: '私人书房',
      unit: '本读书笔记',
      docTitle: 'HogRush｜私人书房 · 知识藏馆'
    },
    thought: {
      title: '思考书架',
      unit: '个示例专题',
      docTitle: 'HogRush｜思考书架 · 知识藏馆'
    },
    ai: {
      title: 'AI 与工作流',
      docTitle: 'HogRush｜AI 与工作流 · 知识藏馆'
    },
    tools: {
      title: '工作与资源',
      docTitle: 'HogRush｜工作与资源 · 知识藏馆'
    }
  };

  /* ---------------------------------------------------------
     状态
     --------------------------------------------------------- */
  var view = 'overview';
  var shelfGroup = 'reading';
  var currentBook = null;
  var openedViaPush = false;
  var closeSync = true;
  var pendingMeasure = false;
  var pendingFocusId = null;
  var overviewInvoker = null;
  var preparing = false;

  var PHASE = { IDLE: 'idle', OPENING: 'opening', OPEN: 'open', CLOSING: 'closing' };

  var motion = {
    phase: PHASE.IDLE,
    generation: 0,
    p: 0,
    target: 0,
    raf: 0,
    last: 0,
    geometry: null,
    entry: null,
    visual: null,
    rotor: null,
    spineFace: null,
    frontFace: null,
    spineClone: null,
    coverShade: null,
    spineShade: null,
    startedAt: 0
  };

  var DURATION = 820;
  var HOVER_AT = 0.08;
  var LIFT_AT = 0.19;
  var COVER_AT = 0.51;

  var timing = { open: null, close: null };
  window.__archiveTiming = timing;

  /* ---------------------------------------------------------
     小工具
     --------------------------------------------------------- */
  function isMobile() { return window.innerWidth <= 760; }

  function parseRoute(pathname) { return archiveRoute(pathname, STORE); }

  function setDocTitle(text) { document.title = text; }

  function focusPendingSpine() {
    // 快速合书时，书架的上一帧可能先于 popstate 到达。等返回地址生效再还焦。
    if (!pendingFocusId || parseRoute(location.pathname).book) return;
    var id = pendingFocusId;
    pendingFocusId = null;
    // 从总览直达书本时，返回的书架已隐藏。沿用原入口，也覆盖浏览器前进后再返回。
    if (view === 'overview' && overviewInvoker) {
      var active = document.activeElement;
      if ((active === document.body || els.readerDialog.contains(active)) && !document.querySelector('dialog[open]')) {
        (overviewInvoker.isConnected ? overviewInvoker : els.search).focus();
      }
      return;
    }
    var sp = document.querySelector('a[data-book-link="' + id + '"]');
    if (sp) sp.focus({ preventScroll: true });
  }

  function fontsReady() {
    if (!document.fonts || !document.fonts.ready) return Promise.resolve();
    // 字体通常已就绪；若外部字体迟迟未回，最多等 450ms 先用当前字形测量，
    // 之后再靠 fonts 的 loadingdone 重新测量，避免点击被网络无限期挂起。
    return Promise.race([
      document.fonts.ready,
      new Promise(function (resolve) { setTimeout(resolve, 450); })
    ]);
  }

  /* ---------------------------------------------------------
     视图
     --------------------------------------------------------- */
  function setView(next, missingBook) {
    els.missingBook.hidden = !missingBook;
    if (next !== 'reading') document.querySelector('#rest[open]')?.close();
    var prev = view;
    // 资源详情使用原生弹窗，没有独立历史项。切换视图前先解除背景的 inert。
    var leavingResource = els.resourceDialog.open;
    if (leavingResource) els.resourceDialog.close();
    var keepScroll = (prev === 'reading' || prev === 'thought') &&
      (next === 'reading' || next === 'thought');
    var scrollY = window.scrollY;

    view = next;
    document.documentElement.dataset.archiveView = next;
    document.documentElement.removeAttribute('data-archive-boot');
    var isOverview = next === 'overview';
    var isShelf = next === 'reading' || next === 'thought';
    var isCategory = next === 'ai' || next === 'tools';

    document.documentElement.classList.toggle('is-archive-shelf', isShelf);
    if (els.header) {
      els.header.classList.toggle('article-topbar', !isOverview);
      if (isOverview) els.header.setAttribute('data-nav', 'dual');
      else {
        els.header.removeAttribute('data-nav');
        els.header.removeAttribute('data-compact');
      }
    }
    if (els.back) els.back.hidden = isOverview;

    els.overview.hidden = !isOverview;
    els.shelf.hidden = !isShelf;
    els.category.hidden = !isCategory;

    if (isShelf) {
      shelfGroup = next;
      renderShelf();
      setDocTitle(VIEW_META[next].docTitle);
      requestAnimationFrame(focusPendingSpine);
    } else if (isCategory) {
      renderCategory(next);
      setDocTitle(VIEW_META[next].docTitle);
    } else {
      setDocTitle(missingBook ? '没有找到这本书 · 知识藏馆｜HogRush' : 'HogRush｜知识藏馆');
    }

    if (leavingResource) {
      var hall = isOverview && !els.halls.hidden && $('[data-hall="' + prev + '"]');
      var target = hall || (isOverview ? els.search : els.back);
      var previousFocus = document.activeElement;
      // 触屏 WebKit 要到下一帧才解除对背景元素的焦点限制。
      requestAnimationFrame(function () {
        if (view !== next || document.querySelector('dialog[open]')) return;
        if (document.activeElement === previousFocus || document.activeElement === document.body) {
          target.focus({ preventScroll: true });
        }
      });
    }

    if (keepScroll) {
      // 两个书架视图之间切换：保留阅读位置，渲染完成后再恢复并夹到新文档高度。
      requestAnimationFrame(function () {
        var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({ top: Math.min(scrollY, max), behavior: 'instant' });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function bookNumber(book) {
    var shelf = STORE.listBooks(book.group);
    return num(shelf.indexOf(book) + 1);
  }

  function renderShelf() {
    var meta = VIEW_META[shelfGroup];
    els.shelfTitle.textContent = meta.title;
    $$('.shelf-switch a').forEach(function (a) {
      if (a.dataset.shelf === shelfGroup) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    renderShelfBooks();
  }

  var graceButton;
  var recall;
  var bookmarkKey = 'hogrush.archive.bookmark.v1';

  function readBookmark() {
    try {
      return resolveBookmark(JSON.parse(localStorage.getItem(bookmarkKey)), STORE);
    } catch { /* Local storage can be disabled. */ }
    return null;
  }

  function resumeBook(mark) {
    if (motion.phase !== PHASE.IDLE || preparing || !mark) return;
    recall = mark;
    openBookById(mark.id, { animate: true, push: true });
  }

  function renderShelfBooks() {
    // ResizeObserver will retry after a hidden shelf becomes measurable.
    if (!els.shelves.clientWidth) { lastShelfWidth = 0; return; }
    var focused = document.activeElement;
    var focusedBook = els.shelves.contains(focused) ? focused.dataset.bookLink : null;
    var focusedWick = focused === graceButton || (focused && focused.id === 'wick');
    var shown = STORE.listBooks(shelfGroup);
    var unit = VIEW_META[shelfGroup].unit;

    els.shelfCount.textContent = shown.length + ' ' + unit;
    els.shelves.replaceChildren();
    lastShelfWidth = els.shelves.clientWidth;
    lastShelfMobile = isMobile();

    if (!shown.length) {
      var empty = document.createElement('p');
      empty.className = 'shelf-empty';
      empty.textContent = '暂时没有馆藏。';
      els.shelves.append(empty);
      return;
    }

    var avail = Math.max(240, lastShelfWidth || 900);
    var avg = lastShelfMobile ? 46 : 64;
    var maxPer = lastShelfMobile ? 6 : 12;
    var capacity = clamp(Math.floor(avail / avg), lastShelfMobile ? 3 : 6, maxPer) || maxPer;
    if (shelfGroup === 'reading' && window.createArchiveGrace) {
      var freeWidth = avail - (lastShelfMobile ? 96 : 180 + avail * 0.22);
      capacity = Math.min(capacity, Math.max(1, Math.floor(freeWidth / avg)));
    }
    var rows = Math.ceil(shown.length / capacity);
    var per = Math.ceil(shown.length / Math.max(1, rows));

    for (var i = 0; i < shown.length; i += per) {
      els.shelves.append(buildShelfRow(shown.slice(i, i + per)));
    }
    if (shelfGroup === 'reading' && window.createArchiveGrace) {
      if (!graceButton) graceButton = window.createArchiveGrace(readBookmark, resumeBook, STORE);
      els.shelves.firstElementChild.append(graceButton);
    }
    if (focusedBook) {
      var replacement = $('a[data-book-link="' + focusedBook + '"]', els.shelves);
      if (replacement) replacement.focus({ preventScroll: true });
    } else if (focusedWick && graceButton) {
      graceButton.focus({ preventScroll: true });
    }
  }

  function bookCategory(book) {
    return book.group === 'thought' ? '个人思考' : '读书笔记';
  }

  function buildShelfRow(books) {
    var row = document.createElement('div');
    row.className = 'shelf-row';

    var booksEl = document.createElement('div');
    booksEl.className = 'shelf-books';

    books.forEach(function (b) {
      var a = document.createElement('a');
      a.className = 'book-spine';
      a.href = '/archive/book/' + b.id;
      a.dataset.bookLink = b.id;
      a.style.setProperty('--cloth', b.cloth);
      a.style.setProperty('--spine-w', b.w + 'px');
      a.style.setProperty('--spine-h', b.h + 'px');
      a.setAttribute('aria-description', b.status + '，' + bookCategory(b));

      var t = document.createElement('span');
      t.className = 'spine-title';
      t.textContent = b.title;

      var au = document.createElement('span');
      au.className = 'spine-author' + (b.author.length > 7 ? ' is-long' : '');
      au.textContent = b.author;

      a.append(t, au);
      booksEl.append(a);
    });

    var board = document.createElement('div');
    board.className = 'shelf-board';
    board.setAttribute('aria-hidden', 'true');

    row.append(booksEl, board);
    return row;
  }

  function renderCategory(group) {
    var meta = VIEW_META[group];
    els.catTitle.textContent = meta.title;
    els.resourceList.replaceChildren();

    STORE.listResources(group).forEach(function (r, index) {
      var li = document.createElement('li');
      li.className = 'resource-row';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'resource-button';
      btn.dataset.resource = r.id;

      var id = document.createElement('span');
      id.className = 'resource-id';
      id.textContent = num(index + 1);

      var body = document.createElement('span');
      var name = document.createElement('span');
      name.className = 'resource-name';
      name.textContent = r.title;
      var intro = document.createElement('span');
      intro.className = 'resource-intro';
      intro.textContent = r.intro;
      body.append(name, intro);

      btn.append(id, body);
      li.append(btn);
      els.resourceList.append(li);
    });
  }

  /* ---------------------------------------------------------
     搜索
     --------------------------------------------------------- */
  function allSearchable() {
    var items = BOOKS.map(function (b) {
      return {
        kind: 'book', book: b, title: b.title, author: b.author,
        tag: b.tag, status: b.status, intro: b.intro,
        typeLabel: b.group === 'thought' ? '示例专题' : '读书笔记',
        meta: b.author + ' · ' + b.status + ' · ' + bookCategory(b)
      };
    });
    STORE.listResources().forEach(function (r) {
      items.push({
        kind: 'resource', resource: r, title: r.title, author: '',
        tag: r.tag, status: '', intro: r.intro, typeLabel: r.tag, meta: VIEW_META[r.group].title
      });
    });
    return items;
  }

  var SEARCH_INDEX = allSearchable();

  function runSearch() {
    var q = els.search.value.trim().toLowerCase();
    if (!q) {
      els.halls.hidden = false;
      els.results.hidden = true;
      return;
    }
    els.halls.hidden = true;
    els.results.hidden = false;

    var matches = SEARCH_INDEX.filter(function (it) {
      return [it.title, it.author, it.tag, it.intro, it.status].join(' ').toLowerCase().indexOf(q) !== -1;
    });

    els.resultsCount.textContent = matches.length + ' 件结果';
    els.resultList.replaceChildren();

    matches.forEach(function (it, index) {
      var li = document.createElement('li');
      li.className = 'result-row';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'result-button';
      if (it.kind === 'book') btn.dataset.resultBook = it.book.id;
      else btn.dataset.resultResource = it.resource.id;
      btn.setAttribute('aria-label', '打开' + (it.kind === 'book' ? '笔记' : '藏品') + '：' + it.title);

      var id = document.createElement('span');
      id.className = 'result-id';
      id.textContent = num(index + 1);

      var body = document.createElement('span');
      var name = document.createElement('span');
      name.className = 'result-name';
      name.textContent = it.title;
      var meta = document.createElement('span');
      meta.className = 'result-meta';
      meta.textContent = it.meta;
      body.append(name, meta);

      var type = document.createElement('span');
      type.className = 'result-type';
      type.textContent = it.typeLabel;

      btn.append(id, body, type);
      li.append(btn);
      els.resultList.append(li);
    });

    els.resultEmpty.hidden = matches.length !== 0;
  }

  /* ---------------------------------------------------------
     分页：测量式（段落级）
     --------------------------------------------------------- */
  var pages = [];
  var chapterStarts = [];
  var nav = { cursor: 0, anchor: 0 };
  var queuedNav = null;
  var turnState = null;

  function blockEl(block) {
    if (block.type === 'h3') {
      var h = document.createElement('h3');
      h.textContent = block.text;
      return h;
    }
    if (block.type === 'quote') {
      var q = document.createElement('blockquote');
      q.textContent = block.text;
      return q;
    }
    if (block.type === 'list') {
      var ul = document.createElement('ul');
      (block.items || []).forEach(function (t) {
        var li = document.createElement('li');
        li.textContent = t;
        ul.append(li);
      });
      return ul;
    }
    var p = document.createElement('p');
    p.textContent = block.text || '';
    return p;
  }

  function blockLength(b) {
    if (b.type === 'list') return (b.items || []).join('').length;
    return (b.text || '').length;
  }

  function pageHeight() {
    var v = els.reader.style.getPropertyValue('--page-h');
    return parseFloat(v) || 600;
  }

  function pageWidth() {
    var v = els.reader.style.getPropertyValue('--page-w');
    return parseFloat(v) || 440;
  }

  function sizeReader() {
    var vw = document.documentElement.clientWidth;
    var vh = window.innerHeight;
    var mobile = vw <= 760;
    var w, h;

    if (mobile) {
      w = Math.min(vw - 28, 520);
      h = Math.min(620, Math.round(vh * 0.70));
    } else {
      var ratio = 440 / 560;
      var margin = vw <= 1100 ? 80 : 140;
      h = Math.min(760, vh * 0.82, vh - 110, (vw - margin) / (2 * ratio));
      w = ratio * h;
    }

    els.reader.style.setProperty('--page-w', Math.round(w) + 'px');
    els.reader.style.setProperty('--page-h', Math.round(h) + 'px');
    els.reader.classList.toggle('is-mobile', mobile);
  }

  function probeChrome(book, chapter, part) {
    var pad = document.createElement('div');
    pad.className = 'page-pad';

    var label = document.createElement('div');
    label.className = 'page-label';
    label.textContent = pageLabel(book, chapter);
    pad.append(label);

    if (isMobile()) {
      var bar = document.createElement('div');
      bar.className = 'mobile-bar';
      bar.style.display = 'flex';
      bar.style.visibility = 'hidden';
      var sel = document.createElement('select');
      sel.style.visibility = 'hidden';
      var toc = document.createElement('button');
      toc.type = 'button';
      toc.className = 'mobile-toc-btn';
      toc.textContent = '目录';
      bar.append(sel, toc);
      pad.append(bar);
    }

    if (part === 0) {
      var title = document.createElement('h2');
      title.className = 'reading-title';
      title.textContent = book.chapters[chapter].title;
      pad.append(title);
    } else {
      var space = document.createElement('div');
      space.className = 'continuation-space';
      pad.append(space);
    }

    var flow = document.createElement('div');
    flow.className = 'reading-flow';
    pad.append(flow);

    var foot = document.createElement('div');
    foot.className = 'paper-footer';
    var pn = document.createElement('span');
    pn.className = 'page-no';
    pn.textContent = '00';
    foot.append(pn);
    pad.append(foot);

    return { pad: pad, flow: flow };
  }

  function paginate(book) {
    var probe = document.createElement('div');
    probe.className = 'pagination-probe';
    probe.style.setProperty('--page-w', pageWidth() + 'px');
    probe.style.setProperty('--page-h', pageHeight() + 'px');
    document.body.append(probe);

    var out = [];
    var starts = [];

    try {
      book.chapters.forEach(function (chapter, ci) {
        starts.push(out.length);
        var queue = chapter.blocks.slice();
        var part = 0;
        var offset = 0;

        while (true) {
          var chrome = probeChrome(book, ci, part);
          probe.replaceChildren(chrome.pad);
          var flow = chrome.flow;
          var used = [];
          var scroll = false;

          while (queue.length) {
            var block = queue[0];
            var el = blockEl(block);
            flow.append(el);

            if (flow.scrollHeight <= flow.clientHeight + 1) {
              queue.shift();
              used.push(block);
              continue;
            }

            el.remove();

            if (used.length === 0) {
              // 单块就超过一页：保留完整内容，本页允许页内滚动。
              queue.shift();
              flow.append(el);
              used.push(block);
              scroll = true;
              break;
            }
            break;
          }

          // 标题不落单：页尾的 h3 推到下一页。
          while (queue.length && used.length > 1 && used[used.length - 1].type === 'h3') {
            queue.unshift(used.pop());
          }

          var length = used.reduce(function (n, b) { return n + blockLength(b); }, 0);
          out.push({
            chapter: ci,
            part: part,
            total: 0,
            blocks: used,
            scroll: scroll,
            offset: offset,
            length: length,
            index: out.length
          });
          offset += length;
          part += 1;

          if (!queue.length) break;
          if (part > 400) break;
        }

        var first = starts[ci];
        var total = out.length - first;
        for (var i = first; i < out.length; i += 1) out[i].total = total;
      });
    } finally {
      probe.remove();
    }

    pages = out;
    chapterStarts = starts;
  }

  function reflow(keepPosition) {
    if (!currentBook) return;
    if (turnState) finishTurn();
    var oldPages = keepPosition ? pages : [];
    sizeReader();
    paginate(currentBook);
    nav = reflowPosition(nav, oldPages, pages, chapterStarts);
    renderSpread(nav);
    if (motion.visual && motion.geometry) {
      measureMotion();
      paintMotion(motion.phase === PHASE.OPEN ? 1 : motion.p);
    } else if (motion.phase === PHASE.OPEN) {
      // 跨过单页/双页断点时，重新同步左页的可见性。
      paintStaticOpen();
    }
  }

  /* ---------------------------------------------------------
     渲染纸页
     --------------------------------------------------------- */
  function pageLabel(book, chapter) {
    return 'CHAPTER ' + num(chapter + 1) + ' / ' + bookCategory(book);
  }

  function buildFooter(page, side) {
    var foot = document.createElement('div');
    foot.className = 'paper-footer';

    var pn = document.createElement('span');
    pn.className = 'page-no';
    pn.textContent = num(pageNumber(page));
    foot.append(pn);

    var links = document.createElement('div');
    links.className = 'paper-links';

    function control(text, aria, action, cls) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.setAttribute('aria-label', aria);
      b.dataset.paperControl = action;
      if (cls) b.className = cls;
      b.addEventListener('click', function () { requestNavigation(action); });
      links.append(b);
      return b;
    }

    if (side === 'left' || side === 'toc') {
      if (nav.cursor > 0) control('← 上一页', '上一页', 'prev');
      if (side !== 'toc') control('目录', '返回目录', 'directory');
    } else if (side === 'right') {
      if (isMobile()) {
        if (nav.directory) {
          control('开始阅读 →', '开始阅读', 'start');
        } else {
          if (nav.cursor > 0) control('←', '上一页', 'prev');
          if (nav.cursor < pages.length - 1) control('下一页 →', '下一页', 'next');
        }
      } else if (nav.cursor < pages.length - 1) {
        var p = pages[nav.cursor];
        var multi = p && p.total > 1 && p.part < p.total - 1;
        var btn = control(multi ? '多页 →' : '翻页 →', multi ? '多页 → 翻到本章下一页' : '翻页 → 下一页', 'next');
        if (multi) {
          var count = document.createElement('span');
          count.className = 'page-count';
          count.textContent = (p.part + 1) + '/' + p.total;
          btn.append(count);
        }
      }
    }

    foot.append(links);
    return foot;
  }

  function mobileBar(chapter) {
    var bar = document.createElement('div');
    bar.className = 'mobile-bar';

    var sel = document.createElement('select');
    sel.setAttribute('aria-label', '选择章节');
    sel.dataset.paperControl = 'select';
    currentBook.chapters.forEach(function (c, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = num(i + 1) + '　' + c.title;
      sel.append(o);
    });
    sel.value = String(chapter);
    sel.addEventListener('change', function () { requestChapter(Number(sel.value)); });

    var toc = document.createElement('button');
    toc.type = 'button';
    toc.className = 'mobile-toc-btn';
    toc.textContent = '目录';
    toc.dataset.paperControl = 'toc';
    toc.addEventListener('click', function () { showToc(); });

    bar.append(sel, toc);
    return bar;
  }

  function renderToc(pad) {
    pad.replaceChildren();

    var label = document.createElement('div');
    label.className = 'page-label';
    label.textContent = 'PRIVATE COLLECTION / ' + bookNumber(currentBook);
    pad.append(label);

    if (isMobile()) pad.append(mobileBar(pages[nav.cursor] ? pages[nav.cursor].chapter : 0));

    var title = document.createElement('h2');
    title.className = 'toc-title';
    title.textContent = currentBook.title;
    pad.append(title);

    var author = document.createElement('p');
    author.className = 'toc-author';
    author.textContent = currentBook.author + ' · ' + currentBook.status + ' · ' + bookCategory(currentBook);
    pad.append(author);

    var intro = document.createElement('p');
    intro.className = 'toc-intro';
    intro.textContent = currentBook.intro;
    pad.append(intro);

    var heading = document.createElement('p');
    heading.className = 'toc-heading';
    heading.textContent = '目录 / CONTENTS';
    pad.append(heading);

    var list = document.createElement('div');
    list.className = 'toc-list';
    var active = pages[nav.cursor] ? pages[nav.cursor].chapter : 0;

    currentBook.chapters.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'toc-item';
      b.dataset.paperControl = 'chapter-' + i;
      if (i === active) b.setAttribute('aria-current', 'true');
      b.setAttribute('aria-description', '跳到本章');

      var name = document.createElement('span');
      name.className = 'toc-name';
      name.textContent = num(i + 1) + '　' + c.title;

      var meta = document.createElement('span');
      meta.className = 'toc-meta';
      var total = pages[chapterStarts[i]] ? pages[chapterStarts[i]].total : 1;
      if (total > 1) {
        var pc = document.createElement('span');
        pc.className = 'toc-pages';
        pc.textContent = total + ' 页';
        meta.append(pc);
      }
      var arrow = document.createElement('span');
      arrow.className = 'toc-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      meta.append(arrow);

      b.append(name, meta);
      b.addEventListener('click', function () { requestChapter(i); });
      list.append(b);
    });

    pad.append(list);
    pad.append(buildFooter(null, 'toc'));
  }

  function renderBody(pad, page, side) {
    pad.replaceChildren();

    var label = document.createElement('div');
    label.className = 'page-label';
    label.textContent = pageLabel(currentBook, page.chapter);
    pad.append(label);

    if (isMobile()) pad.append(mobileBar(page.chapter));

    if (page.part === 0) {
      var h = document.createElement('h2');
      h.className = 'reading-title';
      h.textContent = currentBook.chapters[page.chapter].title;
      pad.append(h);
    } else {
      var space = document.createElement('div');
      space.className = 'continuation-space';
      space.setAttribute('aria-hidden', 'true');
      pad.append(space);
    }

    var flow = document.createElement('div');
    flow.className = 'reading-flow' + (page.scroll ? ' is-oversize' : '');
    page.blocks.forEach(function (b) { flow.append(blockEl(b)); });

    if (page.scroll) {
      flow.tabIndex = 0;
      flow.dataset.paperControl = 'scroll-' + side;
      flow.setAttribute('aria-label', '本页内容较长，可在页内滚动阅读');
    }

    pad.append(flow);
    pad.append(buildFooter(page, side));
  }

  function paperFocus() {
    var active = document.activeElement;
    if (!els.leftPaper.contains(active) && !els.rightPaper.contains(active)) return null;
    return active.dataset.paperControl || 'page';
  }

  function restorePaperFocus(key) {
    if (!key) return;
    // 快照也有相同的控件，只能在两张实时纸页中寻找。
    var selector = '[data-paper-control="' + key + '"]';
    var target = $(selector, els.rightPaper) || $(selector, els.leftPaper);
    if (!target) {
      target = $('.reading-title', els.rightPaper) || $('.page-label', els.rightPaper);
      if (!target) return els.readerDialog.focus({ preventScroll: true });
      target.tabIndex = -1;
    }
    target.focus({ preventScroll: true });
  }

  function renderSpread(state) {
    var focus = paperFocus();
    nav = { cursor: state.cursor, anchor: state.anchor, directory: !!state.directory };
    var page = pages[nav.cursor];
    if (currentBook && page && !nav.directory) {
      try {
        localStorage.setItem(bookmarkKey, JSON.stringify({
          id: currentBook.id, chapter: page.chapter, offset: page.offset
        }));
      } catch { /* Reading still works without storage. */ }
    }

    if (isMobile()) {
      if (nav.directory) renderToc(els.rightPaper);
      else if (page) renderBody(els.rightPaper, page, 'right');
      els.leftPaper.replaceChildren();
    } else {
      if (nav.directory || nav.cursor === nav.anchor) renderToc(els.leftPaper);
      else if (pages[nav.cursor - 1]) renderBody(els.leftPaper, pages[nav.cursor - 1], 'left');
      if (page) renderBody(els.rightPaper, page, 'right');
    }

    var chapter = page ? page.chapter : 0;
    var directory = isMobile() && nav.directory;
    els.status.textContent = currentBook.title + (directory ? '，目录' : '') +
      '，第 ' + pageNumber(directory ? null : page) + ' 页，共 ' + (pages.length + 1) + ' 页。';
    els.readerTitle.textContent = '《' + currentBook.title + '》' + bookCategory(currentBook);

    var sel = els.rightPaper.querySelector('.mobile-bar select');
    if (sel) sel.value = String(chapter);
    restorePaperFocus(focus);
  }

  function showToc() {
    if (!currentBook || motion.phase !== PHASE.OPEN) return;
    if (isMobile()) {
      renderSpread({ cursor: nav.cursor, anchor: nav.anchor, directory: true });
      return;
    }
    nav.cursor = 0;
    nav.anchor = 0;
    renderSpread({ cursor: 0, anchor: 0 });
  }

  /* ---------------------------------------------------------
     翻页
     --------------------------------------------------------- */
  function snapshotPage(pad) {
    var copy = pad.cloneNode(true);
    copy.removeAttribute('id');
    copy.classList.add('is-snapshot');
    copy.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id'); });
    copy.querySelectorAll('button,select,a,input').forEach(function (el) { el.tabIndex = -1; });
    copy.inert = true;
    var flow = pad.querySelector('.reading-flow');
    return { copy: copy, scroll: flow ? flow.scrollTop : 0 };
  }

  function mountSnapshot(face, snap) {
    face.replaceChildren(snap.copy);
    var flow = snap.copy.querySelector('.reading-flow');
    if (flow) flow.scrollTop = snap.scroll;
  }

  /* 快照只属于翻页动画：动画结束后把两面清回实时纸页，避免任何克隆层压住目录 */
  function restoreLeafFaces() {
    if (!els.leafFront || !els.leafBack) return;
    if (els.leafFront.children.length !== 1 || els.leafFront.firstElementChild !== els.cover) {
      els.leafFront.replaceChildren(els.cover);
    }
    if (els.leafBack.children.length !== 1 || els.leafBack.firstElementChild !== els.leftPaper) {
      els.leafBack.replaceChildren(els.leftPaper);
    }
  }

  function requestNavigation(action) {
    if (!currentBook || motion.phase !== PHASE.OPEN) return;

    if (action === 'directory') {
      if (turnState) { queuedNav = action; return; }
      if (nav.cursor === 0 && nav.anchor === 0) return;
      nav.cursor = 0;
      nav.anchor = 0;
      renderSpread(nav);
      return;
    }

    if (action === 'start') {
      renderSpread({ cursor: 0, anchor: 0 });
      return;
    }

    if (turnState) { queuedNav = action; return; }
    if (isMobile() && nav.directory) {
      renderSpread({ cursor: nav.cursor, anchor: nav.anchor });
      return;
    }

    var target = { cursor: nav.cursor, anchor: nav.anchor };
    if (action === 'next') {
      if (target.cursor >= pages.length - 1) return;
      target.cursor += 1;
    } else if (action === 'prev') {
      if (target.cursor <= 0) return;
      target.cursor -= 1;
      if (target.anchor > target.cursor) target.anchor = target.cursor;
    } else {
      return;
    }

    if (target.cursor === nav.cursor && target.anchor === nav.anchor) return;

    if (REDUCE.matches) {
      renderSpread(target);
      return;
    }
    animateTurn(target);
  }

  function requestChapter(i) {
    if (!currentBook || motion.phase !== PHASE.OPEN) return;
    i = clamp(i, 0, currentBook.chapters.length - 1);
    if (turnState) { queuedNav = { chapter: i }; return; }

    if (isMobile()) {
      renderSpread({ cursor: chapterStarts[i], anchor: chapterStarts[i] });
      return;
    }

    var target = { cursor: chapterStarts[i], anchor: chapterStarts[i] };
    if (target.cursor === nav.cursor && target.anchor === nav.anchor) {
      nav.directory = false;
      return;
    }
    if (REDUCE.matches) { renderSpread(target); return; }
    animateTurn(target);
  }

  function animateTurn(target) {
    var forward = target.cursor > nav.cursor || (target.cursor === nav.cursor && target.anchor < nav.anchor);
    var distance = Math.abs(target.cursor - nav.cursor);
    var mobile = isMobile();
    var duration = distance > 1 ? (mobile ? 420 : 600) : (mobile ? 360 : 520);

    var oldRight = snapshotPage(els.rightPaper);
    var oldLeft = snapshotPage(els.leftPaper);
    var oldCursor = nav.cursor;

    // 翻页动画会临时覆盖纸页。焦点暂留在对话框，结束后再还给真实控件。
    var focus = paperFocus();
    if (focus) els.readerDialog.focus({ preventScroll: true });
    renderSpread(target);

    var newRight = snapshotPage(els.rightPaper);
    var newLeft = snapshotPage(els.leftPaper);

    // 被翻动的那一侧保持旧内容，纸张盖在上面。
    if (forward && !mobile && oldCursor - 1 >= 0) {
      renderBody(els.leftPaper, pages[oldCursor - 1], 'left');
    } else if (!forward && !mobile) {
      renderBody(els.rightPaper, pages[oldCursor], 'right');
    }

    var sheet = document.createElement('div');
    sheet.className = 'turn-sheet';
    sheet.setAttribute('aria-hidden', 'true');

    var front = document.createElement('div');
    front.className = 'turn-face turn-front';
    var back = document.createElement('div');
    back.className = 'turn-face turn-back';

    if (mobile) {
      mountSnapshot(front, forward ? oldRight : newRight);
      mountSnapshot(back, forward ? newRight : oldRight);
    } else if (forward) {
      mountSnapshot(front, oldRight);
      mountSnapshot(back, newLeft);
    } else {
      mountSnapshot(front, newRight);
      mountSnapshot(back, oldLeft);
    }

    sheet.append(front, back);

    var depth = 0;
    if (distance > 1) {
      sheet.classList.add('paper-packet');
      var s = clamp(pageHeight() / 530, 0.85, 1.45);
      depth = Math.min(17, (2 + 2.15 * Math.sqrt(distance)) * s);
      if (mobile) depth *= 0.78;
      sheet.style.setProperty('--packet-depth', depth + 'px');
      sheet.style.setProperty('--packet-edge-opacity', '0');
      var fore = document.createElement('div');
      fore.className = 'packet-edge packet-fore-edge';
      var top = document.createElement('div');
      top.className = 'packet-edge packet-top';
      var bottom = document.createElement('div');
      bottom.className = 'packet-edge packet-bottom';
      sheet.append(fore, top, bottom);
    }

    var cast = document.createElement('div');
    cast.className = 'turn-cast-shadow';
    cast.setAttribute('aria-hidden', 'true');

    els.reader.append(cast, sheet);
    turnState = { sheet: sheet, cast: cast, forward: forward, mobile: mobile, duration: duration, depth: depth, focus: focus, raf: 0 };

    var start = performance.now();

    function paint(t) {
      var angle = forward ? -180 * t : -180 * (1 - t);
      sheet.style.transform = 'rotateY(' + angle + 'deg)';
      var shadow = Math.sin(Math.PI * t);
      cast.style.opacity = String(shadow * 0.85);
      if (depth) {
        var settle = Math.min(1, Math.sin(Math.PI * t) * 2.8);
        sheet.style.setProperty('--packet-depth', (depth * settle) + 'px');
        sheet.style.setProperty('--packet-edge-opacity', String(Math.min(1, settle * 1.4)));
      }
      if (mobile) sheet.style.visibility = (forward ? t > 0.92 : t < 0.08) ? 'hidden' : 'visible';
    }

    paint(0);

    function frame(now) {
      var p = Math.min(1, (now - start) / duration);
      paint(smooth(p));
      if (p === 1) finishTurn(true);
      else turnState.raf = requestAnimationFrame(frame);
    }
    turnState.raf = requestAnimationFrame(frame);
  }

  function finishTurn(allowQueue) {
    if (!turnState) return;
    cancelAnimationFrame(turnState.raf);
    turnState.sheet.remove();
    turnState.cast.remove();
    var focus = turnState.focus;
    turnState = null;
    if (currentBook) renderSpread(nav);
    restoreLeafFaces();
    if (currentBook && document.activeElement === els.readerDialog) restorePaperFocus(focus);
    if (allowQueue && queuedNav !== null) {
      var q = queuedNav;
      queuedNav = null;
      if (typeof q === 'object') requestChapter(q.chapter);
      else requestNavigation(q);
    } else {
      queuedNav = null;
    }
  }

  /* ---------------------------------------------------------
     820ms 开合时间轴
     --------------------------------------------------------- */
  function actualPose(el) {
    var rect = el.getBoundingClientRect();
    var m = getComputedStyle(el).transform;
    var angle = 0;
    if (m && m !== 'none') {
      var mat = new DOMMatrixReadOnly(m);
      angle = Math.atan2(mat.b, mat.a) * 180 / Math.PI;
    }
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, w: el.offsetWidth, h: el.offsetHeight, angle: angle };
  }

  function buildCover(book) {
    els.cover.style.setProperty('--cover-cloth', book.cloth);
    els.cover.replaceChildren();

    var kicker = document.createElement('div');
    kicker.className = 'cover-kicker';
    kicker.textContent = 'HOGRUSH ARCHIVE / ' + bookNumber(book);

    var middle = document.createElement('div');
    middle.className = 'cover-middle';

    var title = document.createElement('h2');
    title.className = 'cover-title';
    title.textContent = book.title;

    var author = document.createElement('p');
    author.className = 'cover-author';
    author.textContent = book.author;

    var rule = document.createElement('div');
    rule.className = 'cover-rule';

    middle.append(title, author, rule);

    var foot = document.createElement('div');
    foot.className = 'cover-foot';
    var a = document.createElement('span');
    a.textContent = book.status;
    var b = document.createElement('span');
    b.textContent = bookCategory(book);
    foot.append(a, b);

    els.cover.append(kicker, middle, foot);
  }

  function createTravel() {
    var root = document.createElement('div');
    root.className = 'travel-book';
    root.setAttribute('aria-hidden', 'true');
    root.style.display = 'none';
    // 书脊面的不透明底色需要同一块书布颜色（--cover-cloth 设在 #book-cover 上）。
    root.style.setProperty('--cover-cloth', els.cover.style.getPropertyValue('--cover-cloth') || '#4a5d52');

    var rotor = document.createElement('div');
    rotor.className = 'travel-rotor';

    var front = document.createElement('div');
    front.className = 'travel-face travel-front';

    var cover = els.cover.cloneNode(true);
    cover.removeAttribute('id');
    cover.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
    front.append(cover);

    var spineFace = document.createElement('div');
    spineFace.className = 'travel-face travel-spine-face';

    var spine = sourceSpine.cloneNode(true);
    spine.classList.remove('is-departed', 'is-held');
    spine.removeAttribute('data-book-link');
    spine.removeAttribute('href');
    spine.removeAttribute('aria-label');
    spine.setAttribute('aria-hidden', 'true');
    spine.tabIndex = -1;
    spineFace.append(spine);

    rotor.append(front, spineFace);
    root.append(rotor);

    var coverShade = document.createElement('div');
    coverShade.className = 'travel-shade';
    front.append(coverShade);

    var spineShade = document.createElement('div');
    spineShade.className = 'travel-shade';
    spineFace.append(spineShade);

    els.reader.parentNode.append(root);

    motion.visual = root;
    motion.rotor = rotor;
    motion.frontFace = front;
    motion.spineFace = spineFace;
    motion.spineClone = spine;
    motion.coverShade = coverShade;
    motion.spineShade = spineShade;
  }

  var sourceSpine = null;

  function measureMotion(rest, initial) {
    if (!sourceSpine || !motion.visual) return;

    var home = rest || center(sourceSpine.getBoundingClientRect());
    var savedShift = els.reader.style.getPropertyValue('--reader-shift');
    els.reader.style.setProperty('--reader-shift', '0px');
    var spread = els.reader.getBoundingClientRect();
    var right = els.rightPaper.getBoundingClientRect();
    els.reader.style.setProperty('--reader-shift', savedShift || '0px');

    var mobile = isMobile();
    var W = right.width;
    var H = right.height;
    var scale = clamp(home.h / H, 0.05, 1);
    var D = home.w / scale;
    var shift = mobile ? 0 : (spread.left + spread.width / 2) - (right.left + right.width / 2);
    var target = { x: right.left + right.width / 2 + shift, y: right.top + right.height / 2, w: W, h: H };

    motion.geometry = { home: home, target: target, W: W, H: H, D: D, scale: scale, shift: shift, mobile: mobile };

    if (initial) {
      motion.entry = {
        dx: initial.x - home.x,
        dy: initial.y - home.y,
        angle: initial.angle || 0
      };
    } else {
      motion.entry = { dx: 0, dy: 0, angle: 0 };
    }

    motion.visual.style.width = W + 'px';
    motion.visual.style.height = H + 'px';

    motion.frontFace.style.transform = 'translateZ(' + (D / 2) + 'px)';
    motion.spineFace.style.width = D + 'px';
    motion.spineFace.style.height = H + 'px';
    motion.spineFace.style.marginLeft = (-D / 2) + 'px';
    motion.spineFace.style.transform = 'rotateY(-90deg) translateZ(' + (W / 2) + 'px)';

    motion.spineClone.style.width = home.w + 'px';
    motion.spineClone.style.height = home.h + 'px';
    motion.spineClone.style.marginLeft = (-home.w / 2) + 'px';
    motion.spineClone.style.marginTop = (-home.h / 2) + 'px';
    motion.spineClone.style.transform = 'scale(' + (1 / scale) + ')';
  }

  function travelPose(p) {
    var g = motion.geometry;
    var h = g.home;
    var c = g.target;
    var ent = motion.entry || { dx: 0, dy: 0, angle: 0 };

    var hover = { x: h.x + ent.dx, y: h.y + ent.dy, angle: ent.angle, scale: g.scale, yaw: 90 };
    var seated = { x: h.x, y: h.y, angle: 0, scale: g.scale, yaw: 90 };
    var lift = Math.min(36, Math.max(23, h.h * 0.16));
    var pulled = {
      x: h.x + Math.min(10, h.w * 0.12),
      y: h.y - lift,
      angle: -3.8,
      scale: g.scale * 1.075,
      yaw: 82
    };

    if (p <= HOVER_AT) {
      var t0 = ease(0, HOVER_AT, p);
      return {
        x: mix(seated.x, hover.x, t0),
        y: mix(seated.y, hover.y, t0),
        angle: mix(0, hover.angle, t0),
        scale: mix(seated.scale, hover.scale, t0),
        yaw: 90
      };
    }

    if (p <= LIFT_AT) {
      var t1 = ease(HOVER_AT, LIFT_AT, p);
      return {
        x: mix(hover.x, pulled.x, t1),
        y: mix(hover.y, pulled.y, t1),
        angle: mix(hover.angle, pulled.angle, t1),
        scale: mix(hover.scale, pulled.scale, t1),
        yaw: mix(90, pulled.yaw, t1)
      };
    }

    var t = ease(LIFT_AT, COVER_AT, p);
    var arc = Math.sin(Math.PI * t) * Math.min(28, Math.abs(c.y - pulled.y) * 0.13 + 13);
    return {
      x: mix(pulled.x, c.x, t),
      y: mix(pulled.y, c.y, t) - arc,
      angle: mix(pulled.angle, 0, t) + Math.sin(Math.PI * t) * 2.2,
      scale: mix(pulled.scale, 1, t),
      yaw: mix(pulled.yaw, 0, t)
    };
  }

  function paintMotion(p) {
    var g = motion.geometry;
    if (!g) return;

    motion.p = clamp(p);
    p = motion.p;

    // 0.51 是唯一交接点：此前 leaf / 封面自身的 rotateY 恒为 0，
    // 飞行阶段只允许整本飞行体做位置、缩放、rotateZ 与 yaw 的刚体运动。
    var t = p >= COVER_AT ? ease(COVER_AT, 1, p) : 0;
    var dim = ease(HOVER_AT + 0.015, COVER_AT - 0.025, p);

    els.scrim.style.opacity = String(dim);
    els.reader.inert = p < 0.9999;

    els.reader.style.setProperty('--reader-shift', (g.shift * (1 - t)) + 'px');
    var ready = p >= COVER_AT;
    els.reader.classList.toggle('is-ready', ready);

    // leaf 在交接前不可见，且 rotateY 恒为 0：任何 0 → -180 的中间值只允许出现在 p≥0.51。
    els.leaf.style.visibility = ready ? 'visible' : 'hidden';
    els.leaf.style.transform = 'rotateY(' + (-180 * t) + 'deg)';
    if (g.mobile) {
      els.leaf.style.opacity = String(1 - ease(0.35, 0.86, t));
    } else {
      els.leaf.style.removeProperty('opacity');
    }

    if (!ready) {
      var q = travelPose(p);
      var v = motion.visual;
      v.style.removeProperty('display');
      v.style.transform = 'translate3d(' + (q.x - g.W / 2) + 'px,' + (q.y - g.H / 2) + 'px,0) rotateZ(' + q.angle + 'deg) scale(' + q.scale + ')';
      motion.rotor.style.transform = 'rotateY(' + q.yaw + 'deg)';
      // 封面面自身永远不旋转：厚度由书脊面承担，封面只随 rotor 做刚体转动。
      motion.frontFace.style.transform = 'translateZ(' + (g.D / 2) + 'px) rotateY(0deg)';
      // 书脊面是不透明书布，yaw 再小也是这本书的厚度边；只在投影宽度不足 2px
      // （yaw < 2°）时关掉，避免最后一帧留一条亚像素线。提前到 15° 隐藏会让
      // 封面在最后约 65ms 独自存在，那正是要消掉的“薄片”。
      motion.spineFace.style.visibility = q.yaw < 2 ? 'hidden' : 'visible';
      if (motion.coverShade) motion.coverShade.style.opacity = String(Math.sin(q.yaw * Math.PI / 180) * 0.16);
      if (motion.spineShade) motion.spineShade.style.opacity = String(Math.cos(q.yaw * Math.PI / 180) * 0.14);
    } else if (motion.visual) {
      // 一帧可能跨过 .51；书脊显式 visibility:visible 能盖过父层的 hidden。
      // 跟原型一样让整组停止绘制，回程低于 .51 再恢复。
      motion.visual.style.display = 'none';
    }
  }

  function runMotion(target) {
    var gen = motion.generation;
    motion.target = target;
    motion.phase = target === 1 ? PHASE.OPENING : PHASE.CLOSING;
    motion.last = performance.now();

    if (REDUCE.matches || !motion.geometry) {
      if (motion.geometry) paintMotion(target);
      else if (target === 1) paintStaticOpen();
      if (target === 1) finishOpen();
      else finishReturn();
      return;
    }

    function frame(now) {
      if (gen !== motion.generation) return;
      var dt = Math.min(64, Math.max(0, now - motion.last));
      motion.last = now;
      var step = dt / DURATION;
      var p = target > motion.p ? Math.min(target, motion.p + step) : Math.max(target, motion.p - step);
      paintMotion(p);

      if (Math.abs(p - target) < 0.000001) {
        motion.raf = 0;
        if (target === 1) finishOpen();
        else finishReturn();
      } else {
        motion.raf = requestAnimationFrame(frame);
      }
    }
    motion.raf = requestAnimationFrame(frame);
  }

  function finishOpen() {
    motion.phase = PHASE.OPEN;
    els.reader.inert = false;
    timing.open = Math.round(performance.now() - motion.startedAt);

    // 交接完成后移除飞行层，DOM 里只保留稳定的双页阅读器。
    if (motion.visual) {
      motion.visual.remove();
      motion.visual = null;
      motion.rotor = null;
      motion.frontFace = null;
      motion.spineFace = null;
      motion.spineClone = null;
      motion.coverShade = null;
      motion.spineShade = null;
    }

    if (pendingMeasure) {
      pendingMeasure = false;
      reflow(true);
    }

    restoreLeafFaces();
  }

  function finishReturn() {
    if (motion.visual) {
      motion.visual.remove();
      motion.visual = null;
    }
    motion.rotor = null;
    motion.frontFace = null;
    motion.spineFace = null;
    motion.spineClone = null;
    motion.coverShade = null;
    motion.spineShade = null;
    motion.geometry = null;
    motion.entry = null;
    motion.p = 0;
    motion.phase = PHASE.IDLE;
    motion.raf = 0;

    els.reader.classList.remove('is-ready');
    els.reader.style.setProperty('--reader-shift', '0px');
    els.leaf.style.transform = 'rotateY(0deg)';
    els.leaf.style.removeProperty('opacity');
    els.leaf.style.removeProperty('visibility');
    els.scrim.style.opacity = '0';
    els.reader.inert = false;

    if (sourceSpine) {
      sourceSpine.classList.remove('is-departed', 'is-held');
    }

    document.documentElement.classList.remove('is-reader-active');
    els.status.textContent = '';
    els.readerTitle.textContent = '阅读器';

    if (els.readerDialog.open) {
      suppressClose = true;
      els.readerDialog.close();
    }

    timing.close = Math.round(performance.now() - motion.startedAt);

    var spine = sourceSpine;
    var wasPushed = openedViaPush;
    var sync = closeSync;
    var group = shelfGroup;
    pendingFocusId = currentBook ? currentBook.id : (spine && spine.dataset ? spine.dataset.bookLink : null);

    currentBook = null;
    setDocTitle(VIEW_META[shelfGroup].docTitle);
    sourceSpine = null;
    openedViaPush = false;
    closeSync = true;

    if (spine) spine.classList.remove('is-held');

    if (sync) {
      if (wasPushed) history.back();
      else {
        history.replaceState({ archive: true }, '', '/archive/' + group);
        requestAnimationFrame(focusPendingSpine);
      }
    } else {
      applyRoute(parseRoute(location.pathname));
      if (!currentBook && !preparing) requestAnimationFrame(focusPendingSpine);
    }
  }

  var suppressClose = false;

  /* ---------------------------------------------------------
     开合入口
     --------------------------------------------------------- */
  async function openReader(book, trigger, animate) {
    if (motion.phase !== PHASE.IDLE || preparing) return;
    preparing = true;
    try {
      await fontsReady();

      // 字体就绪前用户可能已从深链接返回总览。
      var latest = parseRoute(location.pathname);
      if (latest.book !== book.id) {
        preparing = false;
        if (recall && recall.id === book.id) recall = null;
        applyRoute(latest);
        return;
      }
      pendingFocusId = null;
      if (trigger && !trigger.isConnected) trigger = $('a[data-book-link="' + book.id + '"]');

      var initial = null;
      if (trigger) initial = actualPose(trigger);

      sourceSpine = trigger || null;
      currentBook = book;

      if (trigger) {
        trigger.classList.add('is-held');
        trigger.classList.add('is-departed');
      }

      var rest = trigger ? center(trigger.getBoundingClientRect()) : null;

      buildCover(book);
      sizeReader();
      paginate(book);
      // 保持首开正文，只有主动打开的目录才在重排时保留。
      nav = { cursor: 0, anchor: 0, directory: false };

      // 浏览器从同一书架前进时会跳过 setView，先收起赐福菜单，避免同时打开两个模态框。
      document.querySelector('#rest[open]')?.close();
      if (!els.readerDialog.open) els.readerDialog.showModal();
      document.documentElement.classList.add('is-reader-active');

      if (recall && recall.id === book.id && pages.length) {
        nav.cursor = pageAtPosition(pages, recall);
        nav.anchor = chapterStarts[pages[nav.cursor].chapter];
      }
      recall = null;
      renderSpread(nav);
      setDocTitle(book.title + ' · 知识藏馆｜HogRush');

      motion.generation += 1;
      motion.startedAt = performance.now();

      if (animate && trigger && !REDUCE.matches) {
        createTravel();
        if (trigger) trigger.classList.add('is-departed');
        measureMotion(rest, initial);
        var hovered = Math.abs(motion.entry.dx) > 0.4 || Math.abs(motion.entry.dy) > 0.4 || Math.abs(motion.entry.angle) > 0.1;
        paintMotion(hovered ? HOVER_AT : 0);
        runMotion(1);
      } else {
        paintStaticOpen();
        motion.phase = PHASE.OPEN;
        els.reader.inert = false;
        els.reader.classList.add('is-ready');
        timing.open = 0;
      }
    } catch (error) {
      console.error('archive reader open failed', error);
      try { if (els.readerDialog.open) els.readerDialog.close(); } catch {}
      try {
        document.documentElement.classList.remove('is-reader-active');
        els.reader.classList.remove('is-ready');
        els.reader.inert = true;
      } catch {}
      if (currentBook === book) currentBook = null;
      setDocTitle(VIEW_META[shelfGroup].docTitle);
      if (trigger) trigger.classList.remove('is-held', 'is-departed');
      sourceSpine = null;
      recall = null;
      motion.phase = PHASE.IDLE;
      preparing = false;
      if (parseRoute(location.pathname).book) {
        try { history.replaceState({ archive: true }, '', '/archive/' + shelfGroup); } catch {}
      }
    } finally {
      preparing = false;
    }
  }

  function paintStaticOpen() {
    motion.p = 1;
    els.scrim.style.opacity = '1';
    els.reader.style.setProperty('--reader-shift', '0px');
    els.reader.classList.add('is-ready');
    els.leaf.style.visibility = 'visible';
    els.leaf.style.transform = 'rotateY(-180deg)';
    if (isMobile()) els.leaf.style.opacity = '0';
    else els.leaf.style.removeProperty('opacity');
  }

  function requestClose(opts) {
    if (!currentBook || preparing) return;
    if (motion.phase === PHASE.CLOSING) return;
    if (motion.phase === PHASE.IDLE) return;

    opts = opts || {};
    closeSync = opts.historySync !== false;
    if (turnState) finishTurn(false);

    motion.generation += 1;
    motion.startedAt = performance.now();

    if (motion.phase === PHASE.OPEN) {
      if (!motion.visual && sourceSpine) createTravel();
      measureMotion();
    }

    runMotion(0);
  }

  function closeInstant() {
    if (!currentBook && !els.readerDialog.open) return;
    cancelAnimationFrame(motion.raf);
    motion.generation += 1;
    if (motion.visual) { motion.visual.remove(); motion.visual = null; }
    document.querySelectorAll('.travel-book').forEach(function (n) { n.remove(); });
    document.querySelectorAll('.turn-sheet, .turn-cast-shadow').forEach(function (n) { n.remove(); });
    motion.geometry = null;
    preparing = false;
    motion.phase = PHASE.IDLE;
    if (turnState) finishTurn(false);
    if (sourceSpine) sourceSpine.classList.remove('is-departed', 'is-held');
    els.reader.classList.remove('is-ready');
    els.scrim.style.opacity = '0';
    els.leaf.style.transform = 'rotateY(0deg)';
    els.leaf.style.removeProperty('visibility');
    els.reader.inert = false;
    document.documentElement.classList.remove('is-reader-active');
    if (els.readerDialog.open) {
      suppressClose = true;
      els.readerDialog.close();
    }
    pendingFocusId = currentBook ? currentBook.id : null;
    currentBook = null;
    setDocTitle(VIEW_META[shelfGroup].docTitle);
    sourceSpine = null;
    openedViaPush = false;
    closeSync = true;
    requestAnimationFrame(focusPendingSpine);
  }

  /* ---------------------------------------------------------
     路由
     --------------------------------------------------------- */
  function applyRoute(route) {
    // popstate 只协调当前地址，不增加或替换历史项。
    if (preparing) return; // openReader 在字体就绪后会重新核对地址。
    var action = readerAction(route, currentBook, motion.phase === PHASE.CLOSING);
    var pushed = history.state?.archive === true && history.state.book === route.book;
    if (action === 'keep' || action === 'reverse') {
      openedViaPush = pushed;
      if (action === 'reverse') {
        // 快速前进时原地反向，沿用已有几何和时序。
        cancelAnimationFrame(motion.raf);
        motion.generation += 1;
        motion.startedAt = performance.now();
        runMotion(1);
      }
      return;
    }
    if (action === 'finishing') {
      closeSync = false;
      return;
    }
    if (action === 'return') {
      requestClose({ historySync: false });
      return;
    }
    if (currentBook) closeInstant();
    if (action === 'open') {
      var book = STORE.getBook(route.book);
      pendingFocusId = null;
      if (view !== book.group) setView(book.group);
      var spine = $('a[data-book-link="' + book.id + '"]');
      openedViaPush = pushed;
      openReader(book, spine, false);
      return;
    }
    var missingChanged = Boolean(route.missingBook) !== !els.missingBook.hidden;
    if (view !== route.view || missingChanged || !document.documentElement.dataset.archiveView) {
      setView(route.view, route.missingBook);
    }
  }

  function navigateTo(path, opts) {
    opts = opts || {};
    var route = parseRoute(path);
    if (route.book && (motion.phase !== PHASE.IDLE || preparing)) return;
    var state = { archive: true };
    if (route.book && !opts.replace) state.book = route.book;
    if (opts.replace) history.replaceState(state, '', pathFor(route));
    else history.pushState(state, '', pathFor(route));
    if (route.book) {
      setView(route.view);
      openedViaPush = !opts.replace;
      var spine = $('a[data-book-link="' + route.book + '"]');
      openReader(STORE.getBook(route.book), spine, false);
      return;
    }
    if (currentBook) {
      if (route.view === shelfGroup && motion.phase === PHASE.OPEN) {
        requestClose({ historySync: false });
        return;
      }
      closeInstant();
    }
    setView(route.view, route.missingBook);
  }

  function openBookFromSpine(link) {
    if (motion.phase !== PHASE.IDLE || preparing) return;
    var id = link.dataset.bookLink;
    var book = STORE.getBook(id);
    if (!book) return;
    history.pushState({ archive: true, book: id }, '', '/archive/book/' + id);
    openedViaPush = true;
    openReader(book, link, true);
  }

  function openBookById(id, opts) {
    if (motion.phase !== PHASE.IDLE || preparing) return;
    var book = STORE.getBook(id);
    if (!book) return;
    opts = opts || {};
    overviewInvoker = opts.invoker || null;
    setView(book.group);
    if (opts.push !== false) {
      history.pushState({ archive: true, book: id }, '', '/archive/book/' + id);
      openedViaPush = true;
    } else {
      openedViaPush = false;
    }
    var spine = $('a[data-book-link="' + id + '"]');
    openReader(book, spine, opts.animate !== false);
  }

  function randomBook() {
    if (motion.phase !== PHASE.IDLE || preparing) return;
    if (!BOOKS.length) return;
    var pool = BOOKS.slice();
    var pick = pool[Math.floor(Math.random() * pool.length)];
    if (view === pick.group && $('a[data-book-link="' + pick.id + '"]')) {
      openBookFromSpine($('a[data-book-link="' + pick.id + '"]'));
      return;
    }
    openBookById(pick.id, { animate: true, push: true, invoker: els.random });
  }

  /* ---------------------------------------------------------
     资源详情
     --------------------------------------------------------- */
  var lastResourceId = null;
  function openResource(id) {
    var r = STORE.getResource(id);
    if (!r) return;
    lastResourceId = r.id;
    els.resourceTitle.textContent = r.title;
    els.resourceIntro.textContent = r.intro;
    els.resourceNotes.replaceChildren();
    (r.notes || []).forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t;
      els.resourceNotes.append(li);
    });
    if (!els.resourceDialog.open) els.resourceDialog.showModal();
    els.resourceClose.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------
     事件
     --------------------------------------------------------- */
  document.addEventListener('click', function (e) {
    var spine = e.target.closest('a[data-book-link]');
    if (spine) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      openBookFromSpine(spine);
      return;
    }

    var rb = e.target.closest('[data-result-book]');
    if (rb) {
      e.preventDefault();
      openBookById(rb.dataset.resultBook, { animate: true, push: true, invoker: rb });
      return;
    }

    var rr = e.target.closest('[data-result-resource]');
    if (rr) {
      e.preventDefault();
      openResource(rr.dataset.resultResource);
      return;
    }

    var res = e.target.closest('[data-resource]');
    if (res) {
      e.preventDefault();
      openResource(res.dataset.resource);
      return;
    }

    var a = e.target.closest('a[href]');
    if (!a) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (a.target && a.target !== '_self') return;
    var url;
    try { url = new URL(a.href, location.href); } catch { return; }
    if (url.origin !== location.origin) return;
    if (!isArchivePath(url.pathname)) return;
    if (url.hash) return;
    e.preventDefault();
    navigateTo(url.pathname + url.search);
  });

  els.search.addEventListener('input', runSearch);

  els.search.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && els.search.value) {
      els.search.value = '';
      runSearch();
      e.stopPropagation();
    }
  });

  if (!BOOKS.length) {
    els.random.disabled = true;
    els.random.textContent = '暂无可读书目';
  }
  els.random.addEventListener('click', randomBook);

  var scrimPress = null;
  var scrimTap = false;
  els.readerDialog.addEventListener('pointerdown', function (e) {
    if (!e.isPrimary) return;
    scrimTap = false;
    scrimPress = e.target === els.scrim && e.button === 0
      ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  });

  els.readerDialog.addEventListener('pointerup', function (e) {
    if (!scrimPress || scrimPress.id !== e.pointerId) return;
    // 触屏会隐式捕获指针，松手时需要读取实际命中的元素。
    scrimTap = Math.hypot(e.clientX - scrimPress.x, e.clientY - scrimPress.y) <= 10 &&
      document.elementFromPoint(e.clientX, e.clientY) === els.scrim;
    scrimPress = null;
  });

  els.readerDialog.addEventListener('pointercancel', function (e) {
    if (scrimPress && scrimPress.id === e.pointerId) scrimPress = null;
  });

  els.scrim.addEventListener('click', function (e) {
    // detail 为 0 的点击来自键盘或辅助技术，无需指针手势。
    if (e.detail !== 0 && (!scrimTap || motion.phase !== PHASE.OPEN)) return;
    scrimTap = false;
    requestClose({ historySync: true });
  });

  els.readerDialog.addEventListener('cancel', function (e) {
    e.preventDefault();
    requestClose({ historySync: true });
  });

  els.readerDialog.addEventListener('close', function () {
    if (suppressClose) { suppressClose = false; return; }
    // 浏览器自行关闭时的兜底清理。
    closeInstant();
    if (history.state && history.state.book) {
      history.replaceState({ archive: true }, '', '/archive/' + shelfGroup);
    }
  });

  els.readerDialog.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (motion.phase !== PHASE.OPEN) return;
      e.preventDefault();
      requestNavigation(e.key === 'ArrowRight' ? 'next' : 'prev');
    }
  });

  els.resourceClose.addEventListener('click', function () { els.resourceDialog.close(); });
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    var outside = function (e) {
      var r = els.resourceDialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    var pressedOutside = false;
    els.resourceDialog.addEventListener('pointerdown', function (e) {
      pressedOutside = outside(e);
    });
    els.resourceDialog.addEventListener('pointerup', function (e) {
      if (pressedOutside && outside(e)) els.resourceDialog.close();
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && els.readerDialog.open) {
      e.preventDefault();
      e.stopPropagation();
      requestClose({ historySync: true });
      return;
    }
    if (els.readerDialog.open || els.resourceDialog.open) return;
    if (document.querySelector('#rest[open]')) return;
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      if (view !== 'overview') {
        history.pushState({ archive: true }, '', '/archive');
        setView('overview');
      }
      els.search.focus();
    }
  });

  window.addEventListener('popstate', function () {
    var route = parseRoute(location.pathname);
    var previousView = view;
    applyRoute(route);
    // 前进至原分类时恢复到上次打开的条目，不重新打开弹窗。
    if (previousView !== view && (view === 'ai' || view === 'tools')) {
      var item = $('[data-resource="' + lastResourceId + '"]', els.resourceList);
      (item || els.back).focus();
    }
    if (!route.book && !currentBook && pendingFocusId) requestAnimationFrame(focusPendingSpine);
  });

  /* ---------------------------------------------------------
     尺寸变化
     --------------------------------------------------------- */
  var shelfTimer = 0;
  var readerTimer = 0;
  var lastShelfWidth = 0;
  var lastShelfMobile;

  // Never replace a pressed link between pointerdown and its native click.
  // Keep the resize debounce even on release so touch activation can finish.
  var heldSpine = null;
  var shelfPending = false;
  els.shelves.addEventListener('pointerdown', function (event) {
    if (event.isPrimary && event.target.closest('a[data-book-link], #wick')) heldSpine = event.pointerId;
  }, true);
  function releaseSpine(event) {
    if (heldSpine === null || (event.pointerId != null && event.pointerId !== heldSpine)) return;
    heldSpine = null;
    if (shelfPending) {
      shelfPending = false;
      scheduleShelfRender();
    }
  }
  ['pointerup', 'pointercancel', 'blur', 'pagehide'].forEach(function (type) {
    window.addEventListener(type, releaseSpine, type.indexOf('pointer') === 0);
  });

  function scheduleShelfRender() {
    clearTimeout(shelfTimer);
    shelfTimer = setTimeout(function () {
      if (currentBook || (view !== 'reading' && view !== 'thought')) return;
      shelfPending = heldSpine !== null;
      if (shelfPending) return;
      if (els.shelves.clientWidth !== lastShelfWidth || isMobile() !== lastShelfMobile) renderShelfBooks();
    }, 160);
  }

  // 容器变化和窗口变化可能在同一帧发生。共用计时器，开合期间只记录待排版。
  function scheduleReaderReflow() {
    if (motion.phase === PHASE.OPENING || motion.phase === PHASE.CLOSING) {
      pendingMeasure = true;
      return;
    }
    if (motion.phase !== PHASE.OPEN) return;
    clearTimeout(readerTimer);
    readerTimer = setTimeout(function () {
      if (currentBook && motion.phase === PHASE.OPEN) reflow(true);
    }, 140);
  }

  var ro = new ResizeObserver(function () {
    if (currentBook) return scheduleReaderReflow();
    if (view === 'reading' || view === 'thought') {
      var w = els.shelves.clientWidth;
      if (Math.abs(w - lastShelfWidth) > 4) {
        scheduleShelfRender();
      }
    }
  });

  ro.observe(els.shelves);
  ro.observe(els.reader);

  window.addEventListener('resize', function () {
    if (currentBook) return scheduleReaderReflow();
    scheduleShelfRender();
  });

  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', function () {
      if (!currentBook) return;
      if (motion.phase === PHASE.OPENING || motion.phase === PHASE.CLOSING) {
        pendingMeasure = true;
        return;
      }
      if (motion.phase === PHASE.OPEN) {
        clearTimeout(readerTimer);
        reflow(true);
      }
    });
  }

  REDUCE.addEventListener('change', function () {
    if (!currentBook) return;
    if (motion.phase === PHASE.OPENING || motion.phase === PHASE.CLOSING) {
      cancelAnimationFrame(motion.raf);
      paintMotion(motion.target);
      if (motion.target === 1) finishOpen();
      else finishReturn();
    }
  });

  /* ---------------------------------------------------------
     初始化
     --------------------------------------------------------- */
  function initCounts() {
    var totals = STORE.counts();
    var counts = {
      reading: totals.reading + ' 本读书笔记',
      ai: totals.ai + ' 件',
      tools: totals.tools + ' 件'
    };
    Object.keys(counts).forEach(function (k) {
      $$('[data-hall-count="' + k + '"]').forEach(function (el) { el.textContent = counts[k]; });
    });
  }

  function boot() {
    var root = document.documentElement;
    var panel = document.getElementById('archive-error');
    var recovering = root.hasAttribute('data-archive-error');
    // The four-second fallback hides every view, including the shelf.
    root.removeAttribute('data-archive-error');
    panel.hidden = true;
    try {
      initCounts();
      applyRoute(parseRoute(location.pathname));
      root.setAttribute('data-archive-ready', '');
    } catch (error) {
      if (recovering) {
        root.setAttribute('data-archive-error', '');
        panel.hidden = false;
      }
      throw error;
    }
  }

  boot();
})();