import { expectedPages } from '../scripts/regression/articles.mjs';
import { test, expect } from 'bun:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../dist/', import.meta.url));
const scriptJs = readFileSync(new URL('../dist/script.js', import.meta.url), 'utf8');

function listHtmlFiles(dir, prefix = '') {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === 'node_modules' || name === 'tests' || name === 'assets') continue;
    const full = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) out.push(...listHtmlFiles(full, rel));
    else if (name.endsWith('.html')) out.push(rel);
  }
  return out.sort();
}

function extractLocalDevBlock(source) {
  const match = /\(function initLocalDevIndicator\(\)\s*\{/.exec(source);
  expect(match).not.toBeNull();
  const start = match.index;
  let depth = 0;
  let i = start;
  for (; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '\'' || ch === '"' || ch === '`') {
      const q = ch;
      i += 1;
      while (i < source.length) {
        if (source[i] === '\\') { i += 2; continue; }
        if (source[i] === q) break;
        i += 1;
      }
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  const tail = source.slice(i + 1).match(/^\)\(\);?/);
  expect(tail).not.toBeNull();
  return source.slice(start, i + 1 + tail[0].length);
}

function runLocalDevIndicator(hostname, initialTitle = 'HogRush · 个人主页') {
  const block = extractLocalDevBlock(scriptJs);
  let titleValue = initialTitle;
  const observers = [];

  const makeEl = (tag) => {
    const attrs = {};
    const el = {
      tagName: tag.toUpperCase(),
      attrs,
      children: [],
      parentNode: null,
      textContent: '',
      className: '',
      id: '',
      rel: '',
      type: '',
      sizes: '',
      href: '',
      setAttribute(k, v) { attrs[k] = String(v); },
      getAttribute(k) { return k in attrs ? attrs[k] : (el[k] || null); },
      appendChild(child) { child.parentNode = el; el.children.push(child); return child; },
      removeChild(child) {
        const idx = el.children.indexOf(child);
        if (idx >= 0) el.children.splice(idx, 1);
        child.parentNode = null;
        return child;
      },
      querySelectorAll(sel) {
        if (sel === 'link[rel~="icon"]') {
          return el.children.filter(c => c.tagName === 'LINK' && /\bicon\b/.test(c.rel || c.attrs.rel || ''));
        }
        return [];
      },
      querySelector(sel) {
        if (sel === 'link[rel="icon"][sizes="32x32"]') {
          return el.children.find(c =>
            c.tagName === 'LINK' &&
            (c.rel || c.attrs.rel) === 'icon' &&
            (c.sizes || c.attrs.sizes) === '32x32'
          ) || null;
        }
        return null;
      },
    };
    return el;
  };

  const head = makeEl('head');
  const body = makeEl('body');
  const titleEl = makeEl('title');
  titleEl.textContent = initialTitle;
  head.appendChild(titleEl);

  const ico = makeEl('link');
  ico.rel = 'icon';
  ico.href = '/favicon.ico?v=20261028b';
  ico.sizes = 'any';
  head.appendChild(ico);

  const png32 = makeEl('link');
  png32.rel = 'icon';
  png32.type = 'image/png';
  png32.sizes = '32x32';
  png32.href = '/favicon-32x32.png?v=20261028b';
  head.appendChild(png32);

  const mockDoc = {
    head,
    body,
    get title() { return titleValue; },
    set title(v) {
      titleValue = String(v);
      titleEl.textContent = titleValue;
    },
    querySelector(sel) {
      if (sel === 'title') return titleEl;
      if (sel === '[data-local-dev-badge]') {
        return body.children.find(c => c.attrs['data-local-dev-badge'] === 'true') || null;
      }
      return null;
    },
    getElementById(id) {
      return [...head.children, ...body.children].find(c => c.id === id) || null;
    },
    createElement(tag) {
      if (tag === 'canvas') {
        const pixels = new Uint8ClampedArray([190, 130, 85, 255, 0, 0, 0, 0]);
        return {
          width: 0,
          height: 0,
          getContext() {
            return {
              drawImage() {},
              getImageData() { return { data: pixels }; },
              putImageData() {},
            };
          },
          toDataURL() { return 'data:image/png;base64,BLUE_BOAR'; },
        };
      }
      return makeEl(tag);
    },
  };

  let createdImg = null;
  class MockImage {
    constructor() {
      createdImg = this;
      this.onload = null;
      this._src = '';
    }
    set src(v) {
      this._src = v;
      if (typeof this.onload === 'function') this.onload();
    }
    get src() { return this._src; }
  }

  class MockMutationObserver {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe() {}
  }

  const mockWindow = { location: { hostname } };
  const fn = new Function('window', 'document', 'MutationObserver', 'Image', block);
  fn(mockWindow, mockDoc, MockMutationObserver, MockImage);

  return {
    document: mockDoc,
    head,
    body,
    observers,
    createdImg,
    triggerDynamicTitle(nextTitle) {
      mockDoc.title = nextTitle;
      for (const obs of observers) obs.cb();
    },
  };
}

test('all static HTML pages preserve clean production SEO metadata and cover the shared dev indicator', () => {
  const htmlFiles = listHtmlFiles(ROOT);
  expect(htmlFiles.slice().sort()).toEqual(expectedPages);

  for (const rel of htmlFiles) {
    const html = readFileSync(join(ROOT, rel), 'utf8');
    const markupWithoutScripts = html.replace(/<script\b[\s\S]*?<\/script>/gi, '');
    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    expect(titleMatch).not.toBeNull();
    expect(titleMatch[1]).not.toContain('[DEV]');
    expect(markupWithoutScripts).not.toContain('data-local-dev-badge');
    expect(markupWithoutScripts).not.toContain('data-local-dev-favicon');
    expect(markupWithoutScripts).not.toContain('LOCAL DEV');
    expect(html).toContain('favicon-32x32.png');

    expect(html).toMatch(/<script\s+src="[^"]*script\.js/);
  }

  expect(extractLocalDevBlock(scriptJs)).toContain('initLocalDevIndicator');
});

test('production hostnames produce zero dev mutations (title, favicon, DOM, observer)', () => {
  for (const host of ['hogrush.cc', 'www.hogrush.cc', 'hogrush.pages.dev', 'abc123.hogrush.pages.dev', 'example.com', '']) {
    const env = runLocalDevIndicator(host, 'HogRush · 个人主页');
    expect(env.document.title).toBe('HogRush · 个人主页');
    expect(env.observers.length).toBe(0);
    expect(env.document.getElementById('local-dev-badge-style')).toBeNull();
    expect(env.document.querySelector('[data-local-dev-badge]')).toBeNull();
    const icons = env.head.querySelectorAll('link[rel~="icon"]');
    expect(icons.length).toBe(2);
    expect(icons[0].href).toContain('/favicon.ico');
    expect(icons[1].href).toContain('/favicon-32x32.png');
  }
});

test('local hostnames add [DEV] prefix, preserve dynamic SEO titles, switch to blue favicon, and render low-interference badge', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    const env = runLocalDevIndicator(host, '知识藏馆 · HogRush');
    expect(env.document.title).toBe('[DEV] 知识藏馆 · HogRush');

    env.triggerDynamicTitle('系统之美 · 读书笔记 · HogRush');
    expect(env.document.title).toBe('[DEV] 系统之美 · 读书笔记 · HogRush');

    env.triggerDynamicTitle('[DEV] 系统之美 · 读书笔记 · HogRush');
    expect(env.document.title).toBe('[DEV] 系统之美 · 读书笔记 · HogRush');

    const icons = env.head.querySelectorAll('link[rel~="icon"]');
    expect(icons.length).toBe(1);
    expect(icons[0].getAttribute('data-local-dev-favicon')).toBe('true');
    expect(icons[0].href).toBe('data:image/png;base64,BLUE_BOAR');

    const style = env.document.getElementById('local-dev-badge-style');
    expect(style).not.toBeNull();
    expect(style.textContent).toContain('pointer-events:none');

    const badge = env.document.querySelector('[data-local-dev-badge]');
    expect(badge).not.toBeNull();
    expect(badge.textContent).toBe('LOCAL DEV');
    expect(badge.getAttribute('aria-hidden')).toBe('true');
    expect(badge.getAttribute('data-snap-ignore')).toBe('');
  }
});
