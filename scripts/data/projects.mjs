import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findElement, findElements, hasClass, stripTags } from './html.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const defaults = {
  projectFile: join(root, 'src/pages/project/project.html'),
  workFile: join(root, 'src/pages/work/work.html'),
};
const hubCategories = new Set(['work', 'product', 'lab', 'archive']);
const rowCategories = new Set(['work', 'product', 'lab', 'archive']);

function hubCopy(inner) {
  const match = inner.match(/<strong[^>]*>([\s\S]*?)<\/strong>\s*<span[^>]*>([\s\S]*?)<\/span>/);
  return { title: stripTags(match?.[1] || ''), summary: stripTags(match?.[2] || '') };
}

function linkCategory(href) {
  if (href === '/work') return 'work';
  if (href === '/product') return 'product';
  if (href === '/archive') return 'archive';
  return '';
}

function buttonCategory(id) {
  return id === 'po-hub-lab' ? 'lab' : '';
}

function parseProjectPage(html) {
  const errors = [];
  const rows = findElements(html, 'a')
    .filter(element => hasClass(element.attrs, 'po-row'))
    .map(element => ({
      kind: 'index',
      number: stripTags(findElement(element.inner, 'span', 'po-row-no')?.inner || ''),
      cat: element.attrs['data-cat'] || '',
      href: element.attrs.href || '',
      title: stripTags(element.inner.match(/<strong[^>]*>([\s\S]*?)<\/strong>/)?.[1] || ''),
      summary: stripTags(element.inner.match(/<small[^>]*>([\s\S]*?)<\/small>/)?.[1] || ''),
      type: stripTags(findElement(element.inner, 'span', 'po-row-type')?.inner || ''),
    }));

  const hubElements = [
    ...findElements(html, 'a').filter(element => hasClass(element.attrs, 'po-hub-item')),
    ...findElements(html, 'button').filter(element => hasClass(element.attrs, 'po-hub-item')),
  ].sort((a, b) => a.index - b.index);
  const hubs = hubElements.map(element => {
    const isLink = element.attrs.href !== undefined;
    const target = isLink ? (element.attrs.href || '') : (element.attrs.id || '');
    const category = isLink ? linkCategory(target) : buttonCategory(target);
    if (!category) errors.push(`unknown project hub target: ${target || '(empty)'}`);
    const copy = hubCopy(element.inner);
    return {
      kind: 'hub',
      type: isLink ? 'link' : 'button',
      category,
      target,
      ...copy,
    };
  });
  return { rows, hubs, errors };
}

function parseWorkPage(html) {
  const errors = [];
  const cases = [];
  const cards = findElements(html, 'article').filter(element => hasClass(element.attrs, 'work-card'));
  if (!cards.length) errors.push('work page has no work-card items');
  for (const card of cards) {
    const metaSpans = findElements(card.inner, 'span')
      .filter(element => hasClass(element.attrs, 'work-meta-label') || hasClass(element.attrs, 'work-meta-value'));
    const meta = [];
    for (let i = 0; i < metaSpans.length; i += 2) {
      const label = metaSpans[i];
      const value = metaSpans[i + 1];
      if (!hasClass(label.attrs, 'work-meta-label') || !value || !hasClass(value.attrs, 'work-meta-value')) {
        errors.push('work card has unpaired meta labels and values');
        break;
      }
      meta.push({ label: stripTags(label.inner), value: stripTags(value.inner) });
    }
    const facts = findElements(card.inner, 'div')
      .filter(element => hasClass(element.attrs, 'work-fact'))
      .map(element => ({
        label: stripTags(findElement(element.inner, 'p', 'work-fact-label')?.inner || ''),
        text: stripTags(findElement(element.inner, 'p', 'work-fact-text')?.inner || ''),
        result: hasClass(element.attrs, 'work-fact--result'),
      }));
    const link = findElement(card.inner, 'a', 'work-card-link');
    cases.push({
      kind: 'work-case',
      number: stripTags(findElement(card.inner, 'p', 'card-index')?.inner || ''),
      title: stripTags(findElement(card.inner, 'h2', 'card-title')?.inner || ''),
      tagline: stripTags(findElement(card.inner, 'p', 'work-tagline')?.inner || ''),
      href: link?.attrs.href || '',
      live: hasClass(card.attrs, 'work-card--live'),
      meta,
      facts,
    });
  }
  return { workCases: cases, errors };
}

function sourcePageFor(pathname) {
  if (pathname === '/') return join(root, 'src/pages/home/index.html');
  const segments = pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..')) return null;
  const base = segments[segments.length - 1];
  return join(root, 'src/pages', ...segments, base + '.html');
}

function readFileSafe(file, errors, label) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    errors.push(`missing ${label}: ${file}`);
    return '';
  }
}

export function loadProjectsData(options = {}) {
  const projectFile = options.projectFile || defaults.projectFile;
  const workFile = options.workFile || defaults.workFile;
  const errors = [];
  const projectHtml = readFileSafe(projectFile, errors, 'project page');
  const workHtml = readFileSafe(workFile, errors, 'work page');
  if (!projectHtml || !workHtml) return { report: { ok: false, errors }, rows: [], hubs: [], workCases: [] };

  const project = parseProjectPage(projectHtml);
  const work = parseWorkPage(workHtml);
  errors.push(...project.errors, ...work.errors);

  if (!project.rows.length) errors.push('project page has no po-row entries');
  const rowNumbers = new Set();
  const rowHrefs = new Set();
  for (const [index, row] of project.rows.entries()) {
    const label = `project row ${row.number || index + 1}`;
    if (!/^\d{2}$/.test(row.number)) errors.push(`${label}: number must be two digits`);
    if (rowNumbers.has(row.number)) errors.push(`${label}: duplicate number ${row.number}`);
    rowNumbers.add(row.number);
    if (!rowCategories.has(row.cat)) errors.push(`${label}: unknown category ${row.cat || '(empty)'}`);
    if (!row.href.startsWith('/')) errors.push(`${label}: href must be a site path`);
    if (rowHrefs.has(row.href)) errors.push(`${label}: duplicate href ${row.href}`);
    rowHrefs.add(row.href);
    if (!row.title) errors.push(`${label}: missing title`);
    if (!row.summary) errors.push(`${label}: missing summary`);
    if (!row.type) errors.push(`${label}: missing type`);
    const source = sourcePageFor(row.href);
    if (!source || !existsSync(source)) errors.push(`${label}: missing page source for ${row.href || '(empty)'}`);
  }

  if (!project.hubs.length) errors.push('project page has no po-hub items');
  const hubTargets = new Set();
  const hubCategorySet = new Set();
  for (const hub of project.hubs) {
    if (!hubCategories.has(hub.category) || !hub.category) {
      errors.push(`project hub ${hub.target || '(empty)'}: unknown category ${hub.category || '(empty)'}`);
    }
    if (hub.category && hubCategorySet.has(hub.category)) errors.push(`project hub ${hub.category}: duplicate category`);
    if (hub.category) hubCategorySet.add(hub.category);
    if (!hub.target) errors.push('project hub is missing its target');
    if (hubTargets.has(hub.target)) errors.push(`project hub: duplicate target ${hub.target}`);
    hubTargets.add(hub.target);
    if (!hub.title) errors.push(`project hub ${hub.target}: missing title`);
    if (!hub.summary) errors.push(`project hub ${hub.target}: missing summary`);
    if (hub.type === 'link') {
      if (!hub.target.startsWith('/')) errors.push(`project hub ${hub.target}: link target must be a site path`);
      const source = sourcePageFor(hub.target);
      if (!source || !existsSync(source)) errors.push(`project hub ${hub.target}: missing page source`);
    }
  }
  for (const category of hubCategories) {
    if (!hubCategorySet.has(category)) errors.push(`project hub is missing category ${category}`);
  }
  for (const row of project.rows) {
    if (row.cat && !hubCategorySet.has(row.cat)) errors.push(`project row ${row.number}: category ${row.cat} has no hub`);
  }

  const caseNumbers = new Set();
  const caseHrefs = new Set();
  for (const [index, item] of work.workCases.entries()) {
    const label = `work case ${item.number || index + 1}`;
    if (!/^\d{2}$/.test(item.number)) errors.push(`${label}: number must be two digits`);
    if (caseNumbers.has(item.number)) errors.push(`${label}: duplicate number ${item.number}`);
    caseNumbers.add(item.number);
    if (!item.title) errors.push(`${label}: missing title`);
    if (!item.tagline) errors.push(`${label}: missing tagline`);
    if (!item.href.startsWith('/work/') || item.href === '/work') errors.push(`${label}: href must point to a work case`);
    if (caseHrefs.has(item.href)) errors.push(`${label}: duplicate href ${item.href}`);
    caseHrefs.add(item.href);
    if (!item.live) errors.push(`${label}: work card must be live`);
    const source = sourcePageFor(item.href);
    if (!source || !existsSync(source)) errors.push(`${label}: missing page source for ${item.href || '(empty)'}`);
    if (!item.meta.length) errors.push(`${label}: missing meta items`);
    for (const meta of item.meta) {
      if (!meta.label || !meta.value) errors.push(`${label}: incomplete meta item`);
    }
    if (!item.facts.length) errors.push(`${label}: missing facts`);
    for (const fact of item.facts) {
      if (!fact.label || !fact.text) errors.push(`${label}: incomplete fact`);
    }
  }
  for (const row of project.rows.filter(entry => entry.cat === 'work')) {
    if (!caseHrefs.has(row.href)) errors.push(`work index row ${row.number} has no work case for ${row.href}`);
  }
  for (const item of work.workCases) {
    if (!project.rows.some(row => row.cat === 'work' && row.href === item.href)) {
      errors.push(`work case ${item.number} is missing from the project index: ${item.href}`);
    }
  }

  return {
    report: { ok: errors.length === 0, errors },
    rows: project.rows,
    hubs: project.hubs,
    workCases: work.workCases,
  };
}

export function validateProjectsData(options) {
  const { report } = loadProjectsData(options);
  if (!report.ok) {
    throw new Error('Project data contract failed:\n' + report.errors.map(error => '  - ' + error).join('\n'));
  }
  return report;
}

function normalizePath(value) {
  if (typeof value !== 'string') return '';
  let path = value.trim().split(/[?#]/)[0];
  if (!path) return '';
  if (!path.startsWith('/')) path = '/' + path;
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path;
}

export function createProjectAdapter(options) {
  const data = loadProjectsData(options);
  if (!data.report.ok) {
    throw new Error('Project data contract failed:\n' + data.report.errors.map(error => '  - ' + error).join('\n'));
  }
  const rows = Object.freeze(data.rows.map(row => Object.freeze({ ...row })));
  const hubs = Object.freeze(data.hubs.map(hub => Object.freeze({ ...hub })));
  const workCases = Object.freeze(data.workCases.map(item => Object.freeze({
    ...item,
    meta: Object.freeze(item.meta.map(meta => Object.freeze({ ...meta }))),
    facts: Object.freeze(item.facts.map(fact => Object.freeze({ ...fact }))),
  })));
  const caseHrefs = new Set(workCases.map(item => item.href));
  const routes = new Set(['/project', '/work', '/product', '/archive', ...caseHrefs]);

  return Object.freeze({
    listIndex: () => rows.slice(),
    listHubs: () => hubs.slice(),
    listWorkCases: () => workCases.slice(),
    getIndex(input) {
      if (typeof input !== 'string') return null;
      const value = input.trim();
      if (/^\d{2}$/.test(value)) return rows.find(row => row.number === value) || null;
      const path = normalizePath(value);
      return rows.find(row => row.href === path) || null;
    },
    getHub(input) {
      if (typeof input !== 'string') return null;
      const value = input.trim();
      const path = normalizePath(value);
      return hubs.find(hub => hub.target === value || hub.target === path) || null;
    },
    getWorkCase(input) {
      if (typeof input !== 'string') return null;
      const value = input.trim();
      if (/^\d{2}$/.test(value)) return workCases.find(item => item.number === value) || null;
      const path = normalizePath(value);
      return workCases.find(item => item.href === path) || null;
    },
    resolve(pathname) {
      const path = normalizePath(pathname);
      if (!path) return null;
      return routes.has(path) ? path : null;
    },
  });
}
