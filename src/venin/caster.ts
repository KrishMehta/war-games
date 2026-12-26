import * as T from 'three';

import { Armature, Shell, type Point3, type Ring, type Weight } from '../drake/loft';
import { V } from '../scene/kit';
import { ease, TAU } from '../sim/course';

const black = 0x180f13,
  coal = 0x2b1920,
  hide = 0x513126,
  cloak = 0x87341e,
  copper = 0xbc6336,
  rust = 0x532020,
  trim = 0xe39e62;
const ash = 0xa77b6b,
  sallow = 0x7d5549,
  shadow = 0x412622;
const ember = new T.Color(1.84, 0.021, 0.007),
  blaze = new T.Color(4.81, 0.067, 0.027);
const sides = [-1, 1];
const axis = V(0, 0, 1);

function sculpt() {
  const art = new Armature(),
    shell = new Shell();
  const root = art.add([0, 0, 0], -1, 'Boots');
  const spine = art.add([0, 1.031, 0.008], root, 'Spine');
  const hood = art.add([0, 1.642, 0.061], spine, 'Hood');
  const mantle = art.add([0, 1.467, -0.14], spine, 'Mantle');
  const hem = art.add([0, 0.879, -0.469], mantle, 'Hem');
  const arms = sides.map(s => {
    const shoulder = art.add([0.232 * s, 1.501, 0.02], spine, 'Shoulder');
    const elbow = art.add([0.519 * s, 1.321, 0.179], shoulder, 'Elbow');
    const palm = art.add([0.749 * s, 1.541, 0.351], elbow, 'Palm');
    return { s, shoulder, elbow, palm };
  });
  const rings = (rows: Ring[], bone: Weight, colour: number, detail = 10) =>
    shell.sweep(rows, detail, colour, bone, { axis, shape: 0.87 });
  rings(
    [
      [0, 0.639, 0.04, 0.247, 0.195],
      [0, 0.838, 0.009, 0.229, 0.182],
      [0, 1.054, 0, 0.185, 0.134]
    ],
    root,
    coal
  );
  rings(
    [
      [0, 1.017, 0.002, 0.174, 0.14],
      [0, 1.179, 0.021, 0.196, 0.127],
      [0, 1.378, 0.024, 0.232, 0.153],
      [0, 1.511, 0.015, 0.268, 0.134],
      [0, 1.611, 0.016, 0.117, 0.093]
    ],
    spine,
    coal
  );
  rings(
    [
      [0, 1.019, 0.011, 0.201, 0.151],
      [0, 1.126, 0.015, 0.21, 0.151]
    ],
    spine,
    hide
  );
  rings(
    [
      [0, 1.087, 0.014, 0.21, 0.161],
      [0, 1.113, 0.014, 0.214, 0.161]
    ],
    spine,
    copper
  );
  shell.ellipsoid([0, 1.074, 0.166], [0.072, 0.051, 0.019], spine, copper, 8, [0, 0, 0], 0.51);
  shell.ellipsoid([0, 1.074, 0.181], [0.042, 0.027, 0.013], spine, coal, 7, [0, 0, 0], 0.64);
  // Heavy split coat. The leading boot is outside the slit in the skirt.
  for (const { s, shoulder, elbow, palm } of arms) {
    const pt = (x: number, y: number, z: number): Point3 => [s * x, y, z];
    const row = (x: number, y: number, z: number, r: number, d = r): Ring => [...pt(x, y, z), r, d];
    const f = s * 0.153;
    rings(
      [row(0.138, 0.832, f * 0.53, 0.121), row(0.196, 0.598, f, 0.104), row(0.216, 0.433, f, 0.079)],
      root,
      coal,
      8
    );
    rings([row(0.212, 0.469, f, 0.093), row(0.218, 0.329, f, 0.084), row(0.242, 0.101, f, 0.069)], root, hide, 8);
    rings([row(0.221, 0.414, f, 0.094), row(0.223, 0.395, f, 0.092)], root, copper, 7);
    shell.ellipsoid(pt(0.249, 0.073, f + 0.046), [0.087, 0.073, 0.16], root, black, 8, [0.09, s * 0.179, 0], 0.69);
    for (let i = 0; i <= 8; i++) {
      const v = i / 8;
      for (let j = 0; j <= 12; j++) {
        const u = j / 12,
          phi = 0.056 + u * 3.095 + v * 0.354 * (1 - u);
        const fold = Math.cos(u * 26 + v * 1.7) * (0.012 + 0.046 * v);
        const w = 0.184 + 0.224 * v + fold;
        const p = V(
          s * w * Math.sin(phi),
          1.083 - v * (0.869 - 0.155 * Math.cos(phi) + fold),
          0.013 + Math.cos(phi) * (0.149 + 0.17 * v + fold) - v * v * 0.117
        );
        const c = j === 0 || i === 8 ? copper : j < 4 ? rust : coal;
        const ix = shell.add(p, c, [spine, root, ease(v * 5.7)], u, v);
        if (i && j) shell.quad(ix - 14, ix - 1, ix, ix - 13);
      }
    }
    for (let i = 0; i <= 10; i++) {
      const v = i / 10;
      for (let j = 0; j <= 5; j++) {
        const f = j / 5;
        const ripple = Math.sin(f * 9.234 - v * 5.219) * (0.017 + 0.044 * v);
        const p = V(
          s * (0.087 + 0.157 * f + 0.523 * v * v) + 0.193 * v * v,
          1.562 - 0.052 * f - v * (1.437 - 0.194 * f + 0.067 * s),
          0.197 - 0.166 * f - 0.992 * v * v + ripple
        );
        const c = j === 0 || i === 9 ? copper : j === 1 ? rust : cloak;
        const ix = shell.add(p, c, [spine, mantle, ease(v * 1.653)], f, v);
        if (i && j) shell.quad(ix - 7, ix - 1, ix, ix - 6);
      }
    }
    rings(
      [
        row(0.047, 1.122, 0.154, 0.017),
        row(0.141, 1.32, 0.163, 0.032),
        row(0.208, 1.527, 0.101, 0.048),
        row(0.218, 1.561, -0.051, 0.026)
      ],
      spine,
      cloak,
      6
    );
    shell.sweep(
      [row(0.032, 1.124, 0.167, 0.006), row(0.137, 1.346, 0.19, 0.011), row(0.192, 1.522, 0.136, 0.014)],
      5,
      trim,
      spine
    );
    shell.ellipsoid(pt(0.257, 1.482, 0.044), [0.146, 0.135, 0.167], shoulder, rust, 9, [0.29, 0, -s * 0.435]);
    shell.sweep(
      [
        row(0.21, 1.503, 0.017, 0.123),
        row(0.316, 1.439, 0.073, 0.137),
        row(0.43, 1.382, 0.122, 0.106),
        row(0.535, 1.316, 0.178, 0.086)
      ],
      9,
      coal,
      shoulder
    );
    for (let i = 0; i < 3; i++) {
      const d = i * 0.057;
      shell.sweep(
        [
          row(0.183 + d, 1.58 - d * 0.323, 0.084, 0.072, 0.023),
          row(0.276 + d, 1.586 - d * 0.591, 0.05, 0.162, 0.054),
          row(0.347 + d, 1.633 - d * 0.789, -0.035, 0.081, 0.029),
          row(0.413 + d, 1.693 - d * 0.997, -0.106, 0.005)
        ],
        7,
        (t, a) => (t > 0.62 ? copper : Math.cos(a) > 0.256 ? cloak : rust),
        shoulder,
        { shape: 0.69 }
      );
    }
    shell.ellipsoid(pt(0.517, 1.323, 0.178), [0.099, 0.098, 0.095], elbow, coal, 8);
    shell.sweep(
      [
        row(0.51, 1.319, 0.171, 0.109),
        row(0.568, 1.355, 0.234, 0.116),
        row(0.636, 1.421, 0.289, 0.079),
        row(0.728, 1.522, 0.352, 0.049)
      ],
      9,
      (t, a) => (t < 0.4 ? rust : hide),
      elbow
    );
    for (let i = 0; i < 3; i++) {
      const d = 0.039 * i,
        r = 0.108 - 0.013 * i;
      shell.sweep(
        [row(0.621 + d, 1.407 + d, 0.271 + d * 0.692, r), row(0.631 + d, 1.418 + d, 0.282 + d * 0.692, r)],
        7,
        i === 1 ? cloak : trim,
        elbow
      );
    }
    shell.ellipsoid(pt(0.754, 1.553, 0.352), [0.067, 0.073, 0.046], palm, sallow, 8, [-0.248, 0, -s * 0.24]);
    shell.ellipsoid(pt(0.752, 1.561, 0.393), [0.033, 0.031, 0.011], palm, blaze, 7);
    for (let j = 0; j < 5; j++) {
      const f = j / 4,
        x = 0.697 + 0.104 * f,
        y = 1.604 + 0.015 * Math.sin(f * Math.PI);
      const h = j ? 0.085 + 0.025 * Math.sin(f * Math.PI) : 0.057;
      shell.sweep(
        [
          row(x, y, 0.352, 0.017),
          row(x + (f - 0.5) * 0.045, y + h * 0.61, 0.373, 0.014),
          row(x + (f - 0.5) * 0.059, y + h, 0.412, 0.008),
          row(x + (f - 0.5) * 0.039, y + h - 0.013, 0.43, 0.003)
        ],
        5,
        t => (t > 0.64 ? black : ash),
        palm
      );
    }
    shell.sweep(
      [row(0.718, 1.519, 0.386, 0.006), row(0.754, 1.554, 0.393, 0.008), row(0.796, 1.612, 0.359, 0.003)],
      5,
      ember,
      palm
    );
  }
  // One continuous, wind-lifted cloak. An offset wave in the hem creates
  // unequal lengths of fabric instead of a perfectly straight edge.
  const shade = new T.Color(),
    low = new T.Color(rust),
    high = new T.Color(copper);
  for (let i = 0; i <= 14; i++) {
    const v = i / 14;
    for (let j = 0; j <= 34; j++) {
      const u = j / 34,
        f = u * 2 - 1;
      const ripple = Math.sin(u * 37.699 + v * 2.37) * (0.032 + 0.056 * v);
      const fray = 0.114 * Math.sin(j * 17) + 0.061 * Math.cos(j * 5);
      const p = V(
        f * (0.266 + v * 0.546) + 0.347 * v * v,
        1.632 - 0.105 * Math.abs(f) - v * (1.41 - 0.307 * f * f - v ** 4 * fray),
        -0.157 - 0.298 * v - 0.739 * v * v + 0.301 * f * f + ripple
      );
      const weight: Weight = v < 0.45 ? [spine, mantle, ease(v * 3.2)] : [mantle, hem, ease((v - 0.45) * 2.12)];
      shade.copy(low).lerp(high, 0.273 + 0.152 * Math.sin(u * 37.699) + 0.11 * Math.cos(v * 7.7 + u * 29));
      if (i === 13 || j === 1 || j === 33) shade.set(copper);
      if (i === 14 || j === 0 || j === 34) shade.set(rust);
      const ix = shell.add(p, shade, weight, u, v);
      if (i && j) shell.quad(ix - 36, ix - 1, ix, ix - 35);
    }
  }
  // The hood turns inward around a shadowed face. Sculpt the lip separately
  // from the cheekbones so the red eye marks remain legible from the air.
  rings(
    [
      [0, 1.54, 0.014, 0.281, 0.193],
      [0, 1.616, 0.019, 0.237, 0.187],
      [0, 1.698, 0.011, 0.211, 0.168]
    ],
    spine,
    rust,
    14
  );
  rings(
    [
      [0, 1.561, 0.021, 0.28, 0.21],
      [0, 1.586, 0.021, 0.263, 0.203]
    ],
    spine,
    copper,
    14
  );
  shell.ellipsoid([0, 1.541, 0.236], [0.054, 0.079, 0.024], spine, trim, 8, [0, 0, 0], 0.795);
  shell.ellipsoid([0, 1.548, 0.25], [0.03, 0.052, 0.018], spine, ember, 7);
  for (let i = 0; i < 4; i++) {
    const y = 1.218 + 0.054 * i;
    shell.sweep(
      [
        [-0.13, y + 0.053, 0.166, 0.009],
        [0, y, 0.201, 0.012],
        [0.13, y + 0.053, 0.166, 0.009]
      ],
      5,
      i % 2 ? hide : copper,
      spine,
      { sub: 2 }
    );
  }
  shell.ellipsoid([0, 1.803, -0.007], [0.185, 0.212, 0.202], hood, black, 12);
  const profile = [
    [0.024, 0.056, -0.243],
    [0.143, 0.168, -0.17],
    [0.222, 0.23, -0.051],
    [0.217, 0.248, 0.068],
    [0.179, 0.204, 0.171],
    [0.168, 0.19, 0.186],
    [0.146, 0.171, 0.168],
    [0.139, 0.158, 0.126]
  ];
  for (let i = 0; i < profile.length; i++) {
    const [w, h, z] = profile[i];
    for (let j = 0; j <= 24; j++) {
      const u = j / 24,
        phi = TAU * u,
        up = Math.cos(phi);
      const peak = Math.max(0, up) ** 8;
      const crease = Math.sin(phi * 9 + i * 0.371) * 0.011 * ease((7 - i) * 0.63);
      const p = V(
        (w + crease) * Math.sin(phi),
        1.788 + (h + crease) * up + 0.049 * peak,
        0.012 + z + (0.098 * up + 0.087 * peak) * ease((i - 2) / 3)
      );
      const c = i === 5 ? copper : i === 4 ? cloak : i > 5 ? black : Math.sin(phi * 4) > 0.68 ? rust : cloak;
      const ix = shell.add(p, c, hood, u, i / 7);
      if (i && j) shell.quad(ix - 26, ix - 1, ix, ix - 25);
    }
  }
  const inside = shell.add(V(0, 1.784, 0.054), black, hood, 0.5, 0.5);
  for (let i = 0; i < 24; i++) shell.triangle(inside, inside - 25 + i, inside - 24 + i);
  shell.ellipsoid([0, 1.773, 0.136], [0.109, 0.151, 0.117], hood, shadow, 16, [-0.156, 0, 0], 0.877);
  rings(
    [
      [0, 1.695, 0.149, 0.068, 0.079],
      [0, 1.732, 0.155, 0.085, 0.09],
      [0, 1.769, 0.151, 0.103, 0.101],
      [0, 1.798, 0.149, 0.107, 0.087],
      [0, 1.821, 0.145, 0.105, 0.093],
      [0, 1.874, 0.115, 0.092, 0.098],
      [0, 1.916, 0.08, 0.044, 0.053]
    ],
    hood,
    sallow,
    12
  );
  shell.ellipsoid([0, 1.858, 0.152], [0.109, 0.066, 0.068], hood, shadow, 12);
  shell.sweep(
    [
      [-0.115, 1.819, 0.135, 0.012],
      [-0.073, 1.856, 0.214, 0.021],
      [0, 1.868, 0.23, 0.023],
      [0.072, 1.857, 0.216, 0.021],
      [0.115, 1.813, 0.139, 0.011]
    ],
    8,
    coal,
    hood,
    { sub: 2 }
  );
  shell.ellipsoid([0, 1.859, 0.237], [0.018, 0.027, 0.009], hood, copper, 7, [0, 0, 0], 1.65);
  shell.sweep(
    [
      [0, 1.853, 0.224, 0.004],
      [0, 1.791, 0.242, 0.012],
      [0, 1.758, 0.271, 0.018],
      [0, 1.747, 0.251, 0.015],
      [0, 1.749, 0.236, 0.006]
    ],
    8,
    (t, a) => (t > 0.66 ? shadow : Math.sin(a) > 0.63 ? ash : sallow),
    hood,
    { sub: 2 }
  );

  rings(
    [
      [0, 1.598, 0.095, 0.19, 0.138],
      [0, 1.66, 0.106, 0.167, 0.162],
      [0, 1.711, 0.13, 0.12, 0.133],
      [0, 1.761, 0.148, 0.108, 0.122]
    ],
    hood,
    coal,
    14
  );
  for (let i = 0; i < 3; i++) {
    const y = 1.671 + i * 0.032;
    shell.sweep(
      [
        [-0.147, y - 0.018, 0.131, 0.014, 0.017],
        [-0.098, y - 0.009, 0.231, 0.016, 0.029],
        [0.008, y, 0.261, 0.018, 0.028],
        [0.077, y + 0.011, 0.246, 0.016, 0.031],
        [0.132, y + 0.018, 0.174, 0.014, 0.018]
      ],
      8,
      (t, a) => (Math.cos(a) > 0.59 ? hide : coal),
      hood,
      { sub: 2 }
    );
  }
  for (const s of sides) {
    const row = (x: number, y: number, z: number, r: number): Ring => [s * x, y, z, r];
    shell.ellipsoid([s * 0.058, 1.782, 0.226], [0.042, 0.034, 0.012], hood, sallow, 9, [0, s * 0.42, s * 0.217]);
    shell.ellipsoid([s * 0.056, 1.796, 0.231], [0.044, 0.023, 0.015], hood, black, 9, [0, s * 0.419, s * 0.141]);
    shell.ellipsoid([s * 0.051, 1.795, 0.246], [0.026, 0.009, 0.006], hood, ember, 10, [0, s * 0.374, s * 0.173]);
    shell.ellipsoid([s * 0.051, 1.795, 0.25], [0.011, 0.009, 0.004], hood, blaze, 9, [0, s * 0.374, s * 0.173]);
    shell.ellipsoid([s * 0.051, 1.795, 0.254], [0.005, 0.007, 0.003], hood, black, 7);
    shell.sweep(
      [row(0.019, 1.809, 0.243, 0.004), row(0.059, 1.811, 0.247, 0.006), row(0.094, 1.815, 0.214, 0.001)],
      6,
      sallow,
      hood
    );
    shell.sweep(
      [row(0.019, 1.793, 0.238, 0.003), row(0.053, 1.778, 0.244, 0.004), row(0.091, 1.797, 0.22, 0.001)],
      6,
      shadow,
      hood
    );
    shell.sweep(
      [row(0.015, 1.813, 0.237, 0.005), row(0.057, 1.827, 0.24, 0.008), row(0.102, 1.834, 0.192, 0.002)],
      6,
      black,
      hood,
      { sub: 2 }
    );
    shell.sweep(
      [
        row(0.051, 1.792, 0.25, 0.003),
        row(0.061, 1.773, 0.244, 0.002),
        row(0.056, 1.762, 0.248, 0.002),
        row(0.067, 1.743, 0.233, 0.001)
      ],
      5,
      ember,
      hood
    );
    shell.sweep(
      [row(0.069, 1.803, 0.241, 0.002), row(0.084, 1.816, 0.217, 0.003), row(0.101, 1.841, 0.176, 0.001)],
      5,
      ember,
      hood
    );
    shell.sweep(
      [row(0.162, 1.663, 0.061, 0.032), row(0.196, 1.575, 0.155, 0.036), row(0.062, 1.547, 0.224, 0.016)],
      7,
      copper,
      spine
    );
  }
  art.bones[0].updateMatrixWorld(true);
  const skeleton = new T.Skeleton(art.bones);
  const mesh = shell.mesh(
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.58, metalness: 0.11 }),
    skeleton,
    false
  );
  return { mesh, art, hood, spine, mantle, hem, arms };
}

function dress(mat: T.MeshStandardMaterial, death: T.Uniform<number>) {
  mat.customProgramCacheKey = () => 'venin-mantle';
  mat.onBeforeCompile = shader => {
    shader.uniforms.ashAge = death;
    const vary = 'varying vec3 cloth;\n';
    shader.vertexShader =
      vary + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncloth=position;');
    shader.fragmentShader =
      vary +
      'uniform float ashAge;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 weave = vec3(dot(cloth,vec3(1.,.37,.56)),dot(cloth,vec3(.23,1.,-.5)),cloth.z);
      float grain = sin(weave.x*126.3)*cos(weave.y*92.1+weave.z*39.1);
      float soot = sin(weave.x*21.4+grain*.68)*sin(weave.y*31.8-weave.z*8.7);
      float life = cloth.y*.29+.15*soot+.09*grain+.277;
      if(ashAge>=0.&&life<ashAge) discard;
      float rim = pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.);
      float brass=smoothstep(.31,.74,vColor.r)*(1.-smoothstep(.83,1.1,vColor.r));
      float sparkle=max(0.,dot(normal,normalize(mat3(viewMatrix)*vec3(.18,.83,-.35))));
      outgoingLight *= .87+(.18*grain+.244*soot)/(1.+60.*fwidth(cloth.y));
      outgoingLight += brass*(.134+.96*pow(sparkle,4.))*vec3(.796,.457,.111);
      outgoingLight += vec3(.479,.043,.011)*rim+vec3(.067,.012,.007)*(1.-smoothstep(.11,1.48,cloth.y));
      outgoingLight += vec3(1.,.024,.007)*max(0.,vColor.r-1.);
      if(ashAge>=0.) outgoingLight+=vec3(3.31,.071,.017)*(1.-smoothstep(.0,.15,life-ashAge));
      #include <opaque_fragment>
    `
      );
  };
}

export function casters() {
  const { mesh, art, hood, spine, mantle, hem, arms } = sculpt();
  const parents = art.bones.map(b => art.bones.indexOf(b.parent as T.Bone));
  return (id: number) => {
    const group = new T.Group();
    group.name = 'Venin ' + id;
    const bones = art.bones.map(b => b.clone(false));
    for (let i = 1; i < bones.length; i++) bones[parents[i]].add(bones[i]);
    const material = (mesh.material as T.MeshStandardMaterial).clone();
    const ash = new T.Uniform(-1);
    dress(material, ash);
    const skin = new T.SkinnedMesh(mesh.geometry, material);
    skin.bind(new T.Skeleton(bones, mesh.skeleton.boneInverses), new T.Matrix4());
    skin.boundingSphere = new T.Sphere(V(0, 1, 0), 2.31);
    group.add(bones[0], skin);
    const hands = [V(), V()];
    function pose(t: number, age: number, selected: boolean, reduced: boolean, look: number, elevation: number) {
      const dead = age >= 0;
      group.visible = age < 0.73;
      if (!group.visible) return;
      ash.value = dead ? age * 1.64 : -1;
      const flicker = reduced ? 0.37 : 1;
      const slump = dead ? ease(age * 2.63) : 0;
      const wind = flicker * Math.sin(t * 3.37 + id * 1.816);
      const pulse = flicker * Math.sin(t * 1.96 + id * 1.92);
      bones[spine].rotation.set(-0.04 - 0.09 * slump + 0.039 * pulse, 0.133 * pulse + 0.428 * look, 0.038 * wind);
      bones[hood].rotation.set(
        -0.04 - 0.043 * pulse - 0.49 * slump - 0.482 * elevation,
        0.068 * wind + 0.778 * look,
        0.083 * slump - 0.031 * look
      );
      bones[mantle].rotation.set(0.152 * wind, 0.137 * pulse, -0.079 * wind);
      bones[hem].rotation.set(0.264 * wind + 0.147, 0.189 * flicker * Math.sin(t * 4.19 + id), 0.071 * wind);
      for (let i = 0; i < 2; i++) {
        const { s, shoulder, elbow, palm } = arms[i];
        const lift = (selected ? 0.147 : 0) + 0.244 * s * pulse + 0.079 * wind;
        bones[shoulder].rotation.set(-0.187 * s * pulse, -s * 0.186, s * (lift + 0.551 * slump));
        bones[elbow].rotation.set(
          0.174 * s * wind,
          -s * (0.128 + 0.119 * pulse),
          s * (0.172 * s * pulse - 0.249 * slump)
        );
        bones[palm].rotation.set(0.197 * s * wind, 0.117 * pulse, 0.223 * wind);
        bones[palm].localToWorld(hands[i].set(0, 0.132, 0.042));
      }
    }
    return { group, skin, hands, pose };
  };
}
