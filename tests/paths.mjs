import { fileURLToPath } from 'node:url';

// Resolve fixtures and built files from the checkout, even when a suite moves or runs elsewhere.
export const root = fileURLToPath(new URL('../', import.meta.url));
export const distURL = new URL('../dist/', import.meta.url);
export const distPath = fileURLToPath(distURL);
export const srcURL = new URL('../src/', import.meta.url);
