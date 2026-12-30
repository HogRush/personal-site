import { test, expect } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, existsSync, writeFileSync, readFileSync, readdirSync, rmSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { withStaging } from '../scripts/build/lock.mjs';
import { checkIndex, checkPublicPath } from '../scripts/build/private-files.mjs';
import { verifyRelease } from '../scripts/release/retain.mjs';
import { readPages } from '../scripts/release/previous-pages.mjs';
import { cleanDeck, oldDeck, deckHash } from '../scripts/release/entries.mjs';
import { createPreviewServer } from '../scripts/preview/server.mjs';
import { digest, readRelease } from '../scripts/release/manifest.mjs';
import baseline from '../scripts/release/production-baseline.json';

const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = async run => {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-safety-'));
  try { await run(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('concurrent writers cannot share a stage or clean up the winning build', () => temporary(async dir => {
  const dest = join(dir, 'dist');
  mkdirSync(dest);
  writeFileSync(join(dest, 'marker'), 'old');
  await withStaging(dir, async stage => {
    writeFileSync(join(stage, 'marker'), 'new');
    await expect(withStaging(dir, () => { throw Error('unexpected second writer'); })).rejects.toThrow(/already in progress/);
    expect(existsSync(join(dir, '.site-build.lock', 'pid'))).toBe(true);
    expect(readFileSync(join(dest, 'marker'), 'utf8')).toBe('old');
  });
  expect(readFileSync(join(dest, 'marker'), 'utf8')).toBe('new');
  expect(readdirSync(dir)).toEqual(['dist']);
}));

test('interrupted swap recovers the previous directory even when the retry fails', () => temporary(async dir => {
  mkdirSync(join(dir, '.dist-previous'));
  writeFileSync(join(dir, '.dist-previous', 'keep'), 'old');
  await expect(withStaging(dir, stage => {
    writeFileSync(join(stage, 'partial'), 'partial');
    throw Error('render failed');
  })).rejects.toThrow('render failed');
  expect(readFileSync(join(dir, 'dist', 'keep'), 'utf8')).toBe('old');
  expect(readdirSync(dir)).toEqual(['dist']);
}));

test('ignore rules and index validation keep unpublished material out of builds', () => temporary(async dir => {
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  git('init', '--quiet');
  cpSync(join(root, '.gitignore'), join(dir, '.gitignore'));
  for (const path of ['drafts/blog/test.html', 'drafts/blog/test.json', 'private-originals/test.docx']) {
    expect(git('check-ignore', path).trim()).toBe(path);
  }
  mkdirSync(join(dir, 'drafts'));
  writeFileSync(join(dir, 'drafts', 'note.html'), 'fixture');
  expect(() => checkIndex(dir)).not.toThrow();
  git('add', '-f', '--', 'drafts/note.html');
  expect(() => checkIndex(dir)).toThrow(/Private document/);
  for (const name of ['assets/data.PDF', 'assets/a.XLSX', 'assets/drafts/t.html', 'pages/old.docx', 'archive/old.docx.bak', 'scripts/release/old-pages.json.gz', 'old.pdf.zip', 'post.html.gz']) {
    expect(() => checkPublicPath(name)).toThrow(/Private document/);
  }
  expect(() => checkPublicPath('assets/docs/pages/sample/p1.webp')).not.toThrow();
}));

test('published scripts, CSS, image bytes and older fingerprints cannot be silently overwritten', () => temporary(async dir => {
  const dist = join(root, 'dist');
  cpSync(dist, dir, { recursive: true });
  const current = readRelease(dir, 'local', baseline.versions);
  for (const name of baseline.immutable) {
    if (name === 'assets/readme-banner.gif') {
      expect(current.files[name]).toBeUndefined();
      expect(existsSync(join(root, 'docs/readme-banner.gif'))).toBe(true);
    } else if (name === oldDeck) {
      expect(current.files[name]).toBeUndefined();
      expect(current.files[cleanDeck]).toBe(deckHash);
    } else expect(current.files[name]).toBe(baseline.files[name]);
  }
  for (const name of ['styles.css', 'archive.js', baseline.immutable.find(p => p.endsWith('.webp')), 'assets/hog-v1/flight-e44dd2e80d60.js']) {
    const target = join(dir, name);
    writeFileSync(target, 'test mutation');
    expect(() => verifyRelease(dir)).toThrow(/Published asset|Fingerprint mismatch/);
    cpSync(join(dist, name), target);
  }
  rmSync(join(dir, 'assets/hog-v1/play-0b5143869e6a.js'));
  expect(() => verifyRelease(dir)).toThrow('Published asset missing');
}));

test('the old draw URL resolves to the exact reviewed script without the withdrawn preset', async () => {
  const dir = join(root, 'dist');
  const server = createPreviewServer(dir);
  try {
    const res = await fetch(new URL('/' + oldDeck + '?v=' + baseline.versions[oldDeck], server.url), { redirect: 'manual' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/javascript/);
    const text = await res.text();
    expect(digest(text)).toBe(deckHash);
    expect(text).not.toContain('a-snap-and-a-hello');
  } finally { server.stop(true); }
});

test('previous HTML must match the release, including when supplied offline', () => temporary(async dir => {
  const sample = '<!doctype html><title>previous</title>';
  const record = { files: { 'index.html': digest(sample), 'styles.css': 'unused' } };
  writeFileSync(join(dir, 'index.html'), sample);
  expect(readPages(dir, record)['index.html'].toString()).toBe(sample);
  writeFileSync(join(dir, 'index.html'), sample + ' ');
  expect(() => readPages(dir, record)).toThrow('Previous page differs');
  rmSync(join(dir, 'index.html'));
  expect(() => readPages(dir, record)).toThrow();
}));
