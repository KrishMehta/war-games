import assert from 'node:assert/strict';
import test from 'node:test';

import { Vector3 } from 'three';

import { garrison } from '../src/scene/forts';
import { Lodge } from '../src/scene/keep-masonry';
import { masonryLight } from '../src/scene/masonry-light';
import { forts } from '../src/sim/posts';
import { sunlight } from '../src/world/light';
import { overhangsCourt } from '../src/world/valley';

test('clear the landing courts but leave the forest beneath the cliffs', () => {
  for (const p of forts) {
    const tree = new Vector3(p.x + 7, p.y - 9, p.z + 6);
    assert.ok(overhangsCourt(tree, 12, p));
    assert.ok(!overhangsCourt(tree, 6, p));
    tree.x = p.x - 41;
    assert.ok(overhangsCourt(tree, 16, p));
    tree.x -= 6;
    assert.ok(!overhangsCourt(tree, 16, p));
  }
});

test('only the occupied post has lamps and signal cloth', () => {
  for (const occupied of [true, false]) {
    const g = garrison(occupied);
    const tile = g.getAttribute('tile');
    const faces = new Set(Array.from({ length: tile.count }, (_, i) => tile.getZ(i)));
    assert.equal(faces.has(18), occupied);
    assert.equal(faces.has(2), occupied);
    assert.ok(g.getAttribute('position').array.every(Number.isFinite));
    assert.ok(g.boundingSphere!.radius < 60);
  }
});

test('the closest roof casts the shadow, leaving out moving banners', () => {
  const l = new Lodge();
  for (const [distance, tile] of [[5, 1], [-2, 0]]) {
    const p = sunlight.clone().multiplyScalar(distance);
    l.block(0, p.z, p.y - 2, 4, 4, 4, tile, 1, p.x);
  }
  const { x: u, y: v, z: w } = sunlight.clone().multiplyScalar(11);
  l.face([u-2,v-2,w], [u+2,v-2,w], [u+2,v+2,w], [u-2,v+2,w], 17);
  const { map, projection } = masonryLight(l.finish().geometry, 128);
  const x = Math.floor(-projection.x * projection.z * map.image.width);
  const y = Math.floor(-projection.y * projection.w * map.image.height);
  const lit = map.image.data[x + y * map.image.width];
  assert.ok(Math.abs(lit - (5 + 2 / sunlight.x)) < 0.1);
  assert.ok(map.image.data.some(value => value < -1000));
});
