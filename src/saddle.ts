import * as T from 'three';

import type { Beast } from './drake/anatomy';
import { Shell, type Ring } from './drake/loft';
import type { Rider } from './rider';
import { trainingKit } from './rider/surface';
import { presets, type RidingPose } from './rider/pose';
import { V } from './scene/kit';
import { clamp, ease, mix, PI } from './sim/course';

const oak = 0x3f2b28,
  hide = 0x281f24,
  russet = 0x66422e,
  brass = 0xc6a66f,
  bronze = 0x865f38;

function leather(skin: Shell, light: boolean, atlas?: T.MeshStandardMaterial) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(skin.pos, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(skin.color, 3));
  geometry.setIndex(skin.index);
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal;
  const a = V(),
    b = V();
  for (const [left, right] of skin.seams) {
    a.fromBufferAttribute(normal, left).add(b.fromBufferAttribute(normal, right)).normalize();
    normal.setXYZ(left, a.x, a.y, a.z);
    normal.setXYZ(right, a.x, a.y, a.z);
  }
  // Reuse the rider's PBR atlas. Brass, worn leather and the inset
  // crest can share the same draw call and texture memory as a single cut.
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.54, metalness: 0.18 });
  if (!light && atlas?.map) {
    for (let i = 0; i < skin.uv.length; i += 2) {
      const u = skin.uv[i],
        v = skin.uv[i + 1];
      if (u < 0) {
        skin.uv[i] = -u;
        continue;
      }
      const metal = skin.color[(i / 2) * 3 + 1] > 0.071;
      const tile = 1 - Math.abs((v % 2) - 1);
      skin.uv[i] = 0.007 + 0.48 * u;
      skin.uv[i + 1] = metal ? 0.578 + 0.059 * tile : 0.008 + 0.478 * tile;
    }
    geometry.setAttribute('uv', new T.Float32BufferAttribute(skin.uv, 2));
    material.map = atlas.map;
    material.normalMap = atlas.normalMap;
    material.normalScale.copy(atlas.normalScale);
    material.roughnessMap = atlas.roughnessMap;
    material.metalnessMap = atlas.metalnessMap;
    material.roughness = 0.98;
    material.metalness = 0.88;
    trainingKit(material);
  }
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = !light;
  return mesh;
}

const grip = (side: number) => V(-side * 0.19, 0.29, 0.43);
const boot = (side: number) => V(-side * 0.45, -0.411, -0.034);

// Build the tree as a bridge over the dragon's dorsal spines. The human
// dimensions stay fixed, while the girth and flaps follow the animal.
function tack(radius: number, depth: number, light: boolean, atlas?: T.MeshStandardMaterial) {
  const pad = new Shell();
  pad.sweep(
    [
      [0, -0.21, -0.53, 0.18, 0.223],
      [0, -0.182, -0.38, 0.253, 0.296],
      [0, -0.255, -0.146, 0.224, 0.264],
      [0, -0.274, 0, 0.216, 0.271],
      [0, -0.232, 0.184, 0.185, 0.275],
      [0, -0.173, 0.36, 0.198, 0.27],
      [0, -0.211, 0.5, 0.183, 0.208]
    ],
    light ? 7 : 16,
    oak,
    0,
    { shape: 0.52, sub: light ? 1 : 3 }
  );
  for (const side of [-1, 1]) {
    const flap: Ring[] = [
      [0.11 * side, -0.099, -0.034, 0.431, 0.061],
      [0.225 * side, -0.145, -0.036, 0.39, 0.062],
      [0.34 * side, -0.253, -0.067, 0.385, 0.05],
      [0.418 * side, -0.452, -0.144, 0.31, 0.056],
      [0.554 * side, -0.573, -0.187, 0.283, 0.07],
      [0.74 * side, -0.73, -0.246, 0.168, 0.042]
    ];
    pad.sweep(flap, light ? 5 : 12, hide, 0, { shape: 0.54, sub: light ? 1 : 3 });
    if (light) {
      pad.sweep(
        [
          [side * 0.091, 0.012, 0.318, 0.047],
          [side * 0.14, 0.29, 0.43, 0.026],
          [side * 0.28, 0.29, 0.43, 0.026]
        ],
        5,
        bronze,
        0
      );
      pad.ellipsoid([side * 0.17, -0.422, 0], [0.143, 0.323, 0.405], 0, hide, 6);
      continue;
    }
    pad.sweep(
      [
        [side * 0.121, -0.244, -0.096, 0.381, 0.108],
        [side * 0.174, -0.406, -0.057, 0.419, 0.133],
        [side * 0.23, -0.711, -0.084, 0.448, 0.14]
      ],
      12,
      oak,
      0,
      { shape: 0.585, sub: 3, axis: V(1, 0, 0) }
    );
    // Bound seams and brass studs along the skirt.
    for (const sign of [-1, 1]) {
      const edge = flap.map(([x, y, z, width]): Ring => [
        x + side * 0.018,
        y + 0.018,
        z + sign * (width - 0.002),
        0.011
      ]);
      pad.sweep(edge, 6, russet, 0, { sub: 3 });
    }
    pad.sweep(
      [
        [side * 0.131, -0.131, 0.468, 0.038, 0.053],
        [side * 0.169, -0.284, 0.515, 0.039, 0.078],
        [side * 0.232, -0.393, 0.527, 0.039, 0.081],
        [side * 0.313, -0.482, 0.478, 0.04, 0.08]
      ],
      8,
      oak,
      0,
      { shape: 0.52, sub: 3, axis: V(1, 0, 0) }
    );
    pad.ellipsoid([side * 0.18, -0.273, 0.555], [0.025, 0.025, 0.01], 0, bronze, 9);
    for (const end of [-1, 1]) {
      const strap: Ring[] = [];
      for (let i = 0; i <= 23; i++) {
        const angle = (i / 23) * PI;
        const z = end * (0.41 - 0.14 * Math.sin(angle)) + 0.094;
        const r = radius + 0.064;
        strap.push([
          Math.sin(angle) * side * (r + 0.021 * end),
          Math.cos(angle) * (r + 0.013 * end) - r - depth + 0.063 + 0.09 * z,
          z,
          0.018,
          0.09
        ]);
      }
      pad.sweep(strap, 8, end === 1 ? oak : hide, 0, { shape: 0.48, axis: V(0, 0, 1) });
      for (const hem of [-1, 1]) {
        pad.sweep(
          strap.map(([x, y, z], i) => [
            x + 0.018 * side * Math.sin((i * PI) / 23),
            y + 0.018 * Math.cos((i * PI) / 23),
            z + hem * 0.074,
            0.005
          ]),
          4,
          russet,
          0
        );
      }
    }
    // Turned stirrup irons and side leathers.
    const x = side * 0.47;
    pad.sweep(
      [
        [side * 0.22, -0.041, -0.123, 0.018, 0.035],
        [side * 0.402, -0.224, -0.113, 0.017, 0.038],
        [side * 0.5, -0.285, -0.048, 0.017, 0.038],
        [x + side * 0.014, -0.322, 0.087, 0.014, 0.041]
      ],
      8,
      russet,
      0,
      { shape: 0.46, sub: 3 }
    );
    pad.sweep(
      [
        [x, -0.309, 0.099, 0.013],
        [x - 0.085 * side, -0.367, 0.092, 0.012],
        [x - 0.083 * side, -0.497, 0.09, 0.011],
        [x, -0.508, 0.096, 0.018, 0.039],
        [x + 0.082 * side, -0.491, 0.09, 0.011],
        [x + 0.085 * side, -0.367, 0.092, 0.012],
        [x, -0.309, 0.099, 0.013]
      ],
      8,
      brass,
      0,
      { sub: 3 }
    );
    // Wrap each handle separately so the rider can brace through a bank.
    pad.sweep(
      [
        [side * 0.084, 0.059, 0.341, 0.053],
        [side * 0.102, 0.185, 0.39, 0.032],
        [side * 0.117, 0.277, 0.425, 0.029],
        [side * 0.19, 0.29, 0.43, 0.024],
        [side * 0.28, 0.287, 0.433, 0.027]
      ],
      10,
      (t: number) => (t > 0.52 ? hide : bronze),
      0,
      { sub: 4 }
    );
    pad.ellipsoid([side * 0.28, 0.287, 0.433], [0.014, 0.035, 0.035], 0, brass);
    pad.ellipsoid([x + side * 0.039, -0.314, 0.075], [0.017, 0.014, 0.017], 0, brass, 8);
    for (let j = 0; j <= 4; j++) {
      pad.ellipsoid([side * (0.483 + j * 0.056), -0.438 - j * 0.044, -0.366], [0.013, 0.014, 0.014], 0, brass, 7);
    }
  }
  if (!light) {
    const back: Ring[] = [];
    for (let j = -9; j <= 9; j++) {
      const u = j / 9;
      back.push([u * 0.282, 0.158 - 0.231 * u * u, -0.311 + 0.174 * u * u, 0.065, 0.056]);
    }
    pad.sweep(back, 14, russet, 0);
    pad.sweep(
      back.map(([x, y, z]) => [x, y + 0.045, z - 0.043, 0.009]),
      6,
      brass,
      0
    );
    const rim: Ring[] = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const a = 2 * PI * u;
      rim.push([0.188 * Math.cos(a), -0.151 + 0.223 * Math.sin(a), -0.595, 0.016]);
    }
    pad.ellipsoid([0, -0.151, -0.545], [0.193, 0.224, 0.053], 0, hide, 22, [0, 0, 0], 0.84);
    pad.sweep(rim, 7, bronze, 0);
    // Round brass nail heads set into a stitched leather surround.
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      const r = i % 3 === 0 ? 0.019 : 0.012;
      pad.ellipsoid([0.187 * Math.cos(a), -0.151 + 0.223 * Math.sin(a), -0.607], [r, r, r * 0.68], 0, brass, 7);
    }
    // The same wing insignia is embossed on the back of the cantle.
    for (let i = 0; i <= 8; i++) {
      const r = i / 8;
      for (let j = 0; j <= 32; j++) {
        const a = (2 * PI * j) / 32;
        const x = r * Math.cos(a),
          y = r * Math.sin(a);
        const u = clamp(0.75 + 0.292 * x, 0.507, 0.994);
        const v = clamp(0.675 - 0.299 * y, 0.505, 0.873);
        const ix = pad.add(V(x * 0.188, y * 0.223 - 0.151, -0.602 + r * r * 0.009), 0xffffff, 0, -u, v);
        if (i && j) pad.quad(ix - 34, ix - 33, ix, ix - 1);
      }
    }
  }
  return leather(pad, light, atlas);
}

// The rider climbs the near haunch. The hanging leathers slide back into
// the tree as the rider pivots on the left stirrup and clears the cantle.
function steps(scale: number, seatY: number, atlas?: T.MeshStandardMaterial) {
  const rungs = [
    V(2.82, -4.9, -1.13),
    V(2.82, -4.43, -1.13),
    V(2.82, -3.99, -1.13),
    V(2.82, -3.55, -1.13),
    V(2.81, -3.11, -1.13),
    V(2.79, -2.67, -1.13),
    V(2.72, -2.23, -1.13),
    V(2.57, -1.79, -1.13),
    V(2.34, -1.42, -1.1),
    V(1.95, -1.21, -1.02),
    V(1.5, -1.06, -0.85),
    V(1.1, -0.91, -0.65),
    V(0.72, -0.687, -0.48),
    V(0.43, -0.46, -0.394),
    V(0.238, -0.088, -0.27)
  ];
  for (const p of rungs) {
    p.x *= scale / 1.12;
    p.y *= ((seatY - 0.64) * scale) / 5;
    p.z *= scale / 1.12;
  }
  const path = new T.CatmullRomCurve3(rungs, false, 'catmullrom');
  const ropes = new Shell();
  const counts = [0];
  for (let i = rungs.length - 1; i >= 1; i--) {
    const { x, y, z } = rungs[i];
    if (i < rungs.length - 1) {
      const p = rungs[i + 1];
      for (const side of [-1, 1]) {
        ropes.sweep(
          [
            [x, y, z + 0.235 * side, 0.018, 0.031],
            [p.x, p.y, p.z + 0.235 * side, 0.018, 0.031]
          ],
          7,
          oak,
          0,
          { shape: 0.48, axis: V(0, 0, 1) }
        );
        ropes.ellipsoid([x, y, z + 0.235 * side], [0.032, 0.032, 0.038], 0, brass, 7);
      }
    }
    ropes.sweep(
      [
        [x, y, z - 0.24, 0.025],
        [x, y, z + 0.24, 0.025]
      ],
      9,
      bronze,
      0
    );
    counts.push(ropes.index.length);
  }
  const line = leather(ropes, false, atlas);
  const at = (rung: number) => path.getPoint(clamp(rung / (rungs.length - 1)));
  const arc = new T.CatmullRomCurve3([
    at(11).add(V(0.073, 0.152, -0.106)),
    V(0.74, -0.279, -0.66),
    V(0.51, 0.149, -0.612),
    V(0.094, 0.384, -0.393),
    V(-0.366, 0.266, -0.275),
    V(-0.498, -0.118, -0.08),
    boot(1)
  ]);
  const lift = (m: number, a: number, b: number) => ease((m - a) / (b - a));
  function climb(m: number, core: T.Bone, body: T.Group, pose: RidingPose) {
    const q = clamp((m - 0.07) / 0.665) * 12;
    const turn = lift(m, 0.63, 0.825);
    const swing = clamp((m - 0.74) / 0.225);
    const rise = lift(m, 0.67, 0.815);
    const liftHip = lift(m, 0.75, 0.867);
    // The dragon kneels before the first step. Solve the standing feet
    // from fixed field positions, cancelling the spine's pitch and dip.
    const inverseCore = core.quaternion.clone().invert();
    const field = (y: number, side = 0) =>
      V(rungs[0].x + 0.457, y, -1.15 * scale + rungs[0].z - side * 0.116)
        .addScaledVector(core.position, -scale)
        .applyQuaternion(inverseCore)
        .sub(V(0, seatY - 3.38, -1.15).multiplyScalar(scale));
    const flat = lift(q, 5.5, 9.1);
    const hip = at(q);
    hip.x += 0.457 - 0.48 * flat;
    hip.y += 0.483 + 0.15 * flat - 0.023 * Math.cos(q * 2 * PI);
    hip.z += 0.046 * Math.cos(q * PI);
    hip.lerp(field(0.931), 1 - lift(q, 0, 1.43));
    hip.lerp(V(0.441, 0.322, 0), rise);
    hip.lerp(V(0.031, 0.45, -0.028), liftHip);
    hip.lerp(V(0, 0.137, 0), lift(m, 0.875, 0.996));
    body.rotation.set(0, PI * (0.5 + 0.5 * turn), 0);
    body.quaternion.premultiply(new T.Quaternion().slerp(inverseCore, 1 - lift(q, 0, 1.43)));
    body.position.copy(hip).sub(V(0, 0.934, 0).applyQuaternion(body.quaternion));
    pose.stand = 1 - lift(q, 0, 1.75);
    pose.climb = lift(m, 0, 0.085) * (1 - turn);
    pose.grip = lift(m, 0, 0.112);
    pose.swing = Math.sin(swing * PI);
    pose.tuck = mix(0.205 + 0.071 * Math.sin(q * PI * 2), 0.641, flat) * lift(m, 0, 0.059);
    pose.tuck += 0.39 * lift(m, 0.64, 0.76) - 0.721 * lift(m, 0.815, 0.99);
    pose.bank = Math.sin(PI * q) * 0.26 * (1 - turn) - 0.362 * pose.swing;
    // Alternate fixed contacts. A reaching foot leaves its rung only
    // when the other has landed. The opposite hand leads each pull.
    for (const [i, side] of [-1, 1].entries()) {
      const step = (n: number) => {
        const base = Math.floor((n - i) / 2) * 2 + i;
        const move = clamp(n - base);
        return { a: base - 1, b: base + 1, k: ease(move), bow: Math.sin(move * PI) };
      };
      const foot = step(q);
      const ankle = (n: number) => {
        const p = at(n);
        p.y += 0.083;
        p.z -= side * 0.116;
        p.x += 0.116;
        return n <= 0 ? field(0.086, side) : p;
      };
      const p = ankle(foot.a).lerp(ankle(foot.b), foot.k);
      p.x += 0.156 * foot.bow * (1 - flat);
      p.y += 0.099 * foot.bow;
      p.lerp(i === 0 ? boot(side) : arc.getPoint(swing), i === 0 ? lift(m, 0.668, 0.764) : lift(m, 0.675, 0.745));
      const hand = step(q + 3.35);
      const h = at(hand.a).lerp(at(hand.b), hand.k);
      h.z -= side * 0.17;
      h.x += 0.073 * hand.bow;
      h.lerp(grip(side), lift(m, i ? 0.724 : 0.648, i ? 0.838 : 0.764));
      pose.boots[i] = p;
      pose.palms[i] = h;
    }
    const drawn = Math.round((counts.length - 1) * (1 - lift(m, 0.675, 0.892)));
    line.geometry.setDrawRange(0, counts[drawn]);
    line.visible = drawn > 0;
  }
  return { line, climb };
}

export function saddle(beast: Beast, rider: Rider, index: number, light = false) {
  const { scale, bulk } = beast.spec;
  const y = 4.33 + 0.85 * (bulk - 1) + 0.649 / scale;
  const seat = new T.Group();
  seat.name = 'Saddle';
  seat.position.set(0, y - 3.38, -1.15);
  seat.scale.setScalar(1 / scale);
  const core = beast.bones[beast.core];
  core.add(seat);
  const kit = rider.group.getObjectByName('Uniform') as T.SkinnedMesh | undefined;
  const atlas = kit?.material as T.MeshStandardMaterial | undefined;
  const leatherwork = tack((1.108 + 0.817 * (bulk - 1)) * scale, 0.649, light, atlas);
  const body = rider.group;
  seat.add(leatherwork, body);

  let rope: ReturnType<typeof steps> | undefined;
  const near = beast.wings.find(wing => wing.u === 1)!;
  const seatedTuck = presets[index].body === 'm' ? 0.347 : 0.31;
  const palms: [T.Vector3, T.Vector3] = [grip(-1), grip(1)];
  const boots: [T.Vector3, T.Vector3] = [boot(-1), boot(1)];
  const pose: RidingPose = {
    bank: 0,
    tuck: 0.31,
    climb: 0,
    grip: 1,
    swing: 0,
    stand: 0,
    palms: [V(), V()],
    boots: [V(), V()]
  };
  const brace = V(0.16, 0.43, 0.87);
  const inverse = new T.Quaternion();
  let elapsed = 0;
  let seated = false;
  const update = (dt: number, bank: number, pitch: number, mount = 1, load = 0, support = 0) => {
    const m = clamp(mount);
    pose.support = support;
    elapsed += dt;
    if (light && seated && m === 1 && elapsed < 1 / 24) return;
    seated = m === 1;
    if (m < 1) {
      if (!rope) {
        rope = steps(scale, y, atlas);
        seat.add(rope.line);
      }
      // The wing folds forward to uncover the climbing side.
      const clear = 1 - ease((m - 0.67) / 0.302);
      beast.bones[near.upper].quaternion.premultiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -1.124 * clear));
      beast.bones[near.carpal].rotation.y -= 0.907 * clear;
      rope.climb(m, core, body, pose);
    } else {
      if (rope) rope.line.visible = false;
      body.position.set(0, 0.137 - 0.934, 0);
      body.rotation.set(0, PI, 0);
      pose.bank = clamp(bank, -1.2, 1.2);
      pose.tuck = seatedTuck + 0.17 * load + 0.18 * Math.max(0, -pitch) + 0.53 * support;
      pose.stand = pose.swing = pose.climb = 0;
      pose.grip = 1;
      for (let i = 0; i < 2; i++) {
        pose.palms[i].copy(palms[i]);
        pose.boots[i].copy(boots[i]);
      }
      pose.palms[0].lerp(brace, support);
    }
    inverse.copy(body.quaternion).invert();
    for (let i = 0; i < 2; i++) {
      pose.palms[i].sub(body.position).applyQuaternion(inverse);
      pose.boots[i].sub(body.position).applyQuaternion(inverse);
    }
    rider.update(elapsed, { riding: pose, wind: 0.9, strafe: bank });
    elapsed = 0;
  };
  return {
    seat,
    update,
    dispose() {
      seat.removeFromParent();
      body.removeFromParent();
      rope?.line.geometry.dispose();
      rope?.line.material.dispose();
      leatherwork.geometry.dispose();
      leatherwork.material.dispose();
    }
  };
}
