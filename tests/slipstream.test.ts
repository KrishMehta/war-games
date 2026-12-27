import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { sculpt } from '../src/drake/anatomy';
import { dragons } from '../src/drake/bonds';
import { animate, soar } from '../src/drake/pose';
import { Slipstream } from '../src/scene/slipstream';
import { flight } from '../src/sim/flight';

const art = {
  hide: new T.MeshStandardMaterial(), horn: new T.MeshStandardMaterial(),
  sail: new T.MeshStandardMaterial(), fire: new T.MeshBasicMaterial()
};

test('condensation follows the moving wings, fades in air and clears on landing, retry and reduced motion', () => {
  const wake = new Slipstream(new T.Scene());
  const f = flight();
  const beast = sculpt(false, art, dragons.Tairn);
  const { mesh } = wake;
  const { position, density } = mesh.geometry.attributes;
  const advance = (t: number, enabled = true) => {
    f.z = -t*f.speed;
    beast.group.position.copy(f);
    animate(beast, soar(t, 3*t, f.roll));
    wake.update(beast, f, t, 0, enabled);
  };
  for (const rate of [30, 60, 120]) {
    f.grounded = false;
    f.speed = 25;
    advance(0);
    advance(1/rate);
    assert.ok(!mesh.visible);
    f.speed = 50;
    for (let i = 0; i <= rate; i++) advance(i/rate);
    assert.ok(mesh.visible);
    const oldest = mesh.geometry.drawRange.count / 12;
    assert.ok(density.getX(oldest * 2) > 0.9);
    for (const [i, wing] of beast.wings.entries()) {
      const d = wing.digits[0];
      const tip = d.at(1).applyMatrix4(beast.skeleton.boneInverses[d.joint]).applyMatrix4(beast.bones[d.joint].matrixWorld);
      assert.ok(tip.distanceTo(new T.Vector3().fromBufferAttribute(position, i * position.count / 2)) < 0.0001);
    }
    const frozen = position.array.slice();
    advance(1);
    assert.deepEqual(position.array, frozen);
    advance(1 + 1/rate, false);
    assert.ok(!mesh.visible);
    advance(2);
    advance(2 + 1/rate);
    assert.ok(mesh.visible);
    advance(0);
    assert.ok(!mesh.visible);
    advance(1/rate);
    assert.ok(mesh.visible);
    f.grounded = true;
    advance(2/rate);
    assert.ok(!mesh.visible);
  }
});
