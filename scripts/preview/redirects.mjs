import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function matches(path, pattern) {
  return pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern;
}

// Parse the subset of Pages syntax used by this repo. Reject new syntax
// explicitly so a new production rule cannot silently disappear in tests.
export function previewRedirects(root) {
  const rules = [];
  for (const line of readFileSync(join(root, '_redirects'), 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const [from, to, status, extra] = line.trim().split(/\s+/);
    if (extra || !/^\/[\w./-]+\*?$/.test(from) || !/^\/(?!\/)/.test(to) || !['200', '302', '301'].includes(status)) {
      throw Error('Unsupported preview redirect: ' + line);
    }
    rules.push({ from, to, status: Number(status) });
  }
  return (path, search) => {
    const rule = rules.find(item => matches(path, item.from));
    if (!rule) return null;
    const location = rule.to.replace(':splat', () => path.slice(rule.from.length - 1));
    return { status: rule.status, location: location + (location.includes('?') ? '' : search) };
  };
}

export function previewHeaders(root) {
  const rules = [];
  let path;
  for (const line of readFileSync(join(root, '_headers'), 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (line.startsWith('/')) { path = line.trim(); continue; }
    const field = line.trim().match(/^(?:! (\S+)|([\w-]+): (.*))$/);
    if (!field || !path) throw Error('Unsupported preview header: ' + line);
    rules.push({ path, name: field[1] || field[2], value: field[3] });
  }
  return url => {
    const headers = new Headers();
    for (const { path, name, value } of rules) {
      if (!matches(url, path)) continue;
      if (value === undefined) headers.delete(name);
      else headers.append(name, value);
    }
    return headers;
  };
}
