/* global document, getComputedStyle, innerWidth, innerHeight */
import { captureFailure } from './browser-evidence.mjs';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';
import { createPreviewServer } from '../preview/server.mjs';

const root = process.env.SITE_DIST ? resolve(process.env.SITE_DIST) : fileURLToPath(new URL('../../dist/', import.meta.url));
const server = createPreviewServer(root);
const paths = readdirSync(root, { recursive: true }).filter(file => file.endsWith('.html'))
  .map(file => file === 'index.html' ? '/#about' : '/' + file.replace(/\.html$/, ''));
paths.push('/archive/reading');
try {
  for (const engine of process.argv.includes('--all') ? [chromium, webkit, firefox] : [chromium]) {
    const browser = await engine.launch(engine === firefox ? { firefoxUserPrefs: { 'network.proxy.type': 0 } } : {});
    try {
      for (const mode of ['failed', 'disabled', 'normal']) {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 },
          javaScriptEnabled: mode !== 'disabled', reducedMotion: 'reduce' });
        const finishTrace = await captureFailure(page, 'navigation-' + mode);
        let success = false;
        try {
          page.setDefaultTimeout(5000);
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          let blocked = 0;
          if (mode === 'failed') await page.route('**/script.js?*', route => { blocked++; return route.abort(); });
          for (const path of paths) {
            const before = blocked;
            await page.goto(server.url.origin + path);
            const where = [engine.name(), mode, path].join(' ');
            if (mode === 'failed') assert.ok(blocked > before, where);
            const toggle = page.locator('#nav-toggle');
            if (mode === 'normal') {
              await toggle.press('Enter');
              await page.waitForSelector('#site-nav.is-open');
              assert.equal(await toggle.getAttribute('aria-expanded'), 'true', where);
              assert.equal(await page.locator('#site-nav a:focus').count(), 1, where);
              await page.keyboard.press('Escape');
              assert.equal(await toggle.getAttribute('aria-expanded'), 'false', where);
              assert.equal(await page.locator('#nav-toggle:focus').count(), 1, where);
            } else {
              for (const width of [320, 390, 768, 769]) {
                await page.setViewportSize({ width, height: 844 });
                const check = await page.evaluate(() => {
                  const links = [...document.querySelectorAll('#site-nav a')];
                  return {
                    reachable: links.filter(a => {
                      const { left, top, width, height } = a.getBoundingClientRect();
                      return getComputedStyle(a).visibility === 'visible' && width > 0 && height > 0 &&
                        left >= 0 && left + width <= innerWidth + .5 && top >= 0 && top < innerHeight &&
                        a.contains(document.elementFromPoint(left + width / 2, top + height / 2));
                    }).length,
                    overflow: document.documentElement.scrollWidth > innerWidth,
                    button: document.querySelector('#nav-toggle').getClientRects().length,
                  };
                });
                assert.deepEqual(check, { reachable: 3, overflow: false, button: 0 }, where + ' ' + width);
              }
              await page.setViewportSize({ width: 390, height: 844 });
            }
            assert.deepEqual(errors, [], where);
          }
          if (mode !== 'normal') {
            await page.locator('#site-nav a[href="/blog"]').click();
            assert.equal(new URL(page.url()).pathname, '/blog');
          }
          console.log('PASS', engine.name(), mode, paths.length, 'routes');
          success = true;
        } finally {
          await finishTrace(!success);
          await page.close();
        }
      }
    } finally { await browser.close(); }
  }
} finally { server.stop(true); }
