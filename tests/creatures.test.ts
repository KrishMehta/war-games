import assert from 'node:assert/strict';
import test from 'node:test';

import * as T from 'three';

import { Creatures } from '../src/scene/creatures';

const p = { x: 17, y: 80, z: -26, yaw: 0, pitch: 0, roll: 0 };
const kinds = ['gryphon', 'wyvern'] as const;
const skins = (actor: T.Object3D) => actor.children.filter((o): o is T.SkinnedMesh => o instanceof T.SkinnedMesh);

test('the flock reuses meshes across frames but each slot poses and loses its fire independently', () => {
  const scene = new T.Scene(),
    flock = new Creatures(scene);
  flock.prepare();
  assert.equal(flock.root.children.length, 0);
  for (const kind of kinds) {
    for (let slot = 0; slot < 8; slot++) flock.fly(kind, slot, p, 0.4, 0.61, 0, slot === 0 ? 1 : 0);
  }
  const actors = [...flock.root.children];
  assert.equal(actors.length, 16);
  const first = skins(actors[8]),
    last = skins(actors[15]);
  assert.equal(first[0].geometry, last[0].geometry);
  assert.equal(first[0].skeleton, first[2].skeleton);
  assert.notEqual(first[0].skeleton, last[0].skeleton);
  const brightness = (mesh: T.SkinnedMesh) => (mesh.material as T.MeshBasicMaterial).color.b;
  const idle = brightness(last[2]);
  const a = first[1].material as T.MeshStandardMaterial;
  const b = last[1].material as T.MeshStandardMaterial;
  assert.equal(a.map, b.map);
  assert.equal(a.normalMap, b.normalMap);
  assert.equal(a.emissive.b, brightness(first[2]));
  assert.ok(brightness(first[2]) > idle);
  flock.begin();
  assert.ok(actors.every(o => !o.visible));
  assert.equal(flock.mouth('wyvern', 0, new T.Vector3()), undefined);
  flock.fly('wyvern', 0, p, 0.8, 0.6, 0.5, 1);
  assert.equal(actors[8].visible, true);
  assert.equal(actors[0].visible, false);
  assert.equal(brightness(first[2]), 0);
  assert.equal(a.emissive.b, 0);
  assert.equal(b.emissive.b, idle);
  assert.equal(brightness(last[2]), idle);
  flock.fly('wyvern', 0, p, 0.4, 0.61, 0, 1);
  assert.ok(brightness(first[2]) > idle);
  assert.equal(a.emissive.b, brightness(first[2]));
  assert.equal(flock.root.children[8], actors[8]);
  assert.equal(flock.root.children.length, 16);
  let releases = 0, webs = 0;
  a.addEventListener('dispose', () => webs++);
  b.addEventListener('dispose', () => webs++);
  first[0].geometry.addEventListener('dispose', () => releases++);
  flock.dispose();
  assert.equal(releases, 1);
  assert.equal(webs, 2);
  assert.equal(flock.root.parent, null);
});

test('wyverns share the web but reverse its camber independently without pulling the spars apart', () => {
  const flock = new Creatures(new T.Scene());
  flock.fly('wyvern', 0, p, 0, 1, 0, 0);
  flock.fly('wyvern', 1, p, 0, 1, 0, 0);
  const wing = skins(flock.root.children[0])[1];
  const other = skins(flock.root.children[1])[1];
  assert.equal(wing.geometry, other.geometry);
  const held = [...other.morphTargetInfluences!];
  const { geometry } = wing;
  const { uv } = geometry.attributes;
  const [a, b] = geometry.morphAttributes.position;
  const bow = (i: number) => {
    const [x, y] = wing.morphTargetInfluences!;
    return a.getY(i) * x + b.getY(i) * y;
  };
  let maximum = 0, index = 0;
  for (let i = 0; i < uv.count; i++) {
    if (uv.getX(i) === 0 || uv.getX(i) === 1 || uv.getY(i) === 0) {
      assert.ok(Math.abs(a.getY(i)) + Math.abs(b.getY(i)) < 1e-6);
    }
    if (Math.abs(bow(i)) > Math.abs(maximum)) {
      maximum = bow(i);
      index = i;
    }
  }
  assert.ok(Math.abs(maximum) > 0.08);
  let reversed = false;
  for (let i = 1; i <= 20; i++) {
    flock.fly('wyvern', 0, p, i * 0.1, 1, 0, 0);
    if (bow(index) * Math.sign(maximum) < -0.08) reversed = true;
  }
  assert.ok(reversed);
  assert.deepEqual(other.morphTargetInfluences, held);
  flock.dispose();
});

test('gliding wings have the intended spans and stay bound through the stroke', () => {
  const scene = new T.Scene(),
    flock = new Creatures(scene);
  for (const kind of kinds) {
    const bird = kind === 'gryphon';
    flock.fly(kind, 0, p, 0, 0, 0, 0);
    scene.updateMatrixWorld(true);
    const actor = flock.root.getObjectByName(kind + ' 0')!;
    const pieces = skins(actor);
    assert.ok(pieces.length < 4);
    for (const mesh of pieces) {
      const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        let sum = 0;
        for (let j = 0; j < 4; j++) {
          const w = skinWeight.getComponent(i, j);
          assert.ok(w >= 0 && w <= 1);
          assert.ok(skinIndex.getComponent(i, j) < mesh.skeleton.bones.length);
          sum += w;
        }
        assert.ok(Math.abs(sum - 1) < 0.00001);
      }
    }
    const wing = pieces[1];
    wing.computeBoundingBox();
    const span = wing.boundingBox!.max.x - wing.boundingBox!.min.x;
    assert.ok(bird ? span > 11 && span < 14 : span > 17 && span < 21);
    const tip = new T.Vector3();
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i <= 20; i++) {
      flock.fly(kind, 0, { ...p, roll: 0.5 * Math.sin(i * 0.5), pitch: 0.21 }, i * 0.11, 1, 0, 0.47);
      scene.updateMatrixWorld(true);
      wing.computeBoundingBox();
      const box = wing.boundingBox!;
      assert.ok(box.min.x < 0 && box.max.x > 0 && box.getSize(tip).length() < 24);
      lo = Math.min(lo, box.min.y);
      hi = Math.max(hi, box.max.y);
    }
    assert.ok(hi - lo > (bird ? 5 : 8));
  }
  flock.dispose();
});

test('jaw anchors follow the simulation heading before the first render', () => {
  const flock = new Creatures(new T.Scene());
  const centre = new T.Vector3(p.x, p.y, p.z);
  const out = new T.Vector3();
  for (const kind of kinds) {
    for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      flock.fly(kind, 0, { ...p, yaw }, 0.1, 0.28, 0, 1);
      assert.equal(flock.mouth(kind, 0, out), out);
      const ahead = new T.Vector3(Math.sin(yaw), 0, -Math.cos(yaw));
      const distance = out.sub(centre).dot(ahead);
      assert.ok(kind === 'gryphon' ? distance > 2.3 && distance < 2.8 : distance > 4.2 && distance < 4.9);
    }
  }
  flock.dispose();
});
