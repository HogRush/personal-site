import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function readRelease(dir, commit, versions) {
  const files = {};
  const headers = readFileSync(join(dir, '_headers'), 'utf8');
  const longLived = new Set([...headers.matchAll(/^\/(\S+)\n {2}Cache-Control: [^\n]*immutable/gm)].map(m => m[1]));
  const immutable = [];
  for (const path of readdirSync(dir, { recursive: true }).sort()) {
    const file = join(dir, path);
    const stat = lstatSync(file);
    if (stat.isDirectory()) continue;
    if (!stat.isFile()) throw Error('Unexpected file type: ' + path);
    const name = path.replaceAll('\\', '/');
    files[name] = digest(readFileSync(file));
    if (longLived.has(name) || Object.hasOwn(versions, name) ||
        (longLived.has('assets/*') && name.startsWith('assets/') && !/^assets\/(docs\/pages|downloads)\//.test(name))) {
      immutable.push(name);
    }
  }
  return { commit, files, versions, immutable };
}
