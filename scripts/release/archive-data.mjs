import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { digest } from './manifest.mjs';
import baseline from './production-baseline.json';

const original = 'archive-data.js';
const originalHash = baseline.files[original];
const originalUrl = '/' + original + '?v=' + baseline.versions[original];

function archiveUrl(hash) {
  const token = hash.slice(0, 12);
  return hash === originalHash ? originalUrl : `/assets/archive-data-${token}.js?v=${token}`;
}

function entry(html) {
  const tags = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']*\barchive-data(?:-[\da-f]+)?\.js[^"']*)["'][^>]*>/gi)];
  if (tags.length !== 1) throw Error('Expected exactly one archive data script');
  return tags[0][1];
}

// A data-only edit gets a new URL without invalidating a cached reader.
export function fingerprintArchiveData(dir) {
  const path = join(dir, original);
  const bytes = readFileSync(path);
  const page = join(dir, 'archive.html');
  const html = readFileSync(page, 'utf8');
  if (entry(html) !== originalUrl) throw Error('Unexpected archive data template URL');
  const url = archiveUrl(digest(bytes));
  if (url === originalUrl) return;
  const retained = gunzipSync(readFileSync(new URL('./retained/archive-data.js.gz', import.meta.url)));
  if (digest(retained) !== originalHash) throw Error('Incorrect retained archive data');
  writeFileSync(join(dir, url.slice(1).split('?')[0]), bytes, { flag: 'wx' });
  writeFileSync(path, retained);
  writeFileSync(page, html.replace(originalUrl, url));
}

export function verifyArchiveData(dir, expectedHash) {
  if (digest(readFileSync(join(dir, original))) !== originalHash) throw Error('Published archive data changed');
  const url = entry(readFileSync(join(dir, 'archive.html'), 'utf8'));
  if (url !== archiveUrl(expectedHash)) throw Error('Archive data URL does not match source');
  const path = url.slice(1).split('?')[0];
  if (digest(readFileSync(join(dir, path))) !== expectedHash) throw Error('Archive data content differs from source');
  return path;
}

export function archiveDataPath(dir) {
  return entry(readFileSync(join(dir, 'archive.html'), 'utf8')).split('?')[0];
}
