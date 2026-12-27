import * as T from 'three';

import { random } from '../scene/kit';
import { clamp, ease, mix, TAU } from '../sim/course';

type Finish = 'feather' | 'pelt' | 'scale' | 'web';

// Low-frequency pigment and higher-frequency relief use the same repeating
// field. Mipmaps keep the fine fibres from sparkling at combat distances.
function grainField() {
  const dice = random(9021);
  const samples = Float32Array.from({ length: 16384 }, () => dice() - 0.5);
  return (u: number, v: number, w: number, h: number) => {
    const x = u * w,
      y = v * h;
    const i = Math.floor(x),
      j = Math.floor(y);
    const a = (w + i) % w,
      b = (a + 1) % w,
      c = ((h + j) % h) * 128,
      d = ((((h + j) % h) + 1) % h) * 128;
    const f = ease(x - i);
    return mix(mix(samples[c + a], samples[c + b], f), mix(samples[d + a], samples[d + b], f), ease(y - j));
  };
}

// Split a vessel into narrow branches where the web meets each finger.
// The same mask modulates relief, transmission and the wyvern's blue fire.
// Its mip levels keep a distant animal legible without sparkling lines.
function vessels(u: number, v: number, wash: number) {
  const flow = u + 0.016 * wash + 0.013 * Math.sin(v * 31 + wash);
  const fork = flow - 0.189 * v - 0.53 * Math.max(0, v - 0.357);
  const branch = fork + 0.319 * Math.max(0, v - 0.601);
  const vein = 1 - flow - 0.213 * v - 0.308 * Math.max(0, v - 0.49);
  const thread = vein + 0.398 * Math.max(0, v - 0.662);
  const d = Math.min(Math.abs(fork), Math.abs(branch) * 1.84, Math.abs(vein), Math.abs(thread) * 1.73);
  const wide = 0.016 - 0.011 * v;
  const core = 1 - ease(d / wide);
  const halo = 1 - ease(d / (wide * 4.97));
  const root = (1 - ease(v * 2.44)) * (1 - ease(Math.min(u, 1 - u) * 3.2));
  return clamp(0.73 * core + 0.33 * halo + 0.37 * root) * ease((0.981 - v) * 3.71);
}

// Relief is part of the rest mesh. In particular the rachis runs down the
// centre of each flight feather and cannot slide off it when the wrist bends.
function detail(kind: Finish) {
  const n = kind === 'feather' || kind === 'web' ? 256 : 128,
    count = n * n,
    grain = random(4567),
    noise = grainField(),
    height = new Float32Array(count),
    normal = new Uint8Array(4 * count),
    colour = new Uint8Array(4 * count);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n,
        i = n * y + x;
      const fleck = grain() - 0.5;
      const wash = noise(u, v, 7, 12) + 0.53 * noise(u, v, 17, 24) + 0.22 * noise(u, v, 47, 53);
      let h, light;
      let alpha = 255;
      if (kind === 'feather') {
        const across = Math.abs(u * 2 - 1);
        const sweep = v - 0.119 * across - 0.028 * across * across + 0.015 * wash;
        const barb = Math.cos(TAU * (sweep * 56 + fleck * 0.176));
        const shaft = 1 - clamp(across * (17 + 18 * v));
        const fibre = noise(0, sweep, 1, 96);
        h = 1.85 * shaft + 0.31 * barb + fleck * 0.29 + fibre * 0.3;
        const band = ease((0.098 - Math.abs(0.68 - v + wash * 0.09)) * 11);
        light =
          0.62 + 0.38 * shaft + 0.103 * barb + fleck * 0.17 + 0.27 * wash + 0.24 * fibre + 0.142 * across + 0.21 * band;
        const edge = ease((across - 0.493) * 1.94) * ease((v - 0.28) * 3.1);
        const fade = 0.97 - edge * 0.495;
        alpha = 255 * clamp(fade - edge * (1.54 * fibre + 0.35 * wash - 0.103 * barb));
      } else if (kind === 'scale') {
        const row = v * 15 + 0.17 * wash;
        const cell = ((u * 13 + 0.18 * wash + 0.5 * Math.floor(row) + 1) % 1) * 2 - 1;
        const edge = (row + cell * cell * 0.41 + 1) % 1;
        h = Math.sin(edge * Math.PI) * (1 - 0.48 * cell * cell) + 0.17 * fleck;
        light = 0.48 + 0.34 * h + fleck * 0.23 + 0.31 * wash;
      } else if (kind === 'web') {
        const fold = noise(u, v, 9, 3) * 0.032 + 0.019 * wash;
        const ribs = noise(u + fold, v, 58, 9);
        const vein = 1 - ease((Math.abs(noise(u + 0.018 * wash, v, 8, 6)) - 0.007) * 24);
        const thread = 1 - ease((Math.abs(noise(u + fold, v, 19, 14)) - 0.013) * 32);
        const flow = vessels(u, v, wash);
        h = ribs * 0.61 + 0.28 * vein + 0.19 * thread + 0.21 * fleck + 0.14 * wash + 0.68 * flow;
        light = 0.78 + 0.17 * ribs - 0.211 * vein - 0.14 * thread + 0.22 * fleck + 0.38 * wash - 0.49 * flow;
        alpha = 255 * flow;
      } else {
        const lock = noise(u + 0.016 * wash, v, 112, 19);
        h = 0.69 * lock + 0.47 * fleck + 0.27 * wash;
        light = 0.73 + 0.41 * lock + 0.24 * fleck + 0.43 * wash;
      }
      height[i] = h;
      const a = 255 * clamp(light);
      colour.set([a, a, a, alpha], 4 * i);
    }
  }
  const dir = new T.Vector3();
  const get = (x: number, y: number) => height[((n + y) % n) * n + ((n + x) % n)];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      dir.set(get(x - 1, y) - get(x + 1, y), get(x, y - 1) - get(x, y + 1), 1).normalize();
      normal.set([127.5 + dir.x * 127.5, 127.5 + dir.y * 127.5, 127.5 + dir.z * 127.5, 255], 4 * (n * y + x));
    }
  }
  const tile = (data: Uint8Array) => {
    const texture = new T.DataTexture(data, n, n);
    texture.magFilter = T.LinearFilter;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.wrapS = texture.wrapT = kind === 'feather' || kind === 'web' ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
  };
  return { map: tile(colour), normalMap: tile(normal) };
}

const billAndEyes = `
  // The hooked bill, eye and talons share a draw with the lion coat.
  // Keep the soft fur out of those smooth, hard surfaces.
  float bill = smoothstep(2.171, 2.306, rest.z) * (1. - smoothstep(.546, .679, rest.y));
  vec3 socket = vec3(abs(rest.x), rest.yz) - vec3(.32,.53,2.17);
  float iris = 1. - smoothstep(.083, .124, length(socket * vec3(1.,1.51,1.)));
  float hard = max(max(bill, iris), 1. - smoothstep(-.911, -.699, rest.y));
  roughnessFactor = mix(roughnessFactor, .496 - .252 * iris, hard);
  diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * (.76 + .16 * grain), hard);
  // The brow shades the upper iris, above an illuminated amber crescent.
  diffuseColor.rgb *= 1. - .736 * iris * smoothstep(-.04, .035, socket.y);
`;

const coldFire = `
  // A shared colour with the eye and throat goes black when the bond
  // breaks. Broad light under the skin survives at a distance.
  float across = min(vMapUv.x, 1. - vMapUv.x);
  float joint = 1. - smoothstep(.05, .48, vMapUv.y);
  float spar = 1. - smoothstep(.001, .12, across);
  float pulse = sampledDiffuseColor.a * (.423 + .96 * joint);
  pulse += (.074 + .224 * joint) * spar + .078 * joint;
  float throat = smoothstep(.12, 2.27, abs(rest.x));
  totalEmissiveRadiance *= vec3(.027,.394,1.224) * pulse * throat;
`;

const transmission = `
  #if NUM_DIR_LIGHTS > 0
    vec3 key = directionalLights[0].direction;
    float back = saturate(-dot(nonPerturbedNormal, key));
    float forward = pow2(saturate(-dot(key, geometryViewDir)));
    vec3 scatter = directionalLights[0].color * (.064 + back) * (.231 + .531 * forward);
  #else
    vec3 scatter = vec3(0.);
  #endif
`;

const finish: Record<Finish, string> = {
  web: `
    float openWeb = smoothstep(.024, .129, across) * smoothstep(.026, .172, 1. - vMapUv.y);
    outgoingLight += (vec3(.012,.018,.033) + scatter * diffuseColor.rgb * vec3(.92,.86,1.17))
      * openWeb * (.51 + grain * .59);
  `,
  feather: `
    // Thin distal barbs transmit more light than the shaft or overlapping
    // root. Preserve the white plumage on the neck.
    float outer = smoothstep(.62, 2.15, abs(rest.x));
    float barbs = smoothstep(.0, .34, abs(vMapUv.x - .5));
    float vane = (.16 + .84 * outer) * (.63 + .37 * barbs) * smoothstep(.2, .91, vMapUv.y);
    outgoingLight += scatter * diffuseColor.rgb * vane * vec3(1.19,.91,.57);
    outgoingLight += vec3(.107,.081,.049) * edge * vane;
  `,
  pelt: `
    outgoingLight += vec3(.044,.033,.021) * edge * (.54 + grain * .54);
    outgoingLight += vec3(.029,.044,.051) * iris * smoothstep(.15,.82,normal.y);
  `,
  scale: `
    outgoingLight += vec3(.029,.047,.067) * edge * (.17 + grain);
  `
};

export function surface(kind: Finish) {
  const wing = kind === 'feather' || kind === 'web';
  const relief = kind === 'scale' ? 0.82 : kind === 'pelt' ? 0.48 : 0.54;
  const mat = new T.MeshStandardMaterial({
    ...detail(kind),
    vertexColors: true,
    roughness: kind === 'scale' ? 0.445 : kind === 'web' ? 0.656 : 0.72,
    metalness: kind === 'scale' ? 0.11 : 0.04,
    side: wing ? T.DoubleSide : T.FrontSide,
    alphaTest: kind === 'feather' ? 0.36 : 0,
    normalScale: new T.Vector2(relief, relief)
  });
  mat.customProgramCacheKey = () => 'resson-' + kind;
  mat.onBeforeCompile = shader => {
    const common = 'varying vec3 rest;\n';
    shader.vertexShader = common + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nrest = position;'
    );
    shader.fragmentShader = common + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        float grain = sampledDiffuseColor.g;
        roughnessFactor += .192 * (.71 - grain);
        ${kind === 'pelt' ? billAndEyes : ''}
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        ${kind === 'pelt' ? 'normal = normalize(mix(normal,nonPerturbedNormal, .86 * hard));' : ''}
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        ${kind === 'web' ? coldFire : ''}
      `)
      .replace('#include <opaque_fragment>', `
        float edge = pow2(1. - saturate(dot(nonPerturbedNormal, geometryViewDir)));
        ${wing ? transmission : ''}
        ${finish[kind]}
        #include <opaque_fragment>
      `);
  };
  return mat;
}
