import './build.mjs';
import { readdirSync, statSync } from 'node:fs';
import { sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { previewRedirects } from './preview-redirects.mjs';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const redirects = previewRedirects(root);
const files = new Set(readdirSync(root, { recursive: true })
  .map(path => path.split(sep).join('/'))
  .filter(path => !path.startsWith('_') && statSync(root + path).isFile()));

const server = Bun.serve({
  hostname: '127.0.0.1',
  port: Number(process.env.PORT || 8000),
  fetch(request) {
    const { pathname, search } = new URL(request.url);
    if (pathname === '/Archive') return new Response(null, { status: 301, headers: { Location: '/archive' + search } });
    if (redirects.has(pathname)) return new Response(null, { status: 302, headers: { Location: redirects.get(pathname) } });
    let path = pathname.slice(1) || 'index.html';
    if (path.startsWith('archive/')) path = 'archive.html';
    if (files.has(path + '.html')) path += '.html';
    if (!files.has(path)) {
      return new Response(Bun.file(root + '404.html'), { status: 404 });
    }
    return new Response(Bun.file(root + path));
  },
});
console.log('Preview at ' + server.url);
