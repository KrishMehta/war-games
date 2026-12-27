import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { Air } from '../src/scene/air';
import { Evacuation } from '../src/settlement/evacuation';
import { streetLight } from '../src/settlement/sun';
import { town } from '../src/sim/town';

test('lantern reflections track the brightest streetlight, including fractional positions', () => {
  const light = { x: 85.1, y: town.y + 4.25, z: -211.3 };
  const { image } = streetLight([light, { ...light, x: 64 }]);
  const read = (x: number, z: number) => {
    const start = 4 * (x + 44 + image.width * (z + 304));
    const [, power, u, v] = image.data.slice(start, start + 4);
    return { power, x: x + (u - 127.5) / 10, z: z + (v - 127.5) / 10 };
  };
  const near = read(85, -211);
  assert.ok(near.power > read(80, -211).power);
  assert.equal(read(47, -211).power, 0);
  assert.ok(Math.abs(read(63, -211).x - 64) < 0.06);
  for (const sample of [near, read(81, -213), read(90, -209)]) {
    assert.ok(Math.abs(sample.x - light.x) < 0.06);
    assert.ok(Math.abs(sample.z - light.z) < 0.06);
  }
});

test('holding the column freezes the stride while its torch flickers and follows the carrier', () => {
  const air = new Air(new T.Scene(), new T.Texture(), []);
  const crowd = new Evacuation();
  const { people, torches } = crowd;
  const gait = people.geometry.getAttribute('gait');
  crowd.update(0, [-1, -1, -1], air);
  assert.ok(people.instanceColor);
  assert.equal(people.count, 0);
  const progress = [0.34, 0.47, 0.62];
  crowd.update(8, progress, air, false);
  const pose = gait.array.slice();
  const lights = torches.map(t => t.clone());
  const wide = people.geometry.drawRange.count;
  assert.ok(wide > 0 && wide < people.geometry.index!.count);
  assert.equal(people.count, 30);
  for (const [i, light] of torches.entries()) {
    const foot = new T.Matrix4();
    people.getMatrixAt(i * 10, foot);
    const tip = new T.Vector3().fromBufferAttribute(air.flame.centres, i);
    assert.ok(tip.distanceTo(new T.Vector3(light.x, light.y, light.z)) < 0.0001);
    assert.ok(tip.distanceTo(new T.Vector3().setFromMatrixPosition(foot)) < 2.63);
    assert.equal(gait.getW(i * 10), 1);
  }
  crowd.update(8.67, progress, air);
  assert.deepEqual(gait.array, pose);
  assert.notEqual(torches[0].w, lights[0].w);
  assert.ok(people.geometry.drawRange.count > wide);
  crowd.update(8.68, [1, 0.51, -1], air);
  assert.equal(people.count, 10);
  assert.equal(torches[0].w, 0);
  assert.ok(torches[1].w > 0 && torches[1].x < lights[1].x);
  assert.equal(torches[2].w, 0);
  assert.notDeepEqual(gait.array, pose);
});
