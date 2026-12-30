import js from '@eslint/js';
import globals from 'globals';

// Rift and its nested effects are browser modules. The other effects include classic scripts.
export default [
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { sourceType: 'module', globals: globals.browser },
    rules: { 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
];
