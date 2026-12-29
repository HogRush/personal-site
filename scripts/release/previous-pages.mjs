import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from './manifest.mjs';
import baseline from './production-baseline.json';

const project = fileURLToPath(new URL('../../', import.meta.url));

// Authenticate each document before replay, whether from a local sealed release
// or a historical build. Never check old article bodies into a second fixture.
export function readPages(dir, release = baseline) {
  const pages = {};
  for (const [name, sha] of Object.entries(release.files)) {
    if (!name.endsWith('.html')) continue;
    const bytes = readFileSync(join(dir, name));
    if (digest(bytes) !== sha) throw Error('Previous page differs from the recorded release: ' + name);
    pages[name] = bytes;
  }
  return pages;
}

export function previousPages() {
  if (process.env.SITE_PREVIOUS_DIST) return readPages(resolve(process.env.SITE_PREVIOUS_DIST));
  // Use the fixed, reviewed baseline only. No branch name, current PR base,
  // drafts, build output, Git credentials or deployment environment are needed.
  const temp = mkdtempSync(join(tmpdir(), 'hogrush-previous-'));
  try {
    const archive = execFileSync('git', [
      'archive', '--format=tar', baseline.commit, '--', 'src', 'scripts', 'package.json',
    ], { cwd: project, maxBuffer: 128 * 1024 * 1024 });
    execFileSync('tar', ['-xf', '-', '-C', temp], { input: archive });
    symlinkSync(join(project, 'node_modules'), join(temp, 'node_modules'), 'dir');
    execFileSync(process.execPath, ['scripts/build.mjs'], {
      cwd: temp, env: { HOME: temp, PATH: process.env.PATH },
    });
    return readPages(join(temp, 'dist'));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
