import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { sculpt } from '../src/drake/anatomy';
import { dragons, flightOrder } from '../src/drake/bonds';
import { animate, soar } from '../src/drake/pose';

const art = {
  hide: new T.MeshStandardMaterial(),
  horn: new T.MeshStandardMaterial(),
  sail: new T.MeshStandardMaterial(),
  fire: new T.MeshBasicMaterial()
};

test('the scalloped panels of all twelve dragons reach the hem without folding back on themselves', () => {
  for (const spec of flightOrder) {
    const { group } = sculpt(true, art, spec);
    const wing = group.getObjectByName('sail') as T.SkinnedMesh;
    const { position: p, panel } = wing.geometry.attributes;
    const indices = wing.geometry.getIndex()!;
    let panels = 0;
    for (let i = 0; i < indices.count; i += 3) {
      const a = indices.getX(i), b = indices.getX(i + 1), c = indices.getX(i + 2);
      if (!panel.getW(a)) continue;
      // Project the unbent wing onto its plan. The opposite side has
      // mirrored winding. A local reversal would form a pleat at the hem.
      const dx = p.getX(a), dz = p.getZ(a);
      const area = (p.getX(b) - dx) * (p.getZ(c) - dz) - (p.getX(c) - dx) * (p.getZ(b) - dz);
      assert.ok(area * dx > 0, spec.name);
      panels++;
    }
    assert.ok(panels > 0);
  }
});

test('the web reverses its bow under load without moving the finger attachments', () => {
  const model = sculpt(true, art);
  const wing = model.group.getObjectByName('sail') as T.SkinnedMesh;
  const { panel } = wing.geometry.attributes;
  const [a, b] = wing.geometry.morphAttributes.position;
  assert.equal(model.pressure, wing.morphTargetInfluences);
  let middle = -1;
  for (let i = 0; i < panel.count; i++) {
    const x = panel.getX(i), y = panel.getY(i);
    if (!panel.getW(i) || x === 0 || x === 1 || y === 0) assert.ok(Math.hypot(a.getY(i), b.getY(i)) < 1e-6);
    if (x === 0.5 && y === 0.5 && panel.getW(i) === 2) middle = i;
  }
  assert.ok(middle >= 0);
  const bow = (phase: number) => {
    animate(model, { ...soar(2, phase), power: 1 });
    return model.pressure![0] * a.getY(middle) + model.pressure![1] * b.getY(middle);
  };
  assert.ok(bow(0) < -0.09 && bow(Math.PI) > 0.12);
  assert.equal(sculpt(false, art).pressure, undefined);
});

test('the paired pupils turn together beneath fixed corneas and their lids still close', () => {
  for (const spec of [dragons.Tairn, dragons.Andarna]) {
    const model = sculpt(true, art, spec);
    const eyes = model.group.getObjectByName('fire') as T.SkinnedMesh;
    const { uv, cornea } = eyes.geometry.attributes;
    const before = cornea.array.slice();
    for (const bank of [1, -1]) {
      animate(model, soar(0, 0, bank));
      for (let i = 0; i < uv.count; i++) {
        assert.ok((cornea.getX(i) - uv.getX(i)) * bank > 0.1);
      }
    }
    assert.deepEqual(cornea.array, before);
    animate(model, soar(6.17, 0));
    assert.ok(model.eyes.every(index => model.bones[index].scale.y < 0.005));
  }
});

test('the hind talons trail the ankles and leave room for the tail in a hard bank', () => {
  const heel = new T.Vector3(), tip = new T.Vector3(), near = new T.Vector3();
  const segment = new T.Line3();
  for (const spec of flightOrder) {
    const model = sculpt(false, art, spec);
    const { limbs, tail, bones } = model;
    for (const bank of [-1.2, 1.2]) {
      for (let frame = 0; frame < 24; frame++) {
        animate(model, { ...soar(frame * 0.38, frame * 0.79, bank), power: 0.95 });
        model.group.updateMatrixWorld(true);
        for (const { front, paw } of limbs) {
          if (front) continue;
          bones[paw].getWorldPosition(heel);
          bones[paw].localToWorld(tip.set(0, 0, 1.15));
          assert.ok(tip.z < heel.z - 0.7, spec.name);
          for (let i = 1; i < tail.length; i++) {
            bones[tail[i - 1]].getWorldPosition(segment.start);
            bones[tail[i]].getWorldPosition(segment.end);
            segment.closestPointToPoint(heel, true, near);
            assert.ok(heel.distanceTo(near) > 0.88, spec.name);
            segment.closestPointToPoint(tip, true, near);
            assert.ok(tip.distanceTo(near) > 0.73, spec.name);
          }
        }
      }
    }
  }
});
