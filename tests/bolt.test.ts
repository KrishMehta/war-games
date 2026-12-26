import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { Lightning } from '../src/scene/bolt';

const impact = { x: 78, y: 56, z: -185 };
const source = { x: 145, y: 121, z: -86 };

function setup() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera();
  camera.position.set(167, 139, -69);
  const bolt = new Lightning(scene);
  const light = scene.children.find(c => c instanceof T.PointLight) as T.PointLight;
  const stroke = bolt.root.children[0] as T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  return { bolt, camera, light, stroke };
}

test('the lightning emits one decaying pulse and goes dark on interruption and at the end', () => {
  const { bolt, camera, light } = setup();
  assert.ok(!bolt.root.visible && !light.intensity);
  let last = Infinity;
  for (let frame = 0; frame < 150; frame++) {
    bolt.update(frame / 60, impact, camera, false, true, source);
    assert.ok(bolt.root.visible && light.intensity <= last);
    if (!frame) assert.ok(light.intensity > 0 && light.position.distanceTo(source) < 15);
    last = light.intensity;
  }
  bolt.update(2.5, impact, camera, false, true, source);
  assert.ok(!bolt.root.visible && !light.intensity);
  bolt.update(0, impact, camera, false, true);
  const peak = light.intensity;
  bolt.update(0, impact, camera, true, true);
  assert.ok(light.intensity > 0 && light.intensity < peak / 4);
  bolt.update(-1, impact, camera, true, true);
  assert.ok(!bolt.root.visible && !light.intensity);
});

test('forks and sparks reuse one draw, restart deterministically and release the rider between strikes', () => {
  const { bolt, camera, stroke } = setup();
  bolt.update(0.1, impact, camera, false, true, source);
  const { geometry, material } = stroke;
  const initial = geometry.instanceCount;
  const points = geometry.getAttribute('first').array.slice();
  for (const name of ['first', 'last', 'style']) {
    const data = geometry.getAttribute(name);
    assert.ok(initial > 1 && initial <= data.count && data.array.every(Number.isFinite));
  }
  assert.equal(bolt.root.children.length, 1);
  assert.ok(material.uniforms.source.value.length() > 0);
  bolt.update(0, source, camera, false, false);
  assert.equal(material.uniforms.source.value.length(), 0);
  assert.ok(geometry.instanceCount < initial);
  assert.deepEqual(bolt.root.position.toArray(), [source.x, source.y, source.z]);
  bolt.update(0, impact, camera, false, true, source);
  assert.equal(geometry.instanceCount, initial);
  assert.deepEqual(geometry.getAttribute('first').array, points);
});
