import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareDist } from '../../scripts/release/compare-dist.mjs';

test('a structural refactor must keep paths and file bytes, even when the file count stays the same', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hogrush-compare-'));
  const a = join(dir, 'before');
  const b = join(dir, 'after');
  try {
    for (const folder of [a, b]) {
      mkdirSync(join(folder, 'assets'), { recursive: true });
      writeFileSync(join(folder, '_headers'), 'headers');
      writeFileSync(join(folder, 'assets/logo.webp'), Uint8Array.of(0, 255));
    }
    expect(compareDist(a, b)).toBe(2);
    expect(() => compareDist(a, a)).toThrow('distinct');
    writeFileSync(join(b, 'assets/logo.webp'), Uint8Array.of(0, 254));
    expect(() => compareDist(a, b)).toThrow('changed assets/logo.webp');
    writeFileSync(join(b, 'assets/logo.webp'), Uint8Array.of(0, 255));
    renameSync(join(b, 'assets/logo.webp'), join(b, 'assets/moved.webp'));
    expect(() => compareDist(a, b)).toThrow('removed assets/logo.webp');
    expect(() => compareDist(a, b)).toThrow('added assets/moved.webp');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
