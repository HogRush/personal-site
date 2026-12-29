import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProjectAdapter, loadProjectsData, validateProjectsData } from '../scripts/data/projects.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dataFile = join(root, 'src/data/projects.json');
const sample = JSON.parse(readFileSync(join(root, 'tests/fixtures/projects-sample.json'), 'utf8'));
const rawData = () => JSON.parse(readFileSync(dataFile, 'utf8'));

function inspect(mutate) {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-project-data-'));
  try {
    const data = {
      hubs: [{ ...sample.hub, href: sample.hub.target }, { category: 'product', type: 'link', href: '/product' },
        { category: 'archive', type: 'link', href: '/archive' }, { category: 'lab', type: 'button', id: 'po-hub-lab' }]
        .map(hub => ({ title: 'Demo', summary: 'Demo', ...hub })),
      index: [sample.row, { ...sample.row, cat: 'product', number: '02', href: '/product' },
        { ...sample.row, cat: 'archive', number: '03', href: '/archive' }],
      workCases: [sample.workCase],
    };
    const text = mutate(data) ?? JSON.stringify(data);
    const file = join(dir, 'projects.json');
    writeFileSync(file, text);
    return loadProjectsData({ dataFile: file });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('project adapter exposes index rows, hubs and work cases', () => {
  const adapter = createProjectAdapter();
  const raw = rawData();
  expect(adapter.listIndex()).toHaveLength(raw.index.length);
  expect(adapter.listHubs()).toHaveLength(raw.hubs.length);
  expect(adapter.listWorkCases()).toHaveLength(raw.workCases.length);
  for (const row of raw.index) {
    expect(adapter.getIndex(row.number)).toMatchObject(row);
    expect(adapter.getIndex(row.href + '/')).toMatchObject(row);
    expect(Object.isFrozen(adapter.getIndex(row.number))).toBe(true);
  }
  for (const card of raw.workCases) {
    expect(adapter.getWorkCase(card.href)).toMatchObject(card);
    expect(adapter.getWorkCase(card.number)).toMatchObject(card);
    expect(Object.isFrozen(adapter.getWorkCase(card.number).facts[0])).toBe(true);
    expect(adapter.resolve(card.href + '/')).toBe(card.href);
  }
  expect(adapter.getHub('/work')).toMatchObject({ type: 'link', category: 'work', target: '/work' });
  expect(adapter.getHub('po-hub-lab')).toMatchObject({ type: 'button', category: 'lab', target: 'po-hub-lab' });
  expect(adapter.getHub('/missing')).toBe(null);
  expect(adapter.getIndex('missing')).toBe(null);
  expect(adapter.getWorkCase('missing')).toBe(null);
  expect(adapter.resolve('/project/')).toBe('/project');
  expect(adapter.resolve('/work/missing')).toBe(null);
  expect(adapter.resolve('/blog')).toBe(null);
});

test('project data contract accepts real content and reports broken data', () => {
  expect(loadProjectsData().report).toEqual({ ok: true, errors: [] });
  expect(validateProjectsData().ok).toBe(true);

  expect(inspect(() => undefined).report.ok).toBe(true);
  expect(inspect(data => { data.index = []; data.workCases = []; }).report.ok).toBe(true);
  let result = inspect(data => { data.index[1].number = '01'; });
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/project row 01: duplicate number 01/);

  result = inspect(data => { data.index[2].cat = 'unknown'; });
  expect(result.report.errors.join('\n')).toMatch(/unknown category unknown/);

  result = inspect(data => { data.index[1].href = '/product-missing'; });
  expect(result.report.errors.join('\n')).toMatch(/missing page source for \/product-missing/);

  result = inspect(data => { data.hubs[1].href = '/product-removed'; });
  expect(result.report.errors.join('\n')).toMatch(/unknown project hub target: \/product-removed/);

  result = inspect(data => { data.hubs[1].category = 'unknown'; });
  expect(result.report.errors.join('\n')).toMatch(/project hub is missing category product/);

  result = inspect(data => { data.index[0].title = ''; });
  expect(result.report.errors.join('\n')).toMatch(/project row 01: missing title/);

  result = inspect(data => { data.workCases[0].live = false; });
  expect(result.report.errors.join('\n')).toMatch(/work card must be live/);

  result = inspect(data => { data.workCases[0].meta[0].value = ''; });
  expect(result.report.errors.join('\n')).toMatch(/incomplete meta item/);

  result = inspect(data => { data.workCases[0].href = ''; });
  expect(result.report.errors.join('\n')).toMatch(/href must point to a work case/);

  result = inspect(data => { data.workCases[0].href = '/work/missing'; });
  expect(result.report.errors.join('\n')).toMatch(/missing page source for \/work\/missing/);
  expect(result.report.errors.join('\n')).toMatch(/work index row 01 has no work case for \/work\/thordata/);
  expect(result.report.errors.join('\n')).toMatch(/work case 01 is missing from the project index: \/work\/missing/);

  result = inspect(() => '{ not json');
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/invalid project data/);

  result = inspect(data => { data.hubs = []; data.index = []; data.workCases = []; });
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/project data has no hub entries/);
  expect(result.report.errors.join('\n')).toMatch(/project hub is missing category work/);

  result = inspect(data => { data.index[1].href = data.index[0].href; });
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/duplicate href \/work\/thordata/);

  result = loadProjectsData({ dataFile: join(root, 'missing-projects.json') });
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/invalid project data/);
});
