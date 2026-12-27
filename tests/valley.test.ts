import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { InstancedBufferAttribute, InstancedBufferGeometry } from 'three';

import { Ground } from '../src/sim/land';
import { lake, lakeRadius, shore } from '../src/sim/posts';
import { canopyMap } from '../src/world/canopy';
import { basin, moraine } from '../src/world/lake';
import { sunlight } from '../src/world/light';

test('the whole lake faces the sky and its shoals follow the flight contour', () => {
  const water = basin();
  const { position, uv } = water.attributes;
  const faces = water.index!.array;
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i],
      b = faces[i + 1],
      c = faces[i + 2];
    const x = position.getX(a),
      z = position.getZ(a);
    const y = (position.getZ(b) - z) * (position.getX(c) - x) - (position.getX(b) - x) * (position.getZ(c) - z);
    assert.ok(y > 0, 'a reversed triangle would open a hole between rings');
  }
  for (let i = 0; i < position.count; i++) {
    assert.equal(position.getY(i), lake.y);
    const r = lakeRadius(position.getX(i), position.getZ(i));
    assert.equal(uv.getX(i) > 0, r < 1);
  }
});

test('the beach closes below the water and lakeside pines are rooted on dry ground', () => {
  const ground = new Ground(new Int16Array(readFileSync('public/world/valley.bin').buffer));
  const { stand, shore, ringSize } = moraine(ground);
  const { position } = shore.attributes;
  const { root } = stand.attributes;
  assert.ok(stand.instanceCount > 0);
  const shoreVertices = new Set<string>();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    shoreVertices.add(x + ',' + z);
    // The first ring is the submerged apron. Stones whose caps protrude
    // out of the shallows are deliberately separate from that contour.
    if (i < ringSize) assert.ok(y < lake.y && lakeRadius(x, z) < 1);
    if (i >= ringSize * 4 && i < ringSize * 5) assert.ok(y > lake.y);
  }
  for (let i = 0; i < root.count; i++) {
    const x = root.getX(i),
      z = root.getZ(i);
    assert.ok(shoreVertices.has(x + ',' + z));
    assert.ok(root.getY(i) > lake.y && lakeRadius(x, z) > 1);
  }
});

test('forest shade follows the light and the lake rim only affects lake reflections', () => {
  const axis = new Float32Array([-1370, 1370]);
  const samples = new Int16Array(4).fill(-260 * 32);
  const stand = new InstancedBufferGeometry();
  stand.setAttribute('tree', new InstancedBufferAttribute(new Float32Array([16, 1, 1]), 3));
  stand.setAttribute('root', new InstancedBufferAttribute(new Float32Array([192, -260, 128]), 3));
  stand.instanceCount = 1;
  for (const q of [0, 2]) {
    const map = canopyMap(axis, samples, [stand], q);
    const { width, data } = map.image;
    const cell = (x: number) => Math.floor((0.5 + x / 2048) * width);
    const at = (x: number, z: number, channel: number) => data[4 * (cell(z) * width + cell(x)) + channel];
    const rim = lake.x + 126 * shore(Math.PI / 2) * 1.09;
    assert.ok(at(rim, lake.z, 1) > at(rim, lake.z, 0));
    assert.ok(at(192, 128, 2) > 0);
    assert.ok(at(192 - sunlight.x * 20, 128 - sunlight.z * 20, 3) > 0);
    assert.equal(at(192 + sunlight.x * 20, 128 + sunlight.z * 20, 3), 0);
    map.dispose();
  }
});
