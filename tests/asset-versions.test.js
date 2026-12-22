import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const manifestPath = fileURLToPath(new URL('./asset-versions.json', import.meta.url));
const files = readdirSync(root, { recursive: true })
  .map(path => path.split('\\').join('/'))
  .filter(path => statSync(join(root, path)).isFile());
const fileSet = new Set(files);
const sha = path => createHash('sha256').update(readFileSync(join(root, path))).digest('hex');
// play-<hash>.js and flight-<hash>.js carry their content hash in the filename.
const generated = /^assets\/hog-v1\/(?:play|flight)-[0-9a-f]{12}\.js$/;
const reference = /(?<![A-Za-z0-9_:/-])(\/?[A-Za-z0-9_./-]+\.(?:js|css|svg|webp|png|jpe?g|gif|ico|woff2?|mp3|mp4|json|txt|zip))\?v=([A-Za-z0-9_.-]+)/g;

const references = new Map();
for (const file of files) {
  if (!/\.(html|css|js)$/.test(file)) continue;
  const text = readFileSync(join(root, file), 'utf8');
  for (const match of text.matchAll(reference)) {
    const raw = match[1];
    const target = raw.startsWith('/')
      ? posix.normalize(raw.slice(1))
      : posix.normalize(posix.join(posix.dirname(file), raw));
    if (!fileSet.has(target) || generated.test(target)) continue;
    if (!references.has(target)) references.set(target, new Set());
    references.get(target).add(match[2]);
  }
}

const current = {};
const problems = [];
for (const target of [...references.keys()].sort()) {
  const versions = [...references.get(target)];
  if (versions.length !== 1) {
    problems.push(`${target}: multiple versions referenced (${versions.join(', ')})`);
    continue;
  }
  current[target] = { version: versions[0], sha256: sha(target) };
}

if (process.env.UPDATE_ASSET_VERSIONS === '1') {
  writeFileSync(manifestPath, JSON.stringify(current, null, 2) + '\n');
}

if (existsSync(manifestPath)) {
  const expected = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const [target, entry] of Object.entries(current)) {
    const saved = expected[target];
    if (!saved) {
      problems.push(`${target}: add to tests/asset-versions.json`);
      continue;
    }
    if (saved.version !== entry.version) {
      problems.push(`${target}: reference uses ?v=${entry.version}, manifest records ?v=${saved.version}`);
    }
    if (saved.sha256 !== entry.sha256) {
      problems.push(`${target}: content changed without bumping ?v=${entry.version}; bump the URL version and rerun with UPDATE_ASSET_VERSIONS=1`);
    }
  }
  for (const target of Object.keys(expected)) {
    if (!current[target]) problems.push(`${target}: manifest entry is no longer referenced; remove it`);
  }
}

test('every immutable asset changes its own URL version when its bytes change', () => {
  expect(problems).toEqual([]);
  expect(Object.keys(current).length).toBeGreaterThan(20);
});
