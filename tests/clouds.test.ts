import assert from 'node:assert/strict';
import test from 'node:test';

import { RepeatWrapping } from 'three';

import { ridgeShadows, shadowSpan, vaporField } from '../src/world/clouds';
import { sunlight } from '../src/world/light';

test('a ridge casts a descending shadow behind it and leaves the sunward pass open', () => {
  const size = 160, step = shadowSpan / size;
  const length = Math.hypot(sunlight.x, sunlight.z);
  const along = (x: number, z: number) => (x * sunlight.x + z * sunlight.z) / length;
  const ridge = ridgeShadows((x, z) => Math.abs(along(x, z) - step / 2) < 5 ? 160 : -48, size);
  const height = (offset: number) => ridge.image.data![(size / 2 + offset) * size + size / 2] * 4 - 320;
  assert.equal(height(0), 160);
  assert.equal(height(1), -48);
  for (const distance of [1, 4, 16, 32]) {
    const ceiling = 160 - distance * step * sunlight.y / length;
    assert.ok(Math.abs(height(-distance) - ceiling) <= 2);
  }
  assert.equal(height(-53), -48);
  ridge.dispose();
});

test('volumetric texture has repeatable density and wraps smoothly on every axis', () => {
  const a = vaporField(), b = vaporField();
  const { width, data } = a.image;
  assert.deepEqual(a.image.data, b.image.data);
  assert.ok(data.some(v => v > 189) && data.some(v => v < 60));
  assert.deepEqual([a.wrapS, a.wrapT, a.wrapR], Array(3).fill(RepeatWrapping));
  for (const stride of [1, width, width * width]) {
    let seam = 0, interior = 0;
    for (let k = 0; k < data.length; k++) {
      if (Math.floor(k / stride) % width !== 0) continue;
      seam += Math.abs(data[k] - data[k + (width - 1) * stride]);
      interior += Math.abs(data[k] - data[k + stride]);
    }
    assert.ok(seam < 1.25 * interior, 'periodic noise has a visible seam');
  }
  a.dispose();
  b.dispose();
});
