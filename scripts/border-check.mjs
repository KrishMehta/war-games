import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { touchControls, waitFor } from './controls.mjs';
import { untilFlying } from './match-check.mjs';

export async function leave(game, phone) {
  const { click, page, advance, shot, screen } = game;
  const touch = phone && await touchControls(page);
  const key = page.keyboard;
  const call = () => touch ? touch.tap('signal') : key.press('q');
  await click('alarm');
  await advance(57);
  await shot('alarm');
  await click('night');
  await untilFlying(page);
  if (touch) await touch.down('follow');
  else await key.down('g');
  await advance(232);
  await shot('southeast');
  await advance(906);
  await shot('wards');
  await advance(480);
  await shot('veil');
  await waitFor(game, phone ? 'hail the fliers' : 'Hail the gryphon');
  await shot('lake');
  await call();
  await advance(460);
  await shot('fliers');
  await advance(755);
  await shot('turn');
  await waitFor(game, 'garrison', 3800);
  await waitFor(game, phone ? 'hail the garrison' : 'Call the garrison', 3200);
  await shot('garrison');
  await call();
  if (touch) await touch.up('follow');
  else await key.up('g');
  await advance(120);
  await shot('fort');
  await advance(613);
  await shot('empty');
  await advance(240);
  assert.equal(await screen(), 'choice');
  await shot('choice');
}

async function check() {
  const phone = process.argv.includes('--phone');
  const game = await browserGame({ tutorials: false, phone, out: '.work/' + (phone ? 'post-touch' : 'post'), url: process.env.URL });
  const { page, go, advance, shot, click, screen, close, errors } = game;
  try {
    await go();
    await leave(game, phone);
    await go(true);
    await click('continue');
    await game.action('eltuval').waitFor({ state: 'visible' });
    await advance(40);
    await shot('reloaded');
    await click('eltuval');
    await untilFlying(page);
    const touch = phone && await touchControls(page);
    if (touch) await touch.down('follow');
    else await page.keyboard.down('g');
    await advance(540);
    await shot('pass');
    await advance(1430);
    await shot('headquarters');
    await waitFor(game, 'debrief');
    await shot('ending');
    const save = await page.evaluate(() => JSON.parse(localStorage.getItem('war-games.v1')));
    assert.ok(save.endings.includes('eltuval') && save.arrived);
    await click('choice');
    await game.action('eltuval').waitFor({ state: 'visible' });
    assert.equal(await screen(), 'choice');
    await go(true);
    await click('alarm');
    await click('choice');
    await game.action('defend').waitFor({ state: 'visible' });
    assert.equal(await screen(), 'choice');
    assert.deepEqual(errors, []);
    console.log('Wards, rendezvous, desertion, checkpoint reload, Eltuval and replay passed');
  } finally {
    await close();
  }
}

if (import.meta.main) await check();
