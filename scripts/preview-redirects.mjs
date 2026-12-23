import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const legacyThree = new Set(['/assets/compass-v1/three.js', '/assets/thordata-visor/three.js']);

export function previewRedirects(root) {
  const redirects = new Map();
  for (const line of readFileSync(join(root, '_redirects'), 'utf8').split('\n')) {
    const [from, to, status] = line.trim().split(/\s+/);
    if (from === '/visor' && to === '/work/thordata?visor=1' && status === '302' ||
        legacyThree.has(from) && /^\/assets\/vendor\/three-[a-f0-9]{12}\.js$/.test(to) && status === '302') {
      redirects.set(from, to);
    }
  }
  return redirects;
}
