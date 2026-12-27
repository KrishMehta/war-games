import * as T from 'three';

import { type Point3, type Ring, type Weight, vec, point } from '../drake/loft';
import { V } from '../scene/kit';
import { ease, mix } from '../sim/course';
import { type Rig } from './rig';

type Pair = [number, number, number];
type Ray = { point: (t: number, target: T.Vector3) => T.Vector3; skin: (t: number) => Pair };

function spar(points: Point3[], skin: Ray['skin']): Ray {
  const curve = new T.CatmullRomCurve3(points.map(vec));
  return { point: (t, target) => curve.getPoint(t, target), skin };
}

function join([i, j, p]: Pair, [k, l, q]: Pair, u: number): Weight {
  return { ids: [i, j, k, l], amount: [(1 - p) * (1 - u), p * (1 - u), (1 - q) * u, q * u] };
}

// Adjacent panels share their spars and use the same skin weights along
// the edges. Air pressure bows the web furthest between two fingers.
function panel(rig: Rig, a: Ray, b: Ray, scallop: number, depth: number, rib = 0) {
  const { wing } = rig;
  const origin = a.point(0, V());
  const p = V(),
    q = V(),
    m = V();
  const shade = new T.Color(),
    root = new T.Color(0x282236),
    silver = new T.Color(0x82798b);
  const chord = 8;
  // Use the mounted dragons' two travelling pressure phases. Keep both
  // small panels inside the elbow pinned to the leading edge.
  const coordinates: number[] = [];
  const rows = rib ? 12 : 6;
  if (rib) rig.panels.push({ start: wing.pos.length / 3, coordinates });
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    a.point(t, p);
    b.point(t, q);
    const ga = a.skin(t),
      gb = b.skin(t);
    for (let j = 0; j <= chord; j++) {
      const u = j / chord;
      const width = 4 * u * (1 - u);
      const curve = width * scallop * t ** 3;
      if (rib) coordinates.push(u, t, width, rib);
      m.copy(p).lerp(q, u);
      m.lerp(origin, curve);
      m.y += depth * width * Math.sin(t * Math.PI * 0.88);
      const thin = width * ease(t * 1.29);
      shade.copy(root).lerp(silver, 0.058 + 0.137 * t + 0.389 * thin);
      shade.g *= 1.11;
      shade.b *= 1.02;
      shade.multiplyScalar((0.98 + 0.13 * Math.sin(6.28 * 3 * u + t * 1.9)) * (i === rows ? 0.42 : 1));
      const ix = wing.add(m, shade, join(ga, gb, u), rib % 2 ? 1 - u : u, t);
      if (i && j) wing.quad(ix - chord - 2, ix - 1, ix, ix - chord - 1);
    }
  }
}

const black = 0x131620,
  blue = 0x3c4a61,
  slate = 0x667080,
  ivory = 0xb1a594;
export function batWing(rig: Rig, s: number) {
  const { body, art, core } = rig;
  const at = (x: number, y: number, z: number): Point3 => [s * x, y, z];
  const ring = (x: number, y: number, z: number, r: number, d = r): Ring => [...at(x, y, z), r, d];
  const root = at(0.428, 0.222, 0.719),
    hinge = at(2.317, 0.866, -0.384),
    hand = at(4.214, 1.397, 1.917);
  const shoulder = art.add(root, core, 'Wing socket');
  const elbow = art.add(hinge, shoulder, 'Elbow');
  const wrist = art.add(hand, elbow, 'Wrist');
  const fingers: number[] = [];
  rig.wings.push({ side: s, shoulder, elbow, wrist, fingers });
  const tint = new T.Color(),
    steel = new T.Color(slate),
    shadow = new T.Color(black);
  const arm = (t: number): Pair =>
    t < 0.31
      ? [core, shoulder, ease(t * 6.9)]
      : t < 0.73
        ? [shoulder, elbow, ease((t - 0.41) * 5.1)]
        : [elbow, wrist, ease((t - 0.85) * 7)];
  body.sweep(
    [
      [...root, 0.407, 0.339],
      ring(0.865, 0.357, 0.47, 0.355, 0.391),
      ring(1.431, 0.587, 0.089, 0.265, 0.31),
      ring(1.957, 0.774, -0.303, 0.196, 0.184),
      [...hinge, 0.214, 0.221],
      ring(2.713, 0.984, -0.078, 0.173, 0.191),
      ring(3.323, 1.132, 0.619, 0.132, 0.143),
      ring(3.898, 1.288, 1.517, 0.086, 0.099),
      [...hand, 0.156, 0.15]
    ],
    9,
    (_, a) => tint.copy(shadow).lerp(steel, 0.067 + 0.42 * ease((Math.cos(a) + 0.27) * 1.07)),
    arm,
    { sub: 2, shape: 0.87, followSkin: true }
  );
  // A thumb claw and smaller spur catch the sun ahead of the membrane.
  body.sweep(
    [
      [...hand, 0.142],
      ring(4.39, 1.58, 2.117, 0.111),
      ring(4.448, 1.689, 2.344, 0.074),
      ring(4.421, 1.667, 2.591, 0.037),
      ring(4.38, 1.551, 2.747, 0.003)
    ],
    7,
    t => (t < 0.61 ? black : ivory),
    wrist,
    { sub: 2 }
  );
  body.sweep([[...hand, 0.075], ring(4.165, 1.485, 2.167, 0.057), ring(4.11, 1.379, 2.397, 0.005)], 6, black, wrist);
  for (let i = 0; i < 4; i++) {
    const f = i / 3;
    const length = [1.11, 0.73, 0.97, 0.67][i];
    const x = 2.388 + f * 1.557, y = 0.932 + f * 0.422, z = -0.328 + f * 1.977;
    body.sweep(
      [
        ring(x, y, z, 0.119),
        ring(x + 0.228 * length, y + 0.283 * length, z - 0.143 * length, 0.069),
        ring(x + 0.59 * length, y + 0.469 * length, z - 0.417 * length, 0.001)
      ],
      6,
      t => (t < 0.3 ? blue : black),
      arm(0.5 + f * 0.45)
    );
  }
  const rays: Ray[] = [];
  const digits = [
    [5.426, 1.546, 1.713, 7.543, 1.358, 1.138, 9.795, 0.876, -0.338],
    [5.375, 1.493, 1.232, 7.318, 1.084, 0.071, 8.775, 0.342, -2.407],
    [5.189, 1.398, 0.826, 6.558, 0.934, -1.344, 7.235, 0.076, -3.853],
    [4.861, 1.296, 0.611, 5.41, 0.727, -1.669, 5.24, -0.148, -4.775],
    [4.315, 1.182, 0.608, 4.095, 0.491, -1.707, 3.19, -0.303, -4.651]
  ];
  digits.forEach(([a, b, c, d, e, f, x, y, z], i) => {
    const joint = art.add(hand, wrist, 'Spar ' + i);
    fingers.push(joint);
    const toe = at(x, y, z);
    const ray = spar([hand, at(a, b, c), at(d, e, f), toe], t => [wrist, joint, ease(t * 4.1)]);
    const reach = i === 0 ? 1.26 : 1;
    const path: Ring[] = Array.from({ length: 13 }, (_, j) => {
      const t = j / 12;
      return [...point(ray.point(t, V())), reach * (0.096 - 0.077 * t + (j === 4 || j === 8 ? 0.021 : 0))];
    });
    body.sweep(path, i ? 5 : 7, (t, a) => (t > 0.76 || Math.cos(a) < -0.25 ? black : blue), ray.skin);
    body.sweep([[...toe, 0.021], ring(x + (x - d) * 0.061, y - 0.056, z - 0.156, 0.002)], 5, black, joint);
    if (i) panel(rig, rays[i - 1], ray, 0.128 + i * 0.004, 0.187, i + 1);
    rays.push(ray);
  });
  const tail = at(0.152, -0.124, -2.687);
  const armRoot = spar([hinge, at(1.28, 0.533, 0.198), root], t => arm(0.5 * (1 - t)));
  const leading = spar([hinge, at(3.29, 1.109, 0.649), hand], t => arm(0.5 + t * 0.5));
  const trailing = spar([hinge, at(1.283, 0.243, -1.591), tail], t => [elbow, rig.tail[0], ease(t)]);
  // The edge along the bent arm is also the boundary of both inner
  // panels. Evaluate it on precisely the same grid to avoid cracks.
  const inside: Ray = {
    point: (t, out) => (t < 0.5 ? leading.point(1 - t * 2, out) : trailing.point(t * 2 - 1, out)),
    skin: t => (t < 0.5 ? leading.skin(1 - t * 2) : trailing.skin(t * 2 - 1))
  };
  panel(rig, rays[4], inside, 0.22, 0.232, 1);
  panel(rig, armRoot, leading, 0, 0.143);
  panel(rig, armRoot, trailing, 0, 0.212);
  const edge: Ring[] = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [...point(vec(root).lerp(vec(hand), t)), mix(0.169, 0.059, t), mix(0.121, 0.041, t)];
  });
  body.sweep(edge, 6, blue, t => join(arm(0), arm(1), t));
}
