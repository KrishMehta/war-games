import { DataTexture, LinearFilter, LinearMipmapLinearFilter, type InstancedBufferGeometry } from 'three';

import { beach, lake, lakeRadius } from '../sim/posts';
import { sunlight } from './light';

const extent = 2048;
const encode = (y: number) => Math.max(0, Math.min(255, Math.round((y + 300) * 0.4)));

// R and G store the two horizons seen by the river and the upland lake.
// B is contact shade, A is direct light intercepted by the needle canopy.
// All four channels share the same world coordinates and bilinear filtering.
export function canopyMap(
  axis: Float32Array,
  samples: Int16Array,
  stands: InstancedBufferGeometry[],
  quality: number
) {
  const size = quality > 1 ? 1024 : 512;
  const horizontal = Math.hypot(sunlight.x, sunlight.z);
  const dx = -sunlight.x / horizontal,
    dz = -sunlight.z / horizontal;
  const spacing = extent / size,
    stride = axis.length;
  const cells = new Uint16Array(size),
    weights = new Float32Array(size);
  const pixels = new Uint8Array(size * size * 4);
  let cell = 0;
  for (let i = 0; i < size; i++) {
    const x = (i + 0.5 - size / 2) * spacing;
    while (axis[cell + 1] < x) cell++;
    cells[i] = cell;
    weights[i] = (x - axis[cell]) / (axis[cell + 1] - axis[cell]);
  }
  for (let z = 0; z < size; z++) {
    const row = stride * cells[z],
      v = weights[z];
    const wz = (z + 0.5 - size / 2) * spacing;
    for (let x = 0; x < size; x++) {
      const a = row + cells[x],
        b = a + stride;
      const u = weights[x];
      const lo = samples[a] + (samples[a + 1] - samples[a]) * u;
      const hi = samples[b] + (samples[b + 1] - samples[b]) * u;
      const y = (lo + (hi - lo) * v) / 32;
      const k = (z * size + x) * 4;
      pixels[k] = pixels[k + 1] = encode(y);
      const wx = (x + 0.5 - size / 2) * spacing;
      if (Math.abs(wz - lake.z) < 170 && Math.abs(wx - lake.x) < 216) {
        const r = lakeRadius(wx, wz);
        if (r > 1 && r < 1.41) pixels[k + 1] = encode(Math.max(y, beach(r, y)));
      }
    }
  }
  for (const stand of stands) {
    const { root, tree } = stand.attributes;
    for (let i = 0; i < stand.instanceCount; i++) {
      const x = root.getX(i) / spacing + size / 2 - 0.5;
      const z = root.getZ(i) / spacing + size / 2 - 0.5;
      const y = root.getY(i),
        h = tree.getX(i);
      const radius = Math.max(0.93, (h * 0.31) / spacing);
      const reach = Math.ceil(radius);
      const x0 = Math.round(x),
        z0 = Math.round(z);
      if (x0 < reach || z0 < reach || x0 + reach >= size || z0 + reach >= size) continue;
      for (let j = z0 - reach; j <= z0 + reach; j++) {
        for (let l = x0 - reach; l <= x0 + reach; l++) {
          const cover = 1 - ((l - x) ** 2 + (j - z) ** 2) / (radius * radius);
          if (cover <= 0) continue;
          const k = (j * size + l) * 4;
          const tip = encode(y + h * cover * 0.92);
          pixels[k] = Math.max(pixels[k], tip);
          pixels[k + 1] = Math.max(pixels[k + 1], tip);
          pixels[k + 2] = Math.min(255, pixels[k + 2] + cover * 255);
        }
      }
      // Cast from the tip down to the last tier of branches. The low
      // afternoon sun projects each tree almost four heights downhill.
      const exposure = tree.getZ(i);
      if (exposure < 0.05) continue;
      const length = (h * horizontal) / (sunlight.y * spacing);
      for (let d = 1; d < length; d++) {
        const r = 0.6 + ((0.24 * h) / spacing) * (1 - d / length);
        const cx = x + dx * d,
          cz = z + dz * d;
        for (let j = Math.ceil(cz - r); j <= cz + r; j++) {
          if (j < 0 || j >= size) continue;
          for (let l = Math.ceil(cx - r); l <= cx + r; l++) {
            if (l < 0 || l >= size) continue;
            const k = (j * size + l) * 4 + 3;
            const cover = 1 - ((l - cx) ** 2 + (j - cz) ** 2) / (r * r);
            pixels[k] = Math.max(pixels[k], cover * exposure * 255);
          }
        }
      }
    }
  }
  const map = new DataTexture(pixels, size, size);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Project whorls of drooping branches into eight small cutouts once.
// The original needle grain still supplies the surface of every bough.
// R stores light reaching a tip, GB its horizontal direction, A coverage.
export function spruceBoughs() {
  const w = 128,
    h = 320;
  const pixels = new Uint8Array(w * h * 8 * 4);
  const depth = new Float32Array(w * h);
  let seed = 2549;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let t = 0; t < 8; t++) {
    depth.fill(-100);
    const tip = (x: number, y: number, z: number, light: number, dx: number, dz: number) => {
      const u = Math.round(x + w / 2),
        v = Math.round(y);
      if (u < 1 || u >= w - 1 || v < 0 || v >= h || z < depth[v * w + u]) return;
      depth[v * w + u] = z;
      const k = 4 * (t * w + v * w * 8 + u);
      pixels[k] = 255 * Math.min(1, light);
      pixels[k + 1] = 127 + dx * 126;
      pixels[k + 2] = 127 + dz * 126;
      pixels[k + 3] = 255;
    };
    for (let y = 0; y < 318; y++) {
      const r = 2.2 * (1 - y / h);
      for (let x = -Math.floor(r); x <= r; x++) tip(x, y, 0, 0.23, 0, 0.9);
    }
    const tiers = 23 + (t % 3) * 3;
    const foot = 38 + (t % 4) * 8;
    for (let n = 0; n < tiers; n++) {
      const f = n / tiers;
      const y = foot + (315 - foot) * f + (random() - 0.5) * 7;
      const length = 53 * (1 - f) ** (0.7 + 0.06 * (t % 5)) * (0.81 + 0.24 * random());
      const count = Math.floor(5 + 4 * random());
      for (let i = 0; i < count; i++) {
        const turn = n * 2.4 + ((i + 0.6 * random()) * Math.PI * 2) / count;
        const dx = Math.sin(turn),
          dz = Math.cos(turn);
        const span = length * (0.64 + random() * 0.53);
        const drop = span * (0.09 + random() * 0.58);
        const y0 = y + (random() - 0.5) * (5 + 14 * (1 - f));
        for (let j = 0; j < span; j++) {
          const v = j / span;
          const axis = y0 - v * drop + v * v * v * span * 0.23;
          const side = j % 2 ? -1 : 1;
          const width = (1 - v) * span * (0.16 + 0.19 * random()) + 1.8;
          for (let s = 0; s < width; s++) {
            const twig = s * side;
            const offset = random() * 3.4 - 1.7;
            const x = dx * (j + s * 0.62) + dz * twig;
            const z = dz * (j + s * 0.62) - dx * twig;
            const b = axis + offset - s * 0.78;
            const light = 0.14 + 0.48 * v + 0.32 * random();
            tip(x, b, z, light, dx, dz);
            tip(x + 0.45, b + 1, z, light + 0.15, dx, dz);
            tip(x - 0.45, b - 1, z, light * 0.83, dx, dz);
          }
        }
      }
    }
  }
  const atlas = new DataTexture(pixels, w * 8, h);
  atlas.magFilter = LinearFilter;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  return atlas;
}
