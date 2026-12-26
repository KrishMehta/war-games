import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { waitFor } from './controls.mjs';
import { untilFlying } from './match-check.mjs';

// A browser may have no physical controller. Only the public Gamepad API
// is substituted. Menus and flight use the game's normal polling code.
const game = await browserGame({ url: process.env.URL, out: '.work/pad',
  init: page => page.addInitScript(() => {
    const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.inputPad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
  })
});
const { go, page, advance, shot, screen, errors, close } = game;
const hold = async (i, pressed) => {
  await page.evaluate(([idx, active]) => {
    window.inputPad.buttons[idx] = { pressed: active, value: active ? 1 : 0 };
  }, [i, pressed]);
  await advance(3);
};
const tap = async i => {
  await hold(i, true);
  await hold(i, false);
};
const axis = async (i, v) => page.evaluate(([k, a]) => { window.inputPad.axes[k] = a; }, [i, v]);
try {
  await go();
  await tap(0);
  await untilFlying(page);
  await advance(199);
  await tap(0);
  assert.equal(await screen(), 'brief');
  await shot('orders');
  await tap(0);
  await untilFlying(page);
  await hold(13, true);
  await advance(260);
  await tap(2);
  await advance(118);
  assert.match(await page.locator('#objective').innerText(), /You carry/);
  await shot('flag');
  await advance(201);
  await tap(0);
  await tap(4);
  await advance(14);
  await tap(2);
  await waitFor(game, 'pennants just turned');
  await tap(3);
  await tap(4);
  await tap(4);
  await tap(4);
  await waitFor(game, 'flight attack');
  await hold(13, false);
  await waitFor(game, 'flight fall');
  await advance(117);
  await tap(5);
  await axis(1, -1);
  await waitFor(game, 'Catch Liam', 540, 8);
  await shot('catch');
  await tap(2);
  await axis(1, 0);
  await waitFor(game, 'flight channel');
  await hold(13, true);
  await waitFor(game, 'Release the charge', 850, 9);
  await tap(0);
  await waitFor(game, 'debrief', 6800);
  await hold(13, false);
  assert.match(await page.locator('#menu').innerText(), /Fourth Wing prevails/i);
  await shot('win');
  await tap(1);
  await tap(12);
  await tap(0);
  assert.equal(await screen(), 'settings');
  await tap(14);
  await tap(13);
  await tap(0);
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('war-games.v1')));
  assert.ok(data.settings.invert && data.settings.sensitivity === 0.95);
  await tap(1);
  await tap(0);
  await untilFlying(page);
  await tap(9);
  assert.equal(await screen(), 'pause');
  await tap(9);
  assert.equal(await screen(), 'flight');
  assert.deepEqual(errors, []);
  console.log('Gamepad menu, lesson skip, flag exchange, signal, rescue, strike, settings and pause passed');
} catch (e) {
  console.error(await page.locator('body').innerText());
  await shot('failure');
  throw e;
} finally {
  await close();
}
