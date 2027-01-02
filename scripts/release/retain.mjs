import { digest as hash } from './manifest.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { entries, cleanDeck, oldDeck, deckHash } from './entries.mjs';
import baseline from './production-baseline.json';

const retained = fileURLToPath(new URL('./retained/', import.meta.url));
// Also preserve the previous, local-only preview while it is open in other tabs.
const priorFingerprints = {
  'assets/entries/perf-20270101/infinity-v1.js': 'ec2e30e11fa682a65817914df05f2cf2b97a14c2d60ab30bcb49ef8bb022d7d9',
  'assets/entries/perf-20270101/archive.js': 'edbe3b176eb75cb3245e93e13e1566ab179445d922f16f2d68a51aa0f9fa2d86',
  'assets/rift-v1/time-slip-20270101.js': '7b2737ae85a442fab552d5274215914b75a5e1bcaa467ae6cbe549a8915c82e4',
  'assets/hog-v1/sounds-20261229.js': 'cfebd40d3fd74d56d7110c0ceaed452025fbca49f7a20419c4c62bf2e1b7d686',
  'assets/hog-v1/play-entry-20270101.js': 'b967765c0fd4a549b828dd7497b7906e74b9066a4b86a1456362edc0a3bae189',
  'assets/hog-v1/play-07a33b3cdb2a.js': '07a33b3cdb2a6baf41bebb35790753e861a4a534593e65153245f01c2b8f23ca',
  'assets/hog-v1/flight-4db8610175d7.js': '4db8610175d7ae261262b0240a822be64bbae9bc9ff93225677e254ba1fa4b08',
  'assets/hog-v1/play-ffdc04bf570a.js': 'ffdc04bf570a9a503e2ff8ee62f8b5eb257577021cc3e2562783901207f7619b',
  'assets/entries/mobile-20261229/archive.js': '01c1c16412b26fa86de1c1d3c6e742c90f12cf124f204e98a37ec11b99cd411d',
  'assets/hog-v1/play-cf914003630e.js': 'cf914003630e063a8339a490b0e037f5b341ab9e5c2723ccc439e7a853c43b8f',
  'assets/hog-v1/play-entry-20261229b.js': 'cc94bf97fa05d6f162294f5e10f1cac89b3fcf17f6360ea135b7b516db7f5b6e',
  'assets/rift-v1/time-slip.js': '9bc9f2c0a4174178dd61b5420040f3e391e00109fd68af0c6164fcf3f056c919',
  'assets/rift-v1/rift-20261229d.js': 'f0a0f53a662ac9fd83c2cc76dc7d9c69a619f1efa27043bae509df29da01a47f',
  'assets/entries/rewind-20270101/infinity-v1.js': '2e6e1481a07464b7a1443e34399897b85e3dbe329078c0c30e4e86a35dfc7490',
  'assets/entries/ash-20270101/infinity-v1.js': '39854f9df495fd3c10848f3dcd80b55b047c39fe2780880e0dca586e0c10dbf4',
  'assets/entries/mobile-20261229/infinity-v1.js': 'edc271111cae4b520557c65028c820b4b514272037a19ee55ef6cd9b86b7a9c9',
  'assets/rift-v1/rift-20261229c.js': '2d5c463460d5152770c12c101048c1c694a87c52bc29eef40c919462dd56f106',
  'assets/entries/reader-20261229c/archive.js': 'a1d6224e68656e224c51a7d32377d239de6203d43cfd3258ad4bbd12d4727490',
  'assets/entries/20261229/thordata-enhance.css': 'def90e375efb713592c5f8295305757483bc68672e7786b2cbdb5ee0aab3c81c',
  'assets/entries/20261229/styles.css': '5ae641c09557711d9e967eb6fe5a71c7e0f45e8e45e59dda0588d04ce4af9e38',
  'assets/entries/reader-20261229b/archive.js': 'afbca9b127382866618960ff9d3eea7eb93e222014f3ff646f2dc503dd2cbf28',
  'assets/rift-v1/rift-worlds.js': '786fbbda3417d983774d75b40a14cc79fa19ae7ea73e22e3d5250d76471e9ea4',
  'assets/rift-v1/rift-20261229b.js': '149e52d45bd1bd7f01b342cdba3b446309268b669920b77b3c03052c70147762',
  'assets/entries/reader-20261229/archive.js': 'ea646837bfcbb9e937f55f584ba59fe34ff07b4b4b3f9dbd38f6c5c1fda1a365',
  'assets/entries/20261229/archive.js': '685e0adfe3d727e531ed9f5446cb91abec3b2cba2f177bc1e7e0922c6a0b6ab3',
  'assets/rift-v1/rift-20261229.js': '71860ce1197a3b66448bbe313ff3520c3af0b0bd9d840a0d2c9bcb69a398d1a5',
  'assets/hog-v1/play-entry-20261229.js': '4e6cedb90f60cc66d7f98358891a7922ebc9ddb6b07c66f281b3011c44af22d6',
  'assets/hog-v1/play-ec7cabc011b8.js': 'ec7cabc011b814803abb82269cf80912e3dfb135450da8e3697320be12edbc36',
  'assets/hog-v1/play-2e5da2876eb5.js': '2e5da2876eb5',
  'assets/hog-v1/flight-e44dd2e80d60.js': 'e44dd2e80d60',
  'assets/pilot/project-4ded99065f72.css': '4ded99065f72',
};
export const archived = new Set([
  ...Object.keys(entries), 'assets/hog-v1/play-0b5143869e6a.js', ...Object.keys(priorFingerprints),
]);

export function retainEntries(dir) {
  for (const [before, after] of Object.entries({ ...entries, [oldDeck]: cleanDeck })) {
    const target = join(dir, after);
    if (existsSync(target)) throw Error('Duplicate public path: ' + after);
    mkdirSync(dirname(target), { recursive: true });
    renameSync(join(dir, before), target);
  }
  // New project pages point at the current fingerprint. Old HTML may still
  // request the bare stylesheets, which were also cached as immutable.
  for (const page of ['project', 'product']) {
    const name = page + '.css';
    const published = page + '-' + baseline.files[name].slice(0, 12) + '.css';
    copyFileSync(join(dir, 'assets/pilot', published), join(dir, name));
  }
  for (const name of archived) {
    const bytes = gunzipSync(readFileSync(join(retained, name + '.gz')));
    const expected = priorFingerprints[name] || baseline.files[name];
    const target = join(dir, name);
    if (!hash(bytes).startsWith(expected)) throw Error('Retained asset changed: ' + name);
    if (existsSync(target) && !readFileSync(target).equals(bytes)) throw Error('Cannot replace retained URL: ' + name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
}

// Validate against the separately recorded release, even in manifest-update
// mode. An unchanged pathname on a static host must keep its exact bytes.
export function verifyRelease(dir, release = baseline) {
  for (const name of release.immutable) {
    // This README-only image was never a site dependency. It now lives in docs/.
    if (name === 'assets/readme-banner.gif' && !existsSync(join(dir, name))) continue;
    if (name === oldDeck && release.files[name] === baseline.files[oldDeck]) {
      const rule = '/' + oldDeck + ' /' + cleanDeck + ' 200';
      if (existsSync(join(dir, name)) || hash(readFileSync(join(dir, cleanDeck))) !== deckHash ||
          !readFileSync(join(dir, '_redirects'), 'utf8').split('\n').includes(rule)) {
        throw Error('Withdrawn card or changed compatibility script');
      }
      continue;
    }
    const expected = release.files[name];
    const path = join(dir, name);
    if (!existsSync(path) || hash(readFileSync(path)) !== expected) {
      throw Error('Published asset missing or modified. Retain its bytes and publish a new filename: ' + name);
    }
  }
  for (const name of readdirSync(dir, { recursive: true })) {
    const token = name.match(/-([0-9a-f]{12})\.(?:css|js)$/)?.[1];
    if (token && !hash(readFileSync(join(dir, name))).startsWith(token)) throw Error('Fingerprint mismatch: ' + name);
  }
  for (const [name, prefix] of Object.entries(priorFingerprints)) {
    if (!hash(readFileSync(join(dir, name))).startsWith(prefix)) throw Error('Previous fingerprint lost: ' + name);
  }
}
