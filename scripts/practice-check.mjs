import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { touchControls, waitFor } from './controls.mjs';
import { untilFlying } from './match-check.mjs';

const phone = process.argv.includes('--phone');
const game = await browserGame({ tutorials: false, phone, url: process.env.URL, out: '.work/' + (phone ? 'practice-touch' : 'practice') });
const { page, go, click, advance, shot, screen, close, errors } = game;
const key = page.keyboard;
const touch = phone && await touchControls(page);
const press = (name, code) => touch ? touch.tap(name) : key.press(code);
const wait = (text, ticks, stride) => waitFor(game, text, ticks, stride);
const launch = async act => {
  await click('practice');
  await click(act);
  await untilFlying(page);
  await advance(40);
};

try {
  await go();
  await launch('formation');
  if (touch) await touch.down('follow');
  else await key.down('g');
  await wait('Take the flag');
  await press('pass', 'e');
  await advance(116);
  await shot('received');
  await wait('Pass the flag');
  await press('pass', 'e');
  if (touch) await touch.up('follow');
  else await key.up('g');
  await wait('debrief');
  assert.match(await page.locator('#menu').innerText(), /flag relayed/i);
  await launch('dive');
  if (touch) await touch.down('stick', 0, -0.47);
  else await key.down('w');
  await wait('Recover', 1400, 10);
  await shot('dive');
  if (touch) {
    await touch.up('stick');
    await touch.down('stick', 0, 0.46);
  } else {
    await key.up('w');
    await key.down('s');
  }
  await wait('debrief');
  if (touch) await touch.up('stick');
  else await key.up('s');
  assert.match(await page.locator('#menu').innerText(), /clean recovery/i);
  await launch('free');
  await press('land', 'l');
  if (touch) await touch.down('brake');
  else await key.down('b');
  await wait('Braking for the field', 3400);
  await shot('approach');
  await wait('flight flare', 5400);
  await advance(292);
  await shot('flare');
  await wait('On the summit', 1850);
  if (touch) await touch.up('brake');
  else await key.up('b');
  await advance(185);
  await shot('rest');
  await press('land', 'l');
  await advance(420);
  await shot('depart');
  await wait('flight flight', 1350);
  await click('pause');
  assert.equal(await screen(), 'pause');
  await launch('rescue');
  await wait('flight fall');
  await wait('debrief');
  assert.match(await page.locator('#menu').innerText(), /liam fell/i);
  assert.deepEqual(errors, []);
  console.log('Formation, dive, assisted approach, touchdown, takeoff and rescue practice passed');
} catch (e) {
  console.error(await page.locator('body').innerText());
  await shot('error');
  throw e;
} finally {
  await close();
}
