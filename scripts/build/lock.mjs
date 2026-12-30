import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Lock the whole build, including recovery and the directory swap. Only the
// process that created the lock can reach the cleanup block.
export async function withStaging(root, build) {
  const lock = join(root, '.site-build.lock');
  const output = join(root, 'dist');
  const previous = join(root, '.dist-previous');
  const owner = join(lock, 'pid');
  try {
    mkdirSync(lock);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    let pid = '';
    try { pid = readFileSync(owner, 'utf8'); } catch { /* Owner just started or ended. */ }
    throw Error('Build already in progress in this checkout' + (pid ? ' (PID ' + pid + ')' : '') + '. Use a separate worktree or retry.', { cause: error });
  }
  let staging;
  try {
    writeFileSync(owner, String(process.pid));
    if (existsSync(previous)) {
      if (!existsSync(output)) renameSync(previous, output);
      else rmSync(previous, { recursive: true });
    }
    staging = mkdtempSync(join(root, '.dist-staging-'));
    await build(staging);
    if (existsSync(output)) renameSync(output, previous);
    try {
      renameSync(staging, output);
      staging = null;
    } catch (error) {
      if (existsSync(previous) && !existsSync(output)) renameSync(previous, output);
      throw error;
    }
    rmSync(previous, { recursive: true, force: true });
  } finally {
    try {
      if (staging) rmSync(staging, { recursive: true, force: true });
    } finally {
      rmSync(lock, { recursive: true, force: true });
    }
  }
}
