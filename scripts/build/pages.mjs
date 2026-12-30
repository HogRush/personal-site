import { posix } from 'node:path';

// One entry per fixed page. Article slugs come from the blog editor.
// Co-located assets use the same output directory as their page.
export const pages = pageCatalog([
  { source: 'home/index.html', layout: 'standalone' },
  { source: 'archive/archive.html', layout: 'theme' },
  { source: 'work/thordata/thordata.html', layout: 'theme', directory: 'work/' },
  { source: 'blog/blog.html', layout: 'standalone' },
  { source: 'project/project.html', layout: 'shared' },
  { source: 'product/product.html', layout: 'shared' },
  { source: 'work/work.html', layout: 'shared' },
  { source: 'errors/404.html', layout: 'theme' },
]);

export function pageCatalog(entries) {
  const folders = new Map();
  const layouts = new Map();
  for (const { source, layout, directory = '' } of entries) {
    if (!/^(?:[a-z0-9-]+\/)+[a-z0-9-]+\.html$/.test(source) ||
        !/^(?:[a-z0-9-]+\/)*$/.test(directory) || !['standalone', 'theme', 'shared'].includes(layout)) {
      throw Error('Invalid page entry: ' + source);
    }
    const folder = posix.dirname(source);
    const file = directory + posix.basename(source);
    if (folders.has(folder) || layouts.has(file) || folder.startsWith('blog/articles') || file.startsWith('blog/')) {
      throw Error('Conflicting page entry: ' + source);
    }
    folders.set(folder, { source, directory });
    layouts.set(file, layout);
  }
  return {
    files: Object.freeze([...layouts.keys()]),
    layoutFor: file => layouts.get(file),
    destination(source) {
      const page = folders.get(posix.dirname(source));
      if (!page || (source.endsWith('.html') && source !== page.source)) {
        throw Error('Unregistered page source: ' + source);
      }
      return page.directory + posix.basename(source);
    },
  };
}
