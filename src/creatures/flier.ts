import { type Point3, type Ring } from '../drake/loft';
import { V } from '../scene/kit';
import { ease } from '../sim/course';
import { type Rig, sides } from './rig';

const boot = 0x27191a,
  hide = 0x5e3927,
  bronze = 0xb27b43,
  brass = 0xe4be76;
const cloth = 0x15252a,
  scale = 0x30474a,
  mask = 0x222727,
  wrap = 0x762f21;

// Anonymous, close-fitting flying gear. Every contact point below the
// belt stays on the saddle. The flier can lean, while the wrists stay put.
export function flier(rig: Rig) {
  const { body, core, art } = rig;
  const back = art.add([0, 0.75, -0.22], core, 'Flier');
  const head = art.add([0, 1.246, 0.045], back, 'Mask');
  const scarf = art.add([0, 1.212, -0.039], back, 'Scarf');
  rig.rider = { back, head, scarf };
  const axis = V(0, 0, 1);
  const seat: Ring[] = [
    [0, 0.383, -0.81, 0.32, 0.11],
    [0, 0.49, -0.57, 0.426, 0.15],
    [0, 0.51, -0.23, 0.47, 0.114],
    [0, 0.497, 0.18, 0.468, 0.125],
    [0, 0.5, 0.41, 0.38, 0.107]
  ];
  body.sweep(seat, 10, cloth, core);
  body.sweep(
    [
      [0, 0.589, -0.549, 0.27, 0.11],
      [0, 0.568, -0.19, 0.305, 0.085],
      [0, 0.6, 0.276, 0.21, 0.083]
    ],
    10,
    hide,
    core
  );
  body.sweep(
    [
      [0, 0.665, -0.26, 0.196, 0.142],
      [0, 0.81, -0.214, 0.155, 0.121],
      [0, 0.926, -0.16, 0.162, 0.123],
      [0, 1.113, -0.054, 0.205, 0.147],
      [0, 1.193, 0.005, 0.18, 0.129],
      [0, 1.238, 0.064, 0.099, 0.1]
    ],
    10,
    (t, a) => (t < 0.22 ? boot : Math.cos(a) > 0 ? cloth : scale),
    t => [core, back, ease(t * 4.4)],
    { axis, shape: 0.76 }
  );
  for (let i = 0; i < 3; i++) {
    const y = 0.817 + i * 0.081,
      z = -0.202 + i * 0.045;
    body.sweep(
      [
        [0, y, z, 0.174 + i * 0.009, 0.146],
        [0, y + 0.049, z + 0.028, 0.181 + i * 0.009, 0.152]
      ],
      8,
      i ? (i === 1 ? scale : cloth) : hide,
      back,
      { axis, shape: 0.82 }
    );
  }
  // Wrapped scarf, close hood, bronze brow and a split beak-shaped mask.
  body.ellipsoid([0, 1.224, 0.047], [0.156, 0.088, 0.14], back, wrap, 9, [0.23, 0, 0]);
  body.ellipsoid([0, 1.366, 0.092], [0.133, 0.164, 0.16], head, cloth, 10, [0.29, 0, 0]);
  body.sweep(
    [
      [0, 1.233, 0.193, 0.042, 0.064],
      [0, 1.285, 0.201, 0.095, 0.072],
      [0, 1.36, 0.19, 0.122, 0.072],
      [0, 1.418, 0.172, 0.119, 0.046]
    ],
    9,
    mask,
    head,
    { axis, shape: 0.51 }
  );
  body.sweep(
    [
      [0, 1.398, 0.225, 0.021],
      [0, 1.334, 0.271, 0.035],
      [0, 1.253, 0.275, 0.005]
    ],
    5,
    bronze,
    head
  );
  body.sweep(
    [
      [0, 1.413, 0.242, 0.012],
      [0, 1.453, 0.226, 0.021],
      [0, 1.528, 0.164, 0.026],
      [0, 1.531, 0.068, 0.02],
      [0, 1.473, -0.032, 0.007]
    ],
    5,
    bronze,
    head
  );
  body.ellipsoid([0, -0.585, 1.433], [0.148, 0.057, 0.139], core, bronze, 8, [-0.413, 0, 0]);
  body.ellipsoid([0, -0.608, 1.455], [0.101, 0.049, 0.092], core, cloth, 7, [-0.413, 0, 0]);
  for (const s of sides) {
    const at = (x: number, y: number, z: number): Point3 => [x * s, y, z];
    const row = (x: number, y: number, z: number, r: number, d = r): Ring => [...at(x, y, z), r, d];
    // A breast collar, flank girth and thigh straps anchor the saddle.
    body.sweep(
      [
        row(0.12, 0.534, -0.49, 0.052),
        row(0.417, 0.337, -0.479, 0.057),
        row(0.486, 0.05, -0.446, 0.05),
        row(0.471, -0.294, -0.403, 0.053),
        row(0.26, -0.546, -0.362, 0.04),
        row(0, -0.567, -0.323, 0.044)
      ],
      6,
      hide,
      core
    );
    body.sweep(
      [
        row(0.33, 0.517, 0.02, 0.041),
        row(0.526, 0.213, 0.38, 0.053),
        row(0.694, -0.12, 0.789, 0.061),
        row(0.591, -0.321, 1.107, 0.06),
        row(0.397, -0.49, 1.321, 0.062),
        row(0, -0.586, 1.435, 0.059)
      ],
      6,
      hide,
      core
    );
    body.ellipsoid(at(0.694, -0.126, 0.784), [0.041, 0.105, 0.097], core, bronze, 7);
    body.ellipsoid(at(0.714, -0.127, 0.785), [0.043, 0.062, 0.061], core, cloth, 6);
    body.ellipsoid(at(0.469, 0.174, -0.581), [0.095, 0.173, 0.212], core, hide, 7, [0, 0, -s * 0.24], 0.68);
    body.ellipsoid(at(0.564, 0.222, -0.564), [0.025, 0.044, 0.039], core, brass, 6);
    body.sweep(
      [
        row(0.145, 0.693, -0.252, 0.117),
        row(0.33, 0.618, -0.113, 0.128),
        row(0.475, 0.423, 0.111, 0.11),
        row(0.499, 0.348, 0.167, 0.082)
      ],
      8,
      boot,
      core
    );
    body.sweep(
      [
        row(0.516, 0.371, 0.127, 0.092),
        row(0.531, 0.217, 0.062, 0.103),
        row(0.526, 0.054, -0.039, 0.076),
        row(0.504, -0.089, -0.096, 0.059)
      ],
      7,
      hide,
      core
    );
    body.ellipsoid(at(0.504, -0.096, -0.016), [0.068, 0.076, 0.143], core, boot, 7, [-0.192, 0, 0]);
    body.ellipsoid(at(0.54, 0.37, 0.14), [0.074, 0.109, 0.089], core, bronze, 7);
    body.sweep(
      [
        row(0.55, 0.357, 0.149, 0.019),
        row(0.577, 0.143, 0.064, 0.017),
        row(0.568, -0.095, -0.024, 0.014),
        row(0.547, -0.172, 0.022, 0.014),
        row(0.42, -0.169, 0.033, 0.012)
      ],
      5,
      bronze,
      core
    );
    body.sweep(
      [row(0.149, 1.163, -0.026, 0.089), row(0.224, 1.109, -0.032, 0.091), row(0.304, 0.878, -0.041, 0.073)],
      7,
      cloth,
      back
    );
    // Three overlapping pauldrons and a copper lip on the leading edge.
    for (let i = 0; i < 3; i++) {
      const x = 0.202 + 0.027 * i,
        y = 1.151 - 0.047 * i;
      body.ellipsoid(
        at(x, y, -0.047),
        [0.125 - 0.01 * i, 0.074, 0.142 - 0.009 * i],
        back,
        i === 1 ? cloth : scale,
        8,
        [0.29, 0, -s * 0.462],
        0.76
      );
      body.sweep(
        [
          row(x - 0.064, y + 0.052, 0.049, 0.009),
          row(x + 0.043, y + 0.014, 0.079, 0.01),
          row(x + 0.115 - i * 0.011, y - 0.053, 0.011, 0.008),
          row(x + 0.069 - i * 0.01, y - 0.054, -0.121, 0.008)
        ],
        5,
        i === 0 ? brass : bronze,
        back,
        { sub: 2 }
      );
    }
    // A pair of crossing straps terminate under the belt. The raised
    // chevrons on the back remain visible from the chase camera.
    body.sweep(
      [
        row(0.161, 1.201, -0.086, 0.025),
        row(0.117, 1.116, -0.193, 0.023),
        row(0.014, 1.039, -0.257, 0.021),
        row(-0.097, 0.936, -0.301, 0.018),
        row(-0.121, 0.827, -0.317, 0.017)
      ],
      5,
      hide,
      back
    );
    body.sweep(
      [row(0.121, 1.145, -0.196, 0.009), row(0.084, 1.086, -0.245, 0.016), row(0.003, 1.031, -0.292, 0.006)],
      5,
      brass,
      back
    );
    body.sweep(
      [
        row(0.172, 1.187, 0.088, 0.026),
        row(0.074, 1.09, 0.096, 0.021),
        row(-0.071, 0.969, 0.032, 0.018),
        row(-0.113, 0.866, -0.067, 0.021)
      ],
      5,
      hide,
      back
    );
    body.ellipsoid(at(0.086, 1.113, 0.102), [0.027, 0.027, 0.012], back, brass, 6);
    body.ellipsoid(at(0.147, 0.79, -0.337), [0.059, 0.063, 0.04], back, hide, 6, [0, s * 0.4, 0], 0.58);
    body.ellipsoid(at(0.301, 0.89, -0.04), [0.08, 0.079, 0.082], back, boot, 7);
    body.sweep(
      [row(0.305, 0.884, -0.04, 0.067), row(0.287, 0.836, 0.108, 0.075), row(0.203, 0.747, 0.315, 0.052)],
      7,
      hide,
      t => [back, core, t]
    );
    body.ellipsoid(at(0.204, 0.746, 0.323), [0.054, 0.065, 0.084], core, boot, 7);
    for (let j = 0; j < 3; j++) {
      const y = 0.748 + 0.036 * j,
        z = 0.302 - 0.073 * j,
        x = 0.209 + 0.028 * j;
      body.sweep(
        [row(x, y, z, 0.084, 0.08), row(x + 0.014, y + 0.016, z - 0.023, 0.083, 0.081)],
        7,
        j === 2 ? bronze : boot,
        t => [core, back, 0.08 + j * 0.15]
      );
      body.sweep(
        [
          row(0.187 + j * 0.017, 0.771, 0.327, 0.014),
          row(0.195 + j * 0.017, 0.736, 0.376, 0.015),
          row(0.198 + j * 0.017, 0.698, 0.357, 0.01)
        ],
        5,
        hide,
        core
      );
    }
    body.sweep(
      [
        row(0.148, 0.58, 0.224, 0.036),
        row(0.195, 0.725, 0.317, 0.026),
        row(0.249, 0.694, 0.34, 0.019),
        row(0.435, 0.419, 0.593, 0.02),
        row(0.586, 0.218, 0.862, 0.021)
      ],
      5,
      bronze,
      core
    );
    body.ellipsoid(at(0.063, 1.382, 0.239), [0.059, 0.022, 0.024], head, 0x0d1112, 7, [0, s * 0.29, s * 0.164]);
    body.sweep(
      [
        row(0.016, 1.394, 0.252, 0.012),
        row(0.074, 1.426, 0.233, 0.018),
        row(0.124, 1.416, 0.157, 0.02),
        row(0.133, 1.385, 0.078, 0.014)
      ],
      5,
      brass,
      head
    );
    body.ellipsoid(at(0.13, 1.37, 0.09), [0.027, 0.054, 0.048], head, bronze, 6);
    body.ellipsoid(at(0.15, 1.37, 0.096), [0.017, 0.033, 0.034], head, cloth, 6);
    for (let i = 0; i < 3; i++) {
      body.sweep(
        [
          row(0.041, 1.296 + 0.021 * i, 0.263, 0.006),
          row(0.078, 1.317 + 0.018 * i, 0.249, 0.006),
          row(0.115, 1.336 + 0.014 * i, 0.217, 0.004)
        ],
        5,
        i === 2 ? bronze : scale,
        head
      );
      body.sweep(
        [
          row(0.119, 1.371 + 0.014 * i, 0.112, 0.017),
          row(0.161, 1.398 + 0.021 * i, 0.021, 0.021),
          row(0.178, 1.432 + 0.032 * i, -0.066 - 0.031 * i, 0.002)
        ],
        5,
        i === 2 ? brass : bronze,
        head
      );
    }
    body.sweep(
      [
        row(0.096, 1.222, 0.013, 0.062, 0.03),
        row(0.095, 1.216, -0.17, 0.064, 0.023),
        row(0.129, 1.189, -0.413, 0.052, 0.017),
        row(0.192, 1.221, -0.679 + s * 0.073, 0.043, 0.015),
        row(0.235, 1.154, -0.907 + s * 0.11, 0.005, 0.002)
      ],
      5,
      wrap,
      t => [back, scarf, ease(t * 2.3)]
    );
  }
}
