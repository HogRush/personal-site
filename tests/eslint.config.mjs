import globals from 'globals';
import base from '../eslint.config.mjs';

// ESLint resolves from each file's directory. Keep the root rules for nested suites.
export default [
  ...base,
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: { globals: { ...globals.node, Bun: 'readonly', HTMLRewriter: 'readonly' } },
  },
];
