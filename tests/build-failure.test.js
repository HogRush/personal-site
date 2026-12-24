import { expect, test } from 'bun:test';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

function makeTempRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-build-failure-'));
  cpSync(join(root, 'src'), join(dir, 'src'), { recursive: true });
  cpSync(join(root, 'scripts'), join(dir, 'scripts'), { recursive: true });
  cpSync(join(root, 'package.json'), join(dir, 'package.json'));
  symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
  mkdirSync(join(dir, 'dist'), { recursive: true });
  writeFileSync(join(dir, 'dist', 'keep.txt'), 'old-dist-marker');
  return dir;
}

function runBuild(dir) {
  return Bun.spawnSync([process.execPath, 'scripts/build.mjs'], {
    cwd: dir,
    stdout: 'pipe',
    stderr: 'pipe',
  });
}

test('failed validation and failed rendering leave the previous dist intact', () => {
  const dir = makeTempRepo();
  try {
    const dataFile = join(dir, 'src/data/projects.json');
    const originalData = readFileSync(dataFile, 'utf8');

    writeFileSync(dataFile, '{ not valid json');
    let result = runBuild(dir);
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr.toString()).toMatch(/Project data contract failed/);
    expect(readFileSync(join(dir, 'dist/keep.txt'), 'utf8')).toBe('old-dist-marker');
    expect(existsSync(join(dir, '.dist-staging'))).toBe(false);
    expect(existsSync(join(dir, '.dist-previous'))).toBe(false);

    writeFileSync(dataFile, originalData);
    const pageFile = join(dir, 'src/pages/project/project.html');
    const page = readFileSync(pageFile, 'utf8');
    const withoutMarker = page.replace('        <!-- @projects:index -->', '');
    expect(withoutMarker).not.toBe(page);
    writeFileSync(pageFile, withoutMarker);
    result = runBuild(dir);
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr.toString()).toMatch(/Missing or duplicate project data marker/);
    expect(readFileSync(join(dir, 'dist/keep.txt'), 'utf8')).toBe('old-dist-marker');
    expect(existsSync(join(dir, '.dist-staging'))).toBe(false);
    expect(existsSync(join(dir, '.dist-previous'))).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
