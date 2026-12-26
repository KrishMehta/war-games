import assert from 'node:assert/strict';
import { browserGame } from './browser.mjs';
import { untilFlying } from './match-check.mjs';

const phone = process.argv.includes('--phone');
const game = await browserGame({ phone, url: process.env.URL, out: '.work/' + (phone ? 'settings-touch' : 'settings') });
const { page, go, click, advance, shot, screen, close, errors } = game;
const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('war-games.v1')).settings);
try {
  await go();
  await advance(141);
  await shot('title');
  await click('settings');
  await shot('levels');
  const values = {};
  for (const [i, key] of ['sensitivity', 'master', 'music', 'effects', 'wind'].entries()) {
    const range = page.locator('[data-pref="' + key + '"]');
    const rect = await range.boundingBox();
    assert.ok(rect);
    const x = rect.x + rect.width * (0.23 + 0.125 * i), y = rect.y + rect.height / 2;
    if (phone) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    values[key] = Number(await range.inputValue()) / 100;
    assert.equal((await read())[key], values[key]);
  }
  for (const option of ['invert', 'reduced', 'muted', 'quality']) await click('opt-' + option);
  await click('opt-quality');
  await shot('custom');
  assert.deepEqual(await read(), { ...values, tutorials: true, muted: true, invert: true, reduced: true, quality: 'low' });
  await click('controls');
  const focusedTab = () => page.locator('.manual nav button[aria-pressed="true"].active').getAttribute('data-act');
  assert.equal(await focusedTab(), phone ? 'device-touch' : 'device-keys');
  const pitch = () => page.locator('.mapping strong').nth(1).textContent();
  assert.equal(await pitch(), phone ? 'Stick ↓ / ↑' : 'S / W');
  await shot('controls');
  await click('device-pad');
  assert.equal(await focusedTab(), 'device-pad');
  assert.equal(await pitch(), 'Stick ↓ / ↑');
  await shot('pad');
  await click('device-touch');
  assert.equal(await focusedTab(), 'device-touch');
  assert.equal(await pitch(), 'Stick ↓ / ↑');
  await shot('touch');
  await click('close-controls');
  assert.equal(await screen(), 'settings');
  await click('credits');
  await shot('credits');
  const docs = await page.locator('.credits a').evaluateAll(nodes => nodes.map(n => n.href));
  assert.equal(docs.length, 2);
  for (const link of docs) {
    const response = await page.request.get(link);
    assert.equal(response.status(), 200);
    assert.match(await response.text(), /MIT License|Gauntlet|THE GAUNTLET/i);
  }
  await click('close-credits');
  await click('close-options');
  await go(true);
  assert.deepEqual(await read(), { ...values, tutorials: true, muted: true, invert: true, reduced: true, quality: 'low' });
  await click('practice');
  await click('free');
  await untilFlying(page);
  await advance(335);
  await click('pause');
  await shot('pause');
  await click('settings');
  await click('opt-muted');
  assert.equal((await read()).muted, false);
  await click('close-options');
  assert.equal(await screen(), 'pause');
  await click('controls');
  await click('close-controls');
  assert.equal(await screen(), 'pause');
  await click('resume');
  assert.equal(await screen(), 'flight');
  await advance(86);
  await shot('resumed');
  assert.deepEqual(errors, []);
  console.log('Independent volumes, quality, sensitivity, invert, motion, controls, credits, saves and pause return passed');
} finally {
  await close();
}
