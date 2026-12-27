import { Data3DTexture, DataTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three';

import { sunlight } from './light';

export const shadowSpan = 3200;

// Walk from the sunlit end of each column. The highest point above the
// incoming ray is the local shadow ceiling. A single lookup in the fog
// pass then covers every ridge between the sample and the light.
export function ridgeShadows(elevation: (x: number, z: number) => number, size = 320) {
  const pixels = new Uint8Array(size * size);
  const step = shadowSpan / size;
  const length = Math.hypot(sunlight.x, sunlight.z);
  const dx = sunlight.x / length, dz = sunlight.z / length;
  const fall = step * sunlight.y / length;
  for (let column = 0; column < size; column++) {
    const across = (column + 0.5) * step - shadowSpan / 2;
    let ceiling = -320;
    for (let row = size - 1; row >= 0; row--) {
      const along = (row + 0.5) * step - shadowSpan / 2;
      const x = along * dx - across * dz, z = along * dz + across * dx;
      const y = Math.max(Math.abs(x), Math.abs(z)) < 1370 ? elevation(x, z) : -320;
      ceiling = Math.max(y, ceiling - fall);
      pixels[row * size + column] = Math.max(0, Math.min(255, Math.round((ceiling + 320) / 4)));
    }
  }
  const map = new DataTexture(pixels, size, size, RedFormat);
  map.name = 'Height of the mountain shadow';
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

// A small tile of periodic, band-limited noise. Both the surface and
// interior move in world coordinates and require no downloaded volume.
export function vaporField() {
  const side = 64;
  const body = new Float32Array(side ** 3);
  let seed = 1729;
  const weight = [1.12, .71, .42, .226, .12];
  for (let octave = 0; octave < weight.length; octave++) {
    const n = 4 << octave;
    const samples = new Float32Array(n ** 3);
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = (seed / 4294967296 - 0.5) * weight[octave];
    }
    const blend = Float32Array.from({ length: side }, (_, i) => {
      const p = (i * n / side) % 1;
      return p * p * (3 - 2 * p);
    });
    const grid = Uint8Array.from({ length: side }, (_, i) => Math.floor(i * n / side));
    let at = 0;
    for (let z = 0; z < side; z++) {
      const w = blend[z], k = grid[z], a = k * n * n, b = ((k + 1) % n) * n * n;
      for (let y = 0; y < side; y++) {
        const v = blend[y], j = grid[y], c = j * n, d = ((j + 1) % n) * n;
        for (let x = 0; x < side; x++) {
          const u = blend[x], i = grid[x], r = (i + 1) % n;
          const lo = (samples[a+c+i]*(1-u)+samples[a+c+r]*u)*(1-v) +
            (samples[a+d+i]*(1-u)+samples[a+d+r]*u)*v;
          const hi = (samples[b+c+i]*(1-u)+samples[b+c+r]*u)*(1-v) +
            (samples[b+d+i]*(1-u)+samples[b+d+r]*u)*v;
          body[at++] += lo * (1-w) + hi * w;
        }
      }
    }
  }
  const data = Uint8Array.from(body, t => Math.max(0, Math.min(255, Math.round(127.5 + t * 189))));
  const map = new Data3DTexture(data, side, side, side);
  map.name = 'Valley cloud density';
  map.format = RedFormat;
  map.minFilter = map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = map.wrapR = RepeatWrapping;
  map.needsUpdate = true;
  return map;
}
