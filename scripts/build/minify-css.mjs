import { transform } from 'lightningcss';

/**
 * Minify CSS with a real parser so selector whitespace is never treated as
 * disposable formatting. No browser targets are set: syntax is preserved as
 * written (no lowering or prefixing), only safe minification is applied.
 */
export function minifyCss(source, filename = 'style.css') {
  return transform({
    filename,
    code: Buffer.from(source),
    minify: true,
  }).code.toString();
}
