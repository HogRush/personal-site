import { distURL } from '../paths.mjs';
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const home = readFileSync(new URL('index.html', distURL), 'utf8');
const projects = home.match(/<section id="projects"[\s\S]*?<\/section>/)?.[0] ?? '';
const cards = [...projects.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g)].map(match => match[1]);

test('the four project entries keep one original link each, with the lab still disabled', () => {
  expect(cards).toHaveLength(4);
  expect(cards.map(card => [...card.matchAll(/<a\b[^>]* href="([^"]+)"/g)].map(match => match[1])))
    .toEqual([['/work'], ['/product'], [], ['/archive']]);
  expect(cards.map(card => /aria-disabled="true"/.test(card))).toEqual([false, false, true, false]);
  const labLink = cards[2].match(/<a\b[^>]*>[\s\S]*?<\/a>/)?.[0] || '';
  expect(labLink).toContain('role="link"');
  expect(labLink).toContain('tabindex="0"');
  expect(labLink).not.toContain('href=');
  expect(labLink).not.toMatch(/<svg\b/);
  expect(labLink).toContain('<span id="entry-lab-cta">案例详情稍后上线</span>');
  expect(projects).not.toMatch(/preview-tools|replay-all|speed-select|motion-status/);
  for (const card of cards) {
    const refs = card.match(/aria-labelledby="([^"]+)" aria-describedby="([^"]+)"/)?.slice(1);
    expect(refs).toHaveLength(2);
    for (const id of refs.flatMap(ref => ref.split(' '))) {
      expect(card).toContain(`id="${id}"`);
      expect(home.split(`id="${id}"`)).toHaveLength(2);
    }
  }
});

test('the four hidden inline SVGs expose only the moving parts for their own animation', () => {
  const targets = [
    ['quiet-work-bar', 'quiet-work-bar', 'quiet-work-bar'],
    ['quiet-cube-interior', 'quiet-cube-lid'],
    ['quiet-lab-wave', 'quiet-lab-bubble', 'quiet-lab-bubble'],
    ['quiet-archive-book'],
  ];
  for (const [i, card] of cards.entries()) {
    const glyph = card.match(/<svg class="card-glyph"[^>]*>[\s\S]*?<\/svg>/)?.[0] ?? '';
    expect(glyph).toMatch(/viewBox="0 0 64 64"[^>]*aria-hidden="true"[^>]*focusable="false"/);
    expect([...glyph.matchAll(/class="(quiet-[\w-]+)/g)].map(match => match[1])).toEqual(targets[i]);
  }
  const clipId = cards[2].match(/<clipPath id="([^"]+)"/)?.[1];
  expect(clipId).toBeTruthy();
  expect(home.split(`id="${clipId}"`)).toHaveLength(2);
  expect(cards[2]).toContain(`clip-path="url(#${clipId})"`);
});
