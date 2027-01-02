import { fingerprintArchiveData } from './release/archive-data.mjs';
import { addScriptPolicy } from './build/script-policy.mjs';
import { checkIndex, checkPublicPath } from './build/private-files.mjs';
import { withStaging } from './build/lock.mjs';
import { entries } from './release/entries.mjs';
import { retainEntries, verifyRelease } from './release/retain.mjs';
import { copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minifyCss } from './build/minify-css.mjs';
import { assembleShared, isBuildSource, renderPage } from './build/site-sources.mjs';
import { effectDestination } from './build/effects.mjs';
import { pages } from './build/pages.mjs';
import { fingerprintAssets } from './build/site-assets.mjs';
import { validateArchiveData } from './data/archive.mjs';
import { validateBlogData } from './data/blog.mjs';
import { createProjectAdapter } from './data/projects.mjs';
import { renderProjectMarkup } from './data/project-render.mjs';

const jsTranspiler = new Bun.Transpiler({
  loader: 'js',
  minifyWhitespace: true,
  deadCodeElimination: false,
});

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'src');

// Map source folders to existing public URLs. More specific rules come first.
const routes = [
  ['pages/blog/articles/', 'blog/'],
  ['assets/icons/', ''],
  ['assets/branding/', 'assets/'],
  ['assets/', 'assets/'],
  ['shared/', ''],
];

function destination(path) {
  for (const [prefix, url] of routes) {
    if (path.startsWith(prefix)) return url + path.slice(prefix.length);
  }
  if (path.startsWith('effects/')) return effectDestination(path.slice('effects/'.length));
  if (path.startsWith('pages/')) return pages.destination(path.slice('pages/'.length));
  if (/^config\/[^/]+\/[^/]+$/.test(path)) return posix.basename(path);
  throw new Error('Missing URL rule for ' + path);
}

checkIndex(root);
const files = new Map();
for (const entry of readdirSync(source, { recursive: true })) {
  const path = entry.split(sep).join('/');
  if (isBuildSource(path) || path.split('/').some(part => part.startsWith('.'))) continue;
  const urlPath = join(source, path);
  const stat = lstatSync(urlPath);
  if (!stat.isFile()) continue;
  checkPublicPath(path);
  // Publish rendered case pages only. Removing a link does not remove a file.
  if (path.startsWith('assets/docs/') && !/^assets\/docs\/pages\/[^/]+\/p\d+\.webp$/.test(path)) {
    throw new Error('Unexpected case-study document: ' + path);
  }
  const target = destination(path);
  if (files.has(target)) throw new Error('Duplicate output path: ' + target);
  files.set(target, urlPath);
}
for (const required of [...pages.files, '_headers', '_redirects', '_routes.json', '_worker.js']) {
  if (!files.has(required)) throw new Error('Missing ' + required);
}
validateArchiveData();
validateBlogData();
const projectAdapter = createProjectAdapter();
// Preserve a single classic, deferred archive entry with no extra network round trip.
async function bundleReader(input) {
  const result = await Bun.build({
    entrypoints: [input], target: 'browser', format: 'iife', minify: { whitespace: true },
  });
  if (!result.success || result.outputs.length !== 1) throw new AggregateError(result.logs, 'Archive bundle failed');
  return result.outputs[0].text();
}

export async function buildSite({ preview = false } = {}) {
  const location = preview ? join(root, '.preview') : root;
  mkdirSync(location, { recursive: true });
  let summary;
  await withStaging(location, async staging => {
    const compile = (path, text) => path.endsWith('.css') ? minifyCss(text, path) : jsTranspiler.transformSync(text);
    const fingerprints = fingerprintAssets(files, staging, compile);
    let rawBytes = 0;
    let minBytes = 0;
    for (const [path, input] of files) {
      const target = join(staging, path);
      mkdirSync(dirname(target), {recursive: true});
      if (fingerprints.retained.includes(path)) {
        copyFileSync(input, target);
        continue;
      }
      if (path.endsWith('.css') || (path.endsWith('.js') && path !== '_worker.js')) {
        const src = path === 'styles.css' || path === 'script.js' ? assembleShared(path) : readFileSync(input, 'utf8');
        const code = fingerprints.rewrite(path, src);
        const min = path === 'archive.js' ? await bundleReader(input)
          : fingerprints.compiled.get(path) ?? compile(path, code);
        rawBytes += Buffer.byteLength(src);
        minBytes += Buffer.byteLength(min);
        if (!fingerprints.isVendorSource(path)) writeFileSync(target, min, 'utf8');
      } else if (path.endsWith('.html')) {
        const html = readFileSync(input, 'utf8');
        const rendered = fingerprints.rewrite(path, renderProjectMarkup(renderPage(html, path), path, projectAdapter));
        if (rendered === html) copyFileSync(input, target);
        else writeFileSync(target, rendered, 'utf8');
      } else {
        copyFileSync(input, target);
      }
    }
    const extras = 'assets/entries/perf-20270101/home.js';
    if (files.has(extras)) throw Error('Duplicate public path: ' + extras);
    const controls = assembleShared('home.js');
    const compiled = compile(extras, controls);
    mkdirSync(dirname(join(staging, extras)), { recursive: true });
    writeFileSync(join(staging, extras), compiled);
    rawBytes += Buffer.byteLength(controls);
    minBytes += Buffer.byteLength(compiled);
    fingerprints.appendLegacyRedirects();

    // A single content-addressed entry prevents mixed module versions while
    // different edges are still serving the previous deployment.
    const hogDir = 'assets/hog-v1/';
    const bundle = await Bun.build({
      entrypoints: [files.get(hogDir + 'play.js')],
      plugins: [{
        name: 'local-versioned-imports',
        setup(build) {
          build.onResolve({ filter: /^\.\/[^/]+\.js\?v=/ }, ({ path, resolveDir }) => ({
            path: join(resolveDir, path.split('?')[0]),
          }));
        },
      }],
      target: 'browser',
      format: 'esm',
      // Only shorten local names in this isolated module. Keep classic
      // scripts and their cross-file globals on the existing compiler.
      minify: { whitespace: true, identifiers: true },
    });
    if (!bundle.success || bundle.outputs.length !== 1) throw new AggregateError(bundle.logs, 'HogRush bundle failed');
    function versionedScript(name, code) {
      const hash = Bun.SHA256.hash(code, 'hex').slice(0, 12);
      const file = hogDir + name + '-' + hash + '.js';
      writeFileSync(join(staging, file), code);
      return '/' + file + '?v=' + hash;
    }
    const play = versionedScript('play', await bundle.outputs[0].text());
    const flight = versionedScript('flight', readFileSync(join(staging, hogDir + 'flight.js'), 'utf8'));

    // Inline in place, before retainEntries moves the compiled files to public URLs.
    const sources = new Map(Object.entries(entries).map(([source, url]) => [url, source]));
    const home = join(staging, 'index.html');
    const html = readFileSync(home, 'utf8').replace(
      /<link rel="stylesheet" data-inline href="\/([^"?]+\.css)(?:\?[^"]*)?"\s*\/?>/g,
      (_, path) => {
        const source = sources.get(path) ?? path;
        if (!files.has(source)) throw new Error('Missing inline style: ' + path);
        const css = source === 'styles.css'
          ? compile('home.css', assembleShared('home.css'))
          : readFileSync(join(staging, source), 'utf8');
        if (/<\/style|@import|url\((?!['"]?(?:data:|\/|https?:|#))/i.test(css)) {
          throw new Error('Unsafe or relative reference in inline style: ' + path);
        }
        return '<style>' + css + '</style>';
      },
    );
    writeFileSync(home, html
      .replace(/\/assets\/hog-v1\/play\.js\?v=[\w-]+/, play)
      .replace(/\/assets\/hog-v1\/flight\.js\?v=[\w-]+/, flight));
    fingerprintArchiveData(staging);
    addScriptPolicy(staging);
    // Keep the raw unbundled entry internally consistent for direct module consumers.
    for (const entry of ['play.js', 'gallop.js']) {
      const path = join(staging, hogDir, entry);
      const raw = readFileSync(path, 'utf8').replace(
        /from\s*(['"])\.\/([\w-]+\.js)(?=['"?])/g,
        (match, quote, name) => {
          const mapped = entries[hogDir + name];
          return mapped ? 'from' + quote + './' + posix.basename(mapped) : match;
        },
      );
      writeFileSync(path, raw);
    }
    retainEntries(staging);
    verifyRelease(staging);
    const savedPct = rawBytes ? Math.round((1 - minBytes / rawBytes) * 100) : 0;
    const builtFiles = readdirSync(staging, { recursive: true })
      .filter(path => lstatSync(join(staging, path)).isFile()).length;

    summary = `Built ${builtFiles} files in ${preview ? '.preview/' : ''}dist/ (CSS/JS ${(rawBytes / 1024).toFixed(1)}KB -> ${(minBytes / 1024).toFixed(1)}KB, -${savedPct}%)`;
  });
  console.log(summary);
  return join(location, 'dist');
}

if (import.meta.main) await buildSite();
