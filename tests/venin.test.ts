import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { Air } from '../src/scene/air';
import { Venin } from '../src/scene/venin';
import { sites } from '../src/sim/town';

function encounter() {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(54, 1.7, 0.1, 1000);
  camera.position.set(138, 55, -184);
  camera.lookAt(120, -27, -202);
  camera.updateMatrixWorld();
  const air = new Air(scene, new T.Texture(), []);
  const venin = new Venin(scene);
  const actors = sites.map((_, i) => venin.root.getObjectByName('Venin ' + i)!);
  const light = venin.root.getObjectByName('Sustaining fire') as T.Mesh;
  const ages = sites.map(() => -1);
  const flock = Array.from({ length: 8 }, (_, i) => ({
    owner: i % 4,
    fall: -1,
    x: 75 + 11 * i,
    y: 21 + i,
    z: -130 - 13 * i
  }));
  function update(reduced = false) {
    air.draw(0, camera, 2, -1, true);
    venin.update(0, camera, air, ages, flock, 0, reduced);
    return light.geometry.drawRange.count;
  }
  return { actors, venin, air, ages, flock, light, update };
}

test('each rooftop sustains its own wyverns until the strike, then relights on retry', () => {
  const { actors, venin, air, ages, flock, light, update } = encounter();
  const v = new T.Vector3();
  function linked(w: (typeof flock)[number]) {
    const { index, attributes, drawRange } = light.geometry;
    for (let i = 0; i < drawRange.count; i++) {
      v.fromBufferAttribute(attributes.position, index!.getX(i));
      if (v.distanceTo(w) < 0.001) return true;
    }
    return false;
  }
  update();
  actors.forEach((actor, i) => assert.equal(actor.position.distanceTo(sites[i]), 0));
  assert.ok(flock.every(linked));
  ages[0] = 0;
  update();
  for (const w of flock) assert.equal(linked(w), w.owner !== 0);
  ages.fill(2);
  for (const w of flock) w.fall = 2;
  assert.equal(update(), 0);
  assert.equal(air.motes.count + air.plume.count, 0);
  assert.ok(actors.every(actor => !actor.visible));
  ages.fill(-1);
  for (const w of flock) w.fall = -1;
  update();
  assert.ok(actors.every(actor => actor.visible));
  assert.ok(flock.every(linked));
  const skin = actors[0].getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh;
  let releases = 0;
  skin.geometry.addEventListener('dispose', () => releases++);
  venin.dispose();
  assert.equal(releases, 1);
  assert.equal(venin.root.parent, null);
});

test('falling wyverns have a short ripple and leave room for town and dragon fire even in a mass collapse', () => {
  const { venin, air, ages, flock, update } = encounter();
  function budget() {
    assert.ok(air.motes.centres.count - air.motes.count - 260 >= 480);
    assert.ok(air.plume.centres.count - air.plume.count - 270 >= 160);
    assert.ok(air.flame.centres.count - air.flame.count - 45 >= 80);
  }
  update();
  budget();
  ages.fill(0.18);
  for (const w of flock) w.fall = 0.18;
  const full = update();
  budget();
  const reduced = update(true);
  assert.ok(reduced > 0 && reduced < full);
  budget();
  for (const w of flock) w.fall = 0.8;
  assert.equal(update(), 0);
  assert.ok(air.plume.count > 0);
  venin.root.visible = false;
  update();
  assert.equal(air.motes.count + air.plume.count, 0);
  venin.dispose();
});
