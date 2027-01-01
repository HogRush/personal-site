/* global document, window, requestAnimationFrame */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { previousPages } from './previous-pages.mjs';
import { chromium } from 'playwright-core';
import { captureFailure } from '../regression/browser-evidence.mjs';
import { createPreviewServer } from '../preview/server.mjs';
import { digest } from './manifest.mjs';
import baseline from './production-baseline.json';
import { cleanDeck, oldDeck, deckHash } from './entries.mjs';

const prior = previousPages();
const root = fileURLToPath(new URL('../../dist/', import.meta.url));
const current = readdirSync(root, { recursive: true }).filter(path => path.endsWith('.html')).sort();
const server = createPreviewServer(root);
const site = server.url.origin;
const reportOnly = 'content-security-policy-report-only';
const read = path => readFileSync(join(root, path));
const retired = new Set(JSON.parse(read('_routes.json')).include);
const route = name => name === 'index.html' ? '/' : '/' + name.slice(0, -5);

async function replay(browser, file, old) {
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const path = route(file);
  const label = (old ? 'previous ' : 'current ') + path;
  const finish = await captureFailure(page, label);
  const failures = [];
  const seen = new Set();
  const verifiedPrefetch = new WeakSet();
  let success = false;
  let requests = 0;
  try {
    page.setDefaultTimeout(18000);
    page.on('pageerror', error => failures.push(error.message));
    page.on('requestfailed', req => {
      const error = req.failure()?.errorText;
      // Chromium reports an aborted speculative fetch after a deliberate 410.
      // This exact request must already have passed all response assertions.
      if (error === 'net::ERR_ABORTED' && verifiedPrefetch.has(req)) return;
      failures.push(new URL(req.url()).pathname + ' ' + error);
    });
    await page.addInitScript(() => {
      window.scriptReports = [];
      document.addEventListener('securitypolicyviolation', e => {
        if (e.effectiveDirective.startsWith('script')) window.scriptReports.push(e.effectiveDirective + ' ' + e.blockedURI);
      });
    });
    await page.route('**/*', async intercepted => {
      const request = intercepted.request();
      const url = new URL(request.url());
      try {
        assert.equal(url.origin, site);
        if (request.isNavigationRequest() && old) {
          assert.equal(url.pathname, path);
          assert.equal(digest(prior[file]), baseline.files[file]);
          await intercepted.fulfill({ contentType: 'text/html; charset=utf-8', body: prior[file] });
        } else {
          const response = await intercepted.fetch({ maxRedirects: 0, timeout: 12000 });
          // An old blog index may prefetch links that have since been withdrawn.
          // Only accept an explicitly retired article, never an arbitrary 4xx.
          if (old && !request.isNavigationRequest() && retired.has(url.pathname) && url.pathname.startsWith('/blog/')) {
            const headers = request.headers();
            assert.equal(headers['sec-purpose'] || headers.purpose, 'prefetch');
            assert.equal(response.status(), 410);
            assert.equal((await response.body()).length, 0);
            assert.match(response.headers()['cache-control'] || '', /no-store/);
            verifiedPrefetch.add(request);
            await intercepted.fulfill({ response });
            requests++;
            return;
          }
          assert.ok([200, 206].includes(response.status()), String(response.status()));
          const doc = current.find(name => route(name) === url.pathname);
          const name = doc || url.pathname.slice(1);
          const rewrittenDeck = old && name === oldDeck;
          const full = read(rewrittenDeck ? cleanDeck : name);
          if (old && !doc) assert.equal(digest(full), rewrittenDeck ? deckHash : baseline.files[name], 'previous URL changed');
          let expected = full;
          if (response.status() === 206) {
            const [, from, to] = response.headers()['content-range'].match(/^bytes (\d+)-(\d+)\//);
            expected = full.subarray(+from, +to + 1);
          }
          assert.equal(digest(await response.body()), digest(expected), 'response bytes differ');
          const headers = response.headers();
          if (request.isNavigationRequest()) {
            // Enforce the proposed script policy locally only, never on production.
            assert.ok(headers[reportOnly]?.includes("'sha256-"));
            headers['content-security-policy'] += ', ' + headers[reportOnly].split('; report-to')[0];
            delete headers[reportOnly];
          }
          await intercepted.fulfill({ response, headers });
          seen.add(name);
        }
        requests++;
      } catch (error) {
        failures.push(url.pathname + ' ' + error.message);
        await intercepted.abort().catch(() => {});
      }
    });
    await page.goto(site + path);
    assert.ok(await page.title());
    if (path === '/') {
      await page.waitForSelector('html[data-hog-ready]');
      await page.waitForSelector('#takeoff', { state: 'detached' });
      await page.locator('#hero-hog-btn').press('ArrowLeft');
      await page.waitForSelector('#theme-toggle[data-crack="1"]');
    } else {
      if (path === '/blog') {
        const posts = await page.locator('.blog-card--live').count();
        if (posts) {
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.locator('#draw').press('Enter');
          await page.waitForSelector('#table[open] #pack button:enabled');
          assert.equal(await page.locator('#pack button').count(), posts + 1);
          await page.keyboard.press('ArrowRight');
          await page.keyboard.press('Enter');
          await page.waitForSelector('#actions:not([hidden]) #read:focus');
          await page.keyboard.press('Escape');
          await page.waitForSelector('#table[open]', { state: 'detached' });
        } else {
          assert.ok(await page.locator('#draw').isHidden());
          assert.ok(await page.locator('.blog-empty').isVisible());
        }
      }
      if (path === '/work/thordata') {
        await page.waitForSelector('#visorControls .hog-key');
        await page.keyboard.press('r');
        await page.waitForSelector('html[data-optics="open"]');
      }
      await page.evaluate(async () => {
        for (let y = 0; y < document.documentElement.scrollHeight; y += Math.ceil(window.innerHeight * .8)) {
          window.scrollTo({ top: y, behavior: 'instant' });
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        }
      });
      if (await page.locator('.iv-term').count()) {
        await page.locator('.iv-term').first().click();
        await page.waitForSelector('#iv-root[open]');
        await page.keyboard.press('Escape');
      }
    }
    await page.waitForLoadState('networkidle');
    assert.ok(seen.has(old ? 'script.js' : 'assets/entries/perf-20270101/script.js'), label + ' shared script missing');
    assert.deepEqual(await page.evaluate(() => window.scriptReports), []);
    assert.deepEqual(failures, []);
    success = true;
    console.log('REPLAY', label, requests);
  } catch (error) {
    console.error(label, failures);
    throw error;
  } finally {
    await finish(!success);
    await page.close();
  }
}

let browser;
try {
  assert.deepEqual(Object.keys(prior).sort(), Object.keys(baseline.files).filter(f => f.endsWith('.html')).sort());
  browser = await chromium.launch();
  for (const file of Object.keys(prior)) {
    // Retired article URLs must remain 410 and are checked by preview-routes.
    if (current.includes(file)) await replay(browser, file, true);
    else assert.ok(file.startsWith('blog/') && retired.has(route(file)), 'Missing prior page: ' + file);
  }
  for (const file of current) await replay(browser, file, false);
} finally {
  await browser?.close();
  server.stop(true);
}
