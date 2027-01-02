/* global document, window, getComputedStyle */
// Run against the built site only. No storage or browser profile is shared with visitors.
import { captureFailure } from './browser-evidence.mjs';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { file as foleyFile } from '../../src/effects/home/hog-v1/clips.js';
import { createPreviewServer } from '../preview/server.mjs';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';

const root = fileURLToPath(new URL('../../dist/', import.meta.url));
const server = createPreviewServer(root);
const home = server.url.href;
const failures = [];

async function checkLandingResize(page) {
  const world = await page.getAttribute('html', 'data-world');
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: viewport.width - 42, height: viewport.height - 65 });
  await page.evaluate(() => new Promise(done => window.requestAnimationFrame(() => window.requestAnimationFrame(() => done()))));
  assert.ok(world);
  assert.equal(await page.getAttribute('html', 'data-world'), world);
  assert.equal(await page.locator('#rift-return').isVisible(), true);
  assert.equal(await page.locator('html[data-jumping], body > [inert]').count(), 0);
  await page.setViewportSize(viewport);
}

async function scenario(browser, label, options, check) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  const page = await context.newPage();
  const finishTrace = await captureFailure(page, label);
  let success = false;
  const errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', res => {
    if (res.status() >= 400) errors.push(`${res.status()} ${res.url()}`);
  });
  try {
    await page.bringToFront();
    await check(page);
    assert.deepEqual(errors, []);
    success = true;
    console.log('PASS', label);
  } catch (error) {
    failures.push(new Error(label + ': ' + error.message + ' ' + errors.join(', '), { cause: error }));
    console.error('FAIL', label, error.message);
  } finally {
    await finishTrace(!success);
    await context.close();
  }
}

async function mobileEffects(browser) {
  await scenario(browser, 'mobile glove stays anchored and clears reading and tap targets', {
    hasTouch: true, reducedMotion: 'reduce',
  }, async page => {
    await page.goto(home + '#top');
    await page.waitForSelector('html[data-hog-ready]');
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[320, 568], [390, 844], [390, 680], [844, 390]]) {
      await page.setViewportSize({ width, height });
      const result = await page.evaluate(async () => {
        const root = document.documentElement;
        const glove = document.querySelector('[data-infinity-glove]');
        const dock = document.querySelector('.inf-dock');
        const settle = () => new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
        window.scrollTo({ top: 0, behavior: 'instant' });
        await settle();
        const box = dock.getBoundingClientRect();
        const obstructed = [];
        const obstacles = '.hero-actions .btn,.contact-actions .btn,.mail-link,.card-glyph,.card-link,.footer-social .icon-btn';
        const bodyText = '.about-body p,.section-title,.hero-sub,.hero-trait,.card-title,.card-desc,.contact-line,.home-footer-copy,.home-footer-motto';
        for (const el of document.querySelectorAll(obstacles + ',' + bodyText)) {
          const range = document.createRange();
          range.selectNodeContents(el);
          const rects = el.matches(obstacles) ? el.getClientRects() : range.getClientRects();
          if ([...rects].some(r => r.width && r.height && r.bottom > box.top && r.right > box.left + .2 && r.left < box.right)) {
            obstructed.push(el.className);
          }
        }
        const offsets = [];
        for (const part of [0, .09, .25, .56, .81, 1, .93, .41, .14, 0]) {
          window.scrollTo({ top: (root.scrollHeight - window.innerHeight) * part, behavior: 'instant' });
          await settle();
          const rect = glove.getBoundingClientRect();
          offsets.push(window.innerHeight - rect.bottom);
        }
        return { obstructed, offsets, width: box.width, overflow: root.scrollWidth - window.innerWidth };
      });
      assert.equal(result.overflow, 0);
      assert.deepEqual(result.obstructed, [], String(width));
      assert.ok(result.width >= 44 && Math.max(...result.offsets) - Math.min(...result.offsets) < 1);
    }
  });

  await scenario(browser, 'mobile snap uses a continuous contour on the primary button', {
    hasTouch: true, deviceScaleFactor: 3, reducedMotion: 'no-preference',
  }, async page => {
    await page.clock.install({ time: new Date('2026-01-01T08:00:00Z') });
    await page.goto(home + '#top');
    await page.waitForSelector('html[data-hog-ready]');
    await page.evaluate(() => document.fonts.ready);
    await page.clock.pauseAt(new Date('2026-01-01T08:01:00Z'));
    // Limit deterministic randomness to the synchronous shuffle of 19 targets.
    await page.evaluate(() => {
      const original = Math.random;
      let count = 0;
      let seed = 85138229;
      Math.random = () => count++ < 18 ? .9999 : ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      try { document.querySelector('[data-infinity-glove]').click(); }
      finally { Math.random = original; }
    });
    for (const ms of [1350, 1360, 670, 690, 780]) await page.clock.fastForward(ms);
    const cut = await page.locator('.hero-actions').evaluate(el => ({
      path: el.style.getPropertyValue('--inf-cut'), computed: getComputedStyle(el).clipPath,
    }));
    assert.notEqual(cut.computed, 'none');
    assert.doesNotMatch(cut.path, /[HV]|NaN|Infinity/);
    const points = [...cut.path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)];
    const sloped = points.filter((p, i) => i && p[0][0] === 'L' && p[1] !== points[i-1][1] && p[2] !== points[i-1][2]);
    assert.ok(sloped.length > 5, 'Expected an irregular ash front rather than rectangular cutouts');
  });
}

async function basics(browser) {
  for (const disabled of [true, false]) {
    await scenario(browser, disabled ? 'JS disabled' : 'shared script missing', {
      viewport: { width: 320, height: 640 }, javaScriptEnabled: !disabled,
    }, async page => {
      if (!disabled) await page.route('**/script.js?*', route => route.abort());
      await page.goto(home + '#about');
      const content = await page.locator('.reveal').evaluateAll(nodes =>
        nodes.filter(el => getComputedStyle(el).opacity !== '1').map(el => el.className));
      assert.deepEqual(content, []);
      if (!disabled) {
        await page.reload();
        assert.equal(await page.locator('main').evaluate(el => getComputedStyle(el).opacity), '1');
      }
      assert.equal(await page.locator('#site-nav a:visible').count(), 3);
      assert.equal(await page.locator('#nav-toggle').isVisible(), false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
      await page.locator('#site-nav a[href="/blog"]').click();
      assert.equal(new URL(page.url()).pathname, '/blog');
    });
  }
  await scenario(browser, 'reduced motion and touch', { reducedMotion: 'reduce', hasTouch: true }, async page => {
    await page.goto(home);
    assert.equal(await page.locator('#takeoff[open], #flight-preload').count(), 0);
    assert.equal(await page.locator('#about .reveal').first().evaluate(el => getComputedStyle(el).transitionDuration), '0s');
    assert.equal(await page.locator('.hero-traits').evaluate(el => getComputedStyle(el).display), 'grid');
    for (const id of ['#theme-toggle', '#nav-toggle']) {
      const box = await page.locator(id).boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
    }
    await page.tap('#nav-toggle');
    await page.waitForSelector('#site-nav.is-open');
    await page.tap('.hero-title-lead');
    assert.equal(await page.getAttribute('#nav-toggle', 'aria-expanded'), 'false');
    await page.locator('#nav-toggle').press('Enter');
    assert.equal(await page.getAttribute(':focus', 'href'), '#about');
    await page.keyboard.press('Escape');
    assert.equal(await page.getAttribute(':focus', 'id'), 'nav-toggle');
    for (const mode of ['light', 'dark', 'system']) {
      await page.tap('#theme-toggle');
      assert.equal(await page.getAttribute('html', 'data-theme'), mode);
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForSelector('.site-header[data-compact="true"]');
    for (const width of [390, 769]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForFunction(() => {
        const dock = document.querySelector('.inf-dock').getBoundingClientRect();
        const text = document.querySelector('.contact-line').getBoundingClientRect();
        return dock.bottom <= text.top || dock.top >= text.bottom || dock.left >= text.right;
      });
    }
    assert.equal(await page.locator('.paper-fx').count(), 0);
  });

  await scenario(browser, 'navigation during a pending foley warm-up keeps the next page usable', {
    reducedMotion: 'reduce', hasTouch: true,
  }, async page => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/foley-*.mp3', async route => {
      await gate;
      await route.continue().catch(() => {});
    });
    const started = page.waitForRequest('**/foley-*.mp3');
    try {
      await page.goto(home + '#about');
      await started;
      await page.tap('#nav-toggle');
      await page.tap('#site-nav a[href="/project"]');
      await page.waitForURL('**/project');
      await page.tap('#nav-toggle');
      await page.waitForSelector('#site-nav.is-open');
    } finally { release(); }
  });

  await scenario(browser, 'a late header image cannot pull passive jump and charge images into load', {
    deviceScaleFactor: 3, hasTouch: true,
  }, async page => {
    // Keep the brand image outstanding past flightready. At this density
    // the visible hero uses 266px and only the jump stamp needs 133px.
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route(/\/assets\/hogrush-logo-(116|232)\.webp$/, async route => {
      await pending;
      await route.continue();
    });
    const stamp = '/assets/hogrush-logo-133.webp';
    const coat = '/assets/hog-v1/charge-coat.';
    const images = [];
    page.on('request', req => {
      const path = new URL(req.url()).pathname;
      if (path === stamp || path.startsWith(coat)) images.push(path);
    });
    try {
      await page.goto(home + '?intro=1', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('html[data-hog-ready] #takeoff[open].ready');
      assert.equal(await page.evaluate(() => document.readyState), 'interactive');
      assert.deepEqual(images, []);
    } finally {
      release();
    }
    await page.waitForLoadState('load');
    await page.waitForFunction(([stamp, coat]) => {
      const urls = window.performance.getEntriesByType('resource').map(entry => entry.name);
      return urls.some(url => url.endsWith(stamp)) && urls.some(url => url.includes(coat));
    }, [stamp, coat]);
    assert.equal(images.filter(path => path === stamp).length, 1);
  });

  await scenario(browser, 'intro plays once per tab session; reload no, new tab and external entry play', {
    viewport: { width: 1280, height: 800 },
  }, async page => {
    // First visit in a fresh tab: plays and marks this tab session.
    await page.goto(home, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#takeoff[open]');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('hogrush.home.intro')), 'seen');
    await page.waitForSelector('#takeoff', { state: 'detached' });
    // Reload and same-tab address-bar re-entry keep the tab mark: no replay.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#takeoff[open], #flight-preload').count(), 0);
    await page.goto(home, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#takeoff[open], #flight-preload').count(), 0);
    // A brand-new tab has its own empty session mark: plays again, and its reload stays quiet.
    const tab = await page.context().newPage();
    const tabErrors = [];
    tab.on('pageerror', error => tabErrors.push(error.message));
    await tab.goto(home, { waitUntil: 'domcontentloaded' });
    await tab.waitForSelector('#takeoff[open]');
    await tab.waitForSelector('#takeoff', { state: 'detached' });
    await tab.reload({ waitUntil: 'domcontentloaded' });
    await tab.waitForTimeout(300);
    assert.equal(await tab.locator('#takeoff[open], #flight-preload').count(), 0);
    assert.deepEqual(tabErrors, []);
    await tab.close();
    // Re-entering from an external site counts as a new entry even in this marked tab.
    await page.goto(home, { referer: 'http://example.com/share', waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#takeoff[open]');
    // The explicit preview flag still forces playback without consuming the mark.
    await page.goto(home + '?intro=1', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#takeoff[open]');
  });
}

async function checkCrackedTheme(page, charge, mode) {
  const toggle = page.locator('#theme-toggle');
  assert.equal(await toggle.getAttribute('title'), null);
  assert.equal(await toggle.getAttribute('aria-description'), null);
  assert.equal(await toggle.getAttribute('data-charge'), String(charge));
  assert.equal(await toggle.getAttribute('data-crack'), String(charge + 1));
  assert.equal(await page.getAttribute('html', 'data-theme'), mode);
  assert.equal(await toggle.getAttribute('data-mode'), mode);
  const dark = mode === 'dark' || (mode === 'system' && await page.evaluate(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches));
  assert.equal(await page.locator('html.dark').count(), Number(dark));

  // At full charge the visible SVG can move out of the button into #rift-signal.
  const icon = { system: 'monitor', light: 'sun', dark: 'moon' }[mode];
  const shattered = page.locator('.rift-shatter-svg');
  assert.ok(await shattered.isVisible());
  assert.equal(await shattered.getAttribute('data-shatter-mode'), mode);
  assert.equal(await shattered.locator('#rift-geo').innerHTML(), await toggle.locator('> .icon-' + icon).innerHTML());
}

async function realCharge(browser) {
  await scenario(browser, 'world styles wait for intent and late requests respect Escape', {
    reducedMotion: 'reduce',
  }, async page => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const worldRequests = new Set();
    page.on('request', req => {
      const path = new URL(req.url()).pathname;
      if (/\/rift-v1\/(?:world-(?:nav|content)\.css|logos\/)/.test(path)) worldRequests.add(path);
    });
    await page.route('**/world-content.css?*', async route => {
      await gate;
      await route.continue();
    });
    try {
      await page.goto(home + '#top');
      await page.waitForSelector('html[data-hog-ready]');
      await page.locator('#theme-toggle').press('Enter');
      assert.equal(worldRequests.size, 0);
      await page.locator('#hero-hog-btn').press('ArrowLeft');
      const toggle = page.locator('#theme-toggle');
      for (let i = 0; i < 4; i++) await toggle.press('Enter');
      await page.waitForSelector('#theme-toggle[aria-busy="true"]');
      await page.waitForFunction(() => ['sky', 'film'].every(id => document.getElementById(id).width > 1));
      const complete = page.waitForResponse('**/world-content.css?*');
      await page.keyboard.press('Escape');
      assert.deepEqual(await transitBuffers(page), [[1, 1], [1, 1]]);
      release();
      await complete;
      await page.waitForFunction(() => !!document.querySelector('link[href*="world-content.css"]')?.sheet);
      assert.equal(await page.locator('html[data-world],html[data-jumping],#theme-toggle[aria-busy],#theme-toggle[data-crack]').count(), 0);
      await page.locator('#hero-hog-btn').press('ArrowLeft');
      for (let i = 0; i < 4; i++) await toggle.press('Enter');
      await page.waitForSelector('html[data-world]');
      assert.equal(worldRequests.size, 8);
    } finally { release(); }
  });

  await scenario(browser, 'a retried world stylesheet retains its cascade position', {
    reducedMotion: 'reduce',
  }, async page => {
    let attempts = 0;
    await page.route('**/world-nav.css?*', route => ++attempts === 1 ? route.abort() : route.continue());
    await page.goto(home + '#top');
    const jump = async () => {
      await page.locator('#hero-hog-btn').press('ArrowLeft');
      for (let i = 0; i < 4; i++) await page.locator('#theme-toggle').press('Enter');
      await page.waitForSelector('#theme-toggle:not([aria-busy])');
    };
    await jump();
    // A fast first failure may already have retried on the fourth tap.
    if (!await page.locator('html[data-world]').count()) await jump();
    await page.waitForSelector('html[data-world]');
    assert.equal(attempts, 2);
    assert.deepEqual(await page.locator('link[rel=stylesheet][href*="/rift-v1/world-"]').evaluateAll(links =>
      links.map(link => link.sheet && link.href.split('?')[0].split('/').pop())), ['world-nav.css', 'world-content.css']);
  });

  await scenario(browser, 'a failed skyline import retries without trapping the world toggle', {
    reducedMotion: 'reduce',
  }, async page => {
    let attempts = 0;
    await page.route('**/ruins.js?*', route => ++attempts === 1 ? route.abort() : route.continue());
    await page.goto(home + '#top');
    await page.waitForSelector('html[data-hog-ready]');
    assert.equal(attempts, 0);
    const toggle = page.locator('#theme-toggle');
    for (let i = 0; i < 2; i++) {
      await page.locator('#hero-hog-btn').press('ArrowLeft');
      for (let j = 0; j < 4; j++) await toggle.press('Enter');
      await page.waitForSelector('#theme-toggle:not([aria-busy])');
      if (await page.locator('html[data-world]').count()) break;
    }
    await page.waitForSelector('html[data-world]');
    assert.equal(attempts, 2);
    await page.click('#rift-return');
    await page.waitForSelector('html:not([data-world])');
    assert.deepEqual(await transitBuffers(page), [[1, 1], [1, 1]]);
  });

  await scenario(browser, 'rewind restores a pending charge across repeated motion changes', {
    reducedMotion: 'reduce', viewport: { width: 1024, height: 800 },
  }, async page => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/world-nav.css?*', async route => {
      await gate;
      await route.continue();
    });
    try {
      await page.goto(home + '#top');
      await page.locator('#hero-hog-btn').press('ArrowLeft');
      for (let i = 0; i < 4; i++) await page.locator('#theme-toggle').press('Enter');
      await page.waitForSelector('#theme-toggle[aria-busy]');
      await page.click('[data-infinity-glove]');
      const loaded = page.waitForResponse('**/world-nav.css?*');
      release();
      await (await loaded).finished();
      assert.equal(await page.locator('#theme-toggle[aria-busy], #theme-toggle[data-crack], html[data-world]').count(), 0);
      await page.click('[data-infinity-rewind]');
      await page.waitForSelector('#theme-toggle[data-charge="3"][data-crack="4"]');
      for (let i = 0; i < 2; i++) {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.waitForSelector('html[data-rift-stage="4"] #rift-signal .rift-shatter-svg');
        assert.equal(await page.locator('.rift-pane:visible').count(), 2);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForSelector('html:not([data-rift-stage])');
        assert.equal(await page.locator('#rift-signal, html[data-world], .rift-pane:visible').count(), 0);
      }
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#theme-toggle[data-crack], [data-snap-gone]').count(), 0);
    } finally { release(); }
  });

  await scenario(browser, 'reduced motion: pull, charge, jump and keyboard return', {
    viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce',
  }, async page => {
    await page.goto(home + '#top');
    await page.waitForSelector('html[data-hog-ready]');
    const targets = await page.locator('[data-snap-target]').elementHandles();
    assert.equal(targets.length, 19);
    const box = await page.locator('#hero-hog-btn').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 142, y, { steps: 10 });
    await page.mouse.up();
    await page.waitForSelector('#theme-toggle[data-crack="1"]');
    assert.equal(await page.locator('#hog-stage > *, .is-aftershock, .rift-shard').count(), 0);
    for (let i = 0; i < 4; i++) await page.locator('#theme-toggle').press('Enter');
    await page.waitForSelector('html[data-world]:not([data-jumping])');
    await checkLandingResize(page);
    assert.equal(await page.locator('#stage').isHidden(), true);
    await page.locator('#rift-return').press('Enter');
    await page.waitForSelector('html[data-hog-ready]:not([data-world])');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'theme-toggle');
    assert.equal(await page.getAttribute('html', 'data-theme'), 'system');
    for (const el of targets) assert.ok(await el.evaluate(node => node.isConnected && !node.closest('[inert]')));
  });

  await scenario(browser, 'late charge texture cannot launch a cancelled rush', {}, async page => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/charge-coat.*', async route => {
      await gate;
      await route.continue();
    });
    await page.goto(home + '#top', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('html[data-hog-ready]');
    const hog = page.locator('#hero-hog-btn');
    await page.evaluate(() => {
      window.rushImpacts = [];
      document.addEventListener('hogrush:wall-impact', e => window.rushImpacts.push(e.detail));
    });
    await hog.press('ArrowLeft');
    await page.waitForFunction(() => document.getElementById('hero-hog-note').textContent === '正在准备冲锋…');
    await page.keyboard.press('Escape');
    const texture = page.waitForResponse('**/charge-coat.*');
    release();
    await (await texture).finished();
    await page.waitForTimeout(350);
    assert.equal(await page.locator('#hog-stage > *, .hog-hidden').count(), 0);
    assert.deepEqual(await page.evaluate(() => window.rushImpacts), []);

    // The next explicit action must still launch and retain its audio/impact timing.
    await hog.press('ArrowLeft');
    await page.waitForSelector('#theme-toggle[data-crack="1"]');
    const impacts = await page.evaluate(() => window.rushImpacts);
    assert.equal(impacts.length, 1);
    assert.deepEqual(impacts[0].echo, { tremor: 450, crack: 650 });
    assert.ok(impacts[0].impactAt > 0);
  });

  await scenario(browser, 'keyboard exit cancels transit and preserves existing inert regions', {
    viewport: { width: 1440, height: 900 },
  }, async page => {
    await page.goto(home + '#top');
    await page.waitForSelector('html[data-hog-ready]');
    await page.locator('#hero-hog-btn').press('ArrowLeft');
    await page.waitForSelector('#theme-toggle[data-crack="1"]');
    await page.locator('.site-footer').evaluate(footer => { footer.inert = true; });
    const toggle = page.locator('#theme-toggle');
    for (let i = 0; i < 4; i++) await toggle.press('Enter');
    await page.waitForSelector('html[data-jumping]');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
    await checkTransitFocus(page);
    assert.equal(await page.locator('#rift-exit').evaluate(el => getComputedStyle(el).clipPath), 'none');
    await page.keyboard.press('Enter');
    await page.waitForSelector('html[data-hog-ready]:not([data-world]):not([data-jumping])');
    assert.equal(new URL(page.url()).pathname, '/');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'theme-toggle');
    assert.equal(await page.locator('body > [inert]').count(), 1);
    assert.equal(await page.locator('.site-footer[inert]').count(), 1);
    assert.equal(await page.locator('#stage').isHidden(), true);
    await page.keyboard.press('Enter');
    assert.equal(await toggle.getAttribute('data-mode'), 'light');
  });
}

async function homeDetails(browser) {
  for (const fallback of ['reduced motion', 'missing glass module']) {
    const reduced = fallback === 'reduced motion';
    await scenario(browser, 'charging cycles themes starting from dark: ' + fallback, {
      colorScheme: 'dark', reducedMotion: reduced ? 'reduce' : 'no-preference', hasTouch: true,
    }, async page => {
      let blocked = 0;
      if (!reduced) await page.route('**/peak-glass.js?*', route => { blocked++; return route.abort(); });
      await page.goto(home + '#top');
      await page.waitForSelector('html[data-hog-ready]');
      const toggle = page.locator('#theme-toggle');
      await toggle.tap();
      await toggle.tap();
      assert.equal(await toggle.getAttribute('data-mode'), 'dark');
      await page.locator('#hero-hog-btn').press('ArrowLeft');
      await page.waitForSelector('#theme-toggle[data-crack="1"]');
      await page.waitForSelector('.hog-hidden', { state: 'detached', timeout: 9000 });
      await checkCrackedTheme(page, 0, 'dark');
      for (const [i, mode] of ['system', 'light', 'dark'].entries()) {
        assert.match(await toggle.getAttribute('aria-label'), /点击切换为/);
        await toggle.tap();
        await checkCrackedTheme(page, i + 1, mode);
      }
      assert.ok(reduced || blocked > 0);
      assert.match(await toggle.getAttribute('aria-label'), /穿越宇宙/);
      assert.equal(await page.locator('#rift-signal').count(), 0);
      if (reduced) {
        await page.tap('[data-infinity-glove]');
        assert.equal(await toggle.getAttribute('data-charge'), '0');
        await page.tap('[data-infinity-glove]');
        await page.waitForSelector('[data-finale="ready"]', { state: 'attached' });
        assert.equal(await page.locator('[data-rift-stage], #rift-signal').count(), 0);
        await page.tap('[data-infinity-glove]');
        await page.waitForSelector('#theme-toggle[data-charge="3"][data-crack="4"]');
        await toggle.tap();
        await page.waitForSelector('html[data-world]:not([data-jumping])');
        assert.equal(await page.locator('#theme-toggle[data-healing]').count(), 0);
        await page.tap('#rift-return');
        await page.waitForSelector('html:not([data-world]):not([data-jumping])');
        await toggle.tap();
        assert.equal(await toggle.getAttribute('data-mode'), 'system');
      }
    });
  }

  await scenario(browser, 'stones ignore Enter and support selection and recovery with Space', {
    viewport: { width: 320, height: 640 }, reducedMotion: 'reduce',
  }, async page => {
    const gems = [];
    page.on('request', r => { if (/(time|power)-(turn|still)\.webp/.test(r.url())) gems.push(new URL(r.url()).pathname); });
    await page.goto(home + '#top');
    const infinity = page.locator('[data-infinity]');
    const glove = page.locator('[data-infinity-glove]');
    const power = page.locator('[data-infinity-pick-power]');
    const time = page.locator('[data-time-prompt]');
    const restore = page.locator('[data-infinity-void-restore]');
    const initial = await page.title();
    assert.deepEqual(gems, []);
    await glove.press('Enter');
    await page.keyboard.press('Enter');
    assert.equal(await infinity.getAttribute('data-stage'), '0');
    for (const choice of ['glove', 'time', 'power']) {
      await glove.press('Space');
      await page.locator('[data-infinity-rewind]').press('Enter');
      assert.equal(await infinity.getAttribute('data-stage'), '1');
      await glove.press('Space');
      await page.waitForSelector('[data-finale="ready"]', { state: 'attached' });
      assert.equal(await glove.getAttribute('aria-describedby'), 'inf-end-instruction');
      assert.equal(await time.isVisible(), false);
      assert.equal(await power.isEnabled(), false);
      await glove.press('Enter');
      assert.equal(await infinity.getAttribute('data-finale'), 'ready');
      await time.waitFor({ state: 'visible' });
      assert.equal(await power.isEnabled(), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
      assert.equal(await time.getAttribute('aria-disabled'), 'false');
      if (choice === 'time') {
        await time.press('Enter');
        assert.equal(await infinity.getAttribute('data-finale'), 'ready');
        await time.press('Space');
        assert.equal(await glove.evaluate(el => document.activeElement === el), true);
      } else if (choice === 'power') {
        await power.press('Enter');
        assert.equal(await infinity.getAttribute('data-finale-intent'), null);
        await power.press('Space');
        assert.equal(await glove.evaluate(el => document.activeElement === el), true);
        assert.equal(await glove.getAttribute('aria-describedby'), 'inf-power-message');
        assert.equal(await power.getAttribute('aria-disabled'), 'true');
        assert.equal(await time.getAttribute('aria-disabled'), 'true');
        assert.equal(await time.evaluate(el => el.tabIndex), -1);
        await time.evaluate(el => el.click());
        assert.equal(await infinity.getAttribute('data-finale-intent'), 'power');
        assert.match(await page.locator('.inf-a11y').textContent(), /已唤醒/);
        await page.keyboard.press('Enter');
        assert.equal(await infinity.getAttribute('data-finale'), 'ready');
        await page.keyboard.press('Space');
        await page.waitForSelector('[data-finale="destroyed"]', { state: 'attached' });
        await page.setViewportSize({ width: 844, height: 390 });
        await page.locator('[data-infinity-err-detail]').press('Enter');
        const exit = await restore.boundingBox();
        assert.ok(exit && exit.y >= 0 && exit.y + exit.height <= 390, 'landscape restore button in viewport');
        assert.match(await page.locator('[data-infinity-err-feedback]').textContent(), /410/);
        await restore.press('Enter');
        assert.equal(await infinity.getAttribute('data-finale'), 'destroyed');
        await restore.press('Space');
      } else await glove.press('Space');
      await page.waitForSelector('[data-infinity][data-stage="0"]', { state: 'attached' });
      assert.equal(await page.locator('[data-snap-gone], [data-infinity-finale], [data-finale-intent], [data-retract]').count(), 0);
      assert.equal(await page.title(), initial);
    }
    assert.ok(gems.some(url => url.includes('time-still')) && gems.some(url => url.includes('power-still')));
    assert.ok(!gems.some(url => url.includes('-turn')));
  });

  await scenario(browser, 'dark opening, title cycle, nap and wake', {
    colorScheme: 'dark', hasTouch: true,
  }, async page => {
    await page.goto(home + '?intro=1', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('html.dark #takeoff[open].ready');
    const paper = await page.locator('#takeoff canvas').first().evaluate(canvas =>
      Array.from(canvas.getContext('2d').getImageData(canvas.width - 1, 0, 1, 1).data));
    assert.ok(paper[3] === 255 && Math.max(...paper.slice(0, 3)) < 80);
    await page.tap('#flightControl');
    await page.waitForSelector('html[data-hog-ready]');
    const title = page.locator('.hero-title-accent');
    const seen = new Set();
    for (let i = 0; i < 6; i++) {
      await title.press('Enter');
      seen.add(await page.locator('h1').textContent());
    }
    assert.equal(seen.size, 6);
    assert.ok(!seen.has('做点疯狂的事'));
    assert.ok(seen.has('什么都不做，也挺有意思。'));
    await page.waitForSelector('.napping .hog-nap');
    await page.tap('#hero-hog-btn');
    await page.waitForSelector('.napping', { state: 'detached' });
    assert.equal(await page.locator('h1').textContent(), '做点有意思的事');
    assert.equal(await page.locator('#hog-glint').count(), 0);
  });

  await scenario(browser, 'world signatures, keyboard return and original footer', {
    reducedMotion: 'reduce',
  }, async page => {
    await page.goto(home + '#about');
    const original = await page.locator('.ink-name svg').evaluate(svg => svg.outerHTML);
    const motto = page.locator('.home-footer-motto');
    const originalMotto = await motto.textContent();
    const signatures = new Set();
    const mottos = new Set();
    const worlds = ['crt', 'win', 'neo', 'bit', 'void', 'ink', 'manga'];
    for (const [index, id] of worlds.entries()) {
      // Use the real charge gesture. Only the destination shuffle is deterministic.
      await page.locator('#hero-hog-btn').press('ArrowLeft');
      await page.waitForSelector('#theme-toggle[data-crack="1"]');
      await page.evaluate(target => {
        const toggle = document.getElementById('theme-toggle');
        for (let i = 0; i < 3; i++) toggle.click();
        const random = Math.random;
        let i = 6;
        try {
          Math.random = () => i-- === target ? 0 : 0.999;
          toggle.click();
        } finally {
          Math.random = random;
        }
      }, index);
      await page.waitForSelector('html[data-world="' + id + '"] .world-name svg');
      assert.ok((await transitBuffers(page)).every(([w, h]) => w > 1 && h > 1));
      signatures.add(await page.locator('.world-name svg').evaluate(svg => svg.outerHTML));
      mottos.add(await motto.textContent());
      assert.notEqual(await motto.textContent(), originalMotto);
      assert.equal(await page.locator('[data-inf-footer-line]').isVisible(), false);
      await page.locator('.world-name').press('Enter');
      await page.waitForSelector('.ink-leaf.turned');
      await page.keyboard.press('Escape');
      assert.equal(await page.getAttribute('html', 'data-world'), id);
      assert.equal(await page.locator('.ink-leaf.turned').count(), 0);
      await page.click('#rift-return');
      await page.waitForSelector('.ink-name:not(.world-name) .ink-script');
      assert.equal(await page.locator('.ink-name svg').evaluate(svg => svg.outerHTML), original);
      assert.equal(await motto.textContent(), originalMotto);
      assert.deepEqual(await transitBuffers(page), [[1, 1], [1, 1]]);
      assert.equal(await page.locator('[data-inf-footer-line]').isVisible(), true);
    }
    assert.equal(signatures.size, worlds.length);
    assert.equal(mottos.size, worlds.length);
  });
}

async function checkTransitFocus(page) {
  for (const key of ['Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'rift-exit');
  }
  assert.equal(await page.locator('main[inert], header[inert], footer[inert], [data-infinity][inert]').count(), 4);
}

function transitBuffers(page) {
  return page.evaluate(() => ['sky', 'film'].map(id => {
    const canvas = document.getElementById(id);
    return [canvas.width, canvas.height];
  }));
}

async function effects(browser) {
  await scenario(browser, 'first touch uses the original snap once when the sound bank is unavailable', {
    hasTouch: true, viewport: { width: 390, height: 844 },
  }, async page => {
    let clips = 0;
    page.on('request', req => { if (req.url().endsWith('/snap-41998dee11.mp3')) clips++; });
    await page.route('**/infinity-audio-v1.json', route => route.abort());
    await page.addInitScript(() => {
      const start = window.AudioBufferSourceNode.prototype.start;
      window.snapSignals = [];
      document.addEventListener('hogrush:infinity-start', () => { window.snapAt = window.performance.now(); });
      window.AudioBufferSourceNode.prototype.start = function (...args) {
        if (Math.abs(this.buffer?.duration - 2.88) < .1) window.snapSignals.push(window.performance.now() - window.snapAt);
        return start.apply(this, args);
      };
    });
    await page.goto(home);
    await page.waitForSelector('#takeoff[open].ready');
    await page.waitForSelector('#takeoff[open]', { state: 'detached' });
    assert.equal(clips, 1);
    await page.tap('[data-infinity-glove]');
    await page.waitForTimeout(1600);
    const signals = await page.evaluate(() => window.snapSignals);
    assert.equal(clips, 1);
    assert.equal(signals.length, 1);
    assert.ok(signals[0] >= 850 && signals[0] < 1350);
  });

  await scenario(browser, 'time slip only loops on a visible peak, then yields to transit', {
    viewport: { width: 320, height: 568 }, hasTouch: true,
  }, async page => {
    const requested = [];
    const worlds = [];
    page.on('request', req => {
      if (req.url().includes('/ruins.js')) worlds.push(req.url());
      if (req.url().includes('/time-slip')) requested.push(req.url());
    });
    await page.goto(home + '#top');
    await page.waitForSelector('html[data-hog-ready]');
    assert.deepEqual(requested, []);
    assert.deepEqual(worlds, []);
    const full = await page.evaluate(() => {
      const { innerWidth, innerHeight, devicePixelRatio } = window;
      const ratio = Math.min(2, devicePixelRatio, 2000 / Math.max(innerWidth, innerHeight));
      return [Math.floor(innerWidth * ratio), Math.floor(innerHeight * ratio)];
    });
    assert.deepEqual(await transitBuffers(page), [[1, 1], [1, 1]]);
    const mark = page.locator('#hero-hog-btn');
    const toggle = page.locator('#theme-toggle');
    await mark.press('ArrowLeft');
    await page.waitForSelector('#theme-toggle[data-crack="1"]');
    const start = await page.locator('link[rel="preload"][as="image"][href*="/time-slip-"]')
      .evaluateAll(links => links.map(link => link.href.split('/').pop().split('-')[2]));
    assert.deepEqual(start, ['3', '2', '1', '4', '0']);
    await page.waitForSelector('.hog-hidden', { state: 'detached', timeout: 9000 });
    await page.evaluate(() => {
      const root = document.documentElement;
      const hog = document.getElementById('hero-hog-btn');
      const track = window.slipTimes = { starts: [], ends: [] };
      new window.MutationObserver(() => {
        if (root.dataset.riftStage === '4') track.peak = window.performance.now();
      }).observe(root, { attributeFilter: ['data-rift-stage'] });
      new window.MutationObserver(() => {
        const list = hog.hasAttribute('data-time-slip') ? track.starts : track.ends;
        list.push(window.performance.now());
      }).observe(hog, { attributeFilter: ['data-time-slip'] });
    });
    for (let i = 0; i < 3; i++) await toggle.press('Enter');
    await page.waitForSelector('[data-time-slip] canvas.time-slip');
    assert.equal(worlds.length, 1);
    assert.deepEqual(await transitBuffers(page), [full, full]);
    assert.equal(requested.filter(url => url.endsWith('.webp')).length, 5);
    await page.waitForSelector('[data-slip-ink] .hero-title');
    assert.equal(await mark.locator('.hero-logo').evaluate(el => getComputedStyle(el).opacity), '0');
    await page.waitForFunction(() => window.slipTimes.starts.length === 2);
    const { peak, starts, ends } = await page.evaluate(() => window.slipTimes);
    assert.ok(starts[0] - peak >= 780 && starts[0] - peak < 1500);
    assert.ok(ends[0] - starts[0] >= 2180 && ends[0] - starts[0] < 2750);
    assert.ok(starts[1] - ends[0] >= 1980 && starts[1] - ends[0] < 2500);
    // Still inside the hero, but the pig is now behind the sticky header.
    await mark.evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().bottom, behavior: 'instant' }));
    await page.waitForSelector('canvas.time-slip', { state: 'detached' });
    await page.waitForTimeout(2300);
    assert.equal(await page.evaluate(() => window.slipTimes.starts.length), 2);
    assert.equal(await page.locator('[data-slip-ink], [data-time-slip]').count(), 0);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForSelector('[data-time-slip] canvas.time-slip');
    await page.tap('#nav-toggle');
    await page.waitForSelector('#site-nav.is-open');
    await page.waitForSelector('canvas.time-slip', { state: 'detached' });
    await page.tap('#nav-toggle');
    await page.waitForSelector('#site-nav', { state: 'hidden' });
    await page.waitForSelector('[data-time-slip] canvas.time-slip');
    await toggle.press('Enter');
    await page.waitForSelector('html[data-jumping]');
    assert.equal(await page.locator('canvas.time-slip, [data-slip-ink], [data-time-slip]').count(), 0);
    assert.equal(await page.evaluate(() => document.getElementById('main').style.translate), '');
    assert.equal(requested.filter(url => url.endsWith('.webp')).length, 5);
  });

  const viewport = { width: 1440, height: 900 };
  await scenario(browser, 'flight, title, signature, cards and footer', { viewport }, async page => {
    await page.goto(home, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#takeoff[open].ready');
    await page.waitForSelector('#takeoff', { state: 'detached' });
    assert.equal(await page.locator('h1').textContent(), '做点有意思的事');
    assert.equal(await page.locator('[data-snap-target]').count(), 19);
    assert.equal(await page.locator('.hero-logo').evaluate(el => el.naturalWidth > 0), true);
    await page.hover('.nav-link[href="/project"]');
    await page.waitForSelector('.nav-indicator.is-visible');
    await page.click('.hero-title-accent');
    assert.notEqual(await page.locator('h1').textContent(), '做点有意思的事');
    await page.click('.ink-name');
    await page.waitForSelector('.ink-leaf.turned');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.ink-leaf.turned').count(), 0);
    await page.waitForSelector('header[data-compact="true"]');
    assert.equal(await page.locator('.project-entry').count(), 4);
    const cards = page.locator('.project-entry');
    await page.mouse.move(2, 2);
    await cards.first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForSelector('.project-entry.is-visible');
    await cards.evaluateAll(nodes => Promise.all(nodes.flatMap(el => el.getAnimations().map(a => a.finished))));
    for (const card of await cards.all()) {
      await card.hover();
      assert.ok(await card.evaluate(el => el.getAnimations({ subtree: true })
        .some(a => a.animationName?.startsWith('quiet-'))));
    }
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    // Title cycle and signature flip are home effects: footer paper stays suppressed for this visit.
    assert.equal(await page.locator('.paper-fx').count(), 0);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.reload();
    assert.equal(await page.locator('#flight-preload, #takeoff[open], .paper-fx').count(), 0);
    // A fresh visit without home effects still gets the footer paper once.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await page.waitForSelector('.paper-fx');
    await page.waitForSelector('.paper-fx', { state: 'detached', timeout: 9000 });
    assert.equal(await page.locator('.paper-fx').count(), 0);
  });
  await scenario(browser, 'snap, stop time, release and rewind', { viewport }, async page => {
    await page.goto(home + '#top');
    await page.click('[data-infinity-glove]');
    await page.waitForSelector('[data-infinity][data-mode="snap"]', { state: 'attached' });
    await page.click('#zero-guide:not(:disabled)', { timeout: 12000 });
    await page.waitForSelector('html[data-zero="hold"]', { timeout: 16000 });
    assert.ok(await page.locator('#zero-layer').isVisible());
    await page.waitForSelector('html:not([data-zero])', { timeout: 12000 });
    await page.waitForSelector('[data-infinity][data-mode="idle"][data-stage="1"]', {
      state: 'attached', timeout: 45000,
    });
    assert.equal(await page.locator('[data-snap-target][data-snap-gone]').count(), 10);
    await page.click('[data-infinity-rewind]');
    await page.waitForSelector('[data-infinity][data-mode="idle"][data-stage="0"]', {
      state: 'attached', timeout: 35000,
    });
    assert.equal(await page.locator('[data-snap-gone], [data-snap-clipping]').count(), 0);
  });
  await scenario(browser, 'public glove ignores review URLs and restores all 19 targets', { reducedMotion: 'reduce' }, async page => {
    await page.goto(home + '?part=sequence&ash=flat#top');
    assert.equal(await page.locator('#ash-review, [data-ash-step]').count(), 0);
    const glove = page.locator('[data-infinity-glove]');
    const gone = page.locator('[data-snap-target][data-snap-gone]');
    await glove.click();
    assert.equal(await gone.count(), 10);
    const first = await gone.elementHandles();
    await glove.click();
    assert.equal(await gone.count(), 19);
    for (const el of first) assert.ok(await el.evaluate(node => node.isConnected && node.inert));
    await page.waitForSelector('[data-finale="ready"]', { state: 'attached' });
    await glove.click();
    assert.equal(await page.locator('[data-snap-gone], [data-snap-clipping], [data-ash-ink], [data-snap-target][inert]').count(), 0);
  });
  await scenario(browser, 'gauntlet, rewind, finale and restore', { reducedMotion: 'reduce' }, async page => {
    await page.goto(home);
    const glove = page.locator('[data-infinity-glove]');
    const gone = page.locator('[data-snap-gone]');
    const original = await page.locator('[data-snap-target]').elementHandles();
    await glove.click();
    assert.equal(await page.locator('[data-snap-target][data-snap-gone]').count(), Math.round(original.length / 2));
    await page.click('[data-infinity-rewind]');
    assert.equal(await gone.count(), 0);
    await glove.click();
    await glove.click();
    await page.waitForSelector('[data-finale="ready"]', { state: 'attached' });
    await page.click('[data-infinity-pick-power]');
    await glove.click();
    await page.click('[data-infinity-void-restore]');
    assert.equal(await gone.count(), 0);
    assert.equal(await page.getAttribute('[data-infinity]', 'data-stage'), '0');
    for (const el of original) assert.ok(await el.evaluate(node => node.isConnected && !node.inert));
  });
  await scenario(browser, 'Escape cancels a charged return and its soundtrack together', {
    viewport, reducedMotion: 'reduce',
  }, async page => {
    await page.goto(home + '#top');
    const toggle = page.locator('#theme-toggle');
    await page.locator('#hero-hog-btn').press('ArrowLeft');
    for (let i = 0; i < 4; i++) await toggle.press('Enter');
    await page.waitForSelector('html[data-world]');
    await page.waitForSelector('#rift-notice[hidden]', { state: 'attached' });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (let i = 0; i < 3; i++) await toggle.press('Enter');
    assert.equal(await toggle.getAttribute('data-charge'), '3');
    await page.evaluate(() => {
      const connect = window.AudioNode.prototype.connect;
      window.AudioNode.prototype.connect = function (dest, ...args) {
        if (dest === this.context.destination && this instanceof window.DynamicsCompressorNode &&
            document.documentElement.hasAttribute('data-returning')) {
          const analyser = this.context.createAnalyser();
          connect.call(this, analyser);
          const samples = new Float32Array(analyser.fftSize);
          window.returnPeak = () => {
            analyser.getFloatTimeDomainData(samples);
            return Math.max(...samples.map(Math.abs));
          };
        }
        return connect.call(this, dest, ...args);
      };
    });
    await page.locator('#rift-return').press('Enter');
    await page.waitForFunction(() => window.returnPeak?.() > 0.001);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('html[data-world], html[data-returning], body > [inert], #theme-toggle[data-crack]').count(), 0);
    assert.equal(await toggle.getAttribute('data-charge'), '0');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'theme-toggle');
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.returnPeak()), 0);
    await toggle.press('Enter');
    assert.equal(await toggle.getAttribute('data-mode'), 'light');
    assert.equal(await page.locator('html[data-jumping]').count(), 0);
  });
  await scenario(browser, 'charge, impact, transit and return', { viewport }, async page => {
    const requests = [];
    page.on('request', req => requests.push(new URL(req.url()).pathname));
    await page.addInitScript(bankSize => {
      const decode = window.BaseAudioContext.prototype.decodeAudioData;
      window.foleyRates = [];
      window.BaseAudioContext.prototype.decodeAudioData = function (bytes, ...rest) {
        if (bytes.byteLength === bankSize) window.foleyRates.push(this.sampleRate);
        return decode.call(this, bytes, ...rest);
      };
    }, statSync(join(root, 'assets/hog-v1', foleyFile)).size);
    await page.goto(home + '#top');
    assert.ok(!requests.some(path => /\/rift-v1\/(?:world-(?:nav|content)\.css|logos\/|rift-collapse.*\.js)/.test(path)));
    assert.equal(await page.getAttribute('#theme-toggle', 'title'), null);
    await page.locator('#hero-hog-btn').press('ArrowLeft');
    await page.waitForSelector('#theme-toggle[data-crack="1"]');
    await page.waitForSelector('.hog-hidden', { state: 'detached', timeout: 9000 });
    await checkCrackedTheme(page, 0, 'system');
    for (const [index, mode] of ['light', 'dark', 'system'].entries()) {
      await page.click('#theme-toggle');
      await checkCrackedTheme(page, index + 1, mode);
      await page.waitForSelector('html[data-rift-stage="' + (index + 2) + '"]');
      assert.ok(await page.locator('#rift-peak-glass path').count() > 0);
      assert.equal(await page.locator('.rift-pane:visible').count(), 2);
    }
    await page.waitForSelector('#rift-signal .rift-shatter-svg');
    assert.equal(requests.filter(path => /\/foley-.*\.mp3$/.test(path)).length, 1);
    assert.deepEqual(await page.evaluate(() => window.foleyRates), [24000]);
    await page.click('#theme-toggle');
    await page.waitForSelector('html[data-jumping]');
    assert.equal(await page.getAttribute('html', 'data-theme'), 'system');
    // A disconnected/reinserted SVG can skip straight to the final transform.
    await page.waitForFunction(() => {
      const pieces = document.querySelectorAll('#theme-toggle[data-healing] .rift-shard-piece');
      return pieces.length === 6 && [...pieces].every(piece => piece.getAnimations().some(a =>
        a.transitionProperty === 'transform' && a.playState === 'running'));
    });
    await page.waitForSelector('#theme-toggle:not([data-crack]):not([data-healing]) > .icon-monitor');
    assert.equal(await page.locator('#rift-signal, .rift-shatter-svg:visible').count(), 0);
    await checkTransitFocus(page);
    await page.waitForSelector('html[data-world]:not([data-jumping])', { timeout: 16000 });
    await checkLandingResize(page);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'theme-toggle');
    await page.click('#rift-return');
    await page.waitForFunction(() => {
      const status = document.getElementById('readout');
      if (status.textContent !== '正在返回主宇宙') return false;
      return [status, document.getElementById('earth')].every(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const box = range.getBoundingClientRect();
        return box.width > 0 && Math.abs(box.left + box.width / 2 - window.innerWidth / 2) < 1;
      });
    });
    await checkTransitFocus(page);
    await page.waitForSelector('html[data-hog-ready]:not([data-world]):not([data-returning])');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'theme-toggle');
    assert.equal(await page.locator('body > [inert]').count(), 0);
    assert.deepEqual(await page.locator('#readout, #earth').allTextContents(), ['', '']);
    assert.equal(await page.getAttribute('#theme-toggle', 'title'), null);
    assert.equal(await page.locator('h1').textContent(), '做点有意思的事');
  });
}

try {
  for (const engine of process.argv.includes('--all') ? [chromium, webkit, firefox] : [chromium]) {
    const browser = await engine.launch(engine === firefox ? { firefoxUserPrefs: { 'network.proxy.type': 0, 'network.proxy.no_proxies_on': 'localhost, 127.0.0.1, ::1' } } : {});
    try {
      console.log(engine.name(), browser.version());
      await mobileEffects(browser);
      await basics(browser);
      await realCharge(browser);
      await homeDetails(browser);
      if (engine === chromium) await effects(browser);
    } finally {
      await browser.close();
    }
  }
  if (failures.length) throw new AggregateError(failures, 'Homepage checks failed');
} finally {
  server.stop(true);
}
