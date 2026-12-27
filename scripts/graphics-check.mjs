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

async function sample(name) {
  const stats = await page.evaluate(() => {
    // Paint into a small readable canvas during the same animation callback,
    // before the compositor releases the WebGL drawing buffer. Ignore all UI.
    window.step(6, 3);
    const view = document.getElementById('vista');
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
  });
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
    } else if (tier === 'auto') assert.equal(width, auto);
    else assert.ok(width <= auto);
  }
  await go(true);
  assert.equal(await sample('restored'), high);
  await click('practice');
  await click('free');
  await untilFlying(page);
  await advance(79);
  assert.equal(await sample('flight'), high);
  assert.deepEqual(errors, []);
  console.log('Graphics passed', { phone, compact, auto, high });
} finally {
  await close();
}
