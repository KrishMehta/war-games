import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { Air } from '../src/scene/air';
import { Lightning } from '../src/scene/bolt';
import { Fall } from '../src/scene/keep-fall';
import { masonry } from '../src/scene/keep-masonry';
import { Streams } from '../src/scene/streams';
import { Ground } from '../src/sim/land';
import { spire } from '../src/sim/rescue';

test('the steered tip touches the sight at the lock threshold on either screen and clears after a miss', () => {
  const scene = new T.Scene(), bolt = new Lightning(scene);
  const stroke = bolt.root.children[0] as T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  const u = stroke.material.uniforms;
  const camera = new T.PerspectiveCamera(51, 1, 0.17, 4600);
  camera.position.set(28, -23, -176);
  camera.lookAt(41, -38, -191);
  camera.updateMatrixWorld();
  const target = { x: 41, y: -38, z: -191 };
  for (const aspect of [1440 / 900, 844 / 390]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    for (const arc of [{ x: 0.245, y: 0 }, { x: 0, y: -0.245 }]) {
      const aim = { target, arc, centered: false, frozen: 4.12 };
      bolt.update(-1, target, camera, true, false, undefined, aim);
      assert.ok(bolt.root.visible && u.steering.value && u.reduced.value);
      const tip = bolt.root.localToWorld(new T.Vector3(u.aim.value.x, u.aim.value.y, 0)).project(camera);
      const radius = Math.hypot(tip.x * aspect, tip.y) * 0.5;
      assert.ok(Math.abs(radius - 0.086) < 0.001);
    }
  }
  bolt.update(-1, target, camera, true, false);
  assert.ok(!bolt.root.visible && !u.steering.value);
  bolt.update(0, target, camera, false, false);
  assert.ok(bolt.root.visible && bolt.root.quaternion.equals(new T.Quaternion()));
  assert.equal(bolt.root.position.distanceTo(target), 0);
});

test('the full brood and mount share one breath draw and release the reflected light on interruption', () => {
  const scene = new T.Scene(), flow = new T.Texture(), camera = new T.PerspectiveCamera();
  const air = new Air(scene, flow, []), jets = new Streams(scene, flow);
  const mouth = new T.Vector3(4, 5, 6), direction = new T.Vector3(0, 0, -1);
  const fire = air.group.children.find(node => node instanceof T.PointLight) as T.PointLight;
  const mesh = scene.getObjectByName('Fire breath') as T.Mesh<T.InstancedBufferGeometry>;
  jets.begin(18);
  for (let i = 0; i < 8; i++) jets.put(mouth, spire, 0.4, i > 0);
  assert.equal(mesh.geometry.instanceCount, 8);
  air.lightBreath(mouth, direction, 0.31, false);
  air.draw(18, camera, 2, -1, true);
  const peak = fire.intensity;
  assert.ok(peak > 0 && fire.position.z < mouth.z);
  air.lightBreath(mouth, direction, 0.31, true);
  air.draw(18, camera, 2, -1, true);
  assert.ok(fire.intensity > 0 && fire.intensity < peak);
  jets.begin(19);
  air.draw(19, camera, 2, -1, true);
  assert.ok(!mesh.visible && !mesh.geometry.instanceCount && !fire.intensity);
});

test('impact dust follows the falling masonry even if the viewer skips frames', () => {
  const land = new Ground(new Int16Array(321 ** 2));
  const sample = (dt: number) => {
    const { geometry, parts } = masonry(3, 56, true);
    const fall = new Fall(spire, land, geometry, parts);
    const air = new Air(new T.Scene(), new T.Texture(), []);
    for (let t = 0; t < 3.5; t += dt) fall.advance(t);
    fall.advance(3.5);
    fall.dust(3.5, air, 0.34);
    assert.ok(air.plume.count > 0 && air.plume.count < air.plume.centres.count);
    assert.equal(air.chips.count + air.motes.count, 0);
    const dust = air.plume.centres.array.slice(0, air.plume.count * 3);
    assert.ok(dust.every(Number.isFinite));
    for (let i = 1; i < dust.length; i += 3) assert.ok(dust[i] < spire.y - 12);
    return dust;
  };
  assert.deepEqual(sample(1 / 60), sample(4));
});
