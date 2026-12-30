import { test, expect } from 'bun:test';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seal, verifySnapshot } from '../scripts/release/gate.mjs';
import { digest, readRelease } from '../scripts/release/manifest.mjs';
import { scriptPolicy } from '../scripts/build/script-policy.mjs';
import { createPreviewServer } from '../scripts/preview/server.mjs';
import baseline from '../scripts/release/production-baseline.json';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const read = name => readFileSync(join(dist, name), 'utf8');

test('a candidate is tied to one commit, exact file set and bytes, even for unversioned HTML', () => {
  const temp = mkdtempSync(join(tmpdir(), 'hogrush-verification-'));
  try {
    const source = join(temp, 'build');
    cpSync(dist, source, { recursive: true });
    const manifest = readRelease(source, 'fixture', {});
    expect(() => verifySnapshot(source, manifest, 'different')).toThrow('commit mismatch');
    const published = join(temp, 'snapshots');
    const dest = seal(published, source, manifest, { commit: 'fixture' });
    writeFileSync(join(source, 'index.html'), 'tamper');
    expect(() => verifySnapshot(source, manifest, 'fixture')).toThrow('Artifact changed');
    const replacement = readRelease(source, 'fixture', {});
    expect(() => seal(published, source, replacement, {})).toThrow('Conflicting snapshot');
    expect(readFileSync(join(dest, 'dist/index.html'), 'utf8')).toEqual(read('index.html'));
    writeFileSync(join(source, 'index.html'), read('index.html'));
    writeFileSync(join(source, 'extra.txt'), 'unexpected');
    expect(() => verifySnapshot(source, manifest, 'fixture')).toThrow('Artifact changed');
    rmSync(join(source, 'extra.txt'));
    rmSync(join(source, '404.html'));
    expect(() => verifySnapshot(source, manifest, 'fixture')).toThrow('Artifact changed');
    expect(() => verifySnapshot(join(dest, 'dist'), manifest, 'fixture')).not.toThrow();
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('the report-only script policy matches rendered scripts and does not relax style or script execution', () => {
  const headers = read('_headers');
  const policy = scriptPolicy(dist);
  expect(headers).toContain('Content-Security-Policy-Report-Only: ' + policy);
  expect(policy).not.toMatch(/unsafe-inline|unsafe-eval/);
  expect(policy).toContain("script-src-attr 'none'");
  expect(Math.max(...headers.split('\n').map(line => line.length))).toBeLessThanOrEqual(2000);
  expect(read('index.html')).toContain('data-async-style');
  expect(read('index.html')).toContain('data-home-entry');
  for (const page of ['project.html', 'work.html']) {
    expect(read(page)).not.toContain('noto-serif-sc-serif-400.woff2');
  }
});

test('vendor source and license match the inventory, README artwork stays repository-only', () => {
  expect(existsSync(join(dist, 'assets/readme-banner.gif'))).toBe(false);
  expect(digest(readFileSync(join(root, 'docs/readme-banner.gif')))).toEqual(baseline.files['assets/readme-banner.gif']);
  const inventory = JSON.parse(readFileSync(join(root, 'docs/vendor.json'), 'utf8'));
  expect(digest(readFileSync(join(root, inventory.source)))).toBe(inventory.sha256);
  expect(read(inventory.license)).toContain('The MIT License');
  expect(read(inventory.output)).toContain('"160"');
  expect(digest(read(inventory.output))).toBe(inventory.builtSha256);
});

test('preview resolves redirect queries, headers and actual 404s using generated Pages rules', async () => {
  const server = createPreviewServer(dist);
  const request = path => fetch(new URL(path, server.url), { redirect: 'manual' });
  try {
    for (const path of ['/assets/compass-v1/three.js', '/assets/thordata-visor/three.js']) {
      const result = await request(path + '?v=old');
      expect(result.status).toBe(302);
      expect(result.headers.get('location')).toMatch(/^\/assets\/vendor\/three-[0-9a-f]{12}\.js\?v=old$/);
      expect(result.headers.get('cache-control')).toContain('immutable');
    }
    expect((await request('/visor?old=1')).headers.get('location')).toBe('/work/thordata?visor=1');
    expect((await request('/404')).status).toBe(200);
    const missing = await request('/not-found-preview-404');
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe('no-store');
    expect(await missing.text()).toBe(read('404.html'));
    const archive = await request('/archive/reading?from=legacy');
    expect(archive.headers.get('content-security-policy-report-only')).toContain(scriptPolicy(dist));
    expect(await archive.text()).toBe(read('archive.html'));
  } finally { server.stop(true); }
});
