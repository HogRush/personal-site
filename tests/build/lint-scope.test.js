import { expect, test } from 'bun:test';
import { ESLint } from 'eslint';
import { root } from '../paths.mjs';

test('nested browser modules and Bun tests retain separate globals and undefined-name checks', async () => {
  const eslint = new ESLint({ cwd: root });
  const cases = [
    ['src/effects/rift/time-slip/time-slip.js', 'export const title = window.document.title; Bun.file("x");', 'Bun'],
    ['tests/build/pages.test.js', 'Bun.file(process.argv[0]); new HTMLRewriter(); window.focus();', 'window'],
  ];
  for (const [filePath, sample, unexpected] of cases) {
    const [result] = await eslint.lintText(sample, { filePath });
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0].ruleId).toBe('no-undef');
    expect(result.messages[0].message).toContain(unexpected);
  }
});
