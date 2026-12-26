import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';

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
  await shot('formation');
  await button('e');
  await advance(126);
  assert.match(await has('objective'), /^You carry/);
  await shot('standard');
  await advance(209);
  await button('Space');
  await button('f');
  await advance(23);
  await button('e');
  await advance(186);
  assert.match(await has('objective'), /carries/);
  await advance(726);
  assert.match(await has('call'), /pennants just turned/);
  assert.match(await has('advice'), /Relay Westwatch/);
  await shot('feint');
  await advance(66);
  await button('q');
  await advance(28);
  assert.match(await has('egg'), /strike en route/i);
  await shot('signal');
  for (let i = 0; i < 3; i++) await button('f');
}

async function match() {
  const game = await browserGame({ url: process.env.URL });
  const { go, advance, screen, page, shot, errors, close } = game;
  try {
    await go();
    await relay(game, 'brief', 'contest');
    await advance(1700, 10);
    assert.match(await page.locator('#egg').innerText(), /egg in flight/i);
    await shot('egg');
    await advance(850, 10);
    assert.equal(await screen(), 'debrief');
    assert.match(await page.locator('#menu').innerText(), /prevails/i);
    await shot('recovered');
    await page.keyboard.up('g');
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
