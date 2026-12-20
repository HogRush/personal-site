import { copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const jsTranspiler = new Bun.Transpiler({
  loader: 'js',
  minifyWhitespace: true,
  deadCodeElimination: false,
});

/**
 * 安全压缩 CSS：保留引号字符串与 calc() 运算空格，仅去除注释与冗余空白。
 */
function minifyCss(source) {
  let out = '';
  let i = 0;
  const len = source.length;
  while (i < len) {
    const ch = source[i];
    // 跳过引号字符串
    if (ch === '"' || ch === '\'') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < len) {
        const c = source[i];
        out += c;
        i += 1;
        if (c === '\\' && i < len) {
          out += source[i];
          i += 1;
          continue;
        }
        if (c === quote) break;
      }
      continue;
    }
    // 剥离块注释 /* ... */
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    // 合并连续空白为单空格
    if (/\s/.test(ch)) {
      while (i < len && /\s/.test(source[i])) i += 1;
      out += ' ';
      continue;
    }
    out += ch;
    i += 1;
  }
  return out
    .replace(/\s*([{}:;,])\s*/g, '$1')
    .replace(/;}/g, '}')
    // 恢复 @media / @supports / and(...) 等关键字后必需空格（保留 :not() 伪类）
    .replace(/(?<!:)\b(and|or|not)\(/g, '$1 (')
    .trim();
}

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
  ['effects/infinite-void/', 'assets/infinite-void-v1/'],
  ['effects/rift/', 'assets/rift-v1/'],
  ['effects/zero-minute/', 'assets/zero-minute-v1/'],
  ['effects/compass/', 'assets/compass-v1/'],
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
let rawBytes = 0;
let minBytes = 0;
for (const [path, input] of files) {
  const target = join(output, path);
  mkdirSync(dirname(target), {recursive: true});
  if (path.endsWith('.css')) {
    const src = readFileSync(input, 'utf8');
    const min = minifyCss(src);
    rawBytes += Buffer.byteLength(src);
    minBytes += Buffer.byteLength(min);
    writeFileSync(target, min, 'utf8');
  } else if (path.endsWith('.js') && path !== '_worker.js') {
    const src = readFileSync(input, 'utf8');
    const min = jsTranspiler.transformSync(src);
    rawBytes += Buffer.byteLength(src);
    minBytes += Buffer.byteLength(min);
    writeFileSync(target, min, 'utf8');
  } else {
    copyFileSync(input, target);
  }
}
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
  minify: { whitespace: true },
});
if (!bundle.success || bundle.outputs.length !== 1) throw new AggregateError(bundle.logs, 'HogRush bundle failed');
function versionedScript(name, code) {
  const hash = Bun.SHA256.hash(code, 'hex').slice(0, 12);
  const file = hogDir + name + '-' + hash + '.js';
  writeFileSync(join(output, file), code);
  return '/' + file + '?v=' + hash;
}
const play = versionedScript('play', await bundle.outputs[0].text());
const flight = versionedScript('flight', readFileSync(join(output, hogDir + 'flight.js'), 'utf8'));

// Preserve cascade order while removing two homepage-only render blockers.
// Read the compiled files so inline and external styles always match.
const home = join(output, 'index.html');
const html = readFileSync(home, 'utf8').replace(
  /<link rel="stylesheet" data-inline href="\/([^"?]+\.css)(?:\?[^"]*)?"\s*\/?>/g,
  (_, path) => {
    if (!files.has(path)) throw new Error('Missing inline style: ' + path);
    const css = readFileSync(join(output, path), 'utf8');
    if (/<\/style|@import|url\((?!['"]?(?:data:|\/|https?:|#))/i.test(css)) {
      throw new Error('Unsafe or relative reference in inline style: ' + path);
    }
    return '<style>' + css + '</style>';
  },
);
writeFileSync(home, html
  .replace(/\/assets\/hog-v1\/play\.js\?v=[\w-]+/, play)
  .replace(/\/assets\/hog-v1\/flight\.js\?v=[\w-]+/, flight));
const savedPct = rawBytes ? Math.round((1 - minBytes / rawBytes) * 100) : 0;
console.log(
  `Built ${files.size + 2} files in dist/ (CSS/JS ${(rawBytes / 1024).toFixed(1)}KB -> ${(minBytes / 1024).toFixed(1)}KB, -${savedPct}%)`
);
