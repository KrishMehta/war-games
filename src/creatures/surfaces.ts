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
        const shaft = 1 - clamp(across * (16 + 15 * v));
        const fibre = noise(0, sweep, 1, 96);
        h = 1.85 * shaft + 0.31 * barb + fleck * 0.29 + fibre * 0.3;
        const band = ease((0.098 - Math.abs(0.68 - v + wash * 0.09)) * 11);
        light =
          0.62 + 0.38 * shaft + 0.103 * barb + fleck * 0.17 + 0.27 * wash + 0.24 * fibre + 0.142 * across + 0.21 * band;
        if (across > 0.46 && v > 0.3 && fibre > 0.345 + (0.092 * (1 - across)) / 0.53) alpha = 0;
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
        h = ribs * 0.53 + 0.36 * vein + 0.16 * thread + 0.27 * fleck + 0.19 * wash;
        light = 0.76 + 0.13 * ribs - 0.29 * vein - 0.11 * thread + 0.2 * fleck + 0.32 * wash;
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
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.needsUpdate = true;
    return texture;
  };
  return { map: tile(colour), normalMap: tile(normal) };
}

export function surface(kind: Finish) {
  const wing = kind === 'feather' || kind === 'web';
  const relief = kind === 'scale' ? 0.82 : kind === 'pelt' ? 0.48 : 0.54;
  const mat = new T.MeshStandardMaterial({
    ...detail(kind),
    vertexColors: true,
    roughness: kind === 'scale' ? 0.51 : kind === 'pelt' ? 0.68 : 0.74,
    metalness: kind === 'scale' ? 0.11 : 0.04,
    side: wing ? T.DoubleSide : T.FrontSide,
    alphaTest: kind === 'feather' ? 0.45 : 0,
    normalScale: new T.Vector2(relief, relief)
  });
  if (wing) {
    const density = kind === 'web' ? '1.16' : '0.67';
    mat.customProgramCacheKey = () => 'resson-' + kind;
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'vec3 sunDir = normalize(mat3(viewMatrix)*vec3(.76,.233,-.54));\n' +
          'float through = max(0.,-dot(normal,sunDir));\n' +
          'outgoingLight += diffuseColor.rgb*vec3(1.,.79,.63)*through*' +
          density +
          ';\n' +
          '#include <opaque_fragment>'
      );
    };
  }
  return mat;
}
