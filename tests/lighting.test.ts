import assert from 'node:assert/strict';
import test from 'node:test';

import { DirectionalLight, FogExp2, HemisphereLight, Scene, Texture, Vector3 } from 'three';

import { stageLight } from '../src/scene/lighting';
import { wardLight, Wards } from '../src/scene/wards';
import { wards } from '../src/sim/posts';
import { moonlight, sunlight } from '../src/world/light';

function fixture() {
  const scene = new Scene();
  scene.fog = new FogExp2();
  scene.environmentIntensity = .57;
  const key = new DirectionalLight(), rim = new DirectionalLight(), bounce = new HemisphereLight();
  const light = stageLight(scene, key, rim, bounce);
  const state = () => ({
    environment: [scene.environmentIntensity, scene.environmentRotation.y],
    fog: scene.fog?.color.getHex(), sky: bounce.color.getHex(), ground: bounce.groundColor.getHex(),
    key: [key.intensity, key.color.getHex()], rim: [rim.intensity, rim.color.getHex(), ...rim.position.toArray()],
    bounce: bounce.intensity
  });
  return { ...light, key, state };
}

test('returning from the border restores exact menu, portrait and daylight lighting', () => {
  const scene = fixture();
  for (const pose of [-2, -1, 0, 8]) {
    const original = fixture();
    original.illuminate(pose, 0);
    scene.illuminate(-1, 1);
    assert.notDeepEqual(scene.state(), original.state());
    scene.illuminate(pose, 0);
    assert.deepEqual(scene.state(), original.state());
  }
});

test('shadow pixels stay registered as the camera moves, by daylight and by moonlight', () => {
  const scene = fixture();
  const p = new Vector3(-141.26, 84.152, 98.34);
  for (const level of [0, 1]) {
    scene.illuminate(-1, level);
    const sun = scene.key;
    const sh = sun.shadow;
    sh.mapSize.set(2048, 2048);
    const at = (focus: Vector3) => {
      scene.track(focus);
      sun.updateMatrixWorld();
      sh.updateMatrices(sun);
      const delta = sun.position.clone().sub(sun.target.position);
      assert.ok(Math.abs(delta.length() - 56) < .00001);
      assert.ok(delta.normalize().distanceTo(level ? moonlight : sunlight) < .00001);
      return p.clone().applyMatrix4(sh.matrix).multiplyScalar(sh.mapSize.x);
    };
    const movement = at(p).sub(at(p.clone().addScalar(.15)));
    assert.ok(Math.abs(Math.round(movement.x) - movement.x) < .00001);
    assert.ok(Math.abs(Math.round(movement.y) - movement.y) < .00001);
  }
});

test('the glow peaks at the physical boundary and does not linger in daylight', () => {
  const scene = fixture();
  scene.illuminate(-1, 1);
  const moon = scene.state();
  assert.equal(wardLight(wards, false), 1);
  assert.equal(wardLight(wards + 126, false), 0);
  assert.equal(wardLight(wards - 139, false), 0);
  assert.ok(wardLight(wards, true) < .5);
  scene.illuminate(-1, 1, wardLight(wards, false));
  assert.ok(scene.state().rim[0] > moon.rim[0]);
  scene.illuminate(-1, 1);
  assert.deepEqual(scene.state(), moon);
});

test('the reduced crossing holds the curtain and hides the near particles', () => {
  const barrier = new Wards(new Texture());
  const f = new Vector3(11, 100, wards + 52);
  const children = barrier.root.children;
  barrier.update(7, f, f, true, false, 2);
  assert.ok(children.every(child => child.visible));
  barrier.update(8, f, f, true, true, 0);
  assert.equal(children.filter(c => c.visible).length, 1);
  const main = children.find(c => c.visible) as import('three').Mesh;
  assert.equal(main.type, 'Mesh');
  const material = main.material as import('three').ShaderMaterial;
  assert.equal(material.uniforms.time.value, 0);
  assert.equal(material.uniforms.crossing.value.z, 52);
  barrier.update(9, f, f, false, false, 2);
  assert.ok(!barrier.root.visible);
});
