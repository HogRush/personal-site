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
    const data = rawData();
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
  expect(adapter.listIndex()).toHaveLength(3);
  expect(adapter.listHubs()).toHaveLength(4);
  expect(adapter.listWorkCases()).toHaveLength(1);
  expect(adapter.getIndex('01')).toEqual(sample.row);
  expect(adapter.getIndex('/work/thordata/')).toEqual(sample.row);
  expect(adapter.getIndex('99')).toBe(null);
  expect(adapter.getHub('/work')).toEqual(sample.hub);
  expect(adapter.getHub('po-hub-lab')).toMatchObject({ type: 'button', category: 'lab', target: 'po-hub-lab' });
  expect(adapter.getHub('/missing')).toBe(null);
  expect(adapter.getWorkCase('/work/thordata')).toEqual(sample.workCase);
  expect(adapter.getWorkCase('01')).toEqual(sample.workCase);
  expect(adapter.getWorkCase('02')).toBe(null);
  expect(Object.isFrozen(adapter.listIndex()[0])).toBe(true);
  expect(Object.isFrozen(adapter.listWorkCases()[0].facts[0])).toBe(true);
  expect(adapter.resolve('/project/')).toBe('/project');
  expect(adapter.resolve('/work/thordata/')).toBe('/work/thordata');
  expect(adapter.resolve('/work/missing')).toBe(null);
  expect(adapter.resolve('/blog')).toBe(null);
});

test('project data contract accepts real content and reports broken data', () => {
  expect(loadProjectsData().report).toEqual({ ok: true, errors: [] });
  expect(validateProjectsData().ok).toBe(true);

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
  expect(result.report.errors.join('\n')).toMatch(/project index has no entries/);
  expect(result.report.errors.join('\n')).toMatch(/project data has no hub entries/);
  expect(result.report.errors.join('\n')).toMatch(/work page has no cards/);
  expect(result.report.errors.join('\n')).toMatch(/project hub is missing category work/);

  result = inspect(data => { data.index[1].href = data.index[0].href; });
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/duplicate href \/work\/thordata/);

  result = loadProjectsData({ dataFile: join(root, 'missing-projects.json') });
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/invalid project data/);
});
