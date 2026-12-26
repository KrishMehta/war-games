import assert from 'node:assert/strict';

export async function waitFor(game, label, ticks = 3800, stride = 21) {
  const { page, advance } = game;
  while (ticks >= 0) {
    const state = await page.evaluate(() => {
      const screen = document.body.dataset.screen;
      const hud = document.querySelector('#hud');
      const panel = screen === 'flight' ? hud : document.querySelector('#menu');
      return [screen, screen === 'flight' ? hud.dataset.phase : '', panel.innerText].join(' ');
    });
    if (state.includes(label)) return state;
    if (state.startsWith('debrief')) throw Error('Missed ' + label + ' in ' + state);
    await advance(stride);
    ticks -= stride;
  }
  assert.fail('Timed out waiting for ' + label);
}

export async function touchControls(page) {
  const session = await page.context().newCDPSession(page);
  const fingers = new Map();
  let next = 1;
  const send = (type, finger) => session.send('Input.dispatchTouchEvent', { type, touchPoints: [finger] });
  const down = async (name, dx = 0, dy = 0) => {
    const box = await page.locator('[data-control="' + name + '"]').boundingBox();
    assert.ok(box, 'Touch target ' + name + ' should be on screen');
    const x = box.x + box.width * (0.5 + dx), y = box.y + box.height * (0.5 + dy);
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-control]')?.dataset.control, [x, y]);
    assert.equal(hit, name, 'Touch hit at (' + x + ', ' + y + ')');
    fingers.set(name, { x, y, id: next++ });
    await send('touchStart', fingers.get(name));
  };
  const up = async name => {
    const finger = fingers.get(name);
    await send('touchEnd', finger);
    fingers.delete(name);
  };
  const tap = async name => {
    await down(name);
    await up(name);
  };
  return { down, up, tap };
}
