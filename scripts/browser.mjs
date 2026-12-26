import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

import { serve } from './serve.mjs';

// Leave browser event dispatch and WebGL intact. Only control the clock so
// slow runners and screenshots cannot extend a held control by extra ticks.
function stepClock() {
  let hold = false, stamp = 0, queue = [];
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => {
    if (hold) return queue.push(callback);
    return raf(t => {
      if (hold) queue.push(callback);
      else {
        stamp = t;
        callback(t);
      }
    });
  };
  window.hold = () => new Promise(resolve => {
    hold = true;
    raf(() => raf(resolve));
  });
  window.step = (ticks, stride) => {
    while (ticks > 0) {
      const n = Math.min(ticks, stride);
      stamp += 1000 * n / 120;
      const work = queue;
      queue = [];
      for (const callback of work) callback(stamp);
      ticks -= n;
    }
  };
}

export async function browserGame({ phone = false, url, width, height, controlled = true, out = '.work/views', tutorials = true,
  engine = chromium, channel = 'chrome', init, scale = 1 } = {}) {
  const local = url ? null : await serve();
  const target = url ?? local.url;
  const browser = await engine.launch(engine === chromium ? { channel, headless: true, args: ['--use-angle=metal'] } :
    { headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });
  const ctx = await browser.newContext({
    viewport: { width: width ?? (phone ? 844 : 1440), height: height ?? (phone ? 390 : 900) },
    hasTouch: phone, isMobile: phone, deviceScaleFactor: scale
  });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e); });
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
    if (['warning', 'error'].includes(msg.type())) console.log(msg.type(), msg.text().slice(0, 300));
  });
  page.on('response', r => {
    requests.push(r);
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  if (controlled) await page.addInitScript(stepClock);
  if (init) await init(page);
  mkdirSync(out, { recursive: true });
  let validator;
  const go = async (reload = false) => {
    const start = performance.now();
    const response = reload ? await page.reload({ timeout: 90000 }) : await page.goto(target, { timeout: 90000 });
    assert.equal(response.url(), target);
    assert.equal(response.request().redirectedFrom(), null);
    // Firefox exposes a revalidated document as 304. Require a previous
    // 200 and the same entity tag, then check the loaded game as usual.
    const tag = response.headers().etag?.replace(/^W\//, '');
    if (reload && response.status() === 304) {
      assert.ok(validator, 'No previous document to revalidate');
      assert.equal(tag, validator, 'Cached page changed during a 304 reload');
    } else {
      assert.equal(response.status(), 200);
      validator = tag;
    }
    assert.equal(page.url(), target);
    await page.locator('body[data-screen="title"] #loader[hidden]').waitFor({ state: 'attached', timeout: 90000 });
    await page.evaluate(() => document.fonts.ready);
    console.log('Ready', Math.round(performance.now() - start), 'ms');
    if (controlled) await page.evaluate(() => window.hold());
    // Timing-sensitive replays cover the ordinary, unassisted game through
    // the same visible preference a returning player can select.
    if (!tutorials) {
      await click('tutorials');
      if (await action('toggle-tutorials').getAttribute('aria-pressed') === 'true') await click('toggle-tutorials');
      assert.equal(await action('toggle-tutorials').getAttribute('aria-pressed'), 'false');
      await click('close-tutorials');
    }
  };
  const advance = (ticks, stride = 6) => page.evaluate(([t, s]) => window.step(t, s), [ticks, stride]);
  const action = a => page.locator('[data-act="' + a + '"]');
  const click = async a => {
    const b = action(a);
    await b.waitFor({ state: 'visible', timeout: 10000 });
    const box = await b.boundingBox();
    assert.ok(box, a);
    await page[phone ? 'touchscreen' : 'mouse'][phone ? 'tap' : 'click'](box.x + box.width / 2, box.y + box.height / 2);
  };
  const screen = () => page.locator('body').getAttribute('data-screen');
  const shot = async name => {
    const path = out + '/' + name + '.jpg';
    await page.screenshot({ path, quality: 94 });
    return path;
  };
  const close = async () => {
    await ctx.close();
    await browser.close();
    local?.server.close();
  };
  return { ctx, page, browser, target, advance, action, click, go, shot, close, requests, errors, screen };
}
