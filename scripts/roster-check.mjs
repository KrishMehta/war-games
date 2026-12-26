import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { touchControls, waitFor } from './controls.mjs';
import { untilFlying } from './match-check.mjs';

const phone = process.argv.includes('--phone');
const game = await browserGame({ tutorials: false, phone, url: process.env.URL, out: '.work/' + (phone ? 'roster-touch' : 'roster') });
const { page, go, click, advance, action, shot, errors, close, screen } = game;
const touch = phone && await touchControls(page);
const presets = [
  ['Violet', 'Tairn & Andarna'], ['Rhiannon', 'Feirge'], ['Ridoc', 'Aotrom'], ['Sawyer', 'Sliseag'],
  ['Jack', 'Baide'], ['Dain', 'Cath'], ['Imogen', 'Glane'], ['Bodhi', 'Cuir'],
  ['Xaden', 'Sgaeyl'], ['Garrick', 'Chradh'], ['Liam', 'Deigh']
];
const ready = async () => {
  await page.locator('#menu[aria-busy="false"]').waitFor({ state: 'attached' });
  await advance(48);
};
const choose = async a => { await click(a); await ready(); };
const select = async (i, name, bond) => {
  await choose('roster');
  assert.equal(await page.locator('.sitter').count(), 11);
  await choose('rider-' + i);
  assert.equal(await action('rider-' + i).getAttribute('aria-pressed'), 'true');
  assert.ok((await page.locator('.leaf h3').innerText()).startsWith(name));
  assert.equal(await page.locator('.bond').innerText(), bond);
  await shot(name + '-rider');
  await choose('view-portrait');
  await page.locator('.painting').evaluate(el => el.decode());
  await shot(name + '-portrait');
  await choose('view-dragon');
  await shot(name + '-dragon');
  if (!i) {
    await choose('view-companion');
    await shot('Andarna');
  }
  await choose('zoom');
  await shot(name + '-near');
  if (!phone) {
    await page.mouse.move(1040, 410);
    await page.mouse.down();
    await page.mouse.move(842, 430, { steps: 8 });
    await advance(70);
    await page.mouse.up();
  }
  await choose('select');
  assert.match(await page.locator('#menu h2').innerText(), new RegExp(name, 'i'));
  await shot(name + '-field');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('war-games.v1')));
  assert.equal(saved.rider, i);
};
const practice = async a => {
  await click(a);
  await untilFlying(page);
  await advance(115);
};
try {
  await go();
  await choose('practice');
  for (const [i, [name, bond]] of presets.entries()) {
    await select(i, name, bond);
    await practice('free');
    await shot(name + '-flight');
    await click('pause');
    await choose('practice');
    await practice('contest');
    if (touch) await touch.down('follow');
    else await page.keyboard.down('g');
    await advance(123);
    await waitFor(game, 'Take the flag');
    if (touch) await touch.tap('pass');
    else await page.keyboard.press('e');
    await advance(145);
    await shot(name + '-alternate');
    assert.match(await page.locator('#objective').innerText(), /You carry/i);
    if (touch) await touch.up('follow');
    else await page.keyboard.up('g');
    await click('pause');
    await choose('practice');
    console.log(name, bond);
  }
  await click('home');
  await ready();
  await shot('returned');
  await go(true);
  await choose('practice');
  assert.match(await page.locator('h2').innerText(), /liam/i);
  await practice('rescue');
  assert.equal(await screen(), 'flight');
  await shot('story-pair');
  assert.deepEqual(errors, []);
  console.log('Portraits, 3D riders, all mounts, companion, practice, contest, save and story pairing passed');
} catch (error) {
  console.error(await page.locator('body').innerText());
  await shot('error');
  throw error;
} finally {
  await close();
}
