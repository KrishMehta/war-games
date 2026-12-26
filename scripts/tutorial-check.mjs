// Use the visible instruction and real controls. Never set the game state.
import assert from 'node:assert/strict';

import { browserGame } from './browser.mjs';
import { gamepadControls, installPad, touchControls } from './controls.mjs';
import { untilFlying } from './match-check.mjs';

const phone = process.argv.includes('--phone');
const controller = process.argv.includes('--pad');
const single = process.argv.find(arg => arg.startsWith('--lesson='))?.slice(9);
const chain = process.argv.includes('--chain');
const all = process.argv.includes('--all') || chain;
const resume = process.argv.includes('--resume');
const width = Number(process.env.WIDTH) || undefined, height = Number(process.env.HEIGHT) || undefined;
const out = '.work/tutorial/' + (width || (phone ? 'touch' : controller ? 'controller' : 'desktop'));
const game = await browserGame({ phone, url: process.env.URL, out, width, height, init: controller ? installPad : undefined });
const { go, page, screen, advance, shot, errors, close } = game;
const pad = controller && gamepadControls(game);
const buttons = { A: 0, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, L3: 10, R3: 11, 'D-pad ↓': 13 };
async function click(action) {
  if (!pad) return game.click(action);
  await game.action(action).waitFor({ state: 'visible', timeout: 10000 });
  const active = page.locator('#menu .active');
  for (let i = 0; i < 24; i++) {
    if (await active.getAttribute('data-act') === action) return pad.tap(0);
    await pad.tap(13);
  }
  assert.fail('Cannot select ' + action + ' on the controller');
}
const touch = phone && await touchControls(page);
const key = page.keyboard;
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('war-games.v1')));
const pause = () => pad ? pad.tap(9) : phone ? click('pause') : key.press('Escape');
const read = () => page.evaluate(() => {
  const p = document.querySelector('#tutorial');
  if (!p || p.hidden || document.body.dataset.screen !== 'flight') return;
  const name = p.querySelector('kbd').textContent;
  const button = document.querySelector('#touch .teaching');
  const rect = p.getBoundingClientRect();
  const errors = [];
  if (rect.left < 0 || rect.right > innerWidth || rect.top < 0 || rect.bottom > innerHeight) errors.push('panel outside screen');
  for (const el of document.querySelectorAll('#touch [data-control], #sight, #hud .skip, #hud .gauge')) {
    const box = el.getBoundingClientRect();
    if (box.width && box.height && box.left < rect.right && box.right > rect.left &&
        box.top < rect.bottom && box.bottom > rect.top) errors.push('overlaps ' + (el.id || el.textContent));
  }
  if (button) {
    const b = button.getBoundingClientRect();
    const target = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('[data-control]');
    if (target !== button) errors.push('covered control ' + button.textContent);
    if (button.dataset.control !== 'stick' && button.textContent !== name) errors.push('wrong touch key ' + name);
  }
  return {
    id: p.dataset.tip, device: p.dataset.input, name, title: p.querySelector('strong').textContent, button: button?.dataset.control,
    verb: p.querySelector('.lesson-heading span').textContent, waiting: p.dataset.waiting === 'true',
    timer: document.querySelector('#timer')?.textContent, goal: document.querySelector('#egg')?.textContent,
    towers: document.querySelectorAll('#marks .pale').length, errors
  };
});
async function lookAround() {
  if (pad) {
    await pad.axis(2, 0.9);
    await advance(24);
    await pad.axis(2, 0);
  } else if (phone) {
    const session = await page.context().newCDPSession(page);
    const { width, height } = page.viewportSize();
    const y = height * 0.41;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: width * 0.41, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: width * 0.64, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.move(615, 410);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(745, 410, { steps: 4 });
    await page.mouse.up({ button: 'right' });
  }
}

let held;
async function release() {
  if (held) {
    if (pad && held.startsWith('Stick')) await pad.axis(/[↑↓]/.test(held) ? 1 : 0, 0);
    else if (pad) await pad.hold(buttons[held], false);
    else if (touch) await touch.up(held);
    else await key.up(held);
    held = undefined;
  }
}

async function followLesson(name, required = []) {
  await untilFlying(page);
  const seen = new Set();
  const log = [];
  let previous = '', steps = 0;
  await advance(5);
  for (let i = 0; i < 900 && await screen() === 'flight'; i++) {
    const p = await read();
    const id = p?.id ?? '';
    const changed = previous !== id + p?.name;
    if (changed) {
      await release();
      steps = 0;
      previous = id + p?.name;
      if (p) {
        assert.equal(p.device, pad ? 'pad' : phone ? 'touch' : 'keys');
        assert.deepEqual(p.errors, [], name + ' ' + id + ' ' + p.errors);
        if (name === 'defense' || name.startsWith('bond-')) {
          assert.equal(p.goal, name === 'defense' ? 'Flag defense' : 'Rider power');
          assert.equal(p.towers, 0);
        }
        log.push(id);
        if (!seen.has(id)) {
          seen.add(id);
          if (!all || single || !name.startsWith('bond-')) await shot(name + '-' + id);
          if (resume && name === 'story' && id === 'stop') await reloadRescue();
          if (p.waiting && ['join','stop','catch','release','release-fork','recover','first-bolt'].includes(id)) {
            await advance(655, 12);
            const held = await read();
            assert.equal(held?.id, id, 'Time ran out at ' + id);
            assert.equal(held.timer, p.timer, 'Clock changed during ' + id);
          }
        }
      }
    }
    assert.ok(++steps < 160, name + ' stuck on ' + JSON.stringify(p));
    if (p?.name && !held) {
      const code = phone ? p.button : p.name === 'A / D' ? 'a' : p.name;
      if (p.verb === 'Hold') {
        if (pad && code.startsWith('Stick')) {
          await pad.axis(/[↑↓]/.test(code) ? 1 : 0, /[↑←]/.test(code) ? -1 : 1);
        } else if (pad) {
          assert.ok(code in buttons, code);
          await pad.hold(buttons[code], true);
        } else if (touch && code === 'stick') {
          const [x, y] = p.name.includes('↑') ? [0, -0.47] : p.name.includes('↓') ? [0, 0.47] :
            p.name.endsWith('←') ? [-0.47, 0] : [0.47, 0];
          await touch.down(code, x, y);
        } else if (touch) await touch.down(code);
        else await key.down(code);
        held = code;
      } else if (['Press', 'Tap'].includes(p.verb)) {
        if (pad) {
          assert.ok(code in buttons, code);
          await pad.tap(buttons[code]);
        } else if (touch) await touch.tap(code);
        else await key.press(code);
      } else await lookAround();
    }
    await advance(p?.waiting ? 20 : 48, 6);
  }
  await release();
  const report = await page.locator('#menu').innerText();
  console.log(name, log.join(' '), report.split('\n').slice(0, 2));
  await shot(name + '-end');
  for (const step of required) assert.ok(seen.has(step), 'Missed ' + step + ' in ' + name);
  if (name === 'night-story') assert.equal(await screen(), 'choice');
  else if (name === 'begin') assert.equal(await screen(), 'brief');
  else {
    assert.equal(await screen(), 'debrief', report);
    if (name === 'story') assert.match(report, /prevails/i);
    else if (name === 'resson') assert.match(report, /cost of resson/i);
    else if (name === 'eltuval') assert.match(report, /orders fulfilled/i);
    else {
      assert.match(report, /tutorial\s+·\s+complete/i);
      const clipped = await page.locator('.lesson-result button').evaluateAll(nodes => nodes.filter(node => {
        const b = node.getBoundingClientRect();
        return b.left < 0 || b.right > innerWidth || b.bottom > innerHeight || b.top < 0 ||
          document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('button') !== node;
      }).map(node => node.innerText));
      assert.deepEqual(clipped, [], name + ' lesson result ' + clipped.join(' '));
    }
  }
}

const courseSteps = {
  basics: ['bank', 'dive', 'climb', 'surge', 'brake', 'look', 'center'],
  formation: ['join', 'take', 'return'], defense: ['draw', 'intercept'], watch: ['focus', 'feint', 'decoy', 'relay', 'egg'],
  dive: ['drop', 'recover'], landing: ['land', 'final', 'launch'],
  rescue: ['stop', 'under', 'catch', 'charge', 'release'], night: ['wards', 'hail', 'call'],
  report: ['pass', 'hq'], battle: ['first-bolt', 'flier-blade', 'draw-wyverns', 'scatter-wyverns',
    'call-andarna', 'guide-fork', 'release-fork', 'signal-xaden', 'escort-road']
};

async function reloadRescue() {
  const { learned: before, ...story } = await save();
  assert.equal(story.checkpoint, 'rescue');
  assert.ok(story.rescue?.drew && story.storySeed === story.rescue.seed);
  await go(true);
  await click('tutorials');
  await click('learn-dive');
  await followLesson('dive', courseSteps.dive);
  const { learned, ...after } = await save();
  assert.deepEqual(after, story, 'The dive lesson changed a live rescue checkpoint');
  assert.deepEqual(new Set(learned), new Set([...before, 'dive']));
  await click('home');
  await click('continue');
  await untilFlying(page);
  for (let i = 0; i < 60 && !(await read()); i++) await advance(30);
  const tip = await read();
  assert.ok(tip?.waiting && tip.id === 'stop', 'Resume should return to the duel');
  console.log('Restored the rescue and skipped learned objectives');
}

async function helpAndResume() {
  await click('brief');
  await click('launch');
  await untilFlying(page);
  await advance(12);
  assert.equal((await read()).id, 'join');
  if (pad) await pad.tap(15);
  else if (touch) await click('skip-tip');
  else await key.press('h');
  await advance(14);
  assert.equal(await read(), undefined);
  await pause();
  await click('coach');
  await advance(6);
  assert.ok((await read()).waiting);
  await pause();
  await click('settings');
  await click('opt-tutorials');
  await click('close-options');
  await click('resume');
  await advance(12);
  assert.equal(await read(), undefined);
  await go(true);
  assert.equal((await save()).settings.tutorials, false);
  await click('continue');
  await untilFlying(page);
  await advance(6);
  assert.equal(await read(), undefined);
  await pause();
  await click('coach');
  await advance(6);
  assert.equal((await read()).id, 'join');
  assert.equal((await save()).settings.tutorials, false);
  await pause();
  await click('coach');
  await advance(6);
  assert.equal(await read(), undefined);
  await pause();
  await click('home');
  await click('tutorials');
  await click('toggle-tutorials');
  await click('close-tutorials');
  await click('continue');
  await followLesson('story', ['join', 'draw', 'return', 'stop', 'under', 'catch', 'release', 'egg']);
  assert.equal((await save()).checkpoint, 'night');
  assert.ok((await save()).learned.includes('defense'), 'Forgot the lure from before the checkpoint');
}

async function campaigns() {
  await advance(160);
  await shot('title');
  await click('lesson');
  await followLesson('begin', courseSteps.basics);
  await click('launch');
  await followLesson('story', [...courseSteps.formation, ...courseSteps.defense, 'ability', 'feint', 'relay',
    ...courseSteps.rescue, 'egg']);
  assert.equal((await save()).checkpoint, 'night');
  await click('alarm');
  await click('night');
  await followLesson('night-story', courseSteps.night);
  await click('defend');
  await click('resson');
  await followLesson('resson', courseSteps.battle);
  await click('choice');
  await page.locator('body[data-screen="choice"]').waitFor();
  await click('eltuval');
  await followLesson('eltuval', courseSteps.report);
  const data = await save();
  assert.deepEqual(data.endings.sort(), ['eltuval', 'resson']);
  assert.equal(data.checkpoint, 'choice');
}

async function menu() {
  await click('brief');
  await click('launch');
  await untilFlying(page);
  await advance(20);
  await pause();
  await click('home');
  const { learned: before, ...story } = await save();
  assert.equal(story.checkpoint, 'match');
  await click('tutorials');
  await shot('catalogue');
  const flightIds = await page.locator('.lessons [data-act^="learn-"]').evaluateAll(nodes =>
    nodes.map(button => button.dataset.act.slice(6)));
  assert.deepEqual(flightIds.toSorted(), Object.keys(courseSteps).toSorted());
  const ids = single ? [single] : [...flightIds, ...Array.from({ length: 11 }, (_, i) => 'bond-' + i)];
  const expected = new Set(before);
  for (const [index, id] of ids.entries()) {
    if (id.startsWith('bond-') && await game.action('choose-power').count()) {
      await click('choose-power');
      await shot('powers');
    }
    await click('learn-' + id);
    await followLesson(id, courseSteps[id] ?? ['ability', 'activated']);
    const { learned, ...data } = await save();
    assert.deepEqual(data, story, 'Practice overwrote the story in ' + id);
    expected.add(id);
    assert.deepEqual(new Set(learned), expected, id);
    const next = ids[index + 1];
    if (chain && next && next !== 'bond-0') {
      assert.equal(await page.locator('.lesson-result .active').getAttribute('data-act'), 'learn-' + next);
      continue;
    }
    await click('all-lessons');
    assert.match(await game.action('learn-' + id).getAttribute('aria-label'), /Completed/);
  }
  await go(true);
  const { learned, ...data } = await save();
  assert.deepEqual(new Set(learned), expected);
  assert.deepEqual(data, story);
}

try {
  await go();
  if (process.argv.includes('--inverted')) {
    await click('settings');
    await click('opt-invert');
    await click('close-options');
  }
  if (resume) await helpAndResume();
  else if (all || single) await menu();
  else await campaigns();
  assert.deepEqual(errors, []);
  console.log('Guided flights passed', pad ? 'controller' : phone ? 'touch' : 'keyboard');
} catch (error) {
  await shot('failed');
  console.log((await page.locator('body').innerText()).slice(0, 850));
  throw error;
} finally {
  await close();
}
