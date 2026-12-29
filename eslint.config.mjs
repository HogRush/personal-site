import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['src/assets/vendor/three.js', 'src/assets/vendor/three-*.js', 'src/assets/pilot/*.css', 'src/assets/pilot/*.js'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
    rules: { 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
  {
    files: ['src/pages/archive/archive.js', 'src/effects/rift/*.js', 'src/effects/home/hog-v1/*.js', 'src/effects/compass/*.js', 'src/pages/work/thordata/thordata-visor.js', 'src/pages/work/thordata/thordata-identity.js', 'src/config/cloudflare/_worker.js'],
    languageOptions: { sourceType: 'module' },
  },
  {
    // Classic scripts loaded in order by index.html, checked by site-integrity.test.js.
    files: ['src/effects/infinity/infinity-v1.js'],
    languageOptions: { globals: { clockBank: 'readonly', makeZero: 'readonly', frozenPlate: 'readonly' } },
  },
  {
    files: ['scripts/**/*.mjs', 'tests/*.js'],
    languageOptions: { globals: { ...globals.node, Bun: 'readonly', HTMLRewriter: 'readonly' } },
  },
];
