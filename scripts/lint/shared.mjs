import { ESLint } from 'eslint';
import { assembleShared } from '../build/site-sources.mjs';

// Classic JS parts share a private IIFE; lint the assembled source before minification.
const eslint = new ESLint();
const results = [];
for (const entry of ['script.js', 'home.js']) {
  results.push(...await eslint.lintText(assembleShared(entry), { filePath: 'src/shared/script.js' }));
}
if (results.some(result => result.messages.length)) {
  const formatter = await eslint.loadFormatter('stylish');
  console.log(await formatter.format(results));
}
if (results.some(result => result.errorCount)) process.exitCode = 1;
