import * as T from 'three';

import { type Point3, type Ring, type Weight } from '../drake/loft';
import { V, random } from '../scene/kit';
import { ease, TAU } from '../sim/course';
import { eagleWing, quill } from './feathers';
import { flier } from './flier';
import { Rig, blend, sides } from './rig';

const dun = 0x98613a,
  tawny = 0xc68e54,
  shadow = 0x623921,
  belly = 0xd1ac7b;
const white = 0xf0e5cd,
  cream = 0xdecca8,
  buff = 0xbe8e57,
  chestnut = 0x743c27;
const dark = 0x1b1212,
  brass = 0xe89b2e,
  gold = 0xffc341;

function eagle(rig: Rig) {
  const { art, body, wing, core } = rig;
  const [neck, throat, head] = rig.chain(
    [
      [0, 0.071, 0.81],
      [0, 0.224, 1.336],
      [0, 0.472, 1.704]
    ],
    core,
    'Nape'
  );
  const jaw = art.add([0, 0.374, 2.017], head, 'Beak');
  Object.assign(rig, { neck, throat, head, jaw, mouth: [0, 0.384, 2.61] });
  const bone = (z: number): Weight =>
    z < 1.1
      ? [core, neck, ease((z - 0.65) * 2.22)]
      : z < 1.52
        ? [neck, throat, ease((z - 1.1) * 2.38)]
        : [throat, head, ease((z - 1.52) * 4.5)];
  const sand = new T.Color(cream),
    snow = new T.Color(white),
    earth = new T.Color(buff),
    horn = new T.Color(0x21191c),
    shade = new T.Color();
  body.sweep(
    [
      [0, 0.034, 0.63, 0.542, 0.57],
      [0, 0.02, 0.987, 0.592, 0.636],
      [0, 0.086, 1.286, 0.523, 0.587],
      [0, 0.242, 1.55, 0.423, 0.472],
      [0, 0.413, 1.74, 0.36, 0.389],
      [0, 0.486, 1.926, 0.371, 0.358],
      [0, 0.493, 2.134, 0.322, 0.291],
      [0, 0.482, 2.281, 0.257, 0.205],
      [0, 0.455, 2.337, 0.136, 0.148]
    ],
    14,
    (t, a) =>
      shade
        .copy(earth)
        .lerp(sand, ease(t * 2.49 - 0.29))
        .lerp(snow, ease(t * 2.64 - 0.74) * (0.79 + 0.2 * Math.cos(a))),
    (_, p) => bone(p.z),
    { sub: 2 }
  );
  // The cere runs into a single sharply hooked upper mandible. Its tip
  // closes outside the lower beak and stays attached when the jaw opens.
  body.sweep(
    [
      [0, 0.464, 2.145, 0.205, 0.162],
      [0, 0.486, 2.298, 0.213, 0.157],
      [0, 0.482, 2.443, 0.164, 0.134],
      [0, 0.459, 2.551, 0.109, 0.109],
      [0, 0.391, 2.622, 0.073, 0.077],
      [0, 0.299, 2.635, 0.042, 0.046],
      [0, 0.226, 2.58, 0.006, 0.005]
    ],
    10,
    (t, a) => {
      const ridge = 0.58 * ease(0.29 + Math.cos(a));
      return shade
        .set(brass)
        .lerp(earth, 0.26)
        .lerp(snow, 0.16 * ridge)
        .lerp(horn, ease((t - 0.22 - 0.096 * ridge) * 3.7));
    },
    head,
    { sub: 2, shape: 0.84 }
  );
  body.sweep(
    [
      [0, 0.359, 2.081, 0.169, 0.06],
      [0, 0.335, 2.262, 0.179, 0.055],
      [0, 0.329, 2.47, 0.094, 0.045],
      [0, 0.353, 2.573, 0.018, 0.014]
    ],
    9,
    (t, a) => (Math.cos(a) > 0.33 ? dark : t > 0.82 ? 0x72361c : 0xd07c1b),
    jaw,
    { sub: 2 }
  );
  const rand = random(284);
  for (let i = 0; i < 13; i++) {
    const f = (i - 6) / 6;
    const arch = Math.sqrt(1 - f * f * 0.78);
    quill(
      wing,
      {
        from: [f * 0.273, 0.558 + arch * 0.203, 2.189],
        to: [f * 0.39, 0.36 + arch * 0.483 + rand() * 0.083, 1.541 - rand() * 0.147],
        normal: [f, arch, 0],
        width: 0.094,
        arch: 0.076,
        base: cream,
        tip: i % 3 ? white : 0xe1ca9d
      },
      head
    );
  }
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 11; i++) {
      const f = (i - 5) / 5,
        depth = Math.sqrt(1 - f * f * 0.77);
      const start = 2.076 - layer * 0.271;
      const end = start - 0.59 - rand() * 0.124;
      const down = (1 - Math.cos(layer * 0.706)) * 0.189;
      quill(
        wing,
        {
          from: [f * (0.275 + layer * 0.069), 0.276 - 0.108 * depth - layer * 0.159, start],
          to: [f * (0.364 + layer * 0.081), 0.036 - depth * (0.398 + layer * 0.14) - down, end],
          normal: [f, -depth, 0.63],
          width: 0.104 + 0.02 * layer,
          arch: 0.064,
          base: layer ? cream : white,
          tip: layer > 1 ? buff : rand() > 0.28 ? white : cream,
          broad: true
        },
        p => bone(p.z)
      );
    }
  }

  // A layered ruff follows the neck instead of rotating with the skull.
  for (let layer = 0; layer < 3; layer++) {
    const count = 16 + layer * 2;
    for (let i = 0; i < count; i++) {
      const phi = ((i + layer * 0.5) / count) * TAU;
      const x = Math.sin(phi),
        y = Math.cos(phi);
      const depth = 0.037 * rand();
      const base = 1.348 + 0.263 * layer;
      const length = 0.349 + rand() * 0.189;
      const from: Point3 = [x * (0.463 - 0.077 * layer), 0.145 + layer * 0.134 + y * (0.498 - 0.09 * layer), base];
      const to: Point3 = [
        x * (0.681 - 0.094 * layer + depth),
        0.027 + layer * 0.14 + y * (0.704 - 0.092 * layer + depth),
        base - length
      ];
      quill(
        wing,
        {
          from,
          to,
          normal: [x, y, 0],
          width: 0.148 - 0.019 * layer,
          arch: 0.049,
          base: layer ? cream : buff,
          tip: layer ? white : cream
        },
        p => bone(p.z)
      );
    }
  }
  for (const s of sides) {
    const at = (x: number, y: number, z: number): Point3 => [s * x, y, z];
    const eye: Point3 = [0, s * 0.37, s * 0.11];
    body.ellipsoid(at(0.282, 0.524, 2.154), [0.046, 0.078, 0.13], head, 0x523628, 9, eye);
    body.ellipsoid(at(0.307, 0.525, 2.161), [0.036, 0.069, 0.089], head, dark, 11, eye, 1);
    body.ellipsoid(at(0.324, 0.526, 2.166), [0.029, 0.053, 0.058], head, gold, 11, eye, 1);
    body.ellipsoid(at(0.339, 0.526, 2.178), [0.021, 0.036, 0.037], head, 0x0e1014, 10, eye, 1);
    body.ellipsoid(at(0.356, 0.541, 2.19), [0.007, 0.007, 0.008], head, white, 5);
    body.sweep(
      [
        [...at(0.138, 0.564, 2.248), 0.033],
        [...at(0.281, 0.586, 2.188), 0.076, 0.044],
        [...at(0.303, 0.617, 2.021), 0.089, 0.072],
        [...at(0.296, 0.632, 1.877), 0.021]
      ],
      7,
      (_, a) => (Math.cos(a) < -0.27 ? 0x693d25 : cream),
      head,
      { sub: 2 }
    );
    body.ellipsoid(at(0.176, 0.531, 2.372), [0.012, 0.018, 0.039], head, dark, 7, [0.32, -s * 0.31, 0]);
    // The small brow feathers sweep into the crest. Their roots sit
    // just above the eye so the iris stays clear on the downstroke.
    for (let i = 0; i < 4; i++) {
      const f = i / 3;
      quill(
        wing,
        {
          from: at(0.307 - 0.133 * f, 0.576 + 0.053 * f, 2.19 + 0.031 * f),
          to: at(0.407 - 0.116 * f, 0.637 + 0.154 * f, 1.807 + 0.079 * f),
          normal: [s, 0.232 + 0.522 * f, 0.036],
          width: 0.046 + 0.029 * f,
          arch: 0.037,
          base: i ? cream : 0x996940,
          tip: i ? white : 0xb18256
        },
        head
      );
    }
    body.sweep(
      [
        [...at(0.244, 0.372, 2.208), 0.004],
        [...at(0.164, 0.372, 2.382), 0.011],
        [...at(0.098, 0.377, 2.543), 0.006]
      ],
      5,
      dark,
      head
    );
    for (let i = 0; i < 7; i++) {
      const f = i / 6;
      quill(
        wing,
        {
          from: at(0.238, 0.372 + 0.161 * f, 2.228 - f * 0.18),
          to: at(0.461 + 0.011 * f, 0.163 + 0.49 * f, 1.6 - 0.108 * f),
          normal: [s, 0.087, 0],
          width: 0.088,
          arch: 0.033,
          base: i > 4 ? 0x815232 : cream,
          tip: i > 4 ? 0xb1844f : white
        },
        head
      );
    }
    // Raised crest behind each eye, swept away from the slipstream.
    for (let i = 0; i < 4; i++) {
      const f = i / 3;
      quill(
        wing,
        {
          from: at(0.212, 0.703 - f * 0.134, 2.018),
          to: at(0.284 + f * 0.17, 0.993 - f * 0.354, 1.366 + f * 0.179),
          normal: [s * 0.7, 0.6, 0],
          width: 0.111,
          arch: 0.074,
          base: white,
          tip: i ? cream : 0x955334
        },
        head
      );
    }
  }
}

function lion(rig: Rig) {
  const { body, core } = rig;
  const shade = new T.Color(),
    amber = new T.Color(tawny),
    warm = new T.Color(dun),
    cream = new T.Color(belly);
  body.sweep(
    [
      [0, 0.061, -1.791, 0.201, 0.237],
      [0, 0.094, -1.556, 0.43, 0.434],
      [0, 0.105, -1.196, 0.505, 0.501],
      [0, 0.054, -0.834, 0.481, 0.457],
      [0, -0.034, -0.373, 0.459, 0.511],
      [0, -0.052, 0.127, 0.532, 0.61],
      [0, -0.04, 0.746, 0.598, 0.664],
      [0, -0.056, 1.023, 0.551, 0.548],
      [0, -0.104, 1.355, 0.29, 0.327]
    ],
    14,
    (_, a) =>
      shade
        .copy(amber)
        .lerp(warm, 0.61 + 0.35 * Math.cos(a))
        .lerp(cream, ease((-Math.cos(a) - 0.28) * 1.66)),
    core,
    { sub: 2 }
  );
  const path: Ring[] = [
    [0, 0.184, -1.414, 0.165],
    [0, 0.171, -1.854, 0.135],
    [0.034, 0.057, -2.329, 0.112],
    [0.09, -0.083, -2.754, 0.092],
    [0.156, -0.19, -3.224, 0.079],
    [0.202, -0.201, -3.645, 0.061],
    [0.207, -0.098, -4.076, 0.057],
    [0.184, 0.013, -4.39, 0.053]
  ];
  const tail = (rig.tail = rig.chain(
    path.slice(1).map(([x, y, z]) => [x, y, z]),
    core,
    'Tail'
  ));
  const chain = [core, ...tail];
  body.sweep(
    path,
    7,
    (t, a) => (Math.cos(a) > -0.31 ? dun : tawny),
    t => blend(chain, t * (chain.length - 1)),
    { sub: 2 }
  );
  body.sweep(
    [
      [0.197, 0.01, -4.298, 0.064],
      [0.21, 0.126, -4.517, 0.13],
      [0.255, 0.207, -4.718, 0.127],
      [0.27, 0.23, -4.884, 0.009]
    ],
    7,
    shadow,
    tail[tail.length - 1]
  );
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    body.sweep(
      [
        [0.198, 0.021, -4.264, 0.037],
        [0.21 + 0.077 * Math.cos(a), 0.121 + 0.095 * Math.sin(a), -4.58, 0.074],
        [0.261 + 0.128 * Math.cos(a), 0.239 + 0.109 * Math.sin(a), -4.817 + 0.145 * Math.sin(a), 0.006]
      ],
      5,
      i % 2 ? shadow : chestnut,
      tail[tail.length - 1]
    );
  }
}

function paws(rig: Rig, s: number) {
  const { body, art, core } = rig;
  const at = (x: number, y: number, z: number): Point3 => [s * x, y, z];
  const ring = (x: number, y: number, z: number, r: number, d = r): Ring => [...at(x, y, z), r, d];
  const [hip, knee, foot] = rig.chain(
    [at(0.364, 0.071, -1.267), at(0.488, -0.386, -1.117), at(0.4, -0.554, -1.994)],
    core,
    'Haunch'
  );
  rig.legs.push({ side: s, hip, knee, foot, front: false });
  body.ellipsoid(at(0.314, 0.003, -1.292), [0.344, 0.441, 0.494], hip, dun, 10, [-0.36, 0, s * 0.17]);
  body.sweep(
    [
      ring(0.306, 0.227, -1.326, 0.236, 0.296),
      ring(0.391, 0.026, -1.29, 0.286, 0.439),
      ring(0.437, -0.287, -1.212, 0.22, 0.285),
      ring(0.462, -0.428, -1.218, 0.194, 0.209),
      ring(0.423, -0.53, -1.586, 0.143, 0.189),
      ring(0.4, -0.546, -2.022, 0.097, 0.092),
      ring(0.373, -0.669, -2.236, 0.09, 0.084)
    ],
    9,
    (t, a) => (t > 0.87 ? belly : Math.cos(a) > 0.42 ? tawny : dun),
    t => (t < 0.728 ? [hip, knee, ease(t * 3.52 - 1.187)] : [knee, foot, ease(t * 5.67 - 4.265)]),
    { axis: V(0, 0, 1), sub: 2 }
  );
  body.ellipsoid(at(0.376, -0.698, -2.221), [0.134, 0.117, 0.171], foot, tawny, 7);
  for (let j = -1; j < 2; j++)
    body.ellipsoid(at(0.376 + j * 0.077, -0.746, -2.293), [0.053, 0.07, 0.132], foot, belly, 6);

  const [fore, elbow, talon] = rig.chain(
    [at(0.396, -0.165, 0.842), at(0.522, -0.694, 0.558), at(0.486, -0.871, 0.213)],
    core,
    'Talons'
  );
  rig.legs.push({ side: s, hip: fore, knee: elbow, foot: talon, front: true });
  body.sweep(
    [
      ring(0.404, -0.092, 0.894, 0.202, 0.218),
      ring(0.479, -0.392, 0.778, 0.214, 0.267),
      ring(0.517, -0.541, 0.661, 0.175, 0.181),
      ring(0.52, -0.727, 0.54, 0.113)
    ],
    9,
    (t, a) => (t > 0.63 ? cream : Math.sin(a) > 0.22 ? buff : 0xc17c43),
    fore,
    { axis: V(0, 0, 1), sub: 2 }
  );
  body.ellipsoid(at(0.519, -0.69, 0.566), [0.116, 0.133, 0.14], fore, cream, 7);
  body.sweep(
    [ring(0.52, -0.677, 0.599, 0.115), ring(0.53, -0.766, 0.463, 0.09), ring(0.486, -0.871, 0.204, 0.089)],
    7,
    0xc47c23,
    elbow,
    { sub: 2 }
  );
  body.ellipsoid(at(0.488, -0.876, 0.179), [0.141, 0.091, 0.123], talon, brass, 7);
  for (let j = -1; j < 2; j++) {
    const x = 0.49 + j * 0.12,
      z = 0.078 + Math.abs(j) * 0.042;
    body.sweep(
      [ring(0.49 + j * 0.06, -0.878, 0.192, 0.059), ring(x, -0.94, z, 0.057), ring(x + j * 0.027, -1.022, z, 0.037)],
      6,
      j ? 0xd58624 : brass,
      talon
    );
    body.sweep(
      [
        ring(x + j * 0.023, -0.992, z, 0.046),
        ring(x + j * 0.031, -1.094, z + 0.066, 0.028),
        ring(x + j * 0.019, -1.129, z + 0.179, 0.002)
      ],
      5,
      dark,
      talon,
      { sub: 2 }
    );
  }
  body.sweep(
    [ring(0.461, -0.894, 0.252, 0.053), ring(0.448, -0.986, 0.371, 0.048), ring(0.456, -1.067, 0.289, 0.004)],
    6,
    dark,
    talon,
    { sub: 2 }
  );
}

export function gryphon() {
  const rig = new Rig();
  lion(rig);
  eagle(rig);
  for (const s of sides) {
    eagleWing(rig, s);
    paws(rig, s);
  }
  flier(rig);
  return rig;
}
