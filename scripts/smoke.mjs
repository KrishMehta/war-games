import assert from 'node:assert/strict';
import { firefox, webkit } from 'playwright';

import { browserGame } from './browser.mjs';
import { untilFlying } from './match-check.mjs';

// Leave the output connected to the speakers. Read only the page's mix.
function listen() {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (node, ...rest) {
    const out = connect.call(this, node, ...rest);
    if (node === this.context.destination && this.context instanceof AudioContext) {
      const tap = this.context.createAnalyser();
      connect.call(this, tap);
      const wave = new Float32Array(tap.fftSize);
      window.peak = () => {
        tap.getFloatTimeDomainData(wave);
        return Math.max(Math.max(...wave), -Math.min(...wave));
      };
    }
    return out;
  };
}

const engine = process.argv.includes('--webkit') ? webkit : process.argv.includes('--firefox') ? firefox : undefined;
const tag = engine?.name() ?? 'chrome';
const game = await browserGame({ engine, controlled: false, url: process.env.URL, out: '.work/smoke/' + tag,
  init: page => page.addInitScript(listen) });
const { go, page, click, shot, errors, requests, screen, target, browser } = game;
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('war-games.v1')));
const audible = () => page.waitForFunction(() => window.peak?.() > 0.008, undefined, { timeout: 10000 });
const music = () => requests.filter(r => r.url().endsWith('.mp3'));
try {
  console.log(tag, browser.version(), target);
  await go();
  assert.equal(await save(), null);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow, noarchive');
  await go(true);
  assert.equal(music().length, 0, 'Audio should wait for the player');
  await page.waitForTimeout(1200);
  await shot('title');
  await click('brief');
  await click('launch');
  await untilFlying(page);
  const lesson = id => page.locator('#tutorial[data-waiting="true"][data-tip="' + id + '"]');
  await lesson('join').waitFor();
  await page.keyboard.down('g');
  await lesson('draw').waitFor({ timeout: 8500 });
  await page.keyboard.press('Space');
  await lesson('take').waitFor({ timeout: 8500 });
  assert.match(await lesson('take').innerText(), /Take the flag/i);
  await page.keyboard.press('e');
  await page.locator('#objective').filter({ hasText: /^You carry/ }).waitFor({ timeout: 3000 });
  await audible();
  await page.waitForTimeout(330);
  await shot('flag');
  await page.keyboard.up('g');
  assert.equal((await save()).checkpoint, 'match');
  await page.keyboard.press('Escape');
  assert.equal(await screen(), 'pause');
  await page.waitForFunction(() => window.peak() < 0.0001, undefined, { timeout: 3000 });
  await page.keyboard.press('Escape');
  await untilFlying(page);
  await audible();
  assert.ok(new Set(music().map(r => r.url())).size >= 3);
  assert.equal(page.url(), target);
  const first = await save();
  await go(true);
  assert.deepEqual(await save(), first);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow, noarchive');
  await click('continue');
  await untilFlying(page);
  await audible();
  await page.waitForTimeout(600);
  await shot('resumed');
  assert.equal(page.url(), target);
  assert.equal(await page.locator('#hud').getAttribute('data-mode'), 'match');
  for (const response of requests) {
    const url = new URL(response.url());
    assert.ok([200, 304].includes(response.status()), url.href + ' HTTP ' + response.status());
    if (url.protocol === 'blob:') {
      assert.equal(url.origin, new URL(target).origin, 'Only use blobs decoded in this page');
      continue;
    }
    assert.ok(url.href === target || url.href.startsWith(new URL(target).origin + '/assets/war-games/build/'), url.href);
    if (response.status() === 200) {
      // On revalidation headerValue() can expose just the wire 304.
      // headers() is the effective response, including the stored copy.
      const header = response.headers()['x-robots-tag']?.toLowerCase().split(/\s*,\s*/);
      for (const directive of ['noindex', 'nofollow', 'noarchive']) assert.ok(header?.includes(directive), url.href);
    }
  }
  assert.deepEqual(errors, []);
  console.log('Verified two reloads, handoff, game audio, silent pause, resume, checkpoint and',
    new Set(requests.filter(r => !r.url().startsWith('blob:')).map(r => r.url())).size, 'same-origin resources');
} finally {
  await game.close();
}
