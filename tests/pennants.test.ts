import assert from 'node:assert/strict';
import test from 'node:test';

import { PlaneGeometry } from 'three';

import { ripple } from '../src/scene/pennants';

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
