import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProjectAdapter, loadProjectsData, validateProjectsData } from '../scripts/data/projects.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sample = JSON.parse(readFileSync(join(root, 'tests/fixtures/projects-sample.json'), 'utf8'));
const projectHtml = () => readFileSync(join(root, 'src/pages/project/project.html'), 'utf8');
const workHtml = () => readFileSync(join(root, 'src/pages/work/work.html'), 'utf8');

function withTemp(files, run) {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-project-data-'));
  try {
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function inspect(project = projectHtml(), work = workHtml()) {
  return withTemp({ 'project.html': project, 'work.html': work }, dir =>
    loadProjectsData({ projectFile: join(dir, 'project.html'), workFile: join(dir, 'work.html') }));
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

test('project data contract accepts real content and reports broken source data', () => {
  expect(loadProjectsData().report).toEqual({ ok: true, errors: [] });
  expect(validateProjectsData().ok).toBe(true);

  let result = inspect(projectHtml().replace('<span class="po-row-no">02</span>', '<span class="po-row-no">01</span>'));
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/project row 01: duplicate number 01/);

  result = inspect(projectHtml().replace('<a class="po-row" data-cat="archive" href="/archive">', '<a class="po-row" data-cat="unknown" href="/archive">'));
  expect(result.report.errors.join('\n')).toMatch(/unknown category unknown/);

  result = inspect(projectHtml().replace('<a class="po-row" data-cat="product" href="/product">', '<a class="po-row" data-cat="product" href="/product-missing">'));
  expect(result.report.errors.join('\n')).toMatch(/missing page source for \/product-missing/);

  result = inspect(projectHtml().replace('<a class="po-hub-item" href="/product">', '<a class="po-hub-item" href="/product-removed">'));
  expect(result.report.errors.join('\n')).toMatch(/unknown project hub target: \/product-removed/);
  expect(result.report.errors.join('\n')).toMatch(/project hub is missing category product/);

  result = inspect(projectHtml().replace('<strong>Thordata</strong>', '<strong></strong>'));
  expect(result.report.errors.join('\n')).toMatch(/project row 01: missing title/);

  result = inspect(undefined, workHtml().replace('class="work-card work-card--live"', 'class="work-card"'));
  expect(result.report.errors.join('\n')).toMatch(/work card must be live/);

  result = inspect(undefined, workHtml().replace('<span class="work-meta-value">高级内容运营</span>', '<span class="work-meta-value"></span>'));
  expect(result.report.errors.join('\n')).toMatch(/incomplete meta item/);

  result = inspect(undefined, workHtml().replace('<a class="card-link work-card-link" href="/work/thordata" aria-label="查看 Thordata 案例"></a>', ''));
  expect(result.report.errors.join('\n')).toMatch(/href must point to a work case/);

  result = inspect(undefined, workHtml().replace('href="/work/thordata"', 'href="/work/missing"'));
  expect(result.report.errors.join('\n')).toMatch(/missing page source for \/work\/missing/);
  expect(result.report.errors.join('\n')).toMatch(/work case 01 is missing from the project index: \/work\/missing/);

  result = withTemp({}, dir => loadProjectsData({ projectFile: join(dir, 'missing.html') }));
  expect(result.report.ok).toBe(false);
  expect(result.report.errors.join('\n')).toMatch(/missing project page/);
});
