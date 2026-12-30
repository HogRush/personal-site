import { distURL } from '../paths.mjs';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(file, distURL), 'utf8');

test.each([
  ['work.html', '工作项目'],
  ['product.html', '独立项目'],
  ['archive.html', '知识藏馆'],
])('%s uses the shared title and description without a kicker', (file, title) => {
  const intro = read(file).match(/<header class="page-intro">([\s\S]*?)<\/header>/)?.[1];
  expect(intro).toBeDefined();
  expect(intro?.trim()).toMatch(new RegExp(`^<h1[^>]*>${title}</h1>\\s*<p[^>]*>[^\\s][\\s\\S]*</p>$`));
});

test('the shared page intro stays off the homepage and blog', () => {
  for (const file of ['index.html', 'blog.html']) {
    expect(read(file)).not.toContain('class="page-intro"');
  }
});
