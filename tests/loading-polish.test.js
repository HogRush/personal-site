import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const read = file => readFileSync(dist + file, 'utf8');

test('article illustrations stay hidden until fully decoded, without breaking no-JS reading', () => {
  const css = read('styles.css');
  expect(css).toContain('.js .article-body figure img.img-pending{opacity:0');
  expect(css).toContain('.js .article-body figure img.img-pending.is-loaded{opacity:1}');
  for (const file of ['blog/ai-era-infinite-void.html', 'blog/content-in-the-ai-era.html', 'blog/why-i-created-hogrush.html']) {
    const html = read(file);
    const pending = html.match(/class="img-pending"/g) || [];
    expect(pending.length).toBeGreaterThan(0);
    expect(html).toContain("document.addEventListener('load', showImage, true)");
    expect(html).toContain("img.decode().then(show, show)");
  }
});

test('project footer keeps the site-wide width and side padding used by the homepage', () => {
  const css = read('project.css');
  expect(css).not.toContain('.po-page + .home-footer');
  expect(read('project.html')).toContain('<footer class="site-footer home-footer">');
});
