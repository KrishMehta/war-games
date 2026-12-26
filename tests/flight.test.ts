import assert from 'node:assert/strict';
import test from 'node:test';

import { advance, flight, idle, STEP, type Pilot } from '../src/sim/flight';
import { Ground, towers } from '../src/sim/land';

const land = new Ground(new Int16Array(321 ** 2).fill(-120 * 32));
land.obstacles = [...towers];

function fly(seconds: number, control: Partial<Pilot>, index = 0) {
  const f = flight(index);
  for (let i = 0; i < seconds / STEP; i++) advance(f, { ...idle, ...control }, land);
  return f;
}

test('climbing trades speed for altitude, a dive needs room to recover', () => {
  const dive = fly(2.4, { lift: -1 });
  const climb = fly(2.4, { lift: 1 });
  assert.ok(climb.speed < 17 && climb.y > 111);
  assert.ok(dive.speed > 40 && dive.y < 60);
  const y = dive.y;
  while (dive.pitch < 0) advance(dive, { ...idle, lift: 1 }, land);
  assert.ok(y - dive.y > 22);
  dive.y = -116.35;
  dive.pitch = -0.7;
  assert.equal(advance(dive, idle, land), 'impact');
});

test('banking carves a turn and light frames change direction faster', () => {
  const heavy = fly(1, { turn: 1 });
  const light = fly(1, { turn: 1 }, 6);
  assert.ok(heavy.yaw > 0.55 && light.yaw > heavy.yaw && heavy.x > 140);
  const angle = heavy.yaw;
  advance(heavy, idle, land);
  assert.ok(heavy.yaw > angle && heavy.roll > 0);
});

test('all mounts stay in the navigable valley with controls released', () => {
  for (let i = 0; i < 11; i++) {
    const f = fly(100, {}, i);
    assert.ok(Number.isFinite(f.x) && Math.hypot(f.x, f.z) < 930);
  }
});

test('a tower hides a pass or signal, but the parapet is visible from above', () => {
  const p = towers[1];
  const a = { ...p, x: p.x - 110, y: 18 };
  const b = { ...p, x: p.x + 110, y: 18 };
  assert.equal(land.visible(a, b), false);
  assert.equal(land.visible({ ...a, y: 140 }, p, 18), true);
});
