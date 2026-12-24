// Small read-only HTML helpers for build-time data adapters. They only handle
// the static, hand-authored markup in src/pages, where nesting stays simple.

const namedEntities = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeHtml(value) {
  return String(value).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const hex = code[1] === 'x' || code[1] === 'X';
      const point = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : match;
    }
    return namedEntities[code.toLowerCase()] ?? match;
  });
}

export function stripTags(html) {
  return decodeHtml(String(html).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function parseAttributes(text) {
  const attrs = {};
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of String(text).matchAll(pattern)) {
    const name = match[1].toLowerCase();
    if (name === '/' || attrs[name] !== undefined) continue;
    attrs[name] = decodeHtml(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

export function hasClass(attrs, name) {
  return typeof attrs.class === 'string' && attrs.class.split(/\s+/).includes(name);
}

export function findTags(html, tagName) {
  const pattern = new RegExp(`<${tagName}\\b([^>]*)>`, 'gi');
  return [...String(html).matchAll(pattern)].map(match => ({
    index: match.index,
    attrs: parseAttributes(match[1]),
    inner: '',
  }));
}

export function findElements(html, tagName) {
  const source = String(html);
  const open = new RegExp(`<${tagName}\\b([^>]*)>`, 'gi');
  const close = new RegExp(`</${tagName}\\s*>`, 'i');
  const elements = [];
  for (const match of source.matchAll(open)) {
    const start = match.index + match[0].length;
    const closeMatch = close.exec(source.slice(start));
    if (!closeMatch) continue;
    elements.push({
      index: match.index,
      attrs: parseAttributes(match[1]),
      inner: source.slice(start, start + closeMatch.index),
    });
  }
  return elements;
}

export function findElement(html, tagName, className) {
  return findElements(html, tagName).find(element => hasClass(element.attrs, className)) || null;
}
