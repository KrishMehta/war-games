import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { untilFlying } from './match-check.mjs';

const key = 'war-games.v1';
const original = {
  'gauntlet.v1': '{"best":93.16,"preset":6}',
  'gauntlet.v1.echo': '{"v":1,"time":93.16,"samples":[[0,1,2]]}'
};
const ready = async (page, screen) => {
  await page.locator(`body[data-screen="${screen}"] #menu[aria-busy="false"]`).waitFor({ state: 'attached' });
};
const flying = async page => {
  await untilFlying(page);
  await page.locator('#objective').filter({ hasText: /carries/i }).waitFor();
};

async function scenario(name, check) {
  const game = await browserGame({ url: process.env.URL, out: '.work/recovery', controlled: false });
  const { ctx, page, target, errors, requests } = game;
  const origin = new URL(target).origin;
  const exceptions = [], failed = [], blocked = [];
  page.on('pageerror', e => exceptions.push(e.message));
  page.on('requestfailed', request => failed.push([request.url(), request.failure()?.errorText]));
  // Seed a new browser context once. Reseeding on navigation could hide a deletion.
  const localStorage = Object.entries(original).map(([name, value]) => ({ name, value }));
  async function journal() {
    const { origins } = await ctx.storageState();
    const saved = origins.find(entry => entry.origin === origin);
    assert.ok(saved, 'Missing original storage');
    const entries = Object.fromEntries(saved.localStorage.map(({ name, value }) => [name, value]));
    const raw = entries[key];
    delete entries[key];
    assert.deepEqual(entries, original);
    if (raw === undefined) return null;
    const save = JSON.parse(raw);
    assert.ok(save && typeof save === 'object');
    return save;
  }

  // Abort the real hashed archive. For a persistent outage, leave the route
  // blocked through the automatic retry and reconnect only on the error page.
  async function interrupt(pack, trigger, recover) {
    const pattern = new RegExp('/assets/war-games/build/' + pack + '-[0-9a-f]{16}\\.bin$');
    const attempts = [];
    let offline = true;
    const handler = async route => {
      const url = route.request().url();
      attempts.push(url);
      if (!offline) return route.continue();
      blocked.push([url, 'net::ERR_CONNECTION_RESET']);
      if (!recover) offline = false;
      await route.abort('connectionreset');
    };
    await page.route(pattern, handler);
    try {
      await trigger();
      if (recover) {
        assert.equal(attempts.length, 2, pack + ' should retry once automatically');
        offline = false;
        await recover();
      }
      assert.equal(attempts.length, recover ? 3 : 2);
      assert.equal(new Set(attempts).size, 1);
      assert.deepEqual(requests.filter(r => r.url() === attempts[0]).map(r => r.status()), [200]);
    } finally {
      await page.unroute(pattern, handler);
    }
  }

  try {
    await ctx.setStorageState({ cookies: [], origins: [{ origin, localStorage }] });
    await check(game, interrupt, journal);
    await journal();
    assert.equal(page.url(), target);
    assert.deepEqual(exceptions, []);
    assert.deepEqual(failed, blocked);
    assert.deepEqual(requests.filter(r => r.status() >= 400).map(r => r.url()), []);
    const unexpected = errors.filter(s => s !== 'Failed to load resource: net::ERR_CONNECTION_RESET');
    // The boot handler logs the fetch exception before it renders the retry button.
    if (name === 'title' && unexpected[0]?.startsWith('TypeError: Failed to fetch')) unexpected.shift();
    assert.deepEqual(unexpected, []);
    console.log('Passed', name);
  } catch (error) {
    console.error(await page.locator('body').innerText(), { failed, blocked, errors });
    await game.shot(name + '-error');
    throw error;
  } finally {
    await game.close();
  }
}

await scenario('transient', async ({ go, page, action }, interrupt) => {
  await interrupt('terrain', () => go());
  assert.ok(await action('lesson').isVisible());
  assert.ok(await page.locator('#retry').isHidden());
});

await scenario('title', async ({ page, target, shot, click }, interrupt) => {
  const retry = page.locator('#retry');
  await interrupt('terrain', async () => {
    const response = await page.goto(target);
    assert.equal(response.status(), 200);
    await retry.waitFor({ state: 'visible' });
    assert.match(await page.locator('#load-state').innerText(), /could not load/i);
    await shot('title-interrupted');
  }, async () => {
    await retry.click();
    await ready(page, 'title');
    await page.locator('#loader').waitFor({ state: 'hidden' });
    await click('lesson');
    await untilFlying(page);
  });
});

await scenario('rider-and-squad', async ({ go, page, click, shot }, interrupt, journal) => {
  await go();
  await click('practice');
  await click('roster');
  await ready(page, 'roster');
  await interrupt('rider-8', async () => {
    await click('rider-8');
    await page.locator('body[data-screen="roster-failed"] [data-act="repeat-rider"]').waitFor();
    assert.match(await page.locator('#menu h2').innerText(), /rider unavailable/i);
    await shot('rider-interrupted');
  }, async () => {
    await click('repeat-rider');
    await ready(page, 'roster');
    assert.match(await page.locator('.leaf h3').innerText(), /xaden/i);
    await click('select');
    await ready(page, 'practice');
  });
  assert.equal((await journal()).rider, 8);
  await click('home');
  await ready(page, 'title');
  await click('brief');
  await interrupt('visitor-9', async () => {
    await click('launch');
    await page.locator('body[data-screen="failed"] [data-act="retry"]').waitFor();
    assert.match(await page.locator('#menu h2').innerText(), /flight interrupted/i);
    await shot('squad-interrupted');
  }, async () => {
    const saved = await journal();
    assert.equal(saved.checkpoint, 'match');
    await click('retry');
    await flying(page);
    await shot('squad-restored');
    assert.deepEqual(await journal(), saved);
  });
  await go(true);
  await click('practice');
  await ready(page, 'practice');
  assert.match(await page.locator('#menu h2').innerText(), /xaden/i);
});

await scenario('memory', async ({ go, page, click, action, shot }, _interrupt, journal) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage disabled', 'SecurityError'); }
    });
  });
  await go();
  const invert = action('opt-invert').locator('strong');
  assert.equal(await action('continue').count(), 0);
  await click('settings');
  assert.match(await page.locator('#save-note').innerText(), /storage unavailable.*reload/i);
  await click('opt-invert');
  await shot('storage-unavailable');
  await click('close-options');
  await click('brief');
  await click('launch');
  await flying(page);
  await click('pause');
  await click('home');
  await ready(page, 'title');
  assert.ok(await action('continue').isVisible());
  assert.equal(await journal(), null);
  await page.locator('.lobby .menu').evaluate(menu => Promise.all(menu.getAnimations().map(a => a.finished)));
  await shot('memory-checkpoint');
  await click('continue');
  await flying(page);
  await click('pause');
  await click('settings');
  assert.equal(await invert.textContent(), 'On');
  await go(true);
  assert.equal(await action('continue').count(), 0);
  await click('settings');
  assert.equal(await invert.textContent(), 'Off');
  assert.equal(await journal(), null);
});
