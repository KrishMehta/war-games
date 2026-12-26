import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as T from 'three';

import { sculpt } from '../src/drake/anatomy';
import { bondFor } from '../src/drake/bonds';
import { animate, soar } from '../src/drake/pose';
import { Chase } from '../src/scene/chase';
import type { Mount } from '../src/scene/flock';
import { touchdown } from '../src/scene/touchdown';
import { wrap } from '../src/sim/course';
import { advance, flight, idle, STEP } from '../src/sim/flight';
import { distance, flat, Ground, translate } from '../src/sim/land';
import { Landing } from '../src/sim/landing';

const ground = new Ground(new Int16Array(readFileSync('public/world/valley.bin').buffer));
const brake = { ...idle, brake: true };
const frame = 1 / 30;
const art = {
  hide: new T.MeshStandardMaterial(),
  horn: new T.MeshStandardMaterial(),
  sail: new T.MeshStandardMaterial(),
  fire: new T.MeshBasicMaterial()
};

function begin(index = 0) {
  const run = new Landing(flight(index), ground);
  run.toggle();
  assert.equal(run.phase, 'approach');
  return run;
}

function approach(index = 0) {
  const run = begin(index);
  for (let n = 0; run.phase === 'approach' && n < 30 / frame; n++) {
    const pilot = flat(run.f, run.target) < 135 ? brake : idle;
    run.tick(frame, pilot);
    assert.ok(run.f.clearance > 12);
  }
  assert.equal(run.phase, 'flare');
  assert.ok(run.committed);
  return run;
}

test('an unsafe landing request leaves ordinary flight untouched', () => {
  for (const where of [{ x: 460 }, { y: 20 }, { speed: 50 }, { pitch: -0.88 }, { x: -178, y: 98, z: -128 }]) {
    const f = Object.assign(flight(), where);
    const before = { ...f };
    const run = new Landing(f, ground);
    assert.ok(!run.ready && run.hint.length > 0);
    run.toggle();
    run.tick(1, brake);
    assert.ok(!run.active);
    assert.deepEqual(f, before);
  }
});

test('steer on approach, keep circling without braking and cancel without a position or speed change', () => {
  const run = begin(),
    other = begin();
  const fast = begin();
  fast.tick(1.2, { ...idle, dash: true });
  assert.ok(fast.f.speed > fast.f.tune.cruise + 3);
  run.tick(1.2, { ...idle, turn: 1, lift: 1 });
  other.tick(1.2, { ...idle, turn: -1, lift: -1 });
  assert.ok(run.f.x > other.f.x + 5 && run.f.y > other.f.y + 10);
  run.tick(35, idle);
  assert.ok(flat(run.f, run.target) < 140);
  run.tick(0.19, brake);
  run.tick(0.2, idle);
  assert.equal(run.phase, 'approach');
  assert.ok(!run.committed);
  run.tick(0.31, brake);
  assert.ok(run.committed);
  const before = { ...run.f };
  run.toggle();
  assert.ok(!run.active);
  assert.deepEqual(run.f, before);
});

test('every mount lands on all four feet, absorbs the impact and launches clear of the summit', () => {
  for (let i = 0; i < 11; i++) {
    const run = approach(i);
    const { f, target } = run;
    const spec = bondFor(i)[0];
    const beast = sculpt(false, art, spec);
    const scale = spec.scale;
    for (let n = 0; !run.grounded && n < 9 / frame; n++) {
      const before = { ...f };
      run.tick(frame, idle);
      assert.ok(distance(f, before) < 0.95 && Math.abs(wrap(f.yaw - before.yaw)) < 0.08, spec.name);
    }
    assert.ok(run.grounded && f.grounded && f.speed === 0);
    assert.equal(flat(f, target), 0);
    assert.ok(run.dust >= 0 && run.dust < frame);
    const planted = { ...f };
    beast.group.position.set(f.x, f.y - 3.38 * scale, f.z);
    beast.group.scale.setScalar(scale);
    for (const t of [0, 0.26, 0.34, 0.93, 2.6]) {
      run.tick(t, idle);
      const stance = run.stance!;
      const pose = { ...soar(47 + t, f.beat), ...stance, power: f.power, guard: stance.impact * 0.8 };
      animate(beast, pose);
      assert.equal(distance(f, planted), 0);
      for (const { paw, foot } of beast.limbs) {
        const pad = beast.bones[paw].getWorldPosition(new T.Vector3());
        assert.ok(Math.abs(pad.y - foot[1] * scale - target.y - 0.012) < 0.001, spec.name);
        assert.ok(Math.abs(pad.x - foot[0] * scale - target.x) < 0.001);
        assert.ok(Math.abs(pad.z - foot[2] * scale - target.z) < 0.001);
      }
    }
    assert.equal(run.dust, -1);
    run.toggle();
    run.tick(0.33, idle);
    assert.ok(f.grounded && run.stance!.impact > 0.5 && distance(f, planted) === 0);
    run.tick(0.5, idle);
    assert.ok(!f.grounded && f.y > planted.y && run.dust > 0);
    run.tick(4, idle);
    assert.ok(!run.active && !run.stance && run.dust === -1);
    assert.ok(f.x > 14 && f.y > 74 && Math.abs(f.speed - f.tune.cruise) < 0.001);
    assert.equal(advance(f, idle, ground), undefined);
  }
});

test('a go-around carries the sink rate into the climb, a last-second request touches down before leaving', () => {
  const early = approach();
  while (early.f.y > 65 && early.phase === 'flare') early.tick(frame, idle);
  const before = { ...early.f };
  early.toggle();
  assert.equal(early.phase, 'go-around');
  early.tick(STEP, idle);
  assert.ok(Math.abs(before.climb - early.f.climb) < 0.1 && distance(before, early.f) < 0.2);
  early.tick(4, idle);
  assert.ok(!early.active && early.f.y > before.y && early.dust === -1);

  const late = approach();
  while (late.f.y > 56 && late.phase === 'flare') late.tick(frame, idle);
  late.toggle();
  late.tick(0.6, idle);
  assert.ok(late.grounded && late.dust >= 0);
  late.tick(6, idle);
  assert.ok(!late.active && !late.f.grounded && late.f.y > 74);
});

test('a late free-flight landing blends the tail and keeps the chase lens clear of rock', () => {
  const run = approach(),
    lens = new Chase();
  const { f } = run;
  const beast = sculpt(false, art, bondFor(0)[0]);
  const mount = { beast, scale: beast.spec.scale } as Mount;
  const previous = new T.Quaternion();
  lens.resize(1152, 648);
  for (let n = 0; n < 6 / frame; n++) {
    run.tick(frame, idle);
    const t = 240 + n * frame;
    const pose = { ...soar(t, f.beat, f.roll), ...run.stance, power: f.power };
    animate(beast, pose);
    lens.chase(frame, f, ground, false, !n);
    touchdown(lens, mount, run, t, false);
    const tail = beast.bones[beast.tail[0]].quaternion;
    if (n) assert.ok(tail.angleTo(previous) < 0.15);
    previous.copy(tail);
    const eye = lens.camera.position;
    assert.ok(eye.y > ground.top(eye.x, eye.z) + 1.4);
    assert.ok(eye.distanceTo(f) > 11);
    const slot = { ...translate(f, f.yaw, 14, 12, 4), yaw: f.yaw, pitch: 0, roll: 0 };
    const small = run.companion(slot, t);
    assert.ok(eye.distanceTo(small) > 9);
    if (run.grounded) assert.ok(flat(small, run.target) > 31 && small.y > f.y + 6);
  }
});

test('the heavy forearms stay above the stone during compression even after a late downstroke', () => {
  const run = begin();
  const { f } = run;
  f.beat += 4.5;
  for (let n = 0; !run.grounded && n < 36 / frame; n++) run.tick(frame, flat(f, run.target) < 135 ? brake : idle);
  assert.ok(run.grounded);
  const spec = bondFor(0)[0];
  const beast = sculpt(true, art, spec);
  const hide = beast.group.getObjectByName('hide') as T.SkinnedMesh;
  const { position, skinIndex } = hide.geometry.attributes;
  const wrists = beast.limbs.filter(limb => limb.front).map(limb => limb.wrist);
  const point = new T.Vector3();
  // Check the underside of the skinned hock as the chest falls.
  function lowest() {
    const stance = run.stance!;
    const exhale = (1.5 * Math.PI) / (1.94 * spec.cadence);
    animate(beast, { ...soar(exhale, f.beat), ...stance, power: f.power, guard: stance.impact * 0.8 });
    beast.group.updateMatrixWorld(true);
    beast.skeleton.update();
    let min = Infinity;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) >= 1 || !wrists.includes(skinIndex.getX(i))) continue;
      const v = hide.getVertexPosition(i, point);
      min = Math.min(min, v.y * spec.scale);
    }
    assert.ok(Number.isFinite(min) && min > 0.01);
  }
  run.tick(0.26, idle);
  lowest();
  run.tick(1.4, idle);
  run.toggle();
  run.tick(0.34, idle);
  lowest();
});
