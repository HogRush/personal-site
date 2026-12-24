import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage } from '../scripts/site-sources.mjs';
import { createProjectAdapter } from '../scripts/data/projects.mjs';
import { renderProjectMarkup } from '../scripts/data/project-render.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8');

test('project and work markup is generated from the data file during build', () => {
  const adapter = createProjectAdapter();
  const projectSource = read('src/pages/project/project.html');
  const workSource = read('src/pages/work/work.html');
  expect(projectSource).toContain('<!-- @projects:hubs -->');
  expect(projectSource).toContain('<!-- @projects:index -->');
  expect(projectSource).not.toContain('class="po-row"');
  expect(workSource).toContain('<!-- @projects:work-cases -->');
  expect(workSource).not.toContain('class="work-card');

  const projectHtml = renderProjectMarkup(renderPage(projectSource, 'project.html'), 'project.html', adapter);
  const workHtml = renderProjectMarkup(renderPage(workSource, 'work.html'), 'work.html', adapter);
  expect(projectHtml).not.toContain('<!-- @projects:');
  expect(workHtml).not.toContain('<!-- @projects:');
  expect((projectHtml.match(/class="po-row"/g) || [])).toHaveLength(3);
  expect((projectHtml.match(/class="po-hub-item/g) || [])).toHaveLength(4);
  expect((workHtml.match(/class="work-card/g) || [])).toHaveLength(1);
  for (const row of adapter.listIndex()) {
    expect(projectHtml).toContain(`data-cat="${row.cat}" href="${row.href}"`);
    expect(projectHtml).toContain(row.title);
    expect(projectHtml).toContain(row.summary);
    expect(projectHtml).toContain(row.type);
  }
  for (const hub of adapter.listHubs()) {
    expect(projectHtml).toContain(hub.title);
    expect(projectHtml).toContain(hub.summary);
  }
  for (const item of adapter.listWorkCases()) {
    expect(workHtml).toContain(item.title);
    expect(workHtml).toContain(item.tagline);
    for (const meta of item.meta) expect(workHtml).toContain(meta.value);
    for (const fact of item.facts) expect(workHtml).toContain(fact.text);
  }

  const distProject = read('dist/project.html');
  const distWork = read('dist/work.html');
  expect(distProject).not.toContain('<!-- @projects:');
  expect(distWork).not.toContain('<!-- @projects:');
  for (const row of adapter.listIndex()) expect(distProject).toContain(row.title);
  for (const item of adapter.listWorkCases()) expect(distWork).toContain(item.title);
  expect(existsSync(join(root, 'dist/data'))).toBe(false);
  expect(readdirSync(join(root, 'dist'))).not.toContain('projects.json');
});

test('project renderer reflects data edits and escapes text', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-project-render-'));
  try {
    const data = JSON.parse(read('src/data/projects.json'));
    data.index[0].title = 'A & <B>';
    const file = join(dir, 'projects.json');
    writeFileSync(file, JSON.stringify(data));
    const adapter = createProjectAdapter({ dataFile: file });
    const html = renderProjectMarkup(renderPage(read('src/pages/project/project.html'), 'project.html'), 'project.html', adapter);
    expect(html).toContain('<strong>A &amp; &lt;B&gt;</strong>');
    expect(html).not.toContain('<strong>A & <B></strong>');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('project renderer rejects missing, duplicate or misplaced markers', () => {
  const adapter = createProjectAdapter();
  expect(() => renderProjectMarkup('<div></div>', 'project.html', adapter)).toThrow(/Missing or duplicate project data marker/);
  expect(() => renderProjectMarkup('<!-- @projects:index -->\n<!-- @projects:index -->', 'project.html', adapter)).toThrow(/Missing or duplicate project data marker/);
  expect(() => renderProjectMarkup('<!-- @projects:index -->', 'blog.html', adapter)).toThrow(/Unexpected project data marker/);
});
