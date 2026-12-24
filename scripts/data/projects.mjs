import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const defaultDataFile = join(root, 'src/data/projects.json');
const hubCategories = new Set(['work', 'product', 'lab', 'archive']);
const rowCategories = new Set(['work', 'product', 'lab', 'archive']);

function isText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function linkCategory(href) {
  if (href === '/work') return 'work';
  if (href === '/product') return 'product';
  if (href === '/archive') return 'archive';
  return '';
}

function sourcePageFor(pathname) {
  if (pathname === '/') return join(root, 'src/pages/home/index.html');
  const segments = pathname.replace(/^\/+|\/+$/g, '').split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..')) return null;
  const base = segments[segments.length - 1];
  return join(root, 'src/pages', ...segments, base + '.html');
}

function validateHub(raw, index, errors) {
  if (!isRecord(raw)) {
    errors.push(`project hub[${index}]: expected an object`);
    return null;
  }
  const label = `project hub ${raw.href || raw.id || index + 1}`;
  const isLink = raw.type === 'link';
  if (!isLink && raw.type !== 'button') errors.push(`${label}: type must be link or button`);
  if (!hubCategories.has(raw.category)) errors.push(`${label}: unknown project hub category ${raw.category || '(empty)'}`);
  if (!isText(raw.title)) errors.push(`${label}: missing title`);
  if (!isText(raw.summary)) errors.push(`${label}: missing summary`);

  let target;
  if (isLink) {
    target = raw.href || '';
    if (!isText(raw.href) || !raw.href.startsWith('/')) errors.push(`${label}: href must be a site path`);
    const derived = linkCategory(target);
    if (target && !derived) errors.push(`${label}: unknown project hub target: ${target}`);
    else if (derived && raw.category !== derived) errors.push(`${label}: category ${raw.category || '(empty)'} does not match target ${target}`);
    const source = sourcePageFor(target);
    if (!target || !source || !existsSync(source)) errors.push(`${label}: missing page source for ${target || '(empty)'}`);
  } else {
    target = raw.id || '';
    if (!isText(target)) errors.push(`${label}: missing button id`);
    else if (target !== 'po-hub-lab') errors.push(`${label}: unknown project hub target: ${target}`);
    if (raw.category !== 'lab') errors.push(`${label}: button hub must use category lab`);
  }
  return {
    kind: 'hub',
    type: isLink ? 'link' : 'button',
    category: raw.category || '',
    target,
    title: raw.title || '',
    summary: raw.summary || '',
  };
}

function validateRow(raw, index, errors) {
  if (!isRecord(raw)) {
    errors.push(`project index[${index}]: expected an object`);
    return null;
  }
  const label = `project row ${raw.number || index + 1}`;
  if (!/^\d{2}$/.test(raw.number || '')) errors.push(`${label}: number must be two digits`);
  if (!rowCategories.has(raw.cat)) errors.push(`${label}: unknown category ${raw.cat || '(empty)'}`);
  if (!isText(raw.href) || !raw.href.startsWith('/')) errors.push(`${label}: href must be a site path`);
  if (!isText(raw.title)) errors.push(`${label}: missing title`);
  if (!isText(raw.summary)) errors.push(`${label}: missing summary`);
  if (!isText(raw.type)) errors.push(`${label}: missing type`);
  const source = sourcePageFor(raw.href || '');
  if (!raw.href || !source || !existsSync(source)) errors.push(`${label}: missing page source for ${raw.href || '(empty)'}`);
  return {
    kind: 'index',
    number: raw.number || '',
    cat: raw.cat || '',
    href: raw.href || '',
    title: raw.title || '',
    summary: raw.summary || '',
    type: raw.type || '',
  };
}

function validateWorkCase(raw, index, errors) {
  if (!isRecord(raw)) {
    errors.push(`work-case[${index}]: expected an object`);
    return null;
  }
  const label = `work case ${raw.number || index + 1}`;
  if (!/^\d{2}$/.test(raw.number || '')) errors.push(`${label}: number must be two digits`);
  if (!isText(raw.title)) errors.push(`${label}: missing title`);
  if (!isText(raw.tagline)) errors.push(`${label}: missing tagline`);
  if (!isText(raw.href) || !raw.href.startsWith('/work/') || raw.href === '/work') errors.push(`${label}: href must point to a work case`);
  else if (!existsSync(sourcePageFor(raw.href) || '')) errors.push(`${label}: missing page source for ${raw.href}`);
  if (raw.live !== true) errors.push(`${label}: work card must be live`);

  const meta = [];
  if (!Array.isArray(raw.meta) || !raw.meta.length) errors.push(`${label}: missing meta items`);
  else {
    for (const item of raw.meta) {
      if (!isRecord(item) || !isText(item.label) || !isText(item.value)) errors.push(`${label}: incomplete meta item`);
      else meta.push({ label: item.label, value: item.value });
    }
  }
  const facts = [];
  if (!Array.isArray(raw.facts) || !raw.facts.length) errors.push(`${label}: missing facts`);
  else {
    for (const item of raw.facts) {
      if (!isRecord(item) || !isText(item.label) || !isText(item.text)) errors.push(`${label}: incomplete fact`);
      else facts.push({ label: item.label, text: item.text, result: item.result === true });
    }
  }
  return {
    kind: 'work-case',
    number: raw.number || '',
    title: raw.title || '',
    tagline: raw.tagline || '',
    href: raw.href || '',
    live: raw.live === true,
    meta,
    facts,
  };
}

export function loadProjectsData(options = {}) {
  const dataFile = options.dataFile || defaultDataFile;
  const errors = [];
  let raw;
  try {
    raw = JSON.parse(readFileSync(dataFile, 'utf8'));
  } catch (error) {
    return {
      report: { ok: false, errors: [`invalid project data (${dataFile}): ${error.message}`] },
      rows: [],
      hubs: [],
      workCases: [],
    };
  }
  if (!isRecord(raw)) {
    return { report: { ok: false, errors: ['project data: expected an object'] }, rows: [], hubs: [], workCases: [] };
  }
  for (const key of ['hubs', 'index', 'workCases']) {
    if (!Array.isArray(raw[key])) errors.push(`${key}: expected an array`);
  }
  if (errors.length) return { report: { ok: false, errors }, rows: [], hubs: [], workCases: [] };

  const hubs = raw.hubs.map((hub, index) => validateHub(hub, index, errors)).filter(Boolean);
  const rows = raw.index.map((row, index) => validateRow(row, index, errors)).filter(Boolean);
  const workCases = raw.workCases.map((item, index) => validateWorkCase(item, index, errors)).filter(Boolean);

  if (!rows.length) errors.push('project index has no entries');
  if (!hubs.length) errors.push('project data has no hub entries');
  if (!workCases.length) errors.push('work page has no cards');

  const rowNumbers = new Set();
  const rowHrefs = new Set();
  for (const [index, rawRow] of raw.index.entries()) {
    if (!isRecord(rawRow)) continue;
    const label = `project row ${rawRow.number || index + 1}`;
    if (rowNumbers.has(rawRow.number)) errors.push(`${label}: duplicate number ${rawRow.number}`);
    rowNumbers.add(rawRow.number);
    if (rowHrefs.has(rawRow.href)) errors.push(`${label}: duplicate href ${rawRow.href}`);
    rowHrefs.add(rawRow.href);
  }

  const hubTargets = new Set();
  const hubCategorySet = new Set();
  for (const hub of hubs) {
    if (hubCategories.has(hub.category)) {
      if (hubCategorySet.has(hub.category)) errors.push(`project hub ${hub.category}: duplicate category`);
      hubCategorySet.add(hub.category);
    }
    if (hub.target && hubTargets.has(hub.target)) errors.push(`project hub: duplicate target ${hub.target}`);
    if (hub.target) hubTargets.add(hub.target);
  }
  for (const category of hubCategories) {
    if (!hubCategorySet.has(category)) errors.push(`project hub is missing category ${category}`);
  }
  for (const row of rows) {
    if (row.cat && !hubCategorySet.has(row.cat)) errors.push(`project row ${row.number}: category ${row.cat} has no hub`);
  }

  const caseNumbers = new Set();
  const caseHrefs = new Set();
  for (const item of workCases) {
    if (caseNumbers.has(item.number)) errors.push(`work case ${item.number}: duplicate number ${item.number}`);
    caseNumbers.add(item.number);
    if (caseHrefs.has(item.href)) errors.push(`work case ${item.number}: duplicate href ${item.href}`);
    caseHrefs.add(item.href);
  }
  for (const row of rows.filter(entry => entry.cat === 'work')) {
    if (!caseHrefs.has(row.href)) errors.push(`work index row ${row.number} has no work case for ${row.href}`);
  }
  for (const item of workCases) {
    if (!rows.some(row => row.cat === 'work' && row.href === item.href)) {
      errors.push(`work case ${item.number} is missing from the project index: ${item.href}`);
    }
  }

  return { report: { ok: errors.length === 0, errors }, rows, hubs, workCases };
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
