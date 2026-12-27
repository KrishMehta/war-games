import * as T from 'three';

import { type Point3, type Ring, type Weight, vec } from '../drake/loft';
import { V } from '../scene/kit';
import { ease, mix } from '../sim/course';
import { batWing } from './membrane';
import { Rig, blend, sides } from './rig';

const shadow = 0x161621,
  coal = 0x25293a,
  slate = 0x374156,
  scale = 0x56657a,
  belly = 0x7b7782;
const horn = 0x827778,
  fang = 0xd2bda4,
  mouth = 0x102546;
const fire = new T.Color(0.017, 0.536, 2.84);
const hot = new T.Color(0.035, 1.14, 5.06);
const ember = new T.Color(0.008, 0.074, 0.623);

function spine(rig: Rig) {
  const { body, core, art } = rig;
  const neck = (rig.neck = art.add([0, 0.133, 1.164], core, 'Neck'));
  const throat = (rig.throat = art.add([0, 0.412, 2.154], neck, 'Throat'));
  const head = (rig.head = art.add([0, 0.368, 3.189], throat, 'Crown'));
  const bone = (z: number): Weight =>
    z < 1.81
      ? [core, neck, ease((z - 0.709) * 1.301)]
      : z < 2.811
        ? [neck, throat, ease((z - 1.81) * 1.271)]
        : [throat, head, ease((z - 2.811) * 1.583)];
  const path: Ring[] = [
    [0, -0.127, -2.468, 0.323, 0.263],
    [0, -0.092, -1.902, 0.482, 0.37],
    [0, -0.044, -1.354, 0.559, 0.463],
    [0, -0.06, -0.788, 0.538, 0.514],
    [0, -0.036, -0.232, 0.633, 0.618],
    [0, 0.021, 0.351, 0.758, 0.715],
    [0, 0.039, 0.873, 0.712, 0.701],
    [0, 0.083, 1.302, 0.535, 0.579],
    [0, 0.252, 1.701, 0.416, 0.48],
    [0, 0.434, 2.117, 0.354, 0.413],
    [0, 0.487, 2.568, 0.309, 0.373],
    [0, 0.431, 2.932, 0.307, 0.368],
    [0, 0.334, 3.328, 0.357, 0.353]
  ];
  const tint = new T.Color(),
    light = new T.Color(scale),
    dark = new T.Color(coal),
    ventral = new T.Color(belly);
  body.sweep(
    path,
    14,
    (t, a) => {
      const y = Math.cos(a);
      return tint
        .copy(dark)
        .lerp(light, 0.42 + 0.256 * Math.cos(36 * t + a * 2))
        .lerp(ventral, ease((-y - 0.52) * 2) * 0.79)
        .multiplyScalar(y > 0.8 ? 0.58 : 0.93);
    },
    (_, p) => bone(p.z),
    { sub: 3, ridge: 0.053, followSkin: true }
  );
  const section = new T.CatmullRomCurve3(path.map(vec));
  // Smaller lateral spines sit on the shoulder blades. The dorsal crest
  // continues up the neck, with alternating ridge plates and back-swept hooks.
  for (let i = 0; i < 22; i++) {
    const t = i / 22;
    const a = path[Math.floor(t * 12)],
      b = path[Math.floor(t * 12) + 1];
    const centre = section.getPoint(t);
    const h = mix(a[4]!, b[4]!, (t * 12) % 1);
    const y = centre.y + h - 0.086,
      z = centre.z;
    const len = (0.307 + 0.321 * t + 0.146 * Math.sin(t * 6.282)) * (i % 3 ? 0.84 : 1.064);
    body.sweep(
      [
        [0, y, z, 0.127, 0.143],
        [0, y + len * 0.58, z - 0.164, 0.062, 0.085],
        [0, y + len, z - len * 0.9, 0.005]
      ],
      6,
      (v, a) => (v > 0.74 ? horn : Math.cos(a) < -0.22 ? shadow : slate),
      bone(z),
      { axis: V(0, 0, 1) }
    );
    if (i % 2 === 0) {
      for (const s of sides) {
        if (i > 3 && i < 17) {
          rig.fire.sweep(
            [
              [s * h * 0.487, y + h * 0.137, z + 0.147, 0.018],
              [s * h * 0.686, y - h * 0.084, z + 0.025, 0.039],
              [s * h * 0.913, y - h * 0.203, z - 0.086, 0.003]
            ],
            5,
            t => (t < 0.6 ? fire : ember),
            bone(z)
          );
        }
        body.sweep(
          [
            [s * h * 0.59, y - h * 0.19, z, 0.119, 0.122],
            [s * h * 0.924, y + h * 0.071, z - 0.17, 0.067],
            [s * (h + 0.17), y + h * 0.261, z - 0.503, 0.002]
          ],
          5,
          coal,
          bone(z)
        );
      }
    }
    // Swept armour follows the skin around the dorsal line. Each plate
    // has a blue outer facet and an occluded lip where it overlaps.
    for (const s of sides) {
      const r = mix(a[3], b[3], (t * 12) % 1);
      for (let j = 0; j < 2; j++) {
        const angle = 0.37 + j * 0.37,
          x = s * r * Math.sin(angle),
          dy = h * Math.cos(angle);
        body.sweep(
          [
            [0.92 * x, centre.y + dy * 0.93, z + 0.101, 0.081, 0.04],
            [x, centre.y + dy, z, 0.103, 0.062],
            [x * 1.15, centre.y + dy * 1.124, z - 0.234, 0.018, 0.008]
          ],
          5,
          (v, a) => (Math.cos(a) < 0.08 ? shadow : v > 0.51 ? scale : slate),
          bone(z)
        );
      }
    }
    if (t > 0.31) {
      // Overlapping belly scutes, bright on their forward edge.
      body.sweep(
        [
          [0, centre.y - h * 0.647, z - 0.258, h * 0.484, 0.179],
          [0, centre.y - h * 0.823, z - 0.11, h * 0.637, 0.145],
          [0, centre.y - h * 0.818, z + 0.062, h * 0.434, 0.116]
        ],
        7,
        (v, a) => (v > 0.5 ? belly : slate),
        bone(z),
        { shape: 0.78 }
      );
    }
  }
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const f = i / 4,
        z = 1.806 + f * 1.099,
        x = 0.401 - 0.122 * f,
        y = 0.237 + 0.18 * Math.sin(f * 2.34);
      // Recessed, branching seams of cold light at the gills.
      body.sweep(
        [
          [s * x * 0.71, y + 0.223, z, 0.139],
          [s * (x + 0.044), y + 0.075, z - 0.138, 0.095],
          [s * (x + 0.117), y - 0.051, z - 0.263, 0.018]
        ],
        6,
        coal,
        bone(z)
      );
      rig.fire.sweep(
        [
          [s * (x - 0.057), y + 0.211, z + 0.045, 0.021],
          [s * (x + 0.033), y + 0.029, z, 0.041],
          [s * (x + 0.037), y - 0.164, z - 0.153, 0.018],
          [s * (x - 0.031), y - 0.24, z - 0.309, 0.003]
        ],
        5,
        t => (t > 0.61 ? ember : fire),
        bone(z)
      );
    }
  }
}

function crown(rig: Rig) {
  const { body, head, art } = rig;
  const jaw = (rig.jaw = art.add([0, 0.181, 3.437], head, 'Jaw'));
  rig.mouth = [0, 0.207, 4.574];
  body.sweep(
    [
      [0, 0.367, 3.121, 0.317, 0.286],
      [0, 0.448, 3.396, 0.476, 0.361],
      [0, 0.419, 3.656, 0.451, 0.281],
      [0, 0.359, 3.971, 0.329, 0.166],
      [0, 0.337, 4.314, 0.254, 0.127],
      [0, 0.356, 4.536, 0.232, 0.144],
      [0, 0.302, 4.704, 0.133, 0.091],
      [0, 0.234, 4.779, 0.025, 0.028]
    ],
    12,
    (t, a) => (Math.cos(a) < -0.51 ? mouth : Math.cos(a) > 0.713 ? scale : t > 0.72 ? coal : slate),
    head,
    { sub: 2, shape: 0.807, ridge: 0.056, followSkin: true }
  );
  body.sweep(
    [
      [0, 0.174, 3.177, 0.311, 0.196],
      [0, 0.123, 3.439, 0.423, 0.195],
      [0, 0.106, 3.81, 0.327, 0.139],
      [0, 0.113, 4.194, 0.246, 0.093],
      [0, 0.132, 4.49, 0.176, 0.073],
      [0, 0.164, 4.65, 0.057, 0.033]
    ],
    10,
    (t, a) => (Math.cos(a) > 0.18 ? mouth : Math.cos(a) < -0.41 ? scale : coal),
    jaw,
    { sub: 2, shape: 0.733 }
  );
  // The luminous tongue and palate separate as the jaw opens.
  rig.fire.sweep(
    [
      [0, 0.261, 3.47, 0.273, 0.141],
      [0, 0.237, 3.77, 0.241, 0.093],
      [0, 0.24, 4.03, 0.193, 0.048],
      [0, 0.254, 4.477, 0.062, 0.011]
    ],
    9,
    t => (t > 0.6 ? ember : fire),
    head
  );
  rig.fire.sweep(
    [
      [0, 0.234, 3.493, 0.233, 0.159],
      [0, 0.243, 3.653, 0.195, 0.142],
      [0, 0.216, 3.904, 0.089, 0.047],
      [0, 0.201, 4.139, 0.039, 0.026],
      [0, 0.173, 4.36, 0.004, 0.003]
    ],
    8,
    t => (t > 0.61 ? ember : t > 0.36 ? fire : hot),
    jaw,
    { sub: 2 }
  );
  body.sweep(
    [
      [0, 0.431, 4.402, 0.034],
      [0, 0.497, 4.19, 0.053],
      [0, 0.531, 3.927, 0.066],
      [0, 0.658, 3.707, 0.089],
      [0, 0.834, 3.459, 0.099],
      [0, 0.992, 3.231, 0.008]
    ],
    7,
    t => (t > 0.749 ? shadow : slate),
    head,
    { sub: 2, shape: 0.62 }
  );
  for (const s of sides) {
    const at = (x: number, y: number, z: number): Point3 => [s * x, y, z];
    const ring = (x: number, y: number, z: number, r: number, d = r): Ring => [...at(x, y, z), r, d];
    rig.fire.sweep(
      [
        ring(0.111, 0.211, 3.576, 0.087),
        ring(0.139, 0.193, 3.847, 0.053),
        ring(0.166, 0.192, 3.982, 0.022),
        ring(0.149, 0.185, 4.25, 0.002)
      ],
      6,
      t => (t < 0.27 ? fire : ember),
      jaw
    );
    // Long rear horns, lower cheek spurs and two broken dorsal prongs.
    body.sweep(
      [
        ring(0.239, 0.656, 3.526, 0.197, 0.177),
        ring(0.423, 0.806, 3.285, 0.159, 0.124),
        ring(0.612, 0.963, 2.886, 0.094, 0.086),
        ring(0.737, 0.979, 2.546, 0.051, 0.046),
        ring(0.783, 1.117, 2.253, 0.003)
      ],
      8,
      t => (t > 0.58 ? horn : t > 0.38 ? coal : shadow),
      head,
      { sub: 2, ridge: 0.061, followSkin: true }
    );
    body.sweep(
      [
        ring(0.293, 0.393, 3.531, 0.176),
        ring(0.507, 0.401, 3.301, 0.14),
        ring(0.708, 0.414, 3.018, 0.063),
        ring(0.851, 0.558, 2.65, 0.005)
      ],
      7,
      t => (t > 0.56 ? horn : coal),
      head
    );
    body.sweep(
      [ring(0.33, 0.264, 3.475, 0.111), ring(0.579, 0.174, 3.287, 0.093), ring(0.703, 0.178, 3.033, 0.003)],
      6,
      t => (t > 0.5 ? horn : coal),
      head
    );
    body.sweep(
      [ring(0.133, 0.721, 3.436, 0.094), ring(0.141, 0.984, 3.221, 0.059), ring(0.131, 1.058, 2.972, 0.002)],
      6,
      shadow,
      head
    );
    body.sweep(
      [
        ring(0.451, 0.499, 3.421, 0.103),
        ring(0.39, 0.662, 3.696, 0.143, 0.084),
        ring(0.317, 0.524, 3.903, 0.067, 0.047),
        ring(0.172, 0.472, 4.226, 0.022),
        ring(0.141, 0.434, 4.339, 0.002)
      ],
      7,
      (t, a) => (Math.cos(a) < -0.17 ? shadow : t > 0.39 ? coal : slate),
      head,
      { sub: 2 }
    );
    const axis: Point3 = [0.32, s * 0.38, s * 0.11];
    body.ellipsoid(at(0.404, 0.466, 3.751), [0.091, 0.106, 0.171], head, shadow, 9, axis);
    body.sweep(
      [
        ring(0.348, 0.393, 3.918, 0.013),
        ring(0.446, 0.407, 3.813, 0.039, 0.032),
        ring(0.49, 0.466, 3.663, 0.071, 0.053),
        ring(0.532, 0.584, 3.403, 0.008)
      ],
      6,
      coal,
      head,
      { sub: 2 }
    );
    // The light is strongest around the slit and falls away under the
    // lids. Bake its gradient into the same mesh as the gills.
    const eye = rig.fire;
    const start = eye.pos.length;
    eye.ellipsoid(at(0.454, 0.479, 3.755), [0.061, 0.063, 0.144], head, fire, 10, axis);
    for (let i = start; i < eye.pos.length; i += 3) {
      const x = (eye.pos[i + 2] - 3.764) / 0.11;
      const y = (eye.pos[i + 1] - 0.476) / 0.059;
      const shine = 1 - ease(0.63 * (x * x + y * y));
      eye.color[i] = mix(ember.r, hot.r, shine);
      eye.color[i + 1] = mix(ember.g, hot.g, shine);
      eye.color[i + 2] = mix(ember.b, hot.b, shine);
    }
    body.ellipsoid(at(0.514, 0.476, 3.764), [0.013, 0.069, 0.012], head, shadow, 7, axis);
    body.ellipsoid(at(0.189, 0.427, 4.452), [0.065, 0.024, 0.088], head, shadow, 7, [0.06, -s * 0.286, -s * 0.314]);
    rig.fire.ellipsoid(at(0.21, 0.436, 4.488), [0.032, 0.016, 0.047], head, ember, 6);
    body.sweep(
      [
        ring(0.342, 0.297, 3.628, 0.051),
        ring(0.303, 0.237, 3.992, 0.043),
        ring(0.201, 0.222, 4.472, 0.032),
        ring(0.094, 0.219, 4.687, 0.008)
      ],
      6,
      coal,
      head
    );
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      body.sweep(
        [
          ring(0.277 - f * 0.089, 0.367 + f * 0.04, 3.95 + f * 0.486, 0.041, 0.039),
          ring(0.324 - f * 0.105, 0.382 + f * 0.024, 3.897 + f * 0.49, 0.049, 0.038),
          ring(0.391 - f * 0.143, 0.355 + f * 0.028, 3.759 + f * 0.506, 0.004)
        ],
        5,
        (t, a) => (Math.cos(a) > 0.33 ? scale : coal),
        head
      );
    }
    for (let i = 0; i < 10; i++) {
      const f = i / 9,
        x = 0.337 - f * 0.168,
        z = 3.747 + f * 0.825;
      const h = i === 1 || i === 8 ? 0.192 : i % 3 === 0 ? 0.144 : 0.095;
      body.sweep(
        [
          ring(x - 0.021, 0.289, z, 0.046),
          ring(x + 0.007, 0.209, z - 0.006, 0.032),
          ring(x - 0.004, 0.246 - h, z - 0.049, 0.002)
        ],
        5,
        t => (t < 0.41 ? horn : fang),
        head
      );
      body.sweep(
        [ring(x - 0.029, 0.16, z + 0.042, 0.031), ring(x - 0.017, 0.146 + h * 0.736, z + 0.017, 0.002)],
        5,
        horn,
        jaw
      );
    }
    for (let i = 0; i < 3; i++) {
      const z = 3.376 + i * 0.172;
      body.sweep(
        [
          ring(0.351 - i * 0.044, 0.098, z, 0.063),
          ring(0.422 - i * 0.044, -0.123, z - 0.027, 0.038),
          ring(0.421 - i * 0.044, -0.244, z - 0.193, 0.002)
        ],
        5,
        coal,
        jaw
      );
    }
  }
}

function whip(rig: Rig) {
  const { body, core } = rig;
  const path: Ring[] = [
    [0, -0.086, -1.728, 0.492, 0.377],
    [0, -0.12, -2.389, 0.338, 0.28],
    [0, -0.142, -3.122, 0.261, 0.223],
    [0.061, -0.179, -3.956, 0.189, 0.181],
    [0.143, -0.22, -4.737, 0.149, 0.133],
    [0.219, -0.259, -5.534, 0.118, 0.113],
    [0.248, -0.235, -6.346, 0.1, 0.089],
    [0.208, -0.169, -7.108, 0.083, 0.067],
    [0.102, -0.045, -7.829, 0.062, 0.053],
    [-0.002, 0.108, -8.419, 0.035, 0.037],
    [-0.123, 0.284, -8.923, 0.004, 0.004]
  ];
  const tail = (rig.tail = rig.chain(
    path.slice(1, -1).map(([x, y, z]) => [x, y, z]),
    core,
    'Whip'
  ));
  const chain = [core, ...tail];
  body.sweep(
    path,
    9,
    (t, a) => (Math.cos(a) > 0.3 ? coal : Math.cos(a) < -0.53 ? scale : slate),
    t => blend(chain, t * (path.length - 1)),
    { sub: 2, ridge: 0.056 }
  );
  for (let i = 1; i < path.length - 1; i++) {
    const [x, y, z, r, h] = path[i],
      len = 0.39 - 0.021 * i;
    const joint = blend(chain, i);
    body.sweep(
      [
        [x, y + h! * 0.6, z, r * 0.41, r * 0.56],
        [x, y + h! + len * 0.437, z - 0.16, r * 0.28],
        [x, y + h! + len, z - 0.434, 0.005]
      ],
      6,
      coal,
      joint
    );
    if (i > 4)
      for (const s of sides) {
        body.sweep(
          [
            [x + s * r * 0.5, y, z, 0.056],
            [x + s * (0.136 + i * 0.017), y + 0.042, z - 0.294, 0.049],
            [x + s * (0.254 + i * 0.014), y + 0.106, z - 0.69, 0.003]
          ],
          5,
          t => (t > 0.6 ? horn : coal),
          joint
        );
      }
  }
}

function hindLeg(rig: Rig, s: number) {
  const { body, core } = rig;
  const at = (x: number, y: number, z: number): Point3 => [s * x, y, z];
  const ring = (x: number, y: number, z: number, r: number, d = r): Ring => [...at(x, y, z), r, d];
  const [hip, knee, foot] = rig.chain(
    [at(0.374, -0.042, -1.348), at(0.711, -0.612, -0.856), at(0.736, -0.931, -2.114)],
    core,
    'Hock'
  );
  rig.legs.push({ side: s, front: false, hip, knee, foot });
  body.sweep(
    [
      ring(0.304, 0.046, -1.411, 0.313, 0.381),
      ring(0.559, -0.184, -1.171, 0.342, 0.412),
      ring(0.663, -0.483, -0.973, 0.245, 0.289),
      ring(0.711, -0.612, -0.867, 0.216, 0.208)
    ],
    9,
    (t, a) => (t > 0.82 ? coal : Math.sin(a) < -0.36 ? slate : scale),
    hip,
    { sub: 2 }
  );
  body.ellipsoid(at(0.71, -0.602, -0.878), [0.207, 0.23, 0.207], knee, slate, 9);
  body.ellipsoid(at(0.739, -0.913, -2.102), [0.131, 0.134, 0.125], foot, coal, 8);
  body.sweep(
    [
      ring(0.709, -0.621, -0.839, 0.193, 0.214),
      ring(0.741, -0.762, -1.284, 0.191, 0.156),
      ring(0.759, -0.826, -1.699, 0.112, 0.116),
      ring(0.736, -0.931, -2.114, 0.128, 0.11)
    ],
    8,
    (t, a) => (t > 0.53 ? coal : slate),
    knee,
    { sub: 2 }
  );
  body.sweep(
    [ring(0.731, -0.891, -2.064, 0.093), ring(0.766, -0.862, -2.228, 0.061), ring(0.783, -0.811, -2.426, 0.005)],
    5,
    horn,
    knee
  );
  body.sweep(
    [ring(0.728, -0.933, -2.112, 0.11), ring(0.741, -1.137, -1.996, 0.107), ring(0.737, -1.224, -1.837, 0.144, 0.137)],
    7,
    coal,
    foot
  );
  for (let j = -1; j <= 1; j++) {
    const x = 0.73 + 0.13 * j,
      z = -1.552 - Math.abs(j) * 0.072;
    body.sweep(
      [
        ring(0.747 + j * 0.062, -1.238, -1.894, 0.056),
        ring(x, -1.341, z - 0.085, 0.062),
        ring(x + j * 0.022, -1.436, z, 0.053)
      ],
      6,
      slate,
      foot
    );
    body.sweep(
      [
        ring(x + j * 0.012, -1.409, z, 0.059),
        ring(x + j * 0.033, -1.523, z + 0.027, 0.037),
        ring(x + j * 0.057, -1.613, z - 0.123, 0.002)
      ],
      6,
      t => (t > 0.5 ? horn : shadow),
      foot,
      { sub: 2 }
    );
  }
}

export function wyvern() {
  const rig = new Rig();
  spine(rig);
  crown(rig);
  whip(rig);
  for (const s of sides) {
    batWing(rig, s);
    hindLeg(rig, s);
  }
  return rig;
}
