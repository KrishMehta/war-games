import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { untilFlying } from './match-check.mjs';

const { go, page, shot, click, screen, advance, errors, close } = await browserGame({ tutorials: false, url: process.env.URL });
try {
  await go();
  await page.waitForTimeout(600);
  await advance(95);
  await shot('title');
  await click('lesson');
  await untilFlying(page);
  let last = 0;
  for (const [tick, frame] of [[36, 'summit'], [507, 'mount'], [885, 'stroke'], [1250, 'bank'], [1630, 'lesson']]) {
    await advance(tick - last, 3);
    last = tick;
    await shot(frame);
  }
  const goal = () => page.locator('#objective').innerText();
  const hold = async (key, ticks) => {
    await page.keyboard.down(key);
    await advance(ticks, 3);
    await page.keyboard.up(key);
  };
  assert.equal(await goal(), 'Bank');
  await hold('KeyA', 82);
  assert.equal(await goal(), 'Dive');
  await hold('KeyW', 108);
  await shot('dive');
  assert.equal(await goal(), 'Climb');
  await hold('KeyS', 219);
  assert.equal(await goal(), 'Surge');
  await page.keyboard.press('Escape');
  assert.equal(await screen(), 'pause');
  await page.keyboard.press('Escape');
  await hold('ShiftLeft', 62);
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('war-games.v1')));
  assert.ok(data.lesson);
  assert.deepEqual(errors, []);
  console.log('Bank, dive, pull-out, pause, surge and journal passed');
} finally {
  await close();
}
