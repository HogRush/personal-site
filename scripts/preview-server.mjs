import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { previewRedirects, previewHeaders } from './preview-redirects.mjs';

// Serve only the built public files, with the same known routing rules as Pages.
// The production worker is invoked only for the exact retired paths it owns.
export function createPreviewServer(root, port = 0) {
  const redirect = previewRedirects(root);
  const readHeaders = previewHeaders(root);
  const retired = new Set(JSON.parse(readFileSync(join(root, '_routes.json'), 'utf8')).include);
  const worker = pathToFileURL(join(root, '_worker.js')).href;
  const files = new Set(readdirSync(root, { recursive: true })
    .filter(file => !file.startsWith('_') && statSync(join(root, file)).isFile())
    .map(file => file.replaceAll('\\', '/')));
  return Bun.serve({
    hostname: '127.0.0.1', port,
    async fetch(request) {
      const { pathname, search } = new URL(request.url);
      if (retired.has(pathname)) return (await import(worker)).default.fetch(request);
      const headers = readHeaders(pathname);
      const rule = redirect(pathname, search);
      if (rule && rule.status !== 200) {
        headers.set('Location', rule.location);
        return new Response('Redirecting to ' + rule.location, { status: rule.status, headers });
      }
      if (pathname === '/index.html') return new Response(null, { status: 308, headers: { Location: '/' + search } });
      const route = rule ? rule.location.split('?')[0] : pathname;
      let file = route.slice(1).replace(/\/+$/, '') || 'index';
      if (files.has(file + '.html')) file += '.html';
      const status = files.has(file) ? 200 : 404;
      if (status === 404) headers.set('Cache-Control', 'no-store');
      const asset = Bun.file(join(root, status === 404 ? '404.html' : file));
      if (!headers.has('Content-Type')) headers.set('Content-Type', asset.type);
      return new Response(asset, { headers, status });
    },
  });
}
