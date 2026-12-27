import * as T from 'three';

import { type Point3, type Weight, type Shell, vec } from '../drake/loft';
import { V, random } from '../scene/kit';
import { ease } from '../sim/course';
import { type Rig } from './rig';

const ash = 0x3c2b29,
  chestnut = 0x814a2a,
  gold = 0xd39853;
type Quill = {
  from: Point3;
  to: Point3;
  normal: Point3;
  width: number;
  arch: number;
  bend?: number;
  base: number;
  tip: number;
  flight?: boolean;
  broad?: boolean;
};

// Each feather has two cambered vanes around a raised shaft. Adjacent
// primaries overlap at the root, then separate into fingers at the tips.
export function quill(shell: Shell, q: Quill, skin: Weight | ((p: T.Vector3) => Weight)) {
  const a = vec(q.from),
    b = vec(q.to);
  const n = vec(q.normal).normalize();
  const across = V().crossVectors(n, b.clone().sub(a)).normalize();
  const c = new T.Color(q.base),
    tip = new T.Color(q.tip),
    shade = new T.Color();
  const steps = q.flight ? 8 : 4;
  const side = q.to[0] < 0 ? -1 : 1;
  // Individual wear and twist break up the edge of each overlapping
  // row. Mirror the dark vane across the back of the bird.
  const wear = Math.sin(b.z * 17.58 + Math.abs(b.x) * 28.739 + b.y * 21.21);
  const p = V(),
    tipDir = b.clone().sub(a).normalize();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const spread = q.flight
      ? q.broad
        ? [0.18, 0.6, 0.86, 1, 1, 0.99, 0.987, 0.978, 0.39][i]
        : [0.12, 0.587, 0.883, 1, 0.95, 0.864, 0.658, 0.507, 0.14][i]
      : q.broad
        ? [0.18, 0.9, 1, 0.926, 0.4][i]
        : [0.2, 0.96, 1, 0.73, 0.08][i];
    const bow = Math.sin(Math.PI * t);
    const band = q.flight ? [0.51, 0.72, 0.87, 0.71, 0.54, 1.46, 0.68, 0.53, 1.16][i] : 0.691 + 0.43 * t;
    for (let j = 0; j < 3; j++) {
      const u = j - 1;
      const vane = u * side;
      const edge = Math.abs(vane);
      const roll = q.flight ? vane * 0.19 * t * (1 + 0.46 * wear) : 0.061 * wear * vane;
      p.copy(a)
        .lerp(b, t)
        .addScaledVector(across, q.width * spread * u + (q.bend ?? 0) * bow)
        .addScaledVector(n, q.arch * bow + (roll - edge * 0.251 + 0.273) * q.width * spread)
        .addScaledVector(tipDir, t * t * q.width * (0.224 * wear - edge * (q.broad ? 0.312 : 0.068)));
      shade
        .copy(c)
        .lerp(tip, ease(t * 1.26 - 0.19))
        .multiplyScalar((u === 0 ? 1.163 : vane < 0 ? 0.838 : 0.647) * band * (1 + 0.117 * wear));
      const index = shell.add(p, shade, typeof skin === 'function' ? skin(p) : skin, j / 2, t);
      if (i && j) shell.quad(index - 4, index - 1, index, index - 3);
    }
  }
}

export function eagleWing(rig: Rig, s: number) {
  const { body, wing, art, core } = rig;
  const at = (x: number, y: number, z: number): Point3 => [s * x, y, z];
  const shoulder = art.add(at(0.37, 0.17, 0.76), core, 'Scapula');
  const elbow = art.add(at(1.64, 0.49, 0.24), shoulder, 'Elbow');
  const wrist = art.add(at(3.08, 0.63, 1.03), elbow, 'Wrist');
  const hand = art.add(at(4.02, 0.59, 0.94), wrist, 'Alula');
  rig.wings.push({ side: s, shoulder, elbow, wrist, fingers: [hand] });
  const skin = (p: T.Vector3): Weight => {
    const d = Math.abs(p.x);
    if (d < 0.72) return [core, shoulder, ease((d - 0.26) / 0.46)];
    if (d < 2.1) return [shoulder, elbow, ease((d - 1.21) / 0.89)];
    if (d < 3.6) return [elbow, wrist, ease((d - 2.58) / 1.02)];
    return [wrist, hand, ease((d - 3.67) / 1.16)];
  };
  const spine = [
    [0.26, 0.15, 0.64, 0.44, 0.31],
    [0.62, 0.24, 0.61, 0.58, 0.36],
    [1.03, 0.35, 0.53, 0.54, 0.29],
    [1.61, 0.48, 0.39, 0.45, 0.226],
    [2.09, 0.57, 0.61, 0.41, 0.18],
    [2.71, 0.62, 0.84, 0.32, 0.15],
    [3.13, 0.65, 0.95, 0.26, 0.13],
    [3.56, 0.64, 0.97, 0.21, 0.092],
    [4.21, 0.59, 0.87, 0.088, 0.048],
    [4.61, 0.52, 0.73, 0.018, 0.01]
  ];
  const light = new T.Color(chestnut),
    dark = new T.Color(ash),
    bone = new T.Color(gold);
  const tint = new T.Color();
  body.sweep(
    spine.map(([x, y, z, r, d]) => [...at(x, y, z), r, d]),
    9,
    (t, a) =>
      tint
        .copy(light)
        .lerp(dark, ease(t))
        .lerp(bone, 0.28 * Math.max(0, -Math.cos(a))),
    (_, v) => skin(v),
    { sub: 2 }
  );
  const rand = random(8093);
  const feather = (
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    width: number,
    arch: number,
    base: number,
    tip: number,
    flight = false,
    bend = 0,
    broad = true
  ) => {
    quill(
      wing,
      {
        from: at(x, y, z),
        to: at(dx, dy, dz),
        normal: [0, 1, 0],
        width,
        arch,
        base,
        tip,
        flight,
        broad,
        bend: bend * s
      },
      skin
    );
  };
  // The leading finger is visibly shorter than the next two. Their tips
  // lift behind the wrist, even when the shoulder is driving down.
  const fingers = [
    [5.96, 0.83, 0.42],
    [6.49, 0.87, 0.06],
    [6.56, 0.79, -0.43],
    [6.36, 0.68, -0.94],
    [6.05, 0.57, -1.39],
    [5.71, 0.47, -1.74],
    [5.32, 0.4, -1.97],
    [4.93, 0.34, -2.06],
    [4.56, 0.29, -2.12],
    [4.18, 0.23, -2.14],
    [3.82, 0.21, -2.1]
  ];
  fingers.forEach(([x, y, z], i) => {
    const f = i / (fingers.length - 1);
    feather(
      3.78 - f * 1.03,
      0.61 - 0.065 * f,
      1.09 - f * 0.85,
      x,
      y,
      z,
      0.248 + f * 0.081,
      -0.086 + 0.21 * f,
      i < 3 ? 0x946349 : 0xa4754d,
      i < 5 ? 0x34272b : i < 8 ? 0x503537 : 0x614435,
      true,
      -0.253 + 0.23 * f,
      i > 5
    );
  });
  // Broad secondaries and two offset rows of coverts fill the inner wing.
  for (let i = 0; i < 13; i++) {
    const f = i / 12;
    feather(
      0.36 + f * 2.47,
      0.19 + 0.42 * f,
      0.77 - 0.15 * Math.sin(Math.PI * f),
      0.34 + 3.21 * f,
      -0.16 + 0.34 * f,
      -0.98 - f * 1.068 - rand() * 0.066,
      0.203 + rand() * 0.027,
      0.143 + f * 0.071,
      0xa97646,
      i % 4 === 3 ? 0x614635 : 0x523832,
      true,
      -0.083
    );
  }
  for (let layer = 0; layer < 2; layer++) {
    const count = layer ? 21 : 17;
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1);
      const arch = Math.sin(f * Math.PI);
      const x = 0.39 + 3.6 * f;
      const y = 0.23 + 0.43 * ease(f * 1.53) + 0.065 * arch;
      const z = 0.76 + 0.36 * f - 0.27 * Math.sin(f * Math.PI * 1.12);
      const reach = layer ? 0.54 : 0.863;
      const shade = rand();
      const tip = layer
        ? shade > 0.45
          ? 0xbd7b3e
          : 0xc99557
        : f > 0.74
          ? 0x745039
          : shade > 0.5
            ? 0xcb9c61
            : 0xa77643;
      feather(
        x,
        y + 0.056 * layer,
        z,
        x + reach * (0.087 + 1.36 * f * f),
        y - 0.164 * reach + 0.054 * layer + 0.041 * rand(),
        z - reach * (1.3 + f * 0.55 + 0.37 * arch + rand() * 0.17),
        0.18 + 0.059 * f,
        0.18 + layer * 0.053,
        f > 0.8 ? 0x463531 : 0x824223,
        tip,
        false,
        -0.06
      );
    }
  }
  // Cover the exposed leading edge and the underside of the arm with
  // small, close-set feathers. Vary the lengths along the elbow.
  for (let i = 0; i < 23; i++) {
    const f = i / 22,
      x = 0.44 + f * 3.49;
    const y = 0.26 + 0.419 * ease(f * 1.65);
    const z = 0.73 + 0.398 * f - 0.302 * Math.sin(f * Math.PI * 1.09);
    const fullness = 0.37 - 0.29 * f;
    quill(
      wing,
      {
        from: at(x, y + 0.036, z + fullness * 0.846),
        to: at(x + 0.32 + 0.464 * f, y + fullness * 0.38, z - 0.494 - rand() * 0.154),
        width: 0.146,
        normal: [0, 0.653, 0.76],
        arch: fullness * 0.936,
        base: 0x543023,
        tip: rand() > 0.4 ? 0x9b5e38 : 0x77432c,
        broad: true
      },
      skin
    );
    feather(
      x,
      y - 0.121,
      z,
      x + 0.094 + f * f * 0.779,
      y - 0.34 + f * 0.079,
      z - 0.912 - 0.9 * f - rand() * 0.17,
      0.154 + 0.051 * f,
      -0.095,
      0x7f4d32,
      rand() > 0.4 ? 0xc8a670 : 0xad7e4d,
      false,
      -0.053
    );
  }
  for (let i = 0; i < 8; i++) {
    const f = i / 7;
    feather(
      2.55 + f * 0.8,
      0.68,
      1.03,
      3.36 + f * 1.69,
      0.53,
      0.87 - f * 0.74,
      0.145,
      0.146,
      ash,
      0x493126,
      false,
      0.053
    );
  }
}
