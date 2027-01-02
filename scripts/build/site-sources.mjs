import { readFileSync } from 'node:fs';
import { pages } from './pages.mjs';

const source = new URL('../../src/', import.meta.url);
const read = file => readFileSync(new URL(file, source), 'utf8');
const manifestLine = /^\/\* @part ([a-z][a-z0-9-]*\.(css|inc)) \*\/$/;
const sharedEntries = {
  'script.js': ['script-parts', 'inc'],
  'styles.css': ['style-parts', 'css'],
};

export function isBuildSource(path) {
  if (/(?:^|\/)(?:AGENTS\.md|eslint\.config\.mjs)$/.test(path)) return true;
  return path === 'pages/archive/reader-state.mjs' || /^(?:data|layouts|shared\/(?:script|style)-parts)\//.test(path);
}

// Preserve manifest order in both bundles. The non-home pages all opt out
// of paper and contain neither the hero nor the homepage project motion.
const homeOnly = new Set(['home-interactions.inc', 'footer-paper.inc']);
// Keep portfolio.css: it also contains the homepage's stretched card links.
// The homepage has no article, current-page nav marker or error view.
const subpageStyles = new Set(['articles.css', 'errors.css']);
export function assembleShared(file) {
  const homeStyles = file === 'home.css';
  if (homeStyles) file = 'styles.css';
  const home = file === 'home.js';
  if (home) file = 'script.js';
  if (!Object.hasOwn(sharedEntries, file)) throw new Error('Unknown shared entry: ' + file);
  const [dir, ext] = sharedEntries[file];
  const names = read('shared/' + file).trim().split('\n').map(line => {
    const match = line.match(manifestLine);
    if (!match || match[2] !== ext) throw new Error('Invalid part in shared/' + file + ': ' + line);
    return match[1];
  });
  if (new Set(names).size !== names.length) throw new Error('Duplicate part in shared/' + file);
  const body = names.filter(name => homeOnly.has(name) === home && !(homeStyles && subpageStyles.has(name)))
    .map(name => read(`shared/${dir}/${name}`)).join('');
  if (!home) return body;
  return `(function () {
    'use strict';
    var root = document.documentElement;
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ${body}
  })();`;
}

const tokens = new Map([
  ['theme-init', 'theme-init.html'],
  ['page-header', 'page-header.html'],
  ['page-footer', 'page-footer.html'],
]);
const slots = {
  'theme-init': ['GUARDED_REVEAL', page => page === 'product.html' || pages.layoutFor(page) === 'theme' ? '' : ", 'guarded-reveal'"],
  'page-header': ['PROJECT_CURRENT', page => page === 'project.html' ? ' aria-current="page"' : ''],
  'page-footer': ['COMPASS_CREDIT', page => page === 'project.html'
    ? '<a href="/assets/compass-v1/compass-audio.txt" style="color:inherit">罗盘音效署名</a> · ' : ''],
};

export function renderPage(html, page) {
  const layout = pages.layoutFor(page);
  const theme = layout === 'theme';
  if (!theme && layout !== 'shared' && !html.includes('<!-- @layout')) return html;
  const seen = new Set();
  const output = html.replace(/<!-- @layout ([^\s]+) -->/g, (_, name) => {
    const part = tokens.get(name);
    if (!(layout === 'shared' || (theme && name === 'theme-init')) || !part || seen.has(name)) throw new Error(`Invalid layout ${name} in ${page}`);
    seen.add(name);
    const [slot, value] = slots[name];
    const template = read('layouts/' + part).replace(/\n$/, '');
    const marker = `@@${slot}@@`;
    if (template.split(marker).length !== 2) throw new Error('Invalid slot in layouts/' + part);
    return template.replace(marker, () => value(page));
  });
  if (seen.size !== (theme ? 1 : tokens.size) || output.includes('<!-- @layout')) throw new Error('Missing or malformed layout in ' + page);
  return output;
}
