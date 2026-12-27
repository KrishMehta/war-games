import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { touchControls } from './controls.mjs';
import { untilFlying } from './match-check.mjs';

function overlaps() {
  const box = el => el.getBoundingClientRect();
  const visible = el => box(el).width > 0 && box(el).height > 0;
  const boxes = css => Array.from(document.querySelectorAll(css)).filter(visible);
  const faults = [];
  function check(views, others) {
    for (const view of views) {
      const a = box(view);
      if (a.left < -1 || a.right > innerWidth + 1 || a.top < -1 || a.bottom > innerHeight + 1) {
        faults.push('Offscreen ' + view.textContent);
      }
      for (const other of others) {
        const b = box(other);
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
          faults.push((view.id || view.textContent) + ' overlaps ' + (other.id || other.textContent));
        }
      }
    }
  }
  const corners = boxes('.top-left, .top-right');
  const pads = boxes('#touch [data-control]');
  check(boxes('#course'), corners);
  check(boxes('#advice, #call'), pads);
  check(boxes('.mark.chosen span, .mark.chosen i'), [...pads, ...corners, ...boxes('#course')]);
  for (const target of pads) {
    const { left, top, width, height } = box(target);
    if (document.elementFromPoint(left + width / 2, top + height / 2)?.closest('[data-control]') !== target) {
      faults.push('Cannot tap ' + target.dataset.control);
    }
  }
  return faults;
}

for (const [width, height] of [[568, 320], [667, 375], [740, 360], [844, 390]]) {
  const game = await browserGame({ tutorials: false, phone: true, width, height, url: process.env.URL, out: '.work/layout/' + width });
  const { go, page, advance, click, errors, shot } = game;
  const touch = await touchControls(page);
  async function inspect(label) {
    await page.waitForTimeout(40);
    await advance(3);
    const collisions = await page.evaluate(overlaps);
    await shot(label);
    assert.deepEqual(collisions, [], width + ' ' + label + ' ' + collisions.join(' '));
  }
  try {
    await go();
    await click('brief');
    await click('launch');
    await untilFlying(page);
    await advance(68);
    await inspect('escort');
    assert.ok(await page.locator('.mark.carrier').count());
    await touch.down('follow');
    await advance(806);
    await inspect('follow');
    await touch.tap('pass');
    await advance(150);
    await inspect('carry');
    await touch.tap('strike');
    await advance(22);
    await touch.tap('power');
    await advance(23);
    await inspect('cooldowns');
    const power = page.locator('#touch [data-control="power"]');
    const intercept = page.locator('#touch [data-control="strike"]');
    assert.equal(await power.getAttribute('data-rest'), '22s');
    assert.match(await intercept.getAttribute('data-rest'), /^[1-6]s$/);
    await advance(780, 10);
    assert.equal(await intercept.getAttribute('data-rest'), null);
    assert.match(await power.getAttribute('data-rest'), /^1[456]s$/);
    await touch.up('follow');
    assert.deepEqual(errors, []);
    console.log(width + ' × ' + height, 'checked labels, focused markers and touch targets');
  } finally {
    await game.close();
  }
}
