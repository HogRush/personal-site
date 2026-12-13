import { copyFileSync, lstatSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'src');
const output = join(root, 'dist');

// Map source folders to existing public URLs. More specific rules come first.
const routes = [
  ['pages/blog/articles/', 'blog/'],
  ['pages/work/thordata/', 'work/'],
  ['assets/icons/', ''],
  ['assets/branding/', 'assets/'],
  ['assets/', 'assets/'],
  ['effects/home/', 'assets/'],
  ['effects/infinity/', 'assets/'],
  ['effects/rift/', 'assets/rift-v1/'],
  ['effects/zero-minute/', 'assets/zero-minute-v1/'],
  ['shared/', ''],
];

function destination(path) {
  for (const [prefix, url] of routes) {
    if (path.startsWith(prefix)) return url + path.slice(prefix.length);
  }
  if (/^(pages|config)\/[^/]+\/[^/]+$/.test(path)) return posix.basename(path);
  throw new Error('Missing URL rule for ' + path);
}

const files = new Map();
for (const entry of readdirSync(source, { recursive: true })) {
  const path = entry.split(sep).join('/');
  if (path.split('/').some(part => part.startsWith('.'))) continue;
  const urlPath = join(source, path);
  const stat = lstatSync(urlPath);
  if (!stat.isFile()) continue;
  // Publish rendered case pages only. Removing a link does not remove a file.
  if (path.startsWith('assets/docs/') && !/^assets\/docs\/pages\/[^/]+\/p\d+\.webp$/.test(path)) {
    throw new Error('Unexpected case-study document: ' + path);
  }
  const target = destination(path);
  if (files.has(target)) throw new Error('Duplicate output path: ' + target);
  files.set(target, urlPath);
}
for (const required of ['index.html', '404.html', '_headers', '_redirects', '_routes.json', '_worker.js']) {
  if (!files.has(required)) throw new Error('Missing ' + required);
}
rmSync(output, {recursive: true, force: true});
for (const [path, input] of files) {
  const target = join(output, path);
  mkdirSync(dirname(target), {recursive: true});
  copyFileSync(input, target);
}
console.log('Built ' + files.size + ' files in dist/');
