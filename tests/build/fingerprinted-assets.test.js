import { distURL as dist, srcURL } from '../paths.mjs';
import { minifyCss } from '../../scripts/build/minify-css.mjs';
import baseline from '../../scripts/release/production-baseline.json';
import { test, expect } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, dist));
const text = path => read(path).toString('utf8');
const hash = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

function verify(url) {
  const match = /-([a-f0-9]{12})\.(?:css|js)$/.exec(url);
  expect(match).not.toBeNull();
  expect(match[1]).toBe(hash(read(url.slice(1))));
}

test('project and product use deterministic content URLs without changing legacy files', () => {
  for (const page of ['project', 'product']) {
    const html = text(page + '.html');
    for (const ext of ['css', 'js']) {
      const matches = html.match(new RegExp(`/assets/pilot/${page}-[a-f0-9]{12}\\.${ext}`, 'g')) ?? [];
      expect(matches).toHaveLength(1);
      verify(matches[0]);
      const name = page + '.' + ext;
      const asset = matches[0].slice(1);
      if (ext === 'css') {
        const source = readFileSync(new URL('pages/' + page + '/' + name, srcURL), 'utf8');
        expect(text(asset)).toBe(minifyCss(source, name));
        expect(createHash('sha256').update(read(name)).digest('hex')).toBe(baseline.files[name]);
      } else {
        expect(read(asset).equals(read(name))).toBe(true);
      }
    }
    expect(html).not.toContain('@@ASSET:');
  }
});

test('the first fingerprinted URLs remain available for cached HTML after later clean builds', () => {
  for (const url of [
    '/assets/pilot/project-42fb5521174f.css',
    '/assets/pilot/project-2a8e6bf89f99.js',
    '/assets/pilot/product-388437da2e1c.css',
    '/assets/pilot/product-eccc463dbf3e.js',
    '/assets/vendor/three-74a8fe410d55.js',
  ]) {
    expect(existsSync(new URL(url.slice(1), dist))).toBe(true);
    verify(url);
  }
});

test('compass, visor and module preload use the same single Three.js file', () => {
  const files = readdirSync(dist, { recursive: true }).filter(path => /(?:^|\/)three(?:-[a-f0-9]{12})?\.js$/.test(path));
  expect(files).toHaveLength(1);
  const url = '/' + files[0];
  expect(url).toMatch(/^\/assets\/vendor\/three-/);
  verify(url);
  expect(text(files[0])).toContain('REVISION');
  for (const file of ['cord.js', 'model.js', 'studio.js', 'cord-20270101.js', 'model-20270101.js', 'studio-20270101.js']) expect(text('assets/compass-v1/' + file)).toContain(url);
  expect(text('work/thordata-visor.js')).toContain(url);
  expect(text('assets/entries/20261229/thordata-visor-boot.js')).toContain(url);
  for (const old of ['/assets/compass-v1/three.js', '/assets/thordata-visor/three.js']) {
    expect(existsSync(new URL(old.slice(1), dist))).toBe(false);
    expect(text('_redirects')).toContain(`${old} ${url} 302`);
  }
  expect(text('assets/vendor/LICENSE-three')).toContain('three.js authors');
});
