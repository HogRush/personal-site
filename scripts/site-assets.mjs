import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, extname, basename, join } from 'node:path';

const vendorSource = 'assets/vendor/three.js';
const outputs = {
  'project.css': 'assets/pilot',
  'project.js': 'assets/pilot',
  'product.css': 'assets/pilot',
  'product.js': 'assets/pilot',
  [vendorSource]: 'assets/vendor',
};
function verifyRetained(files, compile) {
  const retained = [...files.keys()].filter(path => /^assets\/(?:pilot\/(?:project|product)-[a-f0-9]{12}\.(?:css|js)|vendor\/three-[a-f0-9]{12}\.js)$/.test(path));
  for (const path of retained) {
    const bytes = compile(path, readFileSync(files.get(path), 'utf8'));
    const hash = Bun.SHA256.hash(bytes, 'hex').slice(0, 12);
    if (!path.includes('-' + hash + '.')) throw new Error('Retained asset hash mismatch: ' + path);
  }
  return retained;
}

const references = {
  'project.html': { 'project.css': 1, 'project.js': 1 },
  'product.html': { 'product.css': 1, 'product.js': 1 },
  'assets/compass-v1/cord.js': { [vendorSource]: 1 },
  'assets/compass-v1/model.js': { [vendorSource]: 1 },
  'assets/compass-v1/studio.js': { [vendorSource]: 1 },
  'work/thordata-visor.js': { [vendorSource]: 1 },
  'work/thordata-visor-boot.js': { [vendorSource]: 1 },
};

export function fingerprintAssets(files, output, compile) {
  const urls = new Map();
  const compiled = new Map();
  const retained = verifyRetained(files, compile);
  for (const [asset, directory] of Object.entries(outputs)) {
    if (!files.has(asset)) throw new Error('Missing fingerprint source: ' + asset);
    const input = readFileSync(files.get(asset), 'utf8');
    if (input.includes('@@ASSET:')) throw new Error('Nested fingerprint source: ' + asset);
    const bytes = compile(asset, input);
    const hash = Bun.SHA256.hash(bytes, 'hex').slice(0, 12);
    const ext = extname(asset);
    const path = `${directory}/${basename(asset, ext)}-${hash}${ext}`;
    if (files.has(path) && !retained.includes(path)) throw new Error('Duplicate fingerprint path: ' + path);
    if (!retained.includes(path)) {
      const dest = join(output, path);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, bytes, 'utf8');
    }
    urls.set(asset, '/' + path);
    compiled.set(asset, bytes);
  }
  for (const page of Object.keys(references)) {
    if (!files.has(page)) throw new Error('Missing asset consumer: ' + page);
  }
  return {
    compiled,
    retained,
    isVendorSource: path => path === vendorSource || retained.includes(path),
    rewrite(file, text) {
      const expected = Object.hasOwn(references, file) ? references[file] : {};
      const counts = new Map();
      const result = text.replace(/@@ASSET:([a-z0-9./-]+)@@/g, (_, asset) => {
        if (!Object.hasOwn(expected, asset)) throw new Error(file + ': unexpected fingerprint ' + asset);
        counts.set(asset, (counts.get(asset) ?? 0) + 1);
        return urls.get(asset);
      });
      if (result.includes('@@ASSET:')) throw new Error(file + ': malformed fingerprint token');
      for (const [asset, count] of Object.entries(expected)) {
        if (counts.get(asset) !== count) throw new Error(`${file}: expected ${count} reference(s) to ${asset}`);
      }
      return result;
    },
    appendLegacyRedirects() {
      const legacy = ['/assets/compass-v1/three.js', '/assets/thordata-visor/three.js'];
      const rules = legacy.map(path => `${path} ${urls.get(vendorSource)} 302`);
      appendFileSync(join(output, '_redirects'), '\n# Old effect modules can still reach the shared Three.js.\n' + rules.join('\n') + '\n');
    },
    // Four pilot aliases are additional files; the vendor output replaces its source URL.
    additionalFiles: compiled.size - 1,
  };
}
