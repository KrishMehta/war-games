import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { waitFor } from './controls.mjs';

export async function untilFlying(page) {
  await page.locator('body[data-screen="flight"]').waitFor({ state: 'attached', timeout: 30000 });
}

export async function relay(game, start = 'brief', launch = 'launch') {
  const { advance, page, click, shot } = game;
  const button = key => page.keyboard.press(key);
  const has = id => page.locator('#' + id).innerText();
  if (start) {
    await click(start);
    await shot('orders');
    await click(launch);
  }
  await untilFlying(page);
  await page.keyboard.down('g');
  await advance(270);
  assert.match(await has('advice'), /Take the flag/);
  if (start) await shot('formation');
  await button('e');
  await advance(126);
  assert.match(await has('objective'), /^You carry/);
  if (start) await shot('standard');
  await advance(209);
  await button('Space');
  await button('f');
  await advance(23);
  await button('e');
  await advance(186);
  assert.match(await has('objective'), /carries/);
  await advance(726);
  // Read the same cues as the player. The new course can be selected
  // before the dragon's nose swings clear of a decoy.
  let turns = 0;
  for (let i = 0; i < 110; i++) {
    const advice = await has('advice');
    if (advice.includes('Relay ')) break;
    if (advice.includes('Change watch')) {
      assert.ok(++turns <= 2);
      await button('f');
      await advance(28);
      assert.doesNotMatch(await has('advice'), /Change watch/);
    } else await advance(28);
  }
  assert.match(await has('call'), /pennants just turned/);
  const tower = (await has('advice')).match(/Relay (\w+watch)/)?.[1];
  assert.ok(tower);
  assert.ok((await has('course')).includes(tower));
  if (start) await shot('feint');
  await advance(66);
  await button('q');
  await advance(28);
  assert.match(await has('egg'), /strike en route/i);
  if (start) await shot('signal');
  for (let i = turns; i < 3; i++) await button('f');
  return tower;
}

async function match() {
  const game = await browserGame({ tutorials: false, url: process.env.URL });
  const { go, advance, screen, page, shot, errors, close } = game;
  try {
    await go();
    const first = await relay(game, 'brief', 'contest');
    await advance(1700, 10);
    assert.match(await page.locator('#egg').innerText(), /egg in flight/i);
    await shot('egg');
    await advance(850, 10);
    assert.equal(await screen(), 'debrief');
    assert.match(await page.locator('#menu').innerText(), /prevails/i);
    await shot('recovered');
    await page.keyboard.up('g');
    const watches = new Set([first]);
    for (let round = 2; round <= 3; round++) {
      await game.click('contest');
      const tower = await relay(game, null);
      await waitFor(game, 'debrief', 5500, 24);
      const report = await page.locator('#menu').innerText();
      assert.match(report, /prevails/i);
      assert.ok(report.includes(tower));
      watches.add(tower);
      await page.keyboard.up('g');
    }
    assert.equal(watches.size, 3);
    console.log('Three recoveries from the visible clues', [...watches]);
    await page.keyboard.press('r');
    await untilFlying(page);
    await advance(5800, 11);
    assert.equal(await screen(), 'debrief');
    assert.match(await page.locator('#menu').innerText(), /flag captured/i);
    await shot('lost');
    await game.click('retry');
    await untilFlying(page);
    await advance(45);
    assert.match(await page.locator('#timer').innerText(), /3:00/);
    assert.deepEqual(errors, []);
    console.log('Flag passes, interception, feint, signal, flight with the egg, win, loss and retries passed');
  } finally {
    await close();
  }
}

if (import.meta.main) await match();
