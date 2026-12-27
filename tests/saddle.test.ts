import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as T from 'three';

import { sculpt } from '../src/drake/anatomy';
import { bondFor } from '../src/drake/bonds';
import { animate, landingPose, soar } from '../src/drake/pose';
import type { Rider } from '../src/rider';
import { Motion } from '../src/rider/motion';
import { presets } from '../src/rider/pose';
import { saddle } from '../src/saddle';
import { cradle } from '../src/scene/incident';
import { ease } from '../src/sim/course';

const art = {
  hide: new T.MeshStandardMaterial(),
  horn: new T.MeshStandardMaterial(),
  sail: new T.MeshStandardMaterial(),
  fire: new T.MeshBasicMaterial()
};

// Load the actual joints without needing a GPU or unpacking the clothing.
function fit(index: number, light = false) {
  const glb = readFileSync('public/rider/uniform-' + presets[index].body + (light ? '-low' : '') + '.glb');
  const rig = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  const group = new T.Group();
  const bones: T.Bone[] = rig.skins[0].joints.map((i: number) => {
    const bone = new T.Bone();
    bone.name = rig.nodes[i].name;
    bone.position.fromArray(rig.nodes[i].translation);
    return bone;
  });
  rig.skins[0].joints.forEach((i: number) => {
    for (const child of rig.nodes[i].children ?? []) bones[i].add(bones[child]);
  });
  group.add(bones[0]);
  const motion = new Motion(group, new T.Skeleton(bones), [], index);
  const rider = { group, update: motion.update.bind(motion) } as Rider;
  const beast = sculpt(!light, art, bondFor(index)[0]);
  beast.group.scale.setScalar(beast.spec.scale);
  const harness = saddle(beast, rider, index, light);
  const world = (name: string) => group.getObjectByName(name)!.getWorldPosition(new T.Vector3());
  const local = (name: string) => harness.seat.worldToLocal(world(name));
  return { beast, group, harness, local, world };
}

test('all eleven riders hold their grips, seat and irons through a hard bank, dive and pull-out', () => {
  for (let index = 0; index < presets.length; index++) {
    const { beast, harness, local, group } = fit(index);
    const markers = ['Pelvis', 'BootL', 'BootR', 'PalmL', 'PalmR', 'CalfL', 'CalfR'];
    harness.update(0, 0, 0);
    const initial = markers.map(local);
    const head = local('Head');
    for (const bank of [1.06, -1.06]) {
      for (const pitch of [-1.19, 0.79]) {
        beast.group.rotation.set(-pitch, 1.257, bank, 'YXZ');
        animate(beast, soar(2.38, bank, bank));
        harness.update(1 / 60, bank, pitch, 1, 1);
        markers.forEach((name, i) => {
          const drift = local(name).distanceTo(initial[i]);
          assert.ok(drift < 0.012, beast.spec.name + ' ' + name + ' drift ' + drift);
        });
        for (const side of [-1, 1]) {
          const key = side > 0 ? 'R' : 'L';
          const handle = new T.Vector3(-side * 0.19, 0.29, 0.43);
          const iron = new T.Vector3(-side * 0.45, -0.411, -0.034);
          assert.ok(local('Fingers' + key).distanceTo(handle) < 0.043);
          assert.ok(local('Boot' + key).distanceTo(iron) < 0.002);
        }
        assert.ok((head.x - local('Head').x) * bank > 0.06);
        assert.ok(local('Head').z > head.z);
      }
    }
    harness.dispose();
    assert.equal(group.parent, null);
    assert.equal(harness.seat.parent, null);
  }
});

test('the mounting path starts at the ground, swings the right boot over the cantle and settles into the saddle', () => {
  const { beast, harness, local, world } = fit(0);
  let last: T.Vector3 | undefined;
  let planted: T.Vector3[] = [];
  let height = 0;
  for (let frame = 0; frame <= 228; frame++) {
    const m = frame / 228;
    const pose = landingPose(10 + frame / 60);
    pose.impact = 0.88 * ease(m / 0.12) * (1 - ease((m - 0.55) / 0.35));
    animate(beast, pose);
    harness.update(1 / 60, 0, 0, m);
    const pelvis = world('Pelvis');
    if (m < 0.07) {
      const feet = [world('BootL'), world('BootR')];
      if (!frame) planted = feet;
      feet.forEach((p, i) => {
        assert.ok(Math.abs(p.y - 0.086) < 0.002);
        assert.ok(p.distanceTo(planted[i]) < 0.002);
      });
    }
    if (last) assert.ok(last.distanceTo(pelvis) < 0.115, 'jump at ' + frame);
    last = pelvis;
    height = Math.max(height, local('BootR').y);
  }
  assert.ok(height > 0.27);
  assert.ok(Math.abs(local('Pelvis').y - 0.137) < 0.001);
  assert.ok(local('BootR').x < 0 && local('BootL').x > 0);
});

test('the reduced wingman rig inherits every wingbeat even between pose updates', () => {
  const { beast, harness, local, world } = fit(8, true);
  const seated = new T.Vector3(0, 0.137, 0);
  harness.update(0, 0, 0);
  const start = world('Pelvis');
  animate(beast, soar(1, 2.6));
  harness.update(1 / 120, 0.7, 0.1);
  assert.ok(local('Pelvis').distanceTo(seated) < 0.001);
  assert.ok(world('Pelvis').distanceTo(start) > 0.03);
});

test('the rescue lifts the passenger past the near shoulder and keeps both riders attached through the bank', () => {
  const { beast, harness, local } = fit(0);
  const seat = harness.seat, passenger = new T.Group();
  const start = new T.Vector3(0, -3.6, 8.7);
  const pelvis = new T.Vector3(0, 0.91, 0);
  const resting = new T.Vector3(0.04, 0.27, 0.89);
  for (let i = 0; i <= 90; i++) {
    const t = i / 60;
    beast.group.rotation.set(0.68 - t * 0.76, 2.51, -0.4 * Math.sin(t * 3), 'YXZ');
    animate(beast, soar(t, 4 * t, -0.32));
    harness.update(1 / 60, -0.32, 0.18, 1, 0.64, ease((t - 0.52) / 0.51));
    const from = seat.localToWorld(start.clone());
    passenger.position.copy(from);
    passenger.rotation.set(-0.17, -0.41, 2.62, 'YXZ');
    cradle(passenger, seat, t);
    const hip = seat.worldToLocal(passenger.localToWorld(pelvis.clone()));
    if (!i) assert.ok(passenger.position.distanceTo(from) < 1e-5);
    if (t > 0.32 && t < 0.7) assert.ok(hip.x > 1.25 && hip.y > 0.5);
    if (t >= 1.06) {
      assert.ok(hip.distanceTo(resting) < 1e-5);
      assert.ok(local('FingersL').distanceTo(new T.Vector3(0.16, 0.43, 0.87)) < 0.055);
      assert.ok(local('FingersR').distanceTo(new T.Vector3(-0.19, 0.29, 0.43)) < 0.043);
    }
    assert.ok(local('BootL').distanceTo(new T.Vector3(0.45, -0.411, -0.034)) < 0.002);
  }
  harness.dispose();
});
