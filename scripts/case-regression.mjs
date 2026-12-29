import { voidArticle, voidFixture, voidPublished } from './article-regression.mjs';
/* global document, window, getComputedStyle, HTMLMediaElement, AudioBufferSourceNode */
import { captureFailure } from './browser-evidence.mjs';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';
import { createPreviewServer } from './preview-server.mjs';

const root = process.env.SITE_DIST ? resolve(process.env.SITE_DIST) : fileURLToPath(new URL('../dist', import.meta.url));
const closeBytes = statSync(resolve(root, 'assets/infinite-void-v1/void-close.mp3')).size;
const server = createPreviewServer(root, 0);
const failures = [];
const site = server.url.origin;

async function check(browser, label, options, run) {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, ...options });
  const finishTrace = await captureFailure(page, label);
  let success = false;
  const errors = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  try {
    await page.bringToFront();
    await run(page);
    assert.deepEqual(errors, []);
    success = true;
    console.log('PASS', label);
  } catch (e) {
    failures.push(e);
    console.error('FAIL', label, e.message, errors);
  } finally {
    await finishTrace(!success);
    await page.close();
  }
}

// Real touch scrolling must be able to pan a magnified document without
// triggering the neighbouring page. At fit width the same swipe turns a page.
async function mobileDocument(page) {
  await page.goto(site + '/work/thordata');
  await page.locator('#visorControls .hog-key').tap();
  await page.waitForSelector('html[data-optics=open]');
  await page.locator('#ev-sop-open').tap();
  await page.locator('#ev-sop-full').tap();
  const dialog = page.locator('dialog.cs-doc-fs[open]');
  const stage = dialog.locator('[data-role=fsStage]');
  await stage.waitFor();
  const count = dialog.locator('[data-role=fsCount]');
  const client = await page.context().newCDPSession(page);
  const swipe = async () => {
    const rect = await stage.boundingBox();
    const event = (type, x) => client.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x: rect.x + x, y: rect.y + rect.height * .28 }],
    });
    const start = rect.width * .7;
    await event('touchStart', start);
    for (let i = 1; i <= 8; i++) {
      await event('touchMove', start - 11 * i);
      await page.waitForTimeout(28);
    }
    await event('touchEnd');
  };
  await page.waitForFunction(() => document.querySelector('dialog[open] [data-role=fsStage] img')?.naturalWidth > 0);
  assert.match(await count.textContent(), /^1\s*\//);
  await swipe();
  await page.waitForFunction(() => /^2\s*\//.test(document.querySelector('dialog[open] [data-role=fsCount]').textContent));
  for (let i = 0; i < 3; i++) await dialog.locator('[data-role=fsZi]').tap();
  const bounds = await stage.evaluate(el => ({
    overflow: el.scrollWidth - el.clientWidth,
    start: el.querySelector('[data-role=fsCv]').getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft,
  }));
  assert.ok(bounds.overflow > 40 && bounds.start >= -1);
  await swipe();
  await page.waitForFunction(() => document.querySelector('dialog[open] [data-role=fsStage]').scrollLeft > 0);
  assert.match(await count.textContent(), /^2\s*\//);
}

async function unlock(page) {
  await page.goto(site + '/work/thordata?visor=1');
  await page.waitForSelector('#visorControls .hog-key');
  await page.keyboard.press('r');
  await page.waitForSelector('html[data-optics="open"]', { state: 'attached', timeout: 18000 });
}

async function evidenceLinks(page) {
  await unlock(page);
  // Observe the browser's real anchor activation, but never follow external links.
  await page.evaluate(() => {
    window.openedSources = [];
    document.addEventListener('click', event => {
      const a = event.target.closest('a.cs-ev-row[href]');
      if (a && !event.defaultPrevented) window.openedSources.push(a.href);
      if (a) event.preventDefault();
    });
  });
  const links = page.locator('a.cs-ev-row[href]');
  const expected = await links.evaluateAll(nodes => nodes.map(a => a.href));
  assert.ok(expected.length);
  for (const a of await links.all()) await a.press('Enter');
  assert.deepEqual(await page.evaluate(() => window.openedSources), expected);
  const photo = page.locator('.cs-feature-media.is-pair');
  for (const key of ['Enter', 'Space']) {
    await photo.press(key);
    await page.waitForSelector('#cs-lb[open]');
    assert.equal(await page.locator('#cs-lb img').count(), 2);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#cs-lb[open]', { state: 'detached' });
    assert.equal(await photo.evaluate(el => el === document.activeElement), true);
  }
}

async function checkCharts(page, reduce) {
  const gifs = new Set();
  page.on('request', r => { if (r.url().endsWith('-launch.gif')) gifs.add(r.url()); });
  await unlock(page);
  await page.mouse.move(0, 0);
  const cells = page.locator('.cs-role-table tbody tr:not(.cs-role-row--lead) td');
  assert.ok(await cells.count());
  assert.ok(await cells.evaluateAll(nodes => nodes.every(n => getComputedStyle(n).opacity === '1')),
    'The full table cell must not be faded, including its muted label');
  const charts = page.locator('.cs-motion-fig');
  assert.equal(await charts.count(), 2);
  for (const chart of await charts.all()) await chart.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('.cs-gif-img')].every(im => im.complete && im.naturalWidth));
  assert.equal(gifs.size, reduce ? 0 : 2);
  for (const chart of await charts.all()) {
    const label = await chart.locator('.cs-motion-cap').textContent();
    assert.ok(await chart.evaluate((el, label) => {
      const cap = el.querySelector('.cs-motion-cap').getBoundingClientRect();
      const zoom = el.querySelector('.cs-feature-zoom').getBoundingClientRect();
      const name = el.getAttribute('aria-labelledby').split(' ').map(id => document.getElementById(id).textContent).join(' ');
      return cap.right <= zoom.left && name.includes(label);
    }, label));
    const img = chart.locator('img');
    assert.equal(await img.evaluate(im => im.currentSrc.endsWith('.gif')), !reduce);
    await chart.press('Enter');
    const overlay = page.locator('#cs-lb[open]');
    await overlay.waitFor();
    const toggle = overlay.locator('.cs-motion-toggle');
    const large = overlay.locator('.cs-lb-img');
    assert.equal(await large.evaluate(im => im.src.endsWith('.gif')), !reduce);
    await toggle.press('Space');
    assert.equal(await large.evaluate(im => im.src.endsWith('.gif')), reduce);
    await toggle.press('Enter');
    assert.equal(await large.evaluate(im => im.src.endsWith('.gif')), !reduce);
    await page.keyboard.press('Escape');
    await overlay.waitFor({ state: 'detached' });
    assert.equal(await chart.evaluate(el => el === document.activeElement), true);
  }
  const control = page.locator('figcaption .cs-motion-toggle').first();
  await control.click();
  await page.waitForFunction(playing => document.querySelector('.cs-gif-img').currentSrc.endsWith('.gif') === playing, reduce);
  await page.emulateMedia({ reducedMotion: reduce ? 'no-preference' : 'reduce' });
  await page.waitForFunction(playing =>
    [...document.querySelectorAll('.cs-gif-img')].every(im => im.currentSrc.endsWith('.gif') === playing), reduce);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
}

async function delayedClose(page, fallback) {
  // Hold the actual close decode. Use silent buffers to measure scheduling independent of OS codecs or volume.
  await page.addInitScript(({ bytes, fallback }) => {
    const ctx = window.AudioContext || window.webkitAudioContext;
    const closes = new WeakSet();
    window.soundLog = [];
    ctx.prototype.decodeAudioData = function (data) {
      const buffer = this.createBuffer(1, this.sampleRate, this.sampleRate);
      if (data.byteLength !== bytes) return Promise.resolve(buffer);
      closes.add(buffer);
      if (window.completeClose) return Promise.resolve(fallback ? null : buffer);
      return new Promise(done => {
        window.completeClose = () => done(fallback ? null : buffer);
      });
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.soundLog.push(closes.has(this.buffer) ? 'close' : 'open');
      return start.apply(this, args);
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (!this.src.endsWith('/void-close.mp3')) return play.call(this);
      window.soundLog.push('close');
      return Promise.resolve();
    };
    const pause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.pause = function () {
      if (this.src.endsWith('/void-close.mp3')) window.soundLog.push('stop');
      return pause.call(this);
    };
  }, { bytes: closeBytes, fallback });
  const url = voidPublished ? site + '/' + voidArticle.slice(0, -5) : site + '/__test-void';
  if (!voidPublished) await page.route(url, route => route.fulfill({ contentType: 'text/html', body: voidFixture }));
  await page.goto(url);
  const term = page.locator('.iv-term');
  const dialog = page.locator('#iv-root[open]');
  await term.click();
  await page.waitForFunction(() => window.soundLog.includes('open'));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(() => !!window.completeClose);
  await term.click();
  await dialog.waitFor();
  await page.evaluate(() => window.completeClose());
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
  assert.equal(await page.evaluate(() => window.soundLog.includes('close')), false, 'stale close during next session');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.soundLog.includes('close'));
  await term.click();
  await dialog.waitFor();
  if (fallback) assert.equal(await page.evaluate(() => window.soundLog.includes('stop')), true);
  await dialog.locator('.iv-mute').click();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => window.soundLog.filter(name => name === 'close').length), 1);
}

try {
  console.log('Article effect target:', voidPublished ? voidArticle : 'isolated fixture (article offline)');
  for (const engine of process.argv.includes('--all') ? [chromium, webkit, firefox] : [chromium]) {
    const browser = await engine.launch(engine === firefox ? { firefoxUserPrefs: { 'network.proxy.type': 0 } } : {});
    try {
      console.log(engine.name(), browser.version());
      if (engine === chromium) {
        await check(browser, 'mobile document swipe distinguishes paging from pan', { hasTouch: true, isMobile: true }, mobileDocument);
      }
      await check(browser, 'case source links and paired lightbox', {}, evidenceLinks);
      await check(browser, 'reduced motion charts', { colorScheme: 'light' }, page => checkCharts(page, true));
      await check(browser, 'animated charts', { reducedMotion: 'no-preference', colorScheme: 'dark',
        viewport: { width: 1440, height: 900 } }, page => checkCharts(page, false));
      for (const fallback of [false, true]) {
        await check(browser, 'article close sound: ' + (fallback ? 'media fallback' : 'Web Audio'), {},
          page => delayedClose(page, fallback));
      }
    } finally {
      await browser.close();
    }
  }
  if (failures.length) throw new AggregateError(failures, 'Case regression checks failed');
} finally {
  server.stop(true);
}
