import { distURL as dist } from '../paths.mjs';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { minifyCss } from '../../scripts/build/minify-css.mjs';

const read = file => readFileSync(new URL(file, dist), 'utf8');

test('CSS minification keeps descendant combinators before pseudo-classes', () => {
  const out = minifyCss(`
    .projects-grid :is(.card-glyph, .card-link) { color: red; }
    .grid :is(.a, .b) > .c:hover { transition: none; }
    .card ::before { content: "a : b; { } , :"; }
    .strip :hover, .strip :focus-visible { outline: none; }
    @media (prefers-reduced-motion: reduce) {
      .projects-grid :is(.card, .card-link) { transition: none; }
    }
    html[data-world="crt"] {
      & :is(.hero-inner, .card) { padding: 48px 22px 22px; }
      & .section-kicker::before { content: ">_"; }
    }
    @supports selector(.a :hover) { .x { color: blue; } }
    .x { --custom: a : b; }
  `);
  expect(out).toContain('.projects-grid :is(.card-glyph,.card-link)');
  expect(out).toContain('.grid :is(.a,.b)>.c:hover');
  expect(out).toContain('.card :before');
  expect(out).toContain('content:"a : b; { } , :"');
  expect(out).toContain('.strip :hover,.strip :focus-visible');
  expect(out).toContain('@media (prefers-reduced-motion:reduce){.projects-grid :is(.card,.card-link)');
  expect(out).toContain('html[data-world=crt]{& :is(.hero-inner,.card)');
  expect(out).toContain('& .section-kicker:before');
  expect(out).toContain('@supports selector(.a :hover)');
  expect(out).toContain('--custom:a : b');
  expect(out).not.toMatch(/(?<![\w-])(?:\.projects-grid|\.strip|\.grid):(?:is|hover|focus-visible)/);
  expect(out).not.toContain('&:is(');
});

test('built CSS keeps the descendant-pseudo rules that the old minifier broke', () => {
  const styles = read('assets/entries/mobile-20261229/styles.css');
  expect((styles.match(/\.projects-grid :is\(/g) || []).length).toBe(4);
  expect(styles).not.toContain('.projects-grid:is(');

  const world = read('assets/rift-v1/world-content.css');
  expect((world.match(/& :is\(/g) || []).length).toBeGreaterThanOrEqual(20);
  expect(world).not.toContain('&:is(');

  expect(read('assets/rift-v1/rift-20261229.css')).toContain('[data-world] :is(');
  expect(read('assets/rift-v1/world-nav.css')).toContain('.site-header :is(');
  expect(read('assets/blog-draw-v1/deck-mobile-20261229.css')).toMatch(/#table:has\(#secret:not\(\[hidden\]\)\)\s*>\s*:is\(#pack/);
  expect(read('archive-grace.css')).toMatch(/#wick\.used:not\([^)]*\) span/);
  expect(read('assets/entries/mobile-20261229/case.css')).toContain('.cs-page :where(h1');
  expect(read('assets/entries/mobile-20261229/thordata-enhance.css')).toContain('.cs-page :where(ul,ol)');
});
