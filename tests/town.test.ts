import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as T from 'three';

import { Air } from '../src/scene/air';
import { bridge, quarry, streets } from '../src/settlement/basin';
import { Evacuation } from '../src/settlement/evacuation';
import { Mason } from '../src/settlement/mason';
import { belfry, foundry, headframe, house, mill } from '../src/settlement/roofs';
import { distance, Ground } from '../src/sim/land';
import { escape, houses, mine, roadLength, sites, town, townSurface } from '../src/sim/town';

function roof(m: Mason) {
  const mesh = m.mesh('District', new T.MeshBasicMaterial({ side: T.DoubleSide }));
  mesh.updateMatrixWorld();
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  return (x: number, z: number) => {
    ray.ray.origin.set(x, 100, z);
    return ray.intersectObject(mesh)[0]?.point.y ?? -Infinity;
  };
}

test('the venin stand on four clear roof decks at the same heights in the renderer and the simulation', () => {
  const bytes = readFileSync(new URL('../public/world/valley.bin', import.meta.url));
  const ground = new Ground(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2));
  ground.frontier = true;
  for (const [i, build] of [belfry, foundry, mill, headframe].entries()) {
    const m = new Mason(), p = sites[i];
    build(m);
    const top = roof(m);
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
      assert.ok(Math.abs(top(p.x + dx, p.z + dz) - p.y) < .01);
      assert.equal(ground.top(p.x + dx, p.z + dz), p.y);
    }
    assert.ok(ground.base(p.x, p.z) < town.y);
    assert.ok(ground.top(p.x + 8, p.z) < ground.top(p.x + 8, p.z, 7));
    for (const other of sites.slice(i + 1)) assert.ok(distance(p, other) > 68);
  }
  assert.equal(townSurface(-140, -172, 5), -Infinity);
  assert.equal(townSurface(166, -350), -Infinity);
});

test('the escape route stays level and clear all the way over the bridge to the mine', () => {
  const m = new Mason();
  bridge(m);
  streets(m);
  quarry(m);
  houses.forEach((h, i) => house(m, h, i, false));
  const top = roof(m);
  assert.deepEqual(escape(1), mine);
  assert.deepEqual(escape(1.25), mine);
  assert.ok(roadLength > 190);
  let prior = escape(0), crossed = false;
  for (let i = 1; i <= 200; i++) {
    const p = escape(i / 200);
    assert.ok(Math.abs(distance(prior, p) - roadLength / 200) < .01);
    assert.equal(townSurface(p.x, p.z), p.y);
    if (i % 5 === 0) assert.ok(Math.abs(top(p.x, p.z) - p.y) < .01);
    if (p.x > 60 && p.x < 87) {
      crossed = true;
      assert.equal(p.z, -211);
    }
    prior = p;
  }
  assert.ok(crossed);
  assert.ok(townSurface(14, mine.z) > mine.y + 9);
  assert.ok(townSurface(73, -217) > town.y);
  for (const h of houses) {
    assert.ok(Math.abs(townSurface(h.x, h.z) - top(h.x, h.z)) < .2);
  }
});

test('each active column carries a torch, follows the road and enters the tunnel before disappearing', () => {
  const air = new Air(new T.Scene(), new T.Texture(), []);
  const evacuation = new Evacuation();
  const advance = (progress: number[]) => {
    air.flame.count = 0;
    evacuation.update(16, progress, air);
    const n = evacuation.people.count;
    assert.ok(n <= evacuation.people.instanceMatrix.count);
    assert.ok(evacuation.people.instanceMatrix.array.slice(0, n * 16).every(Number.isFinite));
    assert.equal(air.flame.count, progress.filter(u => u >= 0 && u < 1).length);
    return n;
  };
  const all = advance([.1, .4, .61]);
  const one = advance([1, .72, -1]);
  assert.equal(all, one * 3);
  assert.ok(one > 0);
  assert.ok(Math.abs(air.flame.centres.getX(0) - escape(.72).x) < 5);
  advance([-1, .999, 1]);
  const part = new T.Matrix4();
  for (let i = 0; i < one; i++) {
    evacuation.people.getMatrixAt(i, part);
    assert.ok(part.elements[12] < mine.x - 3);
  }
  assert.equal(advance([1, -1, 1]), 0);
  assert.equal(advance([0, 0, 0]), all);
});
