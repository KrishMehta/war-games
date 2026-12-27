import assert from 'node:assert/strict';
import test from 'node:test';

import { Group, PlaneGeometry, Vector3 } from 'three';

import { Chase } from '../src/scene/chase';
import { mountStandard, ripple } from '../src/scene/pennants';

test('both standards stay pinned under load and their forked hems never turn inside out', () => {
  for (const [length, width, columns, rows] of [[6.47, 2.16, 40, 12], [5.43, 1.55, 20, 6]]) {
    const cloth = new PlaneGeometry(length, width, columns, rows);
    const { position: p, normal } = cloth.attributes;
    for (let i = 0; i < 90; i++) {
      const time = i * 0.093;
      ripple(cloth, time, length, width);
      for (let row = 0; row <= rows; row++) {
        const pin = row * (columns + 1);
        assert.ok(Math.abs(p.getX(pin)) < 1e-6 && Math.abs(p.getZ(pin)) < 1e-6);
        assert.ok(Math.abs(p.getY(pin) - width * (0.5 - row / rows)) < 1e-6);
        for (let col = 1; col <= columns; col++) {
          assert.ok(p.getZ(pin + col) < p.getZ(pin + col - 1));
        }
      }
      assert.ok(p.getZ(columns) < p.getZ(rows / 2 * (columns + 1) + columns));
      assert.ok(normal.array.every(Number.isFinite));
    }
    const frozen = p.array.slice();
    ripple(cloth, 89 * 0.093, length, width);
    assert.deepEqual(p.array, frozen);
  }
});

test('the standard stays in its socket across distances and fits beside the loss report', () => {
  const flag = new Group(), seat = new Group(), lens = new Chase();
  const cloth = new PlaneGeometry(6.47, 2.16, 40, 12);
  seat.position.set(-31, 259, -493);
  for (const aspect of [4 / 3, 1.6, 844 / 390]) {
    lens.resize(720 * aspect, 720);
    for (const bank of [-0.61, 0, 0.45]) {
      seat.rotation.set(0.16, 2.21, bank, 'YXZ');
      for (const [range, close] of [[18, false], [760, false], [760, true]] as const) {
        mountStandard(flag, seat, range, close);
        const socket = seat.worldToLocal(flag.localToWorld(new Vector3(0, -2.56, 0)));
        assert.ok(socket.distanceTo(new Vector3(0.425, -0.34, -0.33)) < 1e-5);
      }
      lens.report(seat, false);
      for (let frame = 0; frame < 12; frame++) {
        ripple(cloth, frame / 11, 6.47, 2.16);
        const p = cloth.attributes.position;
        const v = new Vector3();
        for (let i = 0; i < p.count; i++) {
          flag.localToWorld(v.fromBufferAttribute(p, i)).project(lens.camera);
          assert.ok(v.x > 0.01 && v.x < 0.983 && Math.abs(v.y) < .98, JSON.stringify({ v, bank, aspect }));
        }
      }
    }
  }
});
