import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as T from 'three';

import { Air } from '../src/scene/air';
import { crystalEgg, sling } from '../src/scene/crystal';
import { Keeps } from '../src/scene/keeps';
import type { Stage } from '../src/scene/stage';
import { footing, keepCeiling, keepRadius, keepSurface } from '../src/sim/keep';
import { Ground, towers } from '../src/sim/land';

const spire = { x: 78, z: -185, y: 56, radius: 17, name: 'Signal spire' };

function valley() {
  const soil = readFileSync(new URL('../public/world/valley.bin', import.meta.url));
  return new Ground(new Int16Array(soil.buffer, soil.byteOffset, soil.byteLength / 2));
}

function scene(fourth = true) {
  const scene = new T.Scene(), castle = new T.Group(), flow = new T.Texture();
  const material = new T.ShaderMaterial({ uniforms: { stonework: { value: new T.Texture() } } });
  castle.add(new T.Mesh(new T.BufferGeometry(), material));
  const stage = { scene, world: { castle, flow }, kit: { mat: { strata: new T.MeshStandardMaterial() } } };
  const land = valley();
  const keeps = new Keeps(stage as Stage, land, fourth ? spire : undefined);
  const camera = new T.PerspectiveCamera(), air = new Air(scene, flow, []);
  const walls = (name: string) => keeps.root.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  return { keeps, land, camera, air, walls };
}

test('the three stores share the same crown and the optional signal spire has no crimson flag', () => {
  const { keeps, walls } = scene();
  assert.equal(keeps.root.children.length, 8);
  assert.equal(scene(false).keeps.root.children.length, 6);
  for (const site of [...towers, spire]) {
    const wall = walls(site.name), tile = wall.geometry.getAttribute('tile');
    assert.deepEqual(wall.position.toArray(), [site.x, site.y, site.z]);
    const slots = new Set(Array.from({ length: tile.count }, (_, i) => tile.getZ(i)));
    assert.equal(slots.has(17), site !== spire);
    assert.equal(slots.has(18), site === spire);
  }
});

test('the visible stone spurs stay within the flight envelope on the supplied terrain', () => {
  const { walls, land } = scene();
  for (const site of [...towers, spire]) {
    const floor = land.base(site.x, site.z);
    const level = footing(site, floor);
    assert.equal(keepRadius(site, floor, level + 14), site.radius);
    for (const below of [2, 18, 46, 140]) {
      const radius = keepRadius(site, floor, level - below);
      assert.ok(Math.abs(keepSurface(site, floor, radius) - (level - below)) < 1e-6);
    }
    const points = walls(site.name + ' crag').geometry.getAttribute('position');
    let low = Infinity;
    for (let i = 0; i < points.count; i++) {
      const radius = Math.hypot(points.getX(i), points.getZ(i));
      const h = points.getY(i) + site.y;
      low = Math.min(low, h);
      assert.ok(radius <= keepRadius(site, floor, h) + 0.01);
    }
    assert.ok(low < floor);
  }
});

test('the strike falls in stages, leaves rubble, and rewinds exactly without damaging the stores', () => {
  const { keeps, camera, air, walls } = scene();
  const wall = walls(spire.name), untouched = walls(towers[1].name).geometry.getAttribute('position');
  const geometry = wall.geometry.getAttribute('position') as T.BufferAttribute;
  const before = geometry.array.slice(), other = untouched.array.slice();
  const advance = (t: number, strike = 3) => {
    keeps.update(t + 5, camera, strike, t, air);
    assert.ok(geometry.array.every(Number.isFinite));
  };
  const store = walls(towers[1].name).material.uniforms;
  const tower = wall.material.uniforms;
  assert.notEqual(store.masonryDepth.value, tower.masonryDepth.value);
  advance(0);
  assert.equal(tower.intact.value, 1);
  assert.deepEqual(geometry.array, before);
  assert.equal(keepCeiling(spire.y, 0), spire.y);
  advance(0.66);
  assert.equal(tower.intact.value, 0);
  assert.equal(store.intact.value, 1);
  assert.ok(air.plume.count > 0);
  assert.notDeepEqual(geometry.array, before);
  assert.ok(keepCeiling(spire.y, 0.66) > keepCeiling(spire.y, 1.66));
  advance(1.66);
  const moving = geometry.array.slice();
  advance(2.5);
  let top = -Infinity;
  for (let i = 0; i < geometry.count; i++) {
    if (Math.hypot(geometry.getX(i), geometry.getZ(i)) <= spire.radius) top = Math.max(top, geometry.getY(i));
  }
  assert.ok(Math.abs(spire.y + top - keepCeiling(spire.y, 2.5)) < 0.1);
  advance(25);
  const after = geometry.array.slice();
  advance(30);
  assert.deepEqual(geometry.array, after);
  assert.deepEqual(untouched.array, other);
  advance(1.66);
  assert.deepEqual(geometry.array, moving);
  advance(0, -1);
  assert.equal(tower.intact.value, 1);
  assert.deepEqual(geometry.array, before);
});

test('the recovered crystal has a fitted gold cage and is scaled in metres', () => {
  const egg = crystalEgg();
  const size = new T.Box3().setFromObject(egg).getSize(new T.Vector3());
  assert.ok(size.y > 1.2 && size.y < 1.4);
  assert.ok(size.x > 0.78 && size.x < 1);
  assert.ok(egg.children.length >= 2);
});

test('the sling carries the trophy behind the knee and stays fixed to the saddle in a roll', () => {
  const seat = new T.Group(), cargo = sling();
  seat.add(cargo);
  const [egg, strap, rings] = cargo.children;
  const stone = new T.Box3().setFromObject(egg, true);
  assert.ok(stone.max.x <= -0.28 && stone.max.z < 0 && stone.min.y >= -0.48);
  for (const fixture of [strap, rings]) {
    const span = new T.Box3().setFromObject(fixture, true);
    assert.ok(span.intersectsBox(stone) && span.max.x >= -0.2);
  }
  const offset = egg.getWorldPosition(new T.Vector3());
  seat.position.set(264, 97, -591);
  for (const roll of [-0.86, 0, 1.2]) {
    seat.rotation.set(-0.69, -0.83, roll, 'YXZ');
    const local = seat.worldToLocal(egg.getWorldPosition(new T.Vector3()));
    assert.ok(local.distanceTo(offset) < 1e-5);
  }
});
