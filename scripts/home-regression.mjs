/* global document, window, getComputedStyle */
// Run against the built site only. No storage or browser profile is shared with visitors.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const paths = new Set(readdirSync(root, { recursive: true }));
const server = Bun.serve({
  hostname: '127.0.0.1', port: 0,
  fetch(request) {
    let path = new URL(request.url).pathname.slice(1) || 'index.html';
    if (paths.has(path + '.html')) path += '.html';
    if (!paths.has(path) || path.startsWith('_')) return new Response(null, { status: 404 });
    return new Response(Bun.file(root + path));
  },
});
const home = server.url.href;
const failures = [];

async function scenario(browser, label, options, check) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  const page = await context.newPage();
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
    console.log('PASS', label);
  } catch (error) {
    failures.push(new Error(label + ': ' + error.message + ' ' + errors.join(', '), { cause: error }));
    console.error('FAIL', label, error.message);
  } finally {
    await context.close();
  }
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
      await page.evaluate(() => document.dispatchEvent(new Event('hogrush:wall-impact')));
      await page.waitForSelector('#theme-toggle[data-crack="1"]');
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
    for (const destroy of [false, true]) {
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
      if (destroy) {
        await power.press('Enter');
        assert.equal(await infinity.getAttribute('data-finale-intent'), null);
        await power.press('Space');
        assert.equal(await glove.evaluate(el => document.activeElement === el), true);
        assert.equal(await glove.getAttribute('aria-describedby'), 'inf-power-message');
        assert.equal(await power.getAttribute('aria-disabled'), 'true');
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
      assert.equal(await page.locator('[data-snap-gone], [data-infinity-finale], [data-finale-intent]').count(), 0);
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
      // Isolate landing from the separately tested charge animation. Choose a deterministic
      // destination for the synchronous Fisher-Yates shuffle, then restore browser randomness.
      await page.evaluate(() => document.dispatchEvent(new Event('hogrush:wall-impact')));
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
      assert.equal(await page.locator('[data-inf-footer-line]').isVisible(), true);
    }
    assert.equal(signatures.size, worlds.length);
    assert.equal(mottos.size, worlds.length);
  });
}

async function effects(browser) {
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
  await scenario(browser, 'charge, impact, transit and return', { viewport }, async page => {
    await page.goto(home + '#top');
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
    await page.waitForSelector('html[data-world]:not([data-jumping])', { timeout: 16000 });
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
    await page.waitForSelector('html[data-hog-ready]:not([data-world]):not([data-returning])');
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
      await basics(browser);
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
