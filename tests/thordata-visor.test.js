import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const read = path => readFileSync(new URL(path, dist), 'utf8');
const has = path => existsSync(fileURLToPath(new URL(path, dist)));
const version = '20261229-intent1';
const identityVersion = '20261223-visor3';

test('Thordata case page ships the visor as a lazy, single-unlock enhancement', () => {
  const html = read('work/thordata.html');
  expect(html).not.toContain('thordata-preview');
  expect(html).not.toContain('贾维斯面板待优化');
  expect(html).not.toContain('name="robots" content="noindex');
  expect(html).toContain('hogrush.thordata.refine.v2.unlocked');
  expect(html).toContain('/assets/entries/mobile-20261229/thordata-visor.css?v=464f67da2f5e');
  expect(html).toContain('<link rel="preload" as="script" href="/assets/entries/20261229/thordata-visor-boot.js?v=' + version + '" />');
  expect(html).toContain('<div class="scan-slot">');
  expect(html).toContain('id="visorControls"');
  expect(html).toContain('解锁数据');
  const boot = html.indexOf('/assets/entries/20261229/thordata-visor-boot.js?v=' + version + '"');
  const deferred = html.indexOf('/script.js?v=');
  expect(boot).toBeGreaterThan(0);
  expect(boot).toBeLessThan(deferred);
  expect(html).not.toContain('/work/thordata-visor.js?v=' + version + '"');
  // The existing document viewer / counter scripts stay wired.
  expect(html).toContain('/assets/entries/mobile-20261229/thordata-docs.js?v=d0121a122c61');
  expect(readFileSync(new URL('../src/pages/work/thordata/thordata-docs.js', import.meta.url), 'utf8')).toContain("var PAGES_V = '20261226-docs1'");
  expect(html).toContain('/work/thordata-enhance.js?v=20261217-ench1');
  expect(html).toContain('/assets/entries/mobile-20261229/thordata-enhance.css?v=a752b94f545d');
  expect(html).toContain('/assets/entries/20261229/thordata.js?v=20261229-case1');
});

test('a short /visor redirect re-arms the locked visor for repeat testing', () => {
  expect(read('_redirects')).toContain('/visor /work/thordata?visor=1 302');
});

test('a replay URL re-arms the locked visor even after the unlock was remembered', () => {
  const html = read('work/thordata.html');
  expect(html).toContain("params.get('once') === '1'");
  expect(html).toContain("params.get('visor') === '1'");
  expect(html).toContain('localStorage.removeItem(key)');
  expect(html).toContain('sessionStorage.removeItem(key)');
  expect(html).toContain('if (replay) return false;');
});

test('the visor boot script masks first and loads the WebGL module only on intent', () => {
  const boot = read('assets/entries/20261229/thordata-visor-boot.js');
  expect(boot).toContain('prefers-reduced-motion');
  expect(boot).toContain("import(FX_URL)");
  expect(boot).toContain('openAll');
  expect(boot).not.toContain('schedulePrefetch');
  expect(boot).toContain('visor load timed out');
  expect(boot).not.toContain('thordata-preview');
  const fx = read('work/thordata-visor.js');
  expect(fx).toContain('thordata-identity.js?v=' + identityVersion);
  expect(fx).toMatch(/\/assets\/vendor\/three-[a-f0-9]{12}\.js/);
  expect(fx).not.toContain('thordata-preview');
  expect(fx).not.toContain('repeatPreview');
  expect(fx).toContain('startVisor');
  const identity = read('work/thordata-identity.js');
  expect(identity).toContain('export function projectReader');
  expect(identity).toContain('measure(');
});

test('visor unlock memory is per-tab so every new incognito window replays once', () => {
  const html = read('work/thordata.html');
  expect(html).not.toContain("localStorage.getItem(key)");
  const boot = read('assets/entries/20261229/thordata-visor-boot.js');
  expect(boot).toContain('sessionStorage.getItem(key)');
  expect(boot).not.toContain('localStorage.getItem');
  expect(boot).not.toContain('localStorage.setItem');
  const fx = read('work/thordata-visor.js');
  expect(fx).toContain('sessionStorage.getItem(scanKey)');
  expect(fx).not.toContain('localStorage.getItem');
  expect(fx).not.toContain('localStorage.setItem');
});

test('the central project readout HUD exits with the surrounding HUD', () => {
  const identity = read('work/thordata-identity.js');
  expect(identity).toContain('fade=1-smooth((t-3.7)/0.55)');
  expect(identity).toContain('if(t<0.42||t>4.3)');
  expect(identity).not.toContain('smooth((t-3.06)/0.42)');
});

test('the visor stylesheet keeps descendant selectors intact after CSS minification', () => {
  const css = read('assets/entries/mobile-20261229/thordata-visor.css');
  expect(css).toMatch(/\[data-optics=locked\] \*?:is\(/);
  expect(css).toContain('html[data-optics=locked] #visorControls{display:flex}');
  expect(css).not.toMatch(/\[data-optics=locked\]:is\(/);
  expect(css).not.toContain('thordata-preview');
  // The controls stay hidden for returning readers (open state) and without JS.
  expect(css).toMatch(/#visorControls\{[^}]*display:none/);
});

test('visor assets ship locally with immutable caching and compressed audio', () => {
  for (const file of [
    'assets/entries/mobile-20261229/thordata-visor.css', 'work/thordata-visor-boot.js', 'work/thordata-visor.js', 'work/thordata-identity.js',
    'assets/vendor/LICENSE-three', 'assets/thordata-visor/readhead.mp3',
    'assets/thordata-visor/visor-lock.mp3', 'assets/thordata-visor/voice-release.mp3',
    'assets/thordata-visor/scan-sources.txt', 'assets/thordata-visor/LICENSE-three',
  ]) expect(has(file)).toBe(true);
  const headers = read('_headers');
  for (const path of ['/work/thordata-visor.css', '/work/thordata-visor-boot.js', '/work/thordata-visor.js', '/work/thordata-identity.js']) {
    expect(headers).toContain(path + '\n  Cache-Control: public, max-age=31536000, immutable');
  }
  for (const file of ['readhead.mp3', 'visor-lock.mp3', 'voice-release.mp3']) {
    expect(read('assets/thordata-visor/' + file).length).toBeGreaterThan(5000);
  }
  expect(has('assets/thordata-visor/readhead.wav')).toBe(false);
});
