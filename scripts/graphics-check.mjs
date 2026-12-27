// Check live quality changes and the WebGL 2 fallback without float targets.
// Usage: node scripts/graphics-check.mjs [--phone] [--compact]
import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { untilFlying } from './match-check.mjs';

const phone = process.argv.includes('--phone');
const compact = process.argv.includes('--compact');
const out = '.work/graphics-' + (phone ? 'touch' : 'desktop') + (compact ? '-compact' : '');
const game = await browserGame({
  phone, scale: phone ? 2 : 1, url: process.env.URL, tutorials: false, out,
  init: async page => {
    if (!compact) return;
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const get = gl.getExtension;
      gl.getExtension = function (extension) {
        return extension.toLowerCase() === 'ext_color_buffer_float' ? null : get.call(this, extension);
      };
    });
  }
});
const { go, page, click, advance, shot, errors, close } = game;

async function sample(name, adapt = false) {
  const stats = await page.evaluate(adapt => {
    // Paint into a small readable canvas during the same animation callback,
    // before the compositor releases the WebGL drawing buffer. Ignore all UI.
    const view = document.getElementById('vista');
    if (adapt) {
      // Submit slow frames until Auto changes drawing resolution. Sample
      // that exact frame, before a later draw could hide a blank canvas.
      const width = view.width;
      for (let i = 0; i < 110 && view.width === width; i++) window.step(6, 6);
    } else window.step(6, 3);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(view, 0, 0, 64, 40);
    const bytes = ctx.getImageData(0, 0, 64, 40).data;
    const lum = [];
    for (let i = 0; i < bytes.length; i += 4) {
      lum.push(.2126 * bytes[i] + .7152 * bytes[i + 1] + .0722 * bytes[i + 2]);
    }
    lum.sort((a, b) => a - b);
    const gl = view.getContext('webgl2');
    return { error: gl.getError(), width: view.width, hdr: !!gl.getExtension('EXT_color_buffer_float'),
      contrast: lum[2500] - lum[60], median: lum[1280] };
  }, adapt);
  assert.equal(stats.error, 0);
  if (compact) assert.equal(stats.hdr, false);
  assert.ok(stats.median > 10 && stats.median < 245 && stats.contrast > 35, JSON.stringify(stats));
  await shot(name);
  return stats.width;
}

try {
  await go();
  const auto = await sample('auto');
  let high;
  for (const tier of ['high', 'low', 'auto', 'high']) {
    await click('settings');
    await click('opt-quality');
    await click('close-options');
    await advance(22);
    const width = await sample(tier);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('war-games.v1')).settings.quality);
    assert.equal(saved, tier);
    if (tier === 'high') {
      assert.ok(width > auto);
      high = width;
    } else if (tier === 'auto') {
      assert.equal(width, auto);
      await page.waitForFunction(() => performance.now() >= 2250, undefined, { polling: 50 });
      assert.ok(await sample('adapted', true) < auto);
    } else assert.ok(width <= auto);
  }
  await go(true);
  assert.equal(await sample('restored'), high);
  await click('practice');
  await click('free');
  await untilFlying(page);
  await advance(79);
  assert.equal(await sample('flight'), high);
  await click('pause');
  await click('settings');
  await click('opt-quality');
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: width - 72, height });
  await advance(12);
  // Resizing a WebGL buffer clears it. The paused frame must stay intact
  // through a graphics change and a viewport resize until flight resumes.
  assert.equal(await page.locator('#vista').evaluate(view => view.width), high);
  await click('close-options');
  await shot('paused');
  await click('resume');
  assert.ok(await sample('resumed') < high);
  assert.deepEqual(errors, []);
  console.log('Graphics passed', { phone, compact, auto, high });
} finally {
  await close();
}
