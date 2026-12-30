import { realpathSync } from 'node:fs';
import { readRelease } from './manifest.mjs';

// For structure-only changes. Deliberately ignore commit IDs and compare all public files,
// including the Worker, headers, retired paths and retained cache entries.
export function compareDist(before, after) {
  if (realpathSync(before) === realpathSync(after)) throw Error('Use two distinct build directories');
  const previous = readRelease(before, null, {}).files;
  const current = readRelease(after, null, {}).files;
  const differences = [];
  for (const name of new Set([...Object.keys(previous), ...Object.keys(current)])) {
    if (!Object.hasOwn(current, name)) differences.push('removed ' + name);
    else if (!Object.hasOwn(previous, name)) differences.push('added ' + name);
    else if (previous[name] !== current[name]) differences.push('changed ' + name);
  }
  if (differences.length) throw Error('Build outputs differ\n' + differences.join('\n'));
  return Object.keys(current).length;
}

if (import.meta.main) {
  if (process.argv.length !== 4) throw Error('Usage: bun scripts/release/compare-dist.mjs BEFORE_DIR AFTER_DIR');
  const count = compareDist(process.argv[2], process.argv[3]);
  console.log('Identical paths and SHA-256 for ' + count + ' files');
}
