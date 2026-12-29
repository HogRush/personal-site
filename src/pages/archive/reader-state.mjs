// 仅在构建时并入 archive.js。路由和页码不依赖 DOM、计时器或浏览器历史。
export function pathFor(route) {
  if (route.book) return '/archive/book/' + route.book;
  return route.view === 'overview' ? '/archive' : '/archive/' + route.view;
}

function normalizePath(pathname) {
  return pathname.split(/[?#]/, 1)[0].replace(/\.html$/i, '').replace(/\/+$/, '');
}

export function isArchivePath(pathname) {
  return /^\/archive(\/|$)/i.test(normalizePath(pathname));
}

export function archiveRoute(pathname, store) {
  const path = normalizePath(pathname);
  const bookMatch = path.match(/^\/archive\/book\/([a-z0-9]+)$/i);
  const book = bookMatch && store.getBook(bookMatch[1]);
  if (book) return { view: book.group, book: book.id };
  const group = path.match(/^\/archive\/(reading|thought|ai|tools)$/i);
  if (group) return { view: group[1].toLowerCase(), book: null };
  return { view: 'overview', book: null, missingBook: /^\/archive\/book(?:\/|$)/i.test(path) };
}

// 把浏览器历史与当前弹层对齐。地址在等待字体时变化，将交给准备流程重新核对。
export function readerAction(route, current, closing) {
  if (route.book) {
    if (route.book !== current?.id) return 'open';
    return closing ? 'reverse' : 'keep';
  }
  if (current && route.view === current.group) return closing ? 'finishing' : 'return';
  return 'view';
}

// 读者可能换过屏幕大小或字体。用章号和段落偏移找回位置，不存易变的屏幕页码。
export function resolveBookmark(mark, store) {
  const book = mark && store.getBook(mark.id);
  if (!book || !Number.isInteger(mark.chapter) || !book.chapters[mark.chapter] ||
      !Number.isSafeInteger(mark.offset) || mark.offset < 0) return null;
  return { id: book.id, chapter: mark.chapter, offset: mark.offset };
}

export function pageAtPosition(pages, position) {
  if (!position) return 0;
  let index = 0;
  for (const page of pages) {
    if (page.chapter === position.chapter && page.offset <= position.offset) index = page.index;
  }
  return index;
}

export function reflowPosition(nav, previous, pages, starts) {
  const cursor = previous.length
    ? pageAtPosition(pages, previous[nav.cursor])
    : Math.max(0, Math.min(nav.cursor, pages.length - 1));
  const anchor = previous.length ? (starts[previous[nav.anchor]?.chapter] || 0) : nav.anchor;
  return { cursor, anchor: Math.max(0, Math.min(anchor, cursor)), directory: !!nav.directory };
}

// 目录占第 1 页，正文从第 2 页起。页脚和读屏共用同一编号。
export function pageNumber(page) {
  return page ? page.index + 2 : 1;
}
