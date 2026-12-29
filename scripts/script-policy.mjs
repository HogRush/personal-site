import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Hash the actual inline bytes after layout expansion and fingerprinting.
// Report only. Keep the enforced policy unchanged until browser reports are reviewed.
export function scriptPolicy(dir) {
  const hashes = new Set();
  for (const name of readdirSync(dir, { recursive: true }).sort()) {
    if (!name.endsWith('.html')) continue;
    const html = readFileSync(join(dir, name), 'utf8');
    for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      if (/\bsrc\s*=/i.test(attrs)) continue;
      const digest = createHash('sha256').update(body.replace(/\r\n?/g, '\n')).digest('base64');
      hashes.add("'sha256-" + digest + "'");
    }
    if (/<[a-z][^>]*\son[a-z]+\s*=/i.test(html)) throw Error('Inline event handler in ' + name);
  }
  if (!hashes.size) throw Error('Missing bootstrap scripts');
  return "script-src 'self' " + [...hashes].sort().join(' ') + "; script-src-attr 'none'";
}

export function addScriptPolicy(dir) {
  const path = join(dir, '_headers');
  const source = readFileSync(path, 'utf8');
  const header = '  Content-Security-Policy-Report-Only: ' + scriptPolicy(dir) + '; report-to hogrush';
  if (header.length > 2000) throw Error('Script policy exceeds Pages header line limit');
  if (!source.includes('\n/*\n')) throw Error('Missing site-wide headers');
  writeFileSync(path, source.replace('\n/*\n', '\n/*\n' + header + '\n'));
}
