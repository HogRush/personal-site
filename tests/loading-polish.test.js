import { articles } from '../scripts/regression/articles.mjs';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const read = file => readFileSync(dist + file, 'utf8');

test('article illustrations stay hidden until fully decoded, without breaking no-JS reading', () => {
  const css = read('assets/entries/mobile-20261229/styles.css');
  expect(css).toContain('.js .article-body figure img.img-pending{opacity:0');
  expect(css).toContain('.js .article-body figure img.img-pending.is-loaded{opacity:1}');
  for (const file of articles) {
    const html = read(file);
    const figures = html.match(/<figure\b[\s\S]*?<\/figure>/g) || [];
    const images = figures.flatMap(figure => figure.match(/<img\b[^>]*>/g) || []);
    if (!images.length) continue;
    for (const image of images) expect(image).toContain('class="img-pending"');
    expect(html).toContain("document.addEventListener('load', showImage, true)");
    expect(html).toContain("img.decode().then(show, show)");
  }
});

test('work page pins its footer to the viewport bottom on short pages', () => {
  const css = read('assets/entries/mobile-20261229/styles.css');
  expect(css).toContain('body.work-body{flex-direction:column;min-height:100dvh;display:flex}');
  expect(css).toContain('body.work-body>.work-page{flex:1 0 auto}');
  const html = read('work.html');
  expect(html).toContain('<body id="top" data-no-paper class="work-body">');
  expect(html).toContain('<footer class="site-footer home-footer">');
});
