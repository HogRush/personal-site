/* global document, getComputedStyle, location, window */
import { createArchiveAdapter } from '../data/archive.mjs';
import { archiveDataPath } from '../release/archive-data.mjs';
import { captureFailure } from './browser-evidence.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPreviewServer } from '../preview/server.mjs';
import { chromium, firefox, webkit } from 'playwright-core';

const root = process.env.SITE_DIST ? resolve(process.env.SITE_DIST) : fileURLToPath(new URL('../../dist', import.meta.url));
assert.ok(existsSync(resolve(root, 'index.html')), 'Run bun run build before the browser checks');
const server = createPreviewServer(root);
const dataPath = archiveDataPath(root);
const site = server.url.origin;
const failures = [];
let executed = 0;
const selected = process.argv.slice(2).filter(arg => !arg.startsWith('--'));

async function scenario(browser, label, options, run) {
  if (selected.length && !selected.some(text => label.includes(text))) return;
  executed++;
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
  page.setDefaultTimeout(6000);
  const finishTrace = await captureFailure(page, label);
  let success = false;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  try {
    await page.bringToFront();
    await run(page);
    assert.deepEqual(errors, []);
    success = true;
    console.log('PASS', label);
  } catch (error) {
    const state = await page.evaluate(() => ({ path: location.pathname,
      reader: document.querySelector('#reader-dialog')?.open,
      active: document.activeElement?.id || document.activeElement?.dataset?.bookLink })).catch(() => null);
    console.error('FAIL', label, error.message, state, errors);
    failures.push(new Error(label, { cause: error }));
  } finally {
    await finishTrace(!success);
    await page.close();
  }
}

async function projectFocus(browser) {
  await scenario(browser, 'project footer links remain reachable next to back-to-top', {
    reducedMotion: 'reduce', hasTouch: true,
  }, async page => {
    await page.goto(site + '/project');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [390, 641, 768, 769, 844, 1024, 1240, 1440]) {
      await page.setViewportSize({ width, height: width <= 844 ? 390 : 800 });
      await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await page.waitForSelector('#po-topbtn.is-visible');
      const targets = await page.locator('footer .footer-social a, #po-topbtn').evaluateAll(nodes => nodes.map(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }));
      assert.deepEqual(targets, [true, true, true, true], String(width));
    }
  });

  for (const colorScheme of ['light', 'dark']) {
    await scenario(browser, `project keyboard: ${colorScheme}`, { colorScheme, reducedMotion: 'reduce' }, async page => {
      await page.goto(site + '/project');
      await page.mouse.move(4, 4);
      const all = page.getByRole('button', { name: '全部', exact: true });
      const work = page.getByRole('button', { name: '工作项目', exact: true });
      // macOS WebKit follows Safari's default keyboard-navigation preference.
      const tab = browser.browserType().name() === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
      const total = await page.locator('.po-row').count();
      const cases = await page.locator('.po-row[data-cat="work"]').count();
      const checkCount = async count => {
        assert.equal(await page.locator('.po-row:visible').count(), count);
        assert.equal(await page.locator('#po-count').textContent(), String(count).padStart(2, '0') + ' 项内容');
        assert.equal(await page.locator('#po-empty').isVisible(), count === 0);
      };
      await checkCount(total);
      await all.focus();
      await page.keyboard.press(tab);
      assert.equal(await work.evaluate(el => el === document.activeElement && el.matches(':focus-visible')), true);
      assert.equal(await all.getAttribute('aria-pressed'), 'true');
      const outline = await work.evaluate(el => [getComputedStyle(el).outlineStyle, getComputedStyle(el).outlineWidth]);
      assert.deepEqual(outline, ['solid', '2px']);
      await page.keyboard.press('Enter');
      assert.equal(await work.getAttribute('aria-pressed'), 'true');
      await checkCount(cases);
      await page.keyboard.press('Shift+' + tab);
      assert.equal(await all.evaluate(el => el === document.activeElement), true);
      await page.keyboard.press('Space');
      await checkCount(total);
    });
  }
}

async function projectPages(browser) {
  for (const path of ['/work', '/project']) {
    for (const mode of ['normal', 'blocked', 'no JS']) {
      await scenario(browser, `${path} content: ${mode}`, { javaScriptEnabled: mode !== 'no JS' }, async page => {
        let blocks = 0;
        if (mode === 'blocked') {
          await page.route(url => url.pathname === '/assets/entries/perf-20270101/script.js', route => { blocks++; return route.abort(); });
        }
        assert.equal((await page.goto(site + path)).status(), 200);
        assert.ok(mode === 'blocked' ? blocks > 0 : blocks === 0);
        const cards = page.locator('main .reveal');
        const caseCount = await page.locator('main .work-card').count();
        assert.equal(await cards.count(), path === '/work' ? caseCount : 6);
        if (path === '/work' && !caseCount) assert.ok(await page.locator('.work-empty').isVisible());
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
        if (path === '/work') assert.equal(await page.locator('main a.work-card-link[href]').count(), caseCount);
        else assert.ok(await page.locator('main a[href="/work/thordata"]').count());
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

const archive = createArchiveAdapter({ dataFile: resolve(root, '.' + dataPath) });
const sample = archive.getBook('B001');
const needBook = sample?.group !== 'reading' || sample.chapters.length < 3;
const readerTitle = needBook ? '翻页测试' : sample.title;

// Exercise actual published collections even if a particular test book or
// resource is offline. Only the interactions requiring that item use a stub.
async function publishedArchive(browser) {
  await scenario(browser, 'archive published collections', { reducedMotion: 'reduce' }, async page => {
    for (const group of ['reading', 'thought', 'ai', 'tools']) {
      const books = group === 'reading' || group === 'thought';
      const list = books ? archive.listBooks(group) : archive.listResources(group);
      const attr = books ? 'data-book-link' : 'data-resource';
      await page.goto(site + '/archive/' + group, { waitUntil: 'domcontentloaded' });
      await page.locator('html[data-archive-ready]').waitFor({ state: 'attached' });
      const ids = await page.locator('[' + attr + ']').evaluateAll((items, key) => items.map(el => el.getAttribute(key)), attr);
      assert.deepEqual(ids, Array.from(list, item => item.id));
      if (books && !list.length) assert.ok(await page.locator('.shelf-empty').isVisible());
      if (books && list.length) {
        await page.locator('a[data-book-link]').first().press('Enter');
        await readerState(page, '/archive/book/' + list[0].id, list[0].title);
      }
    }
  });
}

function withSample(needed) {
  return (browser, label, options, run) => scenario(browser, label + (needed ? ' (synthetic)' : ''), options, async page => {
    if (needed) {
      const data = {
        books: [{ id: 'B001', group: 'reading', title: '翻页测试', author: 'Test', tag: 'Test', status: 'Test',
          cloth: '#4a5d52', w: 50, h: 226, intro: 'Test', chapters: ['甲', '乙', '丙'].map(title => ({
            title, blocks: Array.from({ length: 7 }, () => ({ type: 'p', text: '翻页测试。'.repeat(10) })),
          })) }],
        thoughts: [],
        resources: [{ id: 'A001', group: 'ai', title: 'Test', tag: 'Test', intro: 'Test', notes: ['Test'] }],
      };
      await page.route(url => url.pathname === dataPath, route => route.fulfill({
        contentType: 'application/javascript', body: 'window.ARCHIVE_DATA = ' + JSON.stringify(data) + ';',
      }));
    }
    await run(page);
  });
}
const bookScenario = withSample(needBook);
const resourceScenario = withSample(archive.getResource('A001')?.group !== 'ai');

async function archiveHistory(browser) {
  await bookScenario(browser, 'late archive entry recovers a measurable shelf and preserves the first click', {
    reducedMotion: 'reduce',
  }, async page => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/archive.js?*', async route => {
      await gate;
      await route.continue();
    });
    await page.goto(site + '/archive/reading', { waitUntil: 'commit' });
    try {
      await page.waitForSelector('html[data-archive-error] #archive-error', { timeout: 9000 });
    } finally { release(); }
    const spine = page.locator('a[data-book-link="B001"]');
    const before = await spine.elementHandle();
    assert.equal(await page.locator('#archive-error').isHidden(), true);
    const box = await spine.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    try {
      const width = await page.locator('#shelves').evaluate(el => {
        const width = el.clientWidth;
        el.style.width = (width - 8) + 'px';
        return [width, el.clientWidth];
      });
      assert.ok(width[0] > 240 && width[1] !== width[0]);
      await page.waitForTimeout(280);
      assert.equal(await before.evaluate(node => node.isConnected), true);
    } finally { await page.mouse.up(); }
    await readerState(page, '/archive/book/B001', readerTitle);
  });

  await bookScenario(browser, 'stable shelf keeps a pressed book through a resize notification', {
    reducedMotion: 'reduce',
  }, async page => {
    await page.goto(site + '/archive/reading');
    const spine = page.locator('a[data-book-link="B001"]');
    const before = await spine.elementHandle();
    const box = await spine.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    try {
      await page.evaluate(() => window.dispatchEvent(new window.Event('resize')));
      // Hold beyond the 160 ms resize debounce to exercise the real pointer sequence.
      await page.waitForTimeout(260);
      assert.equal(await before.evaluate(node => node.isConnected), true);
    } finally { await page.mouse.up(); }
    await readerState(page, '/archive/book/B001', readerTitle);
  });

  for (const reducedMotion of ['no-preference', 'reduce']) {
    await bookScenario(browser, `archive back/forward: ${reducedMotion}`, { reducedMotion }, async page => {
      const shelf = '/archive/reading';
      const bookA = '/archive/book/B001';
      const titleA = readerTitle;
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
  await bookScenario(browser, 'archive forward from grace menu', {
    viewport: { width: 390, height: 844 }, reducedMotion: 'reduce',
  }, async page => {
    const shelf = '/archive/reading';
    const book = '/archive/book/B001';
    await page.goto(site + shelf);
    await page.locator('a[data-book-link="B001"]').press('Enter');
    await readerState(page, book, readerTitle);
    await page.goBack();
    await readerState(page, shelf, null);
    await page.waitForFunction(() => document.activeElement?.dataset?.bookLink === 'B001');
    const wick = page.locator('#wick');
    await wick.click();
    await page.locator('body.lit').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('body.lit').waitFor({ state: 'detached' });
    await wick.click();
    await page.locator('#rest[open]').waitFor();
    await page.goForward();
    await readerState(page, book, readerTitle);
    assert.equal(await page.locator('dialog[open]').count(), 1);
    await page.keyboard.press('Escape');
    await readerState(page, shelf, null);
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await page.waitForFunction(() => document.activeElement?.dataset?.bookLink === 'B001');
  });
  await bookScenario(browser, 'archive slow history and direct link', {}, async page => {
    const shelf = '/archive/reading';
    const path = '/archive/book/B001';
    await page.goto(site + shelf);
    await page.locator('a[data-book-link="B001"]').click();
    await readerState(page, path, readerTitle);
    await page.goBack();
    await readerState(page, shelf, null);
    await page.goForward();
    await readerState(page, path, readerTitle);
    await page.goto(site + path + '?direct=1');
    await readerState(page, path, readerTitle);
    await page.reload();
    await readerState(page, path, readerTitle);
    await page.keyboard.press('Escape');
    await readerState(page, shelf, null);
    await page.waitForFunction(() => document.activeElement?.dataset?.bookLink === 'B001');
  });
}

async function archiveControls(browser) {
  await scenario(browser, 'archive uses the shelf category throughout the reader', { reducedMotion: 'reduce' }, async page => {
    for (const [shelf, category] of [['reading', '读书笔记'], ['thought', '个人思考']]) {
      const first = archive.listBooks(shelf)[0];
      if (!first) continue;
      await page.goto(site + '/archive/' + shelf);
      const spine = page.locator('a[data-book-link="' + first.id + '"]');
      assert.ok((await spine.getAttribute('aria-description')).endsWith(category));
      await spine.click();
      await page.locator('#reader-dialog[open] #reader.is-ready').waitFor();
      assert.equal(await page.locator('#reader-title').textContent(), '《' + first.title + '》' + category);
      assert.ok((await page.locator('#right-paper .page-label').textContent()).endsWith(category));
      await page.keyboard.press('Escape');
      await page.locator('#reader-dialog[open]').waitFor({ state: 'detached' });
    }
  });
  await bookScenario(browser, 'archive reader returns to overview controls', { reducedMotion: 'reduce' }, async page => {
    await page.goto(site + '/archive');
    await page.locator('#archive-search-input').fill(readerTitle);
    const result = page.locator('[data-result-book="B001"]');
    await result.press('Enter');
    await readerState(page, '/archive/book/B001', readerTitle);
    await page.keyboard.press('Escape');
    await readerState(page, '/archive', null);
    await page.locator('[data-result-book="B001"]:focus').waitFor();
    await page.goForward();
    await readerState(page, '/archive/book/B001', readerTitle);
    await page.goBack();
    await readerState(page, '/archive', null);
    await page.locator('[data-result-book="B001"]:focus').waitFor();
    await page.locator('#archive-random').press('Enter');
    await page.locator('#reader-dialog[open] #reader.is-ready').waitFor();
    await page.keyboard.press('Escape');
    await readerState(page, '/archive', null);
    await page.locator('#archive-random:focus').waitFor();
  });
  await bookScenario(browser, 'archive fast close keeps random focus through delayed history', { reducedMotion: 'reduce' }, async page => {
    await page.goto(site + '/archive');
    const random = page.locator('#archive-random');
    await random.focus();
    // Let a shelf paint happen before history traverses back, even on fast machines.
    await page.evaluate(() => {
      const back = window.history.back.bind(window.history);
      window.history.back = () => window.requestAnimationFrame(() => window.requestAnimationFrame(back));
      const reader = document.querySelector('#reader');
      const observer = new window.MutationObserver(() => {
        if (!reader.classList.contains('is-ready') || reader.inert) return;
        observer.disconnect();
        document.querySelector('#reader-scrim').click();
      });
      observer.observe(reader, { attributes: true });
    });
    const toBook = page.waitForURL(/\/archive\/book\//);
    await random.press('Enter');
    await toBook;
    await readerState(page, '/archive', null);
    await page.locator('#archive-random:focus').waitFor();
  });
  await bookScenario(browser, 'archive missing book and reader titles', { reducedMotion: 'reduce' }, async page => {
    const missing = page.locator('#archive-missing-book');
    await page.goto(site + '/archive/book/MISSING123?from=archive');
    await missing.waitFor();
    assert.match(await page.title(), /没有找到这本书/);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://hogrush.cc/archive');
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await missing.locator('a').press('Enter');
    await page.waitForURL(site + '/archive/reading');
    assert.equal(await missing.isVisible(), false);
    await page.locator('a[data-book-link="B001"]').press('Enter');
    await readerState(page, '/archive/book/B001', readerTitle);
    assert.ok((await page.title()).includes(readerTitle));
    await page.keyboard.press('Escape');
    await readerState(page, '/archive/reading', null);
    assert.match(await page.title(), /私人书房/);
    await page.goBack();
    await missing.waitFor();
    await page.goForward();
    await missing.waitFor({ state: 'hidden' });
    await page.goto(site + '/archive/book/b001/');
    await readerState(page, '/archive/book/b001/', readerTitle);
    assert.ok((await page.title()).includes(readerTitle));
    await page.keyboard.press('Escape');
    await readerState(page, '/archive/reading', null);
    assert.match(await page.title(), /私人书房/);
  });
  for (const width of [1440, 390]) {
    await resourceScenario(browser, `archive resource history: ${width}`, {
      viewport: { width, height: 844 }, hasTouch: width === 390,
    }, async page => {
      await page.goto(site + '/archive');
      const hall = page.locator('[data-hall="ai"]');
      const source = page.locator('[data-resource="A001"]');
      const open = page.locator('#resource-dialog[open]');
      await hall.press('Enter');
      if (width === 390) await source.tap();
      else await source.press('Enter');
      await open.waitFor();
      await page.goBack();
      await page.locator('#view-overview').waitFor();
      assert.equal(new URL(page.url()).pathname, '/archive');
      assert.equal(await open.count(), 0);
      await page.waitForFunction(() => document.activeElement?.dataset?.hall === 'ai');
      await page.goForward();
      await source.waitFor();
      assert.equal(await open.count(), 0);
      assert.ok(await source.evaluate(el => el === document.activeElement));
      await page.keyboard.press('Enter');
      await open.waitFor();
      await page.keyboard.press('Escape');
      await open.waitFor({ state: 'detached' });
      assert.ok(await source.evaluate(el => el === document.activeElement));
    });
  }

  for (const reducedMotion of ['no-preference', 'reduce']) {
    await bookScenario(browser, `archive chapter keyboard: ${reducedMotion}`, { reducedMotion }, async page => {
      const path = '/archive/book/B001';
      await page.goto(site + path);
      await readerState(page, path, readerTitle);
      const chapter = page.locator('#left-paper .toc-item').nth(1);
      await chapter.press('Enter');
      await page.locator('.turn-sheet').waitFor({ state: 'detached' });
      assert.ok(await chapter.evaluate(el => el === document.activeElement && el.getAttribute('aria-current') === 'true'));
      const number = page.locator('#right-paper .page-no');
      const before = Number(await number.textContent());
      assert.ok(before > 2);
      await page.keyboard.press('ArrowRight');
      await page.locator('.turn-sheet').waitFor({ state: 'detached' });
      assert.equal(Number(await number.textContent()), before + 1);
      assert.ok((await page.locator('#reader-status').textContent()).includes('第 ' + (before + 1) + ' 页'));
      await page.keyboard.press('ArrowLeft');
      await page.locator('.turn-sheet').waitFor({ state: 'detached' });
      assert.equal(Number(await number.textContent()), before);
    });
  }

  await bookScenario(browser, 'archive mobile directory and rotation', {
    viewport: { width: 390, height: 844 }, hasTouch: true,
  }, async page => {
    const path = '/archive/book/B001';
    await page.goto(site + path);
    await readerState(page, path, readerTitle);
    const toc = page.locator('#right-paper .mobile-toc-btn');
    const chapter = page.locator('#right-paper .toc-item').nth(1);
    await toc.tap();
    await chapter.tap();
    const title = page.locator('#right-paper .reading-title');
    const text = await title.textContent();
    const mark = () => page.evaluate(() => window.localStorage.getItem('hogrush.archive.bookmark.v1'));
    const saved = await mark();
    assert.equal(JSON.parse(saved).chapter, 1);
    await toc.tap();
    await chapter.focus();
    for (const [width, height] of [[390, 825], [1080, 720], [390, 844]]) {
      const old = await page.locator('#reader').evaluate(el => el.style.cssText);
      await page.setViewportSize({ width, height });
      await page.waitForFunction(old => document.querySelector('#reader').style.cssText !== old, old);
      const item = width === 390 ? chapter : page.locator('#left-paper .toc-item').nth(1);
      assert.ok(await item.isVisible());
      assert.ok(await item.evaluate(el => el === document.activeElement && el.getAttribute('aria-current') === 'true'));
      if (width > 760) assert.equal(await page.locator('#reader-leaf').evaluate(el => getComputedStyle(el).opacity), '1');
      assert.equal(await mark(), saved);
    }
    assert.equal(await page.locator('#right-paper .page-no').textContent(), '01');
    await page.keyboard.press('Enter');
    assert.equal(await title.textContent(), text);
    const visible = Number(await page.locator('#right-paper .page-no').textContent());
    assert.ok((await page.locator('#reader-status').textContent()).includes('第 ' + visible + ' 页'));
    assert.ok(await page.locator('#reader').evaluate(el => el.contains(document.activeElement)));
  });

  await scenario(browser, 'archive empty shelf disables random', {}, async page => {
    await page.route(url => url.pathname === dataPath, route => route.fulfill({
      contentType: 'application/javascript',
      body: 'window.ARCHIVE_DATA = { books: [], thoughts: [], resources: [] };',
    }));
    await page.goto(site + '/archive');
    assert.ok(await page.locator('#archive-random').isDisabled());
    await page.locator('[data-hall="reading"]').click();
    await page.locator('.shelf-empty').waitFor();
    assert.equal(await page.locator('#reader-dialog[open]').count(), 0);
  });
}

async function archiveRecovery(browser) {
  for (const { path, asset } of [
    { path: '/archive/reading', asset: dataPath },
    { path: '/archive', asset: '/assets/entries/fast-20270102/archive.js' },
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
        await page.locator(archive.listBooks('reading').length ? 'a[data-book-link]' : '.shelf-empty')
          .first().waitFor({ state: 'visible' });
      } else {
        await page.locator('#view-overview').waitFor({ state: 'visible' });
      }
    });
  }
  await scenario(browser, 'archive invalid data shows retry', { viewport: { width: 390, height: 844 } }, async page => {
    await page.route(url => url.pathname === dataPath, route => route.fulfill({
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
  await bookScenario(browser, 'archive touch, chapters and landing routes', { viewport: { width: 390, height: 844 }, hasTouch: true }, async page => {
    const response = await page.goto(site + '/Archive');
    assert.equal(response.status(), 200);
    assert.equal(new URL(page.url()).pathname, '/archive');
    assert.equal(response.request().redirectedFrom()?.url(), site + '/Archive');
    await page.locator('#archive-search-input').fill(readerTitle);
    await page.locator('[data-result-book="B001"]').tap();
    await readerState(page, '/archive/book/B001', readerTitle);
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
    const compass = page.locator('#discover[data-compass-ready="1"]');
    await compass.waitFor();
    await page.mouse.move(4, 4);
    const [three] = await Promise.all([
      page.waitForResponse(response => /\/assets\/vendor\/three-[a-f0-9]{12}\.js$/.test(response.url())),
      compass.hover(),
    ]);
    assert.equal(three.status(), 200);
    assert.equal(await three.finished(), null);
    if (chromiumGPU) {
      await compass.locator('canvas').waitFor({ state: 'visible' });
      await compass.press('ArrowRight');
      // The spinning control can move under the sticky header if the driver
      // auto-scrolls to the top edge. Hit its visible center with a real mouse.
      const point = await compass.evaluate(button => {
        button.scrollIntoView({ block: 'center', behavior: 'instant' });
        const box = button.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        return { x, y, hitsButton: button.contains(document.elementFromPoint(x, y)) };
      });
      assert.ok(point.hitsButton);
      await page.mouse.click(point.x, point.y);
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
    const trigger = page.locator('#visorControls .hog-key');
    await trigger.waitFor();
    await page.waitForTimeout(1250);
    assert.equal(await page.locator('link[rel="modulepreload"]').count(), 0);
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
      .some(entry => /(?:three-[a-f0-9]{12}|thordata-(?:visor|identity))\.js(?:$|[?])/.test(entry.name))), false);
    await trigger.focus();
    await page.waitForFunction(() => [...document.querySelectorAll('link[rel="modulepreload"]')].some(link => /\/assets\/vendor\/three-[a-f0-9]{12}\.js$/.test(link.href)));
    assert.equal(await page.locator('link[rel="modulepreload"][href="' + threeURL + '"]').count(), 1);
    await page.keyboard.press('r');
    if (chromiumGPU) await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0);
    await page.waitForFunction(() => document.documentElement.dataset.optics === 'open', null, { timeout: 15000 });
    assert.equal(new Set(requests).size, 1);
  });
  for (const action of ['click', 'touch', 'keyboard']) {
    await scenario(browser, 'visor first intent and import fallback: ' + action, {
      viewport: { width: action === 'click' ? 1440 : 390, height: 844 },
      hasTouch: action === 'touch',
    }, async page => {
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      await page.route(url => url.pathname === '/work/thordata-visor.js', async route => {
        await gate;
        await route.abort();
      });
      try {
        await page.goto(site + '/work/thordata?visor=1');
        const button = page.locator('#visorControls .hog-key');
        await button.waitFor();
        const requested = page.waitForRequest(request => new URL(request.url()).pathname === '/work/thordata-visor.js');
        if (action === 'click') await button.click();
        else if (action === 'touch') await button.tap();
        else await page.keyboard.press('r');
        await requested;
        assert.equal(await button.getAttribute('aria-busy'), 'true');
        release();
        await page.waitForSelector('html[data-optics="open"]');
        assert.equal(await page.locator('#visorControls').count(), 0);
        assert.equal(await page.locator('#main .cs-feature-media[inert], #main .cs-doc-primary[inert]').count(), 0);
        assert.ok(await page.locator('#case-title').isVisible());
      } finally {
        release();
      }
    });
  }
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
      await publishedArchive(browser);
      await archiveHistory(browser);
      await archiveControls(browser);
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
