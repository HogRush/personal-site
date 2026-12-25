/* global document, getComputedStyle, location, window */
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { previewRedirects } from './preview-redirects.mjs';
import { chromium, firefox, webkit } from 'playwright-core';

const root = process.env.SITE_DIST ? resolve(process.env.SITE_DIST) : fileURLToPath(new URL('../dist', import.meta.url));
const redirects = previewRedirects(root);
assert.ok(existsSync(resolve(root, 'index.html')), 'Run bun run build before the browser checks');
const server = Bun.serve({
  hostname: '127.0.0.1', port: 0,
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/Archive') return new Response(null, { status: 301, headers: { Location: '/archive' + url.search } });
    if (redirects.has(url.pathname)) return new Response(null, { status: 302, headers: { Location: redirects.get(url.pathname) } });
    let route = url.pathname.replace(/\/+$/, '') || '/index';
    if (route.startsWith('/archive/')) route = '/archive';
    if (route.startsWith('/_')) return new Response(null, { status: 404 });
    for (const extension of ['', '.html']) {
      const path = resolve(root, '.' + route + extension);
      if (path.startsWith(root + sep) && statSync(path, { throwIfNoEntry: false })?.isFile()) return new Response(Bun.file(path));
    }
    return new Response(Bun.file(resolve(root, '404.html')), { status: 404 });
  },
});
const site = server.url.origin;
const failures = [];
let executed = 0;
const selected = process.argv.slice(2).filter(arg => !arg.startsWith('--'));

async function scenario(browser, label, options, run) {
  if (selected.length && !selected.some(text => label.includes(text))) return;
  executed++;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  try {
    await page.bringToFront();
    await run(page);
    assert.deepEqual(errors, []);
    console.log('PASS', label);
  } catch (error) {
    const state = await page.evaluate(() => ({ path: location.pathname,
      reader: document.querySelector('#reader-dialog')?.open,
      active: document.activeElement?.id || document.activeElement?.dataset?.bookLink })).catch(() => null);
    console.error('FAIL', label, error.message, state, errors);
    failures.push(new Error(label, { cause: error }));
  } finally {
    await page.close();
  }
}

async function projectFocus(browser) {
  for (const colorScheme of ['light', 'dark']) {
    await scenario(browser, `project keyboard: ${colorScheme}`, { colorScheme, reducedMotion: 'reduce' }, async page => {
      await page.goto(site + '/project');
      await page.mouse.move(4, 4);
      const all = page.getByRole('button', { name: '全部', exact: true });
      const work = page.getByRole('button', { name: '工作项目', exact: true });
      // macOS WebKit follows Safari's default keyboard-navigation preference.
      const tab = browser.browserType().name() === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
      await all.focus();
      await page.keyboard.press(tab);
      assert.equal(await work.evaluate(el => el === document.activeElement && el.matches(':focus-visible')), true);
      assert.equal(await all.getAttribute('aria-pressed'), 'true');
      const outline = await work.evaluate(el => [getComputedStyle(el).outlineStyle, getComputedStyle(el).outlineWidth]);
      assert.deepEqual(outline, ['solid', '2px']);
      await page.keyboard.press('Enter');
      assert.equal(await work.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.po-row:visible').count(), 1);
      await page.keyboard.press('Shift+' + tab);
      assert.equal(await all.evaluate(el => el === document.activeElement), true);
      await page.keyboard.press('Space');
      assert.equal(await page.locator('.po-row:visible').count(), 3);
    });
  }
}

async function projectPages(browser) {
  for (const path of ['/work', '/project']) {
    for (const mode of ['normal', 'blocked', 'no JS']) {
      await scenario(browser, `${path} content: ${mode}`, { javaScriptEnabled: mode !== 'no JS' }, async page => {
        let blocks = 0;
        if (mode === 'blocked') {
          await page.route(url => url.pathname === '/script.js', route => { blocks++; return route.abort(); });
        }
        assert.equal((await page.goto(site + path)).status(), 200);
        assert.ok(mode === 'blocked' ? blocks > 0 : blocks === 0);
        const cards = page.locator('main .reveal');
        assert.equal(await cards.count(), path === '/work' ? 1 : 6);
        for (const card of await cards.all()) {
          await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          assert.ok((await card.textContent()).trim());
          if (mode === 'normal') {
            // Give the intersection observer a paint at each scroll position.
            await card.evaluate(() => new Promise(resolve => {
              window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
            }));
          }
        }
        // Covers the scroll observer and the site's 3-second fail-safe.
        const visible = () => [...document.querySelectorAll('main .reveal')].every(el => {
          for (let node = el; node; node = node.parentElement) {
            const style = getComputedStyle(node);
            if (+style.opacity < .99 || style.visibility === 'hidden' || style.display === 'none') return false;
          }
          return el.getBoundingClientRect().width > 0;
        });
        if (mode === 'no JS') assert.equal(await page.evaluate(visible), true);
        else await page.waitForFunction(visible, null, { timeout: 4500 });
        // The work card uses a stretched pseudo-element, not a box on the link itself.
        assert.ok(await page.locator('main a[href="/work/thordata"]').count());
      });
    }
  }
}

async function readerState(page, path, title) {
  await page.waitForFunction(({ path, title }) => {
    const dialog = document.querySelector('#reader-dialog');
    const reader = document.querySelector('#reader');
    return location.pathname === path && (title
      ? dialog.open && !reader.inert && reader.classList.contains('is-ready') &&
        document.querySelector('#reader-title').textContent.includes(title)
      : !dialog.open);
  }, { path, title });
}

async function archiveHistory(browser) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await scenario(browser, `archive back/forward: ${reducedMotion}`, { reducedMotion }, async page => {
      const shelf = '/archive/reading';
      const bookA = '/archive/book/B001';
      const titleA = '系统之美';
      const spine = page.locator('a[data-book-link="B001"]');
      assert.equal((await page.goto(site + shelf)).status(), 200);
      await spine.click();
      await readerState(page, bookA, titleA);
      await page.goBack();
      if (reducedMotion === 'no-preference') {
        // Ensure Forward interrupts the return timeline, rather than testing its fast path.
        await page.waitForFunction(() => {
          const reader = document.querySelector('#reader');
          return location.pathname === '/archive/reading' && reader.inert && document.querySelector('#reader-dialog').open;
        });
      } else {
        await readerState(page, shelf, null);
      }
      await page.goForward();
      await readerState(page, bookA, titleA);
      const closedByHistory = page.waitForEvent('framenavigated', {
        predicate: frame => new URL(frame.url()).pathname === shelf,
      });
      await page.keyboard.press('Escape');
      await closedByHistory;
      await readerState(page, shelf, null);
      await page.waitForFunction(() => document.activeElement?.dataset?.bookLink === 'B001');
      assert.equal(await page.locator('.travel-book').count(), 0);
    });
  }
  await scenario(browser, 'archive slow history and direct link', {}, async page => {
    const shelf = '/archive/reading';
    const path = '/archive/book/B001';
    await page.goto(site + shelf);
    await page.locator('a[data-book-link="B001"]').click();
    await readerState(page, path, '系统之美');
    await page.goBack();
    await readerState(page, shelf, null);
    await page.goForward();
    await readerState(page, path, '系统之美');
    await page.goto(site + path + '?direct=1');
    await readerState(page, path, '系统之美');
    await page.reload();
    await readerState(page, path, '系统之美');
    await page.keyboard.press('Escape');
    await readerState(page, shelf, null);
    await page.waitForFunction(() => document.activeElement?.dataset?.bookLink === 'B001');
  });
}

async function archiveRecovery(browser) {
  for (const { path, asset } of [
    { path: '/archive/reading', asset: '/archive-data.js' },
    { path: '/archive', asset: '/archive.js' },
    { path: '/archive/reading', asset: '/archive-store.js' },
  ]) {
    await scenario(browser, `archive retry: ${asset}`, { viewport: { width: 390, height: 844 } }, async page => {
      let blocks = 0;
      const match = url => url.pathname === asset;
      await page.route(match, route => { blocks++; return route.abort(); });
      await page.goto(site + path);
      const retry = page.getByRole('button', { name: '重试', exact: true });
      await retry.waitFor({ state: 'visible' });
      assert.ok(blocks > 0);
      assert.equal(new URL(page.url()).pathname, path);
      assert.equal(await page.locator('#archive-boot').isVisible(), false);
      assert.match(await page.locator('#archive-error [role="status"]').textContent(), /未能加载/);
      await page.unroute(match);
      await retry.focus();
      await Promise.all([page.waitForNavigation(), page.keyboard.press('Enter')]);
      assert.equal(new URL(page.url()).pathname, path);
      await retry.waitFor({ state: 'hidden' });
      if (path.endsWith('reading')) {
        await page.locator('a[data-book-link="B001"]').waitFor({ state: 'visible' });
      } else {
        await page.locator('#view-overview').waitFor({ state: 'visible' });
      }
    });
  }
  await scenario(browser, 'archive invalid data shows retry', { viewport: { width: 390, height: 844 } }, async page => {
    await page.route(url => url.pathname === '/archive-data.js', route => route.fulfill({
      contentType: 'application/javascript',
      body: 'window.ARCHIVE_DATA = { books: [], thoughts: [] };',
    }));
    await page.goto(site + '/archive/reading');
    await page.getByRole('button', { name: '重试', exact: true }).waitFor({ state: 'visible' });
    assert.equal(new URL(page.url()).pathname, '/archive/reading');
    assert.equal(await page.locator('#archive-boot').isVisible(), false);
  });
}

async function archiveTouch(browser) {
  await scenario(browser, 'archive touch, chapters and landing routes', { viewport: { width: 390, height: 844 }, hasTouch: true }, async page => {
    const response = await page.goto(site + '/Archive');
    assert.equal(response.status(), 200);
    assert.equal(new URL(page.url()).pathname, '/archive');
    assert.equal(response.request().redirectedFrom()?.url(), site + '/Archive');
    await page.locator('#archive-search-input').fill('系统之美');
    await page.locator('[data-result-book="B001"]').tap();
    await readerState(page, '/archive/book/B001', '系统之美');
    const chapterLink = page.locator('#right-paper .toc-item').nth(1);
    if (!(await chapterLink.count())) await page.locator('#right-paper .mobile-toc-btn').tap();
    const chapterName = (await chapterLink.locator('.toc-name').textContent()).replace(/^02\s+/, '');
    await chapterLink.tap();
    await page.locator('#right-paper .reading-title').filter({ hasText: chapterName }).waitFor();
    await page.keyboard.press('Escape');
    await readerState(page, '/archive', null);
    await page.locator('#archive-search-input').fill('');
    await page.locator('a[data-hall="reading"]').tap();
    await page.locator('a[data-book-link="B001"]').waitFor({ state: 'visible' });
    await page.locator('a[data-shelf="thought"]').tap();
    assert.equal(new URL(page.url()).pathname, '/archive/thought');
    await page.goBack();
    await page.locator('a[data-book-link="B001"]').waitFor({ state: 'visible' });
  });
}

async function sharedGraphics(browser) {
  const chromiumGPU = browser.browserType().name() === 'chromium';
  await scenario(browser, 'shared graphics URL and loading timing', {}, async page => {
    const requests = [];
    page.on('request', request => {
      const name = new URL(request.url()).pathname;
      if (/\/three(?:-[a-f0-9]{12})?\.js$/.test(name)) requests.push(name);
    });
    assert.equal((await page.goto(site + '/project')).status(), 200);
    await page.waitForTimeout(1050); // Longer than both feature preload delays.
    assert.deepEqual(requests, []);
    const compass = page.locator('#discover');
    await compass.hover();
    await page.waitForFunction(() => performance.getEntriesByType('resource').some(entry => /\/assets\/vendor\/three-[a-f0-9]{12}\.js$/.test(entry.name)));
    if (chromiumGPU) {
      await compass.locator('canvas').waitFor({ state: 'visible' });
      await compass.press('ArrowRight');
      // 甩动惯性仍在时可点击是真实行为；跳过稳定性等待，仍点击真实命中点。
      await compass.click({ force: true });
      await page.waitForFunction(() => document.querySelector('#discover').ariaBusy === 'true');
      await page.keyboard.press('Escape');
      assert.equal(await compass.getAttribute('aria-busy'), 'false');
    }
    assert.equal(new Set(requests).size, 1);
    const threeURL = requests[0];
    for (const old of ['/assets/compass-v1/three.js', '/assets/thordata-visor/three.js']) {
      const redirect = await page.request.get(site + old, { maxRedirects: 0 });
      assert.equal(redirect.status(), 302);
      assert.equal(redirect.headers().location, threeURL);
    }
    const visor = await page.goto(site + '/visor');
    assert.equal(visor.status(), 200);
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, '/work/thordata?visor=1');
    await page.waitForSelector('#visorControls .hog-key');
    await page.waitForFunction(() => [...document.querySelectorAll('link[rel="modulepreload"]')].some(link => /\/assets\/vendor\/three-[a-f0-9]{12}\.js$/.test(link.href)));
    assert.equal(await page.locator('link[rel="modulepreload"][href="' + threeURL + '"]').count(), 1);
    await page.keyboard.press('r');
    if (chromiumGPU) await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0);
    await page.waitForFunction(() => document.documentElement.dataset.optics === 'open', null, { timeout: 15000 });
    assert.equal(new Set(requests).size, 1);
  });
  await scenario(browser, 'shared graphics fallbacks in reduced motion', { reducedMotion: 'reduce' }, async page => {
    await page.goto(site + '/work/thordata?visor=1');
    await page.keyboard.press('r');
    await page.waitForFunction(() => document.documentElement.dataset.optics === 'open');
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(entry => entry.name.includes('/assets/vendor/three-'))), false);
  });
}

try {
  for (const engine of process.argv.includes('--all') ? [chromium, webkit, firefox] : [chromium]) {
    const browser = await engine.launch(engine === chromium ? { args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : engine === firefox ? { firefoxUserPrefs: { 'network.proxy.type': 0, 'network.proxy.no_proxies_on': 'localhost, 127.0.0.1, ::1' } } : {});
    try {
      console.log(engine.name(), browser.version());
      await projectPages(browser);
      await projectFocus(browser);
      await archiveHistory(browser);
      await archiveRecovery(browser);
      await archiveTouch(browser);
      await sharedGraphics(browser);
    } finally {
      await browser.close();
    }
  }
  assert.ok(executed, 'No browser scenarios matched the requested labels');
  if (failures.length) throw new AggregateError(failures, 'Site regression checks failed');
} finally {
  server.stop(true);
}
